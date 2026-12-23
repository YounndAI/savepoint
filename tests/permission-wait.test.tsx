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
import { MIN, passTime } from './fixtures/idle-host'

test('a turn that starts while the tick looks at the prompt box stops the save at once', async ($, on) => {
  const seen = {
    ...fresh(),
    forkRead: 90_000,
    messages: [{ role: 'user', text: 'update the plan '.repeat(4_000) }, { role: 'assistant', text: 'done' }],
    store: { onboarded: true, settings: { bankMode: 'auto' } } as Record<string, unknown>,
    usage: () => ({ context: { tokens: 100_000, percent: 10 } }),
  }
  const kept = new Map<string, unknown>()
  const state = { state: { get: async (a: any) => ({ value: kept.get(a.key), version: 0 }), set: async (a: any, v: unknown) => (kept.set(a.key, v), { isSet: true, version: 0 }) } }
  let looks = 0
  on('state.get', (_: any, e: any) => ({ value: { value: kept.get(e.key), version: 0 } }) as any)
  on('state.set', (_: any, e: any) => (kept.set(e.key, e.value), { value: { isSet: true, version: 0 } }) as any)
  on('prompt.read', async () => {
    looks += 1
    if (looks === 1) await ($ as any).turn.start({ turnId: 't1', text: 'one more thing' })
    return { value: { text: '' } } as any
  })
  on('turn.start', (_: any, e: any) => ({ turnId: e.turnId }) as any)
  on('turn.complete', (_: any, e: any) => ({ text: e.answer ?? '' }) as any)
  on('tool.call', () => ({ result: { text: 'ok' } }) as any)
  on('model.complete', (_: any, e: any) => (seen.forks.push(e), { value: { isAnswered: true, text: `# Demo session\n\n${'line of state\n'.repeat(40)}`, usage: {} } }) as any)
  const clock = engine(on, seen)
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.settle()
  await ($ as any).turn.start({ turnId: 't0', text: 'hello' })
  for (let i = 0; i < 10; i++) await ($ as any).tool.call({ tool: 'Edit', file_path: `${ROOT}/part-${i}.md`, old_string: 'a', new_string: 'b' })
  await ($ as any).turn.complete({ turnId: 't0', durationMs: 1000, answer: 'done' })
  await clock.settle()
  await passTime(state, 35 * MIN)
  await clock.advance(15_000)
  await clock.settle()
  expect([looks, seen.forks.length]).toEqual([1, 0])
  await ($ as any).turn.complete({ turnId: 't1', durationMs: 1000, answer: 'done' })
  await clock.settle()
  await passTime(state, 2 * MIN)
  await clock.advance(15_000)
  await clock.settle()
  expect(seen.forks.length).toBe(1)
})

test('a permission prompt left open holds automatic saves and keep warm until the turn ends', async ($, on) => {
  let left = 40 * MIN
  const promptCache = () => ({ isWarm: true, ttl: '1h', expiresAt: Date.now() + left })
  const seen = {
    ...fresh(),
    forkRead: 90_000,
    messages: [{ role: 'user', text: 'update the plan '.repeat(4_000) }, { role: 'assistant', text: 'done' }],
    store: { onboarded: true, settings: { bankMode: 'auto', keepWarm: '3h' } } as Record<string, unknown>,
    usage: () => ({ context: { tokens: 100_000, percent: 10 }, promptCache: promptCache() }),
  }
  const kept = new Map<string, unknown>()
  const state = { state: { get: async (a: any) => ({ value: kept.get(a.key), version: 0 }), set: async (a: any, v: unknown) => (kept.set(a.key, v), { isSet: true, version: 0 }) } }
  on('state.get', (_: any, e: any) => ({ value: { value: kept.get(e.key), version: 0 } }) as any)
  on('state.set', (_: any, e: any) => (kept.set(e.key, e.value), { value: { isSet: true, version: 0 } }) as any)
  on('prompt.read', () => ({ value: { text: '' } }) as any)
  on('turn.start', (_: any, e: any) => ({ turnId: e.turnId }) as any)
  on('turn.complete', (_: any, e: any) => ({ text: e.answer ?? '' }) as any)
  on('tool.call', () => ({ result: { text: 'ok' } }) as any)
  on('session.measure', () => ({ changed: ['promptCache'] }) as any)
  on('classic.PermissionRequest', () => ({}) as any)
  const clock = engine(on, seen)
  const sent = (mark: string) => seen.forks.filter(f => String(f.prompt).includes(mark)).length
  const waitThreeMinutes = async () => {
    for (let i = 0; i < 4; i++) {
      left -= 45_000
      await passTime(state, 45_000)
      await clock.advance(15_000)
    }
    await clock.settle()
    return { saves: sent('[savepoint save]'), pings: sent('keep-warm') }
  }

  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.settle()
  await ($ as any).turn.start({ turnId: 't0', text: 'hello' })
  await ($ as any).turn.complete({ turnId: 't0', durationMs: 1000, answer: 'hi' })
  await clock.settle()
  await ($ as any).turn.start({ turnId: 't1', text: 'update the plan' })
  await ($ as any).session.measure({ changed: ['promptCache'], promptCache: promptCache() })
  for (let i = 0; i < 10; i++) await ($ as any).tool.call({ tool: 'Edit', file_path: `${ROOT}/part-${i}.md`, old_string: 'a', new_string: 'b' })
  await ($ as any).classic.PermissionRequest({ tool_name: 'Bash', tool_input: { command: 'npm test' } })
  await clock.settle()
  left -= 33 * MIN
  await passTime(state, 33 * MIN)
  expect(await waitThreeMinutes()).toEqual({ saves: 0, pings: 0 })

  await ($ as any).turn.complete({ turnId: 't1', durationMs: 36 * MIN, answer: 'done' })
  left = 6 * MIN
  await ($ as any).session.measure({ changed: ['promptCache'], promptCache: promptCache() })
  await clock.settle()
  const after = await waitThreeMinutes()
  expect(after.saves).toBe(1)
  expect(after.pings).toBeGreaterThan(0)
})
