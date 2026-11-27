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

import { SETUP_DEFAULTS, SETUP_STEPS, setupMove, setupScene, WELCOME_H, welcomeLayout, welcomeScene, type SetupData } from '../hooks/onboard-scenes'
import { regionAt } from '../hooks/svg-hit'
import { textW } from '../hooks/svg-kit'
import { SAVES_QUERY, SESSION_QUERY } from '../hooks/views'
import { loadLocales, LOCALES_DIR, resetI18nForTest } from '../hooks/i18n/index'

// Onboarding: the band welcome, then five dock steps and a Done page, drawn
// from the dock's own parts.

const P = 'D:/w/.claude/savepoints'
const opts = { bankMode: 'auto', autoBankAt: 75, saveModel: 'sonnet', keepWarm: 'off', compactModel: 'same', motion: 'on', hopContinue: 'auto', continueBy: 'clear', bandDetail: 'always', bandVerdict: 'needed', bandUncommitted: 'needed', bandArt: 'on', effortMode: 'off', routeMode: 'off' }
const setup = (width: number, step: number, extra: Partial<SetupData> = {}): SetupData => ({
  opts, width, scheme: 'dark', version: '0.1.0', now: Date.UTC(2026, 10, 23, 15), applied: null, flash: null, undo: null, isArmed: false, isPaused: false,
  saveFolder: P, saves: [], savesCount: 0, savesPerPage: 5, tab: 'Saving', savesScope: 'project', savesQuery: SAVES_QUERY, sessQuery: SESSION_QUERY,
  scopeFolders: { project: P, global: 'C:/Users/t/.claude/savepoints' }, sessionFolder: null,
  step, fileName: '2026-11-23-abcd1234.md', folderWhere: 'project', ...extra,
})
const ids = (s: { regions: { id: string }[] }) => s.regions.map(r => r.id)
const texts = (svg: string) => [...svg.matchAll(/<text\b([^>]*)>([^<]*)<\/text>/g)].map(m => ({ attrs: m[1]!, text: m[2]! }))

// Nothing cut off: no drawn text ends in an ellipsis, and every text's estimated
// box stays inside the picture.
function uncut(svg: string, W: number, where: string) {
  for (const t of texts(svg)) {
    if (t.text.endsWith('…') && !t.attrs.includes('Cascadia')) throw new Error(`${where}: cut text "${t.text}"`)
    const x = Number(/\bx="([\d.]+)"/.exec(t.attrs)?.[1] ?? 0)
    const sz = Number(/font-size="([\d.]+)"/.exec(t.attrs)?.[1] ?? 12)
    const anchor = /text-anchor="(\w+)"/.exec(t.attrs)?.[1] ?? 'start'
    const w = t.attrs.includes('Cascadia') ? t.text.length * sz * 0.6 : textW(t.text, sz, /font-weight="6/.test(t.attrs))
    const x0 = anchor === 'end' ? x - w : anchor === 'middle' ? x - w / 2 : x
    if (x0 < -0.5 || x0 + w > W + 0.5) throw new Error(`${where}: "${t.text}" runs outside (${x0.toFixed(1)} to ${(x0 + w).toFixed(1)} of ${W})`)
  }
}

function noOverlap(rs: { id: string; x: number; y: number; w: number; h: number }[], where: string) {
  for (const a of rs) for (const b of rs) {
    if (a === b) continue
    if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) throw new Error(`${where}: ${a.id} overlaps ${b.id}`)
  }
}

test('welcome: wide from 644 px (the desktop band at 88 columns), narrow below; 200 px tall; nothing cut off', () => {
  expect(welcomeLayout(735).isWide).toBe(true)
  expect(welcomeLayout(735).heroW).toBe(240)
  expect(welcomeLayout(735).labelSize).toBe(12.5)
  expect(welcomeLayout(644).isWide).toBe(true)
  expect(welcomeLayout(648).isWide).toBe(true)
  expect(welcomeLayout(642).isWide).toBe(true)
  expect(welcomeLayout(636).isWide).toBe(false)
  // 11 band rows: with the band's border and padding it stays under the desktop's 12-row cap.
  expect(WELCOME_H).toBe(200)
  expect(WELCOME_H % 20).toBe(0)
  for (const width of [404, 446, 520, 600, 630, 640, 644, 700, 716, 735, 760, 900]) {
    for (const scheme of ['dark', 'light'] as const) {
      const s = welcomeScene({ width, scheme, isMotion: true, version: '0.1.0' })
      expect(s.h).toBe(WELCOME_H)
      const svg = s.svg()
      for (const w of ['savepoint', 'Set it up', 'Use defaults', 'Saves the chat', 'Brings it back', 'Keeps chats warm', 'Model and effort', 'Session timeline', 'Notes and decisions']) expect(svg).toContain(`>${w}<`)
      expect(ids(s)).toEqual(expect.arrayContaining(['wl-setup', 'wl-defaults']))
      for (const r of s.regions) {
        expect(r.x + r.w).toBeLessThan(width + 0.5)
        expect(r.y + r.h).toBeLessThan(WELCOME_H + 0.5)
      }
      noOverlap(s.regions, `welcome ${width}`)
      uncut(svg, width, `welcome ${width} ${scheme}`)
      // Every tile and button stays inside the picture.
      for (const m of svg.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/g)) {
        expect(Number(m[1]) + Number(m[3])).toBeLessThan(width + 0.6)
        expect(Number(m[2]) + Number(m[4])).toBeLessThan(WELCOME_H + 0.6)
      }
      // No margin of its own (the band's padding is the frame): the tiles touch x 0.
      expect(svg).toMatch(/<rect x="0\.5" y="2\.5"/)
      // Every feature hint is drawn whole (two lines at most in the wide tiles).
      for (const t of ['fills.', 'compaction.', 'fast.', 'model.', 'them.', 'archived.']) if (welcomeLayout(width).isWide) expect(svg).toContain(t)
      // The kit's indigo accent fills Set it up.
      expect(svg).toContain(scheme === 'dark' ? '#5563ee' : '#4352e0')
    }
  }
})

test('the halo is in the welcome picture: a class-rule loop, still when Motion is off', () => {
  for (const width of [644, 735, 446]) {
    const on = welcomeScene({ width, scheme: 'dark', isMotion: true, version: '0.1.0' }).svg()
    expect(on).toContain('class="sp-halo"')
    expect(on).toContain('.sp-halo{animation:sp-halo 5000ms linear infinite}')
    expect(on).toContain('@keyframes sp-halo{0%,100%{opacity:.1}50%{opacity:1}}')
    expect(on).toContain('fill="url(#sp-halo-g)"')
    expect(on).not.toContain('<animate')
    const still = welcomeScene({ width, scheme: 'dark', isMotion: false, version: '0.1.0' }).svg()
    expect(still).not.toContain('sp-halo{animation')
    expect(still).toContain('sp-halo-still')
  }
})

test('dock steps: stepper, hero, Back/Next, Use defaults; the last says Finish; Done has the summary', () => {
  const heads = ['Language', 'Where saves go', 'When to save', 'Who writes the save', 'Keep warm', 'Usage prompt', 'Per message', 'savepoint is ready']
  for (const width of [380, 446, 513.5, 520, 664, 760]) {
    for (const scheme of ['dark', 'light'] as const) {
      for (let step = 0; step <= SETUP_STEPS; step++) {
        const s = setupScene(setup(width, step, { scheme }))
        const svg = s.svg()
        const where = `step ${step} at ${width} ${scheme}`
        expect(s.h % 20).toBe(0)
        expect(svg).toContain(`>${heads[step]}<`)
        expect(svg).toContain('>Set up savepoint<')
        expect(svg).toContain(step === SETUP_STEPS ? '>ALL SET<' : `>STEP ${step + 1} OF 7<`)
        const r = ids(s)
        expect(r).toContain('ob-close')
        if (step === 0) expect(r).not.toContain('ob-back')
        else expect(r).toContain('ob-back')
        if (step < SETUP_STEPS) expect(r).toContain('ob-defaults')
        else expect(r).not.toContain('ob-defaults')
        expect(r).toContain(step === SETUP_STEPS ? 'ob-done' : step === SETUP_STEPS - 1 ? 'ob-finish' : 'ob-next')
        for (const x of s.regions) expect(x.x + x.w).toBeLessThan(width + 0.5)
        noOverlap(s.regions, where)
        uncut(svg, width, where)
      }
    }
  }
})

// One language file, loaded the way a session loads it: the picker lists it
// with no code change.
const RO_FILE = JSON.stringify({ tag: 'ro', endonym: 'Română', aliases: ['romanian'], messages: { 'lang.auto': 'Auto' } })
async function loadRo() {
  const dir = `C:/plug/savepoint/${LOCALES_DIR}`
  const $ = {
    plugin: { root: 'C:/plug/savepoint' },
    fs: { list: async (p: string) => (p === dir ? [{ name: 'ro.json', kind: 'file' }] : []), read: async (p: string) => (p === `${dir}/ro.json` ? RO_FILE : null) },
    store: { get: async () => undefined, set: async () => undefined },
    settings: { read: async () => undefined },
  }
  await loadLocales($)
}

test('the Language step lists English and every loaded language file, Auto first and preselected', async () => {
  const only = ids(setupScene(setup(520, 0))).filter(id => id.startsWith('set:language:'))
  expect(only).toEqual(['set:language:auto', 'set:language:en'])
  // Auto is preselected: its cell is the one drawn selected.
  expect(setupScene(setup(520, 0)).svg()).toMatch(/font-weight="600" fill="[^"]+" text-anchor="start">Auto</)
  await loadRo()
  try {
    expect(ids(setupScene(setup(520, 0))).filter(id => id.startsWith('set:language:'))).toEqual(['set:language:auto', 'set:language:en', 'set:language:ro'])
    expect(setupScene(setup(520, 7, { opts: { ...opts, language: 'ro' } } as any)).svg()).toContain('>Română<')
  } finally {
    resetI18nForTest()
  }
  // The hint no longer says English for now.
  const step = setupScene(setup(520, 0)).svg()
  expect(step).not.toContain('English for now')
  expect(step).toContain('else English.')
})

test('every step control is a real setting press, the same ids the settings dock uses', () => {
  const r = (step: number) => ids(setupScene(setup(520, step)))
  expect(r(0)).toEqual(expect.arrayContaining(['set:language:auto', 'set:language:en']))
  expect(r(1)).toEqual(expect.arrayContaining(['ob-folder:project', 'ob-folder:other', 'ob-change']))
  expect(r(1)).not.toContain('set:language:auto') // the Where step stays clean
  expect(r(2)).toEqual(expect.arrayContaining(['set:bankMode:remind', 'set:bankMode:auto', 'set:bankMode:auto-compact', 'set:bankMode:off', 'set:autoBankAt:60', 'set:autoBankAt:75', 'set:autoBankAt:90']))
  expect(r(3)).toEqual(expect.arrayContaining(['set:saveModel:sonnet', 'set:saveModel:haiku', 'set:compactModel:same', 'set:compactModel:sonnet', 'set:compactModel:haiku']))
  expect(r(4)).toEqual(expect.arrayContaining(['set:keepWarm:off', 'set:keepWarm:1h', 'set:keepWarm:24h', 'set:keepWarm:inf', 'set:motion:on', 'set:motion:off']))
  expect(r(5)).toEqual(expect.arrayContaining(['set:usagePrompt:on', 'set:usagePrompt:off']))
  expect(r(6)).toEqual(expect.arrayContaining(['set:effortMode:off', 'set:effortMode:auto', 'set:routeMode:off', 'set:routeMode:haiku']))
  expect(r(7)).toEqual(expect.arrayContaining(['ob-step:0', 'ob-step:1', 'ob-step:2', 'ob-step:3', 'ob-step:4', 'ob-step:5', 'ob-step:6']))
})

test('the steps show the settings as they are, and the summary says the defaults in words', () => {
  const done = setupScene(setup(520, 7)).svg()
  // The Done summary opens with the language row.
  expect(done).toContain('>LANGUAGE<')
  expect(done).toContain('>Auto<')
  // The intro says only that it can change later; the summary rows carry the picks.
  expect(done).toContain('Change any of this later in Settings.')
  expect(done).not.toContain('It saves for you at')
  expect(done).toContain('>Auto-saves at 75%<')
  expect(done).toContain('>Off · motion on<')
  const other = setupScene(setup(520, 7, { opts: { ...opts, bankMode: 'remind', autoBankAt: 60, keepWarm: '8h' } })).svg()
  expect(other).toContain('>Reminds at 60%<')
  expect(texts(other).map(t => t.text).join(' ')).not.toContain('It keeps an idle chat warm')
  // The picked card is the accent's; the folder shows where saves go.
  const where = setupScene(setup(520, 1)).svg()
  expect(where).toContain('>.claude/savepoints<')
  expect(where).toContain('>in this project<')
  expect(where).toContain('2026-11-23-abcd1234.md')
})

test('Use defaults is exactly Save for me, 75% and keep warm off', () => {
  expect(SETUP_DEFAULTS).toEqual([['bankMode', 'auto'], ['autoBankAt', '75'], ['keepWarm', 'off']])
})

test('moves: Next and Back stay in the seven steps, Finish shows Done, Done and close leave the setup', () => {
  expect(setupMove('ob-next', 0)).toEqual({ step: 1 })
  expect(setupMove('ob-next', 6)).toEqual({ step: 6 })
  expect(setupMove('ob-back', 0)).toEqual({ step: 0 })
  expect(setupMove('ob-back', 3)).toEqual({ step: 2 })
  expect(setupMove('ob-finish', 6)).toEqual({ step: 7, finish: true })
  expect(setupMove('ob-done', 7)).toEqual({ step: null, finish: true })
  expect(setupMove('ob-close', 2)).toEqual({ step: null, finish: true })
  expect(setupMove('ob-step:3', 5)).toEqual({ step: 3 })
  expect(setupMove('ob-step:9', 0)).toBeNull()
  expect(setupMove('ob-edit:3.4', 7)).toEqual({ step: 3 })
  expect(setupMove('set:bankMode:auto', 0)).toBeNull()
})

// Every width from 300 to 900 px, split into three tests so each stays well
// under the per-test limit (5400 full scenes in one test ran past it).
for (const [from, to] of [[300, 499], [500, 699], [700, 900]] as const) {
  test(`setup footer: Back, Next and Use defaults never overlap from 300 to 900 px (${from}-${to})`, () => {
    const foot = new Set(['ob-back', 'ob-next', 'ob-finish', 'ob-defaults', 'ob-done'])
    const bad: string[] = []
    for (let width = from; width <= to; width++) {
      for (let step = 0; step <= SETUP_STEPS; step++) {
        const s = setupScene(setup(width, step))
        const rs = s.regions.filter(r => foot.has(r.id))
        noOverlap(rs, `footer step ${step} at ${width}`)
        for (const r of rs) if (!(r.x > -0.5)) bad.push(`${r.id} step ${step} at ${width}: x ${r.x}`)
      }
    }
    expect(bad).toEqual([])
  })
}

test('the click layer: where two regions overlap, the last drawn wins', () => {
  const rs = [{ id: 'under', x: 0, y: 0, w: 100, h: 20 }, { id: 'over', x: 50, y: 0, w: 100, h: 20 }]
  expect(regionAt(rs, 60, 10)).toBe('over')
  expect(regionAt(rs, 10, 10)).toBe('under')
  expect(regionAt(rs, 500, 10)).toBe(null)
})

// A folder set in the settings is named on the first card, not "This project".
test('setup step 2 (Where): a settings folder is named by its real folder', () => {
  const svg = setupScene(setup(520, 1, { folderWhere: 'custom', saveFolder: 'D:/vault/notes' })).svg()
  expect(svg).toContain('>notes<')
  expect(svg).not.toContain('>This project<')
  expect(setupScene(setup(520, 1)).svg()).toContain('>This project<')
})
