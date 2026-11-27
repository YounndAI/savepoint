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
import { buildChecks, doctorCounts, isLeftover, badSettings, type DoctorInput } from '../hooks/doctor'
import { langGrid, PANE_GROUPS, PANE_TABS, paneScene, paneSeg, RAIL_MIN, tabOf, tipFor, type PaneData } from '../hooks/pane-scenes'
import { isWideChar, textW } from '../hooks/svg-kit'
import { paneData } from './fixtures/pane-data'

// The settings dock: nine pages in four groups, a rail when wide, a
// labelled strip when narrow, nothing cut off at 520, 720 and 1000 px.

const WIDTHS = [520, 720, 1000]
const words = (svg: string) => [...svg.matchAll(/>([^<]+)<\/text>/g)].map(m => m[1]).join(' ')

const input = (extra: Partial<DoctorInput> = {}): DoctorInput => ({
  isPaused: false, folder: 'D:/w/.claude/savepoints', folderExists: true, folderLink: null,
  runLog: { path: 'C:/Users/t/.claude/savepoint/diag/abcd1234.json', state: 'ok' }, leftovers: [],
  installedVersion: '0.1.0', runningVersion: '0.1.0', stored: {},
  opts: { keepWarm: 'off', effortMode: 'off', routeMode: 'off', saveModel: 'sonnet', compactModel: 'same', appearance: 'auto', language: 'auto' },
  appScheme: 'dark', ...extra,
})


const variants = (width: number): [string, PaneData][] => [
  ...PANE_TABS.map((t): [string, PaneData] => [t, paneData(width, t)]),
  ['History saves', paneData(width, 'History', { historyView: 'saves' })],
  ['Judge stored key', paneData(width, 'Judge', { jevKeyFrom: 'option', opts: { ...DEFAULT_OPTIONS, judge: 'jev', effortMode: 'auto', routeMode: 'haiku' } as any, live: { ctx: 10, cacheLeft: null, cacheTtl: null, warmToday: 0, warmHours: [], judge: { turns: 14, low: 4, medium: 5, high: 2, routed: 3 } } })],
  ['Look language picked', paneData(width, 'Look', { opts: { ...DEFAULT_OPTIONS, language: 'ja' } as any, applied: 'language', undo: { label: 'Language: 日本語' } })],
  ['Doctor not run', paneData(width, 'About', { aboutView: 'doctor', doctor: null })],
  ['Doctor confirm', paneData(width, 'About', { aboutView: 'doctor', doctor: { at: Date.UTC(2026, 10, 24, 12), checks: buildChecks(input({ isPaused: true, leftovers: ['C:/Users/t/.claude/mods/savepoint/hooks/theme-probe.tsx', 'C:/Users/t/.claude/mods/savepoint/hooks/theme-probe-2.tsx'] })) }, doctorArmed: 'leftovers' })],
  ['Paused', paneData(width, 'Saving', { isPaused: true })],
]

test('navigation: nine entries, Work, Activity, Look, then About, Lyt and YounndAI, in one order everywhere', () => {
  expect([...PANE_TABS]).toEqual(['Saving', 'Continue', 'History', 'Cost', 'Judge', 'Look', 'About', 'Lyt', 'YounndAI'])
  expect(PANE_GROUPS.flatMap(g => g.tabs)).toEqual([...PANE_TABS])
  expect(PANE_GROUPS.map(g => g.label)).toEqual(['Work', 'Activity', null, null])
  for (const width of WIDTHS) {
    const s = paneScene(paneData(width, 'Judge'))
    const tabs = s.regions.filter(r => r.id.startsWith('tab:'))
    // A narrow strip leaves the brand tabs out when their labels do not fit.
    const shown = PANE_TABS.filter(t => tabs.some(r => r.id === `tab:${t}`))
    expect(shown.length === PANE_TABS.length || shown.join() === PANE_TABS.filter(t => t !== 'Lyt' && t !== 'YounndAI').join()).toBe(true)
    expect(tabs.map(r => r.id)).toEqual(shown.map(t => `tab:${t}`))
    const svg = s.svg()
    expect(svg).toContain('>WORK<')
    expect(svg).toContain('>ACTIVITY<')
    // WORK and ACTIVITY are labels, never buttons.
    expect(s.regions.some(r => /work|activity/i.test(r.id))).toBe(false)
    // Rail: entries stack down the left; strip: they run across one row.
    const isRail = width >= RAIL_MIN
    const xs = new Set(tabs.map(r => r.x))
    const ys = new Set(tabs.map(r => r.y))
    expect(isRail ? xs.size === 1 && ys.size === shown.length : ys.size === 1 && xs.size === shown.length).toBe(true)
  }
})

test('old tab names open the page that holds their settings', () => {
  expect(tabOf('Session')).toBe('History')
  expect(tabOf('Saves')).toBe('History')
  expect(tabOf('Band')).toBe('Look')
  expect(tabOf('nonsense')).toBe('Saving')
})

test('every page fits at 520, 720 and 1000 px: regions inside, none overlapping, whole rows', () => {
  for (const width of WIDTHS) {
    for (const [name, d] of variants(width)) {
      const s = paneScene(d)
      expect(s.h % 20).toBe(0)
      for (const r of s.regions) {
        if (r.x < -1 || r.x + r.w > width + 1) throw new Error(`${name} ${width}: ${r.id} outside the width`)
        if (r.y + r.h > s.h + 1) throw new Error(`${name} ${width}: ${r.id} below the picture`)
      }
      for (let i = 0; i < s.regions.length; i++) {
        for (let j = i + 1; j < s.regions.length; j++) {
          const a = s.regions[i]!
          const b = s.regions[j]!
          if (a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5) throw new Error(`${name} ${width}: ${a.id} overlaps ${b.id}`)
        }
      }
    }
  }
})

test('Judge, Look and Doctor cut nothing off (no ellipsis) at every width', () => {
  for (const width of WIDTHS) {
    for (const [name, d] of variants(width)) {
      if (!/Judge|Look|Doctor/.test(name)) continue
      expect({ name, width, cut: paneScene(d).svg().includes('…') }).toEqual({ name, width, cut: false })
    }
  }
})

test('every control on every page has a tooltip; no numbered markers', () => {
  for (const width of WIDTHS) {
    for (const [name, d] of variants(width)) {
      const s = paneScene(d)
      for (const r of s.regions) {
        // Navigation tabs carry no tooltip.
        if (r.id.startsWith('tab:')) {
          if (tipFor(r.id) !== '') throw new Error(`${name} ${width}: ${r.id} has a tooltip`)
          continue
        }
        if (tipFor(r.id) === '') throw new Error(`${name} ${width}: ${r.id} has no tooltip`)
      }
      expect(/>\s*[1-9]\s*<\/text><\/g>|class="mk"/.test(s.svg())).toBe(false)
    }
  }
})

test('Judge: the two switches with their counts, the total and Run log, Who judges with the Jev key inside Jev (never the key)', () => {
  const d = variants(720).find(v => v[0] === 'Judge stored key')![1]
  const s = paneScene(d)
  const ids = s.regions.map(r => r.id)
  for (const id of ['set:judge:haiku', 'set:judge:jev', 'jev-key:configure', 'set:effortMode:off', 'set:effortMode:auto', 'set:routeMode:off', 'set:routeMode:haiku']) expect(ids).toContain(id)
  const w = words(s.svg())
  expect(ids).toContain('runlog')
  for (const t of ['Who judges', 'Effort per message', 'Model routing', 'EXPERIMENTAL', 'Jev picks low, medium or high effort', 'Picked low 4 \u00b7 medium 5 \u00b7 high 2', '3 messages answered by Haiku', '14 messages judged in this session.', 'Open run log', 'Key set', 'Kept in secure storage.', 'If Jev is unsure, slow or refused, Haiku decides.']) expect(w).toContain(t)
  // Gone: the hero status line, the OPTIONAL pill, the Jev key card, the big number and bars.
  for (const t of ['Judge picks', 'Jev key', 'OPTIONAL', 'Optional', 'this session ', 'judges \u00b7 effort']) expect(w).not.toContain(t)
  expect(s.svg()).not.toContain('>14<')
})

test('Look: theme, language (Auto plus loaded languages in their own names), motion, art, band display', () => {
  expect(readOptions({}).language).toBe('auto')
  expect(readOptions({ language: 'ja' }).language).toBe('ja')
  // Any tag is kept as typed; with no file loaded it falls back at draw time.
  expect(readOptions({ language: 'pl' }).language).toBe('pl')
  // No locale fixture loaded: only Auto and the built-in English.
  const opts = paneSeg('language')!.options
  expect(opts).toEqual([['auto', 'Auto'], ['en', 'English']])
  for (const width of WIDTHS) {
    const s = paneScene(paneData(width, 'Look'))
    const ids = s.regions.map(r => r.id)
    for (const [l] of opts) expect(ids).toContain(`set:language:${l}`)
    for (const id of ['set:appearance:auto', 'set:appearance:light', 'set:appearance:dark', 'set:motion:on', 'set:motion:off', 'set:bandArt:on', 'set:bandArt:off', 'set:bandDetail:always', 'set:bandVerdict:needed', 'set:bandUncommitted:hidden']) expect(ids).toContain(id)
    const w = words(s.svg())
    for (const [, name] of opts) expect(w).toContain(name)
    // The hint says what Auto follows.
    expect(w).toContain("Auto follows Claude Code's language setting, else English")
    // Theme order: Match, Light, Dark.
    const th = s.regions.filter(r => r.id.startsWith('set:appearance:'))
    expect(th.map(r => r.id)).toEqual(['set:appearance:auto', 'set:appearance:light', 'set:appearance:dark'])
  }
  // Grid cells are wide enough for the longest name.
  const g = langGrid(488)
  expect(g.cw).toBeGreaterThan(Math.max(...opts.map(o => textW(o[1], 12, true))) + 20)
})

test('History merges Session and Saves behind a two-way switch', () => {
  for (const width of WIDTHS) {
    const sess = paneScene(paneData(width, 'History')).regions.map(r => r.id)
    expect(sess).toContain('history:session')
    expect(sess).toContain('history:saves')
    const saves = paneScene(paneData(width, 'History', { historyView: 'saves' })).regions.map(r => r.id)
    expect(saves).toContain('saves-scope:all')
  }
})

test('About opens with the Doctor tile; Doctor: ring and Run checks, checklist needs-you first, Fix names exact files', () => {
  const about = paneScene(paneData(720, 'About'))
  const ids = about.regions.map(r => r.id)
  expect(ids.indexOf('about:doctor')).toBeGreaterThanOrEqual(0)
  expect(ids.indexOf('about:doctor')).toBeLessThan(ids.indexOf('uninstall'))
  const d = variants(720).find(v => v[0] === 'Doctor confirm')![1]
  const s = paneScene(d)
  const r = s.regions.map(x => x.id)
  expect(r).toContain('doc-run')
  expect(r).toContain('doc-fix:leftovers')
  expect(r).toContain('doc-fix:saving')
  expect(r).toContain('doc-yes:leftovers')
  expect(r).toContain('doc-no')
  // Only the open confirm has Yes.
  expect(r).not.toContain('doc-yes:saving')
  const w = words(s.svg())
  expect(w).toContain('theme-probe.tsx')
  expect(w).toContain('theme-probe-2.tsx')
  expect(w).toContain('You can restore them from the bin.')
  expect(w.indexOf('NEEDS YOU')).toBeLessThan(w.indexOf('HEALTHY'))
})

test('Doctor checks: read-only results, needs-you first, counts, fixes only where safe', () => {
  const ok = buildChecks(input())
  expect(ok.every(c => c.status !== 'needs')).toBe(true)
  expect(ok.find(c => c.id === 'language')!.status).toBe('skip')
  const bad = buildChecks(input({ isPaused: true, runLog: { path: 'C:/x/diag/a.json', state: 'bad' }, installedVersion: '0.2.0', stored: { autoBankAt: 'lots', motion: 'on' }, opts: { ...input().opts, keepWarm: '8h' }, folderLink: 'D:/link' }))
  const st = bad.map(c => c.status)
  expect([...st].sort((a, b) => ['needs', 'note', 'ok', 'skip'].indexOf(a) - ['needs', 'note', 'ok', 'skip'].indexOf(b))).toEqual(st)
  const ids = bad.filter(c => c.status === 'needs').map(c => c.id)
  for (const id of ['saving', 'folder', 'runlog', 'version', 'settings']) expect(ids).toContain(id)
  expect(bad.find(c => c.id === 'spending')!.status).toBe('note')
  // A link or a version gap is explained, never fixed by savepoint.
  expect(bad.find(c => c.id === 'folder')!.fix).toBeUndefined()
  expect(bad.find(c => c.id === 'version')!.fix).toBeUndefined()
  expect(bad.find(c => c.id === 'runlog')!.fix!.files).toEqual(['C:/x/diag/a.json'])
  expect(badSettings({ autoBankAt: 'lots', motion: 'on', reprimePath: 'x' })).toEqual([{ key: 'autoBankAt', old: 'lots', now: '75' }])
  const c = doctorCounts(bad)
  expect(c.needs).toBe(5)
  expect(c.healthy + c.needs).toBe(c.total)
  expect(isLeftover('theme-probe-2.tsx')).toBe(true)
  expect(isLeftover('pane.tsx')).toBe(false)
  expect(isLeftover('save.ts.bak')).toBe(true)
})

test('textW measures CJK, kana and Hangul at about 1 em; Latin is unchanged', () => {
  expect(Math.abs(textW('日本語', 12) - (36)) < 1e-6).toBe(true)
  expect(Math.abs(textW('한국어', 12) - (36)) < 1e-6).toBe(true)
  expect(Math.abs(textW('简体中文', 10) - (40)) < 1e-6).toBe(true)
  expect(Math.abs(textW('ひらがなカタカナ', 10) - (80)) < 1e-6).toBe(true)
  expect(Math.abs(textW('ＡＢ', 10) - (20)) < 1e-6).toBe(true)
  expect(isWideChar('a')).toBe(false)
  expect(isWideChar('é')).toBe(false)
  expect(Math.abs(textW('abc', 12) - (0.53 * 3 * 12)) < 1e-6).toBe(true)
  // Mixed text adds both.
  expect(Math.abs(textW('a日', 10) - (0.53 * 10 + 10)) < 1e-6).toBe(true)
})
