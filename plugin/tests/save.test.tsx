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
import { saveToast } from '../hooks/save'

import { ROOT, SID, engine, fresh } from './fixtures/engine-host'

async function warm($: any) {
  const s = $.turn.step({ turnId: 't1', index: 0, model: 'claude-opus-5-5', effort: 'medium' })
  for await (const _ of s) void _
}

test('the save toast is short: time, lines, writer', () => {
  expect(saveToast('18:37', 34, 'written by Sonnet', false)).toBe('Saved at 18:37 · 34 lines · written by Sonnet.')
  expect(saveToast('18:37', 34, 'written by Haiku', true)).toBe('Saved at 18:37 · 34 lines · written by Haiku. Rules carried forward.')
  expect(saveToast('9:05', 1, 'written from the conversation', false)).toBe('Saved at 9:05 · 1 line · written from the conversation.')
  expect(saveToast('18:37', 34, 'written by Sonnet', false)).not.toMatch(/\.md|no turn/)
})

test('a save on a cold cache asks Claude for a save turn into .claude/savepoints', async ($, on) => {
  const seen = fresh()
  const clock = engine(on, seen)
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await ($ as any).command.run({ command: 'save', args: '' })
  await clock.settle()
  const sub = seen.submits.find(s => String(s.text).includes('[savepoint save]'))
  expect(sub).toBeTruthy()
  expect(String(sub.text)).toContain(`${ROOT}/.claude/savepoints/`)
  expect(String(sub.text)).toContain(SID.slice(0, 8))
  expect(JSON.stringify(sub.origin ?? {})).toContain('"asUser":true')
})

test('a save note from anything but the person at the prompt is refused', async ($, on) => {
  const seen = fresh()
  const clock = engine(on, seen)
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await ($ as any).command.run({ command: 'save-note', args: 'keep the rulings exact' })
  await clock.settle()
  const notes = [...seen.writes.entries()].find(([p]) => p.endsWith('.notes.md'))
  expect(notes).toBeUndefined()
})

test('a save on a warm cache forks the cached chat and writes the save file, no turn', async ($, on) => {
  const seen = fresh()
  const clock = engine(on, seen)
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await warm($)
  await clock.settle()
  await ($ as any).command.run({ command: 'save', args: '' })
  await clock.settle()
  expect(seen.forks.length).toBe(1)
  expect(String(seen.forks[0].prompt)).toContain('[savepoint save]')
  const file = [...seen.writes.keys()].find(p => p.split('\\').join('/').includes('/.claude/savepoints/') && !/[\\/]\.staging[\\/]/.test(p) && p.endsWith(`${SID.slice(0, 8)}.md`))
  expect(file).toBeTruthy()
  expect(seen.writes.get(file!)).toContain('# Demo session')
  expect(seen.submits.filter(s => String(s.text).includes('[savepoint save]')).length).toBe(0)
})

test('an edit makes the session unsaved, and a manual compaction is held once', async ($, on) => {
  const seen = fresh()
  const clock = engine(on, seen)
  on('tool.call', () => ({ result: { text: 'ok' } }))
  on('session.compact', (_: any, e: any) => ({ messages: e.messages }))
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await ($ as any).tool.call({ tool: 'Edit', file_path: `${ROOT}/a.ts`, old_string: 'a', new_string: 'b' } as any)
  await clock.settle()
  const first: any = await ($ as any).session.compact({ trigger: 'manual', messages: [{ role: 'user', text: 'hi', toolUses: [] }] })
  expect(String(first?.skip ?? '')).toContain('Held once')
  const second: any = await ($ as any).session.compact({ trigger: 'manual', messages: [{ role: 'user', text: 'hi', toolUses: [] }] })
  expect(second?.skip).toBeUndefined()
})

test('after a compaction the session\'s own save file rides the next context', async ($, on) => {
  const seen = fresh()
  const clock = engine(on, seen)
  on('session.compact', (_: any, e: any) => ({ messages: e.messages }))
  on('prompt.context', (_: any, e: any) => ({ blocks: e.blocks ?? [] }))
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await warm($)
  await clock.settle()
  await ($ as any).command.run({ command: 'save', args: '' })
  await clock.settle()
  await ($ as any).session.compact({ trigger: 'manual', messages: [{ role: 'user', text: 'hi', toolUses: [] }] })
  await clock.settle()
  const ctx: any = await ($ as any).prompt.context({ blocks: [] })
  const block = (ctx?.blocks ?? []).find((b: any) => b.name === 'savepoint save')
  expect(block).toBeTruthy()
  expect(String(block.text)).toContain('# Demo session')
})

test('/savepoint refresh on a warm cache saves, double-checks, keeps the tail and compacts', async ($, on) => {
  const seen = fresh()
  seen.messages = [
    { role: 'user', text: 'build the band', toolUses: [] },
    { role: 'assistant', text: 'done, band built', toolUses: [] },
  ]
  const clock = engine(on, seen)
  const compacts: any[] = []
  on('session.compact', (_: any, e: any) => {
    compacts.push(e)
    return { messages: [{ role: 'user', text: 'summary', toolUses: [] }] }
  })
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await warm($)
  await clock.settle()
  await ($ as any).command.run({ command: 'savepoint', args: 'refresh' })
  await clock.settle()
  expect(seen.forks.length).toBe(2)
  expect(String(seen.forks[1].prompt)).toContain('Double-check')
  const tail = [...seen.writes.keys()].find(p => p.endsWith(`${SID.slice(0, 8)}.tail.md`))
  expect(tail).toBeTruthy()
  expect(seen.writes.get(tail!)).toContain('build the band')
  expect(compacts.length).toBe(1)
})

test('a folder for this session: /savepoint folder sends the next save there, and reset goes back', async ($, on) => {
  const seen = fresh()
  const clock = engine(on, seen)
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await warm($)
  await clock.settle()
  const r: any = await ($ as any).command.run({ command: 'savepoint', args: 'folder E:/research/saves' })
  await clock.settle()
  expect(String(r?.text ?? '')).toContain('E:/research/saves')
  await ($ as any).command.run({ command: 'save', args: '' })
  await clock.settle()
  const inFolder = (p: string) => p.split(String.fromCharCode(92)).join('/').startsWith('E:/research/saves/')
  expect([...seen.writes.keys()].some(p => inFolder(p) && /\d{4}-\d{2}-\d{2}-[^.]+\.md$/.test(p))).toBe(true)
  const bad: any = await ($ as any).command.run({ command: 'savepoint', args: 'folder relative/path' })
  expect(String(bad?.text ?? '')).toContain('full local folder path')
  const back: any = await ($ as any).command.run({ command: 'savepoint', args: 'folder reset' })
  expect(String(back?.text ?? '')).toContain("settings' folder again")
})

test('a save carries frontmatter and writes its session note and the folder map', async ($, on) => {
  const seen = fresh()
  const clock = engine(on, seen)
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await warm($)
  await clock.settle()
  await ($ as any).command.run({ command: 'save', args: '' })
  await clock.settle()
  const norm = (p: string) => p.split(String.fromCharCode(92)).join('/')
  const save = [...seen.writes.keys()].find(p => norm(p).includes('/.claude/savepoints/') && !/[\\/]\.staging[\\/]/.test(p) && /\d{4}-\d{2}-\d{2}-[^.]+\.md$/.test(p))!
  const text = seen.writes.get(save)!
  expect(text.startsWith('---')).toBe(true)
  const id8 = SID.slice(0, 8)
  expect(text).toMatch(new RegExp(`meta: \\{map: "\\[\\[[a-z0-9-]+-savepoints-map\\]\\]", session: "${id8}", session_note: "\\[\\[session-${id8}\\]\\]", lineage: "${id8}"`))
  expect(text).toContain('mesh-visibility: local')
  expect(text).toContain('\nformat: 2\nsave: 1\n---')
  const keys = [...seen.writes.keys()].map(norm)
  expect(keys.some(p => p.endsWith(`/session-${id8}.md`))).toBe(true)
  expect(keys.some(p => p.endsWith('-savepoints-map.md'))).toBe(true)
  // v2: a short reading line, never the old callout.
  expect(text).not.toContain('> [!info]- How to use this save')
  expect(text).toContain('Reading: ids are stable')
  expect(text).toContain('topic: "savepoint session"')
})

test('a custom session folder gets no .gitignore; the default folder does', async ($, on) => {
  const seen = fresh()
  const clock = engine(on, seen)
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await warm($)
  await clock.settle()
  await ($ as any).command.run({ command: 'save', args: '' })
  await clock.settle()
  const norm = (p: string) => p.split(String.fromCharCode(92)).join('/')
  expect([...seen.writes.keys()].map(norm).some(p => p.endsWith('/.claude/savepoints/.gitignore'))).toBe(true)
  await ($ as any).command.run({ command: 'savepoint', args: 'folder E:/notes/saves' })
  await clock.settle()
  await ($ as any).command.run({ command: 'save', args: '' })
  await clock.settle()
  expect([...seen.writes.keys()].map(norm).some(p => p === 'E:/notes/saves/.gitignore')).toBe(false)
  expect([...seen.writes.keys()].map(norm).some(p => p.startsWith('E:/notes/saves/') && /[0-9]{4}-[0-9]{2}-[0-9]{2}-[^.]+[.]md$/.test(p))).toBe(true)
})

test('a clear starts the session folder and the Session view fresh', async ($, on) => {
  const seen = fresh()
  const clock = engine(on, seen)
  on('classic.SessionStart', () => ({}))
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.settle()
  await ($ as any).command.run({ command: 'savepoint', args: 'folder E:/notes/saves' })
  await clock.settle()
  const r1: any = await ($ as any).command.run({ command: 'savepoint', args: 'folder' })
  expect(String(r1?.text ?? '')).toContain('E:/notes/saves')
  await ($ as any).classic.SessionStart({ source: 'clear' })
  await clock.settle()
  const r2: any = await ($ as any).command.run({ command: 'savepoint', args: 'folder' })
  expect(String(r2?.text ?? '')).toContain("settings' folder")
})

test('a save asked for mid-turn is queued, not run, and runs when the turn ends', async ($, on) => {
  const seen = fresh()
  const clock = engine(on, seen)
  on('turn.start', (_: any, e: any) => ({ turnId: e.turnId }) as any)
  on('turn.complete', (_: any, e: any) => ({ text: e.answer ?? '' }) as any)
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await ($ as any).turn.start({ turnId: 'busy', text: 'work' })
  await clock.settle()
  await ($ as any).command.run({ command: 'save', args: '' })
  await clock.settle()
  expect(seen.submits.find(s => String(s.text).includes('[savepoint save]'))).toBeUndefined()
  expect(seen.forks.length).toBe(0)
  expect(seen.toasts).toContain('Queued until Claude finishes this turn.')
  await ($ as any).turn.complete({ turnId: 'busy', durationMs: 1000, answer: 'done' })
  await clock.settle()
  expect(seen.submits.find(s => String(s.text).includes('[savepoint save]')) ?? seen.forks[0]).toBeTruthy()
})
