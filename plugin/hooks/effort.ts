/*
 * Copyright 2026 MARLINK TRADING SRL (YounndAI)
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// Effort per message, a cheaper model for simple prompts, and a run log of
// what each turn cost. Both choices are off by default.
//
// A judge (Haiku, low effort) reads the person's message as it is sent; the
// turn's first request waits for it at most JUDGE_WAIT_MS. Effort changes
// only on models where switching it keeps the cache.
// A route goes to Haiku only while the chat is short (ROUTE_MAX_CTX), warm
// cache or cold, so a cheap model never re-reads a long chat.

import { diag, noteCompact, noteTurn } from './diag'
import { count, t } from './i18n/index'
import { S } from './shared'
import { redactKeys } from './transcript'

export type Level = 'low' | 'medium' | 'high'
export type Pick = { effort: Level; isSimple: boolean }

export const JUDGE_WAIT_MS = 6_000
// A route needs a small context, counted in tokens. A fresh Claude Code
// session already reads about 115k tokens (system prompt, tools, memory; seen
// in the run log), so the limit sits above that: routing stays "early in a
// chat, while it is short", and a chat past the limit is never routed, warm
// Haiku cache or not (capped at 150k). The first message of a
// fresh chat, before the meter knows a size, is the shortest a chat gets and
// may route; any other step with an unknown size does not. Experimental.
export const ROUTE_MAX_CTX = 150_000
export const ROUTE_WARM_MS = 4 * 60 * 1000
// A pick older than this belongs to no turn.
export const PICK_MAX_AGE_MS = 20_000
const ROUTE_MODEL = 'haiku'

// Pure: the judge's answer, read tolerantly. Null when it named no level.
export function parsePick(text: string): Pick | null {
  const t = String(text ?? '').toLowerCase()
  const m = /\beffort\s*[:=]\s*"?(low|medium|high)\b/.exec(t) ?? /\b(low|medium|high)\b/.exec(t)
  if (!m) return null
  const simple = /\bsimple\s*[:=]\s*"?(true|yes)\b/.test(t)
  return { effort: m[1] as Level, isSimple: simple }
}

// Pure: the models where an effort switch was measured cache-safe:
// Opus 5.5 and Sonnet 5.5 only.
export function isCacheSafe(model: string) {
  return /(opus|sonnet)-5-5/.test(String(model ?? '').toLowerCase())
}

// Pure: a pick code can make without a model call. A slash command or a
// very short message (a yes, a go, a thanks) is low effort; never routed,
// since a short follow-up can still continue hard work.
export const PREFILTER_MAX_CHARS = 12
export function prefilterPick(text: string): Pick | null {
  const t = String(text ?? '').trim()
  if (t === '') return null
  if (t.startsWith('/')) return { effort: 'low', isSimple: false }
  if (t.length <= PREFILTER_MAX_CHARS && !t.includes('\n')) return { effort: 'low', isSimple: false }
  return null
}

export const JUDGE_LABELS = ['low', 'medium', 'high'] as const
// Pure: classify's label as a pick; anything else is no pick.
export function pickOfLabel(label: unknown): Pick | null {
  const l = String(label ?? '').trim().toLowerCase()
  return (JUDGE_LABELS as readonly string[]).includes(l) ? { effort: l as Level, isSimple: false } : null
}

// Pure: what the judge is asked.
export function judgePrompt(text: string) {
  return [
    'You pick how hard an AI coding agent should think about the next message from its user.',
    'Answer with one line only, exactly in this form: effort: <low|medium|high>; simple: <true|false>',
    'low: a short question, a lookup, a tiny edit, a yes or no, a confirmation. medium: ordinary work. high: design, debugging, a multi-step change, a review, anything risky.',
    'simple: true only when a small, fast model could answer it as well (a short factual answer or a trivial edit with no tools and no judgment).',
    `<message>\n${redactKeys(String(text)).slice(0, 4000)}\n</message>`,
  ].join('\n')
}

// Pure: the step's changes. Effort on cache-safe models with an effort
// setting; the route is decided once per turn (index 0) and kept for its
// tool steps, so one turn never mixes models.
export function stepPlan(
  e: { index: number; model: string; effort?: unknown; messageCount: number },
  pick: Pick | null,
  opts: { effortMode: string; routeMode: string },
  routeWarm: boolean,
  isRouted: boolean,
  ctxTokens: number | null = null,
): { effort?: Level; model?: string; isRouted: boolean } {
  const out: { effort?: Level; model?: string; isRouted: boolean } = { isRouted: false }
  if (!pick) return out
  void routeWarm // kept for callers; a warm cache never lifts the limit
  const isSmall = ctxTokens !== null && ctxTokens > 0 ? ctxTokens <= ROUTE_MAX_CTX : e.messageCount === 1
  const routed = e.index === 0 ? opts.routeMode === 'haiku' && pick.isSimple && isSmall && !/haiku/i.test(e.model) : isRouted && opts.routeMode === 'haiku'
  if (routed) {
    out.model = ROUTE_MODEL
    out.isRouted = true
    return out
  }
  if (opts.effortMode === 'auto' && e.effort !== undefined && typeof e.effort === 'string' && isCacheSafe(e.model)) out.effort = pick.effort
  return out
}

let judging: { promise: Promise<Pick | null>; at: number } | null = null
// Bumped by resetEffort (/clear, both settings off): a judge answer still in
// flight from before belongs to no chat and is neither logged nor counted.
let judgeGen = 0
const turnPick = new Map<string, { pick: Pick | null; isRouted: boolean }>()

// prompt.submit: start judging the person's message, never blocking the send.
export function startJudge($: any, text: string) {
  if (S.opts.effortMode === 'off' && S.opts.routeMode === 'off') return
  if (S.isPaused) return
  if (String(text).trim() === '') return
  judging = { promise: judge($, text, judgeGen), at: Date.now() }
}

// /clear, or both settings off: no pick, route or band word carries over.
export function resetEffort() {
  judgeGen++
  judging = null
  turnPick.clear()
  S.lastPick = null
}
export function clearPick() {
  if (S.lastPick !== null) S.lastPick = null
}
// A refused route: this turn stays on the chat's model.
export function unroute(turnId: string) {
  const t = turnPick.get(turnId)
  if (t) turnPick.set(turnId, { pick: t.pick, isRouted: false })
  if (S.lastPick?.isRouted) S.lastPick = null
}

// ---------- Jev (TypeSafe), the optional quick judge
// Asked first when Who judges is Jev and a key is found; Haiku decides when
// Jev is unsure, slow, refused or gives no usable answer. The key is never
// logged or stored by savepoint.

export const JEV_URL = 'https://api.typesafe.ai/v1/systemone'
export const JEV_TIMEOUT_MS = 3_000
const JEV_EFFORTS: Record<string, string> = {
  low: 'quick answer, no tools, no planning',
  medium: 'normal work: a few tool calls or edits',
  high: 'hard or large multi-step job: many tool calls, costly mistakes',
}
const JEV_SIMPLE: Record<string, string> = {
  yes: 'a short factual answer or a trivial edit a small fast model handles as well, no tools and no judgment',
  no: 'anything else',
}
const JEV_TASK =
  'Choose the reasoning effort an AI agent should use for the next user message. It reads files, runs tools and edits things, not only code. ' +
  'Pick the cheapest that still does the job well; judge the scope and amount of work. A short follow-up (yes, go, ok, in any language) keeps the current effort. ' +
  'Think hard or be thorough means high; quick question means low.'

// Pure: an endpoint, kept only for https on TypeSafe's own host. savepoint
// itself always calls JEV_URL; nothing is read from the environment.
export function jevUrlOf(env: string) {
  const v = env.trim()
  if (v === '') return JEV_URL
  try {
    const u = new URL(v)
    return u.protocol === 'https:' && (u.hostname === 'api.typesafe.ai' || u.hostname.endsWith('.typesafe.ai')) ? v : JEV_URL
  } catch {
    return JEV_URL
  }
}

// Pure: the request body Jev is sent.
export function jevBody(text: string) {
  return {
    model: 'jev-latest',
    state: { task: JEV_TASK, next_message: redactKeys(String(text)).slice(0, 4000) },
    questions: {
      effort: { type: 'choice', instructions: 'Which effort fits the next message?', criteria: JEV_EFFORTS },
      simple: { type: 'choice', instructions: 'Could a small fast model answer it as well?', criteria: JEV_SIMPLE },
    },
  }
}

// Pure: Jev's answer as a pick; 'unsure' below even odds on the effort;
// null when it named no level.
export function parseJevPick(text: string): Pick | 'unsure' | null {
  let json: any
  try {
    json = JSON.parse(text)
  } catch {
    return null
  }
  const a = json?.answers ?? json?.result?.answers
  const effort = String(a?.effort?.choice ?? '').toLowerCase()
  const level: Level | null = effort === 'low' || effort === 'medium' || effort === 'high' ? effort : effort === 'xhigh' || effort === 'max' ? 'high' : null
  if (level === null) return null
  const sure = a?.effort?.confidence ?? a?.effort?.probabilities?.[effort]
  if (typeof sure === 'number' && sure < 0.5) return 'unsure'
  return { effort: level, isSimple: String(a?.simple?.choice ?? '').toLowerCase() === 'yes' }
}

// Pure: why Jev could not answer, in words.
export type JevFail = number | 'timeout' | 'unreachable' | 'no-key' | 'unsure' | 'unusable'
// The run log's words for a Jev failure: English, like the rest of the log.
// jevFailureText is the same failure in the shown language, for the person.
export function jevFailure(status: JevFail) {
  if (status === 'timeout') return 'Jev did not answer in time'
  if (status === 'unreachable') return 'Jev could not be reached'
  if (status === 'no-key') return 'No TypeSafe key set (the Jev key setting: /plugin configure savepoint@savepoint)'
  if (status === 'unsure') return 'Jev was unsure'
  if (status === 'unusable') return 'Jev gave no usable answer'
  if (status === 401 || status === 403) return `Jev rejected the key (${status})`
  if (status === 402) return `Jev refused the request: check your TypeSafe account (${status})`
  if (status === 429) return `Jev is rate limited (${status})`
  return `Jev failed (${status})`
}
// The Judge test line for a failed Jev test, one whole sentence per failure.
export function jevFailureText(status: JevFail) {
  if (status === 'timeout') return t('msg.judge.jevFailed.timeout')
  if (status === 'unreachable') return t('msg.judge.jevFailed.unreachable')
  if (status === 'no-key') return t('msg.judge.jevFailed.noKey')
  if (status === 'unsure') return t('msg.judge.jevFailed.unsure')
  if (status === 'unusable') return t('msg.judge.jevFailed.unusable')
  if (status === 401 || status === 403) return t('msg.judge.jevFailed.rejected', { status })
  if (status === 402) return t('msg.judge.jevFailed.account', { status })
  if (status === 429) return t('msg.judge.jevFailed.rateLimited', { status })
  return t('msg.judge.jevFailed.other', { status })
}

let jevKeyAsk: Promise<string | undefined> | null = null
// Where the key lives: only the plugin's jevKey option, which Claude Code
// keeps in secure storage (sensitive). savepoint never reads a key from a
// file or the environment, and never writes one anywhere. The key is held in
// memory only while in use; it is never written to the store, a save, diag,
// a toast or the prompt box.
export type JevKeyFrom = 'option' | null
let jevKeyFrom: JevKeyFrom = null
let optionKey = ''
// The jevKey option as register() received it; '' for none.
export function setJevOptionKey(v: unknown) {
  optionKey = typeof v === 'string' ? v.trim() : ''
  jevKeyFrom = optionKey !== '' ? 'option' : null
  jevKeyAsk = null
}
// The command that opens savepoint's settings dialog, where the key is set.
export const JEV_CONFIGURE = 'plugin configure savepoint@savepoint'
// The file older savepoint versions kept the key in. Only its existence is
// ever checked (for a one-time note); it is never read, written or removed.
export const JEV_ENV_REL = '.config/jev/.env'
// Where the key in use comes from; never the key.
export function jevKeySource(): JevKeyFrom {
  return jevKeyFrom
}
async function readJevKey(): Promise<string | undefined> {
  jevKeyFrom = optionKey !== '' ? 'option' : null
  return optionKey !== '' ? optionKey : undefined
}
// The key card's state, read whether or not Jev is picked; the key is dropped.
export async function peekJevKey(_$?: any): Promise<JevKeyFrom> {
  await readJevKey()
  return jevKeyFrom
}
// The key: the jevKey option, read only once Jev is picked.
export async function jevKey(_$: any): Promise<string | undefined> {
  if (S.opts.judge !== 'jev') return undefined
  jevKeyAsk = jevKeyAsk ?? readJevKey()
  const k = await jevKeyAsk
  if (!k) jevKeyAsk = null
  return k
}

export function forgetJevKey() {
  jevKeyAsk = null
}

async function homeOf($: any) {
  return String((await $.env.get('USERPROFILE').catch(() => '')) || (await $.env.get('HOME').catch(() => '')) || '').replace(/[\/]+$/, '')
}
// Whether the old ~/.config/jev/.env file is there: existence only, its text
// is never opened.
export async function hasOldJevEnv($: any): Promise<boolean> {
  const home = await homeOf($)
  if (home === '') return false
  return (await Promise.resolve().then(() => $.fs.exists(`${home}/${JEV_ENV_REL}`)).catch(() => false)) === true
}
export const JEV_ENV_NOTED_KEY = 'jevEnvNoted'
// The one-time note for people who kept the key in that file: shown once,
// then remembered in the store (a flag, never the key or the file's text).
export async function noteOldJevEnv($: any): Promise<boolean> {
  if ((await $.store.get(JEV_ENV_NOTED_KEY).catch(() => null)) === true) return false
  if (!(await hasOldJevEnv($))) return false
  await $.store.set(JEV_ENV_NOTED_KEY, true).catch(() => undefined)
  await Promise.resolve($.ui.toast(t('cmd.jev.envNote'))).catch(() => undefined)
  return true
}
// Opens the settings dialog where the key is set; when the engine refuses to
// run it, the command is put in the prompt box for the person to send.
export async function openJevConfigure($: any): Promise<'ran' | 'filled' | 'none'> {
  try {
    await $.command.run({ command: 'plugin', args: 'configure savepoint@savepoint' })
    return 'ran'
  } catch {
    try {
      const r: any = await $.prompt.fill({ text: `/${JEV_CONFIGURE}`, mode: 'replace' })
      return r?.isFilled === false ? 'none' : 'filled'
    } catch {
      return 'none'
    }
  }
}

// `why` is the run log's English; `fail` the same failure as an id.
export type JevResult = { pick: Pick | null; why: string | null; fail?: JevFail; ms: number; tokens: number }

export async function askJev($: any, key: string, text: string): Promise<JevResult> {
  const started = Date.now()
  const url = JEV_URL
  try {
    const res: any = await Promise.race([
      $.http.fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` }, body: JSON.stringify(jevBody(text)) }),
      $.clock.sleep(JEV_TIMEOUT_MS).then(() => {
        throw new Error('jev timeout')
      }),
    ])
    const ms = Date.now() - started
    // A refused key is read again next time, never kept for the session.
    if (!res?.ok && (Number(res?.status) === 401 || Number(res?.status) === 403)) forgetJevKey()
    if (!res?.ok) return { pick: null, why: jevFailure(Number(res?.status ?? 0)), fail: Number(res?.status ?? 0), ms, tokens: 0 }
    const body = String(res.text ?? '')
    const p = parseJevPick(body)
    let tokens = 0
    try {
      const u = JSON.parse(body)?.usage
      tokens = Number(u?.input_tokens ?? 0) + Number(u?.output_tokens ?? 0)
    } catch {
      tokens = 0
    }
    if (p === 'unsure') return { pick: null, why: jevFailure('unsure'), fail: 'unsure', ms, tokens }
    return p ? { pick: p, why: null, ms, tokens } : { pick: null, why: jevFailure('unusable'), fail: 'unusable', ms, tokens }
  } catch (err) {
    const fail = String(err).includes('timeout') ? 'timeout' : 'unreachable'
    return { pick: null, why: jevFailure(fail), fail, ms: Date.now() - started, tokens: 0 }
  }
}

// An effort level in the shown language (the id itself stays English).
export function levelWord(l: Level) {
  return l === 'low' ? t('msg.judge.level.low') : l === 'medium' ? t('msg.judge.level.medium') : t('msg.judge.level.high')
}

// The Judge test: one call to the judge in use, in words.
export async function testJudge($: any): Promise<{ isOk: boolean; text: string }> {
  const probe = 'Rename the variable x to count in one file.'
  if (S.opts.judge === 'jev') {
    const key = await jevKey($)
    if (!key) return { isOk: false, text: t('msg.jev.noKey') }
    const j = await askJev($, key, probe)
    noteTurn({ kind: 'judge', test: true, ms: j.ms, model: 'jev', tokens: j.tokens, pick: j.pick ? `${j.pick.effort}${j.pick.isSimple ? ' simple' : ''}` : 'none', why: j.why ?? '' })
    return j.pick ? { isOk: true, text: t('msg.judge.jevWorks', { effort: levelWord(j.pick.effort), ms: count(j.ms) }) } : { isOk: false, text: jevFailureText(j.fail ?? 'unusable') }
  }
  const p = await haikuJudge($, probe, true)
  return p ? { isOk: true, text: t('msg.judge.haikuWorks', { effort: levelWord(p.effort) }) } : { isOk: false, text: t('msg.judge.haikuFailed') }
}

async function judge($: any, text: string, gen: number): Promise<Pick | null> {
  const pre = prefilterPick(text)
  if (pre) {
    noteJudge({ kind: 'judge', ms: 0, model: 'code', pick: pre.effort }, gen)
    return pre
  }
  if (S.opts.judge === 'jev') {
    const key = await jevKey($).catch(() => undefined)
    if (key) {
      const j = await askJev($, key, text)
      noteJudge({ kind: 'judge', ms: j.ms, model: 'jev', tokens: j.tokens, pick: j.pick ? `${j.pick.effort}${j.pick.isSimple ? ' simple' : ''}` : 'none', ...(j.why ? { why: j.why } : {}) }, gen)
      if (j.pick) return j.pick
      noteCompact('judge', `${j.why ?? 'Jev failed'}; Haiku decides`)
    } else noteCompact('judge', `${jevFailure('no-key')}; Haiku decides`)
  }
  // Routing needs the "simple" answer, which classify's fixed labels cannot
  // carry; effort alone goes through classify, and the Haiku prompt answers
  // when classify fails or names no label.
  if (S.opts.routeMode === 'off') {
    const pick = await classifyJudge($, text, gen)
    if (pick) return pick
  }
  return haikuJudge($, text, false, gen)
}

async function classifyJudge($: any, text: string, gen: number): Promise<Pick | null> {
  const started = Date.now()
  let label: string | undefined
  try {
    label = await $.model.classify(redactKeys(String(text)).slice(0, 4000), JUDGE_LABELS, { model: 'haiku' })
  } catch {
    label = undefined
  }
  const pick = pickOfLabel(label)
  noteJudge({ kind: 'judge', ms: Date.now() - started, model: 'haiku-classify', pick: pick ? pick.effort : 'none' }, gen)
  return pick
}

async function haikuJudge($: any, text: string, isTest = false, gen = judgeGen): Promise<Pick | null> {
  const started = Date.now()
  const r: any = await $.model.complete({ model: 'haiku', prompt: judgePrompt(text), effort: 'low', maxTokens: 160, timeoutMs: JUDGE_WAIT_MS }).catch(() => null)
  const pick = r?.isAnswered === false ? null : parsePick(String(r?.text ?? ''))
  const u = r?.usage ?? {}
  noteJudge({ kind: 'judge', ...(isTest ? { test: true } : {}), ms: Date.now() - started, model: 'haiku', in: Number(u.input_tokens ?? 0), out: Number(u.output_tokens ?? 0), pick: pick ? `${pick.effort}${pick.isSimple ? ' simple' : ''}` : 'none' }, gen)
  return pick
}

// The judge's pick for a turn: taken at its first step, waited for at most
// what is left of JUDGE_WAIT_MS since the send.
async function pickFor($: any, turnId: string, index: number) {
  if (index === 0 && !turnPick.has(turnId)) {
    const j = judging
    judging = null
    let pick: Pick | null = null
    if (j && Date.now() - j.at < PICK_MAX_AGE_MS) {
      const left = Math.max(0, JUDGE_WAIT_MS - (Date.now() - j.at))
      pick = await Promise.race([j.promise, $.clock.sleep(left).then(() => null)]).catch(() => null)
    }
    turnPick.set(turnId, { pick, isRouted: false })
    while (turnPick.size > 20) turnPick.delete(turnPick.keys().next().value as string)
  }
  return turnPick.get(turnId) ?? { pick: null, isRouted: false }
}

// turn.step for the main loop: the request as it should go out.
export async function planStep($: any, e: any, routeWarmAt: number | null, ctxTokens: number | null = null) {
  if (e?.agentId !== undefined) return null
  if (S.opts.effortMode === 'off' && S.opts.routeMode === 'off') return null
  if (S.isPaused) {
    resetEffort()
    return null
  }
  const turnId = String(e?.turnId ?? '')
  const t = await pickFor($, turnId, Number(e?.index ?? 0))
  const routeWarm = routeWarmAt !== null && Date.now() - routeWarmAt < ROUTE_WARM_MS
  const plan = stepPlan({ index: Number(e?.index ?? 0), model: String(e?.model ?? ''), effort: e?.effort, messageCount: Number(e?.messageCount ?? 0) }, t.pick, S.opts, routeWarm, t.isRouted, ctxTokens)
  if (Number(e?.index ?? 0) === 0) {
    turnPick.set(turnId, { pick: t.pick, isRouted: plan.isRouted })
    S.lastPick = t.pick ? { effort: plan.effort ?? null, isRouted: plan.isRouted } : null
  }
  return plan
}

// One line per main request, in the run log (diag file).
export function logStep(e: any, sent: { effort?: string; model?: string }, u: any) {
  // The judge's own picks are tallied where it answers (noteJudge); a step
  // adds only whether the message went to Haiku. A paused turn is no route.
  const row = {
    paused: S.isPaused,
    kind: 'step',
    turn: String(e?.turnId ?? '').slice(0, 8),
    index: Number(e?.index ?? 0),
    model: String(u?.model ?? sent.model ?? e?.model ?? ''),
    effort: String(sent.effort ?? e?.effort ?? ''),
    routed: sent.model !== undefined,
    read: Number(u?.cache_read_input_tokens ?? 0),
    write: Number(u?.cache_creation_input_tokens ?? 0),
    in: Number(u?.input_tokens ?? 0),
    out: Number(u?.output_tokens ?? 0),
  }
  noteTurn(row)
  tallyRow(diag.judge, row)
}

// Pure: what one judge row in the run log decided. Null when the row is no
// decision: a Judge test, or a 'none' from Jev or classify, which Haiku
// follows for the same message. A Haiku 'none' ends the message: judged, no
// pick. Rows: { kind: 'judge', model: 'code' | 'jev' | 'haiku-classify' |
// 'haiku', pick: 'low' | 'low simple' | 'none', test? }.
export function judgeOutcome(row: Record<string, unknown>): { level: Level | null } | null {
  if (row?.kind !== 'judge' || row.test === true) return null
  const level = String(row.pick ?? '').trim().split(/\s+/)[0] ?? ''
  if (level === 'low' || level === 'medium' || level === 'high') return { level }
  return row.model === 'haiku' ? { level: null } : null
}

// A judge row: into the run log, and into the session's tally of picks,
// through tallyRow, the rule the kept run log is counted with. An answer
// from before /clear (an older generation) is dropped; one that lands while
// savepoint is paused is logged as paused and not counted.
function noteJudge(row: Record<string, unknown>, gen: number) {
  if (gen !== judgeGen) return
  const r = S.isPaused ? { ...row, paused: true } : row
  noteTurn(r)
  tallyRow(diag.judge, r)
}

// Pure read helper for the dock's Judge page: this session's run log counted
// by what the judge picked (judge rows), not the effort sent, so the picks
// show with Effort per message off too; routed from first steps sent to
// Haiku. turns is the number of messages judged. Counts only, never money.
export type RunCounts = { turns: number; low: number; medium: number; high: number; routed: number }
export function runLogCounts(turns: readonly Record<string, unknown>[]): RunCounts {
  const out: RunCounts = { turns: 0, low: 0, medium: 0, high: 0, routed: 0 }
  for (const t of turns) tallyRow(out, t)
  return out
}

// One run log row into a tally: the single counting rule, used live
// (noteJudge, logStep) and over a kept log (runLogCounts). A paused row
// counts for nothing.
export function tallyRow(out: RunCounts, t: Record<string, unknown>) {
  if (t?.paused === true) return
  const o = judgeOutcome(t)
  if (o) {
    out.turns++
    if (o.level) out[o.level]++
    return
  }
  if (t?.kind === 'step' && Number(t.index ?? -1) === 0 && t.routed === true) out.routed++
}

export function noteRouteRefused(err: unknown) {
  noteCompact('route', `refused, sent on the chat's model: ${String((err as any)?.message ?? err).slice(0, 160)}`)
}
