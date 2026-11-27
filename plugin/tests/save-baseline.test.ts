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
import { coldBank, isStillAway } from '../hooks/save'
import { getBank, getMeter, S, setMeter, updateNow } from '../hooks/shared'

const SAVE = 'C:/work/demo/.claude/savepoints/2026-11-24-abcdef12.md'
const BODY = ['# Demo', '', '## Intent', '- Ship the demo.', '', '## State', `- Done: ${'the first part of the work. '.repeat(12)}`, '', '## Next', '- Write the tests.', ''].join('\n')

// Any call the test does not name answers undefined.
const quiet: any = new Proxy({}, { get: () => async () => undefined })

function host() {
  const files = new Map<string, string>()
  const state = new Map<string, unknown>()
  const store = new Map<string, unknown>()
  const norm = (p: string) => String(p).replace(/\\/g, '/')
  const $: any = new Proxy(
    {
      state: { get: async (r: any) => ({ value: state.get(r.key), version: 0 }), set: async (r: any, v: unknown) => (state.set(r.key, v), { isSet: true, version: 1 }) },
      store: { get: async (k: string) => store.get(k), keys: async () => [...store.keys()], delete: async (k: string) => void store.delete(k), set: async (k: string, v: unknown) => void store.set(k, v) },
      fs: {
        read: async (p: string) => files.get(norm(p)) ?? null,
        write: async (p: string, t: string) => void files.set(norm(p), t),
        exists: async (p: string) => files.has(norm(p)),
        list: async () => [],
        stat: async () => null,
      },
      session: { messages: async () => [{ role: 'user', text: 'ship the demo' }, { role: 'assistant', text: 'done' }], id: async () => 'abcdef12-0000-0000-0000-000000000000', root: async () => 'C:/work/demo', info: async () => ({ platform: 'windows' }) },
      env: { get: async () => undefined },
      process: { run: async () => ({ code: 1, stdout: '', stderr: 'not a repo' }) },
      ui: { toast: () => undefined, status: async () => undefined, invalidate: async () => undefined },
      model: {
        complete: async () => {
          // A text-only turn finishes while the model writes the save.
          await setMeter($, m => ({ ...(m as any), ctxTokens: 140_000 }))
          return { isAnswered: true, text: BODY, usage: {} }
        },
      },
    } as any,
    { get: (o, k) => (k in o ? o[k as string] : quiet) },
  )
  return $
}

test('a turn that ends while a background save is written stays unsaved: the baseline is the meter at the read', async () => {
  const $ = host()
  await setMeter($, () => ({ ctxTokens: 100_000 }) as any)
  const ok = await coldBank($, SAVE, Date.UTC(2026, 10, 24, 9, 0))
  expect(ok).toBe(true)
  expect((await getMeter($))?.ctxTokens).toBe(140_000)
  expect((await getBank($)).bankedCtx).toBe(100_000)
})

test('an automatic save fallback goes in only while the person is still away', async () => {
  const $ = host()
  let box = ''
  $.prompt = { read: async () => ({ text: box }) }
  const since = 1_000_000
  await updateNow($, n => ({ ...n, turnStartedAt: null, waitingSince: null, idleSince: since - 120_000 }))
  S.lastTypedAt = 0
  expect(await isStillAway($, since)).toBe(true)
  // Typed since the attempt started.
  S.lastTypedAt = since + 5
  expect(await isStillAway($, since)).toBe(false)
  S.lastTypedAt = 0
  // A draft in the box.
  box = 'wait'
  expect(await isStillAway($, since)).toBe(false)
  box = ''
  // A new turn ran and ended since.
  await updateNow($, n => ({ ...n, idleSince: since + 10 }))
  expect(await isStillAway($, since)).toBe(false)
  // A turn is running now.
  await updateNow($, n => ({ ...n, turnStartedAt: since + 20, idleSince: since - 1 }))
  expect(await isStillAway($, since)).toBe(false)
})
