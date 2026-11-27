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
import { bandButtons, bandStrip, stripCols } from '../hooks/band'

test('band icon buttons: Save then Menu, each with a tooltip', () => {
  const btns = bandButtons({ id: 'save', label: 'Save' }, false, false, false)
  expect(btns.map(b => b.id)).toEqual(['save', 'menu'])
  expect(btns.every(b => b.tip.length > 0)).toBe(true)
  // Open: Hide band and GitHub beside ×, kit icons, each with a tooltip.
  const open = bandButtons(null, false, false, true)
  expect(open.map(b => [b.id, b.icon])).toEqual([['hide-band', 'eye-off'], ['github', 'github'], ['menu', 'x']])
  expect(open.every(b => b.tip.length > 0)).toBe(true)
  expect(bandButtons(null, false, false, false).map(b => b.id)).toEqual(['menu'])
})

test('band strip: regions do not touch; a hover rings the button inside the strip picture, dark and light', () => {
  for (const scheme of ['dark', 'light'] as const) {
  const btns = bandButtons({ id: 'open-save', label: 'Open save' }, true, false, false)
  const s0 = bandStrip(btns, 90, 40, scheme, null)
  const [a, b] = s0.regions
  expect(a!.x + a!.w).toBeLessThan(b!.x)
  for (const r of s0.regions) expect(r.x >= 0 && r.y >= 0 && r.x + r.w <= 90 && r.y + r.h <= 40).toBe(true)
  const s1 = bandStrip(btns, 90, 40, scheme, 'open-save')
  // The ring is drawn into the strip picture itself: the desktop leaves a
  // separate hover picture on screen.
  expect(s1.svg).not.toBe(s0.svg)
  expect(s1.svg).toContain('rx="8"')
  expect(s1.svg).toContain('filter="url(#sh)"')
  }
})

// The open 3-button strip keeps every region inside its picture, in both themes.
test('band strip, open with three buttons: every region inside the strip picture, dark and light', () => {
  const btns = bandButtons(null, false, false, true)
  expect(btns.length).toBe(3)
  for (const scheme of ['dark', 'light'] as const) {
    for (const rows of [2, 3, 4]) {
      const w = stripCols(btns.length) * 7.5
      const h = rows * 20
      const s = bandStrip(btns, w, h, scheme, null)
      expect(s.svg).toContain(`width="${w}"`)
      for (const r of s.regions) {
        expect(r.x).toBeGreaterThanOrEqual(0)
        expect(r.y).toBeGreaterThanOrEqual(0)
        expect(r.x + r.w).toBeLessThanOrEqual(w)
        expect(r.y + r.h).toBeLessThanOrEqual(h)
      }
    }
  }
})
