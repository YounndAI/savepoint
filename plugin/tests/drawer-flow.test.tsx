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

import { ROOT, engine, fresh, BAND, click, svgByAlt, pic, over, tipLine } from './fixtures/engine-host'

async function warm($: any) {
  const s = $.turn.step({ turnId: 't1', index: 0, model: 'claude-opus-5-5', effort: 'medium' })
  for await (const _ of s) void _
}

test('/savepoint opens the drawn drawer: one picture, one click layer, no native list', async ($, on) => {
  const seen = fresh()
  const clock = engine(on, seen)
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.settle()
  await ($ as any).command.run({ command: 'savepoint', args: '' })
  await clock.settle()
  const ui = await ($ as any).ui.mount({ ...BAND, surface: 'desktop' })
  expect(await ui.find({ type: 'Svg', alt: 'savepoint menu' })).toBeDefined()
  expect(await ui.find({ key: 'menu-hit-all' })).toBeDefined()
  expect((await ui.findAll({ type: 'Button' })).some((b: any) => String(b.key).startsWith('mn-'))).toBe(false)
  await ui.unmount()
})

test('clicks walk the drawn menu: All saves from the drawer, Back to Saves, All saves again', async ($, on) => {
  const seen = fresh()
  const clock = engine(on, seen)
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.settle()
  await ($ as any).command.run({ command: 'savepoint', args: '' })
  await clock.settle()
  const ui = await ($ as any).ui.mount({ ...BAND, surface: 'desktop' })
  await click(ui, 92, 1) // All, top right of the drawer's Saves tile
  await clock.settle()
  expect(await pic(ui)).toContain('>All saves<')
  await click(ui, 2, 0) // ‹ Back goes one level up, to Saves
  await clock.settle()
  expect(await pic(ui)).toContain('this project · newest 5')
  await click(ui, 92, 1) // All saves, top right
  await clock.settle()
  expect(await pic(ui)).toContain('>All saves<')
  await ui.unmount()
})

test('keys move a focus ring and Enter presses', async ($, on) => {
  const seen = fresh()
  const clock = engine(on, seen)
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.settle()
  await ($ as any).command.run({ command: 'savepoint', args: '' })
  await clock.settle()
  const ui = await ($ as any).ui.mount({ ...BAND, surface: 'desktop' })
  await ui.key({ key: 'tab', in: 'menu-hit-all' })
  await clock.settle()
  expect(await over(ui)).toContain('stroke-width="2"></rect></svg>') // the focus ring, drawn last in the picture
  // Settings, Share, All, Save now, then Add a note.
  await ui.key({ key: 'tab', in: 'menu-hit-all' })
  await ui.key({ key: 'tab', in: 'menu-hit-all' })
  await ui.key({ key: 'tab', in: 'menu-hit-all' })
  await ui.key({ key: 'tab', in: 'menu-hit-all' })
  await ui.key({ key: 'return', in: 'menu-hit-all' })
  await clock.settle()
  expect(await pic(ui)).toContain('Notes')
  // Write a note: the prompt box gets "/save-note "; the note typed there shows up here.
  await click(ui, 10, 3)
  await clock.settle()
  expect((seen as any).fills).toContain('/save-note ')
  expect(await pic(ui)).toContain('Writing in the prompt box below')
  await ($ as any).command.run({ command: 'save-note', args: 'hi from the prompt', origin: { kind: 'composer' } })
  await clock.settle()
  expect(await pic(ui)).toContain('hi from the prompt')
  await ui.unmount()
})

test('the terminal keeps the native menu rows', async ($, on) => {
  const seen = fresh()
  const clock = engine(on, seen)
  await $.session.start({ cwd: ROOT, surface: 'terminal', isInteractive: true } as any)
  await clock.settle()
  await ($ as any).command.run({ command: 'savepoint', args: '' })
  await clock.settle()
  const ui = await ($ as any).ui.mount({ ...BAND, surface: 'terminal' })
  expect(await ui.find({ type: 'Svg' })).toBeUndefined()
  await ui.unmount()
})

test('a hover draws its mark into the drawer picture; the tip goes to the band text line', async ($, on) => {
  const seen = fresh()
  const clock = engine(on, seen)
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.settle()
  await ($ as any).command.run({ command: 'savepoint', args: '' })
  await clock.settle()
  const ui = await ($ as any).ui.mount({ ...BAND, surface: 'desktop' })
  const before = await pic(ui)
  await ui.pointer({ type: 'move', x: 2, y: 1, in: 'menu-hit-all' }) // over Save now
  await clock.settle()
  expect(await pic(ui)).not.toBe(before)
  expect((await pic(ui)).match(/<svg /g)!.length).toBe(1)
  expect(await svgByAlt(ui, 'savepoint menu hover')).toBe('')
  expect(await over(ui)).not.toContain('Write a save file of this chat now.') // the tip goes to the band text line
  expect(await tipLine(ui, 'Write a save file of this chat now.')).toBeDefined()
  await ui.unmount()
})

test('hovering Save now with a known cache adds the live save hint to the accent tip line', async ($, on) => {
  const seen = fresh()
  const clock = engine(on, seen)
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.settle()
  await warm($)
  await clock.settle()
  await ($ as any).command.run({ command: 'savepoint', args: '' })
  await clock.settle()
  const ui = await ($ as any).ui.mount({ ...BAND, surface: 'desktop' })
  await ui.pointer({ type: 'move', x: 2, y: 1, in: 'menu-hit-all' }) // over Save now
  await clock.settle()
  expect(await tipLine(ui, /^Write a save file of this chat now\. (Reads the warm chat|Written by Sonnet)\.$/)).toBeDefined()
  await ui.unmount()
})

test('hovering Compact and continue puts its tip on the band text line in the accent colour', async ($, on) => {
  const seen = fresh()
  const clock = engine(on, seen)
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.settle()
  await ($ as any).command.run({ command: 'savepoint', args: 'settings' })
  await clock.settle()
  const pane = await ($ as any).ui.mount({ plugin: 'savepoint', component: 'Pane', requestId: 'savepoint-settings', surface: 'desktop', props: { title: 'savepoint', isFocused: true, bodyColumns: 90 } })
  const hit = async (u: any, layerKey: string, id: string) => {
    const layer = await u.find({ key: layerKey })
    const r = (layer?.props?.props?.regions ?? []).find((x: any) => x.id === id)
    expect(r).toBeDefined()
    return { x: Math.floor((r.x + r.w / 2) / 7.5), y: Math.floor((r.y + r.h / 2) / 20) }
  }
  for (const id of ['tab:Continue', 'set:continueBy:compact']) {
    const c = await hit(pane, 'pane-hit-all', id)
    await click(pane, c.x, c.y, 'pane-hit-all')
    await clock.settle()
  }
  await pane.unmount()
  await ($ as any).command.run({ command: 'savepoint', args: '' })
  await clock.settle()
  const ui = await ($ as any).ui.mount({ ...BAND, surface: 'desktop' })
  const c = await hit(ui, 'menu-hit-all', 'hop')
  await ui.pointer({ type: 'move', x: c.x, y: c.y, in: 'menu-hit-all' })
  await clock.settle()
  expect(await tipLine(ui, /^Compact (this chat|and continue)/)).toBeDefined()
  await ui.unmount()
})

test('/savepoint settings opens the settings pane, drawn with a click layer', async ($, on) => {
  const seen = fresh()
  const clock = engine(on, seen)
  on('ui.open', () => ({ value: { isOpen: true } }) as any)
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.settle()
  await ($ as any).command.run({ command: 'savepoint', args: 'settings' })
  await clock.settle()
  const pane = await ($ as any).ui.mount({ plugin: 'savepoint', component: 'Pane', requestId: 'savepoint-settings', surface: 'desktop', props: { title: 'savepoint', isFocused: true, bodyColumns: 70 } })
  expect(await svgByAlt(pane, 'savepoint settings')).toContain('When to save')
  expect(await pane.find({ key: 'pane-hit-all' })).toBeDefined()
  await pane.unmount()
})

test('Clear and continue checks the save on the first press; the Settings line opens the pane; no credit row in the drawer', async ($, on) => {
  const seen = fresh()
  const clock = engine(on, seen)
  const opened: string[] = []
  on('ui.open', (_: any, e: any) => (opened.push(String(e?.id ?? '')), { value: { isOpen: true } }) as any)
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.settle()
  await ($ as any).command.run({ command: 'savepoint', args: '' })
  await clock.settle()
  const ui = await ($ as any).ui.mount({ ...BAND, surface: 'desktop' })
  // The credit lives in Settings › About, not in the drawer;
  // Hide band and GitHub are icons beside × in the band row.
  expect(await pic(ui)).not.toContain('>Alexandru Mares<')
  const hitIds = ((await ui.find({ key: 'band-hit' }))?.props?.props?.regions ?? []).map((r: any) => r.id)
  expect(hitIds).toEqual(['hide-band', 'github', 'menu'])
  await click(ui, 10, 5) // Clear and continue (y 92 to 120)
  await clock.settle()
  expect(await pic(ui)).toContain('Save first') // no save yet: refused on the first press, nothing armed
  expect(await pic(ui)).toContain('Save now')
  await click(ui, 50, 1) // the Settings tile (x 331 to 523, y 0 to 80)
  await clock.settle()
  expect(opened).toContain('savepoint-settings')
  await ui.unmount()
})
