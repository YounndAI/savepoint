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

import { ROOT, engine, fresh, BAND, click } from './fixtures/engine-host'

const TIPS: Record<string, string> = { save: 'Save now', 'hide-band': 'Hide the band; /savepoint brings it back', github: 'The savepoint project on GitHub' }

test('the band shows Unsaved with one Save action on desktop and terminal', async ($, on) => {
  const seen = { ...fresh(), store: { onboarded: true } } // past the first-run card
  const clock = engine(on, seen)
  on('tool.call', () => ({ result: { text: 'ok' } }))
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await ($ as any).tool.call({ tool: 'Edit', file_path: `${ROOT}/a.ts`, old_string: 'a', new_string: 'b' } as any)
  await clock.settle()
  for (const surface of ['desktop', 'terminal'] as const) {
    const ui = await ($ as any).ui.mount({ ...BAND, surface })
    expect(await ui.find({ type: 'Text', text: 'Unsaved' })).toBeDefined()
    const detail = await ui.find({ type: 'Text', text: /change/ })
    expect(String(detail?.text)).toBe('1 change to keep in your first save.')
    // Desktop draws icon buttons (a Save region in the band's click layer); the terminal keeps the native button.
    if (surface === 'desktop') {
      const hit = await ui.find({ key: 'band-hit' })
      expect((hit?.props?.props?.regions ?? []).map((r: any) => r.id)).toEqual(['save', 'menu'])
    } else expect(await ui.find({ key: 'sp-save' })).toBeDefined()
    await ui.unmount()
  }
})

test('a fresh session shows Ready with no state action, only Menu', async ($, on) => {
  const seen = { ...fresh(), store: { onboarded: true } } // past the first-run card
  const clock = engine(on, seen)
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.settle()
  const ui = await ($ as any).ui.mount({ ...BAND, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: 'Ready' })).toBeDefined()
  // One drawn button only: the always-present Menu; no state action at rest.
  expect(await ui.findAll({ type: 'Button' })).toHaveLength(0)
  const hit = await ui.find({ key: 'band-hit' })
  expect((hit?.props?.props?.regions ?? []).map((r: any) => r.id)).toEqual(['menu'])
  await ui.unmount()
})

test('/savepoint show previews every state and off returns to live', async ($, on) => {
  const seen = { ...fresh(), store: { onboarded: true } } // past the first-run card
  const clock = engine(on, seen)
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.settle()
  const words = ['Unsaved', 'Save due', 'Saving', 'Checking', 'Compacting', 'Handing off', 'Held', 'Paused', 'Restored', 'Fresh start', 'Working', 'Warming', 'Cooling', 'Asleep', 'Save failed', 'Saved']
  for (const word of words) {
    await ($ as any).command.run({ command: 'savepoint', args: 'show next' })
    await clock.settle()
    const ui = await ($ as any).ui.mount({ ...BAND, surface: 'desktop' })
    expect(await ui.find({ type: 'Text', text: word })).toBeDefined()
    await ui.unmount()
  }
  await ($ as any).command.run({ command: 'savepoint', args: 'show off' })
  await clock.settle()
  const ui = await ($ as any).ui.mount({ ...BAND, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: 'Ready' })).toBeDefined()
  await ui.unmount()
})

for (const [detail, isEdited] of [['always', true], ['hidden', true], ['always', false]] as const) test(`hovering each band button leaves the aura source byte-identical, closed and open (second line ${detail}, ${isEdited ? 'Unsaved' : 'Ready'})`, async ($, on) => {
  // State art for the aura (the kit's fs has no art folder).
  const seen = { ...fresh(), store: { onboarded: true, settings: { bandDetail: detail } }, art: '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><circle cx="5" cy="5" r="4"/></svg>' }
  const clock = engine(on, seen)
  on('tool.call', () => ({ result: { text: 'ok' } }))
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  if (isEdited) await ($ as any).tool.call({ tool: 'Edit', file_path: `${ROOT}/a.ts`, old_string: 'a', new_string: 'b' } as any)
  await clock.settle()
  // A wide band, so the fade is not pinned at its cap and a hover tip could move it.
  const ui = await ($ as any).ui.mount({ ...BAND, surface: 'desktop', props: { ...BAND.props, bodyColumns: 180 } })
  const aura = async () => String((await ui.findAll({ type: 'Svg' })).find((x: any) => String(x?.props?.alt ?? '').endsWith(': state art'))?.props?.source ?? '')
  const hoverAll = async () => {
    const regions = (await ui.find({ key: 'band-hit' }))?.props?.props?.regions ?? []
    expect(regions.length).toBeGreaterThan(0)
    const rest = await aura()
    expect(rest).not.toBe('')
    for (const r of regions) {
      await ui.pointer({ type: 'move', x: Math.floor((r.x + r.w / 2) / 7.5), y: Math.floor((r.y + r.h / 2) / 20), in: 'band-hit' })
      await clock.settle()
      // The tip shows on line 2 (so the hover really landed), the aura does not move.
      const tip = r.id === 'menu' ? '' : String(TIPS[r.id] ?? '')
      if (tip) expect((await ui.findAll({ type: 'Text' })).some((x: any) => String(x?.props?.children ?? x?.text ?? '') === tip)).toBe(true)
      expect(await aura()).toBe(rest)
    }
    return regions.map((r: any) => r.id)
  }
  expect(await hoverAll()).toEqual(isEdited ? ['save', 'menu'] : ['menu'])
  await ($ as any).command.run({ command: 'savepoint', args: '' })
  await clock.settle()
  expect(await hoverAll()).toEqual(isEdited ? ['save', 'hide-band', 'github', 'menu'] : ['hide-band', 'github', 'menu'])
  await ui.unmount()
})

test('short windows: the compact drawer at small maxRows, the full one at 12', async ($, on) => {
  const seen = fresh()
  const clock = engine(on, seen)
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.settle()
  await ($ as any).command.run({ command: 'savepoint', args: '' })
  await clock.settle()
  const heightAt = async (maxRows: number) => {
    const ui = await ($ as any).ui.mount({ ...BAND, surface: 'desktop', props: { ...BAND.props, maxRows } })
    const h = Number((await ui.findAll({ type: 'Svg' })).find((x: any) => x?.props?.alt === 'savepoint menu')?.props?.height ?? 0)
    await ui.unmount()
    return h
  }
  expect(await heightAt(12)).toBe(160)
  expect(await heightAt(10)).toBe(140)
})
