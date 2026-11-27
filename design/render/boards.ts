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

// Renders the design boards from the real scene code into design/boards/.
// usage: node --import ./design/render/reg.mjs design/render/boards.ts
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { DEFAULT_OPTIONS } from '../../plugin/hooks/core.ts'
import { drawerScene } from '../../plugin/hooks/menu-scenes.ts'
import { paneScene, PANE_TABS } from '../../plugin/hooks/pane-scenes.ts'
import { BRAND_FILES } from '../../plugin/hooks/brand-pages.ts'
import { setupScene, SETUP_STEPS } from '../../plugin/hooks/onboard-scenes.ts'

type Sch = 'dark' | 'light'
const OUT = new URL('../boards/', import.meta.url)
mkdirSync(OUT, { recursive: true })
const NOW = new Date(2026, 10, 24, 18, 50).getTime()
const opts: any = { ...DEFAULT_OPTIONS, keepWarm: '24h', motion: 'off' }
const cache = { temp: 'warm' as const, left: 3_480_000, ttl: 3_600_000, isWarming: false, coolsAt: null, isForkable: true }
const saves = [
  { path: 'a.md', title: 'Launch plan for the spring newsletter', mtimeMs: NOW - 4 * 60_000, bytes: 40000, project: 'example', tags: ['newsletter', 'launch', 'research'] },
  { path: 'b.md', title: 'Research notes on reader interviews', mtimeMs: NOW - 26 * 3_600_000, bytes: 12000, project: 'example' },
]
// The brand marks and logo, read from assets/brand as the mod reads them.
const BRAND = new URL('../../plugin/assets/brand/', import.meta.url)
function brandOf(sch: Sch) {
  const out: Record<string, string> = {}
  for (const b of BRAND_FILES) {
    const u = new URL(`${b.file}${b.isSchemed ? `-on${sch}` : ''}.svg`, BRAND)
    if (existsSync(u)) out[b.name] = readFileSync(u, 'utf8')
  }
  return out
}
const SURF: Record<Sch, string> = { dark: '#1c1d21', light: '#fcfcfd' }
const done: string[] = [], failed: string[] = []

function write(name: string, sch: Sch, s: { w: number; h: number; svg(): string }) {
  // A plain surface behind the picture so the board reads on its own.
  const inner = s.svg()
  const w = (s as any).w ?? (s as any).width, h = s.h
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w + 32}" height="${h + 32}" viewBox="0 0 ${w + 32} ${h + 32}"><rect width="100%" height="100%" fill="${SURF[sch]}"/><g transform="translate(16 16)">${inner.replace(/^<\?xml[^>]*>/, '')}</g></svg>\n`
  writeFileSync(new URL(`${name}.svg`, OUT), svg)
  done.push(name)
}
function run(name: string, sch: Sch, fn: () => any) {
  try { write(name, sch, fn()) } catch (e: any) { failed.push(`${name}: ${e?.message ?? e}`) }
}

function pane(sch: Sch, tab: string, extra: any = {}): any {
  return { opts, width: 760, scheme: sch, version: '1.0.0', now: NOW, applied: null, flash: null, isArmed: false, isPaused: false,
    saveFolder: '~/.claude/savepoints', saves, savesCount: 2, tab, cache, live: { ctx: 12, cacheLeft: 3_480_000, cacheTtl: 3_600_000, warmToday: 3, warmReadMax: 480_000, warmHours: [0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 0], judge: null },
    session: null, jevKeyFrom: null, brand: brandOf(sch), logo: brandOf(sch)['savepoint-icon'], ...extra }
}

for (const sch of ['dark', 'light'] as Sch[]) {
  for (const [w, tag] of [[730, 'wide'], [560, 'narrow']] as [number, string][]) {
    run(`drawer-${tag}-${sch}`, sch, () => drawerScene({ view: 'home', opts, flash: null, applied: null,
      saves: { rows: saves, count: 2, bytes: 52000, page: 0, pages: 1, scope: 'project' }, notes: null, width: w, scheme: sch,
      stateTag: 'Ready', stateKey: 'saved', version: '1.0.0', now: NOW, cache } as any, null))
  }
  for (const tab of PANE_TABS) run(`settings-${tab.toLowerCase()}-${sch}`, sch, () => paneScene(pane(sch, tab)))
  run(`settings-judge-key-set-${sch}`, sch, () => paneScene(pane(sch, 'Judge', { opts: { ...opts, judge: 'jev' }, jevKeyFrom: 'option' })))
  run(`settings-judge-key-none-${sch}`, sch, () => paneScene(pane(sch, 'Judge', { opts: { ...opts, judge: 'jev' }, jevKeyFrom: null })))
  run(`settings-about-doctor-${sch}`, sch, () => paneScene(pane(sch, 'About', { aboutView: 'doctor' })))
  for (let i = 0; i <= SETUP_STEPS; i++) run(`onboarding-${i + 1 > SETUP_STEPS ? 'done' : 'step-' + (i + 1)}-${sch}`, sch, () => setupScene({ ...pane(sch, 'Saving'), step: i, fileName: '2026-11-24-example.md', folderWhere: 'project' }))
  run(`settings-saving-wide-${sch}`, sch, () => paneScene(pane(sch, 'Saving', { width: 900 })))
  // The brand pages and About at the rail width and at a narrow dock.
  for (const tab of ['About', 'Lyt', 'YounndAI']) {
    run(`settings-${tab.toLowerCase()}-wide-${sch}`, sch, () => paneScene(pane(sch, tab, { width: 900 })))
    run(`settings-${tab.toLowerCase()}-narrow-${sch}`, sch, () => paneScene(pane(sch, tab, { width: 420 })))
  }
  // Wide docks (900 px): the step rail beside the body.
  for (let i = 0; i <= SETUP_STEPS; i++) run(`onboarding-wide-${i + 1 > SETUP_STEPS ? 'done' : 'step-' + (i + 1)}-${sch}`, sch, () => setupScene({ ...pane(sch, 'Saving'), width: 900, step: i, fileName: '2026-11-24-example.md', folderWhere: 'project' }))
}
console.log(`rendered ${done.length}`)
if (failed.length) { console.log('failed:'); for (const f of failed) console.log(' ', f) }
