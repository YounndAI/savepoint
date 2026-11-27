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

import { readOptions } from '../hooks/core'
import { paneOpts } from '../hooks/pane'
import { auraInMainRow } from '../hooks/band'
import { setupScene, type SetupData } from '../hooks/onboard-scenes'
import { paneScene, type PaneData } from '../hooks/pane-scenes'
import { SAVES_QUERY, SESSION_QUERY } from '../hooks/views'

// The usage prompt option travels through paneOpts, the same path the pane
// and onboarding use, so a stored Off reaches the drawn switch and cards.

const P = 'D:/w/.claude/savepoints'
const data = (usagePrompt: 'on' | 'off', width = 600): PaneData => ({
  opts: paneOpts(readOptions({ usagePrompt })), width, scheme: 'dark', version: '0', now: 0, applied: null, flash: null, undo: null, isArmed: false, isPaused: false,
  saveFolder: P, saves: [], savesCount: 0, savesPerPage: 5, tab: 'Saving', savesScope: 'project', savesQuery: SAVES_QUERY,
  scopeFolders: { session: P, project: P, global: 'C:/g' }, scopeCounts: {}, session: null, sessQuery: SESSION_QUERY, lastSaveMs: null, lastSaveName: null,
  live: { ctx: 10, cacheLeft: null, cacheTtl: null, warmToday: 0, warmHours: Array.from({ length: 12 }, () => 0), judge: null }, cache: null,
} as any)

test('paneOpts carries usagePrompt', () => {
  expect(paneOpts(readOptions({ usagePrompt: 'off' })).usagePrompt).toBe('off')
  expect(paneOpts(readOptions({})).usagePrompt).toBe('on')
})

test('Settings > Saving: stored Off flips the caption and dims the preview', () => {
  const on = paneScene(data('on')).svg()
  const off = paneScene(data('off')).svg()
  expect(on).toContain('>IN THE BAND<')
  expect(on).not.toContain('<g opacity="0.38">')
  expect(off).toContain('>OFF: NEVER SHOWN<')
  expect(off).toContain('<g opacity="0.38">')
  expect(off).not.toBe(on)
})

test('Onboarding Usage step: stored Off selects Never ask and dims the preview', () => {
  const step = (v: 'on' | 'off') => setupScene({ ...data(v, 520), step: 5, fileName: 'x.md', folderWhere: 'project' } as SetupData).svg()
  expect(step('off')).toContain('<g opacity="0.38">')
  expect(step('on')).not.toContain('<g opacity="0.38">')
  expect(step('off')).not.toBe(step('on'))
})

test('Band: the aura moves into the main row whenever the usage row shows', () => {
  expect(auraInMainRow(false, true)).toBe(true)
  expect(auraInMainRow(true, false)).toBe(true)
  expect(auraInMainRow(false, false)).toBe(false)
})
