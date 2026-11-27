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
import { stripCols, tipLines } from '../hooks/band'
import { PANE_TABS, paneScene, tipFor, type PaneData } from '../hooks/pane-scenes'
import { textW, tipBox } from '../hooks/svg-kit'
import { paneData } from './fixtures/pane-data'

// The band's hover tip never takes the icon column's room, wraps onto the
// second line before it is cut, and a dock tooltip covers no drawn text.
const LONG = 'A warm chat answers faster. savepoint keeps it warm while you are away, up to the time you set.'

const m = (x: string) => textW(x, 12.5)

const bandCols = (px: number) => Math.floor(px / 7.5)

const pane = (width: number, tab: string, extra: Partial<PaneData> = {}): PaneData => paneData(width, tab, { opts: { ...DEFAULT_OPTIONS, judge: 'jev' }, ...extra })

const hits = (a: any, b: any) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y

const keyPane = (width: number, extra: Partial<PaneData> = {}): PaneData => paneData(width, 'Judge', { opts: { ...DEFAULT_OPTIONS, judge: 'jev' }, ...extra })

type Bx = { x: number; y: number; w: number; h: number }

const boxesOverlap = (a: Bx, b: Bx) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y

const within = (a: Bx, b: Bx) => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h

test('band tip: at 360 to 600 px the tip fits the text room, so the icons keep their x and width', () => {
  for (let px = 360; px <= 600; px += 20) {
    const bodyCols = bandCols(px)
    for (const n of [3, 4]) {
      const colCols = stripCols(n)
      const textCols = Math.max(24, bodyCols - colCols - 9)
      const room = textCols * 7.5 * 0.94
      const [a, b] = tipLines(LONG, 'Ready', textCols)
      // Line 1 sits after the 16 px icon, the word and two gaps.
      expect(16 + 15 + textW('Ready', 12.5, true) + m(a)).toBeLessThanOrEqual(room + 0.01)
      if (b !== null) expect(22.5 + m(b)).toBeLessThanOrEqual(room + 0.01)
      // The icon column starts at the same x with or without a tip: the
      // text never needs more than the room left of it.
      const iconsX = (bodyCols - colCols) * 7.5
      expect(Math.max(m(a), b ? m(b) : 0)).toBeLessThan(iconsX)
      expect(stripCols(n)).toBe(colCols)
    }
  }
})

test('band tip: a long tip wraps onto the second line before any cut; a short one stays on one line', () => {
  const textCols = Math.max(24, bandCols(575) - stripCols(4) - 9)
  const [a, b] = tipLines('Save the chat now, so a new session can pick up exactly where you left off', 'Ready', textCols)
  expect(b).not.toBeNull()
  expect(`${a} ${b}`).toBe('Save the chat now, so a new session can pick up exactly where you left off')
  expect(a.endsWith('…') || b!.endsWith('…')).toBe(false)
  // Past two lines it is cut with an ellipsis on line 2 only.
  const [, c] = tipLines(`${LONG} ${LONG} ${LONG}`, 'Ready', textCols)
  expect(c!.endsWith('…')).toBe(true)
  // Wide: one line, unchanged.
  expect(tipLines('Save now', 'Ready', 120)).toEqual(['Save now', null])
})

test('dock tip: Cancel on the key card covers no text and no control, own included', () => {
  for (const w of [360, 480, 560, 700, 900]) {
    const sc: any = paneScene(pane(w, 'Judge', { jevKeyFrom: null, jevKeyEditing: true } as any))
    if (!sc.vis['jev-key:configure']) continue
    const tip = tipFor('jev-key:configure', null, null, w < 560) || 'Close the key box; nothing is kept'
    const tw = Math.ceil(textW(tip, 11.5)) + 16
    const b = tipBox(w, sc.h, sc.vis, 'jev-key:configure', tw, sc.regions, sc.cards, sc.texts)
    // The hint "Paste your key..." is a drawn text run.
    expect(sc.texts.some((t: any) => t.w > 0)).toBe(true)
    if (b === null) continue
    for (const t of sc.texts) expect(hits(b, t)).toBe(false)
    for (const [, v] of Object.entries(sc.vis)) expect(hits(b, v)).toBe(false)
  }
})

test('dock tip: no tooltip anywhere in the dock covers a drawn text run', () => {
  const bad: string[] = []
  for (const tab of PANE_TABS) for (const w of [420, 700]) {
    const sc: any = paneScene(pane(w, tab))
    for (const r of sc.regions) {
      const b = tipBox(w, sc.h, sc.vis, r.id, 120, sc.regions, sc.cards, sc.texts)
      if (b && sc.texts.some((t: any) => hits(b, t))) bad.push(`${tab}@${w}: ${r.id}`)
    }
  }
  expect(bad).toEqual([])
})

test('the Open setting tip never covers its button and stays inside the key card', () => {
  const tip = "Set the key in savepoint's settings"
  const tw = Math.ceil(textW(tip, 11.5)) + 16
  for (const w of [360, 420, 500, 700]) {
    const sc: any = paneScene(keyPane(w, { jevKeyFrom: 'option' }))
    const h = Math.ceil(sc.h / 20) * 20
    const cv = sc.vis['jev-key:configure']
    expect(cv).toBeDefined()
    const b = tipBox(w, h, sc.vis, 'jev-key:configure', tw, sc.regions, sc.cards)
    expect(b).not.toBeNull()
    expect(boxesOverlap(b!, cv)).toBe(false)
    for (const r of sc.regions.filter((r: any) => r.id === 'jev-key:configure')) expect(boxesOverlap(b!, r)).toBe(false)
    const card = sc.cards.find((k: Bx) => within(cv, k))
    expect(within(b!, card)).toBe(true)
  }
})

test('a tip never covers its own control, even with no other spot', () => {
  const vis = { a: { x: 10, y: 0, w: 60, h: 28, r: 6 } }
  expect(tipBox(80, 28, vis, 'a', 50, [{ id: 'a', x: 10, y: 0, w: 60, h: 28 }])).toBeNull()
})
