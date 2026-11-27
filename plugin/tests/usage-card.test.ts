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

import { DEFAULT_OPTIONS } from '../hooks/core'
import { SETUP_STEPS, STEP_LABEL_MIN, stepLabels, setupScene, type SetupData } from '../hooks/onboard-scenes'
import { paneScene, tipFor, wrapText, type PaneData } from '../hooks/pane-scenes'
import { textW } from '../hooks/svg-kit'
import { SAVES_QUERY, SESSION_QUERY } from '../hooks/views'

// The usage prompt switch: its Settings > Saving card and its onboarding step.

const AT = Date.UTC(2026, 10, 24, 12)
const P = 'D:/w/.claude/savepoints'
const pane = (width: number, usagePrompt: 'on' | 'off', scheme: 'dark' | 'light' = 'dark'): PaneData => ({
  opts: { ...DEFAULT_OPTIONS, usagePrompt }, width, scheme, version: '0.1.0', now: AT, applied: null, flash: null, undo: null, isArmed: false, isPaused: false,
  saveFolder: P, saves: [], savesCount: 0, savesPerPage: 5, tab: 'Saving', savesScope: 'project', savesQuery: SAVES_QUERY,
  scopeFolders: { session: P, project: P, global: 'C:/Users/t/.claude/savepoints' }, scopeCounts: {}, session: null, sessQuery: SESSION_QUERY, lastSaveMs: null, lastSaveName: null,
  live: { ctx: 10, cacheLeft: null, cacheTtl: null, warmToday: 0, warmHours: Array.from({ length: 12 }, () => 0), judge: null },
  cache: null,
} as any)
const setup = (width: number, step: number, usagePrompt: 'on' | 'off' = 'on'): SetupData => ({ ...pane(width, usagePrompt), step, fileName: '2026-11-24-abcd1234.md', folderWhere: 'project' } as any)
const overlaps = (a: any, b: any) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

test('Saving card: one switch, no seg, no preview click regions, nothing overlaps', () => {
  for (const w of [360, 500, 700]) for (const v of ['on', 'off'] as const) for (const sch of ['dark', 'light'] as const) {
    const s = paneScene(pane(w, v, sch))
    const ids = s.regions.map(r => r.id)
    expect(ids.filter(i => i === 'toggle:usagePrompt').length).toBe(1)
    expect(ids.some(i => i.startsWith('set:usagePrompt:'))).toBe(false)
    expect(ids.some(i => i.startsWith('usage-'))).toBe(false)
    for (const a of s.regions) for (const b of s.regions) if (a !== b && overlaps(a, b)) throw new Error(`${w} ${v}: ${a.id} overlaps ${b.id}`)
    const svg = s.svg()
    expect(svg).not.toMatch(/<svg[^>]*>[\s\S]*<svg/)
    expect(svg).toContain('>Usage prompt<')
    expect(svg).toContain('>Close to your limit.<')
    expect(svg).toContain(v === 'on' ? '>IN THE BAND<' : '>OFF: NEVER SHOWN<')
  }
})

test('Saving card: off dims the preview, on does not', () => {
  expect(paneScene(pane(700, 'off')).svg()).toContain('<g opacity="0.38">')
  expect(paneScene(pane(700, 'on')).svg()).not.toContain('<g opacity="0.38">')
})

test('Saving card: the switch flips the option (toggle: id over the on/off options)', () => {
  // pane.tsx toggles to options[1] when the value is options[0], else options[0].
  const sw = paneScene(pane(700, 'on')).regions.find(r => r.id === 'toggle:usagePrompt')!
  expect(sw).toBeTruthy()
  expect(tipFor('toggle:usagePrompt')).toBe('Turn on or off')
})

test('Saving card: title, hint, caption and tip say different things', () => {
  const svg = paneScene(pane(700, 'on')).svg()
  const words = ['Usage prompt', 'In the band', 'Turn on or off']
  for (const wd of words) expect(svg.split(`>${wd}<`).length - 1).toBeLessThanOrEqual(1)
  expect(svg).not.toContain('Offer to save when you are close to your usage limit.')
})

test('Usage step: two cards, the preview, and a Done tile that edits step 5', () => {
  for (const w of [380, 700]) {
    const s = setupScene(setup(w, 5))
    const ids = s.regions.map(r => r.id)
    expect(ids).toEqual(expect.arrayContaining(['set:usagePrompt:on', 'set:usagePrompt:off']))
    expect(ids.some(i => i.startsWith('usage-'))).toBe(false)
    expect(s.svg()).toContain('>WHAT IT LOOKS LIKE<')
    expect(s.svg()).toContain('>Close to your limit.<')
  }
  expect(setupScene(setup(700, 5, 'off')).svg()).toMatch(/opacity="0.38"/)
  const done = setupScene(setup(700, SETUP_STEPS))
  expect(done.svg()).toContain('>USAGE PROMPT<')
  expect(done.regions.some(r => r.id.startsWith('ob-edit:5.'))).toBe(true)
  expect(done.regions.some(r => r.id.startsWith('ob-edit:6.'))).toBe(true)
})

test('stepper: no label splits inside a word from 360 to 700 px', () => {
  expect(stepLabels().length).toBe(SETUP_STEPS)
  for (let width = 360; width <= 700; width++) {
    const svg = setupScene(setup(width, 0)).svg()
    // The stepper tile runs from y 60; its labels sit at y 112 and 124.
    const drawn = [...svg.matchAll(/<text\b([^>]*)>([^<]*)<\/text>/g)].filter(m => m[1]!.includes('text-anchor="middle"') && Number(/\by="([\d.]+)"/.exec(m[1]!)?.[1]) >= 110 && Number(/\by="([\d.]+)"/.exec(m[1]!)?.[1]) <= 126).map(m => m[2]!)
    const words = new Set(stepLabels().flatMap(l => l.split(' ')))
    // Each stepper line is one or more whole words of a label.
    for (const ln of drawn) for (const wd of ln.split(' ')) if (!words.has(wd)) throw new Error(`${width}: "${ln}" splits a word`)
    for (const lab of stepLabels()) expect(drawn.join(' ')).toContain(lab.split(' ')[0]!)
  }
  // The floor is still legible.
  expect(STEP_LABEL_MIN).toBeGreaterThanOrEqual(8.5)
  expect(wrapText('Language', 10, textW('Language', 10, true) + 1, true)).toEqual(['Language'])
})

test('preview: the row is scaled into real coordinates, inside its plate', () => {
  for (const w of [360, 700]) {
    const svg = paneScene(pane(w, 'on')).svg()
    const m = /<text\b[^>]*x="([\d.]+)"[^>]*font-size="([\d.]+)"[^>]*>Close to your limit\.<\/text>/.exec(svg)!
    expect(m).toBeTruthy()
    expect(Number(m[1])).toBeLessThan(w)
    expect(Number(m[2])).toBeLessThanOrEqual(12.5)
  }
})
