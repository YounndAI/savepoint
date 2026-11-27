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

import { bandTextOf } from '../hooks/band'
import { fadeW, nativeCols, tipLines } from '../hooks/band-pure'
import { textW } from '../hooks/svg-kit'
import { loadLocales, resetI18nForTest, setLanguage, t as msg } from '../hooks/i18n/index'
import { bandWordsOf } from '../hooks/model'
import { bandVerdict, compactVerdict, derive, GROUP, type Snapshot, view, verdictText } from '../hooks/state'

// Band text rule: line 1 = word + sentence, never repeating the word;
// line 2 = facts only, never a phrase from line 1; the last line = only
// blockers not already shown, never in working states.

const M = 60_000
const AT = Date.UTC(2026, 10, 23, 9, 0)

const base: Snapshot = { ctx: 40, cacheLeft: 41 * M, cacheTtl: 60 * M, isWarming: false, edits: 0, uncommitted: 0, unchecked: 0, savedAt: AT - 6 * M, step: null, stepIndex: null, stepCount: null, isCold: false, isSaveQueued: false, isModelSave: false, heldEdits: null, paused: null, failed: null, restoredAt: null, restoredFile: null, carriedFrom: null, suggest: false, savePoint: 70, at: AT }

type Opt = { working?: boolean; verdict?: 'needed' | 'always'; pick?: { isRouted?: boolean; effort?: string | null }; isPaused?: boolean; cols?: number }
const combos: [string, Partial<Snapshot>, Opt?][] = [
  ['saving cache, warm 41m', { step: 'saving', stepIndex: 1, stepCount: 2 }],
  ['saving cache, 25m left', { step: 'saving', stepIndex: 1, stepCount: 2, cacheLeft: 25 * M }],
  ['saving cold turn, cache cold', { step: 'saving', isCold: true, cacheLeft: 0 }],
  ['saving queued', { step: 'saving', isSaveQueued: true, cacheLeft: 20 * M }],
  ['saving model, short chat', { step: 'saving', isModelSave: true, cacheLeft: 0 }],
  ['saving past savepoint, uncommitted, working', { step: 'saving', stepIndex: 1, stepCount: 2, ctx: 80, uncommitted: 3, cacheLeft: 20 * M }, { working: true }],
  ['checking', { step: 'checking', stepIndex: 2, stepCount: 2, ctx: 80, cacheLeft: 4 * M }],
  ['compacting tail', { step: 'tail', stepIndex: 3, stepCount: 5, ctx: 90 }],
  ['compacting fold', { step: 'compacting', stepIndex: 4, stepCount: 5, ctx: 90, cacheLeft: 0 }],
  ['handing off', { step: 'clearing', stepIndex: 1, stepCount: 2 }],
  ['held', { heldEdits: 9, edits: 9, ctx: 85, uncommitted: 2 }],
  ['paused', { paused: { share: 82 }, ctx: 82, edits: 3 }],
  ['restored', { restoredAt: AT - 1000, restoredFile: 'x.md', ctx: 12, savedAt: null }],
  ['suggest fresh', { suggest: true, ctx: 60, cacheLeft: 10 * M }],
  ['save due, uncommitted, working', { edits: 12, ctx: 78, uncommitted: 3, cacheLeft: 4 * M }, { working: true }],
  ['save due, long run', { edits: 12, ctx: 78, uncommitted: 3, cacheLeft: 20 * M }],
  ['unsaved', { edits: 4, ctx: 30, uncommitted: 1, cacheLeft: 25 * M }],
  ['unsaved, verdict always', { edits: 4, ctx: 30, uncommitted: 1 }, { verdict: 'always' }],
  ['warming', { isWarming: true, cacheLeft: 50 * M, ctx: 45 }],
  ['cooling', { cacheLeft: 4 * M, ctx: 45 }, { verdict: 'always' }],
  ['asleep', { cacheLeft: 0, ctx: 72 }],
  ['failed', { failed: { reason: 'The cache read timed out.' }, cacheLeft: 0 }],
  ['saved, warm, verdict always', { cacheLeft: 20 * M, ctx: 40 }, { verdict: 'always' }],
  ['saved, cold, past point', { cacheLeft: 0, ctx: 20, savePoint: 15 }],
  ['saved, past point, uncommitted', { cacheLeft: 20 * M, ctx: 80, uncommitted: 2 }],
  ['ready fresh', { savedAt: null, ctx: 5, cacheLeft: null }],
  ['ready hop', { savedAt: null, carriedFrom: 'abc', ctx: 8, cacheLeft: 58 * M }, { verdict: 'always' }],
  ['saved, working', { ctx: 75, cacheLeft: 10 * M }, { working: true }],
  ['held while working', { heldEdits: 2, edits: 2, ctx: 90 }, { working: true }],
]
// Parts only the band adds (pick word, paused prefix, narrow band).
const drawnCombos: [string, Partial<Snapshot>, Opt?][] = [
  ['unsaved, effort pick, paused', { edits: 4, ctx: 30, uncommitted: 1, cacheLeft: 25 * M }, { pick: { effort: 'high' }, isPaused: true }],
  ['saved, Haiku pick', { cacheLeft: 20 * M, ctx: 40 }, { pick: { isRouted: true }, verdict: 'always' }],
  ['save due, narrow band', { edits: 12, ctx: 78, uncommitted: 3, cacheLeft: 4 * M }, { working: true, cols: 50 }],
  ['saving, paused prefix hidden from working', { step: 'saving', stepIndex: 1, stepCount: 2 }, { isPaused: true, pick: { effort: 'low' } }],
]

// The band's text parts come from the functions the band draws with
// (bandWordsOf, bandTextOf), so no copy of the assembly lives here.
function render(o: Partial<Snapshot>, opt: Opt = {}) {
  const s = { ...base, ...o }
  const state = derive(s)
  const v = view(state, s)
  const opts = { bandVerdict: opt.verdict ?? 'needed', bandDetail: 'always', bandUncommitted: 'needed' }
  const { verdict0, verdict, cache } = bandWordsOf(state, v, s, opts, !!opt.working)
  const bodyCols = opt.cols ?? 100
  const { lines } = bandTextOf({ state, v, cacheFact: cache.fact, isRuler: false, verdict, pick: opt.pick ?? null, isPaused: !!opt.isPaused, bandDetail: opts.bandDetail, hoverTip: '', textCols: Math.max(24, bodyCols - 4 - 9), bodyCols, longRun: null })
  const facts = lines.filter(l => l.kind === 'detail').map(l => l.text).join(' · ')
  const drawnVerdict = lines.filter(l => l.kind === 'verdict').map(l => l.text).join(', ') || null
  return { state, line1: `${v.word} ${v.sentence}`, word: v.word, sentence: v.sentence, facts, v0: verdictText(verdict0), verdict: drawnVerdict }
}
const LONE = 'Before compacting: Claude is still working'

const words = (t: string) => t.toLowerCase().replace(/[^a-z0-9%\s/-]/g, ' ').split(/\s+/).filter(Boolean)
function bigrams(t: string) {
  const w = words(t)
  return w.slice(1).map((x, i) => `${w[i]} ${x}`)
}
const has = (hay: string, pair: string) => ` ${words(hay).join(' ')} `.includes(` ${pair} `)

function problems(o: Partial<Snapshot>, opt?: Opt): string[] {
  const r = render(o, opt)
  const out: string[] = []
  for (const p of bigrams(r.line1)) if (has(r.facts, p)) out.push(`facts repeat "${p}"`)
  for (const p of bigrams(r.line1)) if (r.verdict && has(r.verdict, p)) out.push(`verdict repeats "${p}"`)
  // The whole word ("Asleep", "Cooling") never in its sentence.
  if (has(r.sentence, words(r.word).join(' '))) out.push('sentence repeats the word')
  const factParts = r.facts.split(' · ')
  if (r.verdict) {
    if (GROUP[r.state] === 'working') out.push('verdict in a working state')
    if (r.verdict.includes('work not saved') && factParts.some(p => /^\d+ changes?( unsaved)?$/.test(p))) out.push('verdict restates edits')
    if (/\d+ files? not committed/.test(r.verdict) && factParts.some(p => / not committed$/.test(p))) out.push('verdict restates files')
    if (r.verdict.includes('a save is running')) out.push('verdict restates line 1')
    // A lone "still working" from the start says only what the spinner says.
    if (r.verdict === LONE && r.v0 === LONE) out.push('lone still working')
  }
  if (r.facts.includes('cache cold') && r.sentence.includes('from the cache')) out.push('contradiction: cache cold vs from the cache')
  if (r.state === 'compacting' && r.verdict === 'Ready to compact') out.push('contradiction: compacting vs ready')
  if ((GROUP[r.state] === 'working' || GROUP[r.state] === 'guard') && /replies slow|next reply slow/.test(r.facts)) out.push('cache fact in a working or guard state')
  return out
}

test('band text rule: no combo repeats line 1, restates a fact, or contradicts itself', () => {
  expect(combos.length).toBe(29)
  const bad = [...combos, ...drawnCombos].map(([name, o, opt]) => [name, problems(o, opt)] as const).filter(([, p]) => p.length > 0)
  expect(bad).toEqual([])
})

test('band text rule: the checker reads the drawn parts (pick word, paused prefix)', () => {
  const r = render({ edits: 4, ctx: 30, uncommitted: 1, cacheLeft: 25 * M }, { pick: { effort: 'high' }, isPaused: true })
  expect(r.facts.startsWith('Automatic saves paused · ')).toBe(true)
  expect(r.facts).toContain('effort high')
  // No pick word in a working state.
  expect(render({ step: 'saving', stepIndex: 1, stepCount: 2 }, { pick: { effort: 'low' } }).facts).toBe('step 1 of 2')
})

test('band text rule: the checker catches the old faults', () => {
  // Guards the checker itself: old wording fed in must be flagged.
  const r = { line1: 'Saving Writing from the cache.' }
  expect(bigrams(r.line1).some(p => has('step 1 of 2 · from the cache', p))).toBe(true)
  expect(bandVerdict('compacting', { kind: 'ready' }, 'step 4 of 5')).toBe(null)
  const v3 = compactVerdict({ ...base, edits: 12, uncommitted: 3 }, true)
  expect(verdictText(v3)).toBe('Before compacting: work not saved, Claude is still working, 3 files not committed')
  // The facts go by id: the changes and the files are shown, the turn is not.
  const shown = [{ id: 'changes', text: '12 changes unsaved' }, { id: 'uncommitted', text: '3 files not committed' }, { id: 'idle', text: 'saves once idle' }] as const
  expect(verdictText(bandVerdict('save-due', v3, shown))).toBe('Before compacting: Claude is still working')
  // Plain text facts carry no ids, so nothing is read from their words.
  expect(verdictText(bandVerdict('save-due', v3, '12 changes unsaved · 3 files not committed'))).toBe('Before compacting: work not saved, Claude is still working, 3 files not committed')
  // A plain string is drawn as it is, never parsed.
  expect(verdictText('Before compacting: typed by hand')).toBe('Before compacting: typed by hand')
})

test('band text rule: the expected lines, line by line', () => {
  const t = (o: Partial<Snapshot>, opt?: Opt) => {
    const r = render(o, opt)
    return [r.line1, r.facts, r.verdict]
  }
  expect(t({ step: 'saving', stepIndex: 1, stepCount: 2, cacheLeft: 25 * M })).toEqual(['Saving Writing down where the work stands.', 'step 1 of 2', null])
  expect(t({ step: 'saving', isSaveQueued: true, cacheLeft: 20 * M })).toEqual(['Saving Starts when Claude finishes this reply.', '', null])
  expect(t({ step: 'saving', stepIndex: 1, stepCount: 2, ctx: 80, uncommitted: 3, cacheLeft: 20 * M }, { working: true })).toEqual(['Saving Writing down where the work stands.', 'step 1 of 2', null])
  expect(t({ heldEdits: 9, edits: 9, ctx: 85, uncommitted: 2 })).toEqual(['Held Compaction waits until 9 changes are saved.', '2 files not committed · Chat 85% full', '/compact again to go anyway'])
  expect(t({ edits: 12, ctx: 78, uncommitted: 3, cacheLeft: 4 * M }, { working: true })).toEqual(['Save due 78% full, past your 70% save point.', '12 changes unsaved · 3 files not committed · saves once idle · replies slow in 4m', 'Before compacting: Claude is still working'])
  expect(t({ edits: 12, ctx: 78, uncommitted: 3, cacheLeft: 20 * M })[2]).toBe(null)
  expect(t({ cacheLeft: 0, ctx: 72 })).toEqual(['Asleep The next reply re-reads the whole chat.', 'saved 6m ago · Chat 72% full', 'Ready to compact'])
  expect(t({ ctx: 75, cacheLeft: 10 * M }, { working: true })[2]).toBe(null)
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

test('aura fade: a minute count before the unit counts as two digits, also when a CJK or Hangul letter follows', async () => {
  resetI18nForTest()
  // English as before: the unit followed by a space, an end, or punctuation.
  expect(fadeW('cache 10m left')).toBe(fadeW('cache 9m left'))
  expect(fadeW('saved 9m ago')).toBe(textW('saved 00m ago', 12.5))
  // Another word after the unit is not a minute count.
  expect(fadeW('9ms')).toBe(textW('9ms', 12.5))
  expect(fadeW('9mins')).toBe(textW('9mins', 12.5))
  for (const [tag, unit, after] of [['ja', '\u5206', '\u524d'], ['ko', '\ubd84', '\uc804']] as const) {
    const h = langHost(tag, { 'dur.minutes': { plural: 'n', other: `{n}${unit}` } })
    await loadLocales(h as any)
    expect(await setLanguage(h as any, tag)).toBe(true)
    expect(fadeW(`9${unit}${after}`)).toBe(fadeW(`10${unit}${after}`))
    expect(fadeW(`9${unit}${after}`)).toBe(textW(`00${unit}${after}`, 12.5))
    // A Latin letter after the unit still means another word.
    expect(fadeW(`9${unit}x`)).toBe(textW(`9${unit}x`, 12.5))
    resetI18nForTest()
  }
  // Back in English, the pattern is English again (made per language).
  expect(fadeW('saved 9m ago')).toBe(textW('saved 00m ago', 12.5))
})

test('a hover tip never starts its second line with a line break or other blank', () => {
  const tail = 'so a new session can pick up exactly where you left off today'
  for (const gap of [' ', '\n', ' \n ', '\n\n', '\t', '\u00a0', '\u3000']) {
    const [a, b] = tipLines(`Save now${gap}${tail}`, 'Ready', 40)
    expect(b).not.toBe(null)
    expect(/^\s/u.test(b!)).toBe(false)
    expect(a.length).toBeGreaterThan(0)
  }
  // A line break ends line 1 there; line 2 starts with the next word.
  const [l1, l2] = tipLines(`Save now\n${tail}`, 'Ready', 40)
  expect(l1).toBe('Save now')
  expect(l2!.startsWith('so a new')).toBe(true)
})

test('native button column: English widths are the ones before languages; wider scripts get their drawn width', () => {
  resetI18nForTest()
  // ed264be: Math.max(15, label.length + 6, (Menu or Close).length + 6).
  const old = (label: string, menu: string) => Math.max(15, label.length + 6, menu.length + 6)
  const labels = ['Save', 'Save now', 'Open save', 'Fresh start', 'Keep warm', 'Compact', 'Resume', 'Retry']
  for (const l of [...labels, ...labels.map(x => `${x} (queued)`), '']) for (const menu of ['Menu', 'Close']) expect(nativeCols([l, menu])).toBe(old(l, menu))
  expect(nativeCols(['Fresh start', 'Menu'])).toBe(17)
  expect(nativeCols(['Fresh start (queued)', 'Close'])).toBe(26)
  expect(nativeCols(['Keep warm (queued)', 'Menu'])).toBe(24)
  // Six full-width characters draw wider than six cells.
  expect(nativeCols(['\u4eca\u3059\u3050\u4fdd\u5b58\u3059\u308b\u5f85\u6a5f\u4e2d', 'Menu'])).toBeGreaterThan(10 + 6)
})

test('narrow: the short unsaved count counts as shown, so the verdict does not repeat it', () => {
  const v = compactVerdict({ ...base, edits: 12 }, false)
  expect(verdictText(v)).toBe('Before compacting: work not saved')
  expect(bandVerdict('save-due', v, [{ id: 'unsaved-short', text: '12 unsaved' }])).toBe(null)
  // Agents' changes the same way.
  const va = compactVerdict({ ...base, agentEdits: 2 }, false)
  expect(bandVerdict('paused', va, [{ id: 'unsaved-short', text: '2 unsaved' }])).toBe(null)
})

test('held: one change is saved, several changes are saved', () => {
  expect(msg('band.held.l1', { n: 1 })).toBe('Compaction waits until 1 change is saved.')
  expect(msg('band.held.short', { n: 1 })).toBe('Waits until 1 change is saved.')
  expect(msg('band.held.l1', { n: 3 })).toBe('Compaction waits until 3 changes are saved.')
  expect(msg('band.held.short', { n: 120 })).toBe('Waits until 99+ changes are saved.')
})
