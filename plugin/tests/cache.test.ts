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
import { CACHE_HUE, compose, rimSvg } from '../hooks/art'
import { cacheLeft } from '../hooks/core'
import { diag, noteFork } from '../hooks/diag'
import { cacheViewOf } from '../hooks/model'
import { lastAssistantAt } from '../hooks/transcript'
import { pickCacheLines } from '../hooks/band'
import { menuWidthPx } from '../hooks/menu'
import { cacheHue, cacheLine, coolsWords, DRAWER_H, drawerTip, keptWarmWords, menuScene, ringSvg, saveHint, saveHintId, type MenuCache, type MenuData } from '../hooks/menu-scenes'
import { cacheFact, cacheTemp, coolLeadMs, isCacheShown, derive, type Snapshot } from '../hooks/state'
import { textW } from '../hooks/svg-kit'
import { cacheClockSub } from '../hooks/pane-scenes'

// One cache clock for the band's rim and facts line, the drawer and the dock;
// Cooling starts at the keep-warm lead (75 s for 5 min caches, 6 min for 1 h).
const AT = Date.UTC(2026, 10, 23, 15, 0)

const MIN = 60_000

function snap(over: Partial<Snapshot> = {}): Snapshot {
  return { ctx: 40, cacheLeft: 40 * MIN, cacheTtl: 3_600_000, isWarming: false, edits: 0, uncommitted: 0, savedAt: AT - 6 * MIN, step: null, stepIndex: null, stepCount: null, isCold: false, heldEdits: null, paused: null, failed: null, restoredAt: null, restoredFile: null, suggest: false, savePoint: 75, at: AT, ...over }
}

const WARM: MenuCache = { temp: 'warm', left: 4 * MIN, ttl: 5 * MIN, isWarming: false, coolsAt: AT + 4 * MIN, isForkable: true }

const drawer = (width: number, cache: MenuCache | null, extra: Partial<MenuData> = {}): MenuData => ({
  view: 'home',
  opts: { bankMode: 'auto', autoBankAt: 75, saveModel: 'sonnet', keepWarm: 'off', compactModel: 'same', motion: 'on' },
  flash: null, applied: null,
  saves: { rows: [], count: 0, bytes: 0, page: 0, pages: 1, scope: 'project' },
  notes: null, width, scheme: 'dark', stateTag: 'Saved', version: '0.1.0', now: AT, cache, ...extra,
})

test('Cooling starts at the keep-warm lead: 75 s for a 5 min cache, 6 min for 1 h (or unknown)', () => {
  expect(coolLeadMs(5 * MIN)).toBe(75_000)
  expect(coolLeadMs(3_600_000)).toBe(6 * MIN)
  expect(coolLeadMs(null)).toBe(6 * MIN)
  // 5 min cache: warm at 4 min and at 76 s, cooling at 75 s and 1 s.
  expect(derive(snap({ cacheTtl: 5 * MIN, cacheLeft: 4 * MIN }))).toBe('saved')
  expect(derive(snap({ cacheTtl: 5 * MIN, cacheLeft: 76_000 }))).toBe('saved')
  expect(derive(snap({ cacheTtl: 5 * MIN, cacheLeft: 75_000 }))).toBe('cooling')
  expect(derive(snap({ cacheTtl: 5 * MIN, cacheLeft: 1_000 }))).toBe('cooling')
  // 1 h cache: warm at 7 min, cooling at 6 min.
  expect(derive(snap({ cacheLeft: 7 * MIN }))).toBe('saved')
  expect(derive(snap({ cacheLeft: 6 * MIN }))).toBe('cooling')
  // The temperature follows the same lead; a keep-warm request running is warm.
  expect(cacheTemp(4 * MIN, 5 * MIN)).toBe('warm')
  expect(cacheTemp(60_000, 5 * MIN)).toBe('cooling')
  expect(cacheTemp(60_000, 5 * MIN, true)).toBe('warm')
  expect(cacheTemp(0, 5 * MIN)).toBe('cold')
  expect(cacheTemp(-5 * MIN, 5 * MIN, true)).toBe('cold')
  expect(cacheTemp(null, 5 * MIN)).toBe(null)
})

test('the facts line names the cache, except in the states that already say it', () => {
  // Only in the last half of the cache's life.
  expect(cacheFact('saved', 2 * MIN, 5 * MIN)).toBe('replies slow in 2m')
  expect(cacheFact('saved', 4 * MIN, 5 * MIN)).toBe(null)
  expect(cacheFact('unsaved', 50_000, 5 * MIN)).toBe('replies slow in 1m')
  expect(cacheFact('saved', -1, 5 * MIN)).toBe('next reply slow')
  expect(cacheFact('saved', null, 5 * MIN)).toBe(null)
  for (const s of ['warming', 'cooling', 'asleep'] as const) expect(cacheFact(s, 4 * MIN, 5 * MIN)).toBe(null)
})

test('the cache fact drops first when it would add a row or cut a line', () => {
  const a = [{ text: '1m ago · 8% of compact' }]
  const one = [{ text: '1m ago · 8% of compact · cache 4m left' }]
  expect(pickCacheLines(a, one)).toBe(one)
  expect(pickCacheLines(a, [{ text: '1m ago' }, { text: '8% · cache 4m left' }])).toBe(a)
  expect(pickCacheLines(a, [{ text: '1m ago · 8% of compact · cac…' }])).toBe(a)
  expect(pickCacheLines(a, null)).toBe(a)
})

test('the rim: ember breathing, frost specks, still frost when cold, nothing when unknown; Motion off is still', () => {
  const warm = rimSvg('warm', 700, 64, 'dark', true)
  expect(warm).toContain('data-rim="warm"')
  expect(warm).toContain('#f08a3c')
  expect(warm).toContain('class="sp-rim-g"')
  expect(warm).toContain('@keyframes sp-rim-br')
  // Motions are class rules, never inline style animations (they did not run on the desktop).
  expect(warm).not.toMatch(/style="[^"]*animation/)
  const cool = rimSvg('cooling', 700, 64, 'light', true)
  expect(cool).toContain(CACHE_HUE.frost.light)
  expect((cool.match(/class="sp-rim-s\d"/g) ?? []).length).toBe(4)
  const cold = rimSvg('cold', 700, 64, 'dark', true)
  expect(cold).not.toContain('@keyframes')
  expect((cold.match(/<path d="M/g) ?? []).length).toBe(4)
  expect(rimSvg(null, 700, 64, 'dark', true)).toBe('')
  for (const t of ['warm', 'cooling'] as const) expect(rimSvg(t, 700, 64, 'dark', false)).not.toContain('@keyframes')
  // The line sits at the band's bottom edge, inside its border.
  expect(warm).toContain('y1="62"')
  // In the aura frame, outside the art's fade mask; alone when the art is off.
  const both = compose(null, '<svg class="x-root"><rect/></svg>', 700, 64, true, 'dark', 0, 480, warm)
  expect(both).toContain('mask="url(#sp-cm)"')
  expect(both.indexOf('data-rim')).toBeGreaterThan(both.indexOf('</svg></g>'))
  const alone = compose(null, '', 700, 64, true, 'dark', 0, 480, cold)
  expect(alone).toContain('data-rim="cold"')
  expect(alone).not.toContain('x-root')
})

test('the drawer keeps its 160 px and carries the clock in the Settings tile; Save now says what it reads', () => {
  expect(saveHint(WARM, 'sonnet')).toBe('Reads the warm chat')
  expect(saveHint({ ...WARM, temp: 'cooling', left: MIN, isForkable: false }, 'haiku')).toBe('Written by Haiku')
  expect(saveHint(null, 'sonnet')).toBe('Writes the save file')
  for (const width of [386, 420, 648, 701, 723]) {
    for (const c of [WARM, { ...WARM, temp: 'cooling', left: MIN, isForkable: false } as MenuCache, { ...WARM, temp: 'cold', left: 0, coolsAt: null, isForkable: false } as MenuCache, null]) {
      const s = menuScene(drawer(width, c))!
      expect(s.h).toBe(160)
      const svg = s.svg()
      expect(svg).not.toMatch(/NaN|undefined/)
      if (c && c.temp !== 'cold') expect(svg).toContain('stroke-linecap="round"></path>')
      if (c === null) expect(svg).not.toContain('Writes the save file') // row descriptions are hover tips now
    }
  }
  const wide = menuScene(drawer(701, WARM))!.svg()
  // Line 1: ring and when it cools; line 2: how long keep warm holds it.
  expect(wide).toContain('>Cools in 4 min<')
  expect(menuScene(drawer(701, { ...WARM, temp: 'cold', left: 0, coolsAt: null, isForkable: false }))!.svg()).toContain('>Cold now<')
  expect(wide).toContain('Keep warm off')
  expect(wide).not.toContain('Reads the warm chat')
  expect(menuScene(drawer(701, null))!.svg()).toContain('Keep warm off')
  // Paused keeps its own words.
  expect(menuScene(drawer(701, WARM, { isPaused: true }))!.svg()).toContain('Save now still works')
  // The line fits its tile at its wordings.
  expect(textW(cacheLine(drawer(701, WARM), 152) ?? '', 11.5)).toBeLessThanOrEqual(152)
})

test('desktop fidelity: the band inner width is cols x 7.5 - 12 at 88 and 99 columns', () => {
  expect(menuWidthPx(88)).toBe(648)
  expect(menuWidthPx(99)).toBe(730.5)
})

test('the ring clock is drawn with a path arc, full when fresh, dashed when unknown', () => {
  expect(ringSvg(20, 20, 10, 2, WARM, '#fff', '#333')).toContain('<path d="M20 10 A10 10')
  expect(ringSvg(20, 20, 10, 2, { ...WARM, left: 5 * MIN }, '#fff', '#333')).not.toContain('<path')
  expect(ringSvg(20, 20, 10, 2, null, '#fff', '#333')).toContain('stroke-dasharray="3 3"')
})

// ---- Cache colour and clock ----
test('one cache colour: ember while warm, frost cooling or cold, the same on the rim, the drawer ring and the Cost clock', () => {
  const kit = { t3: '#888' }
  for (const scheme of ['dark', 'light'] as const) {
    expect(cacheHue('warm', scheme, kit)).toBe(CACHE_HUE.ember[scheme])
    expect(cacheHue('cooling', scheme, kit)).toBe(CACHE_HUE.frost[scheme])
    expect(cacheHue('cold', scheme, kit)).toBe(CACHE_HUE.frost[scheme])
    expect(rimSvg('warm', 700, 64, scheme, false)).toContain(CACHE_HUE.ember[scheme])
    expect(rimSvg('cold', 700, 64, scheme, false)).toContain(CACHE_HUE.frost[scheme])
  }
  expect(CACHE_HUE.ember.dark).toBe('#f08a3c')
  expect(cacheHue(null, 'dark', kit)).toBe('#888')
  // The drawer ring and the Cost clock (ring, word, timeline, caption dot) draw ember, never the Cost yellow.
  const dr = menuScene(drawer(701, WARM))!.svg()
  expect(dr).toContain('stroke="#f08a3c" stroke-width="2" stroke-linecap="round"')
  // The Cost clock's share of this rule: settings.test.ts.
  // The rim is about half its first strength.
  expect(rimSvg('warm', 700, 64, 'dark', false)).toContain('opacity="0.42"')
})

test('the quiet rule: rim and facts only in the last 30 min of a 1 h cache, the last half of a 5 min one, and cooling or cold', () => {
  const H = 3_600_000
  expect(isCacheShown(31 * MIN, H)).toBe(false)
  expect(isCacheShown(30 * MIN, H)).toBe(true)
  expect(isCacheShown(31 * MIN, null)).toBe(false)
  expect(isCacheShown(3 * MIN, 5 * MIN)).toBe(false)
  expect(isCacheShown(150_000, 5 * MIN)).toBe(true)
  expect(isCacheShown(0, H)).toBe(true)
  expect(isCacheShown(-10 * MIN, H)).toBe(true)
  expect(isCacheShown(null, H)).toBe(false)
  expect(cacheViewOf('saved', snap({ cacheLeft: 59 * MIN })).isRim).toBe(false)
  expect(cacheViewOf('saved', snap({ cacheLeft: 59 * MIN })).fact).toBe(null)
  expect(cacheViewOf('saved', snap({ cacheLeft: 20 * MIN })).isRim).toBe(true)
  expect(cacheViewOf('saved', snap({ cacheLeft: 20 * MIN })).fact).toBe('replies slow in 20m')
  expect(cacheViewOf('cooling', snap({ cacheLeft: 4 * MIN })).isRim).toBe(true)
  expect(cacheViewOf('saved', snap({ cacheLeft: -MIN, ctx: 10 })).fact).toBe('next reply slow')
})

test('a stale chat: the last reply time comes from the transcript, never invented', () => {
  const row = (o: object) => JSON.stringify(o)
  const at1 = '2026-11-20T09:15:00.000Z'
  const file = [
    row({ type: 'user', timestamp: '2026-11-20T09:14:00.000Z', message: { role: 'user' } }),
    row({ type: 'assistant', timestamp: at1, message: { role: 'assistant', model: 'claude-opus-5-5' } }),
    row({ type: 'assistant', isSidechain: true, timestamp: '2026-11-20T09:20:00.000Z', message: {} }),
    row({ type: 'assistant', timestamp: '2026-11-20T09:21:00.000Z', message: { model: '<synthetic>' } }),
    row({ type: 'user', timestamp: '2026-11-20T09:30:00.000Z', message: { role: 'user' } }),
    '',
  ].join('\n')
  expect(lastAssistantAt(file)).toBe(Date.parse(at1))
  // A tail read cuts the first line: it is skipped, not misread.
  expect(lastAssistantAt(`istant","timestamp":"2026-11-20T09:59:00Z"}\n${file}`)).toBe(Date.parse(at1))
  // No timestamp, or no assistant row: unknown stays unknown.
  expect(lastAssistantAt(row({ type: 'assistant', message: {} }))).toBe(null)
  expect(lastAssistantAt(row({ type: 'assistant', timestamp: 'not a time' }))).toBe(null)
  expect(lastAssistantAt(row({ type: 'user', timestamp: at1 }))).toBe(null)
  expect(lastAssistantAt('')).toBe(null)
  // Seeded, a reply 3 days old reads cold.
  expect(cacheTemp(cacheLeft({ lastMainAt: Date.parse(at1), ttlMs: 3_600_000 } as any, Date.parse('2026-11-23T09:00:00Z')), 3_600_000)).toBe('cold')
})

test('the drawer: the clock rides the Settings summary line, the tile keeps its height', () => {
  for (const width of [386, 420, 648, 701, 723]) {
    for (const c of [WARM, { ...WARM, temp: 'cooling', left: MIN, isForkable: false } as MenuCache, { ...WARM, temp: 'cold', left: 0, coolsAt: null, isForkable: false } as MenuCache, null]) {
      expect(menuScene(drawer(width, c))!.h).toBe(DRAWER_H)
    }
  }
  expect(DRAWER_H).toBe(160)
  const wide = menuScene(drawer(701, WARM))!.svg()
  // Two lines: the minutes first, "Keep warm off" under them.
  const y1 = /<text x="[\d.]+" y="([\d.]+)"[^>]*>Cools in 4 min</.exec(wide)?.[1]
  const y2 = /<text x="[\d.]+" y="([\d.]+)"[^>]*>Keep warm off</.exec(wide)?.[1]
  expect(y1).toBeDefined()
  expect(Number(y2)).toBe(Number(y1) + 15)
  expect(wide).toContain('>Keep warm off<')
})

test('drawer height against the band cap: measured, reported', () => {
  // The band card: 24 px of border and padding (two Text rows = 64 px on the
  // desktop), the main row of at least 2 rows, then the drawer.
  // The cap is about 247 px at 12 rows; 20 px of slack keeps it from scrolling.
  const CHROME = 24
  const CAP = 247
  const open = (headerRows: number) => CHROME + headerRows * 20 + Math.ceil(DRAWER_H / 20) * 20
  // No credit row in the drawer: 8 rows.
  expect(Math.ceil(DRAWER_H / 20)).toBe(8)
  // Two header rows: 224 px, under the 227 px target at maxRows 12.
  expect(open(2)).toBe(224)
  expect(open(2)).toBeLessThanOrEqual(227)
  expect(open(2)).toBeLessThanOrEqual(CAP)
})

test('Save now tip adds the live hint; the Settings tip says why keep warm matters; keep-warm words', () => {
  expect(drawerTip('save', { saveHint: saveHintId(WARM, 'sonnet') }, 2000)).toBe('Write a save file of this chat now. Reads the warm chat.')
  expect(drawerTip('save', {}, 2000)).toBe('Write a save file of this chat now.')
  // Too narrow for both: the static tip alone.
  expect(drawerTip('save', { saveHint: 'warm' }, textW('Write a save file of this chat now.', 11.5) + 20)).toBe('Write a save file of this chat now.')
  expect(drawerTip('settings', {}, 2000)).toBe('A warm chat answers faster. savepoint keeps it warm while you are away.')
  expect(coolsWords(WARM)).toBe('Cools in 4 min')
  expect(coolsWords({ ...WARM, temp: 'cold', left: 0 })).toBe('Cold now')
  expect(coolsWords(null)).toBeNull()
  expect(keptWarmWords('24h')).toBe('Kept warm up to 1 day')
  expect(keptWarmWords('off')).toBe('Keep warm off')
})

test('keep-warm run-log rows carry kind warm; save forks carry none', () => {
  const n = diag.warm.length
  noteFork({ kind: 'warm', ok: true, read: 1, write: 0, note: '' })
  noteFork({ ok: true, read: 1, write: 0, note: 'fork-bank' })
  const [w, f] = diag.warm.slice(-2)
  expect(w!.kind).toBe('warm')
  expect((f as any).kind).toBeUndefined()
  diag.warm.splice(n)
})

test('Reads the warm chat follows the short-chat rule in the drawer and the Cost tab', () => {
  const warm = { temp: 'warm' as const, left: 300_000, ttl: 300_000, isWarming: false, coolsAt: 1, isForkable: true }
  expect(saveHint(warm, 'sonnet')).toBe('Reads the warm chat')
  expect(saveHint({ ...warm, isShortChat: true }, 'sonnet')).toBe('Written by Sonnet')
  expect(cacheClockSub({ ...warm, isShortChat: true }, 'off', 'haiku')).toContain('short chat, so a save now is written by Haiku')
  expect(cacheClockSub(warm, 'off', 'haiku')).toContain('a save now reads it too')
})
