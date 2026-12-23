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

import type { StateKey } from './theme'
import { shortTokens } from './i18n/format'
import { clock, count, duration, percent, ref, t, tokens, tr, ts, type MessageRef } from './i18n/index'
import { graphemes } from './svg-kit'

export type Step = 'saving' | 'checking' | 'tail' | 'compacting' | 'clearing' | 'seeding' | null

export type Snapshot = {
  ctx: number | null
  ctxTokens?: number | null
  cacheLeft: number | null
  cacheTtl?: number | null
  isWarming: boolean
  keptWarm?: string | null
  edits: number
  agentEdits?: number
  uncommitted: number
  unchecked?: number
  savedAt: number | null
  step: Step
  stepIndex: number | null
  stepCount: number | null
  isCold: boolean
  isSaveQueued?: boolean
  isModelSave?: boolean
  lastReplyAt?: number | null
  modelSaveWhy?: 'cold' | 'short' | null
  heldEdits: number | null
  paused: { share: number } | null
  failed: { reason: string } | null
  restoredAt: number | null
  restoredFile: string | null
  sourceSavedAt?: number | null
  chatGrew?: boolean
  warmPausedUntil?: number | null
  isAutoSave?: boolean
  isSaveOff?: boolean
  isAheadOn?: boolean
  carriedFrom?: string | null
  background?: { n: number; finished: number } | null
  suggest: boolean
  savePoint: number
  at: number
}

export type Group = 'fault' | 'working' | 'guard' | 'arrival' | 'advice' | 'attention' | 'cache' | 'rest'

export type ActionId = 'save' | 'resume' | 'open-save' | 'fresh-start' | 'keep-warm' | 'compact' | 'retry'

export type FactId = 'share' | 'save-point' | 'save-age' | 'last-good' | 'changes' | 'unsaved-short' | 'uncommitted' | 'step' | 'warm-off' | 'idle' | 'note' | 'cache' | 'kept-warm' | 'tasks' | 'pick' | 'paused' | 'tip' | 'text'
export type Fact = { id: FactId; text: string }
const fact = (id: FactId, text: string): Fact => ({ id, text })

export type View = {
  state: StateKey
  word: string
  sentence: string
  sentenceShort: string
  detail: string
  detailShort: string
  facts: Fact[]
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

export const RESTORED_MS = 8_000
export const ASLEEP_MIN_CTX = 30
export const TAIL_N = 10

const HOUR_MS = 60 * 60_000
export function coolLeadMs(ttl: number | null | undefined) {
  return (ttl ?? HOUR_MS) >= HOUR_MS ? 6 * 60_000 : 75_000
}
export function isShortCache(ttl: number | null | undefined) {
  return (ttl ?? HOUR_MS) < HOUR_MS
}
export const SHORT_KEEP_MS = 45 * 60_000
export const SAVE_FORK_MIN_MS = 2 * 60_000

export type CacheTemp = 'warm' | 'cooling' | 'cold'
export function cacheTemp(left: number | null, ttl: number | null | undefined, isWarming = false): CacheTemp | null {
  if (left === null) return null
  if (left <= 0) return 'cold'
  if (isWarming) return 'warm'
  return left <= coolLeadMs(ttl) ? 'cooling' : 'warm'
}

export function isCacheShown(left: number | null, ttl: number | null | undefined) {
  if (left === null) return false
  return left <= (ttl ?? HOUR_MS) / 2
}

export function cacheFact(state: StateKey, left: number | null, ttl: number | null | undefined, isWarming = false): string | null {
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
  if (s.suggest && s.savedAt !== null && !hasEdits(s) && !isBackgroundRunning(s)) return 'suggest-fresh'
  if (s.isSaveOff !== true && (hasEdits(s) || s.chatGrew === true) && (s.ctx ?? 0) >= s.savePoint) return 'save-due'
  if (hasEdits(s)) return 'unsaved'
  if (isBackgroundRunning(s)) return 'working'
  if (s.isWarming || isKeptWarm(s)) return 'warming'
  if (s.cacheLeft !== null && s.cacheLeft <= 0 && (s.ctx ?? 0) >= ASLEEP_MIN_CTX) return 'asleep'
  if (s.cacheLeft !== null && s.cacheLeft > 0 && s.cacheLeft <= coolLeadMs(s.cacheTtl)) return 'cooling'
  return 'saved'
}

export function isBackgroundRunning(s: Snapshot) {
  return (s.background?.n ?? 0) > 0
}

export function isKeptWarm(s: Snapshot) {
  return typeof s.keptWarm === 'string' && s.keptWarm !== '' && s.keptWarm !== 'off'
}

export function keptWarmShort(keepWarm: string, ttl?: number | null): string {
  if (keepWarm === 'off') return ts('drawer.kept.off')
  if (isShortCache(ttl)) return ts('drawer.kept.upTo.other', { span: mins(SHORT_KEEP_MS) })
  if (keepWarm === 'inf') return ts('drawer.kept.always')
  if (keepWarm === '1h') return ts('drawer.kept.upTo.1h')
  if (keepWarm === '3h') return ts('drawer.kept.upTo.3h')
  if (keepWarm === '8h') return ts('drawer.kept.upTo.8h')
  if (keepWarm === '24h') return ts('drawer.kept.upTo.24h')
  return ts('drawer.kept.upTo.other', { span: warmSpan(keepWarm) })
}
export function keptWarmWords(keepWarm: string, ttl?: number | null): string {
  if (keepWarm === 'off') return t('drawer.kept.off')
  if (isShortCache(ttl)) return t('drawer.kept.upTo.other', { span: mins(SHORT_KEEP_MS) })
  if (keepWarm === 'inf') return t('drawer.kept.always')
  if (keepWarm === '1h') return t('drawer.kept.upTo.1h')
  if (keepWarm === '3h') return t('drawer.kept.upTo.3h')
  if (keepWarm === '8h') return t('drawer.kept.upTo.8h')
  if (keepWarm === '24h') return t('drawer.kept.upTo.24h')
  return t('drawer.kept.upTo.other', { span: warmSpan(keepWarm) })
}
function warmSpan(keepWarm: string): string {
  if (keepWarm === '2d') return t('native.card.warm.2d')
  if (keepWarm === '3d') return t('native.card.warm.3d')
  if (keepWarm === '1w') return t('native.card.warm.1w')
  return keepWarm
}

export const EDITS_CAP = 99
const capped = (n: number) => (n > EDITS_CAP ? t('band.count.over', { max: EDITS_CAP }) : count(n))

export function hasEdits(s: Snapshot) {
  return s.edits > 0 || (s.agentEdits ?? 0) > 0
}

type Age = { unit: 'now' } | { unit: 'minutes' | 'hours' | 'days'; n: number }
function ageOf(ms: number): Age {
  const m = Math.floor(Math.max(0, ms) / 60_000)
  if (m < 1) return { unit: 'now' }
  if (m < 60) return { unit: 'minutes', n: m }
  const h = Math.floor(m / 60)
  return h < 24 ? { unit: 'hours', n: h } : { unit: 'days', n: Math.floor(h / 24) }
}

export function age(ms: number) {
  const a = ageOf(ms)
  if (a.unit === 'now') return t('band.age.now')
  if (a.unit === 'minutes') return t('band.age.minutes', { n: a.n })
  return a.unit === 'hours' ? t('band.age.hours', { n: a.n }) : t('band.age.days', { n: a.n })
}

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

function mins(ms: number) {
  return t('dur.minutes', { n: Math.max(1, Math.ceil(ms / 60_000)) })
}

export { shortTokens }

type Part = Fact | null | false | undefined | ''
const kept = (parts: Part[]) => parts.filter((p): p is Fact => !!p)

export function joinFacts(facts: Part[]) {
  return kept(facts).map(f => f.text).join(t('sep.facts'))
}

const factsOf = (d: readonly Fact[] | string): Fact[] => (typeof d === 'string' ? (d.trim() ? [fact('text', d.trim())] : []) : [...d])

export type FailKey = 'history-copy' | 'not-finished' | 'no-start' | 'nothing-handed' | 'not-stored' | 'could-not-finish' | 'refresh-first' | 'refresh-checked' | 'compact-skipped' | 'refresh-error' | 'unknown'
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
export const FAIL_TEXT = FAIL_KEYS
export function failKeyOf(reason: string | null | undefined): FailKey {
  if (!reason) return 'unknown'
  return Object.prototype.hasOwnProperty.call(FAIL_KEYS, reason) ? (reason as FailKey) : 'unknown'
}

export const REFRESH_STEPS = ['saving', 'checking', 'tail', 'compacting', 'done'] as const
export type RefreshStep = (typeof REFRESH_STEPS)[number]
export function refreshJobOf(step: string | null | undefined): { step: Step; index: number; count: number } | null {
  const i = REFRESH_STEPS.indexOf(step as RefreshStep)
  if (i < 0 || step === 'done') return null
  return { step: step as Exclude<RefreshStep, 'done'>, index: i + 1, count: REFRESH_STEPS.length }
}

export type CopyId =
  | 'ready' | 'ready-no-size' | 'ready-restored' | 'restored' | 'saved'
  | 'unsaved' | 'unsaved-agents' | 'unsaved-both' | 'unsaved-first'
  | 'save-due' | 'save-due-remind' | 'save-due-chat'
  | 'saving' | 'saving-quiet' | 'saving-short' | 'saving-here' | 'saving-queued'
  | 'checking' | 'compacting-tail' | 'compacting' | 'compacting-no-size' | 'handing-off' | 'suggest-fresh'
  | 'working' | 'working-finished'
  | 'held' | 'paused' | 'warming' | 'cooling' | 'cooling-no-size' | 'asleep' | 'asleep-no-size'
  | `failed-${FailKey}`

type C = {
  s: Snapshot
  n: number
  own: number
  agents: number
  saved: string | null
  savedMs: number | null
  sourceMs: number | null
  size: string | null
  pct: string | null
  share: Fact | null
  shareShort: Fact | null
  unc: Fact | null
  uncShort: Fact | null
  step: Fact | null
  stepShort: Fact | null
  warmOff: Fact | null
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
export const OPTIONAL_FACTS: ReadonlySet<string> = new Set(['idle', 'save-point', 'tasks'])
const note = (text: string) => fact('note', text)
const savesAt = (c: C, isNext = false) => (c.s.isSaveOff || c.s.isAheadOn ? null : fact('save-point', isNext ? t('band.fact.nextSaveAt', { pct: percent(c.s.savePoint) }) : t('band.fact.savesAt', { pct: percent(c.s.savePoint) })))
const isPast = (c: C) => (c.s.ctx ?? 0) > c.s.savePoint
const dueL1 = (c: C) => (isPast(c) ? t('band.saveDue.past.l1', { pct: percent(c.s.ctx ?? 0), point: percent(c.s.savePoint) }) : t('band.saveDue.at.l1', { point: percent(c.s.savePoint) }))
const dueShort = (c: C) => (isPast(c) ? t('band.saveDue.past.short', { pct: percent(c.s.ctx ?? 0), point: percent(c.s.savePoint) }) : t('band.saveDue.at.l1', { point: percent(c.s.savePoint) }))
const remindL1 = (c: C) => (isPast(c) ? t('band.saveDue.remind.past.l1', { pct: percent(c.s.ctx ?? 0), point: percent(c.s.savePoint) }) : t('band.saveDue.remind.at.l1', { point: percent(c.s.savePoint) }))
const full0 = (c: C) => percent(c.s.ctx ?? 0)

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
  ready: { word: ref('band.word.ready'), line1: c => (c.s.isSaveOff ? t('band.ready.off.l1') : t('band.ready.l1')), short: c => (c.s.isSaveOff ? t('band.ready.off.l1') : t('band.ready.short')), facts: c => [c.share, savesAt(c)], factsShort: c => [c.shareShort, savesAt(c)], line3: 'verdict', action: null },
  'ready-no-size': { word: ref('band.word.ready'), line1: () => t('band.readyNoSize.l1'), short: () => t('band.readyNoSize.short'), facts: c => [savesAt(c)], factsShort: c => [savesAt(c)], line3: 'verdict', action: null },
  'ready-restored': { word: ref('band.word.ready'), line1: c => (c.sourceMs !== null ? aged(CONTINUING_L1, c.sourceMs) : t('band.readyRestored.noAge.l1')), short: c => (c.sourceMs !== null ? aged(CONTINUING_SHORT, c.sourceMs) : t('band.readyRestored.noAge.short')), facts: c => [c.share, savesAt(c)], factsShort: c => [c.shareShort, savesAt(c)], line3: 'verdict', action: OPEN_SAVE },
  restored: { word: ref('band.word.restored'), line1: c => (c.sourceMs !== null ? aged(BACK_L1, c.sourceMs) : t('band.restored.noAge.l1')), short: c => (c.sourceMs !== null ? aged(BACK_SHORT, c.sourceMs) : t('band.restored.noAge.short')), facts: c => [c.share, savesAt(c, true)], factsShort: c => [c.shareShort, savesAt(c, true)], line3: null, action: OPEN_SAVE },
  saved: { word: ref('band.word.saved'), line1: c => aged(SAVED_L1, c.savedMs ?? 0), short: c => aged(SAVED_SHORT, c.savedMs ?? 0), facts: c => [c.share], factsShort: c => [c.shareShort], line3: 'verdict', action: null },
  unsaved: { word: ref('band.word.unsaved'), line1: c => (c.saved === null ? t('band.unsaved.noSave', { n: c.n }) : t('band.unsaved.l1', { n: c.n, age: c.saved })), short: c => (c.savedMs === null ? t('band.unsaved.noSave', { n: c.n }) : t('band.unsaved.short', { n: c.n, age: duration(c.savedMs) })), facts: c => [c.unc, c.share], factsShort: c => [c.uncShort, c.shareShort], line3: 'verdict', action: SAVE },
  'unsaved-agents': { word: ref('band.word.unsaved'), line1: c => t('band.unsavedAgents.l1', { n: c.n, age: c.saved ?? '' }), short: c => t('band.unsavedAgents.short', { n: c.n }), facts: c => [c.unc, c.share], factsShort: c => [c.uncShort, c.shareShort], line3: 'verdict', action: SAVE },
  'unsaved-both': { word: ref('band.word.unsaved'), line1: c => t('band.unsavedBoth.l1', { n: c.n, age: c.saved ?? '', agents: capped(c.agents) }), short: c => t('band.unsavedBoth.short', { n: c.n, agents: capped(c.agents) }), facts: c => [c.unc, c.share], factsShort: c => [c.uncShort, c.shareShort], line3: 'verdict', action: SAVE },
  'unsaved-first': { word: ref('band.word.unsaved'), line1: c => t('band.unsavedFirst.l1', { n: c.n }), short: c => t('band.unsavedFirst.short', { n: c.n }), facts: c => [c.unc, c.share, savesAt(c)], factsShort: c => [c.shareShort, savesAt(c)], line3: 'verdict', action: SAVE },
  'save-due': { word: ref('band.word.saveDue'), line1: dueL1, short: dueShort, facts: c => [unsavedFact(c), c.unc, idle()], factsShort: c => [unsavedShort(c), idle()], line3: 'verdict', action: SAVE_NOW },
  'save-due-remind': { word: ref('band.word.saveDue'), line1: remindL1, short: c => (isPast(c) ? t('band.saveDue.remind.pastShort', { pct: full0(c) }) : t('band.saveDue.remind.atShort', { point: percent(c.s.savePoint) })), facts: c => [unsavedFact(c), c.unc], factsShort: c => [unsavedShort(c), c.uncShort], line3: 'verdict', action: SAVE_NOW },
  'save-due-chat': { word: ref('band.word.saveDue'), line1: c => (c.s.savedAt === null ? t('band.saveDueChat.first.l1', { pct: full0(c) }) : t('band.saveDueChat.l1', { pct: full0(c) })), short: c => (c.s.savedAt === null ? t('band.saveDueChat.first.short', { pct: full0(c) }) : t('band.saveDueChat.short', { pct: full0(c) })), facts: c => [savedFact(c), c.s.isAutoSave !== false && idle()], factsShort: c => [savedFact(c)], line3: 'verdict', action: SAVE_NOW },
  saving: { word: ref('band.word.saving'), line1: () => t('band.saving.l1'), short: () => t('band.saving.short'), facts: c => [c.step, goingIn(c)], factsShort: c => [c.stepShort, changesFact(c)], line3: null, action: null },
  'saving-quiet': { word: ref('band.word.saving'), line1: () => t('band.savingQuiet.l1'), short: () => t('band.savingQuiet.short'), facts: c => [c.step, goingIn(c)], factsShort: c => [c.stepShort, changesFact(c)], line3: null, action: null },
  'saving-short': { word: ref('band.word.saving'), line1: () => t('band.savingShort.l1'), short: () => t('band.savingShort.short'), facts: c => [c.step, goingIn(c)], factsShort: c => [c.stepShort, changesFact(c)], line3: null, action: null },
  'saving-here': { word: ref('band.word.saving'), line1: () => t('band.savingHere.l1'), short: () => t('band.savingHere.short'), facts: c => [note(t('band.fact.nextWaits')), goingIn(c)], factsShort: () => [note(ts('band.fact.nextWaits'))], line3: null, action: null },
  'saving-queued': { word: ref('band.word.saving'), line1: () => t('band.savingQueued.l1'), short: () => t('band.savingQueued.short'), facts: c => [c.n > 0 && fact('changes', t('band.fact.toKeep', { n: c.n }))], factsShort: c => [c.n > 0 && fact('changes', t('band.fact.toKeep', { n: c.n }))], line3: null, action: null },
  checking: { word: ref('band.word.checking'), line1: () => t('band.checking.l1'), short: () => t('band.checking.short'), facts: c => [c.step, note(t('band.fact.earlierKept'))], factsShort: c => [c.stepShort, note(ts('band.fact.earlierKept'))], line3: null, action: null },
  'compacting-tail': { word: ref('band.word.compacting'), line1: () => t('band.compactingTail.l1'), short: () => t('band.compactingTail.short'), facts: c => [c.step, note(t('band.fact.tail', { n: TAIL_N }))], factsShort: c => [c.stepShort, note(t('band.fact.tailShort', { n: TAIL_N }))], line3: null, action: null },
  compacting: { word: ref('band.word.compacting'), line1: c => t('band.compacting.l1', { size: c.size ?? '' }), short: c => t('band.compacting.short', { size: c.size ?? '' }), facts: c => [c.step, note(t('band.fact.light'))], factsShort: c => [c.stepShort, note(ts('band.fact.light'))], line3: null, action: null },
  'compacting-no-size': { word: ref('band.word.compacting'), line1: () => t('band.compactingNoSize.l1'), short: () => t('band.compactingNoSize.short'), facts: c => [c.step], factsShort: c => [c.stepShort], line3: null, action: null },
  'handing-off': { word: ref('band.word.handingOff'), line1: () => t('band.handingOff.l1'), short: () => t('band.handingOff.short'), facts: c => [c.step, savedFact(c)], factsShort: c => [c.stepShort, savedFact(c)], line3: null, action: null },
  'suggest-fresh': { word: ref('band.word.freshStart'), line1: c => (c.size ? t('band.suggestFresh.l1', { size: c.size }) : t('band.suggestFresh.noSize.l1')), short: c => (c.size ? t('band.suggestFresh.short', { size: c.size }) : t('band.suggestFresh.noSize.short')), facts: c => [savedFact(c), c.share], factsShort: c => [savedFact(c), pctFact(c)], line3: null, action: { id: 'fresh-start', label: ref('band.action.freshStart') } },
  held: { word: ref('band.word.held'), line1: c => t('band.held.l1', { n: (c.s.heldEdits ?? c.own) + c.agents }), short: c => t('band.held.short', { n: (c.s.heldEdits ?? c.own) + c.agents }), facts: c => [c.unc, c.share], factsShort: c => [c.uncShort, c.shareShort], line3: 'hint', action: SAVE },
  paused: { word: ref('band.word.paused'), line1: c => t('band.paused.l1', { pct: percent(c.s.paused?.share ?? c.s.ctx ?? 0) }), short: c => t('band.paused.short', { pct: percent(c.s.paused?.share ?? c.s.ctx ?? 0) }), facts: c => [note(t('band.fact.backOn', { pct: percent(c.s.savePoint) })), unsavedFact(c)], factsShort: c => [note(t('band.fact.backOnShort', { pct: percent(c.s.savePoint) })), unsavedShort(c)], line3: null, action: { id: 'resume', label: ref('band.action.resume') } },
  working: { word: ref('band.word.working'), line1: c => t('band.working.l1', { n: bgRunning(c) }), short: c => t('band.working.short', { n: bgRunning(c) }), facts: c => [c.share, coolsFact(c)], factsShort: c => [c.shareShort, coolsFact(c)], line3: null, action: null },
  'working-finished': { word: ref('band.word.working'), line1: c => t('band.working.finished.l1', { n: bgRunning(c), ended: bgEnded(c) }), short: c => t('band.working.finished.l1', { n: bgRunning(c), ended: bgEnded(c) }), facts: c => [c.share, coolsFact(c)], factsShort: c => [c.shareShort, coolsFact(c)], line3: null, action: null },
  warming: { word: ref('band.word.warming'), line1: c => (c.s.cacheLeft !== null && c.s.cacheLeft > 0 && isCacheShown(c.s.cacheLeft, c.s.cacheTtl) ? t('band.warming.l1', { mins: mins(c.s.cacheLeft) }) : t('band.warming.noTime')), short: c => (c.s.cacheLeft !== null && c.s.cacheLeft > 0 && isCacheShown(c.s.cacheLeft, c.s.cacheTtl) ? t('band.warming.short', { mins: mins(c.s.cacheLeft) }) : t('band.warming.noTime')), facts: c => [c.share], factsShort: c => [c.shareShort], line3: null, action: null },
  cooling: { word: ref('band.word.cooling'), line1: c => t('band.cooling.l1', { mins: mins(c.s.cacheLeft ?? 0), size: c.size ?? '' }), short: c => t('band.cooling.short', { mins: mins(c.s.cacheLeft ?? 0), size: c.size ?? '' }), facts: c => [c.warmOff, c.share, savedFact(c)], factsShort: c => (c.warmOff ? [c.warmOff] : [pctFact(c), savedFact(c)]), line3: null, action: KEEP_WARM },
  'cooling-no-size': { word: ref('band.word.cooling'), line1: c => t('band.coolingNoSize.l1', { mins: mins(c.s.cacheLeft ?? 0) }), short: c => t('band.coolingNoSize.short', { mins: mins(c.s.cacheLeft ?? 0) }), facts: c => [c.warmOff, c.share], factsShort: c => [c.warmOff ?? c.shareShort], line3: null, action: KEEP_WARM },
  asleep: { word: ref('band.word.asleep'), line1: c => t('band.asleep.l1', { size: c.size ?? '' }), short: c => t('band.asleep.short', { size: c.size ?? '' }), facts: c => [c.warmOff ?? savedFact(c), c.share], factsShort: c => (c.warmOff ? [c.warmOff] : [savedFact(c), pctFact(c)]), line3: 'verdict', action: COMPACT },
  'asleep-no-size': { word: ref('band.word.asleep'), line1: () => t('band.asleepNoSize.l1'), short: () => t('band.asleepNoSize.short'), facts: c => [c.warmOff ?? savedFact(c), c.share], factsShort: c => (c.warmOff ? [c.warmOff] : [savedFact(c), pctFact(c)]), line3: 'verdict', action: COMPACT },
  'failed-history-copy': failed(SAVE_FAILED, () => t('band.fail.historyCopy.l1'), () => t('band.fail.historyCopy.short'), lost, lostShort),
  'failed-not-finished': failed(SAVE_FAILED, () => t('band.fail.notFinished.l1'), () => t('band.fail.notFinished.short'), lost, lostShort),
  'failed-no-start': failed(SAVE_FAILED, () => t('band.fail.noStart.l1'), () => t('band.fail.noStart.short'), lost, lostShort),
  'failed-nothing-handed': failed(SAVE_FAILED, () => t('band.fail.nothingHanded.l1'), () => t('band.fail.nothingHanded.short'), lost, lostShort),
  'failed-not-stored': failed(SAVE_FAILED, () => t('band.fail.notStored.l1'), () => t('band.fail.notStored.short'), lost, lostShort),
  'failed-could-not-finish': failed(SAVE_FAILED, () => t('band.fail.couldNotFinish.l1'), () => t('band.fail.couldNotFinish.short'), lastGood, lastGoodShort),
  'failed-refresh-first': failed(SAVE_FAILED, () => t('band.fail.refreshFirst.l1'), () => t('band.fail.refreshFirst.short'), whole, wholeShort),
  'failed-refresh-checked': failed(SAVE_FAILED, () => t('band.fail.refreshChecked.l1'), () => t('band.fail.refreshChecked.short'), whole, wholeShort),
  'failed-compact-skipped': failed(ref('band.word.compactFailed'), () => t('band.fail.compactSkipped.l1'), () => t('band.fail.compactSkipped.short'), c => [savedFact(c), c.share], c => [savedFact(c), pctFact(c)]),
  'failed-refresh-error': failed(SAVE_FAILED, () => t('band.fail.refreshError.l1'), () => t('band.fail.refreshError.short'), lastGood, lastGoodShort),
  'failed-unknown': failed(SAVE_FAILED, () => t('band.fail.unknown.l1'), () => t('band.fail.unknown.short'), lastGood, lastGoodShort),
}

export function heldHint() {
  return t('band.held.hint')
}

export function copyText(id: CopyId, s: Snapshot) {
  const row = COPY[id]
  const c = ctxOf(s)
  return { word: tr(row.word), line1: row.line1(c), short: row.short(c), facts: joinFacts(row.facts(c)), factsShort: joinFacts(row.factsShort(c)), line3: row.line3 === 'hint' ? heldHint() : row.line3 }
}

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

export function view(state: StateKey, s: Snapshot): View {
  const id = copyIdOf(state, s)
  const row = COPY[id]
  const c = ctxOf(s)
  let action: View['action'] = row.action ? { id: row.action.id, label: tr(row.action.label) } : null
  if ((id === 'saved' || id === 'restored' || id === 'working' || id === 'working-finished') && s.restoredFile) action = { id: 'open-save', label: t('band.action.openSave') }
  else if (id === 'restored' && !s.restoredFile) action = null
  const work = (state === 'unsaved' || state === 'save-due') && isBackgroundRunning(s) ? [fact('tasks', t('band.fact.tasksRunning', { n: s.background!.n }))] : []
  const facts = [...kept(row.facts(c)), ...work]
  const factsShort = kept(row.factsShort(c))
  return { state: state === 'saved' ? 'saved' : state, word: tr(row.word), sentence: row.line1(c), sentenceShort: row.short(c), detail: joinFacts(facts), detailShort: joinFacts(factsShort), facts, factsShort, action }
}

export function withFacts(v: View, facts: Fact[], factsShort: Fact[] = v.factsShort): View {
  return { ...v, facts, factsShort, detail: joinFacts(facts), detailShort: joinFacts(factsShort) }
}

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
    const kept = out.slice(0, room)
    if (out.length > room) {
      const last = kept[room - 1]!
      kept[room - 1] = { ...last, text: `${last.text}${between}${out.slice(room).map(o => o.text).join(between)}` }
    }
    for (const o of kept) o.text = fitEnd(o.text, maxPx, measure)
    return kept
  }
  const all = facts.map(f => ({ ...f, text: f.text.trim() })).filter(f => f.text !== '')
  const oneLine = (fs: Fact[]) => measure(fs.map(f => f.text).join(factSep)) <= maxPx
  let parts = all
  while (!oneLine(parts) && parts.some(f => OPTIONAL_FACTS.has(f.id))) {
    const at = parts.map(f => OPTIONAL_FACTS.has(f.id)).lastIndexOf(true)
    parts = parts.filter((_, k) => k !== at)
  }
  if (!oneLine(parts)) parts = all
  const blockers = typeof verdict === 'object' && verdict !== null && verdict.kind === 'blocked' ? verdict.blockers : null
  const head = blockers ? t('band.verdict.head') : ''
  const one = verdictText(verdict)
  const reasons = blockers ? blockers.map(blockerText) : one !== null ? [one] : []
  const detailRoom = Math.max(1, Math.min(2, maxLines - (reasons.length > 0 ? 1 : 0)))
  const detailLines = parts.length > 0 ? pack(parts.map(f => f.text), '', 'detail', detailRoom) : []
  const verdictLines = reasons.length > 0 ? pack(reasons, head, 'verdict', Math.max(1, Math.min(2, maxLines - detailLines.length))) : []
  return [...detailLines, ...verdictLines].slice(0, maxLines)
}

const ELLIPSIS = '…'
function fitEnd(text: string, maxPx: number, measure: (s: string) => number) {
  if (measure(text) <= maxPx) return text
  const gs = graphemes(text)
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

export type BlockerId = 'saving' | 'unsaved' | 'agent-unsaved' | 'working' | 'uncommitted' | 'uncommitted-hidden' | 'unchecked'
export type Blocker = { id: BlockerId; n?: number }
export type Verdict = { kind: 'ready' } | { kind: 'hint' } | { kind: 'blocked'; blockers: Blocker[] }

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

export function verdictText(v: Verdict | string | null | undefined): string | null {
  if (v === null || v === undefined) return null
  if (typeof v === 'string') return v
  if (v.kind === 'ready') return t('band.verdict.ready')
  if (v.kind === 'hint') return heldHint()
  return `${t('band.verdict.head')}${t('sep.head')}${v.blockers.map(blockerText).join(t('sep.list'))}`
}
export function isReadyVerdict(v: Verdict | string | null | undefined) {
  return typeof v === 'object' && v !== null && v.kind === 'ready'
}

export function compactVerdict(s: Snapshot, isWorking: boolean, isCountHidden = false): Verdict {
  const why: Blocker[] = []
  if (s.step === 'saving' || s.step === 'checking') why.push({ id: 'saving' })
  else if (s.edits > 0) why.push({ id: 'unsaved' })
  else if ((s.agentEdits ?? 0) > 0) why.push({ id: 'agent-unsaved' })
  if (isWorking) why.push({ id: 'working' })
  if (s.uncommitted > 0) why.push(isCountHidden ? { id: 'uncommitted-hidden' } : { id: 'uncommitted', n: s.uncommitted })
  if ((s.unchecked ?? 0) > 0) why.push({ id: 'unchecked', n: s.unchecked ?? 0 })
  return why.length === 0 ? { kind: 'ready' } : { kind: 'blocked', blockers: why }
}

export function bandVerdict(state: StateKey, verdict: Verdict | null, detail: readonly Fact[] | string): Verdict | null {
  if (GROUP[state] === 'working') return null
  if (state === 'held') return { kind: 'hint' }
  if (verdict === null || verdict.kind !== 'blocked') return verdict
  const facts = factsOf(detail)
  const isEditsShown = state === 'unsaved' || facts.some(f => f.id === 'changes' || f.id === 'unsaved-short')
  const hasFiles = facts.some(f => f.id === 'uncommitted')
  if (verdict.blockers.length === 1 && verdict.blockers[0]!.id === 'working') return null
  const why = verdict.blockers.filter(b => !((b.id === 'unsaved' || b.id === 'agent-unsaved') && isEditsShown) && !(b.id === 'uncommitted' && hasFiles))
  if (why.length === 0) return null
  return { kind: 'blocked', blockers: why }
}

export function isVerdictDue(state: StateKey, s: Snapshot) {
  return state === 'save-due' || (s.ctx ?? 0) >= s.savePoint
}

export function dropUncommitted(detail: readonly Fact[]): Fact[] {
  return detail.filter(f => f.id !== 'uncommitted')
}
export function viewWithoutUncommitted(v: View): View {
  return withFacts(v, dropUncommitted(v.facts), dropUncommitted(v.factsShort))
}

export type Move = 'slide-up' | 'slide-down' | 'fade' | 'check' | 'shake' | 'fade-delay' | 'ease' | 'swap'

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

export function shownState(prev: StateKey | null, next: StateKey, isWorking: boolean): StateKey {
  if (!isWorking || prev === null || prev === next) return next
  const b = GROUP[next]
  if ((b === 'attention' || b === 'advice') && GROUP[prev] !== b) return prev
  return next
}

export function isAnimated(state: StateKey, isWorking: boolean, isMotionOn: boolean) {
  void state
  void isWorking
  return isMotionOn
}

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
