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

import { expect, test } from 'claude-code/testing'
import { cacheAfterStep, isSameModel } from '../hooks/edits'
import { bandLines, compactVerdict, derive, dropUncommitted, EDITS_CAP, isAnimated, refreshJobOf, REFRESH_STEPS, shortTokens, shownState, type Snapshot, transition, verdictText, view } from '../hooks/state'
import { EN } from '../hooks/i18n/en'
import { isPlural } from '../hooks/i18n/check'
import { contrast, STATE_KEYS, tone } from '../hooks/theme'
import { graphemes, textW } from '../hooks/svg-kit'
import { loadLocales, resetI18nForTest, setLanguage } from '../hooks/i18n/index'
import { CTX_GROWTH_MIN, isBanked, needsSave } from '../hooks/core'
import { type BankState } from '../types'

// docs/states.md: one state per snapshot, priority by group, the transition
// table, reduced motion, and the token table's contrast promise.
const AT = Date.UTC(2026, 10, 21, 9, 0)

function snap(over: Partial<Snapshot> = {}): Snapshot {
  return {
    ctx: 40,
    cacheLeft: 40 * 60_000,
    isWarming: false,
    edits: 0,
    uncommitted: 0,
    savedAt: AT - 6 * 60_000,
    step: null,
    stepIndex: null,
    stepCount: null,
    isCold: false,
    heldEdits: null,
    paused: null,
    failed: null,
    restoredAt: null,
    restoredFile: null,
    suggest: false,
    savePoint: 75,
    at: AT,
    ...over,
  }
}

const reach: Record<string, Partial<Snapshot>> = {
  failed: { failed: { reason: 'The cache read timed out.' } },
  saving: { step: 'saving' },
  checking: { step: 'checking' },
  compacting: { step: 'compacting' },
  'handing-off': { step: 'seeding' },
  held: { heldEdits: 9, edits: 9 },
  paused: { paused: { share: 82 } },
  restored: { restoredAt: AT - 5_000, restoredFile: 'x.md' },
  'suggest-fresh': { suggest: true },
  'save-due': { edits: 3, ctx: 80 },
  unsaved: { edits: 3 },
  warming: { isWarming: true },
  cooling: { cacheLeft: 4 * 60_000 },
  asleep: { cacheLeft: -1, ctx: 50 },
  working: { background: { n: 2, finished: 0 } },
  saved: {},
}

const bank = (over: Partial<BankState> = {}): BankState => ({ lastBankAt: null, lastBankPath: null, lastEditAt: null, lastEditPath: null, heldAt: null, heldForEditAt: null, bankPendingAt: null, lastAutoBankAt: null, reprimedAt: null, ...over })

test('every one of the 16 states is reachable from a snapshot', () => {
  expect(Object.keys(reach).sort()).toEqual([...STATE_KEYS].sort())
  for (const [state, over] of Object.entries(reach)) expect(derive(snap(over))).toBe(state)
})

test('a higher group wins when two triggers hold', () => {
  expect(derive(snap({ failed: { reason: 'x' }, step: 'saving', edits: 4 }))).toBe('failed')
  expect(derive(snap({ step: 'saving', heldEdits: 2, edits: 2 }))).toBe('saving')
  expect(derive(snap({ heldEdits: 2, edits: 2, ctx: 90 }))).toBe('held')
  expect(derive(snap({ edits: 2, isWarming: true }))).toBe('unsaved')
  expect(derive(snap({ edits: 2, ctx: 90, cacheLeft: -1 }))).toBe('save-due')
  expect(derive(snap({ restoredAt: AT - 25_000 }))).toBe('saved')
  // Asleep only matters on a chat big enough to cost a re-read.
  expect(derive(snap({ cacheLeft: -1, ctx: 10 }))).toBe('saved')
})

test('the transition table and reduced motion', () => {
  expect(transition('unsaved', 'saving', false)).toBe('fade')
  expect(transition('saving', 'saved', false)).toBe('check')
  expect(transition('saving', 'failed', false)).toBe('shake')
  expect(transition('saved', 'save-due', false)).toBe('fade-delay')
  expect(transition('unsaved', 'saved', false)).toBe('ease')
  for (const a of STATE_KEYS) for (const b of STATE_KEYS) expect(transition(a, b, true)).toBe('swap')
  for (const s of STATE_KEYS) expect(isAnimated(s, false, false)).toBe(false)
  // Every state keeps moving while Claude works.
  for (const s of STATE_KEYS) expect(isAnimated(s, true, true)).toBe(true)
})

test('every state has words, and actions exist only where the spec gives one', () => {
  for (const [state, over] of Object.entries(reach)) {
    const v = view(derive(snap(over)), snap(over))
    expect(v.word.length).toBeGreaterThan(0)
    expect(v.sentence.length).toBeGreaterThan(0)
    // A save with no step count has no facts line: no filler words.
    if (!['saving', 'checking', 'compacting', 'handing-off'].includes(state)) expect(v.detail.length).toBeGreaterThan(0)
    const hasAction = !['saving', 'checking', 'compacting', 'handing-off', 'warming', 'working', 'saved'].includes(state)
    expect(v.action !== null).toBe(hasAction)
  }
  expect(view('unsaved', snap({ edits: 12, uncommitted: 3 })).detail).toBe('3 files not committed · Chat 40% full')
})

test('state words and text reach 4.5:1 on their band in both schemes', () => {
  for (const s of STATE_KEYS) {
    for (const scheme of ['dark', 'light'] as const) {
      const t = tone(s, scheme)
      for (const [name, ink] of [['word', t.hue], ['text', t.text], ['detail', t.dim]] as const) {
        const ratio = contrast(ink, t.bg)
        if (ratio < 4.5) throw new Error(`${s} ${scheme} ${name} ${ink} on ${t.bg}: ${ratio.toFixed(2)}:1`)
      }
    }
  }
})

test('a nudge waits for the turn to end; work and faults show at once', () => {
  expect(shownState('saved', 'unsaved', true)).toBe('saved')
  expect(shownState('saved', 'unsaved', false)).toBe('unsaved')
  expect(shownState('unsaved', 'save-due', true)).toBe('save-due')
  expect(shownState('saved', 'saving', true)).toBe('saving')
  expect(shownState('unsaved', 'failed', true)).toBe('failed')
  expect(shownState(null, 'unsaved', true)).toBe('unsaved')
})

test('a chat started by a hop says so, without the file name on the band', () => {
  const v = view('saved', snap({ savedAt: null, carriedFrom: 'x.md' }))
  expect(v.sentence).toBe('Continuing from your save.')
  expect(v.detail.includes('x.md')).toBe(false)
  expect(view('restored', snap({ restoredFile: 'x.md' })).detail.includes('x.md')).toBe(false)
  expect(v.action?.id).toBe('open-save')
  expect(view('saved', snap({ savedAt: null })).action).toBe(null)
})

test('compactVerdict names each blocker in plain words, or says ready', () => {
  expect(verdictText(compactVerdict(snap(), false))).toBe('Ready to compact')
  expect(verdictText(compactVerdict(snap({ edits: 3, uncommitted: 2 }), true))).toBe('Before compacting: work not saved, Claude is still working, 2 files not committed')
  expect(verdictText(compactVerdict(snap({ step: 'saving', edits: 3 }), false))).toBe('Before compacting: a save is running')
  expect(compactVerdict(snap({ edits: 3, uncommitted: 2 }), true)).toEqual({ kind: 'blocked', blockers: [{ id: 'unsaved' }, { id: 'working' }, { id: 'uncommitted', n: 2 }] })
  expect(dropUncommitted([{ id: 'changes', text: '3 edits' }, { id: 'uncommitted', text: '2 not committed' }])).toEqual([{ id: 'changes', text: '3 edits' }])
})

test('the chat cache clock moves only for the chat model; every model keeps its own time', () => {
  const c0 = { lastMainAt: 1_000, ttlMs: 3_600_000, firstRead: 0, firstWrite: 0, lastSpawnWrite: null, lastGapMs: null, ttlFromEngine: true }
  const base = { isMain: true, isFirst: true, read: 9_000, write: 100, ctx: 60_000, chatModel: 'claude-opus-5-5' }
  const routed = cacheAfterStep(c0, { ...base, servedAt: 5_000, model: 'claude-haiku-5-5' })
  expect(routed.lastMainAt).toBe(1_000) // a routed request never warms this chat's cache
  expect(routed.byModel?.['claude-haiku-5-5']).toBe(5_000)
  const own = cacheAfterStep(routed, { ...base, servedAt: 6_000, model: 'claude-opus-5-5' })
  expect(own.lastMainAt).toBe(6_000)
  expect(own.byModel?.['claude-opus-5-5']).toBe(6_000)
  expect(isSameModel('opus', 'claude-opus-5-5')).toBe(true) // the session may report an alias
  expect(isSameModel('claude-opus-5-5', 'claude-opus-5-5-20261101')).toBe(true)
})

test('band lines: facts and verdict pack to the width, whole parts only, 3 lines at most', () => {
  const m = (x: string) => textW(x, 12.5)
  const detail = '1m ago · 2026-11-21-86826452.md · 7% of compact'
  // Made by compactVerdict, so its blockers are known by id (a line typed by hand is one part).
  const verdict = compactVerdict(snap({ edits: 0, uncommitted: 22 }), true)
  expect(verdictText(verdict)).toBe('Before compacting: Claude is still working, 22 files not committed')
  // Wide: one line each.
  const wide = bandLines(detail, verdict, 760, m)
  expect(wide.map(l => l.text)).toEqual([detail, verdictText(verdict)])
  // Medium: the verdict flows onto a second line, nothing is cut.
  const mid = bandLines(detail, verdict, 330, m)
  expect(mid.length).toBe(3)
  expect(mid.every(l => m(l.text) <= 330)).toBe(true)
  expect(mid.map(l => l.text).join(' ')).toContain('22 files not committed')
  // Narrow: still 3 lines at most, every line fits, the last may end in an ellipsis.
  const narrow = bandLines(detail, verdict, 180, m)
  expect(narrow.length).toBeLessThanOrEqual(3)
  expect(narrow.every(l => m(l.text) <= 180)).toBe(true)
  expect(narrow.some(l => l.kind === 'verdict')).toBe(true)
  // Ready to compact stays one short line; no verdict, no line.
  expect(bandLines(detail, 'Ready to compact', 760, m).map(l => l.kind)).toEqual(['detail', 'verdict'])
  expect(bandLines(detail, null, 760, m).length).toBe(1)
})

test('band rows: facts, the long-run line, the verdict; the long-run line goes first when room runs out', () => {
  const m = (x: string) => textW(x, 12.5)
  const detail = 'just now · 2026-11-23-3ddd5926.md · 12% of compact'
  const run = 'session 3ddd5926 · day 10 of this work · 5 sessions, 9 hops · 41 saves'
  const verdict = 'Before compacting: Claude is still working'
  expect(bandLines(detail, verdict, 760, m, 3, run).map(l => l.kind)).toEqual(['detail', 'longrun', 'verdict'])
  expect(bandLines(detail, null, 760, m, 3, run).map(l => l.kind)).toEqual(['detail', 'longrun'])
  // Narrow: the facts wrap, the verdict keeps its line, the long-run line drops.
  const narrow = bandLines(detail, compactVerdict(snap({ uncommitted: 22 }), true), 300, m, 3, run)
  expect(narrow.some(l => l.kind === 'longrun')).toBe(false)
  expect(narrow.length).toBeLessThanOrEqual(3)
  expect(bandLines(detail, null, 760, m, 3, null).length).toBe(1)
})

test('a chat that edits no files still counts as unsaved once its context grew', () => {
  const none = bank()
  expect(isBanked(none)).toBe(true) // the old guard: never unsaved, so auto-save never fired
  expect(needsSave(none, 120_000)).toBe(true)
  const saved = bank({ lastBankAt: 1000, bankedCtx: 100_000 })
  expect(needsSave(saved, 100_000 + CTX_GROWTH_MIN - 1)).toBe(false)
  expect(needsSave(saved, 100_000 + CTX_GROWTH_MIN)).toBe(true)
  // File edits since the save still count, as before.
  expect(needsSave(bank({ lastBankAt: 1000, bankedCtx: 100_000, lastEditAt: 2000 }), 100_000)).toBe(true)
})

test('Asleep and Cooling show the tokens the next reply re-reads, short', () => {
  expect(shortTokens(950)).toBe('950')
  expect(shortTokens(345_400)).toBe('345k')
  expect(shortTokens(1_200_000)).toBe('1.2M')
  expect(shortTokens(2_000_000)).toBe('2M')
  // The rows themselves carry the count, and say "the whole chat" without one.
  const sz = { ctx: 50, ctxTokens: 345_400, edits: 0 }
  expect(view('asleep', snap({ ...sz, cacheLeft: 0 })).sentence).toBe('The next reply re-reads all 345k.')
  expect(view('asleep', snap({ ...sz, cacheLeft: 0 })).sentenceShort).toContain('345k')
  expect(view('cooling', snap({ ...sz, cacheLeft: 4 * 60_000 })).sentence).toBe('In 4m the next reply re-reads all 345k.')
  expect(view('cooling', snap({ ...sz, cacheLeft: 4 * 60_000 })).sentenceShort).toContain('345k')
  expect(view('asleep', snap({ ...sz, ctxTokens: null, cacheLeft: 0 })).sentence).toContain('the whole chat')
  expect(view('cooling', snap({ ...sz, ctxTokens: null, cacheLeft: 4 * 60_000 })).sentence).toContain('the whole chat')
})

test('the 99+ cap: the catalog\'s literal caps equal EDITS_CAP', () => {
  const caps = Object.entries(EN).filter(([, v]) => isPlural(v as any) && (v as any).cap !== undefined).map(([k, v]) => [k, (v as any).cap])
  expect(caps.length).toBeGreaterThan(10)
  for (const [k, cap] of caps) expect([k, cap]).toEqual([k, EDITS_CAP])
})

test('save and compact steps go by id, place and count from REFRESH_STEPS', () => {
  expect(refreshJobOf('saving')).toEqual({ step: 'saving', index: 1, count: 5 })
  expect(refreshJobOf('checking')).toEqual({ step: 'checking', index: 2, count: 5 })
  expect(refreshJobOf('tail')).toEqual({ step: 'tail', index: 3, count: 5 })
  expect(refreshJobOf('compacting')).toEqual({ step: 'compacting', index: 4, count: 5 })
  expect(REFRESH_STEPS.length).toBe(5)
  // No English is read: the old shown text is not a step.
  expect(refreshJobOf('2/5 double-checking')).toBe(null)
  expect(refreshJobOf(null)).toBe(null)
  expect(refreshJobOf('done')).toBe(null)
})

test('a line cut to the band width never splits a character', () => {
  const m = (x: string) => x.length * 7
  const face = '\ud83d\ude00'
  const lines = bandLines([{ id: 'text', text: `Save ${face}${face}${face}${face}${face} now` }], null, 50, m)
  const text = lines[0]!.text
  expect(text.endsWith('\u2026')).toBe(true)
  // No lone surrogate before the ellipsis.
  expect(/[\ud800-\udbff](?![\udc00-\udfff])/.test(text)).toBe(false)
  // A Devanagari conjunct stays whole: the cut never leaves a bare virama.
  const deva = '\u0915\u094d\u0937'.repeat(10)
  const cut = bandLines([{ id: 'text', text: deva }], null, 60, m)[0]!.text
  expect(cut.replace('\u2026', '').endsWith('\u094d')).toBe(false)
  // A trailing separator goes before the ellipsis, as in English.
  expect(bandLines([{ id: 'text', text: 'abcdef, ghijkl' }], null, 56, m)[0]!.text).toBe('abcdef\u2026')
})

// A host with one language file, for loadLocales and setLanguage.
function langHost(tag: string, messages: Record<string, unknown>) {
  const store = new Map<string, unknown>()
  const state = new Map<string, unknown>()
  const DIR = '/r/hooks/i18n/locales'
  return {
    plugin: { root: '/r' },
    fs: { list: async (p: string) => (p === DIR ? [{ name: `${tag}.json`, kind: 'file', size: 1, isLink: false }] : []), read: async () => JSON.stringify({ tag, endonym: tag, aliases: [], messages }) },
    settings: { read: async () => undefined },
    store: { get: async (k: string) => store.get(k), keys: async () => [...store.keys()], delete: async (k: string) => void store.delete(k), set: async (k: string, v: unknown) => void store.set(k, v) },
    state: { get: async (k: any) => ({ value: state.get(k.key), version: 0 }), set: async (k: any, v: unknown) => (state.set(k.key, v), { isSet: true, version: 1 }) },
  }
}

test('the verdict head joins its blockers with the catalog separator: a space in English, none after a full-width colon', async () => {
  const v = compactVerdict(snap({ edits: 3, uncommitted: 2 }), true)
  resetI18nForTest()
  expect(verdictText(v)).toBe('Before compacting: work not saved, Claude is still working, 2 files not committed')
  expect(bandLines([], v, 2000, m => m.length * 7)[0]!.text).toBe(verdictText(v))
  const h = langHost('ja', { 'band.verdict.head': '\u5727\u7e2e\u524d\uff1a', 'sep.head': '', 'sep.list': '\u3001' })
  await loadLocales(h as any)
  expect(await setLanguage(h as any, 'ja')).toBe(true)
  const ja = verdictText(v)!
  expect(ja.startsWith('\u5727\u7e2e\u524d\uff1awork not saved')).toBe(true)
  expect(ja).not.toContain('\uff1a ')
  // The band's packed line joins the same way.
  expect(bandLines([], v, 2000, m => m.length * 7)[0]!.text).toBe(ja)
  resetI18nForTest()
})

// The cut as it was counted down one grapheme at a time, for comparison.
function countDown(text: string, maxPx: number, measure: (s: string) => number) {
  if (measure(text) <= maxPx) return text
  const gs = graphemes(text)
  let n = gs.length
  while (n > 1 && measure(`${gs.slice(0, n).join('')}\u2026`) > maxPx) n--
  const marks = new Set(graphemes(' \u00b7 , ,\u00b7').filter(g => g.trim() !== ''))
  while (n > 0 && (gs[n - 1]!.trim() === '' || marks.has(gs[n - 1]!))) n--
  return `${gs.slice(0, n).join('')}\u2026`
}

test('a long fact is cut the same as counting down, without measuring every shorter start', () => {
  resetI18nForTest()
  const measure = (x: string) => textW(x, 12.5)
  const texts = ['Save the chat now so a new session can pick up, exactly where you left off', 'abcdef, ghijkl \u00b7 mnop', '\ud83d\ude00 x '.repeat(12), '\u0915\u094d\u0937'.repeat(20), '\u4fdd\u5b58\u3057\u307e\u3057\u305f'.repeat(8), 'W'.repeat(3)]
  for (const text of texts) {
    for (const w of [1, 9, 20, 47, 60, 113, 200, 333]) expect(bandLines([{ id: 'text', text }], null, w, measure, 1)[0]?.text).toBe(countDown(text.trim(), w, measure))
  }
  // 20,000 characters took seconds counting down.
  const long = 'abc '.repeat(5_000)
  let calls = 0
  const counted = (x: string) => (calls++, measure(x))
  const at = Date.now()
  const cut = bandLines([{ id: 'text', text: long }], null, 300, counted, 1)[0]!.text
  expect(Date.now() - at).toBeLessThan(1_000)
  expect(calls).toBeLessThan(100)
  // Only the start decides the cut, so a short start gives the same answer.
  expect(cut).toBe(countDown(long.slice(0, 400).trim(), 300, measure))
})

test('band lines: a narrow band that wraps and trims ends in one ellipsis, never two', () => {
  const m = (x: string) => textW(x, 12.5)
  // Facts: one room, a part wider than the line, then more parts folded in.
  for (const [detail, px] of [['1234567890123 · 2 · 3', 55], ['1m ago · 2026-11-21-86826452.md · 7% of compact', 90]] as const) {
    const lines = bandLines(detail, null, px, m, 1)
    for (const l of lines) {
      expect(l.text).not.toContain('……')
      expect(m(l.text)).toBeLessThanOrEqual(px)
    }
  }
  // A blocked verdict at one line and a narrow width.
  const verdict = compactVerdict(snap({ edits: 3, uncommitted: 22 }), true)
  for (const px of [100, 110, 140]) {
    const v = bandLines('', verdict, px, m, 1)
    for (const l of v) expect(l.text).not.toContain('……')
  }
})
