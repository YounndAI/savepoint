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

import { DEFAULT_OPTIONS } from '../hooks/core'
import { menuScene, wideCutoff, type MenuCache, type MenuData } from '../hooks/menu-scenes'
import { CELL, clickRegions, marksParts, palette, textW, tipBox, withMarks } from '../hooks/svg-kit'
import { bandButtons, bandStrip, stripCols } from '../hooks/band'
const LABEL_X_TEST = 34
import { PANE_TABS, paneScene, type PaneData } from '../hooks/pane-scenes'
import { paneData } from './fixtures/pane-data'

// Layer order: every click region sits on a drawn control inside the
// picture, none covers a native control's placement box, and the band and
// drawer draw no tooltip. Each fact is said once per view.

const AT = Date.UTC(2026, 10, 24, 12)
const MIN = 60_000
const WARM: MenuCache = { temp: 'warm', left: 4 * MIN, ttl: 5 * MIN, coolsAt: AT + 4 * MIN, isForkable: true, isShortChat: false } as any

const drawer = (width: number, extra: Partial<MenuData> = {}): MenuData => ({
  view: 'home',
  opts: { bankMode: 'auto', autoBankAt: 75, saveModel: 'sonnet', keepWarm: '24h', compactModel: 'same', motion: 'on' },
  flash: null, applied: null,
  saves: { rows: [], count: 0, bytes: 0, page: 0, pages: 1, scope: 'project' },
  notes: null, width, scheme: 'dark', stateTag: 'Saved', version: '0.1.0', now: AT, cache: WARM, ...extra,
} as any)


type Sc = { w?: number; h: number; regions: { id: string; x: number; y: number; w: number; h: number }[]; vis: Record<string, { x: number; y: number; w: number; h: number }>; svg(): string }

const DOCK_W = [360, 500, 700]
const DRAWER_W = [386, 701]

function* views(): Generator<[string, Sc, number]> {
  for (const w of DRAWER_W) {
    for (const [name, extra] of [['home', {}], ['paused', { isPaused: true }], ['cold', { cache: null }]] as [string, Partial<MenuData>][]) {
      const sc = menuScene(drawer(w, extra)) as unknown as Sc
      if (sc) yield [`drawer ${name} ${w}`, sc, w]
    }
  }
  for (const w of DOCK_W) {
    for (const tab of PANE_TABS) yield [`dock ${tab} ${w}`, paneScene(paneData(w, tab)) as unknown as Sc, w]
    for (const keepWarm of ['off', '1h']) for (const cache of [WARM, { ...WARM, temp: 'cooling' as const, left: MIN }]) {
      yield [`dock Cost ${keepWarm} ${cache.temp} ${w}`, paneScene(paneData(w, 'Cost', { cache, opts: { ...DEFAULT_OPTIONS, keepWarm } as any })) as unknown as Sc, w]
    }
    for (const extra of [{ jevKeyFrom: 'file', jevKeyTail: 'abcd' }, { jevKeyFrom: null, jevKeyEditing: true }, { jevKeyFrom: null }] as Partial<PaneData>[]) {
      yield [`dock Judge key ${JSON.stringify(extra)} ${w}`, paneScene(paneData(w, 'Judge', { ...extra, opts: { ...DEFAULT_OPTIONS, judge: 'jev' } as any })) as unknown as Sc, w]
    }
  }
}

const overlaps = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y

test('layers: each click region has a drawn box, stays inside the picture, never covers a native placement box', () => {
  const bad: string[] = []
  for (const [name, sc, w] of views()) {
    const ids = new Set(sc.regions.map(r => r.id))
    for (const r of sc.regions) {
      if (!sc.vis[r.id]) bad.push(`${name}: ${r.id} has no drawn box`)
      if (r.x < 0 || r.y < 0 || r.x + r.w > w + 1 || r.y + r.h > sc.h + 1) bad.push(`${name}: ${r.id} outside the picture`)
    }
    // A vis box with no region is a native control's placement box.
    for (const [id, v] of Object.entries(sc.vis)) {
      if (ids.has(id)) continue
      for (const r of sc.regions) if (overlaps(r, v)) bad.push(`${name}: ${r.id} covers native ${id}`)
    }
  }
  expect(bad).toEqual([])
})

test('drawer insets: cards sit 5 px in at the left and right, flush at the bottom', () => {
  const bad: string[] = []
  for (const w of [386, 420, 648, 701, 730.5]) {
    for (const isCompact of [false, true]) {
      const sc = menuScene(drawer(w, { isCompact } as any)) as unknown as Sc
      // The cards: every rounded rect the picture draws.
      const svg = sc.svg()
      const ox = +(svg.match(/<g transform="translate\(([\d.-]+) 0\)">/)?.[1] ?? 0)
      const vs = [...svg.matchAll(/<rect x="([\d.-]+)" y="([\d.-]+)" width="([\d.]+)" height="([\d.]+)" rx=/g)].map(m => ({ x: +m[1]! + ox, y: +m[2]!, w: +m[3]!, h: +m[4]! }))
      const left = Math.min(...vs.map(v => v.x))
      const right = w - Math.max(...vs.map(v => v.x + v.w))
      const bottom = sc.h - Math.max(...vs.map(v => v.y + v.h))
      if (Math.abs(left - 5) > 0.5 || Math.abs(right - 5) > 0.5 || Math.abs(bottom) > 0.5) bad.push(`${w}${isCompact ? ' compact' : ''}: left ${left} right ${right} bottom ${bottom}`)
    }
  }
  expect(bad).toEqual([])
})

test('drawer cutoff: at the narrowest three-column width every label and the armed text fit their row', () => {
  const bad: string[] = []
  for (const isCompact of [false, true]) {
    const w = wideCutoff(drawer(701, { isCompact } as any))
    const sc = menuScene(drawer(w, { isCompact } as any)) as unknown as Sc
    const ids = sc.regions.map(r => r.id)
    if (!ids.includes('save') || !sc.regions.some(r => r.id === 'save' && r.w > 200)) bad.push(`${w}: not three columns`)
    const row = sc.regions.find(r => r.id === 'save')!
    const room = row.w - LABEL_X_TEST - 8
    for (const l of ['Save now', 'Add a note', 'Clear and continue', 'Compact and continue', 'New session']) {
      if (l === 'Compact and continue') continue // takes its short form when it does not fit
      if (textW(l, 12, true) > room) bad.push(`${w}: ${l}`)
    }
    if (textW('Press again to confirm', 12, true) + 16 + textW('within 20 s', 11.5) > room) bad.push(`${w}: armed`)
    const armed = menuScene(drawer(w, { isCompact, flash: { id: 'hop', label: 'Press again to confirm' } } as any))!.svg()
    if (!armed.includes('Press again to confirm')) bad.push(`${w}: armed text not drawn`)
  }
  expect(bad).toEqual([])
})

// Facts: percentages, and the key phrases a view must say once.
const PHRASES = ['paused', 'save now still works', 'keep warm']
// The cooling time and the keep-warm state, in any of their wordings.
const ACTION_LABELS = new Set(['keep warm now'])
const FACT_RES: [string, RegExp][] = [
  ['cooling time', /\bcools?( at| in)? \d/],
  ['keep-warm state', /\b(warm (off|always|up to|\d)|kept warm (up to|always)|keep warm (off|is on))\b/],
]
function textsOf(svg: string) {
  return [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map(m => m[1]!.replace(/&amp;/g, '&').toLowerCase())
}
export function repeatedFacts(texts: string[]) {
  const seen = new Map<string, number>()
  // A bare value ("75%") is a control's own value or scale mark, not a sentence.
  // A button's own label ("Keep warm now") is an action, not a fact.
  for (const t of texts.filter(x => !/^\s*\d+%\s*$/.test(x) && !ACTION_LABELS.has(x.trim()))) {
    for (const pct of new Set(t.match(/\b\d+%/g) ?? [])) seen.set(pct, (seen.get(pct) ?? 0) + 1)
    for (const ph of PHRASES) if (new RegExp(`\\b${ph}\\b`).test(t)) seen.set(ph, (seen.get(ph) ?? 0) + 1)
    for (const [name, re] of FACT_RES) if (re.test(t)) seen.set(name, (seen.get(name) ?? 0) + 1)
  }
  return [...seen].filter(([, n]) => n > 1).map(([k, n]) => `${k} x${n}`)
}

test('facts: the drawer says each fact once (save point and paused on the Automatic saving card)', () => {
  const bad: string[] = []
  for (const [name, sc] of views()) {
    if (!name.startsWith('drawer')) continue
    const r = repeatedFacts(textsOf(sc.svg()))
    if (r.length) bad.push(`${name}: ${r.join(', ')}`)
  }
  expect(bad).toEqual([])
  const paused = textsOf(menuScene(drawer(701, { isPaused: true }))!.svg())
  expect(paused).toContain('paused')
  expect(paused).toContain('save now still works')
  expect(textsOf(menuScene(drawer(701))!.svg())).toContain('kept warm up to 1 day')
  // The save point percentage shows on the Automatic saving card.
  for (const at of [60, 80]) expect(menuScene(drawer(701, { opts: { ...DEFAULT_OPTIONS, bankMode: 'auto', autoBankAt: at } as any }))!.svg()).toContain(`Saves at ${at}%`)
})

test('facts: each dock page says each fact once', () => {
  const bad: string[] = []
  for (const [name, sc] of views()) {
    if (!name.startsWith('dock')) continue
    const r = repeatedFacts(textsOf(sc.svg()))
    if (r.length) bad.push(`${name}: ${r.join(', ')}`)
  }
  expect(bad).toEqual([])
})

// Native controls by id: placement boxes only, never a click region.
const NATIVE = new Set(['jev-key:field'])

test('layers: every drawn control has a click region; only native controls have none', () => {
  const bad: string[] = []
  for (const [name, sc] of views()) {
    const ids = new Set(sc.regions.map(r => r.id))
    for (const id of Object.keys(sc.vis)) if (!ids.has(id) && !NATIVE.has(id)) bad.push(`${name}: ${id} has no region`)
    // The click layer the Client gets is cut around native boxes by construction.
    for (const r of clickRegions(sc.regions as any, sc.vis as any)) for (const id of NATIVE) if (sc.vis[id] && overlaps(r, sc.vis[id]!)) bad.push(`${name}: ${r.id} over ${id}`)
  }
  expect(bad).toEqual([])
})

test('layers: a dock tooltip never covers a native control or another control, and is drawn last', () => {
  const bad: string[] = []
  let dropped = 0
  for (const [name, sc, w] of views()) {
    if (!name.startsWith('dock')) continue
    for (const r of sc.regions) {
      const tip = 'Cancel and keep the stored key'
      const tw = Math.ceil(textW(tip, 11.5)) + 16
      const b = tipBox(w, sc.h, sc.vis as any, r.id, tw, sc.regions as any)
      if (b === null) { dropped++; continue }
      for (const id of NATIVE) if (sc.vis[id] && overlaps(b, sc.vis[id]!)) bad.push(`${name}: tip of ${r.id} over native ${id}`)
      for (const o of sc.regions) if (o.id !== r.id && overlaps(b, o)) { bad.push(`${name}: tip of ${r.id} over ${o.id}`); break }
    }
    const free = sc.regions.find(r => tipBox(w, sc.h, sc.vis as any, r.id, 40, sc.regions as any) !== null)
    if (!free) continue
    const marks = marksParts(w, sc.h, palette('dark'), sc.vis as any, { hover: free.id, focus: sc.regions[1]?.id ?? null, tip: 'Tip', regions: sc.regions as any })
    if (!/Tip<\/text>$/.test(marks)) bad.push(`${name}: tooltip not drawn last`)
  }
  expect(bad).toEqual([])
  // Dense chip grids (Look's languages, the History tabs) leave no free spot:
  // those tips are not drawn. The key card's Cancel always gets one.
  expect(dropped).toBeLessThan(40)
  const edit = paneScene(paneData(360, 'Judge', { jevKeyFrom: null, jevKeyEditing: true, opts: { ...DEFAULT_OPTIONS, judge: 'jev' } as any } as any)) as unknown as Sc
  if (edit.vis['jev-key:cancel']) expect(tipBox(360, edit.h, edit.vis as any, 'jev-key:cancel', 120, edit.regions as any)).not.toBeNull()
})

test('layers: the marks are drawn into the view picture, not a second Svg', () => {
  const sc = paneScene(paneData(500, 'Judge', { opts: { ...DEFAULT_OPTIONS, judge: 'jev' } as any })) as unknown as Sc
  const svg = sc.svg()
  const out = withMarks(svg, marksParts(500, sc.h, palette('dark'), sc.vis as any, { hover: sc.regions[0]!.id, focus: null }))
  expect(out.match(/<svg\b/g)!.length).toBe(svg.match(/<svg\b/g)!.length)
  expect(out.length).toBeGreaterThan(svg.length)
  expect(withMarks(svg, '')).toBe(svg)
})

test('band layers: at narrow and wide strips the regions sit inside the picture, never touch, and the strip draws no tooltip', () => {
  const bad: string[] = []
  for (const isOpen of [false, true]) {
    const btns = bandButtons(isOpen ? null : { id: 'save', label: 'Save' }, false, false, isOpen)
    for (const rows of [2, 3]) {
      const wPx = stripCols(btns.length) * CELL
      for (const hover of [null, ...btns.map(b => b.id)]) {
        const s = bandStrip(btns, wPx, rows * 20, 'dark', hover)
        const rs = s.regions
        for (const r of rs) if (r.x < 0 || r.y < 0 || r.x + r.w > wPx || r.y + r.h > rows * 20) bad.push(`${isOpen} ${rows}: ${r.id} outside`)
        for (let i = 1; i < rs.length; i++) if (overlaps(rs[i - 1]!, rs[i]!)) bad.push(`${isOpen} ${rows}: ${rs[i]!.id} touches`)
        for (const b of btns) if (s.svg.includes(`>${b.tip}<`)) bad.push(`${isOpen} ${rows}: tooltip drawn`)
      }
    }
  }
  expect(bad).toEqual([])
})
