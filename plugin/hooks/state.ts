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

// One state machine decides what the band shows (docs/states.md). Pure: no
// engine imports, nothing that takes $. `derive` picks exactly one state from
// a snapshot; `view` gives its words and its one action; `transition` names
// how the band moves between two states. Words come from the catalog
// (hooks/i18n/en/band.ts); decisions go by fact and blocker ids, never by
// the shown text.

import type { StateKey } from './theme'
import { shortTokens } from './i18n/format'
import { clock, count, duration, percent, ref, t, tokens, tr, ts, type MessageRef } from './i18n/index'
import { graphemes } from './svg-kit'

export type Step = 'saving' | 'checking' | 'tail' | 'compacting' | 'clearing' | 'seeding' | null

export type Snapshot = {
  ctx: number | null // share of the compact point, 0 to 100+
  ctxTokens?: number | null // tokens the next reply reads; null when unknown
  cacheLeft: number | null // ms until the prompt cache cools; null when unknown
  cacheTtl?: number | null // the cache's life in ms (5 min or 1 h); null or absent: 1 h, as cacheLeft counts it
  isWarming: boolean // a keep-warm ping is running (seconds)
  keptWarm?: string | null // the Keep warm option ('3h') while keep warm holds the chat between pings; else null
  edits: number // the chat's own edits since the last save
  agentEdits?: number // edits by background agents since the last save
  uncommitted: number
  unchecked?: number // edited repos whose git status failed
  savedAt: number | null
  step: Step
  stepIndex: number | null // 1-based, of stepCount
  stepCount: number | null
  isCold: boolean // the running save goes through a turn, not the cache
  isSaveQueued?: boolean // that turn has not started: it waits for the current one
  isModelSave?: boolean // the running save is written by a cheaper model from the transcript
  lastReplyAt?: number | null // Claude's last reply, not a keep-warm ping
  modelSaveWhy?: 'cold' | 'short' | null // why: a cold cache or a short chat
  heldEdits: number | null // a compaction is held until a save
  paused: { share: number } | null // automatic saves paused
  failed: { reason: string } | null // reason: a FailKey (any other text shows the 'unknown' line)
  restoredAt: number | null
  restoredFile: string | null
  sourceSavedAt?: number | null // when the restored or carried-in save was itself written
  chatGrew?: boolean // the chat needs a save by size alone (core.ts needsSave): no save yet, no baseline, or grown by CTX_GROWTH_MIN
  warmPausedUntil?: number | null // keep warm paused from the usage prompt until then
  isAutoSave?: boolean // automatic saves on (bankMode auto or auto-compact); absent: on
  isSaveOff?: boolean // When to save is Off: no save-due nudge, no save point facts
  carriedFrom?: string | null // a session hop brought this chat its save
  // Background work Claude started that is still running after its turn
  // (working.ts): n running, finished 1 when one left the list a moment ago
  // while others still run. Absent or n 0: none.
  background?: { n: number; finished: number } | null // finished: tasks ended in the hold window
  suggest: boolean
  savePoint: number // share at which saving is due
  at: number
}

export type Group = 'fault' | 'working' | 'guard' | 'arrival' | 'advice' | 'attention' | 'cache' | 'rest'

export type ActionId = 'save' | 'resume' | 'open-save' | 'fresh-start' | 'keep-warm' | 'compact' | 'retry'

// One fact on line 2. The id decides where it may show and what it repeats;
// the text is only drawn. Ids: share (how full), save-point, save-age ("saved
// 14m ago"), last-good, changes (a change count: "3 changes", "going in", "to
// keep", "unsaved"), unsaved-short ("3 unsaved", counted as a shown change
// so the narrow verdict does not repeat the count), uncommitted, step, warm-off, idle, note (a fixed
// remark), cache, kept-warm ("Kept warm up to 3 h"), pick, paused, tip, text (plain text from a test or a
// caller without ids: drawn as it is, never read).
export type FactId = 'share' | 'save-point' | 'save-age' | 'last-good' | 'changes' | 'unsaved-short' | 'uncommitted' | 'step' | 'warm-off' | 'idle' | 'note' | 'cache' | 'kept-warm' | 'tasks' | 'pick' | 'paused' | 'tip' | 'text'
export type Fact = { id: FactId; text: string }
const fact = (id: FactId, text: string): Fact => ({ id, text })

export type View = {
  state: StateKey
  word: string
  sentence: string
  sentenceShort: string // line 1 at narrow widths
  detail: string // the facts joined (sep.facts), for callers that draw one string
  detailShort: string // line 2 at narrow widths
  facts: Fact[] // line 2, by id
  factsShort: Fact[]
  action: { id: ActionId; label: string } | null
}

export const GROUP: Record<StateKey, Group> = {
  failed: 'fault',
  saving: 'working',
  checking: 'working',
  compacting: 'working',
  'handing-off': 'working',
  held: 'guard',
  paused: 'guard',
  restored: 'arrival',
  'suggest-fresh': 'advice',
  working: 'working',
  'save-due': 'attention',
  unsaved: 'attention',
  warming: 'cache',
  cooling: 'cache',
  asleep: 'cache',
  saved: 'rest',
}

// The Restored state lasts 8 s; the band redraws when it ends (register.tsx),
// not on the next 15 s tick.
export const RESTORED_MS = 8_000
export const ASLEEP_MIN_CTX = 30
// Messages a save and compact keeps word for word (refresh.ts).
export const TAIL_N = 10

// Cooling starts at the keep-warm lead, so the band, the cache clock and keep
// warm agree: 6 min before a 1 h cache cools, 75 s before a 5 min one.
const HOUR_MS = 60 * 60_000
export function coolLeadMs(ttl: number | null | undefined) {
  return (ttl ?? HOUR_MS) >= HOUR_MS ? 6 * 60_000 : 75_000
}
// A save reads the cache only with at least this long left: save.ts
// submitBank takes a colder cache as cold and has the save model write it.
export const SAVE_FORK_MIN_MS = 2 * 60_000

// The cache's temperature: warm, cooling (at or under the keep-warm lead),
// cold, or null when unknown (no reply yet). A keep-warm request running is warm.
export type CacheTemp = 'warm' | 'cooling' | 'cold'
export function cacheTemp(left: number | null, ttl: number | null | undefined, isWarming = false): CacheTemp | null {
  if (left === null) return null
  if (left <= 0) return 'cold'
  if (isWarming) return 'warm'
  return left <= coolLeadMs(ttl) ? 'cooling' : 'warm'
}

// The band speaks of the cache only in the last half of its life, and while
// cooling or cold. Unknown: never.
export function isCacheShown(left: number | null, ttl: number | null | undefined) {
  if (left === null) return false
  return left <= (ttl ?? HOUR_MS) / 2
}

// The band's cache fact for the facts line, or null: the cache states
// (Warming, Cooling, Asleep) already say it in their own words.
export function cacheFact(state: StateKey, left: number | null, ttl: number | null | undefined, isWarming = false): string | null {
  // None in working or guard states: the save has already picked its path.
  const g = GROUP[state]
  if (g === 'cache' || g === 'working' || g === 'guard') return null
  const temp = cacheTemp(left, ttl, isWarming)
  if (temp === null || left === null) return null
  if (!isCacheShown(left, ttl)) return null
  if (temp === 'cold') return t('band.fact.cacheCold')
  return t('band.fact.cacheSlowIn', { mins: mins(left) })
}

export function derive(s: Snapshot): StateKey {
  if (s.failed) return 'failed'
  if (s.step === 'saving') return 'saving'
  if (s.step === 'checking') return 'checking'
  if (s.step === 'tail' || s.step === 'compacting') return 'compacting'
  if (s.step === 'clearing' || s.step === 'seeding') return 'handing-off'
  if (s.heldEdits !== null) return 'held'
  if (s.paused) return 'paused'
  if (s.restoredAt !== null && s.at - s.restoredAt < RESTORED_MS) return 'restored'
  // A fresh start would cut off the background work, so it is not offered while any runs.
  if (s.suggest && s.savedAt !== null && !hasEdits(s) && !isBackgroundRunning(s)) return 'suggest-fresh'
  if (s.isSaveOff !== true && (hasEdits(s) || s.chatGrew === true) && (s.ctx ?? 0) >= s.savePoint) return 'save-due'
  if (hasEdits(s)) return 'unsaved'
  // Background tasks still run after Claude's turn: Claude picks up when
  // they finish. Above the cache states (keep warm keeps pinging under it).
  if (isBackgroundRunning(s)) return 'working'
  if (s.isWarming || isKeptWarm(s)) return 'warming'
  if (s.cacheLeft !== null && s.cacheLeft <= 0 && (s.ctx ?? 0) >= ASLEEP_MIN_CTX) return 'asleep'
  if (s.cacheLeft !== null && s.cacheLeft > 0 && s.cacheLeft <= coolLeadMs(s.cacheTtl)) return 'cooling'
  return 'saved'
}

export function isBackgroundRunning(s: Snapshot) {
  return (s.background?.n ?? 0) > 0
}

// Keep warm holds the chat: on, not paused, idle under its hours, the cache
// still warm, no turn running (warm.ts keptWarmOf). True between pings too.
export function isKeptWarm(s: Snapshot) {
  return typeof s.keptWarm === 'string' && s.keptWarm !== '' && s.keptWarm !== 'off'
}

// The Keep warm span as one sentence ("Kept warm up to 3 h"), shared by the
// band's facts line, the drawer and the Requests page.
export function keptWarmShort(keepWarm: string): string {
  if (keepWarm === 'off') return ts('drawer.kept.off')
  if (keepWarm === 'inf') return ts('drawer.kept.always')
  if (keepWarm === '1h') return ts('drawer.kept.upTo.1h')
  if (keepWarm === '3h') return ts('drawer.kept.upTo.3h')
  if (keepWarm === '8h') return ts('drawer.kept.upTo.8h')
  if (keepWarm === '24h') return ts('drawer.kept.upTo.24h')
  return ts('drawer.kept.upTo.other', { span: warmSpan(keepWarm) })
}
export function keptWarmWords(keepWarm: string): string {
  if (keepWarm === 'off') return t('drawer.kept.off')
  if (keepWarm === 'inf') return t('drawer.kept.always')
  if (keepWarm === '1h') return t('drawer.kept.upTo.1h')
  if (keepWarm === '3h') return t('drawer.kept.upTo.3h')
  if (keepWarm === '8h') return t('drawer.kept.upTo.8h')
  if (keepWarm === '24h') return t('drawer.kept.upTo.24h')
  return t('drawer.kept.upTo.other', { span: warmSpan(keepWarm) })
}
// The longer spans in the language's own short units ("2d" in English,
// "2 j" in French), the same words as the native keep-warm card.
function warmSpan(keepWarm: string): string {
  if (keepWarm === '2d') return t('native.card.warm.2d')
  if (keepWarm === '3d') return t('native.card.warm.3d')
  if (keepWarm === '1w') return t('native.card.warm.1w')
  return keepWarm
}

// Counts above this show as "99+" (edits.ts keeps one more time than this).
// The catalog's capped plural entries write the same number as a literal
// `cap: 99` (the type system needs it); tests/state.test.ts checks they agree.
export const EDITS_CAP = 99
// A capped count inside a longer message.
const capped = (n: number) => (n > EDITS_CAP ? t('band.count.over', { max: EDITS_CAP }) : count(n))

// Unsaved work: the chat's own changes or a background agent's.
export function hasEdits(s: Snapshot) {
  return s.edits > 0 || (s.agentEdits ?? 0) > 0
}

// An age as a unit and a whole number: under a minute, minutes, hours or days.
type Age = { unit: 'now' } | { unit: 'minutes' | 'hours' | 'days'; n: number }
function ageOf(ms: number): Age {
  const m = Math.floor(Math.max(0, ms) / 60_000)
  if (m < 1) return { unit: 'now' }
  if (m < 60) return { unit: 'minutes', n: m }
  const h = Math.floor(m / 60)
  return h < 24 ? { unit: 'hours', n: h } : { unit: 'days', n: Math.floor(h / 24) }
}

// The age alone ("14m ago"), for messages that already count changes (a
// message takes one plural count).
export function age(ms: number) {
  const a = ageOf(ms)
  if (a.unit === 'now') return t('band.age.now')
  if (a.unit === 'minutes') return t('band.age.minutes', { n: a.n })
  return a.unit === 'hours' ? t('band.age.hours', { n: a.n }) : t('band.age.days', { n: a.n })
}

// A message that says an age, one whole message per unit, so a language
// can shape each one ("saved just now", "saved 14m ago").
type AgeFrame = { now: () => string; minutes: (n: number) => string; hours: (n: number) => string; days: (n: number) => string }
function aged(f: AgeFrame, ms: number) {
  const a = ageOf(ms)
  return a.unit === 'now' ? f.now() : f[a.unit](a.n)
}
const SAVED_AGO: AgeFrame = { now: () => t('band.fact.saved.now'), minutes: n => t('band.fact.saved.minutes', { n }), hours: n => t('band.fact.saved.hours', { n }), days: n => t('band.fact.saved.days', { n }) }
const LAST_GOOD_AGO: AgeFrame = { now: () => t('band.fact.lastGood.now'), minutes: n => t('band.fact.lastGood.minutes', { n }), hours: n => t('band.fact.lastGood.hours', { n }), days: n => t('band.fact.lastGood.days', { n }) }
const SAVED_L1: AgeFrame = { now: () => t('band.saved.l1.now'), minutes: n => t('band.saved.l1.minutes', { n }), hours: n => t('band.saved.l1.hours', { n }), days: n => t('band.saved.l1.days', { n }) }
const SAVED_SHORT: AgeFrame = { now: () => t('band.saved.short.now'), minutes: n => t('band.saved.short.minutes', { n }), hours: n => t('band.saved.short.hours', { n }), days: n => t('band.saved.short.days', { n }) }
const CONTINUING_L1: AgeFrame = { now: () => t('band.readyRestored.l1.now'), minutes: n => t('band.readyRestored.l1.minutes', { n }), hours: n => t('band.readyRestored.l1.hours', { n }), days: n => t('band.readyRestored.l1.days', { n }) }
const CONTINUING_SHORT: AgeFrame = { now: () => t('band.readyRestored.short.now'), minutes: n => t('band.readyRestored.short.minutes', { n }), hours: n => t('band.readyRestored.short.hours', { n }), days: n => t('band.readyRestored.short.days', { n }) }
const BACK_L1: AgeFrame = { now: () => t('band.restored.l1.now'), minutes: n => t('band.restored.l1.minutes', { n }), hours: n => t('band.restored.l1.hours', { n }), days: n => t('band.restored.l1.days', { n }) }
const BACK_SHORT: AgeFrame = { now: () => t('band.restored.short.now'), minutes: n => t('band.restored.short.minutes', { n }), hours: n => t('band.restored.short.hours', { n }), days: n => t('band.restored.short.days', { n }) }

// Minute steps only: the band redraws on a 15 s tick, so seconds would lie.
function mins(ms: number) {
  return t('dur.minutes', { n: Math.max(1, Math.ceil(ms / 60_000)) })
}

// Short token count for the band (950, 12k, 345k, 1.2M): kept in i18n/format.ts.
export { shortTokens }

type Part = Fact | null | false | undefined | ''
const kept = (parts: Part[]) => parts.filter((p): p is Fact => !!p)

// Facts to one line, with the shown language's separator.
export function joinFacts(facts: Part[]) {
  return kept(facts).map(f => f.text).join(t('sep.facts'))
}

// Plain text from a test or a caller without ids: one part, drawn as it is
// ('text'); nothing is read from the words.
const factsOf = (d: readonly Fact[] | string): Fact[] => (typeof d === 'string' ? (d.trim() ? [fact('text', d.trim())] : []) : [...d])

// The failure ids save.ts and refresh.ts pass to setFailed, each to its band
// line (band.fail.*). 'unknown' is any other stored reason.
export type FailKey = 'history-copy' | 'not-finished' | 'no-start' | 'nothing-handed' | 'not-stored' | 'could-not-finish' | 'refresh-first' | 'refresh-checked' | 'compact-skipped' | 'refresh-error' | 'unknown'
// Each failure id by itself, so tests and the boards can walk every failure.
export const FAIL_KEYS: Record<Exclude<FailKey, 'unknown'>, Exclude<FailKey, 'unknown'>> = {
  'history-copy': 'history-copy',
  'not-finished': 'not-finished',
  'no-start': 'no-start',
  'nothing-handed': 'nothing-handed',
  'not-stored': 'not-stored',
  'could-not-finish': 'could-not-finish',
  'refresh-first': 'refresh-first',
  'refresh-checked': 'refresh-checked',
  'compact-skipped': 'compact-skipped',
  'refresh-error': 'refresh-error',
}
// The older name, still read by plugin/tests/fixtures/l10n-fit.ts and
// tests/text-width.test.ts: the same id table.
export const FAIL_TEXT = FAIL_KEYS
// The failure's id from what setFailed stored.
export function failKeyOf(reason: string | null | undefined): FailKey {
  if (!reason) return 'unknown'
  return Object.prototype.hasOwnProperty.call(FAIL_KEYS, reason) ? (reason as FailKey) : 'unknown'
}

// The steps of a save and compact (refresh.ts), by id, in order: the band
// shows "step i of n" from the id's place here.
export const REFRESH_STEPS = ['saving', 'checking', 'tail', 'compacting', 'done'] as const
export type RefreshStep = (typeof REFRESH_STEPS)[number]
// A running step's state, place and count; null for no step or an unknown one.
export function refreshJobOf(step: string | null | undefined): { step: Step; index: number; count: number } | null {
  const i = REFRESH_STEPS.indexOf(step as RefreshStep)
  if (i < 0 || step === 'done') return null
  return { step: step as Exclude<RefreshStep, 'done'>, index: i + 1, count: REFRESH_STEPS.length }
}

// Which row of COPY a state shows, from the snapshot.
export type CopyId =
  | 'ready' | 'ready-no-size' | 'ready-restored' | 'restored' | 'saved'
  | 'unsaved' | 'unsaved-agents' | 'unsaved-both' | 'unsaved-first'
  | 'save-due' | 'save-due-remind' | 'save-due-chat'
  | 'saving' | 'saving-quiet' | 'saving-short' | 'saving-here' | 'saving-queued'
  | 'checking' | 'compacting-tail' | 'compacting' | 'compacting-no-size' | 'handing-off' | 'suggest-fresh'
  | 'working' | 'working-finished'
  | 'held' | 'paused' | 'warming' | 'cooling' | 'cooling-no-size' | 'asleep' | 'asleep-no-size'
  | `failed-${FailKey}`

// Everything a row needs, worked out once from the snapshot.
type C = {
  s: Snapshot
  n: number // changes since the last save, own and agents
  own: number
  agents: number
  saved: string | null // "14m ago"
  savedMs: number | null // how long ago the last save was
  sourceMs: number | null // how old the restored or carried-in save is
  size: string | null // "480k"
  pct: string | null // "50%"
  share: Fact | null // "Chat 50% full"
  shareShort: Fact | null // "50% full"
  unc: Fact | null // "3 files not committed"
  uncShort: Fact | null // "3 not committed"
  step: Fact | null // "step 2 of 5"
  stepShort: Fact | null // "2 of 5"
  warmOff: Fact | null // "keep warm off until 16:40"
}

function ctxOf(s: Snapshot): C {
  const own = s.edits
  const agents = s.agentEdits ?? 0
  const hasStep = s.stepIndex !== null && s.stepCount !== null
  const pct = s.ctx === null ? null : percent(s.ctx)
  return {
    s,
    n: own + agents,
    own,
    agents,
    saved: s.savedAt !== null ? age(s.at - s.savedAt) : null,
    savedMs: s.savedAt !== null ? s.at - s.savedAt : null,
    sourceMs: typeof s.sourceSavedAt === 'number' ? s.at - s.sourceSavedAt : null,
    size: typeof s.ctxTokens === 'number' && s.ctxTokens > 0 ? tokens(s.ctxTokens) : null,
    pct,
    share: pct === null ? null : fact('share', t('band.fact.share', { pct })),
    shareShort: pct === null ? null : fact('share', t('band.fact.shareShort', { pct })),
    unc: s.uncommitted > 0 ? fact('uncommitted', t('band.fact.uncommitted', { n: s.uncommitted })) : null,
    uncShort: s.uncommitted > 0 ? fact('uncommitted', t('band.fact.uncommittedShort', { n: s.uncommitted })) : null,
    step: hasStep ? fact('step', t('band.fact.step', { i: s.stepIndex!, n: s.stepCount! })) : null,
    stepShort: hasStep ? fact('step', t('band.fact.stepShort', { i: s.stepIndex!, n: s.stepCount! })) : null,
    warmOff: typeof s.warmPausedUntil === 'number' && s.warmPausedUntil > s.at ? fact('warm-off', t('band.fact.warmOff', { time: clock(s.warmPausedUntil) })) : null,
  }
}

const bgRunning = (c: C) => c.s.background?.n ?? 0
const bgEnded = (c: C) => Math.max(1, c.s.background?.finished ?? 1)
// Minutes until the chat cools, only while it is cooling and no ping runs.
const coolsFact = (c: C) => {
  const left = c.s.cacheLeft
  if (left === null || left <= 0 || c.s.isWarming || isKeptWarm(c.s) || left > coolLeadMs(c.s.cacheTtl)) return null
  return fact('cache', t('band.fact.coolsIn', { mins: mins(left) }))
}
const pctFact = (c: C) => (c.pct === null ? null : fact('share', t('band.fact.pct', { pct: c.pct })))
const changesFact = (c: C) => (c.n > 0 ? fact('changes', t('band.fact.changes', { n: c.n })) : null)
const unsavedFact = (c: C) => (c.n > 0 ? fact('changes', t('band.fact.unsaved', { n: c.n })) : null)
const unsavedShort = (c: C) => (c.n > 0 ? fact('unsaved-short', t('band.fact.unsavedShort', { n: c.n })) : null)
const savedFact = (c: C) => (c.savedMs !== null ? fact('save-age', aged(SAVED_AGO, c.savedMs)) : null)
const goingIn = (c: C) => (c.n > 0 ? fact('changes', t('band.fact.goingIn', { n: c.n })) : null)
const idle = () => fact('idle', t('band.fact.idle'))
// Facts the band drops by width so the facts line stays one line.
export const OPTIONAL_FACTS: ReadonlySet<string> = new Set(['idle', 'save-point', 'tasks'])
const note = (text: string) => fact('note', text)
// The save point, unless When to save is Off. isNext: after a restore.
const savesAt = (c: C, isNext = false) => (c.s.isSaveOff ? null : fact('save-point', isNext ? t('band.fact.nextSaveAt', { pct: percent(c.s.savePoint) }) : t('band.fact.savesAt', { pct: percent(c.s.savePoint) })))
// Line 1 of Save due: the share once, and the save point only when it differs.
const isPast = (c: C) => (c.s.ctx ?? 0) > c.s.savePoint
const dueL1 = (c: C) => (isPast(c) ? t('band.saveDue.past.l1', { pct: percent(c.s.ctx ?? 0), point: percent(c.s.savePoint) }) : t('band.saveDue.at.l1', { point: percent(c.s.savePoint) }))
const dueShort = (c: C) => (isPast(c) ? t('band.saveDue.past.short', { pct: percent(c.s.ctx ?? 0), point: percent(c.s.savePoint) }) : t('band.saveDue.at.l1', { point: percent(c.s.savePoint) }))
const remindL1 = (c: C) => (isPast(c) ? t('band.saveDue.remind.past.l1', { pct: percent(c.s.ctx ?? 0), point: percent(c.s.savePoint) }) : t('band.saveDue.remind.at.l1', { point: percent(c.s.savePoint) }))
const full0 = (c: C) => percent(c.s.ctx ?? 0)

// One row per state and variant: the word, line 1 in full and short (the
// short one at narrow widths, at most 40 characters with the word), the
// line 2 facts in full and short (at most 30), and line 3. Line 3 is the
// compact verdict where it adds an unseen blocker ('verdict'), Held's own
// hint ('hint'), or nothing. A fact shows on one line only.
export type Copy = {
  word: MessageRef
  line1: (c: C) => string
  short: (c: C) => string
  facts: (c: C) => Part[]
  factsShort: (c: C) => Part[]
  line3: 'verdict' | 'hint' | null
  action: { id: ActionId; label: MessageRef } | null
}
const SAVE = { id: 'save', label: ref('band.action.save') } as const
const SAVE_NOW = { id: 'save', label: ref('band.action.saveNow') } as const
const OPEN_SAVE = { id: 'open-save', label: ref('band.action.openSave') } as const
const KEEP_WARM = { id: 'keep-warm', label: ref('band.action.keepWarm') } as const
const COMPACT = { id: 'compact', label: ref('band.action.compact') } as const
const RETRY_ACTION = { id: 'retry', label: ref('band.action.retry') } as const
const SAVE_FAILED = ref('band.word.saveFailed')
const failed = (word: MessageRef, line1: () => string, short: () => string, facts: Copy['facts'], factsShort: Copy['factsShort']): Copy => ({ word, line1, short, facts, factsShort, line3: null, action: RETRY_ACTION })
const lost = (c: C) => [unsavedFact(c)]
const lostShort = (c: C) => [unsavedShort(c)]
const lastGood = (c: C) => [c.savedMs !== null && fact('last-good', aged(LAST_GOOD_AGO, c.savedMs))]
const lastGoodShort = (c: C) => [savedFact(c)]
const whole = () => [note(t('band.fact.whole'))]
const wholeShort = () => [note(ts('band.fact.whole'))]

export const COPY: Record<CopyId, Copy> = {
  // A new chat with no save and no changes. Nothing to do; saving starts on its own.
  ready: { word: ref('band.word.ready'), line1: c => (c.s.isSaveOff ? t('band.ready.off.l1') : t('band.ready.l1')), short: c => (c.s.isSaveOff ? t('band.ready.off.l1') : t('band.ready.short')), facts: c => [c.share, savesAt(c)], factsShort: c => [c.shareShort, savesAt(c)], line3: 'verdict', action: null },
  // As Ready, before the first reply gives the chat a size. Nothing to do.
  'ready-no-size': { word: ref('band.word.ready'), line1: () => t('band.readyNoSize.l1'), short: () => t('band.readyNoSize.short'), facts: c => [savesAt(c)], factsShort: c => [savesAt(c)], line3: 'verdict', action: null },
  // A chat that continued from a save (a hop), not saved here yet. Keep working; Open save shows it.
  'ready-restored': { word: ref('band.word.ready'), line1: c => (c.sourceMs !== null ? aged(CONTINUING_L1, c.sourceMs) : t('band.readyRestored.noAge.l1')), short: c => (c.sourceMs !== null ? aged(CONTINUING_SHORT, c.sourceMs) : t('band.readyRestored.noAge.short')), facts: c => [c.share, savesAt(c)], factsShort: c => [c.shareShort, savesAt(c)], line3: 'verdict', action: OPEN_SAVE },
  // For 8 s after a save was put back into the chat. Nothing to do.
  restored: { word: ref('band.word.restored'), line1: c => (c.sourceMs !== null ? aged(BACK_L1, c.sourceMs) : t('band.restored.noAge.l1')), short: c => (c.sourceMs !== null ? aged(BACK_SHORT, c.sourceMs) : t('band.restored.noAge.short')), facts: c => [c.share, savesAt(c, true)], factsShort: c => [c.shareShort, savesAt(c, true)], line3: null, action: OPEN_SAVE },
  // Everything is saved. Nothing to do; the facts line may add when replies slow.
  saved: { word: ref('band.word.saved'), line1: c => aged(SAVED_L1, c.savedMs ?? 0), short: c => aged(SAVED_SHORT, c.savedMs ?? 0), facts: c => [c.share], factsShort: c => [c.shareShort], line3: 'verdict', action: null },
  // The chat's own changes since the save, below the save point. Save when ready, or let it save.
  unsaved: { word: ref('band.word.unsaved'), line1: c => (c.saved === null ? t('band.unsaved.noSave', { n: c.n }) : t('band.unsaved.l1', { n: c.n, age: c.saved })), short: c => (c.savedMs === null ? t('band.unsaved.noSave', { n: c.n }) : t('band.unsaved.short', { n: c.n, age: duration(c.savedMs) })), facts: c => [c.unc, c.share], factsShort: c => [c.uncShort, c.shareShort], line3: 'verdict', action: SAVE },
  // Only background agents changed things since the save. Save when ready.
  'unsaved-agents': { word: ref('band.word.unsaved'), line1: c => t('band.unsavedAgents.l1', { n: c.n, age: c.saved ?? '' }), short: c => t('band.unsavedAgents.short', { n: c.n }), facts: c => [c.unc, c.share], factsShort: c => [c.uncShort, c.shareShort], line3: 'verdict', action: SAVE },
  // The chat and agents both changed things. Save when ready.
  'unsaved-both': { word: ref('band.word.unsaved'), line1: c => t('band.unsavedBoth.l1', { n: c.n, age: c.saved ?? '', agents: capped(c.agents) }), short: c => t('band.unsavedBoth.short', { n: c.n, agents: capped(c.agents) }), facts: c => [c.unc, c.share], factsShort: c => [c.uncShort, c.shareShort], line3: 'verdict', action: SAVE },
  // Changes and no save yet. Save when ready, or let the first save come.
  'unsaved-first': { word: ref('band.word.unsaved'), line1: c => t('band.unsavedFirst.l1', { n: c.n }), short: c => t('band.unsavedFirst.short', { n: c.n }), facts: c => [c.unc, c.share, savesAt(c)], factsShort: c => [c.shareShort, savesAt(c)], line3: 'verdict', action: SAVE },
  // Past the save point with changes, automatic saves on. It saves once idle; Save now does it now.
  'save-due': { word: ref('band.word.saveDue'), line1: dueL1, short: dueShort, facts: c => [unsavedFact(c), c.unc, idle()], factsShort: c => [unsavedShort(c), idle()], line3: 'verdict', action: SAVE_NOW },
  // As Save due with When to save set to Remind me (Off shows no Save due). Press Save.
  'save-due-remind': { word: ref('band.word.saveDue'), line1: remindL1, short: c => (isPast(c) ? t('band.saveDue.remind.pastShort', { pct: full0(c) }) : t('band.saveDue.remind.atShort', { point: percent(c.s.savePoint) })), facts: c => [unsavedFact(c), c.unc], factsShort: c => [unsavedShort(c), c.uncShort], line3: 'verdict', action: SAVE_NOW },
  // Past the save point, no file changes, but the chat grew since the save (or has no save yet). Same as Save due.
  'save-due-chat': { word: ref('band.word.saveDue'), line1: c => (c.s.savedAt === null ? t('band.saveDueChat.first.l1', { pct: full0(c) }) : t('band.saveDueChat.l1', { pct: full0(c) })), short: c => (c.s.savedAt === null ? t('band.saveDueChat.first.short', { pct: full0(c) }) : t('band.saveDueChat.short', { pct: full0(c) })), facts: c => [savedFact(c), c.s.isAutoSave !== false && idle()], factsShort: c => [savedFact(c)], line3: 'verdict', action: SAVE_NOW },
  // A save is being written from the cache. Keep working.
  saving: { word: ref('band.word.saving'), line1: () => t('band.saving.l1'), short: () => t('band.saving.short'), facts: c => [c.step, goingIn(c)], factsShort: c => [c.stepShort, changesFact(c)], line3: null, action: null },
  // A lighter model writes the save because the chat went quiet. Keep working.
  'saving-quiet': { word: ref('band.word.saving'), line1: () => t('band.savingQuiet.l1'), short: () => t('band.savingQuiet.short'), facts: c => [c.step, goingIn(c)], factsShort: c => [c.stepShort, changesFact(c)], line3: null, action: null },
  // A lighter model writes the save because the chat is short. Keep working.
  'saving-short': { word: ref('band.word.saving'), line1: () => t('band.savingShort.l1'), short: () => t('band.savingShort.short'), facts: c => [c.step, goingIn(c)], factsShort: c => [c.stepShort, changesFact(c)], line3: null, action: null },
  // Claude writes the save as a reply in this chat. Wait for it before the next message.
  'saving-here': { word: ref('band.word.saving'), line1: () => t('band.savingHere.l1'), short: () => t('band.savingHere.short'), facts: c => [note(t('band.fact.nextWaits')), goingIn(c)], factsShort: () => [note(ts('band.fact.nextWaits'))], line3: null, action: null },
  // The save waits for Claude's current reply to end. Nothing to do.
  'saving-queued': { word: ref('band.word.saving'), line1: () => t('band.savingQueued.l1'), short: () => t('band.savingQueued.short'), facts: c => [c.n > 0 && fact('changes', t('band.fact.toKeep', { n: c.n }))], factsShort: c => [c.n > 0 && fact('changes', t('band.fact.toKeep', { n: c.n }))], line3: null, action: null },
  // The save is checked against the chat before compacting. Nothing to do.
  checking: { word: ref('band.word.checking'), line1: () => t('band.checking.l1'), short: () => t('band.checking.short'), facts: c => [c.step, note(t('band.fact.earlierKept'))], factsShort: c => [c.stepShort, note(ts('band.fact.earlierKept'))], line3: null, action: null },
  // The last messages are kept word for word before compacting. Nothing to do.
  'compacting-tail': { word: ref('band.word.compacting'), line1: () => t('band.compactingTail.l1'), short: () => t('band.compactingTail.short'), facts: c => [c.step, note(t('band.fact.tail', { n: TAIL_N }))], factsShort: c => [c.stepShort, note(t('band.fact.tailShort', { n: TAIL_N }))], line3: null, action: null },
  // The chat is being shortened. Nothing to do; the next reply starts light.
  compacting: { word: ref('band.word.compacting'), line1: c => t('band.compacting.l1', { size: c.size ?? '' }), short: c => t('band.compacting.short', { size: c.size ?? '' }), facts: c => [c.step, note(t('band.fact.light'))], factsShort: c => [c.stepShort, note(ts('band.fact.light'))], line3: null, action: null },
  // As Compacting, before the chat has a size. Nothing to do.
  'compacting-no-size': { word: ref('band.word.compacting'), line1: () => t('band.compactingNoSize.l1'), short: () => t('band.compactingNoSize.short'), facts: c => [c.step], factsShort: c => [c.stepShort], line3: null, action: null },
  // A fresh chat is opened from the save. Nothing to do. (No live setter yet.)
  'handing-off': { word: ref('band.word.handingOff'), line1: () => t('band.handingOff.l1'), short: () => t('band.handingOff.short'), facts: c => [c.step, savedFact(c)], factsShort: c => [c.stepShort, savedFact(c)], line3: null, action: null },
  // Advice to start a fresh chat (off: model.ts sets suggest false). Press Fresh start or ignore.
  'suggest-fresh': { word: ref('band.word.freshStart'), line1: c => (c.size ? t('band.suggestFresh.l1', { size: c.size }) : t('band.suggestFresh.noSize.l1')), short: c => (c.size ? t('band.suggestFresh.short', { size: c.size }) : t('band.suggestFresh.noSize.short')), facts: c => [savedFact(c), c.share], factsShort: c => [savedFact(c), pctFact(c)], line3: null, action: { id: 'fresh-start', label: ref('band.action.freshStart') } },
  // A compaction was held because changes are unsaved. Save, or /compact again to go anyway.
  held: { word: ref('band.word.held'), line1: c => t('band.held.l1', { n: (c.s.heldEdits ?? c.own) + c.agents }), short: c => t('band.held.short', { n: (c.s.heldEdits ?? c.own) + c.agents }), facts: c => [c.unc, c.share], factsShort: c => [c.uncShort, c.shareShort], line3: 'hint', action: SAVE },
  // Automatic saves stopped: the chat stayed past the save point after compacting. Resume, or wait.
  paused: { word: ref('band.word.paused'), line1: c => t('band.paused.l1', { pct: percent(c.s.paused?.share ?? c.s.ctx ?? 0) }), short: c => t('band.paused.short', { pct: percent(c.s.paused?.share ?? c.s.ctx ?? 0) }), facts: c => [note(t('band.fact.backOn', { pct: percent(c.s.savePoint) })), unsavedFact(c)], factsShort: c => [note(t('band.fact.backOnShort', { pct: percent(c.s.savePoint) })), unsavedShort(c)], line3: null, action: { id: 'resume', label: ref('band.action.resume') } },
  // Background tasks Claude started are still running; Claude picks up when
  // they finish. Nothing to do, and no Compact while the work runs. Line 2:
  // live facts only (how full, minutes until the chat cools), never the
  // keep-warm span nor the tokens to re-read.
  working: { word: ref('band.word.working'), line1: c => t('band.working.l1', { n: bgRunning(c) }), short: c => t('band.working.short', { n: bgRunning(c) }), facts: c => [c.share, coolsFact(c)], factsShort: c => [c.shareShort, coolsFact(c)], line3: null, action: null },
  // As Working, a moment after one task finished while others still run.
  'working-finished': { word: ref('band.word.working'), line1: c => t('band.working.finished.l1', { n: bgRunning(c), ended: bgEnded(c) }), short: c => t('band.working.finished.l1', { n: bgRunning(c), ended: bgEnded(c) }), facts: c => [c.share, coolsFact(c)], factsShort: c => [c.shareShort, coolsFact(c)], line3: null, action: null },
  // Keep warm is refreshing the chat so the next reply stays quick. Nothing to do.
  warming: { word: ref('band.word.warming'), line1: c => (c.s.cacheLeft !== null && c.s.cacheLeft > 0 && isCacheShown(c.s.cacheLeft, c.s.cacheTtl) ? t('band.warming.l1', { mins: mins(c.s.cacheLeft) }) : t('band.warming.noTime')), short: c => (c.s.cacheLeft !== null && c.s.cacheLeft > 0 && isCacheShown(c.s.cacheLeft, c.s.cacheTtl) ? t('band.warming.short', { mins: mins(c.s.cacheLeft) }) : t('band.warming.noTime')), facts: c => [c.share], factsShort: c => [c.shareShort], line3: null, action: null },
  // Minutes before the next reply turns slow. Keep warm, or let it go.
  cooling: { word: ref('band.word.cooling'), line1: c => t('band.cooling.l1', { mins: mins(c.s.cacheLeft ?? 0), size: c.size ?? '' }), short: c => t('band.cooling.short', { mins: mins(c.s.cacheLeft ?? 0), size: c.size ?? '' }), facts: c => [c.warmOff, c.share, savedFact(c)], factsShort: c => (c.warmOff ? [c.warmOff] : [pctFact(c), savedFact(c)]), line3: null, action: KEEP_WARM },
  // As Cooling, before the chat has a size.
  'cooling-no-size': { word: ref('band.word.cooling'), line1: c => t('band.coolingNoSize.l1', { mins: mins(c.s.cacheLeft ?? 0) }), short: c => t('band.coolingNoSize.short', { mins: mins(c.s.cacheLeft ?? 0) }), facts: c => [c.warmOff, c.share], factsShort: c => [c.warmOff ?? c.shareShort], line3: null, action: KEEP_WARM },
  // The next reply will be slow: it re-reads the whole chat. Compact to make it light, or carry on.
  asleep: { word: ref('band.word.asleep'), line1: c => t('band.asleep.l1', { size: c.size ?? '' }), short: c => t('band.asleep.short', { size: c.size ?? '' }), facts: c => [c.warmOff ?? savedFact(c), c.share], factsShort: c => (c.warmOff ? [c.warmOff] : [savedFact(c), pctFact(c)]), line3: 'verdict', action: COMPACT },
  // As Asleep, before the chat has a size.
  'asleep-no-size': { word: ref('band.word.asleep'), line1: () => t('band.asleepNoSize.l1'), short: () => t('band.asleepNoSize.short'), facts: c => [c.warmOff ?? savedFact(c), c.share], factsShort: c => (c.warmOff ? [c.warmOff] : [savedFact(c), pctFact(c)]), line3: 'verdict', action: COMPACT },
  // The earlier save could not be copied aside, so it was left alone. Retry.
  'failed-history-copy': failed(SAVE_FAILED, () => t('band.fail.historyCopy.l1'), () => t('band.fail.historyCopy.short'), lost, lostShort),
  // The new save did not finish; the earlier one is unchanged. Retry.
  'failed-not-finished': failed(SAVE_FAILED, () => t('band.fail.notFinished.l1'), () => t('band.fail.notFinished.short'), lost, lostShort),
  // The save reply never started. Retry.
  'failed-no-start': failed(SAVE_FAILED, () => t('band.fail.noStart.l1'), () => t('band.fail.noStart.short'), lost, lostShort),
  // The save reply ended with nothing written. Retry.
  'failed-nothing-handed': failed(SAVE_FAILED, () => t('band.fail.nothingHanded.l1'), () => t('band.fail.nothingHanded.short'), lost, lostShort),
  // The save was written but not stored. Retry.
  'failed-not-stored': failed(SAVE_FAILED, () => t('band.fail.notStored.l1'), () => t('band.fail.notStored.short'), lost, lostShort),
  // The save stopped before it finished. Retry.
  'failed-could-not-finish': failed(SAVE_FAILED, () => t('band.fail.couldNotFinish.l1'), () => t('band.fail.couldNotFinish.short'), lastGood, lastGoodShort),
  // Save and compact: the first save did not write, nothing was compacted. Retry.
  'failed-refresh-first': failed(SAVE_FAILED, () => t('band.fail.refreshFirst.l1'), () => t('band.fail.refreshFirst.short'), whole, wholeShort),
  // Save and compact: the checked save did not write, nothing was compacted. Retry.
  'failed-refresh-checked': failed(SAVE_FAILED, () => t('band.fail.refreshChecked.l1'), () => t('band.fail.refreshChecked.short'), whole, wholeShort),
  // Save and compact: the save is kept but compaction was skipped. Retry, or compact later.
  'failed-compact-skipped': failed(ref('band.word.compactFailed'), () => t('band.fail.compactSkipped.l1'), () => t('band.fail.compactSkipped.short'), c => [savedFact(c), c.share], c => [savedFact(c), pctFact(c)]),
  // Save and compact stopped with an error. Retry.
  'failed-refresh-error': failed(SAVE_FAILED, () => t('band.fail.refreshError.l1'), () => t('band.fail.refreshError.short'), lastGood, lastGoodShort),
  // Any other failure. Retry.
  'failed-unknown': failed(SAVE_FAILED, () => t('band.fail.unknown.l1'), () => t('band.fail.unknown.short'), lastGood, lastGoodShort),
}

// Held's line 3, in the shown language.
export function heldHint() {
  return t('band.held.hint')
}

// One row's text for a snapshot (tests read every row this way).
export function copyText(id: CopyId, s: Snapshot) {
  const row = COPY[id]
  const c = ctxOf(s)
  return { word: tr(row.word), line1: row.line1(c), short: row.short(c), facts: joinFacts(row.facts(c)), factsShort: joinFacts(row.factsShort(c)), line3: row.line3 === 'hint' ? heldHint() : row.line3 }
}

// The row a state shows for this snapshot.
export function copyIdOf(state: StateKey, s: Snapshot): CopyId {
  const hasSize = typeof s.ctxTokens === 'number' && s.ctxTokens > 0
  const agents = s.agentEdits ?? 0
  switch (state) {
    case 'failed':
      return `failed-${failKeyOf(s.failed?.reason)}`
    case 'saving':
      if (s.isSaveQueued) return 'saving-queued'
      if (s.isCold) return 'saving-here'
      if (s.isModelSave) return s.modelSaveWhy === 'short' ? 'saving-short' : 'saving-quiet'
      return 'saving'
    case 'checking':
      return 'checking'
    case 'compacting':
      return s.step === 'tail' ? 'compacting-tail' : hasSize ? 'compacting' : 'compacting-no-size'
    case 'handing-off':
      return 'handing-off'
    case 'held':
      return 'held'
    case 'paused':
      return 'paused'
    case 'restored':
      return 'restored'
    case 'suggest-fresh':
      return 'suggest-fresh'
    case 'save-due':
      if (!hasEdits(s)) return 'save-due-chat'
      return s.isAutoSave === false ? 'save-due-remind' : 'save-due'
    case 'unsaved':
      if (s.savedAt === null) return 'unsaved-first'
      return s.edits === 0 && agents > 0 ? 'unsaved-agents' : s.edits > 0 && agents > 0 ? 'unsaved-both' : 'unsaved'
    case 'working':
      return (s.background?.finished ?? 0) > 0 ? 'working-finished' : 'working'
    case 'warming':
      return 'warming'
    case 'cooling':
      return hasSize ? 'cooling' : 'cooling-no-size'
    case 'asleep':
      return hasSize ? 'asleep' : 'asleep-no-size'
    case 'saved':
    default:
      if (s.savedAt !== null) return 'saved'
      if (s.carriedFrom) return 'ready-restored'
      return s.ctx === null ? 'ready-no-size' : 'ready'
  }
}

// Each state's words: a word, line 1 (full and short), the facts line (full
// and short) and one action, all from COPY.
export function view(state: StateKey, s: Snapshot): View {
  const id = copyIdOf(state, s)
  const row = COPY[id]
  const c = ctxOf(s)
  let action: View['action'] = row.action ? { id: row.action.id, label: tr(row.action.label) } : null
  // Saved and Restored offer Open save only when there is a file to open.
  // Working replaces Saved and keeps its button.
  if ((id === 'saved' || id === 'restored' || id === 'working' || id === 'working-finished') && s.restoredFile) action = { id: 'open-save', label: t('band.action.openSave') }
  else if (id === 'restored' && !s.restoredFile) action = null
  // Unsaved and Save due win over Working; the running work stays a live
  // fact on line 2, wide bands only (dropped first when narrow).
  const work = (state === 'unsaved' || state === 'save-due') && isBackgroundRunning(s) ? [fact('tasks', t('band.fact.tasksRunning', { n: s.background!.n }))] : []
  const facts = [...kept(row.facts(c)), ...work]
  const factsShort = kept(row.factsShort(c))
  return { state: state === 'saved' ? 'saved' : state, word: tr(row.word), sentence: row.line1(c), sentenceShort: row.short(c), detail: joinFacts(facts), detailShort: joinFacts(factsShort), facts, factsShort, action }
}

// A view with its facts replaced, the joined lines kept in step.
export function withFacts(v: View, facts: Fact[], factsShort: Fact[] = v.factsShort): View {
  return { ...v, facts, factsShort, detail: joinFacts(facts), detailShort: joinFacts(factsShort) }
}

// Pure: the band's text lines under the state line, packed to its width.
// The facts (age, file, share) and the verdict's reasons are separate parts,
// never cut mid-part: they flow onto a second line before anything is cut.
// The facts take up to 2 lines, the verdict up to 2, at most 3 in all; a
// part that still does not fit ends the last line with an ellipsis.
// Order: the facts, the long-run line, then the verdict. The long-run line ("session <id8> · day N of this work · ...") shows only
// whole, on one line, and is the first thing dropped when room runs out.
// detail: the facts by id (plain text from a test is drawn as it is).
// verdict: the verdict as data, its words made here, where it is packed.
export type BandLine = { text: string; kind: 'detail' | 'verdict' | 'longrun' }
export function bandLines(detail: readonly Fact[] | string, verdict: Verdict | string | null, maxPx: number, measure: (s: string) => number, maxLines = 3, longRun: string | null = null): BandLine[] {
  const base = bandLinesBase(factsOf(detail), verdict, maxPx, measure, maxLines)
  if (!longRun || base.length >= maxLines || measure(longRun) > maxPx) return base
  const facts = base.filter(l => l.kind === 'detail')
  return [...facts, { text: longRun, kind: 'longrun' }, ...base.filter(l => l.kind !== 'detail')]
}

function bandLinesBase(facts: Fact[], verdict: Verdict | string | null, maxPx: number, measure: (s: string) => number, maxLines = 3): BandLine[] {
  const factSep = t('sep.facts')
  const listSep = t('sep.list')
  const headSep = t('sep.head')
  const pack = (parts: string[], lead: string, kind: BandLine['kind'], room: number): BandLine[] => {
    const out: BandLine[] = []
    let cur = lead
    const between = kind === 'verdict' ? listSep : factSep
    const sep = (c: string) => (c === '' || c === lead ? (lead ? headSep : '') : between)
    for (const part of parts) {
      const next = `${cur}${sep(cur)}${part}`
      if (cur !== '' && cur !== lead && measure(next) > maxPx) {
        out.push({ text: cur, kind })
        cur = part
      } else cur = next
    }
    if (cur !== '' && cur !== lead) out.push({ text: cur, kind })
    // Lines past the room fold into the last kept one first, then each line
    // is cut at its end once: a line cut twice would end in two ellipses.
    const kept = out.slice(0, room)
    if (out.length > room) {
      const last = kept[room - 1]!
      kept[room - 1] = { ...last, text: `${last.text}${between}${out.slice(room).map(o => o.text).join(between)}` }
    }
    // A single part wider than the line is cut at its end.
    for (const o of kept) o.text = fitEnd(o.text, maxPx, measure)
    return kept
  }
  const all = facts.map(f => ({ ...f, text: f.text.trim() })).filter(f => f.text !== '')
  // Optional facts (the idle hint) leave, last first, when they would wrap
  // the facts line that fits on one line without them.
  const oneLine = (fs: Fact[]) => measure(fs.map(f => f.text).join(factSep)) <= maxPx
  let parts = all
  while (!oneLine(parts) && parts.some(f => OPTIONAL_FACTS.has(f.id))) {
    const at = parts.map(f => OPTIONAL_FACTS.has(f.id)).lastIndexOf(true)
    parts = parts.filter((_, k) => k !== at)
  }
  // Still two lines without them: the hint was not the cause, keep it.
  if (!oneLine(parts)) parts = all
  const blockers = typeof verdict === 'object' && verdict !== null && verdict.kind === 'blocked' ? verdict.blockers : null
  const head = blockers ? t('band.verdict.head') : ''
  const one = verdictText(verdict)
  const reasons = blockers ? blockers.map(blockerText) : one !== null ? [one] : []
  // The facts wrap first (up to 2 lines); the verdict takes what is left and
  // cuts its tail when it must (the Session tab has it all).
  const detailRoom = Math.max(1, Math.min(2, maxLines - (reasons.length > 0 ? 1 : 0)))
  const detailLines = parts.length > 0 ? pack(parts.map(f => f.text), '', 'detail', detailRoom) : []
  const verdictLines = reasons.length > 0 ? pack(reasons, head, 'verdict', Math.max(1, Math.min(2, maxLines - detailLines.length))) : []
  return [...detailLines, ...verdictLines].slice(0, maxLines)
}

const ELLIPSIS = '…'
// Pure: text cut at its end to a width, with an ellipsis, never inside a
// character (an emoji, a conjunct): it keeps the most whole graphemes that
// fit, at least one. Spaces and separator marks left at the end go too.
// A longer start is never narrower, so a halving search over the cut point
// finds what counting down one grapheme at a time found, in a few measures
// (a 20,000-character fact took seconds counting down).
function fitEnd(text: string, maxPx: number, measure: (s: string) => number) {
  if (measure(text) <= maxPx) return text
  const gs = graphemes(text)
  // ends[n]: where the first n graphemes end in text.
  const ends = [0]
  for (const g of gs) ends.push(ends[ends.length - 1]! + g.length)
  const cut = (n: number) => `${text.slice(0, ends[n])}${ELLIPSIS}`
  let n = 1
  let hi = gs.length
  while (n < hi) {
    const mid = (n + hi + 1) >> 1
    if (measure(cut(mid)) <= maxPx) n = mid
    else hi = mid - 1
  }
  const marks = new Set(graphemes(`${t('sep.facts')}${t('sep.list')}${t('sep.head')},·`).filter(g => g.trim() !== ''))
  while (n > 0 && (gs[n - 1]!.trim() === '' || marks.has(gs[n - 1]!))) n--
  return cut(n)
}

// The compact-readiness verdict travels as data (the band model, the boards):
// ready, Held's hint, or the blockers by id. Its words are made only where it
// is drawn (verdictText, bandLines), so two blockers that read the same in a
// language stay two blockers.
export type BlockerId = 'saving' | 'unsaved' | 'agent-unsaved' | 'working' | 'uncommitted' | 'uncommitted-hidden' | 'unchecked'
// n: the count, for uncommitted and unchecked.
export type Blocker = { id: BlockerId; n?: number }
export type Verdict = { kind: 'ready' } | { kind: 'hint' } | { kind: 'blocked'; blockers: Blocker[] }

// One blocker in the shown language.
export function blockerText(b: Blocker): string {
  switch (b.id) {
    case 'saving':
      return t('band.blocker.saving')
    case 'unsaved':
      return t('band.blocker.unsaved')
    case 'agent-unsaved':
      return t('band.blocker.agentUnsaved')
    case 'working':
      return t('band.blocker.working')
    case 'uncommitted':
      return t('band.blocker.uncommitted', { n: b.n ?? 0 })
    case 'uncommitted-hidden':
      return t('band.blocker.uncommittedHidden')
    case 'unchecked':
      return t('band.blocker.unchecked', { n: b.n ?? 0 })
  }
}

// The verdict as one line in the shown language. A plain string (a test's
// text) comes back as it is.
export function verdictText(v: Verdict | string | null | undefined): string | null {
  if (v === null || v === undefined) return null
  if (typeof v === 'string') return v
  if (v.kind === 'ready') return t('band.verdict.ready')
  if (v.kind === 'hint') return heldHint()
  return `${t('band.verdict.head')}${t('sep.head')}${v.blockers.map(blockerText).join(t('sep.list'))}`
}
// "Ready to compact": drawn dim, as nothing blocks.
export function isReadyVerdict(v: Verdict | string | null | undefined) {
  return typeof v === 'object' && v !== null && v.kind === 'ready'
}

// The compact-readiness verdict: the blockers /can-compact checks (save, turn,
// edited repos), read from the same snapshot the band draws.
export function compactVerdict(s: Snapshot, isWorking: boolean, isCountHidden = false): Verdict {
  const why: Blocker[] = []
  if (s.step === 'saving' || s.step === 'checking') why.push({ id: 'saving' })
  else if (s.edits > 0) why.push({ id: 'unsaved' })
  else if ((s.agentEdits ?? 0) > 0) why.push({ id: 'agent-unsaved' })
  if (isWorking) why.push({ id: 'working' })
  // The count follows the band's "Not committed count" setting; the blocker stays.
  if (s.uncommitted > 0) why.push(isCountHidden ? { id: 'uncommitted-hidden' } : { id: 'uncommitted', n: s.uncommitted })
  if ((s.unchecked ?? 0) > 0) why.push({ id: 'unchecked', n: s.unchecked ?? 0 })
  return why.length === 0 ? { kind: 'ready' } : { kind: 'blocked', blockers: why }
}

// The band's verdict: never in working states; Held shows its one
// instruction instead; blockers the facts line already shows are dropped.
// compactVerdict itself stays whole for /can-compact.
export function bandVerdict(state: StateKey, verdict: Verdict | null, detail: readonly Fact[] | string): Verdict | null {
  if (GROUP[state] === 'working') return null
  if (state === 'held') return { kind: 'hint' }
  if (verdict === null || verdict.kind !== 'blocked') return verdict
  const facts = factsOf(detail)
  // The change count shows on line 1 in Unsaved, on line 2 elsewhere.
  const isEditsShown = state === 'unsaved' || facts.some(f => f.id === 'changes' || f.id === 'unsaved-short')
  const hasFiles = facts.some(f => f.id === 'uncommitted')
  // A lone "Claude is still working" goes: the spinner says it. Left alone
  // only after the dedupe, it is the one new blocker and stays.
  if (verdict.blockers.length === 1 && verdict.blockers[0]!.id === 'working') return null
  const why = verdict.blockers.filter(b => !((b.id === 'unsaved' || b.id === 'agent-unsaved') && isEditsShown) && !(b.id === 'uncommitted' && hasFiles))
  if (why.length === 0) return null
  return { kind: 'blocked', blockers: why }
}

// When the verdict matters on its own: a save is due or the chat is past the save point.
export function isVerdictDue(state: StateKey, s: Snapshot) {
  return state === 'save-due' || (s.ctx ?? 0) >= s.savePoint
}

// The facts without the "not committed" count (band setting Hidden).
export function dropUncommitted(detail: readonly Fact[]): Fact[] {
  return detail.filter(f => f.id !== 'uncommitted')
}
// The view without the "not committed" count, both widths.
export function viewWithoutUncommitted(v: View): View {
  return withFacts(v, dropUncommitted(v.facts), dropUncommitted(v.factsShort))
}

export type Move = 'slide-up' | 'slide-down' | 'fade' | 'check' | 'shake' | 'fade-delay' | 'ease' | 'swap'

// docs/states.md "Transitions". The engine swaps trees without tweening, so
// the band uses the move only to pick still vs animated art; the table stays
// the single record of intent.
export function transition(prev: StateKey | null, next: StateKey, isReduced: boolean): Move {
  if (isReduced || prev === null || prev === next) return 'swap'
  const a = GROUP[prev]
  const b = GROUP[next]
  if (b === 'working') return 'fade'
  if (a === 'working' && (b === 'rest' || b === 'arrival')) return 'check'
  if (a === 'working' && b === 'fault') return 'shake'
  if (b === 'attention' || b === 'advice' || b === 'guard') return 'fade-delay'
  if (a === 'attention' && b === 'rest') return 'ease'
  return 'fade'
}

// While Claude works, the band does not jump into a nudge (attention or
// advice): an edit mid-turn reads as a glitch. The nudge lands when the turn
// ends. Work, faults and guards still show at once.
export function shownState(prev: StateKey | null, next: StateKey, isWorking: boolean): StateKey {
  if (!isWorking || prev === null || prev === next) return next
  const b = GROUP[next]
  if ((b === 'attention' || b === 'advice') && GROUP[prev] !== b) return prev
  return next
}

// Claude working is a modifier, not a state. A band frozen while Claude works
// reads as broken, so every state keeps its calm loop; isWorking only queues presses.
export function isAnimated(state: StateKey, isWorking: boolean, isMotionOn: boolean) {
  void state
  void isWorking
  return isMotionOn
}

// Terminal fallback: one glyph per state (no Svg there).
export const GLYPH: Record<StateKey, string> = {
  unsaved: '○',
  'save-due': '◉',
  saving: '◌',
  checking: '◎',
  compacting: '»',
  'handing-off': '→',
  held: '‖',
  paused: '‖',
  restored: '↓',
  'suggest-fresh': '✦',
  working: '≈',
  warming: '▲',
  cooling: '❄',
  asleep: 'z',
  failed: '✕',
  saved: '✓',
}
