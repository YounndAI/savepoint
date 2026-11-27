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
import { Frame, PANE_TABS, paneScene, paneSeg, tabLabel, tipFor, wrapText, type PaneData, LONG_HINTS, judgeRouteText } from '../hooks/pane-scenes'
import { loadLocales, LOCALES_DIR, resetI18nForTest } from '../hooks/i18n/index'
import { setupScene, SETUP_STEPS } from '../hooks/onboard-scenes'
import { iconPath, textW } from '../hooks/svg-kit'
import { runLogCounts } from '../hooks/effort'
import { warmCounts, paneOpts } from '../hooks/pane'
import { SAVES_QUERY, SESSION_QUERY } from '../hooks/views'
import { type MenuCache } from '../hooks/menu-scenes'
import { DEFAULT_OPTIONS, readOptions } from '../hooks/core'

// Settings dock: the header switch and its word, the paused notice with Turn
// on, the value echoes, the choice cards, the four save scopes, and a Cost tab
// of counts, never money.
const at = (s: string) => new Date(s).getTime()

const NOW = at('2026-11-23T15:00')

const opts = { bankMode: 'auto', autoBankAt: 75, saveModel: 'sonnet', keepWarm: 'off', compactModel: 'same', motion: 'on', hopContinue: 'auto', continueBy: 'clear', bandDetail: 'always', bandVerdict: 'needed', bandUncommitted: 'needed', bandArt: 'on', effortMode: 'off', routeMode: 'off' }

const P = 'D:/w/.claude/savepoints'

const saves = [1, 2, 3].map(i => ({ path: `${P}/2026-11-2${i}-x.md`, title: `Save ${i}`, mtimeMs: at(`2026-11-2${i}T10:00`), bytes: 2000 * i, project: 'w', tags: ['band'], session: 'abcd1234' }))

const session = {
  id8: 'abcd1234', title: 'Sidebar: the Session tab', now: 'the dock is built; next, a desktop test.', hasSave: true, hasNote: true, sessions: 2,
  infos: [
    { id8: 'abcd1234', title: 'Sidebar', start: at('2026-11-23T09:00'), end: NOW, kind: 'here' as const, began: 'clear', snaps: 1, isHere: true, lane: 0 },
    { id8: 'ffff0000', title: 'Exports', start: at('2026-11-21T08:00'), end: at('2026-11-23T09:00'), kind: 'first' as const, began: 'first', snaps: 1, isHere: false, lane: 1 },
  ],
  events: [
    { at: at('2026-11-23T12:10'), kind: 'snap' as const, session: 'abcd1234', reason: 'a clear', text: 'building M', path: `${P}/history/a.md` },
    { at: at('2026-11-23T09:00'), kind: 'hop' as const, session: 'abcd1234', reason: '', text: '', path: null, from: 'ffff0000', to: 'abcd1234', hop: 'clear' },
  ],
  archive: [{ day: '2026-11-23', kind: 'done' as const, text: 'Tabs built', session: 'abcd1234' }],
  dropped: [{ day: '2026-11-23', text: 'A side pane for the HUD', line: '- x' }],
}

// The cache clock as the band model hands it on.
const WARM: MenuCache = { temp: 'warm', left: 4 * 60_000, ttl: 5 * 60_000, isWarming: false, coolsAt: at('2026-11-23T15:03'), isForkable: true }

const COOLING: MenuCache = { ...WARM, temp: 'cooling', left: 60_000, isForkable: false }

const COLD: MenuCache = { temp: 'cold', left: 0, ttl: 3_600_000, isWarming: false, coolsAt: null, isForkable: false }

const base = (width: number, tab: string, extra: Partial<PaneData> = {}): PaneData => ({
  opts, width, scheme: 'dark', version: '0.1.0', now: NOW, applied: null, flash: null, undo: null, isArmed: false, isPaused: false,
  saveFolder: P, saves, savesCount: saves.length, savesPerPage: 5, tab, savesScope: 'project', savesQuery: SAVES_QUERY,
  scopeFolders: { session: P, project: P, global: 'C:/Users/t/.claude/savepoints' }, scopeCounts: { session: 1, project: 3, global: 0, all: 3 },
  session, sessQuery: SESSION_QUERY, lastSaveMs: at('2026-11-23T14:49'), lastSaveName: '2026-11-23-abcd1234.md',
  live: { ctx: 42, cacheLeft: 4 * 60_000, cacheTtl: 5 * 60_000, warmToday: 0, warmHours: Array.from({ length: 12 }, () => 0), judge: null },
  cache: WARM,
  ...extra,
})

const ids = (d: PaneData) => paneScene(d).regions.map(r => r.id)

// The drawn words in order, one space between text elements (wrapped lines rejoin).
const words = (svg: string) => [...svg.matchAll(/>([^<]+)<\/text>/g)].map(m => m[1]).join(' ')

// Every text a tile draws (label, hint, caption, value) keeps clear of every icon chip:
// chips and texts are recorded as they are drawn, text boxes from the kit's
// Segoe UI widths (cap height 0.72 of the size above the baseline, 0.22 below).
type Box = { x0: number; y0: number; x1: number; y1: number; what: string }

function drawnBoxes(draw: () => void) {
  const chips: Box[] = []
  const words: Box[] = []
  const P = Frame.prototype as any
  const chip0 = P.chip
  const text0 = P.text
  P.chip = function (x: number, y: number, sz: number, ...rest: unknown[]) {
    chips.push({ x0: x, y0: y, x1: x + sz, y1: y + sz, what: `chip ${String(rest[1])}` })
    return chip0.call(this, x, y, sz, ...rest)
  }
  P.text = function (x: number, y: number, str: string, sz = 12, weight = 400, fill?: string, anchor = 'start', ...rest: unknown[]) {
    const w = text0.call(this, x, y, str, sz, weight, fill, anchor, ...rest) as number
    const x0 = anchor === 'end' ? x - w : anchor === 'middle' ? x - w / 2 : x
    if (w > 0) words.push({ x0, y0: y - 0.72 * sz, x1: x0 + w, y1: y + 0.22 * sz, what: `"${str}"` })
    return w
  }
  try {
    draw()
  } finally {
    P.chip = chip0
    P.text = text0
  }
  const hits: string[] = []
  for (const c of chips)
    for (const t of words)
      if (t.x0 < c.x1 && c.x0 < t.x1 && t.y0 < c.y1 && c.y0 < t.y1) hits.push(`${t.what} over ${c.what} at ${Math.round(c.x0)},${Math.round(c.y0)}`)
  return { chips, words, hits }
}

test('header: the master switch carries its word; off, a notice says Save still works and offers Turn on', () => {
  const on = paneScene(base(520, 'Saving'))
  expect(on.svg()).toContain('>Automatic saving<')
  expect(on.regions.map(r => r.id)).toContain('toggle-paused')
  expect(on.regions.map(r => r.id)).toContain('toggle-paused-word')
  expect(on.regions.map(r => r.id)).not.toContain('toggle-paused-on')
  for (const width of [340, 520, 760]) {
    const off = paneScene(base(width, 'Saving', { isPaused: true }))
    const svg = off.svg()
    expect(svg).toContain('>Paused<')
    expect(svg).toContain('Paused · Save now and keep warm still')
    expect(svg).not.toContain('until you switch it back on') // one sentence plus Turn on
    expect(off.regions.map(r => r.id)).toContain('toggle-paused-on')
    expect(svg).toContain('Turn on')
  }
})

test('every tab echoes its current value in the hero and in section captions', () => {
  expect(paneScene(base(520, 'Saving')).svg()).toContain('>Save for me<')
  expect(paneScene(base(520, 'Saving', { opts: { ...opts, bankMode: 'remind', autoBankAt: 60 } })).svg()).not.toContain('· 60%')
  // Cost says each value once, in its group: keep warm by its control, the model in Summaries.
  expect(paneScene(base(520, 'Cost')).svg()).toContain('>Same as chat<')
  expect(paneScene(base(520, 'Cost')).svg()).not.toContain('Warm off')
  expect(paneScene(base(520, 'Cost', { opts: { ...opts, keepWarm: '8h', compactModel: 'haiku' } })).svg()).toContain('>Haiku<')
  // Judge: the On or Off echo only; each switch shows its own value.
  expect(paneScene(base(520, 'Judge')).svg()).toContain('>Off<')
  expect(paneScene(base(520, 'Judge')).svg()).not.toContain('effort off')
  // Continue: no echo; the two choices show what is picked (each fact once).
  expect(paneScene(base(520, 'Continue')).svg()).not.toContain('Clearing · On its own')
  expect(paneScene(base(520, 'Continue', { opts: { ...opts, continueBy: 'compact', hopContinue: 'wait' } })).svg()).not.toContain('Compacting · Wait for me')
  // Look: no status line; the Motion and Background art cards say on or off once.
  expect(paneScene(base(520, 'Look')).svg()).not.toContain('art on · motion on')
  expect(paneScene(base(520, 'Look', { opts: { ...opts, bandArt: 'off', motion: 'off' } })).svg()).not.toContain('art off · motion off')
  expect(paneScene(base(520, 'Look')).svg().split('Each part can show always').length - 1).toBe(1)
  expect(paneScene(base(520, 'Look')).svg()).not.toContain('Each part shows always')
  expect(paneScene(base(520, 'Look')).svg()).toContain('Match Claude Code · Auto')
  // About: the version is in the header, the licence in the intro, once each.
  expect(paneScene(base(520, 'About')).svg()).not.toContain('Version 0.1.0')
  // About runs setup again; Saving's This chat marker names the save point once.
  expect(paneScene(base(520, 'About')).regions.map(r => r.id)).toContain('about:setup')
  expect(paneScene(base(520, 'About')).svg()).toContain('>Run setup<')
  expect(paneScene(base(900, 'Saving')).svg()).toContain('>save point 75%<')
  expect(paneScene(base(900, 'Saving', { opts: { ...opts, autoBankAt: 60 } })).svg()).toContain('>save point 60%<')
  // History and Saves heroes carry no count pill: the status line says the count once.
  expect(paneScene(base(520, 'Saves')).svg()).not.toContain('3 in this project')
  // An applied change: the toast with Undo, a check by the setting, the echo follows.
  const applied = paneScene(base(520, 'Saving', { opts: { ...opts, bankMode: 'remind' }, applied: 'bankMode', undo: { label: 'When to save: Remind me' } }))
  expect(applied.svg()).toContain('Applied · When to save: Remind me')
  expect(applied.svg()).toContain('>Remind me<')
  expect(applied.regions.map(r => r.id)).toContain('undo')
})

test('Continue: S1 choice cards hold the full text and press to the setting', () => {
  for (const width of [340, 520, 760]) {
    const s = paneScene(base(width, 'Continue'))
    const r = s.regions.map(x => x.id)
    for (const id of ['set:continueBy:clear', 'set:continueBy:compact', 'set:hopContinue:auto', 'set:hopContinue:wait']) expect(r).toContain(id)
    const svg = s.svg()
    // Each card's words are drawn in full, wrapped, never cut.
    expect(svg).not.toContain('…')
    expect(words(svg)).toContain('with the summary Claude writes, the last 10 messages and your save.')
    expect(words(svg)).toContain('Leaves it in the prompt box to send yourself.')
  }
  // Two cards side by side from 440 px; stacked below.
  const wide = paneScene(base(520, 'Continue')).regions
  const a = wide.find(x => x.id === 'set:continueBy:clear')!
  const b = wide.find(x => x.id === 'set:continueBy:compact')!
  expect(a.y).toBe(b.y)
  const narrow = paneScene(base(340, 'Continue')).regions
  expect(narrow.find(x => x.id === 'set:continueBy:compact')!.y).toBeGreaterThan(narrow.find(x => x.id === 'set:continueBy:clear')!.y)
})

test('Saves keeps four scopes: This session, This project, Global, All projects (and Custom when set)', () => {
  const svg = paneScene(base(760, 'Saves')).svg()
  for (const label of ['This session 1', 'This project 3', 'Global 0', 'All projects 3']) expect(svg).toContain(label)
  expect(svg).not.toContain('Custom')
  for (const id of ['saves-scope:session', 'saves-scope:project', 'saves-scope:global', 'saves-scope:all']) expect(ids(base(760, 'Saves'))).toContain(id)
  const custom = base(760, 'Saves', { scopeFolders: { session: P, project: P, global: 'C:/g', custom: 'E:/own' } })
  expect(ids(custom)).toContain('saves-scope:custom')
})

test('Cost and Judge show counts only, never money; with both switches off no count shows', () => {
  const off = paneScene(base(520, 'Judge')).svg()
  expect(words(off)).toContain('No messages judged yet in this session.')
  expect(words(off)).not.toContain('answered by Haiku')
  expect(words(off)).not.toContain('Low ')
  expect(off).not.toMatch(/\$|€|USD|dollar|cents/i)
  const live = { ctx: 80, cacheLeft: 0, cacheTtl: 3_600_000, warmToday: 3, warmHours: [0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 0, 0], judge: { turns: 7, low: 3, medium: 3, high: 1, routed: 2 } }
  const on = paneScene(base(520, 'Judge', { opts: { ...opts, effortMode: 'auto', routeMode: 'haiku', keepWarm: '8h' }, live, cache: COLD })).svg()
  expect(words(on)).toContain('Picked low 3 \u00b7 medium 3 \u00b7 high 1')
  expect(words(on)).toContain('2 messages answered by Haiku')
  expect(words(on)).toContain('7 messages judged in this session.')
  expect(on).not.toContain('>7<')
  expect(on).not.toMatch(/\$|€|USD|dollar|cents/i)
  const cost = paneScene(base(520, 'Cost', { opts: { ...opts, keepWarm: '8h' }, live, cache: COLD })).svg()
  expect(cost).toContain('>3<') // keep-warm requests today
  expect(cost).toContain('>Cold<')
  expect(cost).not.toMatch(/\$|€|USD|dollar|cents/i)
  // The Requests page (tab id Cost) shows no money icon: the send arrow,
  // never the coin.
  const page = paneScene(base(520, 'Cost')).svg()
  expect(page).toContain(iconPath('send')!)
  expect(page).not.toContain(iconPath('coin')!)
})

test('Cost: the Cache clock tile replaces the Cache tile: ring, cools at, Save now hint, Keep warm only while it can help', () => {
  const warm = paneScene(base(520, 'Cost'))
  const svg = warm.svg()
  expect(svg).toContain('>WARM CLOCK<')
  // The Cache and Summaries section captions.
  expect(svg).toContain('>WARM CHAT<')
  expect(svg).toContain('>SUMMARIES<')
  // The cooling time shows once, at the timeline's right end.
  expect(svg).toContain('cools 15:03')
  expect(svg).not.toContain('cools at 15:03')
  expect(svg).toContain('>5 min warm<')
  expect(svg).toContain('Reads the warm chat')
  // The ring's arc is a path, never a rotated dashed circle (it did not draw on the desktop).
  expect(svg).not.toContain('rotate(-90')
  expect(warm.regions.map(r => r.id)).toContain('cache:warm')
  expect(warm.regions.map(r => r.id)).toContain('cache:save')
  // Under 2 min the save model writes the save, so the hint says so.
  const cool = paneScene(base(520, 'Cost', { cache: COOLING }))
  expect(cool.svg()).toContain('Written by Sonnet')
  expect(cool.svg()).toContain('>Cooling<')
  expect(cool.regions.map(r => r.id)).toContain('cache:warm')
  // Cold: Keep warm cannot help, so no button.
  const cold = paneScene(base(520, 'Cost', { cache: COLD }))
  expect(cold.regions.map(r => r.id)).not.toContain('cache:warm')
  expect(cold.regions.map(r => r.id)).toContain('cache:save')
  // Keep warm on: the pill instead of the button.
  const kw = paneScene(base(520, 'Cost', { opts: { ...opts, keepWarm: '3h' } }))
  // How long is said once, by the Keep warm setting on the same page.
  expect(kw.svg()).toContain('>Kept warm<')
  expect(kw.svg()).not.toContain('Kept warm up to 3 h')
  expect(kw.regions.map(r => r.id)).not.toContain('cache:warm')
  // Unknown: no number, nothing to press.
  const unknown = paneScene(base(520, 'Cost', { cache: null }))
  expect(unknown.svg()).toContain('Nothing to show yet.')
  expect(unknown.regions.map(r => r.id)).not.toContain('cache:save')
  // Motion off: no loop in the cooling ring.
  const still = paneScene(base(520, 'Cost', { cache: COOLING, opts: { ...opts, motion: 'off' } })).svg()
  expect(still).not.toContain('@keyframes sl')
  for (const c of [WARM, COOLING, COLD, null]) for (const width of [340, 520, 760]) expect(paneScene(base(width, 'Cost', { cache: c })).svg()).not.toMatch(/\$|€|USD|dollar|cents|NaN|undefined/)
})

test('run log counts: picks from judge rows, routes from first steps, not the effort sent', () => {
  const turns = [
    { kind: 'judge', model: 'code', pick: 'low' },
    { kind: 'step', index: 0, effort: 'low', routed: false },
    { kind: 'step', index: 1, effort: 'low', routed: false },
    { kind: 'judge', model: 'haiku', pick: 'high' },
    { kind: 'step', index: 0, effort: 'medium', routed: false },
    { kind: 'judge', model: 'jev', pick: 'low simple' },
    { kind: 'step', index: 0, effort: '', routed: true },
  ]
  expect(runLogCounts(turns)).toEqual({ turns: 3, low: 2, medium: 0, high: 1, routed: 1 })
  expect(runLogCounts([])).toEqual({ turns: 0, low: 0, medium: 0, high: 0, routed: 0 })
})

test('keep-warm counts: today and the last 12 hours, only requests that read the cache', () => {
  const now = new Date(2026, 10, 23, 15, 30).getTime()
  const iso = (h: number, m = 0) => new Date(2026, 10, 23, h, m).toISOString()
  const w = warmCounts([
    { at: iso(15, 10), kind: 'warm', ok: true, read: 900 },
    { at: iso(13, 0), kind: 'warm', ok: true, read: 900 },
    { at: iso(13, 5), kind: 'warm', ok: false, read: 0 },
    { at: new Date(2026, 10, 22, 23, 0).toISOString(), kind: 'warm', ok: true, read: 900 },
    // A save fork and a refresh check read the cache too; they are not keep-warm pings.
    { at: iso(15, 20), ok: true, read: 900 },
  ], now)
  expect(w.today).toBe(2)
  expect(w.hours.length).toBe(12)
  expect(w.hours[11]).toBe(1)
  expect(w.hours[9]).toBe(1)
  // Last night's request is not today's and is older than 12 hours.
  expect(w.hours.reduce((a, b) => a + b, 0)).toBe(2)
})

test('nothing is cut off: every tab and state at every pane width from 340 to 900 px', () => {
  const states: [string, Partial<PaneData>][] = [
    ...PANE_TABS.map((t): [string, Partial<PaneData>] => [t, {}]),
    ['Saving', { isPaused: true, undo: { label: 'Keep warm while idle: 8 h' }, applied: 'bankMode' }],
    ['Saves', { deleteArmed: saves[0]!.path }],
    ['Saves', { isSavesUnreadable: true, saves: [] }],
    ['Saves', { savesScope: 'session', saves: [] }],
    ['Session', { session: null }],
    ['Session', { sessQuery: { ...SESSION_QUERY, sub: 'archive' } }],
    ['Session', { sessQuery: { ...SESSION_QUERY, sub: 'dropped' } }],
    ['About', { isArmed: true }],
    // The Cache clock in each temperature, keep warm on, a request running.
    ['Cost', { cache: COOLING }],
    ['Cost', { cache: COLD }],
    ['Cost', { cache: null }],
    ['Cost', { cache: WARM, opts: { ...opts, keepWarm: 'inf', saveModel: 'haiku' } }],
    ['Cost', { cache: { ...WARM, isWarming: true } }],
  ]
  for (let cols = 46; cols <= 121; cols += 3) {
    const width = cols * 7.5 - 4
    for (const [tab, extra] of states) {
      const s = paneScene(base(width, tab, extra))
      const svg = s.svg()
      if (svg.includes('…')) throw new Error(`${tab} ${width}: text cut: ${[...svg.matchAll(/>([^<]*…[^<]*)</g)].map(m => m[1]).join(' | ')}`)
      expect(s.h % 20).toBe(0)
      const rs = s.regions
      for (const r of rs) if (r.x < -4 || r.x + r.w > width + 4) throw new Error(`${tab} ${width}: ${r.id} leaves the pane`)
      for (let i = 0; i < rs.length; i++)
        for (let j = i + 1; j < rs.length; j++) {
          const a = rs[i]!, b = rs[j]!
          if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) throw new Error(`${tab} ${width}: ${a.id} overlaps ${b.id}`)
        }
    }
  }
})

test('wrapText keeps every word and never exceeds the width', () => {
  const text = 'Clearing refuses while subagents are still working (background shells are not visible to savepoint).'
  const lines = wrapText(text, 11.5, 120)
  expect(lines.join(' ')).toBe(text)
  expect(lines.length).toBeGreaterThan(3)
})

test('no label or hint runs under an icon chip, in any tab, state or setup step, 380 to 760 px', () => {
  const states: [string, Partial<PaneData>][] = [
    ...PANE_TABS.map(t => [t, {}] as [string, Partial<PaneData>]),
    ['Saving', { isPaused: true }],
    ['Saving', { applied: 'bankMode', undo: { label: 'When to save: Remind me' } as any }],
    ['Cost', { opts: { ...opts, keepWarm: '8h', effortMode: 'auto', routeMode: 'haiku' } }],
    ['Saves', { savesScope: 'session', saves: [] }],
    ['Session', { session: null }],
    ['Session', { sessQuery: { ...SESSION_QUERY, sub: 'archive' } }],
    ['Session', { sessQuery: { ...SESSION_QUERY, sub: 'dropped' } }],
    ['About', { isArmed: true }],
  ]
  let chipCount = 0
  for (const width of [380, 446, 520, 600, 680, 760]) {
    for (const [tab, extra] of states) {
      const r = drawnBoxes(() => paneScene(base(width, tab, extra)).svg())
      chipCount += r.chips.length
      if (r.hits.length) throw new Error(`${tab} ${width}: ${r.hits.join('; ')}`)
    }
    for (let step = 0; step <= SETUP_STEPS; step++) {
      const d = { ...base(width, 'Saving'), step, fileName: '2026-11-23-abcd1234.md', folderWhere: 'project', sessionFolder: null } as any
      const r = drawnBoxes(() => setupScene(d).svg())
      chipCount += r.chips.length
      if (r.hits.length) throw new Error(`setup step ${step} ${width}: ${r.hits.join('; ')}`)
    }
  }
  // The recorder saw the chips (a guard against the hooks drawing elsewhere).
  expect(chipCount).toBeGreaterThan(200)
  expect(textW('Save point', 12.5, true)).toBeGreaterThan(50)
})

// ---- Cost clock and section order ----
test('Cost clock in the cache colour: ember ring, word, timeline and dot while warm; frost when cold', () => {
  const cost = paneScene(base(520, 'Cost')).svg()
  expect(cost).toContain('stroke="#f08a3c" stroke-width="6"')
  expect(cost).toContain('fill="#f08a3c" text-anchor="start">Warm<')
  expect(cost).toMatch(/<circle cx="31" cy="\d+" r="3" fill="#f08a3c">/)
  expect(cost).toMatch(/<rect x="[\d.]+" y="\d+" width="\d+" height="6" rx="3" fill="#f08a3c"/)
  const cold = paneScene(base(520, 'Cost', { cache: COLD })).svg()
  expect(cold).toContain('fill="#7cc4ff" text-anchor="start">Cold<')
  expect(cold).toMatch(/<circle cx="31" cy="\d+" r="3" fill="#7cc4ff">/)
})

test('Cost in two groups: Cache (clock, Keep warm while idle, requests) then Summaries (Compaction); the judge is on its own page, nothing cut', () => {
  const order = ['>WARM CHAT<', '>WARM CLOCK<', '>Keep warm while idle<', '>KEEP-WARM REQUESTS<', '>SUMMARIES<', '>Compaction model<']
  for (const width of [380, 520, 760]) {
    for (const c of [WARM, COOLING, COLD, null]) {
      const svg = paneScene(base(width, 'Cost', { cache: c })).svg()
      const at = order.map(t => svg.indexOf(t))
      expect(at.every(i => i >= 0)).toBe(true)
      for (let i = 1; i < at.length; i++) expect(at[i]!).toBeGreaterThan(at[i - 1]!)
      expect(svg).not.toContain('>PER MESSAGE<')
      expect(svg).not.toContain('…')
    }
  }
  // The echoes moved with their groups.
  const svg = paneScene(base(760, 'Cost')).svg()
  expect(svg).not.toContain('>Warm off<')
  expect(svg.indexOf('>Same as chat<')).toBeGreaterThan(svg.indexOf('>KEEP-WARM REQUESTS<'))
  expect(svg).not.toContain('Effort per message')
})

// A keep-warm ping moves the cache window, not the last reply.
test('Cost timeline: a keep-warm ping is not shown as the last reply', () => {
  const replied = at('2026-11-23T14:50')
  const pinged = paneScene(base(520, 'Cost', { cache: { ...WARM, ttl: 3_600_000, coolsAt: at('2026-11-23T16:02'), lastReplyAt: replied } })).svg()
  expect(pinged).not.toContain('last reply 15:02')
  expect(pinged).toContain('kept warm 15:02')
  const plain = paneScene(base(520, 'Cost', { cache: { ...WARM, ttl: 3_600_000, coolsAt: at('2026-11-23T15:50'), lastReplyAt: replied } })).svg()
  expect(plain).toContain('last reply 14:50')
})

test('paneOpts carries every option key from the defaults', () => {
  const o = readOptions({})
  expect(Object.keys(paneOpts(o)).sort()).toEqual(Object.keys(DEFAULT_OPTIONS).sort())
  for (const k of Object.keys(DEFAULT_OPTIONS)) expect((paneOpts({ ...o, [k]: 'x' }) as any)[k]).toBe('x')
})

test('copy: the routing hint uses no token or cache jargon', () => {
  expect(judgeRouteText()).not.toMatch(/tokens|30k|150k|cache|transcript/i)
  expect(judgeRouteText()).toContain('only early in a chat, while it is short')
})

test('Cost and Spend show as Requests and Activity; the tab id stays Cost', () => {
  for (const width of [340, 520, 1000]) {
    const s = paneScene(base(width, 'Cost'))
    const svg = s.svg()
    expect(svg).toContain('>Requests<')
    expect(svg).toContain('>ACTIVITY<')
    expect(svg).not.toContain('>Cost<')
    expect(svg).not.toContain('SPEND')
    expect(s.regions.map(r => r.id)).toContain('tab:Cost')
  }
  expect(tabLabel('Cost')).toBe('Requests')
  expect(tabLabel('Judge')).toBe('Judge')
})

test('language option: auto, or any well-formed tag, so a 13th language file needs no code change', () => {
  expect(readOptions({}).language).toBe('auto')
  expect(readOptions({ language: 'ja' }).language).toBe('ja')
  expect(readOptions({ language: 'pl' }).language).toBe('pl')
  expect(readOptions({ language: 'zh-Hans' }).language).toBe('zh-Hans')
  for (const bad of ['', '../x', 'english language', 5, null, 'toolongtag']) expect(readOptions({ language: bad }).language).toBe('auto')
})

// A language file, loaded the way a session loads it.
async function loadLocale(tag: string, endonym: string) {
  const dir = `C:/plug/savepoint/${LOCALES_DIR}`
  const text = JSON.stringify({ tag, endonym, aliases: [], messages: { 'lang.auto': 'Auto' } })
  const $ = {
    plugin: { root: 'C:/plug/savepoint' },
    fs: { list: async (p: string) => (p === dir ? [{ name: `${tag}.json`, kind: 'file' }] : []), read: async (p: string) => (p === `${dir}/${tag}.json` ? text : null) },
    store: { get: async () => undefined, set: async () => undefined },
    settings: { read: async () => undefined },
  }
  await loadLocales($)
}

test('Look: the language picker is Auto, English and every loaded language file', async () => {
  const langIds = (d: PaneData) => paneScene(d).regions.map(r => r.id).filter(id => id.startsWith('set:language:'))
  expect(langIds(base(520, 'Look'))).toEqual(['set:language:auto', 'set:language:en'])
  expect(paneSeg('language')!.options).toEqual([['auto', 'Auto'], ['en', 'English']])
  const svg = paneScene(base(520, 'Look')).svg()
  expect(svg).not.toMatch(/translations ship|English for now|localization pass/)
  await loadLocale('nl', 'Nederlands')
  try {
    expect(langIds(base(520, 'Look'))).toEqual(['set:language:auto', 'set:language:en', 'set:language:nl'])
    const nl = paneScene(base(520, 'Look', { opts: { ...opts, language: 'nl' } as any })).svg()
    expect(nl).toContain('>Nederlands<')
    expect(tipFor('set:language:nl')).toContain('Nederlands')
  } finally {
    resetI18nForTest()
  }
})

test('language tips name the language only; an orphan pick reads "<tag> (no file)" and Auto shows as picked', () => {
  // The hint above the grid says what Auto does; the tip does not repeat it.
  expect(tipFor('set:language:auto')).toBe('Auto')
  expect(tipFor('set:language:en')).toBe('English')
  expect(LONG_HINTS.language).toContain('Auto follows')
  const pl = paneScene(base(520, 'Look', { opts: { ...opts, language: 'pl' } as any })).svg()
  expect(pl).toContain('pl (no file)')
  // The picked cell is drawn bold: Auto, since no file is loaded for pl.
  const bold = [...pl.matchAll(/font-size="12" font-weight="600" fill="[^"]+" text-anchor="start">([^<]+)</g)].map(m => m[1])
  expect(bold).toContain('Auto')
  // A long typed tag is cut, so the chip keeps its width.
  const long = paneScene(base(520, 'Look', { opts: { ...opts, language: 'x-'.repeat(40) } as any }))
  expect(long.svg()).toContain('(no file)')
  expect(long.svg()).not.toContain('x-'.repeat(40))
})

test('wrapText breaks a long word by user-seen characters, never inside one', () => {
  const flags = '\u{1F1F7}\u{1F1F4}'.repeat(12)
  const lines = wrapText(flags, 12, 40)
  expect(lines.length).toBeGreaterThan(1)
  expect(lines.join('')).toBe(flags)
  for (const l of lines) expect(l.length % 4).toBe(0)
  expect(wrapText('日本。語', 10, 20)).toEqual(['日', '本。', '語'])
})
