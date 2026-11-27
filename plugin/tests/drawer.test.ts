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
import { BAND_CHROME_PX, pickCompact } from '../hooks/menu'
import { DRAWER_H, DRAWER_H_COMPACT, menuScene, sceneRows, type MenuData, type MenuCache } from '../hooks/menu-scenes'
import { palette, CELL, ROW_PX } from '../hooks/svg-kit'
import { DEFAULT_OPTIONS } from '../hooks/core'
import { view } from '../hooks/state'

const base = (width: number, isCompact: boolean, scheme: 'dark' | 'light' = 'dark'): MenuData => ({
  view: 'home', opts: { bankMode: 'auto', autoBankAt: 75, saveModel: 'sonnet', keepWarm: 'off', compactModel: 'same', motion: 'on' },
  flash: null, applied: null, saves: null, notes: null, width, scheme, stateTag: 'Ready', version: '0.1.0', now: Date.UTC(2026, 10, 23), isCompact,
})

const glassBase = (width: number, scheme: 'dark' | 'light'): MenuData => ({
  view: 'home', opts: { bankMode: 'auto', autoBankAt: 75, saveModel: 'sonnet', keepWarm: 'off', compactModel: 'same', motion: 'on' },
  flash: null, applied: null, saves: null, notes: null, width, scheme, stateTag: 'Ready', version: '0.1.0', now: Date.UTC(2026, 10, 23), isCompact: false,
})

const tags = (svg: string) => svg.match(/<[a-z]+\b[^>]*>/g) ?? []

const AT = Date.UTC(2026, 10, 24, 12)

const MIN = 60_000

const WARM: MenuCache = { temp: 'warm', left: 56 * MIN, ttl: 60 * MIN, isWarming: false, coolsAt: AT + 56 * MIN, isForkable: true, isShortChat: false }

const drawer = (width: number): MenuData => ({
  view: 'home',
  opts: { ...DEFAULT_OPTIONS, bankMode: 'auto', autoBankAt: 75, saveModel: 'sonnet', keepWarm: '24h' },
  flash: null, applied: null,
  saves: { rows: [], count: 0, bytes: 0, page: 0, pages: 1, scope: 'project' },
  notes: null, width, scheme: 'dark', stateTag: 'Unsaved', version: '0.1.0', now: AT, cache: WARM,
} as any)

test('height target: the open band is 224 px at maxRows 12 (target 227); compact past the cap', () => {
  const full = BAND_CHROME_PX + 40 + sceneRows(DRAWER_H) * 20
  expect(full).toBe(224)
  expect(full).toBeLessThanOrEqual(227)
  expect(pickCompact(12, 40, sceneRows(DRAWER_H) * 20)).toEqual({ isCompact: false, totalPx: 224, capPx: 244 })
  // maxRows 10: cap 204 px; the full drawer would be 224, the compact one is 204.
  expect(pickCompact(10, 40, sceneRows(DRAWER_H) * 20).isCompact).toBe(true)
  expect(BAND_CHROME_PX + 40 + sceneRows(DRAWER_H_COMPACT) * 20).toBeLessThanOrEqual(10 * 20 + BAND_CHROME_PX - 20)
  expect(pickCompact(null, 40, 999).isCompact).toBe(false)
})

test('compact and full drawers: whole rows, regions inside, none overlapping, no credit row, dark and light', () => {
  for (const scheme of ['dark', 'light'] as const) for (const width of [386, 420, 701, 723]) {
    for (const isCompact of [false, true]) {
      const s = menuScene(base(width, isCompact, scheme))!
      expect(s.h).toBe(isCompact ? DRAWER_H_COMPACT : DRAWER_H)
      const svg = s.svg()
      expect(svg).not.toMatch(/NaN|undefined/)
      expect(svg).not.toContain('Alexandru Mares')
      const rs = s.regions
      for (const r of rs) expect(r.y + r.h).toBeLessThanOrEqual(s.h)
      for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
        const a = rs[i]!, b = rs[j]!
        const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
        expect(overlap).toBe(false)
      }
      expect(rs.map(r => r.id)).not.toContain('hide-band')
    }
  }
})

test('drawer cards carry the card opacity tokens in both themes; nothing else does', () => {
  expect(palette('dark').cardA).toBe(0.88)
  expect(palette('dark').cardEA).toBe(0.75)
  expect(palette('light').cardA).toBe(0.9)
  expect(palette('light').cardEA).toBe(0.8)
  // wide: actions card, Settings, Automatic saving, Saves; narrow: three
  // outline action tiles, Saves, Settings, Automatic saving.
  for (const [width, cards] of [[723, 4], [420, 6]] as const) for (const scheme of ['dark', 'light'] as const) {
    const p = palette(scheme)
    const glass = ` fill-opacity="${p.cardA}" stroke-opacity="${p.cardEA}"`
    const svg = menuScene(glassBase(width, scheme))!.svg()
    const all = tags(svg)
    const withGlass = all.filter(t => t.includes('fill-opacity') && t.includes(`stroke-opacity="${p.cardEA}"`))
    expect(withGlass.length).toBe(cards)
    for (const t of withGlass) {
      expect(t.startsWith('<rect')).toBe(true)
      expect(t).toContain(glass)
      expect(t.includes(`fill="${p.pan}"`) || t.includes(`fill="${p.ctl}"`)).toBe(true)
    }
    // Text, icons, the toggle and the filled Save now button stay opaque.
    for (const t of all) {
      if (/^<(text|path|circle|tspan)\b/.test(t)) expect(t).not.toContain(`stroke-opacity="${p.cardEA}"`)
      if (t.includes(`fill="${p.accF}"`)) expect(t).not.toContain('fill-opacity')
    }
    expect(all.some(t => t.startsWith('<rect') && t.includes(`fill="${p.accF}"`))).toBe(true)
  }
})

test('wide drawer 700 to 900 px: no row descriptions; Settings tile wording', () => {
  const OLD = ['Reads the warm chat', 'Kept word for word', 'Compacts, then restores', 'Clears, then restores', 'New chat from this save', 'Save at 75%', 'Keep warm 1 day', 'min left']
  for (let w = 700; w <= 900; w += 25) {
    const svg = menuScene(drawer(w))!.svg()
    for (const s of OLD) expect(svg.includes(s)).toBe(false)
    expect(svg).toContain('Save now')
    expect(svg).toContain('Cools in 56 min')
    expect(svg).toContain('Kept warm up to 1 day')
  }
})

test('one row and cell size for every view', () => {
  expect(ROW_PX).toBe(20)
  expect(CELL).toBe(7.5)
})
