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

import { bandTextOf, bandWordsOf, drawerFacts, narrowWords } from '../hooks/band-pure'
import { DEFAULT_OPTIONS } from '../hooks/core'
import { EN } from '../hooks/i18n/en'
import { BAND } from '../hooks/i18n/en/band'
import { isPlural } from '../hooks/i18n/check'
import { loadLocales, resetI18nForTest, setLanguage } from '../hooks/i18n/index'
import { bandVerdict, compactVerdict, copyIdOf, derive, isReadyVerdict, type Snapshot, type Verdict, verdictText, view } from '../hooks/state'
import { resetWords, usageScene } from '../hooks/usage'
import type { StateKey } from '../hooks/theme'

// Slice 2a: the band decides by fact and blocker ids, never by its text. A
// made-up language that changes every word and both separators must leave
// every decision as it is in English.

const M = 60_000
const AT = new Date(2026, 10, 24, 16, 0).getTime()
const base: Snapshot = { ctx: 40, ctxTokens: 300_000, cacheLeft: 40 * M, cacheTtl: 60 * M, isWarming: false, edits: 0, agentEdits: 0, uncommitted: 0, savedAt: AT - 14 * M, step: null, stepIndex: null, stepCount: null, isCold: false, heldEdits: null, paused: null, failed: null, restoredAt: null, restoredFile: null, suggest: false, savePoint: 75, at: AT }

// Every English entry wrapped in ⟦ ⟧, placeholders kept; plural branches for ro.
function wrap(e: unknown): unknown {
  if (typeof e === 'string') return `⟦${e}⟧`
  const o = e as any
  if (!isPlural(o)) return { full: `⟦${o.full}⟧`, ...(o.short === undefined ? {} : { short: `⟦${o.short}⟧` }) }
  const one = wrap(o.one ?? o.other)
  const other = wrap(o.other)
  return { plural: o.plural, one, few: other, other, ...(o.over === undefined ? {} : { over: wrap(o.over) }) }
}
const messages: Record<string, unknown> = Object.fromEntries(Object.entries(EN).map(([k, v]) => [k, wrap(v)]))
messages['sep.facts'] = ' • '
messages['sep.list'] = '; '
messages['sep.head'] = ' '
const FILE = JSON.stringify({ tag: 'ro', endonym: 'Română', aliases: ['romanian'], messages })

function host(file = FILE) {
  const store = new Map<string, unknown>()
  const state = new Map<string, unknown>()
  const DIR = '/r/hooks/i18n/locales'
  return {
    plugin: { root: '/r' },
    fs: { list: async (p: string) => (p === DIR ? [{ name: 'ro.json', kind: 'file', size: 1, isLink: false }] : []), read: async () => file },
    settings: { read: async () => undefined },
    store: { get: async (k: string) => store.get(k), set: async (k: string, v: unknown) => void store.set(k, v) },
    state: { get: async (k: any) => ({ value: state.get(k.key) }), set: async (k: any, v: unknown) => void state.set(k.key, v) },
  }
}

const CASES: Partial<Snapshot>[] = [
  {},
  { savedAt: null },
  { ctx: null, savedAt: null },
  { edits: 3, uncommitted: 2 },
  { edits: 3, agentEdits: 120, uncommitted: 150 },
  { edits: 0, agentEdits: 5 },
  { edits: 4, ctx: 80 },
  { edits: 4, ctx: 80, isAutoSave: false },
  { ctx: 80, chatGrew: true },
  { step: 'saving', stepIndex: 1, stepCount: 2, edits: 3 },
  { step: 'saving', isCold: true, edits: 3 },
  { step: 'checking', stepIndex: 2, stepCount: 5 },
  { step: 'tail', stepIndex: 3, stepCount: 5 },
  { heldEdits: 2, edits: 2, uncommitted: 1 },
  { paused: { share: 82 }, ctx: 82, edits: 1 },
  { cacheLeft: 4 * M, ctx: 50 },
  { cacheLeft: 4 * M, ctx: 50, warmPausedUntil: AT + 30 * M },
  { cacheLeft: 0, ctx: 60, unchecked: 2 },
  { failed: { reason: 'could-not-finish' } },
  { failed: { reason: 'compact-skipped' } },
  { failed: { reason: 'Compaction was skipped.' } },
  { restoredAt: AT - 1000, restoredFile: 'save.md' },
]

// Everything the band decides for one snapshot, by id only.
function decisions(o: Partial<Snapshot>, isWorking: boolean) {
  const s = { ...base, ...o }
  const state: StateKey = derive(s)
  const v = view(state, s)
  const opts = { ...DEFAULT_OPTIONS, bandVerdict: 'always' }
  const w = bandWordsOf(state, v, s, opts, isWorking)
  const nw = narrowWords(state, v, w.verdict0, w.verdict, 40, opts.bandDetail)
  const kinds = (d: Verdict | null) => (d === null ? null : d.kind === 'blocked' ? d.blockers.map(b => b.id) : d.kind)
  return {
    state,
    copy: copyIdOf(state, s),
    facts: v.facts.map(f => f.id),
    factsShort: v.factsShort.map(f => f.id),
    drawer: drawerFacts(v.facts).map(f => f.id),
    action: v.action?.id ?? null,
    verdict0: kinds(w.verdict0),
    verdict: kinds(w.verdict),
    narrow: kinds(nw.verdict),
    narrowFacts: nw.v.facts.map(f => f.id),
  }
}

test('the band decides the same in English and in a language with other words and separators', async () => {
  resetI18nForTest()
  const english = CASES.flatMap(o => [decisions(o, false), decisions(o, true)])
  const enWord = view('saved', base).word
  await loadLocales(host() as any)
  expect(await setLanguage(host() as any, 'ro')).toBe(true)
  const other = CASES.flatMap(o => [decisions(o, false), decisions(o, true)])
  // The words did change: the made-up language is shown.
  expect(view('saved', base).word).not.toBe(enWord)
  expect(view('saved', base).word.startsWith('⟦')).toBe(true)
  expect(view('unsaved', { ...base, edits: 3, uncommitted: 2 }).detail).toContain(' • ')
  expect(other).toEqual(english)
  resetI18nForTest()
})

test('a translated verdict keeps its blockers and its ready colour', async () => {
  resetI18nForTest()
  await loadLocales(host() as any)
  await setLanguage(host() as any, 'ro')
  const s = { ...base, edits: 3, uncommitted: 2 }
  const v = compactVerdict(s, true)
  expect(verdictText(v)!.startsWith('⟦Before compacting:⟧ ')).toBe(true)
  expect(verdictText(v)).toContain('; ')
  // Unsaved shows its changes on line 1, the files on line 2: only the turn is
  // left, and it stays, as the one blocker not shown (as in English).
  const left = bandVerdict('unsaved', v, view('unsaved', s).facts)
  expect(left).toEqual({ kind: 'blocked', blockers: [{ id: 'working' }] })
  expect(verdictText(left)).toBe('⟦Before compacting:⟧ ⟦Claude is still working⟧')
  // Alone from the start, the turn goes: the spinner says it.
  expect(bandVerdict('saved', compactVerdict(base, true), [])).toBe(null)
  expect(isReadyVerdict(compactVerdict(base, false))).toBe(true)
  // The facts and the verdict pack on the language's own separators.
  const lines = bandTextOf({ state: 'save-due', v: view('save-due', { ...s, ctx: 80 }), cacheFact: null, isRuler: false, verdict: compactVerdict({ ...s, ctx: 80 }, true), pick: null, isPaused: false, bandDetail: 'always', hoverTip: '', textCols: 400, bodyCols: 420, longRun: null }).lines
  expect(lines.map(l => l.kind)).toEqual(['detail', 'verdict'])
  expect(lines[0]!.text).toContain(' • ')
  expect(lines[1]!.text).toContain('; ')
  resetI18nForTest()
})

test('English output is the same text as before the catalog', () => {
  resetI18nForTest()
  expect(view('unsaved', { ...base, edits: 3, uncommitted: 2 }).detail).toBe('2 files not committed · Chat 40% full')
  expect(view('cooling', { ...base, cacheLeft: 4 * M, ctx: 50 }).detailShort).toBe('50% · saved 14m ago')
  expect(verdictText(compactVerdict({ ...base, uncommitted: 150, unchecked: 1 }, true))).toBe('Before compacting: Claude is still working, 99+ files not committed, 1 project folder not checked')
  expect(view('unsaved', { ...base, edits: 3, agentEdits: 120 }).sentence).toBe('99+ changes since your save 14m ago, 99+ by agents.')
  // The usage row: reset time today and on another day.
  const today = new Date(2026, 10, 24, 18, 5).getTime()
  const later = new Date(2026, 10, 26, 9, 0).getTime()
  expect(resetWords(today, AT)).toBe('Resets at 18:05.')
  expect(resetWords(later, AT)).toBe(`Resets ${new Date(later).toLocaleDateString('en-GB', { weekday: 'short' })} 09:00.`)
  expect(usageScene(900, 'dark', 95, false, false).svg).toContain('Save soon.')
})

test('every band key is in the English catalog and none is empty', () => {
  for (const [k, v] of Object.entries(BAND)) {
    expect((EN as any)[k]).toBe(v)
    expect(JSON.stringify(v).length).toBeGreaterThan(2)
  }
})

test('two blockers that read the same in a language stay two blockers', async () => {
  // A valid language where "work not saved" and "Claude is still working"
  // are the same words: the verdict goes by id, so neither takes the other's place.
  const same = { ...messages, 'band.blocker.unsaved': '\u27e6busy\u27e7', 'band.blocker.working': '\u27e6busy\u27e7' }
  const file = JSON.stringify({ tag: 'ro', endonym: 'Rom\u00e2n\u0103', aliases: ['romanian'], messages: same })
  resetI18nForTest()
  await loadLocales(host(file) as any)
  expect(await setLanguage(host(file) as any, 'ro')).toBe(true)
  const s = { ...base, edits: 3 }
  const both = compactVerdict(s, true)
  expect(both).toEqual({ kind: 'blocked', blockers: [{ id: 'unsaved' }, { id: 'working' }] })
  // Unsaved shows the changes on line 1: the work blocker goes, the turn stays.
  expect(bandVerdict('unsaved', both, view('unsaved', s).facts)).toEqual({ kind: 'blocked', blockers: [{ id: 'working' }] })
  // The turn alone from the start goes: the spinner says it.
  expect(bandVerdict('saved', compactVerdict(base, true), [])).toBe(null)
  // Save due lists the changes on line 2: the same, by id.
  const due = { ...s, ctx: 80 }
  expect(bandVerdict('save-due', compactVerdict(due, true), view('save-due', due).facts)).toEqual({ kind: 'blocked', blockers: [{ id: 'working' }] })
  // Drawn, both read the same, and the ready colour stays with ready only.
  expect(verdictText(both)).toBe('\u27e6Before compacting:\u27e7 \u27e6busy\u27e7; \u27e6busy\u27e7')
  expect(isReadyVerdict(both)).toBe(false)
  expect(isReadyVerdict(compactVerdict(base, false))).toBe(true)
  resetI18nForTest()
})
