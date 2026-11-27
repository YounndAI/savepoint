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

import { ROOT, engine, fresh, click, svgByAlt } from './fixtures/engine-host'

test('pane clicks: a Band setting and its Undo, a tab, Uninstall asks twice', async ($, on) => {
  const seen = fresh()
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
  const page = () => svgByAlt(pane, 'savepoint settings')
  await press('tab:Look')
  expect(await page()).toContain('Background art')
  await press('set:bandArt:off') // On to Off
  expect(await page()).toContain('Background art: Off')
  await press('undo')
  expect(await page()).not.toContain('Background art: Off') // the toast is gone
  await press('set:bandArt:off') // Undo restored On, so this turns it Off again
  expect(await page()).toContain('Background art: Off')
  await press('tab:About')
  await press('uninstall')
  expect(await page()).toContain('Press again to open the plugin manager')
  await press('cancel')
  expect(await page()).not.toContain('Press again to open the plugin manager')
  await pane.unmount()
})

test('pane clicks: Who judges switches to Jev and back', async ($, on) => {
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
  const page = () => svgByAlt(pane, 'savepoint settings')
  await press('tab:Judge')
  const before = await page()
  expect(before).toContain('Who judges')
  expect(before).toContain('Uses your Claude login.')
  await press('set:judge:jev')
  expect(((seen as any).kept.get('settings') as any)?.judge).toBe('jev')
  const after = await page()
  expect(after).not.toBe(before)
  await press('set:judge:haiku')
  expect(((seen as any).kept.get('settings') as any)?.judge).toBe('haiku')
  await pane.unmount()
})
