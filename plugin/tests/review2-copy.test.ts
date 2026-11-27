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
import { DRAWER_TIPS, SEGMENTS, menuScene, type MenuCache, type MenuData } from '../hooks/menu-scenes'
import { LONG_HINTS, PANE_TABS, paneScene, tipFor } from '../hooks/pane-scenes'
import { SETUP_STEPS, setupScene, type SetupData } from '../hooks/onboard-scenes'
import { paneData } from './fixtures/pane-data'

// No money words and no jargon in anything the drawer, settings or
// onboarding shows. The tab named Cost is the one allowed exception.

const BANNED = /\b(cheap\w*|cost\w*|paid|price\w*|coins?|cache\w*|transcript\w*)\b/i
const ALLOWED = new Set(['Cost'])
const AT = Date.UTC(2026, 10, 24, 12)
const MIN = 60_000
const WARM: MenuCache = { temp: 'warm', left: 4 * MIN, ttl: 5 * MIN, coolsAt: AT + 4 * MIN, isForkable: true, isShortChat: false, isWarming: false }

const texts = (svg: string) => [...svg.matchAll(/<text\b[^>]*>([^<]*)<\/text>/g)].map(m => m[1]!)

function shown(): [string, string][] {
  const out: [string, string][] = []
  const add = (where: string, s: string | null | undefined) => { if (s) out.push([where, s]) }
  for (const [k, v] of Object.entries(LONG_HINTS)) add(`hint ${k}`, v)
  for (const [k, v] of Object.entries(SEGMENTS)) { add(`seg ${k}`, v.label); add(`seg ${k}`, v.hint); v.options.forEach(o => add(`seg ${k}`, o[1])) }
  for (const [k, v] of Object.entries(DRAWER_TIPS)) v.forEach(t => add(`tip ${k}`, t))
  for (const id of ['cache:warm', 'cache:save', 'folder', 'settings']) add(`pane tip ${id}`, tipFor(id))
  for (const w of [500, 900]) {
    for (const tab of PANE_TABS) for (const cache of [WARM, { ...WARM, temp: 'cold' as const }, null]) {
      texts(paneScene(paneData(w, tab, { cache, opts: { ...DEFAULT_OPTIONS, keepWarm: '1h' } as any })).svg()).forEach(t => add(`dock ${tab} ${w}`, t))
    }
    for (let step = 0; step <= SETUP_STEPS; step++) {
      const sd = { ...paneData(w, 'Saving'), step, fileName: '2026-11-24-abcd1234.md', folderWhere: 'project', sessionFolder: null } as SetupData
      texts(setupScene(sd).svg()).forEach(t => add(`setup ${step} ${w}`, t))
    }
  }
  for (const w of [386, 701]) for (const extra of [{}, { isPaused: true }, { cache: null }]) {
    const d = {
      view: 'home', opts: { bankMode: 'auto', autoBankAt: 75, saveModel: 'sonnet', keepWarm: '24h', compactModel: 'same', motion: 'on' },
      flash: null, applied: null, saves: { rows: [], count: 0, bytes: 0, page: 0, pages: 1, scope: 'project' },
      notes: null, width: w, scheme: 'dark', stateTag: 'Saved', version: '0.1.0', now: AT, cache: WARM, ...extra,
    } as unknown as MenuData
    const sc = menuScene(d) as unknown as { svg(): string } | null
    if (sc) texts(sc.svg()).forEach(t => add(`drawer ${w}`, t))
  }
  return out
}

test('no price or jargon words in any drawer, settings or onboarding string', () => {
  const all = shown()
  expect(all.length).toBeGreaterThan(100)
  const hits = all.filter(([, s]) => !ALLOWED.has(s.trim()) && BANNED.test(s)).map(([w, s]) => `${w}: ${s}`)
  expect([...new Set(hits)]).toEqual([])
})

test('Saving hero does not repeat the save point the slider shows', () => {
  const svg = paneScene(paneData(900, 'Saving', { opts: { ...DEFAULT_OPTIONS, bankMode: 'auto', autoBankAt: 75 } as any })).svg()
  expect(texts(svg).filter(t => /· 75%/.test(t))).toEqual([])
  expect(texts(svg)).toContain('Save for me')
})
