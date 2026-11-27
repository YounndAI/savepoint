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

import { PANE_ROOT, PANE_SID, paneFresh, panePressIn, paneSvgByAlt, mountPane } from './fixtures/pane-host'

// Through the real dock: after a language switch the Undo banner is in the
// new language, and the dock's toasts come from the catalog
//, with one language file in the locales folder.

const RO = JSON.stringify({
  tag: 'ro', endonym: 'Rom\u00e2n\u0103', aliases: ['romanian'], messages: {
    'lang.auto': 'Auto', 'settings.lang.label': 'Limba', 'settings.toast.applied': 'Aplicat \u00b7 {what}',
    'settings.say.projectFill': 'Scrie calea dup\u0103 /savepoint project-folder.',
  },
})
const IN_LOCALES = /hooks[\\/]i18n[\\/]locales$/

function engine(on: any, seen: any) {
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
  on('ui.toast', (_: any, e: any) => (seen.toasts.push(String(e.text ?? e)), { value: undefined }))
  on('ui.close', () => ({ value: undefined }))
  on('ui.status', () => ({ value: undefined }))
  on('ui.open', () => ({ value: { isOpen: true } }) as any)
  on('fs.list', (_: any, e: any) => ({ value: IN_LOCALES.test(String(e.path)) ? [{ name: 'ro.json', kind: 'file' }] : [] }))
  on('fs.exists', (_: any, e: any) => ({ value: seen.writes.has(String(e.path).replace(/\\/g, '/')) }))
  on('fs.read', (_: any, e: any) => {
    const p = String(e.path).replace(/\\/g, '/')
    return { value: /hooks\/i18n\/locales\/ro\.json$/.test(p) ? RO : (seen.writes.get(p) ?? null) }
  })
  on('fs.stat', () => ({ value: null }))
  on('fs.write', (_: any, e: any) => (seen.writes.set(String(e.path).replace(/\\/g, '/'), e.text), { value: undefined }))
  on('env.get', (_: any, e: any) => ({ value: e.name === 'USERPROFILE' ? 'C:/Users/test' : null }))
  on('process.run', () => ({ value: { code: 1, stdout: '', stderr: 'not a repo' } }))
  on('prompt.fill', () => ({ isFilled: true }))
  return clock
}

test('a language switch shows its Undo banner in the new language, field and value both', async ($, on) => {
  const seen = paneFresh()
  const clock = engine(on, seen)
  await $.session.start({ cwd: PANE_ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.settle()
  await ($ as any).command.run({ command: 'savepoint', args: 'settings' })
  await clock.settle()
  const pane = await mountPane($)
  await panePressIn(pane, 'tab:Look', clock)
  await panePressIn(pane, 'set:language:ro', clock)
  const svg = await paneSvgByAlt(pane, 'savepoint settings')
  expect(svg).toContain('Aplicat \u00b7 Limba: Rom\u00e2n\u0103')
  expect(svg).not.toContain('Language: Rom\u00e2n\u0103')
  // A dock toast in the language shown (it was an English literal in pane.tsx).
  await panePressIn(pane, 'tab:History', clock)
  await panePressIn(pane, 'history:saves', clock)
  await panePressIn(pane, 'project-folder:set', clock)
  expect(seen.toasts).toContain('Scrie calea dup\u0103 /savepoint project-folder.')
  await pane.unmount()
})
