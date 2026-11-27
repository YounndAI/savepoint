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

import { ROOT, engine, fresh } from './fixtures/engine-host'

const DIAG = 'C:/Users/test/.claude/savepoint/diag/abcdef12.json'

const DIAG_W = DIAG.replace(/\//g, '\\')

async function seedRun($: any, on: any, rows: string) {
  const seen = fresh()
  const clock = engine(on, seen)
  const TP = 'C:/Users/test/.claude/projects/demo/abcdef12.jsonl'
  for (const p of [TP, TP.split('/').join(String.fromCharCode(92))]) seen.writes.set(p, rows)
  on('session.info', () => ({ value: { transcriptPath: TP } }) as any)
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.advance(60_000)
  await clock.settle()
  return String(seen.writes.get(DIAG_W) ?? '')
}

test('a seeded cache clock counts cold: the save is written from the conversation, not the cache', async ($, on) => {
  const seen = fresh()
  const clock = engine(on, seen)
  const TP = 'C:/Users/test/.claude/projects/demo/abcdef12.jsonl'
  const last = new Date(Date.now() - 20 * 60_000).toISOString()
  const rows = [{ type: 'user', timestamp: last, message: { role: 'user' } }, { type: 'assistant', timestamp: last, message: { model: 'claude-opus-5-5' } }].map(r => JSON.stringify(r)).join('\n') + '\n'
  // The engine may hand the path back with backslashes on Windows.
  for (const p of [TP, TP.split('/').join('\\')]) seen.writes.set(p, rows)
  on('session.info', () => ({ value: { transcriptPath: TP } }) as any)
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.settle()
  await ($ as any).command.run({ command: 'save', args: '' })
  await clock.settle()
  expect(seen.toasts.join(' ')).not.toContain('from the cache')
  expect(seen.toasts.join(' ')).toContain('Saving from the conversation')
  expect(seen.forks.length).toBe(0)
})

test('seed: a cut fragment and a future reply time seed nothing', async ($, on) => {
  const future = new Date(Date.now() + 10 * 60_000).toISOString()
  const full = JSON.stringify({ type: 'assistant', timestamp: new Date(Date.now() - 5 * 60_000).toISOString(), message: { model: 'claude-opus-5-5' } })
  const rows = `${full.slice(20)}\n${JSON.stringify({ type: 'assistant', timestamp: future, message: { model: 'claude-opus-5-5' } })}\n`
  const log = await seedRun($, on, rows)
  expect(log).toContain('"perf"')
  expect(log).not.toContain('seeded last reply')
})

test('seed: a record past the first tail read is reached by one wider read', async ($, on) => {
  const last = new Date(Date.now() - 5 * 60_000).toISOString()
  const big = JSON.stringify({ type: 'user', timestamp: last, message: { role: 'user', content: 'x'.repeat(700 * 1024) } })
  const rows = `${JSON.stringify({ type: 'assistant', timestamp: last, message: { model: 'claude-opus-5-5' } })}\n${big}\n`
  const log = await seedRun($, on, rows)
  expect(log).toContain('seeded last reply')
})
