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
import { EN } from '../hooks/i18n/en'
import { isPlural } from '../hooks/i18n/check'
import { loadLocales, LOCALES_DIR, resetI18nForTest, setLanguage, t } from '../hooks/i18n/index'
import { around, langSegBuildsForTest, MARK, paneScene, undoWords } from '../hooks/pane-scenes'
import { setupScene, SETUP_STEPS, twoLines, welcomeScene } from '../hooks/onboard-scenes'
import { textW } from '../hooks/svg-kit'
import { paneData } from './fixtures/pane-data'

// The settings dock and setup steps say each fact once, their sentences are whole in every language, and
// their buttons fit in long languages.

const NOW = Date.UTC(2026, 10, 24, 18, 50)
const WARM = { temp: 'warm' as const, left: 3_480_000, ttl: 3_600_000, isWarming: false, coolsAt: null, isForkable: true }
const pane = (tab: string, extra: any = {}) => paneData(760, tab, { opts: { ...DEFAULT_OPTIONS, keepWarm: '24h', motion: 'off' } as any, version: '1.0.0', now: NOW, cache: WARM as any, live: { ctx: 12, cacheLeft: 3_480_000, cacheTtl: 3_600_000, warmToday: 3, warmHours: Array.from({ length: 12 }, () => 0), judge: null } as any, ...extra })
const setup = (step: number, width = 760) => setupScene({ ...pane('Saving'), width, step, fileName: '2026-11-24-example.md', folderWhere: 'project' } as any)
// Every drawn text run, joined, so a phrase wrapped over two lines still counts once.
const words = (svg: string) => [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map(m => m[1]!.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")).join(' ').replace(/\s+/g, ' ').toLowerCase()
const times = (text: string, phrase: string) => text.split(phrase.toLowerCase()).length - 1

test('each fact once: About says the version, the licence and that saves stay, once each', () => {
  const w = words(paneScene(pane('About')).svg())
  expect(times(w, '1.0.0')).toBe(1)
  expect(times(w, 'apache 2.0')).toBe(1)
  expect(times(w, 'your save files stay where they are')).toBe(1)
})

test('each fact once: History > This session names the session and the missing save once', () => {
  const w = words(paneScene(pane('History')).svg())
  expect(times(w, 'this session')).toBe(1 + times(w, 'no save yet in this session'))
  expect(times(w, 'no save yet')).toBe(1)
})

test('each fact once: Continue has no echo of its two choices, one Enter and one subagent rule', () => {
  for (const [by, send, echo] of [['clear', 'auto', 'clearing · on its own'], ['compact', 'wait', 'compacting · wait for me']]) {
    const w = words(paneScene(pane('Continue', { opts: { ...DEFAULT_OPTIONS, continueBy: by, hopContinue: send } })).svg())
    expect(w).not.toContain(echo)
    expect(times(w, 'enter')).toBe(1)
    expect(times(w, 'subagents')).toBe(1)
    expect(times(w, 'from your last save')).toBe(1)
  }
})

test('each fact once: Requests names the run log row and the keep-warm length once', () => {
  const w = words(paneScene(pane('Cost')).svg())
  expect(times(w, 'row in the run log')).toBe(1)
  expect(times(w, '1 day')).toBe(1)
  expect(w).toContain('kept warm')
})

test('each fact once: Saving describes the save point once, by its setting', () => {
  for (const ctx of [12, null]) {
    const w = words(paneScene(pane('Saving', { live: { ctx, cacheLeft: null, cacheTtl: null, warmToday: 0, warmHours: [], judge: null } })).svg())
    expect(w).not.toContain('acts at the save point')
    expect(times(w, 'counted up to the point where claude would compact it')).toBe(1)
  }
})

test('each fact once: setup steps 2 to 5 say each point once', () => {
  expect(times(words(setup(1).svg()), 'read and edit')).toBe(1)
  expect(times(words(setup(2).svg()), 'press save')).toBe(1)
  expect(times(words(setup(3).svg()), 'more detail')).toBe(1)
  expect(times(words(setup(4).svg()), 'you pick')).toBe(1)
})

test('whole sentences: by {author}, ofWay and today keep their order around the drawn value', () => {
  expect(around(t('settings.by', { author: MARK }))).toEqual(['by ', ''])
  expect(around(t('settings.saving.ofWay', { pct: MARK }))).toEqual(['', ' of the way to compact'])
  expect(around(t('settings.cost.today', { value: MARK }))).toEqual(['', ' today'])
  expect(around('作者 ' + MARK + ' 制作')).toEqual(['作者 ', ' 制作'])
  // English draws as before: "by" then the name, "12%" then the words.
  const svg = paneScene(pane('Saving')).svg()
  expect(svg).toContain('>by<')
  expect(svg).toContain('>Alexandru Mareș<')
  expect(svg).toContain('>12%<')
  expect(svg).toContain('>of the way to compact<')
  // No reading is one value, not "No reading" plus a trailing "yet".
  expect(paneScene(pane('Saving', { live: { ctx: null, cacheLeft: null, cacheTtl: null, warmToday: 0, warmHours: [], judge: null } })).svg()).toContain('>No reading yet<')
})

test('plurals: counted sentences are plural entries and English agrees with its count', () => {
  for (const k of ['settings.saves.emptySessionTextProject', 'settings.say.found', 'settings.saves.perDay', 'settings.saves.matchOf', 'settings.saves.emptyMatchText', 'settings.clock.minLeft', 'settings.clock.lifeMin', 'settings.saves.across', 'settings.saves.some.all', 'settings.saves.some.project'] as const) {
    expect(isPlural(EN[k] as any)).toBe(true)
  }
  expect(t('settings.saves.emptySessionTextProject', { n: 1 })).toContain('the 1 save there')
  expect(t('settings.say.found', { n: 1, words: 'x' })).toBe('1 save matches "x" in History, Saves.')
  expect(t('settings.saves.emptyMatchText', { n: 1 })).not.toContain('all 1')
  expect(t('settings.saves.across', { n: 3 })).toContain('Across 3 projects.')
  expect(t('settings.saves.some.all', { n: 1, size: '4 KB', newest: '18:40' })).toBe('1 save across all projects · 4 KB · newest 18:40')
  // The warm clock's text: whole sentences, no stitched clause.
  for (const k of Object.keys(EN)) expect(k.startsWith('settings.clock.save.')).toBe(false)
  expect('settings.say.bringWhy.unread' in EN).toBe(false)
})

test('welcome: the promise is one sentence, never cut to its first half on a narrow band', () => {
  expect('onboard.welcome.promise1' in EN).toBe(false)
  expect(twoLines('Never lose a chat to compaction.', 15, true)).toEqual(['Never lose a chat', 'to compaction.'])
  for (let w = 300; w <= 900; w += 20) {
    const text = words(welcomeScene({ width: w, scheme: 'dark', isMotion: false, version: '1.0.0' } as any).svg())
    expect(text).toContain('keep your chat through compaction')
    expect(text).toContain('compaction')
  }
})

test('undo banner: a language change is named when drawn, in the language shown then', () => {
  expect(undoWords({ label: 'Langue: Fran\u00e7ais', field: 'language' }, 'auto')).toBe(`${t('settings.lang.label')}: ${t('lang.auto')}`)
  expect(undoWords({ label: 'When to save: Remind me', field: 'bankMode' }, 'auto')).toBe('When to save: Remind me')
})

test('look: the language setting is built at most once per Look draw (opus runtime)', () => {
  paneScene(pane('Look'))
  const before = langSegBuildsForTest()
  paneScene(pane('Look'))
  paneScene({ ...pane('Look'), width: 480 })
  expect(langSegBuildsForTest() - before).toBe(0)
})

// A language with long footer words, loaded the way a file is.
const ROOT = 'C:/plug/savepoint'
const DIR = `${ROOT}/${LOCALES_DIR}`
const DE = JSON.stringify({
  tag: 'de', endonym: 'Deutsch', aliases: ['german'], messages: {
    'onboard.footer.next': 'Weiter zum n\u00e4chsten Schritt', 'onboard.footer.finish': 'Fertigstellen', 'onboard.footer.back': 'Zur\u00fcck zum vorigen',
    'settings.lang.label': 'Sprache', 'settings.toast.applied': 'Angewendet \u00b7 {what}',
  },
})
function host() {
  const store = new Map<string, unknown>()
  const state = new Map<string, unknown>()
  return {
    plugin: { root: ROOT },
    fs: { list: async (p: string) => (p === DIR ? [{ name: 'de.json', kind: 'file', size: 1, isLink: false }] : []), read: async (p: string) => (p === `${DIR}/de.json` ? DE : null) },
    store: { get: async (k: string) => store.get(k), keys: async () => [...store.keys()], delete: async (k: string) => void store.delete(k), set: async (k: string, v: unknown) => void store.set(k, v) },
    settings: { read: async () => undefined },
    state: { get: async (r: any) => ({ value: state.get(r.key), version: 0 }), set: async (r: any, v: unknown) => (state.set(r.key, v), { isSet: true, version: 1 }) },
  }
}

test('setup footer: long Next, Finish and Back never overlap or run past the frame', async () => {
  resetI18nForTest()
  try {
    const $ = host()
    await loadLocales($ as any)
    expect(await setLanguage($ as any, 'de')).toBe(true)
    for (const width of [360, 420, 480, 560, 760]) {
      for (const step of [1, SETUP_STEPS - 1]) {
        const sc: any = setup(step, width)
        const box = (id: string) => sc.vis[id] ?? sc.regions.find((r: any) => r.id === id)
        const next = box(step === SETUP_STEPS - 1 ? 'ob-finish' : 'ob-next')
        const back = box('ob-back')
        expect(next.x + next.w).toBeLessThanOrEqual(width)
        expect(back.x).toBeGreaterThanOrEqual(0)
        const isApart = back.x + back.w <= next.x || back.y >= next.y + next.h || next.y >= back.y + back.h
        expect(isApart).toBe(true)
        // Each button holds its whole label.
        expect(next.w).toBeGreaterThanOrEqual(textW(step === SETUP_STEPS - 1 ? 'Fertigstellen' : 'Weiter zum n\u00e4chsten Schritt', 12, true))
      }
    }
    // The Undo banner after a switch: field and value in the language shown now.
    const svg = paneScene({ ...pane('Look'), opts: { ...DEFAULT_OPTIONS, language: 'de' } as any, applied: 'language', undo: { label: undoWords({ label: 'Language: Deutsch', field: 'language' }, 'de'), at: NOW, field: 'language' } } as any).svg()
    expect(svg).toContain('Angewendet \u00b7 Sprache: Deutsch')
  } finally {
    resetI18nForTest()
  }
})

test('setup footer: English keeps its 88 and 76 px buttons on one row', () => {
  const sc: any = setup(1, 760)
  const box = (id: string) => sc.vis[id] ?? sc.regions.find((r: any) => r.id === id)
  expect(box('ob-next').w).toBe(88)
  expect(box('ob-back').w).toBe(76)
  expect(box('ob-back').y).toBe(box('ob-next').y)
})
