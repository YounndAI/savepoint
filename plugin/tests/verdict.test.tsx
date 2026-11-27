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

// The compact-readiness verdict and the Band visibility settings.
// Harness for mounting the band against a stubbed engine.

const ROOT = 'C:/work/demo'
const SID = 'abcdef12-0000-0000-0000-000000000000'

function engine(on: any, settings: any, seen: { submits: any[]; writes: Map<string, string>; forks: any[]; toasts: string[]; messages?: any[] }) {
  const clock = mock.clock(on, { now: Date.UTC(2026, 10, 20, 9, 0) })
  // A plain store with the Band settings already kept.
  const kept = new Map<string, unknown>([['settings', settings]])
  on('store.get', (_: any, e: any) => ({ value: kept.get(e.key) }))
  on('store.set', (_: any, e: any) => (kept.set(e.key, e.value), { value: undefined }))
  on('store.delete', (_: any, e: any) => (kept.delete(e.key), { value: undefined }))
  on('store.keys', () => ({ value: [...kept.keys()] }))
  on('session.start', (_: any, e: any) => ({ cwd: e.cwd }))
  on('turn.step', async function* (_: any, e: any) {
    return { turnId: e.turnId, index: e.index, answer: 'ok', toolUses: [], usage: { input_tokens: 10, output_tokens: 5, cache_read_input_tokens: 8000, cache_creation_input_tokens: 0 }, stopReason: 'end_turn' }
  })
  on('command.run', () => ({ text: '' }))
  on('session.id', () => ({ value: SID }))
  on('session.root', () => ({ value: ROOT }))
  on('session.messages', () => ({ value: seen.messages ?? [] }))
  on('session.usage', () => ({ value: { context: { tokens: 1000, percent: 1 } } }))
  on('command.register', (_: any, e: any) => ({ value: { command: e.name } }))
  on('config.list', () => ({ value: [] }))
  on('ui.toast', (_: any, e: any) => {
    seen.toasts.push(String(e.text ?? e))
    return { value: undefined }
  })
  on('ui.close', () => ({ value: undefined }))
  on('ui.status', () => ({ value: undefined }))
  on('fs.list', () => ({ value: [] }))
  on('fs.exists', (_: any, e: any) => ({ value: seen.writes.has(e.path) }))
  on('fs.read', (_: any, e: any) => ({ value: (seen as any).logo && String(e.path).includes('assets/brand') ? (seen as any).logo : seen.writes.get(e.path) ?? null }))
  on('fs.stat', (_: any, e: any) => ({ value: seen.writes.has(e.path) ? { mtimeMs: Date.now(), size: seen.writes.get(e.path)!.length } : null }))
  on('fs.write', (_: any, e: any) => {
    seen.writes.set(e.path, e.text)
    return { value: undefined }
  })
  on('env.get', (_: any, e: any) => ({ value: e.name === 'USERPROFILE' ? 'C:/Users/test' : null }))
  on('process.run', () => ({ value: { code: 1, stdout: '', stderr: 'not a repo' } }))
  on('prompt.fill', (_: any, e: any) => {
    ;(seen as any).fills = [...((seen as any).fills ?? []), e.text]
    return { isFilled: true }
  })
  on('prompt.submit', (_: any, e: any) => {
    seen.submits.push(e)
    return { text: e.text }
  })
  on('model.fork', (_: any, e: any) => {
    seen.forks.push(e)
    return { value: { isAnswered: true, text: `# Demo session\n\n${'line of state\n'.repeat(40)}`, usage: { cache_read_input_tokens: 9000, cache_creation_input_tokens: 0 } } }
  })
  return clock
}

const fresh = () => ({ submits: [] as any[], writes: new Map<string, string>(), forks: [] as any[], toasts: [] as string[], messages: undefined as any[] | undefined })

const BAND = {
  plugin: 'savepoint',
  component: 'AbovePrompt',
  props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 12, bodyColumns: 100, scroll: { offset: 0, bodyRows: 11 } },
} as const

const texts = async (ui: any) => (await ui.findAll({ type: 'Text' })).map((x: any) => String(x?.props?.children ?? x?.props?.text ?? x?.text ?? ''))

async function editedBand($: any, on: any, settings: any) {
  const seen = fresh()
  const clock = engine(on, settings, seen)
  on('tool.call', () => ({ result: { text: 'ok' } }))
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await ($ as any).tool.call({ tool: 'Edit', file_path: `${ROOT}/a.ts`, old_string: 'a', new_string: 'b' } as any)
  await clock.settle()
  return { ui: await $.ui.mount({ ...BAND, surface: 'desktop' }), clock }
}

test('the band says what to finish before compacting when the verdict is set to Always', async ($, on) => {
  // Wording ruling: the change count moved to line 1, which always shows, so
  // with the facts line hidden the verdict still drops "work not saved".
  const { ui } = await editedBand($, on, { bandVerdict: 'always', bandDetail: 'hidden' })
  const all = await texts(ui)
  expect(all.some((x: string) => x.includes('1 change'))).toBe(true)
  expect(all.some((x: string) => x.includes('work not saved'))).toBe(false)
  await ui.unmount()
})

test('band text rule: the verdict does not repeat the edit count the facts line shows', async ($, on) => {
  const { ui } = await editedBand($, on, { bandVerdict: 'always', bandDetail: 'always' })
  const all = await texts(ui)
  expect(all.some((x: string) => x.includes('1 change'))).toBe(true)
  expect(all.some((x: string) => x.includes('work not saved'))).toBe(false)
  await ui.unmount()
})

test('by default the verdict waits for the save point', async ($, on) => {
  const { ui } = await editedBand($, on, {})
  expect((await texts(ui)).some((x: string) => x.includes('compacting'))).toBe(false)
  await ui.unmount()
})

test('Second line Hidden removes the detail line from the band', async ($, on) => {
  const { ui } = await editedBand($, on, { bandDetail: 'hidden' })
  const all = await texts(ui)
  // Line 2 of a first save always names the save point.
  expect(all.some((x: string) => x.includes('saves at'))).toBe(false)
  expect(all.some((x: string) => x === 'Unsaved')).toBe(true)
  await ui.unmount()
})
