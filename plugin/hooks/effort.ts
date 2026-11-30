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

import { diag, noteCompact, noteTurn } from './diag'
import { count, t } from './i18n/index'
import { S } from './shared'
import { redactKeys } from './transcript'

export type Level = 'low' | 'medium' | 'high'
export type Pick = { effort: Level; isSimple: boolean }

export const JUDGE_WAIT_MS = 6_000
export const ROUTE_MAX_CTX = 150_000
export const ROUTE_WARM_MS = 4 * 60 * 1000
export const PICK_MAX_AGE_MS = 20_000
const ROUTE_MODEL = 'haiku'

export function parsePick(text: string): Pick | null {
  const t = String(text ?? '').toLowerCase()
  const m = /\beffort\s*[:=]\s*"?(low|medium|high)\b/.exec(t) ?? /\b(low|medium|high)\b/.exec(t)
  if (!m) return null
  const simple = /\bsimple\s*[:=]\s*"?(true|yes)\b/.test(t)
  return { effort: m[1] as Level, isSimple: simple }
}

export function isCacheSafe(model: string) {
  return /(opus|sonnet)-5-5/.test(String(model ?? '').toLowerCase())
}

export const PREFILTER_MAX_CHARS = 12
export function prefilterPick(text: string): Pick | null {
  const t = String(text ?? '').trim()
  if (t === '') return null
  if (t.startsWith('/')) return { effort: 'low', isSimple: false }
  if (t.length <= PREFILTER_MAX_CHARS && !t.includes('\n')) return { effort: 'low', isSimple: false }
  return null
}

export const JUDGE_LABELS = ['low', 'medium', 'high'] as const
export function pickOfLabel(label: unknown): Pick | null {
  const l = String(label ?? '').trim().toLowerCase()
  return (JUDGE_LABELS as readonly string[]).includes(l) ? { effort: l as Level, isSimple: false } : null
}

export function judgePrompt(text: string) {
  return [
    'You pick how hard an AI coding agent should think about the next message from its user.',
    'Answer with one line only, exactly in this form: effort: <low|medium|high>; simple: <true|false>',
    'low: a short question, a lookup, a tiny edit, a yes or no, a confirmation. medium: ordinary work. high: design, debugging, a multi-step change, a review, anything risky.',
    'simple: true only when a small, fast model could answer it as well (a short factual answer or a trivial edit with no tools and no judgment).',
    `<message>\n${redactKeys(String(text)).slice(0, 4000)}\n</message>`,
  ].join('\n')
}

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
  void routeWarm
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
let judgeGen = 0
const turnPick = new Map<string, { pick: Pick | null; isRouted: boolean }>()

export function startJudge($: any, text: string) {
  if (S.opts.effortMode === 'off' && S.opts.routeMode === 'off') return
  if (S.isPaused) return
  if (String(text).trim() === '') return
  judging = { promise: judge($, text, judgeGen), at: Date.now() }
}

export function resetEffort() {
  judgeGen++
  judging = null
  turnPick.clear()
  S.lastPick = null
}
export function clearPick() {
  if (S.lastPick !== null) S.lastPick = null
}
export function unroute(turnId: string) {
  const t = turnPick.get(turnId)
  if (t) turnPick.set(turnId, { pick: t.pick, isRouted: false })
  if (S.lastPick?.isRouted) S.lastPick = null
}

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

export type JevFail = number | 'timeout' | 'unreachable' | 'no-key' | 'unsure' | 'unusable'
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
export type JevKeyFrom = 'option' | null
let jevKeyFrom: JevKeyFrom = null
let optionKey = ''
export function setJevOptionKey(v: unknown) {
  optionKey = typeof v === 'string' ? v.trim() : ''
  jevKeyFrom = optionKey !== '' ? 'option' : null
  jevKeyAsk = null
}
export const JEV_CONFIGURE = 'plugin configure savepoint@savepoint'
export const JEV_ENV_REL = '.config/jev/.env'
export function jevKeySource(): JevKeyFrom {
  return jevKeyFrom
}
async function readJevKey(): Promise<string | undefined> {
  jevKeyFrom = optionKey !== '' ? 'option' : null
  return optionKey !== '' ? optionKey : undefined
}
export async function peekJevKey(_$?: any): Promise<JevKeyFrom> {
  await readJevKey()
  return jevKeyFrom
}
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
export async function hasOldJevEnv($: any): Promise<boolean> {
  const home = await homeOf($)
  if (home === '') return false
  return (await Promise.resolve().then(() => $.fs.exists(`${home}/${JEV_ENV_REL}`)).catch(() => false)) === true
}
export const JEV_ENV_NOTED_KEY = 'jevEnvNoted'
export async function noteOldJevEnv($: any): Promise<boolean> {
  if ((await $.store.get(JEV_ENV_NOTED_KEY).catch(() => null)) === true) return false
  if (!(await hasOldJevEnv($))) return false
  await $.store.set(JEV_ENV_NOTED_KEY, true).catch(() => undefined)
  await Promise.resolve($.ui.toast(t('cmd.jev.envNote'))).catch(() => undefined)
  return true
}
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

export function levelWord(l: Level) {
  return l === 'low' ? t('msg.judge.level.low') : l === 'medium' ? t('msg.judge.level.medium') : t('msg.judge.level.high')
}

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

export function logStep(e: any, sent: { effort?: string; model?: string }, u: any) {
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

export function judgeOutcome(row: Record<string, unknown>): { level: Level | null } | null {
  if (row?.kind !== 'judge' || row.test === true) return null
  const level = String(row.pick ?? '').trim().split(/\s+/)[0] ?? ''
  if (level === 'low' || level === 'medium' || level === 'high') return { level }
  return row.model === 'haiku' ? { level: null } : null
}

function noteJudge(row: Record<string, unknown>, gen: number) {
  if (gen !== judgeGen) return
  const r = S.isPaused ? { ...row, paused: true } : row
  noteTurn(r)
  tallyRow(diag.judge, r)
}

export type RunCounts = { turns: number; low: number; medium: number; high: number; routed: number }
export function runLogCounts(turns: readonly Record<string, unknown>[]): RunCounts {
  const out: RunCounts = { turns: 0, low: 0, medium: 0, high: 0, routed: 0 }
  for (const t of turns) tallyRow(out, t)
  return out
}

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
