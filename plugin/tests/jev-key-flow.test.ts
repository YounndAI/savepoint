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
import { paneScene, type PaneData } from '../hooks/pane-scenes'

import { PANE_ROOT, paneEngine, paneFresh, panePressIn, paneSvgByAlt, mountPane, PANE_ENV } from './fixtures/pane-host'
import { paneData } from './fixtures/pane-data'

const words = (svg: string) => [...svg.matchAll(/>([^<]+)<\/text>/g)].map(m => m[1]).join(' ')

const pane = (width: number, extra: Partial<PaneData> = {}): PaneData => paneData(width, 'Judge', { opts: { ...DEFAULT_OPTIONS, judge: 'jev' }, ...extra })

type Bx = { x: number; y: number; w: number; h: number }

const within = (a: Bx, b: Bx) => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h

test('/savepoint jev-key <anything> is refused unread; the replies point to the Jev key setting', async ($, on) => {
  const seen = paneFresh()
  const clock = paneEngine(on, seen)
  await $.session.start({ cwd: PANE_ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.settle()
  for (const args of ['jev-key ts_secret_9876543', 'jev-key clear']) {
    const r: any = await ($ as any).command.run({ command: 'savepoint', args })
    expect(String(r?.text)).toContain('/plugin configure savepoint@savepoint')
    expect(String(r?.text)).not.toContain('ts_secret_9876543')
  }
  expect(seen.writes.has(PANE_ENV)).toBe(false)
  const st: any = await ($ as any).command.run({ command: 'savepoint', args: 'jev-key' })
  expect(String(st?.text)).toContain('No Jev key set')
  expect(String(st?.text)).not.toContain('.config/jev')
})

test('an old ~/.config/jev/.env gets a one-time note and is never read, changed or removed', async ($, on) => {
  const seen = paneFresh()
  const clock = paneEngine(on, seen)
  const OLD = 'OTHER=1\nTYPESAFE_API_KEY=ts_live_1234567890abcd\n'
  seen.writes.set(PANE_ENV, OLD)
  await $.session.start({ cwd: PANE_ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.settle()
  const notes = seen.toasts.filter(t => t.includes('no longer reads ~/.config/jev/.env'))
  expect(notes.length).toBe(1)
  const st: any = await ($ as any).command.run({ command: 'savepoint', args: 'jev-key' })
  expect(String(st?.text)).toContain('no longer reads ~/.config/jev/.env')
  await ($ as any).command.run({ command: 'savepoint', args: 'jev-key clear' })
  await clock.settle()
  expect(seen.writes.get(PANE_ENV)).toBe(OLD)
  expect(JSON.stringify([seen.toasts, seen.fills, seen.sets, seen.runs])).not.toContain('ts_live_1234567890abcd')
  // Seen once: a new session does not show it again.
  await $.session.start({ cwd: PANE_ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.settle()
  expect(seen.toasts.filter(t => t.includes('no longer reads')).length).toBe(1)
})

test('Open setting on the Judge page opens /plugin configure savepoint@savepoint', async ($, on) => {
  const seen = paneFresh()
  const ran: string[] = []
  on('command.run', { command: 'plugin' }, (_: any, e: any) => (ran.push(String(e.args)), { text: '' }))
  const clock = paneEngine(on, seen)
  await $.session.start({ cwd: PANE_ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.settle()
  await ($ as any).command.run({ command: 'savepoint', args: 'settings' })
  await clock.settle()
  const p = await mountPane($)
  await panePressIn(p, 'tab:Judge', clock)
  await panePressIn(p, 'set:judge:jev', clock)
  const shown = words(await paneSvgByAlt(p, 'savepoint settings'))
  expect(shown).toContain('No key')
  expect(shown).toContain('Open setting')
  expect(shown).not.toContain('Add key')
  await panePressIn(p, 'jev-key:configure', clock)
  await clock.settle()
  expect(ran.length + seen.fills.filter(f => f === '/plugin configure savepoint@savepoint').length).toBe(1)
  expect(seen.writes.has(PANE_ENV)).toBe(false)
  await p.unmount()
})

test('the key row sits inside the Jev choice, with the fallback line under it', () => {
  for (const w of [360, 500, 700]) {
    for (const from of ['option', null] as const) {
      const sc: any = paneScene(pane(w, { jevKeyFrom: from }))
      const btn = sc.vis['jev-key:configure']
      const card = sc.cards.find((k: Bx) => within(btn, k))
      expect(card).toBeTruthy()
      expect(words(sc.svg()).split('Haiku decides').length - 1).toBe(1)
    }
  }
})
