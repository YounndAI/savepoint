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

import { ROOT, engine, fresh, click, svgByAlt, pic, BAND_WIDE, pressIn } from './fixtures/engine-host'

async function warm($: any) {
  const s = $.turn.step({ turnId: 't1', index: 0, model: 'claude-opus-5-5', effort: 'medium' })
  for await (const _ of s) void _
}

test('first run: the welcome takes the band once; Use defaults applies exactly Save for me, 75%, warm off', async ($, on) => {
  const seen = { ...fresh(), store: {} as Record<string, unknown> }
  const clock = engine(on, seen)
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.settle()
  const ui = await ($ as any).ui.mount({ ...BAND_WIDE, surface: 'desktop' })
  expect(await ui.find({ key: 'welcome-hit' })).toBeDefined()
  // The halo is a loop inside the welcome picture; no separate frame.
  expect(await svgByAlt(ui, 'Welcome to savepoint: keep your chat through compaction')).toContain('class="sp-halo"')
  expect((await ui.findAll({ type: 'Svg' })).some((x: any) => x?.props?.isInteractive === true)).toBe(false)
  // 11 rows: under the band's 12-row cap with its border.
  const pic = (await ui.findAll({ type: 'Svg' })).find((x: any) => String(x?.props?.alt ?? '').startsWith('Welcome to savepoint'))
  expect(pic?.props?.height).toBe(200)
  expect(pic?.props?.width).toBe(100 * 7.5 - 12) // fills the band's inner width, no extra inset
  await pressIn(ui, 'welcome-hit', 'wl-defaults', clock)
  expect(await ui.find({ key: 'welcome-hit' })).toBeUndefined()
  expect(await ui.find({ key: 'band-hit' })).toBeDefined()
  expect((seen as any).kept.get('onboarded')).toBe(true)
  await ui.unmount()
  // Answered: a new mount shows the normal band.
  const again = await ($ as any).ui.mount({ ...BAND_WIDE, surface: 'desktop' })
  expect(await again.find({ key: 'welcome-hit' })).toBeUndefined()
  await again.unmount()
})

test('/savepoint setup reopens the welcome; Use defaults changes only the three defaults', async ($, on) => {
  const seen = { ...fresh(), store: { onboarded: true, settings: { bankMode: 'remind', autoBankAt: 60, keepWarm: '8h', saveModel: 'haiku' } } as Record<string, any> }
  const clock = engine(on, seen)
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.settle()
  const r: any = await ($ as any).command.run({ command: 'savepoint', args: 'setup' })
  await clock.settle()
  expect(String(r?.text ?? '')).toContain('welcome is on the band')
  const ui = await ($ as any).ui.mount({ ...BAND_WIDE, surface: 'desktop' })
  await pressIn(ui, 'welcome-hit', 'wl-defaults', clock)
  expect((seen as any).kept.get('settings')).toEqual({ bankMode: 'auto', autoBankAt: 75, keepWarm: 'off', saveModel: 'haiku' })
  expect(seen.toasts.join(' ')).toContain('Save for me at 75%, keep warm off')
  await ui.unmount()
})

test('Set it up opens the dock on step 1; Next, Back, a real setting, Finish and Done work by click and by command', async ($, on) => {
  const seen = { ...fresh(), store: {} as Record<string, any> }
  const clock = engine(on, seen)
  const opened: any[] = []
  on('ui.open', (_: any, e: any) => (opened.push(e), { value: { isOpen: true } }) as any)
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.settle()
  const band = await ($ as any).ui.mount({ ...BAND_WIDE, surface: 'desktop' })
  await pressIn(band, 'welcome-hit', 'wl-setup', clock)
  expect(opened.some(e => e.id === 'savepoint-settings')).toBe(true)
  expect((seen as any).kept.get('onboarded')).toBe(true)
  expect(await band.find({ key: 'welcome-hit' })).toBeUndefined()
  await band.unmount()
  const pane = await ($ as any).ui.mount({ plugin: 'savepoint', component: 'Pane', requestId: 'savepoint-settings', surface: 'desktop', props: { title: 'savepoint', isFocused: true, bodyColumns: 70 } })
  const page = () => svgByAlt(pane, 'savepoint settings')
  expect(await page()).toContain('>STEP 1 OF 7<')
  expect(await page()).toContain('>Language<')
  await pressIn(pane, 'pane-hit-all', 'ob-next', clock)
  expect(await page()).toContain('>Where saves go<')
  await pressIn(pane, 'pane-hit-all', 'ob-next', clock)
  expect(await page()).toContain('>When to save<')
  await pressIn(pane, 'pane-hit-all', 'set:bankMode:remind', clock)
  expect((seen as any).kept.get('settings')?.bankMode).toBe('remind')
  await pressIn(pane, 'pane-hit-all', 'set:autoBankAt:80', clock)
  expect((seen as any).kept.get('settings')?.autoBankAt).toBe(80)
  await pressIn(pane, 'pane-hit-all', 'ob-back', clock)
  expect(await page()).toContain('>Where saves go<')
  // The prompt box drives the same steps (the desktop gives the dock no keys).
  const nx: any = await ($ as any).command.run({ command: 'savepoint', args: 'setup next' })
  await clock.settle()
  expect(String(nx?.text ?? '')).toContain('step 3 of 7')
  await pressIn(pane, 'pane-hit-all', 'ob-step:6', clock)
  expect(await page()).toContain('>Per message<')
  await pressIn(pane, 'pane-hit-all', 'ob-finish', clock)
  expect(await page()).toContain('>savepoint is ready<')
  expect(await page()).toContain('Reminds at 80%')
  await pressIn(pane, 'pane-hit-all', 'ob-done', clock)
  expect(await page()).toContain('>Automatic saving<')
  expect(await page()).not.toContain('Set up savepoint')
  await pane.unmount()
})

test('Use defaults that cannot be stored keeps the welcome and says so', async ($, on) => {
  // Settings that differ from the defaults, so Use defaults has to store them.
  const seen = { ...fresh(), store: { settings: { bankMode: 'remind', autoBankAt: 60, keepWarm: '8h' } } as Record<string, unknown>, failWarm: true }
  const clock = engine(on, seen)
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.settle()
  await ($ as any).command.run({ command: 'savepoint', args: 'setup' })
  await clock.settle()
  const ui = await ($ as any).ui.mount({ ...BAND_WIDE, surface: 'desktop' })
  await pressIn(ui, 'welcome-hit', 'wl-defaults', clock)
  expect((seen as any).kept.get('onboarded')).toBeUndefined()
  expect(await ui.find({ key: 'welcome-hit' })).toBeDefined()
  expect(seen.toasts.join(' ')).toContain('could not save')
  await ui.unmount()
})

test('the setup dock: Use defaults that cannot be stored stays on its step', async ($, on) => {
  const seen = { ...fresh(), store: { settings: { bankMode: 'remind', autoBankAt: 60, keepWarm: '8h' } } as Record<string, unknown> }
  const clock = engine(on, seen)
  on('ui.open', () => ({ value: { isOpen: true } }) as any)
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.settle()
  await ($ as any).command.run({ command: 'savepoint', args: 'setup' })
  await clock.settle()
  const band = await ($ as any).ui.mount({ ...BAND_WIDE, surface: 'desktop' })
  await pressIn(band, 'welcome-hit', 'wl-setup', clock)
  await band.unmount()
  ;(seen as any).failSet = ['settings']
  const pane = await ($ as any).ui.mount({ plugin: 'savepoint', component: 'Pane', requestId: 'savepoint-settings', surface: 'desktop', props: { title: 'savepoint', isFocused: true, bodyColumns: 70 } })
  const page = () => svgByAlt(pane, 'savepoint settings')
  await pressIn(pane, 'pane-hit-all', 'ob-defaults', clock)
  expect(await page()).toContain('>STEP 1 OF 7<')
  expect(await page()).not.toContain('>savepoint is ready<')
  expect(seen.toasts.join(' ')).toContain('could not save')
  await pane.unmount()
})
