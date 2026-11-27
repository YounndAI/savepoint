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

import { resetI18nForTest } from '../hooks/i18n/index'
import { warmCounts } from '../hooks/pane'
import { warmBenefit, type PaneLive } from '../hooks/pane-scenes'

const live = (warmToday: number, warmReadMax: number): PaneLive => ({ ctx: 40, cacheLeft: null, cacheTtl: null, warmToday, warmHours: [], warmReadMax, judge: null })

test('keep-warm benefit: shown only once keep warm read the cache today', () => {
  resetI18nForTest()
  expect(warmBenefit(null)).toBe(null)
  expect(warmBenefit(live(0, 0))).toBe(null)
  expect(warmBenefit(live(3, 480_000))).toBe('Kept a chat of up to 480k tokens warm.')
})

test('keep-warm benefit: the size is the largest read today, never yesterday', () => {
  const now = new Date(2026, 10, 27, 15, 30).getTime()
  const iso = (d: number, h: number) => new Date(2026, 10, d, h).toISOString()
  const w = warmCounts([
    { at: iso(27, 10), kind: 'warm', ok: true, read: 300_000 },
    { at: iso(27, 14), kind: 'warm', ok: true, read: 420_000 },
    { at: iso(26, 23), kind: 'warm', ok: true, read: 900_000 },
    { at: iso(27, 15), kind: 'warm', ok: false, read: 0 },
  ], now)
  expect(w.today).toBe(2)
  expect(w.readMax).toBe(420_000)
})
