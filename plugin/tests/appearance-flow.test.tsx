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

import { ROOT, engine, fresh, BAND, pic, pressIn } from './fixtures/engine-host'

test('appearance auto follows a theme row change within one poll, and an unchanged row redraws nothing', async ($, on) => {
  const seen = { ...fresh(), store: { onboarded: true } }
  const clock = engine(on, seen)
  let theme = 'dark'
  let lists = 0
  ;(seen as any).configList = () => (lists++, [{ key: 'theme', value: theme }])
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.settle()
  await ($ as any).command.run({ command: 'savepoint', args: '' })
  await clock.settle()
  const ui = await ($ as any).ui.mount({ ...BAND, surface: 'desktop' })
  const dark = await pic(ui)
  expect(dark).toContain('color-scheme:dark')
  const before = lists
  await clock.advance(9_000)
  await clock.settle()
  expect(lists).toBeGreaterThan(before) // it polled
  expect(await pic(ui)).toBe(dark) // nothing changed, no new picture
  theme = 'light'
  await clock.advance(5_000)
  await clock.settle()
  expect(await pic(ui)).toContain('color-scheme:light')
  await ui.unmount()
})

for (const [appearance, row, want] of [['dark', 'light', 'dark'], ['light', 'dark', 'light']] as const) {
  test(`appearance ${appearance} ignores the theme row (${row})`, async ($, on) => {
    const seen = { ...fresh(), store: { onboarded: true, settings: { appearance } } }
    ;(seen as any).configList = () => [{ key: 'theme', value: row }]
    const clock = engine(on, seen)
    await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
    await clock.settle()
    await ($ as any).command.run({ command: 'savepoint', args: '' })
    await clock.advance(5_000)
    await clock.settle()
    const ui = await ($ as any).ui.mount({ ...BAND, surface: 'desktop' })
    expect(await pic(ui)).toContain(`color-scheme:${want}`)
    await ui.unmount()
  })
}

test('appearance back to Match after Dark reads the theme row fresh and draws light within 4 s', async ($, on) => {
  const seen = { ...fresh(), store: { onboarded: true } }
  const clock = engine(on, seen)
  let theme = 'light'
  ;(seen as any).configList = () => [{ key: 'theme', value: theme }]
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.settle()
  await ($ as any).command.run({ command: 'savepoint', args: '' })
  await clock.settle()
  const ui = await ($ as any).ui.mount({ ...BAND, surface: 'desktop' })
  expect(await pic(ui)).toContain('color-scheme:light')
  const pane = await ($ as any).ui.mount({ plugin: 'savepoint', component: 'Pane', requestId: 'savepoint-settings', surface: 'desktop', props: { title: 'savepoint', isFocused: true, bodyColumns: 90 } })
  await pressIn(pane, 'pane-hit-all', 'tab:Look', clock)
  await pressIn(pane, 'pane-hit-all', 'set:appearance:dark', clock)
  expect(await pic(ui)).toContain('color-scheme:dark')
  // Claude's theme moves while savepoint is Dark: dark, then back to light.
  theme = 'dark'
  await clock.advance(5_000)
  await clock.settle()
  theme = 'light'
  await clock.advance(5_000)
  await clock.settle()
  expect(await pic(ui)).toContain('color-scheme:dark')
  await pressIn(pane, 'pane-hit-all', 'set:appearance:auto', clock)
  await clock.advance(4_000)
  await clock.settle()
  expect(await pic(ui)).toContain('color-scheme:light')
  await pane.unmount()
  await ui.unmount()
})

test('appearance switch to Match reads the theme row in the press and draws its scheme at once', async ($, on) => {
  const seen = { ...fresh(), store: { onboarded: true } }
  const clock = engine(on, seen)
  let theme = 'dark'
  let lists = 0
  ;(seen as any).configList = () => (lists++, [{ key: 'theme', value: theme }])
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.settle()
  await ($ as any).command.run({ command: 'savepoint', args: '' })
  await clock.settle()
  const ui = await ($ as any).ui.mount({ ...BAND, surface: 'desktop' })
  expect(await pic(ui)).toContain('color-scheme:dark')
  const pane = await ($ as any).ui.mount({ plugin: 'savepoint', component: 'Pane', requestId: 'savepoint-settings', surface: 'desktop', props: { title: 'savepoint', isFocused: true, bodyColumns: 90 } })
  await pressIn(pane, 'pane-hit-all', 'tab:Look', clock)
  await pressIn(pane, 'pane-hit-all', 'set:appearance:dark', clock)
  theme = 'light'
  await clock.advance(9_000)
  await clock.settle()
  expect(await pic(ui)).toContain('color-scheme:dark')
  const before = lists
  await pressIn(pane, 'pane-hit-all', 'set:appearance:auto', clock)
  expect(lists).toBeGreaterThan(before)
  expect(await pic(ui)).toContain('color-scheme:light')
  await pane.unmount()
  await ui.unmount()
})
