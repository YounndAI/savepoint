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

import { caught, diag, drawFailText, safeReason } from '../hooks/diag'
import { drawFailed } from '../hooks/register'

// A throwing view draws one line; press failures reach diag without the key.

test('safeReason hides the key and key lines', () => {
  expect(safeReason(new Error('bad TYPESAFE_API_KEY=abc123 here'))).toBe('bad TYPESAFE_API_KEY=[hidden] here')
  expect(safeReason(new Error('echo ts_secret_99 failed'), 'ts_secret_99')).toBe('echo [hidden] failed')
  expect(drawFailText(new Error('boom'))).toBe("savepoint couldn't draw this view (boom)")
})

test('caught notes a press failure in diag without the secret', async () => {
  caught('pane', () => 'ts_secret_42')(new Error('write ts_secret_42 refused'))
  const last = diag.compacts[diag.compacts.length - 1]!
  expect(last.how).toBe('pane')
  expect(last.result).toBe('press failed: write [hidden] refused')
  await Promise.reject(new Error('x')).catch(caught('band'))
  expect(diag.compacts[diag.compacts.length - 1]!.result).toBe('press failed: x')
})

test('drawFailed draws one line, not an empty view', () => {
  const Text = (p: any) => p
  const $ = { ui: { resolve: () => ({ Text }) }, fs: { write: async () => undefined } }
  const el: any = drawFailed($, {}, () => 'empty', 'band', new Error('nope'))
  expect(JSON.stringify(el)).toContain("savepoint couldn't draw this view (nope)")
  const none = drawFailed({ ui: { resolve: () => ({}) } }, {}, () => 'empty', 'pane', new Error('x'))
  expect(none).toBe('empty')
})
