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

import { ROOT, SID, engine, fresh, BAND, click, pic } from './fixtures/engine-host'

async function warm($: any) {
  const s = $.turn.step({ turnId: 't1', index: 0, model: 'claude-opus-5-5', effort: 'medium' })
  for await (const _ of s) void _
}

async function hopTo($: any, on: any) {
  const seen = fresh()
  const clock = engine(on, seen)
  on('classic.SessionStart', () => ({}))
  on('ui.open', () => ({ value: { isOpen: true } }) as any)
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await warm($)
  await clock.settle()
  await ($ as any).command.run({ command: 'save', args: '' })
  await clock.settle()
  await ($ as any).command.run({ command: 'savepoint', args: '' })
  await clock.settle()
  const ui = await ($ as any).ui.mount({ ...BAND, surface: 'desktop' })
  return { seen, clock, ui }
}

test('Clear and continue arms after a save, then sends the first line once, by default', async ($, on) => {
  const { seen, clock, ui } = await hopTo($, on)
  await click(ui, 10, 5)
  await clock.settle()
  await click(ui, 10, 5)
  await clock.settle()
  await ui.unmount()
  await ($ as any).classic.SessionStart({ source: 'clear' })
  await clock.settle()
  const sent = seen.submits.filter(s => String(s.text) === 'Continue from my save.')
  expect(sent.length).toBe(1)
  expect(((seen as any).fills ?? []).filter((t: string) => t === 'Continue from my save.').length).toBe(0)
  await ($ as any).classic.SessionStart({ source: 'clear' })
  await clock.settle()
  expect(seen.submits.filter(s => String(s.text) === 'Continue from my save.').length).toBe(1)
})

test('a message sent after the save makes Clear and continue ask for a save first', async ($, on) => {
  const { seen, clock, ui } = await hopTo($, on)
  seen.messages = [{ role: 'user', text: 'we decided to drop the export step', toolUses: [] }]
  await click(ui, 10, 5)
  await clock.settle()
  await click(ui, 10, 5)
  await clock.settle()
  await ui.unmount()
  await ($ as any).classic.SessionStart({ source: 'clear' })
  await clock.settle()
  expect(seen.submits.filter(s => String(s.text) === 'Continue from my save.').length).toBe(0)
})

test('with Wait for me set in the pane, Clear and continue leaves the line as a draft and sends nothing', async ($, on) => {
  const { seen, clock, ui } = await hopTo($, on)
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
  await press('tab:Continue')
  await press('set:hopContinue:wait')
  await pane.unmount()
  await click(ui, 10, 5)
  await clock.settle()
  await click(ui, 10, 5)
  await clock.settle()
  await ui.unmount()
  await ($ as any).classic.SessionStart({ source: 'clear' })
  await clock.settle()
  expect(seen.submits.filter(s => String(s.text) === 'Continue from my save.').length).toBe(0)
  expect(((seen as any).fills ?? []).filter((t: string) => t === 'Continue from my save.').length).toBe(1)
})

test('Compact and continue compacts this session, keeps the tail, then sends the first line once', async ($, on) => {
  const seen = fresh()
  const clock = engine(on, seen)
  on('classic.SessionStart', () => ({}))
  on('ui.open', () => ({ value: { isOpen: true } }) as any)
  const compacts: any[] = []
  on('session.compact', (_: any, e: any) => {
    compacts.push(e)
    return { messages: [{ role: 'user', text: 'summary', toolUses: [] }] }
  })
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await warm($)
  await clock.settle()
  await ($ as any).command.run({ command: 'save', args: '' })
  await clock.settle()
  seen.messages = [
    { role: 'user', text: 'wire the drawer', toolUses: [] },
    { role: 'assistant', text: 'drawer wired', toolUses: [] },
  ]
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
  await press('tab:Continue')
  await press('set:continueBy:compact')
  await pane.unmount()
  await ($ as any).command.run({ command: 'savepoint', args: '' })
  await clock.settle()
  const ui = await ($ as any).ui.mount({ ...BAND, surface: 'desktop' })
  expect(await pic(ui)).not.toContain('Compacts, then restores')
  await click(ui, 10, 5)
  await clock.settle()
  await click(ui, 10, 5)
  await clock.settle()
  await ui.unmount()
  expect(compacts.length).toBe(1)
  expect([...seen.writes.keys()].some(p => p.endsWith(`${SID.slice(0, 8)}.tail.md`))).toBe(true)
  expect(seen.submits.filter(s => String(s.text) === 'Continue from my save.').length).toBe(1)
})

test('after a "Save first" refusal, the next press only arms; it never clears', async ($, on) => {
  const seen = fresh()
  const clock = engine(on, seen)
  on('classic.SessionStart', () => ({}))
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.settle()
  await ($ as any).command.run({ command: 'savepoint', args: '' })
  await clock.settle()
  const ui = await ($ as any).ui.mount({ ...BAND, surface: 'desktop' })
  await click(ui, 10, 5)
  await clock.settle()
  expect(await pic(ui)).toContain('Save first')
  await warm($)
  await clock.settle()
  await ($ as any).command.run({ command: 'save', args: '' })
  await clock.settle()
  await ($ as any).command.run({ command: 'savepoint', args: '' })
  await clock.settle()
  const ui2 = await ($ as any).ui.mount({ ...BAND, surface: 'desktop' })
  await click(ui2, 10, 5)
  await clock.settle()
  expect(await pic(ui2)).toContain('Press again to confirm')
  expect(seen.submits.filter(s => String(s.text) === 'Continue from my save.').length).toBe(0)
  await ui2.unmount()
  await ui.unmount()
})

test('Clear and continue waits while a subagent is still working', async ($, on) => {
  const seen = fresh()
  const clock = engine(on, seen)
  on('classic.SessionStart', () => ({}))
  ;(seen as any).agents = [{ id: 'a1', status: 'running', kind: 'local_agent', type: 'general-purpose', description: 'long review' }]
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await warm($)
  await clock.settle()
  await ($ as any).command.run({ command: 'save', args: '' })
  await clock.settle()
  await ($ as any).command.run({ command: 'savepoint', args: '' })
  await clock.settle()
  const ui = await ($ as any).ui.mount({ ...BAND, surface: 'desktop' })
  await click(ui, 10, 5)
  await clock.settle()
  expect(await pic(ui)).toContain('Agents working')
  expect(seen.toasts.some(t => t.includes('still running or waiting') && t.includes('Compacting'))).toBe(true)
  await ui.unmount()
})

test('a message worded "Continue from my save: <path>" carries that save as context', async ($, on) => {
  const seen = fresh()
  const clock = engine(on, seen)
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await warm($)
  await clock.settle()
  await ($ as any).command.run({ command: 'save', args: '' })
  await clock.settle()
  const file = [...seen.writes.keys()].find(p => p.split(String.fromCharCode(92)).join('/').includes('/.claude/savepoints/') && !/[\\/]\.staging[\\/]/.test(p) && /\d{4}-\d{2}-\d{2}-[^.]+\.md$/.test(p))!
  expect(file).toBeTruthy()
  await ($ as any).prompt.submit({ text: `Continue from my save: ${file}` })
  await clock.settle()
  const last = seen.submits[seen.submits.length - 1]
  expect(String(last.text)).toContain('Continue from my save')
  expect((last.context ?? []).some((c: string) => c.includes('Your save, named in your message') && c.includes('# Demo session'))).toBe(true)
})

test('Clear and continue refuses when the agent list cannot be read', async ($, on) => {
  const seen = fresh()
  const clock = engine(on, seen)
  on('classic.SessionStart', () => ({}))
  ;(seen as any).agents = 'broken'
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await warm($)
  await clock.settle()
  await ($ as any).command.run({ command: 'save', args: '' })
  await clock.settle()
  await ($ as any).command.run({ command: 'savepoint', args: '' })
  await clock.settle()
  const ui = await ($ as any).ui.mount({ ...BAND, surface: 'desktop' })
  await click(ui, 10, 5)
  await clock.settle()
  expect(await pic(ui)).toContain('Agents working')
  expect(seen.toasts.some(t => t.includes('could not check for running agents'))).toBe(true)
  await ui.unmount()
})

test('a restore message naming a file outside the saves folder attaches nothing and says so', async ($, on) => {
  const seen = fresh()
  const clock = engine(on, seen)
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.settle()
  const other = `${ROOT}/README.md`
  seen.writes.set(other, '# Not a save')
  await ($ as any).prompt.submit({ text: `Continue from my save: ${other}` })
  await clock.settle()
  const last = seen.submits[seen.submits.length - 1]
  expect((last.context ?? []).length).toBe(0)
  expect(seen.toasts.some(t => t.includes('not in a savepoint saves folder'))).toBe(true)
})

test('a restore message naming a missing save attaches nothing and says so', async ($, on) => {
  const seen = fresh()
  const clock = engine(on, seen)
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.settle()
  await ($ as any).prompt.submit({ text: `Continue from my save: ${ROOT}/.claude/savepoints/2026-01-01-gone.md` })
  await clock.settle()
  const last = seen.submits[seen.submits.length - 1]
  expect((last.context ?? []).length).toBe(0)
  expect(seen.toasts.some(t => t.includes('No save at'))).toBe(true)
})

test('Compact and continue sends nothing when the compaction is skipped', async ($, on) => {
  const seen = fresh()
  const clock = engine(on, seen)
  on('classic.SessionStart', () => ({}))
  on('ui.open', () => ({ value: { isOpen: true } }) as any)
  on('session.compact', () => ({ skip: 'the engine said no' }))
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await warm($)
  await clock.settle()
  await ($ as any).command.run({ command: 'save', args: '' })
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
  await press('tab:Continue')
  await press('set:continueBy:compact')
  await pane.unmount()
  await ($ as any).command.run({ command: 'savepoint', args: '' })
  await clock.settle()
  const ui = await ($ as any).ui.mount({ ...BAND, surface: 'desktop' })
  await click(ui, 10, 5)
  await clock.settle()
  await click(ui, 10, 5)
  await clock.settle()
  await ui.unmount()
  expect(seen.submits.filter(s => String(s.text) === 'Continue from my save.').length).toBe(0)
  expect(((seen as any).fills ?? []).filter((t: string) => t === 'Continue from my save.').length).toBe(0)
  expect(seen.toasts.some(t => t.includes('Compaction did not run') && t.includes('Nothing was sent'))).toBe(true)
  await ($ as any).prompt.submit({ text: 'next thing' })
  await clock.settle()
  const last = seen.submits[seen.submits.length - 1]
  expect((last.context ?? []).length).toBe(0)
})

test('a restore message from another session or a plugin attaches nothing', async ($, on) => {
  const seen = fresh()
  const clock = engine(on, seen)
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await warm($)
  await clock.settle()
  await ($ as any).command.run({ command: 'save', args: '' })
  await clock.settle()
  const file = [...seen.writes.keys()].find(p => p.split(String.fromCharCode(92)).join('/').includes('/.claude/savepoints/') && !/[\\/]\.staging[\\/]/.test(p) && /\d{4}-\d{2}-\d{2}-[^.]+\.md$/.test(p))!
  await ($ as any).prompt.submit({ text: `Continue from my save: ${file}`, origin: { kind: 'peer', from: 'x' } })
  await clock.settle()
  const last = seen.submits[seen.submits.length - 1]
  expect((last.context ?? []).length).toBe(0)
})

test('a Continue setting changed between the two presses disarms: the next press only arms', async ($, on) => {
  const { seen, clock, ui } = await hopTo($, on)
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
  await press('tab:Continue')
  await click(ui, 10, 5)
  await clock.settle()
  expect(await pic(ui)).toContain('Press again to confirm')
  await press('set:continueBy:compact')
  await click(ui, 10, 5)
  await clock.settle()
  expect(await pic(ui)).toContain('Press again to confirm')
  await pane.unmount()
  await ui.unmount()
  expect(seen.submits.filter(s => String(s.text) === 'Continue from my save.').length).toBe(0)
})
