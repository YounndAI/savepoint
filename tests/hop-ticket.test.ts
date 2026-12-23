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
import { hopLand, keyOf } from '../hooks/hop'
import { S } from '../hooks/shared'

const quiet: any = new Proxy({}, { get: () => async () => undefined })

test('two windows clearing at once: each lands on its own ticket and leaves the other in place', async () => {
  const store = new Map<string, unknown>()
  const state = new Map<string, unknown>()
  const tk = (nonce: string) => ({ path: `C:/w/.claude/savepoints/2026-11-24-${nonce}.md`, armedAt: Date.now(), root: 'C:/w', mode: 'clear', nonce, from: nonce, text: '# Save\n' })
  expect(keyOf('clear', 'a1')).not.toBe(keyOf('clear', 'b2'))
  store.set(keyOf('clear', 'a1'), tk('a1'))
  store.set(keyOf('clear', 'b2'), tk('b2'))
  const $: any = new Proxy(
    {
      store: { get: async (k: string) => store.get(k), set: async (k: string, v: unknown) => void store.set(k, v), delete: async (k: string) => void store.delete(k), keys: async () => [...store.keys()] },
      state: { get: async (r: any) => ({ value: state.get(r.key), version: 0 }), set: async (r: any, v: unknown) => (state.set(r.key, v), { isSet: true, version: 1 }) },
      ui: { toast: () => undefined },
    } as any,
    { get: (o, k) => (k in o ? o[k as string] : quiet) },
  )
  S.hopNonce = 'a1'
  await hopLand($).catch(() => undefined)
  expect(store.has(keyOf('clear', 'a1'))).toBe(false)
  expect(store.has(keyOf('clear', 'b2'))).toBe(true)
  S.hopNonce = null
})
