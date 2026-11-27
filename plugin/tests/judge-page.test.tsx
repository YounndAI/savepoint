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
import { Frame, JUDGE_CTL_W, judgeCtlW, paneScene, type PaneData } from '../hooks/pane-scenes'
import { ROOT, engine, fresh, click, svgByAlt } from './fixtures/engine-host'
import { paneData } from './fixtures/pane-data'

// The Judge page: decisions first, with one right-aligned control column.

type Bx = { x: number; y: number; w: number; h: number }
const words = (svg: string) => [...svg.matchAll(/>([^<]+)<\/text>/g)].map(m => m[1]).join(' ')
const overlaps = (a: Bx, b: Bx) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
const live = (judge: any) => ({ ctx: 12, cacheLeft: null, cacheTtl: null, warmToday: 0, warmHours: [], judge })
const judge = (width: number, extra: Omit<Partial<PaneData>, 'opts'> & { opts?: Record<string, string> } = {}) => paneData(width, 'Judge', { ...extra, opts: { ...DEFAULT_OPTIONS, ...(extra.opts ?? {}) } as PaneData['opts'] })

test('Judge: both switches share one right-aligned control column at every width', () => {
  for (const width of [360, 520, 620, 760, 1000]) {
    const s: any = paneScene(judge(width, { opts: { effortMode: 'auto', routeMode: 'haiku' } }))
    const effort = [s.vis['set:effortMode:off'], s.vis['set:effortMode:auto']]
    const route = [s.vis['set:routeMode:off'], s.vis['set:routeMode:haiku']]
    for (const seg of [effort, route]) {
      const x0 = Math.min(...seg.map((v: Bx) => v.x))
      const x1 = Math.max(...seg.map((v: Bx) => v.x + v.w))
      // The vis box sits 2 px inside the track at each end.
      expect(Math.abs(x1 - x0 - (JUDGE_CTL_W - 4))).toBeLessThanOrEqual(1)
    }
    // Same column: left and right edges line up.
    expect(Math.abs(effort[0].x - route[0].x)).toBeLessThanOrEqual(1)
    expect(Math.abs(effort[1].x + effort[1].w - (route[1].x + route[1].w))).toBeLessThanOrEqual(1)
  }
})

test('Judge: each fact once; the counts are what the judge picked, and only while each switch is on', () => {
  const j = { turns: 5, low: 3, medium: 1, high: 0, routed: 2 }
  // Effort per message off, routing on: no effort count, the routing count and the total.
  const s = words(paneScene(judge(620, { opts: { judge: 'jev', routeMode: 'haiku' }, live: live(j), jevKeyFrom: 'option' })).svg())
  expect(s).not.toContain('Picked low')
  expect(s).toContain('2 messages answered by Haiku')
  expect(s).toContain('5 messages judged in this session.')
  for (const once of ['If Jev is unsure, slow or refused, Haiku decides.', 'Kept in secure storage.', 'EXPERIMENTAL', 'Open run log', 'messages judged']) expect(s.split(once).length - 1).toBe(1)
  // The effort sentence names the judge picked.
  expect(s).toContain('Jev picks low, medium or high effort')
  expect(words(paneScene(judge(620)).svg())).toContain('Haiku picks low, medium or high effort')
  // Nothing set: no count, the echo says Off, the total says none yet.
  const none = words(paneScene(judge(620)).svg())
  expect(none).toContain('No messages judged yet in this session.')
  expect(none).not.toMatch(/answered by Haiku|Low \d/)
  for (const gone of ['OPTIONAL', 'Judge picks', 'Jev key', 'judges \u00b7', 'Who decides']) expect(none).not.toContain(gone)
  // No price or money words, no jargon.
  expect(none).not.toMatch(/\$|\u20ac|USD|dollar|cents|cost|price|cache|transcript/i)
})

test('Judge: Applied and Undo sit in the changed row, never over the pill; no toast repeats the switch', () => {
  for (const width of [360, 620, 1000]) {
    for (const field of ['effortMode', 'routeMode', 'judge']) {
      const d = judge(width, { opts: { routeMode: 'haiku', judge: 'jev' }, applied: field, undo: { label: 'Quicker model: Haiku', at: 0, field }, jevKeyFrom: 'option' })
      const s: any = paneScene(d)
      const svg = s.svg()
      expect(svg).not.toContain('Applied \u00b7')
      expect(words(svg)).not.toContain('Quicker model: Haiku')
      expect(words(svg).split('Applied').length - 1).toBe(1)
      expect(s.regions.filter((r: any) => r.id === 'undo').length).toBe(1)
      // The Undo region keeps clear of every other control.
      const u = s.vis['undo']
      for (const r of s.regions) if (r.id !== 'undo') expect(overlaps(u, r)).toBe(false)
    }
  }
  // Other pages keep the toast.
  const saving = paneScene(paneData(620, 'Saving', { applied: 'bankMode', undo: { label: 'When to save: Remind me', at: 0, field: 'bankMode' } })).svg()
  expect(saving).toContain('Applied \u00b7 When to save: Remind me')
  // A Judge change seen from another page still gets its toast there.
  expect(paneScene(paneData(620, 'Look', { applied: 'routeMode', undo: { label: 'Quicker model: Haiku', at: 0, field: 'routeMode' } })).svg()).toContain('Applied \u00b7 Quicker model: Haiku')
})

test('Judge page clicks: routing on shows Applied and Undo in its row; Undo puts it back', async ($, on) => {
  const seen = { ...fresh(), store: {} as Record<string, unknown> }
  const clock = engine(on, seen)
  on('ui.open', () => ({ value: { isOpen: true } }) as any)
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.settle()
  await ($ as any).command.run({ command: 'savepoint', args: 'settings' })
  await clock.settle()
  const pane = await ($ as any).ui.mount({ plugin: 'savepoint', component: 'Pane', requestId: 'savepoint-settings', surface: 'desktop', props: { title: 'savepoint', isFocused: true, bodyColumns: 90 } })
  const press = async (id: string) => {
    const layer = await pane.find({ key: 'pane-hit-all' })
    const r = (layer?.props?.props?.regions ?? []).find((x: any) => x.id === id)
    expect(r).toBeDefined()
    await click(pane, Math.floor((r.x + r.w / 2) / 7.5), Math.floor((r.y + r.h / 2) / 20), 'pane-hit-all')
    await clock.settle()
  }
  const page = async () => words(await svgByAlt(pane, 'savepoint settings'))
  await press('tab:Judge')
  expect(await page()).toContain('Off')
  await press('set:routeMode:haiku')
  expect(((seen as any).kept.get('settings') as any)?.routeMode).toBe('haiku')
  const after = await page()
  expect(after).toContain('Applied')
  expect(after).toContain('Undo')
  expect(after).not.toContain('Applied \u00b7')
  await press('undo')
  expect(((seen as any).kept.get('settings') as any)?.routeMode).toBe('off')
  expect(await page()).not.toContain('Undo')
  await pane.unmount()
})

test('Judge: the session total shows with both switches off', () => {
  const j = { turns: 5, low: 3, medium: 1, high: 0, routed: 2 }
  const s = words(paneScene(judge(620, { live: live(j) })).svg())
  expect(s).toContain('5 messages judged in this session.')
  expect(s).not.toContain('No messages judged yet')
  // The row counts stay off while their switch is off.
  expect(s).not.toMatch(/Picked low|answered by Haiku/)
})

test('Judge: the effort count reads as picks', () => {
  const j = { turns: 4, low: 3, medium: 1, high: 0, routed: 0 }
  const s = words(paneScene(judge(620, { opts: { effortMode: 'auto' }, live: live(j) })).svg())
  expect(s).toContain('Picked low 3 · medium 1 · high 0')
})

test('Judge: Applied clears with its Undo, and the toast shows Undo whenever the row does not', () => {
  for (const field of ['effortMode', 'routeMode', 'judge']) {
    const base = paneScene(judge(620, { opts: { routeMode: 'haiku' } })) as any
    // Undo pressed or expired: Applied gone, the page back to its height.
    const after = paneScene(judge(620, { opts: { routeMode: 'haiku' }, applied: field, undo: null })) as any
    expect(words(after.svg())).not.toContain('Applied')
    expect(after.svg()).toBe(base.svg())
    // Applied cleared while Undo is still offered: the shell's toast carries it.
    const orphan = paneScene(judge(620, { opts: { routeMode: 'haiku' }, applied: null, undo: { label: 'Model routing: Haiku', at: 0, field } })) as any
    expect(orphan.svg()).toContain('Applied · Model routing: Haiku')
    expect(orphan.regions.filter((r: any) => r.id === 'undo').length).toBe(1)
  }
})

test('Judge: the control column follows the measured labels, and each row is as tall as its switch', () => {
  const en = [{ opts: [['off', 'Off'], ['auto', 'Auto']] as [string, string][] }, { opts: [['off', 'Off'], ['haiku', 'Haiku']] as [string, string][] }]
  expect(judgeCtlW(en, 620)).toBe(JUDGE_CTL_W)
  const es = [{ opts: [['off', 'Desactivado'], ['auto', 'Automático']] as [string, string][] }, { opts: [['off', 'Desactivado'], ['haiku', 'Haiku']] as [string, string][] }]
  const w = judgeCtlW(es, 620)
  expect(w).toBeGreaterThan(JUDGE_CTL_W)
  // Wide enough for one row of labels: the switch stays 28 px tall.
  for (const r of es) expect(Frame.prototype.segRows.call(null, w, r.opts)).toBe(1)
  // The 132 px column would have wrapped Spanish to two rows.
  expect(Frame.prototype.segRows.call(null, JUDGE_CTL_W, es[0]!.opts)).toBe(2)
  // Never wider than the card's text column.
  expect(judgeCtlW(es, 200)).toBeLessThanOrEqual(Math.max(JUDGE_CTL_W, 200 - 56 - 16))
})
