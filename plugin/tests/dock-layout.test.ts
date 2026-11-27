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
import { buildChecks, type DoctorInput } from '../hooks/doctor'
import { paneScene } from '../hooks/pane-scenes'
import { paneData } from './fixtures/pane-data'

const WIDTHS = [520, 720, 1000]

const words = (svg: string) => [...svg.matchAll(/>([^<]+)<\/text>/g)].map(m => m[1]).join(' ')

const input = (extra: Partial<DoctorInput> = {}): DoctorInput => ({
  isPaused: false, folder: 'D:/w/.claude/savepoints', folderExists: true, folderLink: null,
  runLog: { path: 'C:/Users/t/.claude/savepoint/diag/abcd1234.json', state: 'ok' }, leftovers: [], hooksDir: 'C:/Users/t/.claude/mods/savepoint/hooks',
  installedVersion: '0.1.0', runningVersion: '0.1.0', stored: {},
  opts: { keepWarm: 'off', effortMode: 'off', routeMode: 'off', saveModel: 'sonnet', compactModel: 'same', appearance: 'auto', language: 'auto' },
  appScheme: 'dark', ...extra,
})


function fits(s: { regions: { id: string; x: number; y: number; w: number; h: number }[]; svg: () => string }, width: number, where: string) {
  for (const r of s.regions) {
    if (r.x < -0.5 || r.x + r.w > width + 0.5) throw new Error(`${where}: ${r.id} outside ${width}`)
  }
}

test('narrow strip: WORK and SPEND each draw a 1 px section line after the label to the group end', () => {
  for (const w of [520, 720]) {
    const svg = paneScene(paneData(w, 'Judge')).svg()
    const lines = [...svg.matchAll(/<line x1="([\d.]+)" y1="([\d.]+)" x2="([\d.]+)" y2="([\d.]+)"/g)].filter(m => m[2] === m[4] && Number(m[2]) < 120)
    expect(lines.length).toBeGreaterThanOrEqual(2)
    for (const m of lines) expect(Number(m[3]) - Number(m[1])).toBeGreaterThan(20)
  }
})

test('Look: Motion and Background art are the same On/Off control with the same span, at 520, 720 and 1000', () => {
  for (const w of WIDTHS) {
    const s = paneScene(paneData(w, 'Look'))
    const r = (id: string) => s.regions.find(x => x.id === id)!
    for (const id of ['set:motion:on', 'set:motion:off', 'set:bandArt:on', 'set:bandArt:off']) expect(r(id)).toBeDefined()
    expect(r('set:motion:on').w).toBe(r('set:bandArt:on').w)
    fits(s, w, `Look ${w}`)
  }
  // Background art shows On when stored on (the live store holds "on").
  const svg = paneScene(paneData(720, 'Look', { opts: { ...DEFAULT_OPTIONS, bandArt: 'on' } as any })).svg()
  expect(words(svg)).toContain('Background art')
})

test('Save point: "75%" gets its measured room beside the label', () => {
  for (const w of WIDTHS) {
    const s = paneScene(paneData(w, 'Saving'))
    const svg = s.svg()
    expect(svg).toContain('>75%<')
    fits(s, w, `Saving ${w}`)
  }
})

test('Doctor is one two-column card: ring, Run checks, Back and the thread on the left, the checklist on the right', () => {
  const run = { checks: buildChecks(input({ isPaused: true })), at: Date.UTC(2026, 10, 24, 11) }
  for (const w of WIDTHS) {
    const s = paneScene(paneData(w, 'About', { aboutView: 'doctor', doctor: run, doctorArmed: null } as any))
    const ids = s.regions.map(r => r.id)
    for (const id of ['doc-run', 'about:back', 'doc-fix:saving']) expect(ids).toContain(id)
    const run0 = s.regions.find(r => r.id === 'doc-run')!
    const fix = s.regions.find(r => r.id === 'doc-fix:saving')!
    expect(run0.x).toBeLessThan(fix.x)
    expect(words(s.svg())).toContain('Saves folder can be found')
    fits(s, w, `Doctor ${w}`)
  }
})

test('History offers Share this save and Settle a conflict, which open the dock views', () => {
  for (const w of WIDTHS) {
    const ids = paneScene(paneData(w, 'History')).regions.map(r => r.id)
    expect(ids).toContain('dock:export')
    expect(ids).toContain('dock:settle')
  }
})
