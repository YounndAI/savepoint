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

export const PANE_ROOT = 'C:/work/demo'

export const PANE_SID = 'abcdef12-0000-0000-0000-000000000000'

export const PANE_DIAG = 'C:/Users/test/.claude/savepoint/diag/abcdef12.json'

export type PaneSeen = { writes: Map<string, string>; toasts: string[]; fills: string[]; sets: any[]; runs: any[]; configDeny?: string }

export function paneEngine(on: any, seen: PaneSeen) {
  const clock = mock.clock(on, { now: Date.UTC(2026, 10, 24, 9, 0) })
  mock.store(on)
  on('session.start', (_: any, e: any) => ({ cwd: e.cwd }))
  on('session.id', () => ({ value: PANE_SID }))
  on('session.root', () => ({ value: PANE_ROOT }))
  on('session.info', () => ({ value: { platform: 'windows' } }) as any)
  on('session.messages', () => ({ value: [] }))
  on('agent.list', () => ({ value: [] }) as any)
  on('session.usage', () => ({ value: { context: { tokens: 1000, percent: 1 } } }))
  on('command.register', (_: any, e: any) => ({ value: { command: e.name } }))
  on('config.list', () => ({ value: [{ key: 'savepoint.bankMode' }] }))
  on('config.set', (_: any, e: any) => (seen.sets.push(e), seen.configDeny ? ({ deny: seen.configDeny } as any) : { value: e.value }))
  on('ui.toast', (_: any, e: any) => (seen.toasts.push(String(e.text ?? e)), { value: undefined }))
  on('ui.close', () => ({ value: undefined }))
  on('ui.status', () => ({ value: undefined }))
  on('ui.open', () => ({ value: { isOpen: true } }) as any)
  on('fs.list', () => ({ value: [] }))
  on('fs.exists', (_: any, e: any) => ({ value: seen.writes.has(String(e.path).replace(/\\/g, '/')) }))
  on('fs.read', (_: any, e: any) => ({ value: seen.writes.get(String(e.path).replace(/\\/g, '/')) ?? null }))
  on('fs.stat', () => ({ value: null }))
  on('fs.write', (_: any, e: any) => (seen.writes.set(String(e.path).replace(/\\/g, '/'), e.text), { value: undefined }))
  on('env.get', (_: any, e: any) => ({ value: e.name === 'USERPROFILE' ? 'C:/Users/test' : null }))
  on('process.run', () => ({ value: { code: 1, stdout: '', stderr: 'not a repo' } }))
  on('prompt.fill', (_: any, e: any) => (seen.fills.push(e.text), { isFilled: true }))
  return clock
}

export const paneFresh = (): PaneSeen => ({ writes: new Map(), toasts: [], fills: [], sets: [], runs: [] })

export const paneClick = async (ui: any, x: number, y: number, inKey: string) => {
  await ui.pointer({ type: 'down', x, y, button: 'left', in: inKey })
  await ui.pointer({ type: 'up', x, y, button: 'left', in: inKey }).catch(() => undefined)
}

export const panePressIn = async (ui: any, id: string, clock: any) => {
  const layer = await ui.find({ key: 'pane-hit-all' })
  const r = (layer?.props?.props?.regions ?? []).find((x: any) => x.id === id)
  expect(r).toBeDefined()
  // The layer sits 2 cells in when a dock view draws.
  const left = Number(layer?.props?.props?.cols) < 90 - 1 - 1 ? 2 : 0
  await paneClick(ui, left + Math.floor((r.x + r.w / 2) / 7.5), Math.floor((r.y + r.h / 2) / 20), 'pane-hit-all')
  await clock.settle()
}

export const paneSvgByAlt = async (ui: any, alt: string) => String((await ui.findAll({ type: 'Svg' })).find((x: any) => x?.props?.alt === alt)?.props?.source ?? '')

export const mountPane = ($: any) => $.ui.mount({ plugin: 'savepoint', component: 'Pane', requestId: 'savepoint-settings', surface: 'desktop', props: { title: 'savepoint', isFocused: true, bodyColumns: 90 } })

export const BAND_UI = { plugin: 'savepoint', component: 'AbovePrompt', surface: 'desktop', props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 12, bodyColumns: 100, scroll: { offset: 0, bodyRows: 11 } } } as const

export const PANE_ENV = 'C:/Users/test/.config/jev/.env'
