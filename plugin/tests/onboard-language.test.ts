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

import { expect, mock, test } from 'claude-code/testing'

import { PANE_ROOT, PANE_SID, paneFresh, panePressIn, paneSvgByAlt, mountPane } from './fixtures/pane-host'

// The language picker end to end: one JSON file in hooks/i18n/locales shows
// in Settings, Look (the setup step draws the same grid, tests/onboard.test.ts);
// a press switches to it and Undo brings the old pick back.

const RO = JSON.stringify({ tag: 'ro', endonym: 'Română', aliases: ['romanian'], messages: { 'lang.auto': 'Auto' } })
const IN_LOCALES = /hooks[\\/]i18n[\\/]locales$/

// The pane host's engine, with one language file in the locales folder.
// preset: a store with entries already in it, else the kit's empty one.
function engine(on: any, seen: any, preset?: Record<string, unknown>) {
  const clock = mock.clock(on, { now: Date.UTC(2026, 10, 24, 9, 0) })
  if (preset) {
    const kept = new Map<string, unknown>(Object.entries(preset))
    on('store.get', (_: any, e: any) => ({ value: kept.get(e.key) }))
    on('store.keys', () => ({ value: [...kept.keys()] }))
    on('store.set', (_: any, e: any) => (kept.set(e.key, e.value), { value: undefined }))
    on('store.delete', (_: any, e: any) => (kept.delete(e.key), { value: undefined }))
  } else mock.store(on)
  on('session.start', (_: any, e: any) => ({ cwd: e.cwd }))
  on('session.id', () => ({ value: PANE_SID }))
  on('session.root', () => ({ value: PANE_ROOT }))
  on('session.messages', () => ({ value: [] }))
  on('agent.list', () => ({ value: [] }) as any)
  on('session.usage', () => ({ value: { context: { tokens: 1000, percent: 1 } } }))
  on('command.register', (_: any, e: any) => ({ value: { command: e.name } }))
  on('config.list', () => ({ value: [{ key: 'savepoint.bankMode' }] }))
  on('config.set', (_: any, e: any) => ({ value: e.value }))
  on('ui.toast', (_: any, e: any) => (seen.toasts.push(String(e.text ?? e)), { value: undefined }))
  on('ui.close', () => ({ value: undefined }))
  on('ui.status', () => ({ value: undefined }))
  on('ui.open', () => ({ value: { isOpen: true } }) as any)
  on('fs.list', (_: any, e: any) => ({ value: IN_LOCALES.test(String(e.path)) ? [{ name: 'ro.json', kind: 'file' }] : [] }))
  on('fs.exists', (_: any, e: any) => ({ value: seen.writes.has(String(e.path).replace(/\\/g, '/')) }))
  on('fs.read', (_: any, e: any) => {
    const p = String(e.path).replace(/\\/g, '/')
    return { value: /hooks\/i18n\/locales\/ro\.json$/.test(p) ? RO : (seen.writes.get(p) ?? null) }
  })
  on('fs.stat', () => ({ value: null }))
  on('fs.write', (_: any, e: any) => (seen.writes.set(String(e.path).replace(/\\/g, '/'), e.text), { value: undefined }))
  on('env.get', (_: any, e: any) => ({ value: e.name === 'USERPROFILE' ? 'C:/Users/test' : null }))
  on('process.run', () => ({ value: { code: 1, stdout: '', stderr: 'not a repo' } }))
  on('prompt.fill', () => ({ isFilled: true }))
  return clock
}

// The selected cell is the one drawn bold.
const chosen = (svg: string) => [...svg.matchAll(/font-size="12" font-weight="600" fill="[^"]+" text-anchor="start">([^<]+)</g)].map(m => m[1])

test('Look lists a dropped-in language file; a press switches to it and Undo brings Auto back', async ($, on) => {
  const seen = paneFresh()
  const clock = engine(on, seen)
  await $.session.start({ cwd: PANE_ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.settle()
  await ($ as any).command.run({ command: 'savepoint', args: 'settings' })
  await clock.settle()
  const pane = await mountPane($)
  await panePressIn(pane, 'tab:Look', clock)
  const ids = async () => ((await pane.find({ key: 'pane-hit-all' }))?.props?.props?.regions ?? []).map((r: any) => r.id).filter((id: string) => id.startsWith('set:language:'))
  expect(await ids()).toEqual(['set:language:auto', 'set:language:en', 'set:language:ro'])
  const page = () => paneSvgByAlt(pane, 'savepoint settings')
  expect(await page()).toContain('>Română<')
  expect(chosen(await page())).toContain('Auto')
  await panePressIn(pane, 'set:language:ro', clock)
  expect(chosen(await page())).toContain('Română')
  expect(chosen(await page())).not.toContain('Auto')
  expect(await page()).toContain('Language: Română')
  await panePressIn(pane, 'undo', clock)
  expect(chosen(await page())).toContain('Auto')
  expect(seen.toasts.some((t: string) => /could not save/.test(t))).toBe(false)
  await pane.unmount()
})

test('a pick with no language file: Look names it, Auto shows as picked, and Undo to it says it is not available', async ($, on) => {
  const seen = paneFresh()
  // A pick stored earlier, for a language whose file is gone.
  const clock = engine(on, seen, { language: 'pl' })
  await $.session.start({ cwd: PANE_ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.settle()
  await ($ as any).command.run({ command: 'savepoint', args: 'settings' })
  await clock.settle()
  const pane = await mountPane($)
  await panePressIn(pane, 'tab:Look', clock)
  const page = () => paneSvgByAlt(pane, 'savepoint settings')
  expect(await page()).toContain('pl (no file)')
  expect(chosen(await page())).toContain('Auto')
  await panePressIn(pane, 'set:language:ro', clock)
  expect(chosen(await page())).toContain('Română')
  // The shared Undo (the drawer's too) tries to put back "pl": nothing is
  // attempted, so the message says it is not available, not that a save failed.
  await panePressIn(pane, 'undo', clock)
  expect(chosen(await page())).toContain('Română')
  expect(seen.toasts.some((t: string) => /no language file for "pl"/.test(t))).toBe(true)
  expect(seen.toasts.some((t: string) => /could not save/.test(t))).toBe(false)
  await pane.unmount()
})
