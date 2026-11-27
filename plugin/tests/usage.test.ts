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
import { DEFAULT_OPTIONS, readOptions } from '../hooks/core'
import { dismiss, merge, promptOf, prune, readLimits, usageScene, resetWords, type UsageStore, setUsageState, joinStores, noteUsage, dismissUsage, USAGE_KEY } from '../hooks/usage'
import { clickRegions } from '../hooks/svg-kit'
import { usageNow } from '../hooks/band'
import { S } from '../hooks/shared'
import { isWarmPaused, pauseWarmUntil } from '../hooks/warm'

const NOW = 1_800_000_000_000

const H = 3_600_000

const empty: UsageStore = { readings: [], dismissed: [] }

const at = (pct: number, kind = 'five_hour', resetsAt = NOW + 2 * H) => merge(empty, [{ kind, pct, resetsAt }], NOW)

const overlaps = (a: any, b: any) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y

function store(init: Record<string, unknown> = {}) {
  const data: Record<string, unknown> = { ...init }
  return { data, $: { store: { get: async (k: string) => data[k] ?? null, set: async (k: string, v: unknown) => void (data[k] = JSON.parse(JSON.stringify(v))) }, session: { usage: async () => null } } }
}

test('readLimits keeps five-hour and weekly readings, seconds or ms or ISO, and drops the rest', () => {
  const r = readLimits({ rateLimits: [{ kind: 'five_hour', percentUsed: 81, resetsAt: (NOW + H) / 1000 }, { kind: 'seven_day', percentUsed: 10, resetsAt: new Date(NOW + 9 * H).toISOString() }, { kind: 'spend_limit', percentUsed: 99, resetsAt: NOW + H }, { kind: 'five_hour', percentUsed: 'x', resetsAt: NOW }] })
  expect(r).toEqual([{ kind: 'five_hour', pct: 81, resetsAt: NOW + H }, { kind: 'seven_day', pct: 10, resetsAt: NOW + 9 * H }])
  expect(readLimits(null)).toEqual([])
})

test('thresholds: under 80 nothing, 80 to 94 the indigo row, 95 and up the amber row', () => {
  expect(promptOf(at(79.9), NOW, true)).toBe(null)
  expect(promptOf(at(80), NOW, true)?.level).toBe(80)
  expect(promptOf(at(94), NOW, true)?.level).toBe(80)
  expect(promptOf(at(95), NOW, true)?.level).toBe(95)
  // The higher of the two kinds wins.
  const both = merge(empty, [{ kind: 'five_hour', pct: 85, resetsAt: NOW + H }, { kind: 'seven_day', pct: 96, resetsAt: NOW + 50 * H }], NOW)
  expect(promptOf(both, NOW, true)).toEqual({ kind: 'seven_day', level: 95, resetsAt: NOW + 50 * H })
})

test('once per window: a dismissed prompt stays hidden for that window and returns in the next', () => {
  const s = at(85)
  const d = dismiss(s, promptOf(s, NOW, true)!)
  expect(promptOf(d, NOW, true)).toBe(null)
  expect(promptOf(merge(d, [{ kind: 'five_hour', pct: 90, resetsAt: NOW + 2 * H }], NOW), NOW, true)).toBe(null)
  const next = merge(d, [{ kind: 'five_hour', pct: 82, resetsAt: NOW + 7 * H }], NOW + 3 * H)
  expect(promptOf(next, NOW + 3 * H, true)?.level).toBe(80)
})

test('once per window: 95 stays hidden after the 80 prompt was dismissed in the same window', () => {
  const d = dismiss(at(85), promptOf(at(85), NOW, true)!)
  const up = merge(d, [{ kind: 'five_hour', pct: 96, resetsAt: NOW + 2 * H }], NOW)
  expect(promptOf(up, NOW, true)).toBe(null)
  // Undismissed, a climb to 95 raises the same row's level.
  expect(promptOf(merge(at(85), [{ kind: 'five_hour', pct: 96, resetsAt: NOW + 2 * H }], NOW), NOW, true)?.level).toBe(95)
  // The next window offers again.
  const next = merge(up, [{ kind: 'five_hour', pct: 96, resetsAt: NOW + 7 * H }], NOW + 3 * H)
  expect(promptOf(next, NOW + 3 * H, true)?.level).toBe(95)
})

test('a reset drops the reading and its dismissals', () => {
  const d = dismiss(at(90), promptOf(at(90), NOW, true)!)
  const later = prune(d, NOW + 2 * H)
  expect(later).toEqual(empty)
  expect(promptOf(d, NOW + 2 * H, true)).toBe(null)
})

test('the switch: default on, stored off hides the row', () => {
  expect(DEFAULT_OPTIONS.usagePrompt).toBe('on')
  expect(readOptions({}).usagePrompt).toBe('on')
  expect(readOptions({ usagePrompt: 'off' }).usagePrompt).toBe('off')
  expect(promptOf(at(99), NOW, false)).toBe(null)
  const keep = S.opts
  setUsageState({ readings: [{ kind: 'five_hour', pct: 99, resetsAt: Date.now() + H }], dismissed: [] })
  S.opts = { ...keep, usagePrompt: 'on' }
  expect(usageNow()?.level).toBe(95)
  S.opts = { ...keep, usagePrompt: 'off' }
  expect(usageNow()).toBe(null)
  S.opts = keep
  setUsageState(empty)
})

test('Pause keep warm holds automatic pings until the window resets', () => {
  const t = Date.now()
  pauseWarmUntil(t + 1000)
  expect(isWarmPaused(t)).toBe(true)
  expect(isWarmPaused(t + 1001)).toBe(false)
})

test('row geometry 360 to 900 px: inside its picture, no control overlaps another or the text', () => {
  for (let w = 360; w <= 900; w += 20) for (const level of [80, 95] as const) for (const isOpen of [false, true]) for (const sch of ['dark', 'light'] as const) {
    const r = usageScene(w, sch, level, isOpen, true)
    const vis = Object.entries(r.vis)
    for (const [, v] of vis) expect(v.x >= 0 && v.x + v.w <= w && v.y >= 0 && v.y + v.h <= 40).toBe(true)
    for (let i = 0; i < vis.length; i++) for (let j = i + 1; j < vis.length; j++) expect(overlaps(vis[i]![1], vis[j]![1])).toBe(false)
    expect(r.textEnd).toBeLessThanOrEqual(r.btnStart)
    // Close sits where the band's last button does: 2 px in from the right.
    expect(r.vis['usage-close']!.x + 28).toBe(w - 2)
    expect(!!r.vis['usage-save']).toBe(!isOpen)
    expect(!!r.vis['usage-pause']).toBe(level === 80)
    expect(clickRegions(r.regions, r.vis).length).toBe(r.regions.length)
    const words = [...r.svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map(m => m[1]).join(' ')
    for (const s of ['%', '$', '€', 'reset', ':']) expect(words.includes(s)).toBe(false)
  }
})

test('row copy: no percentages or money; the second sentence drops whole', () => {
  const wide = usageScene(900, 'dark', 80, false, true)
  expect(wide.svg).toContain('Close to your limit.')
  expect(wide.svg).toContain('Save while there&#39;s room.'.replace('&#39;', "'"))
  const narrow = usageScene(360, 'dark', 80, false, true)
  expect(narrow.isRest).toBe(false)
  expect(narrow.svg.includes('Save while')).toBe(false)
  // The bold part is cut only as a last resort, at the narrowest width.
  expect(usageScene(480, 'dark', 80, false, true).svg).not.toContain('…')
  expect(usageScene(900, 'dark', 95, false, true).svg).toContain('Your usage limit is near.')
  expect(usageScene(900, 'dark', 80, false, false).vis['usage-pause']).toBe(undefined)
})

test('usage: joinStores keeps both sessions dismissals and drops reset windows', () => {
  const now = Date.now()
  const a: UsageStore = { readings: [{ kind: 'five_hour', pct: 85, resetsAt: now + H }], dismissed: [`five_hour:${now + H}:80`] }
  const b: UsageStore = { readings: [{ kind: 'seven_day', pct: 50, resetsAt: now + 9 * H }], dismissed: [`seven_day:${now + 9 * H}:80`, `five_hour:${now - 1}:80`] }
  const j = joinStores(a, b, now)
  expect(j.dismissed.sort()).toEqual([`five_hour:${now + H}:80`, `seven_day:${now + 9 * H}:80`].sort())
  expect(j.readings.map(r => r.kind).sort()).toEqual(['five_hour', 'seven_day'])
})

test("usage: a stale session writing back never erases another session's dismissal", async () => {
  const now = Date.now()
  const reading = { kind: 'five_hour', pct: 85, resetsAt: now + H }
  const other = `seven_day:${now + 9 * H}:80`
  const s = store({ [USAGE_KEY]: { readings: [reading], dismissed: [other] } })
  setUsageState({ readings: [reading], dismissed: [] })
  await dismissUsage(s.$, { kind: 'five_hour', level: 80, resetsAt: now + H })
  const kept = s.data[USAGE_KEY] as UsageStore
  expect(kept.dismissed).toContain(other)
  expect(kept.dismissed).toContain(`five_hour:${now + H}:80`)
  await noteUsage(s.$, true, { rateLimits: [{ kind: 'five_hour', percentUsed: 90, resetsAt: now + H }] })
  expect((s.data[USAGE_KEY] as UsageStore).dismissed).toContain(other)
  setUsageState({ readings: [], dismissed: [] })
})

test('row copy: the reset time replaces the second sentence when known', () => {
  const now = new Date(2026, 10, 24, 12, 0).getTime()
  const today = new Date(2026, 10, 24, 16, 40).getTime()
  const later = new Date(2026, 10, 26, 9, 5).getTime()
  expect(resetWords(today, now)).toBe('Resets at 16:40.')
  expect(resetWords(later, now)).toBe('Resets Thu 09:05.')
  const row = usageScene(900, 'dark', 95, false, true, Date.now() + 60_000)
  expect(row.svg).toContain('Save soon.')
  expect(row.svg).toContain('Resets at')
  expect(/<text[^>]*>[^<]*%[^<]*<\/text>/.test(row.svg)).toBe(false)
})
