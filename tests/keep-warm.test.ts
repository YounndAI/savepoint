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
import { WARM_EFFORT, warmForkRequest, isWarmPaused, loadWarmPause, pauseWarm, resetWarmPause, WARM_PAUSE_KEY, maybeKeepWarm, warmNow } from '../hooks/warm'
import { S, setCache } from '../hooks/shared'

const H = 3_600_000

function store(init: Record<string, unknown> = {}) {
  const data: Record<string, unknown> = { ...init }
  return { data, $: { store: { get: async (k: string) => data[k] ?? null, set: async (k: string, v: unknown) => void (data[k] = JSON.parse(JSON.stringify(v))) }, session: { usage: async () => null } } }
}

function fake() {
  const kept = new Map<string, unknown>()
  let release: () => void = () => undefined
  const gate = new Promise<void>(r => (release = r))
  const seen = { forks: 0, isHeld: true }
  const $: any = {
    state: {
      get: async (k: string) => {
        if (seen.isHeld) await gate
        return { value: kept.get(k) }
      },
      set: async (k: string, v: unknown) => (kept.set(k, v), { isSet: true }),
      delete: async (k: string) => void kept.delete(k),
    },
    store: { get: async () => null, set: async () => undefined },
    model: { fork: async () => (seen.forks++, { isAnswered: true, text: 'ok', usage: { cache_read_input_tokens: 9000, cache_creation_input_tokens: 0 } }) },
    session: { model: async () => 'claude-opus' },
    ui: { toast: () => undefined, status: () => undefined, invalidate: () => undefined },
  }
  return { $, seen, release: () => ((seen.isHeld = false), release()) }
}

const tick = () => new Promise(r => setTimeout(r, 0))

function fakeFork() {
  const kept = new Map<string, unknown>()
  const seen = { forks: 0 }
  const $: any = {
    state: { get: async (k: string) => ({ value: kept.get(k) }), set: async (k: string, v: unknown) => (kept.set(k, v), { isSet: true }), delete: async (k: string) => void kept.delete(k) },
    model: { fork: async () => (seen.forks++, { isAnswered: true, text: 'ok', usage: { cache_read_input_tokens: 9000, cache_creation_input_tokens: 0 } }) },
    ui: { toast: () => undefined, status: () => undefined, invalidate: () => undefined },
  }
  return { $, seen }
}

test('keep-warm fork asks for low effort only on per-message-effort models', () => {
  expect(WARM_EFFORT).toBe('low')
  expect(warmForkRequest('claude-opus-5-5').effort).toBe('low')
  expect(warmForkRequest('claude-sonnet-5-5').effort).toBe('low')
  expect('effort' in warmForkRequest('claude-haiku-5-5')).toBe(false)
  expect('effort' in warmForkRequest('')).toBe(false)
  expect(warmForkRequest('claude-opus-5-5').prompt).toContain('Reply with the single word: ok')
})

test('keep warm: a pause from the usage row survives a reload until the window resets', async () => {
  const s = store()
  resetWarmPause()
  const until = Date.now() + H
  await pauseWarm(s.$, until)
  expect((s.data[WARM_PAUSE_KEY] as any).until).toBe(until)
  resetWarmPause()
  expect(isWarmPaused()).toBe(false)
  await loadWarmPause(s.$)
  expect(isWarmPaused()).toBe(true)
  resetWarmPause()
  const old = store({ [WARM_PAUSE_KEY]: { until: Date.now() - 1 } })
  await loadWarmPause(old.$)
  expect(isWarmPaused()).toBe(false)
  resetWarmPause()
})

test('keep warm: no ping in flight means not warming, during and after the check', async () => {
  resetWarmPause()
  S.isWarming = false
  S.opts = { ...S.opts, keepWarm: '24h' } as any
  const { $, seen, release } = fake()
  const run = maybeKeepWarm($)
  await tick()
  expect(S.isWarming).toBe(false)
  release()
  await run
  expect(seen.forks).toBe(0)
  expect(S.isWarming).toBe(false)
})

test('keep warm now: not warming while the check reads state, and one request for two presses', async () => {
  resetWarmPause()
  S.isWarming = false
  const { $, seen, release } = fake()
  seen.isHeld = false
  await setCache($, c => ({ ...c, lastMainAt: Date.now(), ttlMs: 3_600_000, ttlFromEngine: true }))
  seen.isHeld = true
  const a = warmNow($)
  const b = warmNow($)
  await tick()
  expect(S.isWarming).toBe(false)
  release()
  await Promise.all([a, b])
  expect(seen.forks).toBe(1)
  expect(S.isWarming).toBe(false)
})

test('keep warm called twice at once sends one request', async () => {
  const { $, seen } = fakeFork()
  S.isWarming = false
  await setCache($, c => ({ ...c, lastMainAt: Date.now(), ttlMs: 3_600_000, ttlFromEngine: true }))
  await Promise.all([warmNow($), warmNow($)])
  expect(seen.forks).toBe(1)
  expect(S.isWarming).toBe(false)
})
