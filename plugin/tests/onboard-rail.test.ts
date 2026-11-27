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

import { RAIL_GROUPS, SETUP_STEPS, setupMove, setupScene, type SetupData } from '../hooks/onboard-scenes'
import { RAIL_MIN } from '../hooks/pane-scenes'
import { SAVES_QUERY, SESSION_QUERY } from '../hooks/views'

// Wide docks: the step rail beside the body, grouped like the Settings rail,
// drawn like the Settings rail: no thread, no choice sublines, a step number per row.

const P = 'D:/w/.claude/savepoints'
const opts = { bankMode: 'auto', autoBankAt: 75, saveModel: 'sonnet', keepWarm: 'off', compactModel: 'same', motion: 'off', language: 'auto', usagePrompt: 'on', effortMode: 'off', routeMode: 'off' }
const setup = (width: number, step: number, extra: Partial<SetupData> = {}): SetupData => ({
  opts, width, scheme: 'dark', version: '0.1.0', now: Date.UTC(2026, 10, 23, 15), applied: null, flash: null, undo: null, isArmed: false, isPaused: false,
  saveFolder: P, saves: [], savesCount: 0, savesPerPage: 5, tab: 'Saving', savesScope: 'project', savesQuery: SAVES_QUERY, sessQuery: SESSION_QUERY,
  scopeFolders: { project: P, global: 'C:/Users/t/.claude/savepoints' }, sessionFolder: null,
  step, fileName: '2026-11-23-abcd1234.md', folderWhere: 'project', ...extra,
} as unknown as SetupData)
const texts = (svg: string) => [...svg.matchAll(/<text\b[^>]*>([^<]*)<\/text>/g)].map(m => m[1]!)
const count = (svg: string, s: string) => texts(svg).filter(t => t === s).length

test('the rail shows from RAIL_MIN; narrower docks keep the stepper', () => {
  const wide = setupScene(setup(RAIL_MIN, 2)).svg()
  const narrow = setupScene(setup(RAIL_MIN - 1, 2)).svg()
  for (const g of RAIL_GROUPS) expect(wide.includes(`>${g[0].toUpperCase()}<`)).toBe(true)
  expect(narrow.includes('>BASICS<')).toBe(false)
  // The header count stays in both.
  expect(count(wide, 'STEP 3 OF 7')).toBe(1)
  expect(count(narrow, 'STEP 3 OF 7')).toBe(1)
})

test('rail rows press for every step but the current one, Done included', () => {
  for (const step of [0, 3, SETUP_STEPS]) {
    const s = setupScene(setup(900, step))
    const got = s.regions.map(r => r.id).filter(id => id.startsWith('ob-step:')).sort()
    const want = Array.from({ length: SETUP_STEPS + 1 }, (_, i) => i).filter(i => i !== step).map(i => `ob-step:${i}`).sort()
    expect(got).toEqual(want)
    for (const r of s.regions.filter(r => r.id.startsWith('ob-step:'))) {
      expect(r.x + r.w <= 16 + 156).toBe(true)
      expect(r.h).toBe(28)
    }
  }
})

test('the Done row opens the Done page without finishing', () => {
  for (const from of [0, 4, 6]) expect(setupMove(`ob-step:${SETUP_STEPS}`, from)).toEqual({ step: SETUP_STEPS })
  expect(setupMove(`ob-step:${SETUP_STEPS + 1}`, 0)).toBe(null)
})

test('no thread and no choice sublines; one faint number per step', () => {
  const svg = setupScene(setup(900, 3)).svg()
  expect(/<line x1="38" [^>]*stroke-width="2"/.test(svg)).toBe(false)
  expect(count(svg, 'This project')).toBe(0)
  expect(count(svg, 'Save for me · 75%')).toBe(0)
  for (let i = 1; i <= SETUP_STEPS; i++) expect(count(svg, String(i)) >= 1).toBe(true)
  // Group labels at the rail's left edge, like WORK and SPEND.
  expect(/<text[^>]*x="28"[^>]*>BASICS</.test(svg)).toBe(true)
})

test('the footer sits under the body column, beside the rail', () => {
  const s = setupScene(setup(900, 2))
  const back = s.regions.find(r => r.id === 'ob-back')!
  const def = s.regions.find(r => r.id === 'ob-defaults')!
  expect(def.x >= 16 + 156 + 16).toBe(true)
  expect(back.x + back.w <= 900 - 16 + 0.5).toBe(true)
})
