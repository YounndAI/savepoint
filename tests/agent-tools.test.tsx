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

import { itemsOf, parseLedger } from '../hooks/ledger'
import { settleToolArgs } from '../hooks/settle'


const ROOT = 'C:/work/demo'
const SID = 'abcdef12-0000-0000-0000-000000000000'
const DRAFT = 'mcp__savepoint__save_draft'
const SETTLE = 'mcp__savepoint__settle'

type Seen = { writes: Map<string, string>; toasts: string[]; submits: any[]; tools: any[]; refuseTools?: boolean }
const fresh = (): Seen => ({ writes: new Map(), toasts: [], submits: [], tools: [] })
const norm = (p: string) => String(p).replace(/\\/g, '/')

function engine(on: any, seen: Seen) {
  const clock = mock.clock(on, { now: Date.UTC(2026, 10, 24, 9, 0) })
  mock.store(on)
  on('session.start', (_: any, e: any) => ({ cwd: e.cwd }))
  on('session.id', () => ({ value: SID }))
  on('session.root', () => ({ value: ROOT }))
  on('session.messages', () => ({ value: [] }))
  on('agent.list', () => ({ value: [] }) as any)
  on('session.usage', () => ({ value: { context: { tokens: 1000, percent: 1 } } }))
  on('command.register', (_: any, e: any) => ({ value: { command: e.name } }))
  on('tool.register', (_: any, e: any) => (seen.tools.push(e), seen.refuseTools ? ({ deny: 'no tools here' } as any) : { value: { tool: `mcp__savepoint__${e.name}` } }))
  on('config.list', () => ({ value: [] }))
  on('ui.toast', (_: any, e: any) => (seen.toasts.push(String(e.text ?? e)), { value: undefined }))
  on('ui.close', () => ({ value: undefined }))
  on('ui.status', () => ({ value: undefined }))
  on('fs.list', () => ({ value: [] }))
  on('fs.exists', (_: any, e: any) => ({ value: seen.writes.has(norm(e.path)) }))
  on('fs.read', (_: any, e: any) => ({ value: seen.writes.get(norm(e.path)) ?? null }))
  on('fs.stat', (_: any, e: any) => ({ value: seen.writes.has(norm(e.path)) ? { mtimeMs: Date.now(), size: seen.writes.get(norm(e.path))!.length } : null }))
  on('fs.write', (_: any, e: any) => (seen.writes.set(norm(e.path), e.text), { value: undefined }))
  on('env.get', (_: any, e: any) => ({ value: e.name === 'USERPROFILE' ? 'C:/Users/test' : null }))
  on('process.run', () => ({ value: { code: 1, stdout: '', stderr: 'not a repo' } }))
  on('prompt.fill', () => ({ isFilled: true }))
  on('prompt.submit', (_: any, e: any) => (seen.submits.push(e), { text: e.text }))
  on('turn.start', (_: any, e: any) => ({ turnId: e.turnId }) as any)
  on('turn.complete', (_: any, e: any) => ({ text: e.answer ?? '' }) as any)
  return clock
}

const body = (...sections: string[]) => ['# Trip plan', '', '> **Now:** planning the Lisbon trip.', '', '## Intent', 'A calm three-day Lisbon trip.', '', ...sections, ''].join('\n')
const saveFile = (seen: Seen) => [...seen.writes.keys()].find(p => p.includes('/.claude/savepoints/') && !p.includes('/.staging/') && p.endsWith(`${SID.slice(0, 8)}.md`))

async function turnSave($: any, clock: any, seen: Seen, text: string, turnId: string) {
  await $.command.run({ command: 'save', args: '' })
  await clock.settle()
  const sub = [...seen.submits].reverse().find(s => String(s.text).includes('[savepoint save]'))
  expect(sub).toBeTruthy()
  await $.turn.start({ turnId, text: sub.text })
  await clock.settle()
  const r: any = await $.tool.call({ tool: DRAFT, body: text })
  await clock.settle()
  await $.turn.complete({ turnId, durationMs: 1000, answer: 'banked' })
  await clock.settle()
  return { sub, r }
}

test('save_draft and settle are registered at session start', async ($, on) => {
  const seen = fresh()
  const clock = engine(on, seen)
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.settle()
  expect(seen.tools.map(t => t.name).sort()).toEqual(['save_draft', 'settle'])
  expect(seen.tools.find(t => t.name === 'save_draft').inputSchema.required).toEqual(['body'])
})

test('turn save: the prompt asks for save_draft (no draft file); the tool commits the save through commitSave', async ($, on) => {
  const seen = fresh()
  const clock = engine(on, seen)
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.settle()
  const { sub, r } = await turnSave($ as any, clock, seen, body('## Rulings', '- [new] "No car, we walk and take trams" (2026-11-24)'), 't1')
  expect(String(sub.text)).toContain(DRAFT)
  expect(String(sub.text)).not.toContain('.draft.md')
  expect(String(r?.result ?? r?.text ?? '')).toContain('Saved')
  const file = saveFile(seen)
  expect(file).toBeTruthy()
  expect(seen.writes.get(file!)).toContain('- [R1] "No car, we walk and take trams" (2026-11-24)')
  expect([...seen.writes.keys()].some(p => p.endsWith('.draft.md'))).toBe(false)
  expect(seen.toasts.join(' ')).not.toContain('not saved')
})

test('turn save: Claude is asked once about a ruling that says done, and the id alone keeps it', async ($, on) => {
  const seen = fresh()
  const clock = engine(on, seen)
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.settle()
  await turnSave($ as any, clock, seen, body('## Rulings', '- [new] "Tram passes are bought" (2026-11-24)'), 't1')
  const ledger = [...seen.writes.keys()].find(p => !p.includes('/.staging/') && p.endsWith(`/ledger/${SID.slice(0, 8)}.jsonl`))!
  seen.writes.set(ledger, seen.writes.get(ledger)!.replace('(2026-11-24)"', '(2026-11-24) (done)."'))
  await clock.advance(60_000)
  const second = await turnSave($ as any, clock, seen, body('## Rulings', '- [R1]'), 't2')
  expect(String(second.sub.text)).toContain('Answer each on its own line under ## Rulings: R1')
  expect(itemsOf(parseLedger(seen.writes.get(ledger)!)).get('R1')).toMatchObject({ status: 'active', mark: 'kept' })
  await clock.advance(60_000)
  const third = await turnSave($ as any, clock, seen, body(), 't3')
  expect(String(third.sub.text)).not.toContain('Answer each on its own line')
})

test('save_draft with no save waiting is refused and writes nothing; a turn that never calls it fails plainly', async ($, on) => {
  const seen = fresh()
  const clock = engine(on, seen)
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.settle()
  const r: any = await ($ as any).tool.call({ tool: DRAFT, body: body('## Rulings', '- [new] "x" (2026-11-24)') })
  expect(JSON.stringify(r)).toContain('No save is waiting')
  expect(saveFile(seen)).toBeUndefined()
  await ($ as any).command.run({ command: 'save', args: '' })
  await clock.settle()
  const sub = seen.submits.find(s => String(s.text).includes('[savepoint save]'))
  await ($ as any).turn.start({ turnId: 't2', text: sub.text })
  await ($ as any).turn.complete({ turnId: 't2', durationMs: 500, answer: 'banked' })
  await clock.settle()
  expect(seen.toasts.join(' ')).toContain('before Claude handed over the save')
  expect(saveFile(seen)).toBeUndefined()
})

test('fallback: with the tool refused at start, the turn is told to write the draft file', async ($, on) => {
  const seen = { ...fresh(), refuseTools: true }
  const clock = engine(on, seen)
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.settle()
  await ($ as any).command.run({ command: 'save', args: '' })
  await clock.settle()
  const sub = seen.submits.find(s => String(s.text).includes('[savepoint save]'))
  expect(String(sub.text)).toContain('.draft.md')
  expect(String(sub.text)).not.toContain(DRAFT)
})

test('settle: records the answer to an open overlap through the Settle path; bad input is refused', async ($, on) => {
  const seen = fresh()
  const clock = engine(on, seen)
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.settle()
  await turnSave($ as any, clock, seen, body('## Rulings', '- [new] "No car, we walk and take trams" (2026-11-24)'), 't1')
  await clock.advance(60_000)
  await turnSave($ as any, clock, seen, body('## Rulings', '- [new] "Hire a car for the Sintra day" (2026-11-24) (overlaps [R1])', '- [R1]'), 't2')
  const file = saveFile(seen)!
  expect(seen.writes.get(file)).toContain('- [Q1] [conflict] R2 and R1 overlap')
  const bad: any = await ($ as any).tool.call({ tool: SETTLE, qid: 'Q1', choice: 'split' })
  expect(JSON.stringify(bad)).toContain('needs the person')
  const ok: any = await ($ as any).tool.call({ tool: SETTLE, qid: 'Q1', choice: 'newer', said: 'Newer wins, the car is fine for Sintra.' })
  await clock.settle()
  expect(String(ok?.result ?? ok?.text ?? '')).toContain('Recorded on Q1: newer wins on this point')
  expect(seen.writes.get(file)).toContain('R2 wins over R1 on the overlap; R1 holds elsewhere')
  const again: any = await ($ as any).tool.call({ tool: SETTLE, qid: 'Q9', choice: 'older', said: 'older' })
  expect(JSON.stringify(again)).not.toContain('Recorded on')
})

test('settleToolArgs maps the tool input to /save-settle words', () => {
  expect(settleToolArgs({ qid: 'q3', choice: 'newer', said: 'newer' })).toEqual({ args: 'Q3 newer wins on this point' })
  expect(settleToolArgs({ qid: 'Q3', choice: 'reword', words: 'One rule\nfor all', said: 'New wording: one rule for all.' })).toEqual({ args: 'Q3 new wording: One rule for all' })
  expect('why' in settleToolArgs({ qid: 'R3', choice: 'newer' })).toBe(true)
  expect('why' in settleToolArgs({ qid: 'Q3', choice: 'maybe' })).toBe(true)
})

test('save_draft works only inside the asked save turn, and once', async ($, on) => {
  const seen = fresh()
  const clock = engine(on, seen)
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.settle()
  await ($ as any).command.run({ command: 'save', args: '' })
  await clock.settle()
  const early: any = await ($ as any).tool.call({ tool: DRAFT, body: body('## Rulings', '- [new] "x" (2026-11-24)') })
  expect(JSON.stringify(early)).toContain('only in the turn')
  expect(saveFile(seen)).toBeUndefined()
  const sub = [...seen.submits].reverse().find(s => String(s.text).includes('[savepoint save]'))
  await ($ as any).turn.start({ turnId: 't3', text: sub.text })
  await clock.settle()
  const ok: any = await ($ as any).tool.call({ tool: DRAFT, body: body('## Rulings', '- [new] "x" (2026-11-24)') })
  expect(String(ok?.result ?? ok?.text ?? '')).toContain('Saved')
  const again: any = await ($ as any).tool.call({ tool: DRAFT, body: body('## Rulings', '- [new] "y" (2026-11-24)') })
  expect(JSON.stringify(again)).toContain('already written')
  const toasts = seen.toasts.filter(t => t.startsWith('Saved at'))
  expect(toasts.length).toBe(1)
  expect(toasts[0]).not.toMatch(/\.md|cache|save_draft|%/)
})
