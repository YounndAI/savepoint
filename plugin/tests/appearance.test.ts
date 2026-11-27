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

import { DEFAULT_OPTIONS, readOptions } from '../hooks/core'
import { schemeFor } from '../hooks/theme'
import { paneScene, type PaneData } from '../hooks/pane-scenes'
import { SAVES_QUERY, SESSION_QUERY } from '../hooks/views'

// Appearance auto follows Claude Code's /config theme row; Dark and Light
// ignore it.

test('appearance parses to auto, dark or light; anything else is auto', () => {
  expect(DEFAULT_OPTIONS.appearance).toBe('auto')
  expect(readOptions({}).appearance).toBe('auto')
  expect(readOptions({ appearance: 'light' }).appearance).toBe('light')
  expect(readOptions({ appearance: 'dark' }).appearance).toBe('dark')
  expect(readOptions({ appearance: 'sepia' }).appearance).toBe('auto')
})

test('auto follows the theme row; dark and light override it', () => {
  expect(schemeFor('auto', 'light')).toBe('light')
  expect(schemeFor('auto', 'light-daltonized')).toBe('light')
  expect(schemeFor('auto', 'dark')).toBe('dark')
  expect(schemeFor('auto', null)).toBe('dark')
  expect(schemeFor('dark', 'light')).toBe('dark')
  expect(schemeFor('light', 'dark')).toBe('light')
  expect(schemeFor('light', null)).toBe('light')
})

const opts = { ...DEFAULT_OPTIONS }
const base = (width: number, extra: Partial<PaneData> = {}): PaneData => ({
  opts, width, scheme: 'light', version: '0.1.0', now: Date.UTC(2026, 10, 24, 12), applied: null, flash: null, undo: null, isArmed: false, isPaused: false,
  saveFolder: 'D:/w/.claude/savepoints', saves: [], savesCount: 0, savesPerPage: 5, tab: 'Band', savesScope: 'project', savesQuery: SAVES_QUERY,
  scopeFolders: {}, scopeCounts: {}, session: null, sessQuery: SESSION_QUERY, lastSaveMs: null, lastSaveName: null,
  live: { ctx: 10, cacheLeft: null, cacheTtl: null, warmToday: 0, warmHours: Array.from({ length: 12 }, () => 0), judge: null },
  cache: null,
  ...extra,
} as any)

test('Look (old Band tab): Theme is a real segment, echoed, and no longer under Coming soon', () => {
  for (const width of [340, 520, 760]) {
    const s = paneScene(base(width))
    const ids = s.regions.map(r => r.id)
    expect(ids).toContain('set:appearance:auto')
    expect(ids).toContain('set:appearance:dark')
    expect(ids).toContain('set:appearance:light')
    const svg = s.svg()
    const words = [...svg.matchAll(/>([^<]+)<\/text>/g)].map(m => m[1]).join(' ')
    expect(svg).toContain('Match Claude Code')
    expect(words).toContain('keep one look.')
    expect(svg).not.toContain('Coming soon')
    expect(svg).not.toContain('1 planned')
  }
  // Each fact once: the theme shows in its card and the echo, not in a status line.
  const light = paneScene(base(760, { opts: { ...opts, appearance: 'light' } as any })).svg()
  expect(light).toContain('Light · Auto')
  expect(light).not.toContain('light always')
})
