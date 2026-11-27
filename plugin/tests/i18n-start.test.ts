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

import { PANE_ROOT, PANE_SID } from './fixtures/pane-host'

// session.start never waits on the language files for more than the
// 1.5 s race: a locales listing that never answers leaves it to go on.
const IN_LOCALES = /hooks[\/]i18n[\/]locales$/

function engine(on: any) {
  const clock = mock.clock(on, { now: Date.UTC(2026, 10, 24, 9, 0) })
  mock.store(on)
  on('session.start', (_: any, e: any) => ({ cwd: e.cwd }))
  on('session.id', () => ({ value: PANE_SID }))
  on('session.root', () => ({ value: PANE_ROOT }))
  on('session.messages', () => ({ value: [] }))
  on('agent.list', () => ({ value: [] }) as any)
  on('session.usage', () => ({ value: { context: { tokens: 1000, percent: 1 } } }))
  on('command.register', (_: any, e: any) => ({ value: { command: e.name } }))
  on('config.list', () => ({ value: [{ key: 'savepoint.bankMode' }] }))
  on('config.set', (_: any, e: any) => ({ value: e.value }))
  on('ui.toast', () => ({ value: undefined }))
  on('ui.status', () => ({ value: undefined }))
  on('fs.list', (_: any, e: any) => (IN_LOCALES.test(String(e.path)) ? new Promise(() => undefined) : { value: [] }))
  on('fs.exists', () => ({ value: false }))
  on('fs.read', () => ({ value: null }))
  on('fs.stat', () => ({ value: null }))
  on('fs.write', () => ({ value: undefined }))
  on('env.get', (_: any, e: any) => ({ value: e.name === 'USERPROFILE' ? 'C:/Users/test' : null }))
  on('process.run', () => ({ value: { code: 1, stdout: '', stderr: 'not a repo' } }))
  return clock
}

test('a locales listing that never answers holds session start no longer than the race', async ($, on) => {
  engine(on)
  const at = Date.now()
  await $.session.start({ cwd: PANE_ROOT, surface: 'desktop', isInteractive: true } as any)
  const took = Date.now() - at
  expect([took >= 1_000, took]).toEqual([true, took])
  expect([took < 3_000, took]).toEqual([true, took])
})
