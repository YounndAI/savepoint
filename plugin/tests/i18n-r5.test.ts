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

import { languageReport, loadLocales, LANGUAGE_KEY, LANGUAGE_SLOT, LOCALES_DIR, pickKey, primeLanguage, resetI18nForTest, setI18nWaitsForTest, setLanguage, snapshot, swapWindowForTest, syncLanguage } from '../hooks/i18n/index'
import { BAD_CHARS, isBlank, validateLocale } from '../hooks/i18n/check'
import { bannedHits } from '../hooks/i18n/guards'
import { resolveIn, type Candidate } from '../hooks/i18n/resolve'
import { EN } from '../hooks/i18n/en'

// Fifth fix round: a refused write that was stored, a repair racing another
// window's pick, a key list that cannot be read, cleanup after a late write,
// stamp bounds, picks that cannot stand in a key name, Chinese names,
// invisible characters, price words.

const ROOT = 'C:/plug/savepoint'
const DIR = `${ROOT}/${LOCALES_DIR}`
const u = (...c: number[]) => String.fromCharCode(...c)
const sleep = (ms: number) => new Promise(done => setTimeout(done, ms))
const DAY = 24 * 60 * 60 * 1000

function file(tag: string, endonym: string, aliases: string[], m: Record<string, unknown> = { 'action.saveNow': `${tag} save` }) {
  return JSON.stringify({ tag, endonym, aliases, messages: m })
}
const FR = file('fr', 'Fran' + u(0xe7) + 'ais', ['french'])
const RO = file('ro', 'Rom' + u(0xe2) + 'n' + u(0x103), ['romanian'])
const DE = file('de', 'Deutsch', ['german'])
const PT = file('pt-BR', 'Portugu' + u(0xea) + 's', ['portuguese'])
const pickOf = (v: unknown) => (v as any)?.pick

type Opts = {
  shared?: Map<string, unknown>
  store?: Record<string, unknown>
  // ms before a write lands (null: at once).
  delaySet?: (v: unknown) => number | null
  // The write is stored, then reported as failed.
  rejectAfterStore?: (v: unknown) => boolean
  keysFail?: () => boolean
}

function host(files: Record<string, string>, o: Opts = {}) {
  const store = o.shared ?? new Map<string, unknown>(Object.entries(o.store ?? {}))
  const state = new Map<string, unknown>()
  const $ = {
    plugin: { root: ROOT },
    fs: {
      list: async (p: string) => (p === DIR ? Object.keys(files).map(name => ({ name, kind: 'file', size: 1, isLink: false })) : []),
      read: async (p: string) => files[p.slice(DIR.length + 1)] ?? null,
    },
    store: {
      get: async (k: string) => store.get(k),
      keys: async () => {
        if (o.keysFail?.()) throw new Error('store unavailable')
        return [...store.keys()]
      },
      delete: async (k: string) => void store.delete(k),
      set: (k: string, v: unknown) => {
        if (o.rejectAfterStore?.(v)) return (store.set(k, v), Promise.reject(new Error('refused')))
        const ms = o.delaySet?.(v) ?? null
        if (ms === null) return Promise.resolve(void store.set(k, v))
        return sleep(ms).then(() => void store.set(k, v))
      },
    },
    settings: { read: async () => undefined },
    state: {
      get: async (r: any) => ({ value: state.get(r.key), version: 0 }),
      set: async (r: any, v: unknown) => (state.set(r.key, v), { isSet: true, version: 1 }),
    },
  }
  return { $, store, state }
}

test('a write the host stores but reports as failed is repaired: the shown pick wins again (opus M1)', async () => {
  resetI18nForTest()
  try {
    const shared = new Map<string, unknown>()
    const files = { 'fr.json': FR, 'de.json': DE }
    const a = host(files, { shared, rejectAfterStore: v => pickOf(v) === 'fr' })
    await loadLocales(a.$)
    expect(await setLanguage(a.$, 'de')).toBe(true)
    expect(await setLanguage(a.$, 'fr')).toBe(false)
    expect(snapshot().tag).toBe('de')
    expect(languageReport().isRepairDue).toBe(true)
    // Another window reads the store now: the rejected French is the newest.
    const windowA = swapWindowForTest()
    expect((await loadLocales(host(files, { shared }).$)).tag).toBe('fr')
    const windowB = swapWindowForTest(windowA)
    // A's tick stores German again, above the rejected French.
    await syncLanguage(a.$)
    expect(languageReport().isRepairDue).toBe(false)
    expect(snapshot().tag).toBe('de')
    swapWindowForTest(windowB)
    expect(await syncLanguage(host(files, { shared }).$)).toBe(true)
    expect(snapshot().tag).toBe('de')
    swapWindowForTest()
    expect((await loadLocales(host(files, { shared }).$)).tag).toBe('de')
  } finally {
    resetI18nForTest()
  }
})

test('two windows: a slow repair never outranks a pick another window made after the late write', async () => {
  resetI18nForTest()
  setI18nWaitsForTest({ readMs: 20 })
  try {
    const shared = new Map<string, unknown>()
    const files = { 'fr.json': FR, 'ro.json': RO, 'de.json': DE }
    // A peer's German, stamped 5 s ahead of this clock: every later stamp is
    // taken from the stamps, as in the reviewer's run with a stopped clock.
    const peer = { v: 1 as const, pick: 'de', at: Date.now() + 5_000, by: 'peer', seq: 1 }
    shared.set(pickKey(peer), peer)
    // A's French lands after 60 ms; A's repair (German again) only after 300 ms.
    const a = host(files, { shared, delaySet: v => (pickOf(v) === 'fr' ? 60 : pickOf(v) === 'de' ? 300 : null) })
    const b = host(files, { shared })
    await loadLocales(a.$)
    const windowA = swapWindowForTest()
    await loadLocales(b.$)
    const windowB = swapWindowForTest(windowA)
    expect(await setLanguage(a.$, 'fr')).toBe(false)
    await sleep(90)
    // A's tick starts the repair; its write is still on the way.
    await syncLanguage(a.$)
    const windowA2 = swapWindowForTest(windowB)
    // B sees the landed French, then picks Romanian.
    expect(await syncLanguage(b.$)).toBe(true)
    expect(snapshot().tag).toBe('fr')
    expect(await setLanguage(b.$, 'ro')).toBe(true)
    // The repair lands.
    await sleep(320)
    expect([...shared.keys()].filter(k => k.endsWith('.de')).length >= 2).toBe(true)
    expect(await syncLanguage(b.$)).toBe(false)
    expect(snapshot().tag).toBe('ro')
    swapWindowForTest(windowA2)
    await syncLanguage(a.$)
    expect(snapshot().tag).toBe('ro')
    swapWindowForTest()
    expect((await loadLocales(host(files, { shared }).$)).tag).toBe('ro')
  } finally {
    setI18nWaitsForTest()
    resetI18nForTest()
  }
})

test('a key list that cannot be read: a pick is refused, nothing changes, and the newer pick shows once it can be read', async () => {
  resetI18nForTest()
  try {
    let isDown = false
    const h = host({ 'fr.json': FR, 'ro.json': RO }, { keysFail: () => isDown })
    await loadLocales(h.$)
    // Another window stored French; this one has not looked yet.
    h.store.set(pickKey({ v: 1, pick: 'fr', at: Date.now() + 60_000, by: 'peer', seq: 1 }), { v: 1 })
    isDown = true
    expect(await setLanguage(h.$, 'ro')).toBe(false)
    expect(snapshot().tag).toBe('en')
    expect([...h.store.values()].some(v => pickOf(v) === 'ro')).toBe(false)
    // The tick does not take the old key for the pick while the list is down.
    expect(await syncLanguage(h.$)).toBe(false)
    isDown = false
    expect(await syncLanguage(h.$)).toBe(true)
    expect(snapshot().tag).toBe('fr')
  } finally {
    resetI18nForTest()
  }
})

test('a key list that cannot be read at load keeps the language kept across the reload, no fallback flash', async () => {
  resetI18nForTest()
  try {
    let isDown = false
    const h = host({ 'fr.json': FR }, { keysFail: () => isDown })
    await loadLocales(h.$)
    expect(await setLanguage(h.$, 'fr')).toBe(true)
    // A module reload: the in-memory state keeps the shown language.
    resetI18nForTest()
    isDown = true
    expect(await primeLanguage(h.$)).toBe(true)
    expect(snapshot().tag).toBe('fr')
    // The older settings.language says German; the store cannot be listed.
    expect((await loadLocales(h.$, { fallbackPick: 'de' })).tag).toBe('fr')
    isDown = false
    expect(await syncLanguage(h.$)).toBe(false)
    expect(snapshot().tag).toBe('fr')
  } finally {
    resetI18nForTest()
  }
})

test('a late write stamped a week ahead never gets the previous pick removed', async () => {
  resetI18nForTest()
  try {
    const shared = new Map<string, unknown>()
    const files = { 'fr.json': FR, 'de.json': DE }
    await loadLocales(host(files, { shared }).$)
    expect(await setLanguage(host(files, { shared }).$, 'de')).toBe(true)
    const german = [...shared.keys()].find(k => k.startsWith(LANGUAGE_SLOT))!
    // A window with its clock eight days ahead: its French was reported as
    // failed, landed anyway, and that window closed before repairing.
    const late = { v: 1 as const, pick: 'fr', at: Date.now() + 8 * DAY, by: 'ahead', seq: 1 }
    shared.set(pickKey(late), late)
    resetI18nForTest()
    expect((await loadLocales(host(files, { shared }).$)).tag).toBe('fr')
    await syncLanguage(host(files, { shared }).$)
    await sleep(5)
    expect(shared.has(german)).toBe(true)
  } finally {
    resetI18nForTest()
  }
})

test('stamps are bounded: a stamp near 2^53 is not a pick and never locks picks out', async () => {
  resetI18nForTest()
  try {
    const huge = 2 ** 53 + 2
    const store: Record<string, unknown> = {
      [`${LANGUAGE_SLOT}${huge}.peer.1.fr`]: { v: 1 },
      [`${LANGUAGE_SLOT}9999999999999999.peer.2.fr`]: { v: 1 },
      [`${LANGUAGE_SLOT}old`]: { v: 1, pick: 'fr', at: 2 ** 53, by: 'old', seq: 1 },
    }
    const h = host({ 'fr.json': FR, 'ro.json': RO }, { store })
    expect((await loadLocales(h.$)).tag).toBe('en')
    expect(await setLanguage(h.$, 'ro')).toBe(true)
    resetI18nForTest()
    expect((await loadLocales(h.$)).tag).toBe('ro')
  } finally {
    resetI18nForTest()
  }
})

test('a repair of a pick that cannot stand in a key name stores one that can', async () => {
  for (const [old, files, want] of [
    ['pt_BR', { 'fr.json': FR, 'pt-BR.json': PT }, 'pt-BR'],
    ['xx_YY', { 'fr.json': FR }, 'en'],
  ] as const) {
    resetI18nForTest()
    setI18nWaitsForTest({ readMs: 20 })
    try {
      const shared = new Map<string, unknown>([[LANGUAGE_KEY, old]])
      const a = host(files, { shared, delaySet: v => (pickOf(v) === 'fr' ? 60 : null) })
      await loadLocales(a.$)
      expect(await setLanguage(a.$, 'fr')).toBe(false)
      await sleep(90)
      await syncLanguage(a.$)
      expect(languageReport().isRepairDue).toBe(false)
      resetI18nForTest()
      const s = await loadLocales(host(files, { shared }).$)
      expect(s.tag).toBe(want)
    } finally {
      setI18nWaitsForTest()
      resetI18nForTest()
    }
  }
})

test('Traditional Chinese names: Japanese katakana forms, Bopomofo, and generic names with a Traditional file', () => {
  const chinese = u(0x4e2d, 0x6587)
  const chuugokugo = u(0x4e2d, 0x56fd, 0x8a9e)
  const hans: Candidate = { tag: 'zh-Hans', names: ['zh-hans', chinese, chuugokugo, 'chinese'] }
  const hant: Candidate = { tag: 'zh-Hant', names: ['zh-hant', u(0x7e41, 0x9ad4, 0x4e2d, 0x6587)] }
  const en: Candidate = { tag: 'en', names: ['en', 'english'] }
  const kana = [u(0x30de, 0x30ab, 0x30aa), u(0x30bf, 0x30a4, 0x30ef, 0x30f3), u(0x30db, 0x30f3, 0x30b3, 0x30f3), u(0x30ab, 0x30f3, 0x30c8, 0x30f3) + u(0x8a9e)]
  for (const k of kana) {
    expect(resolveIn(`${chuugokugo} (${k})`, [en, hans])).toBe(null)
    expect(resolveIn(`${chuugokugo} (${k})`, [en, hans, hant])).toBe('zh-Hant')
  }
  expect(resolveIn('zh-Bopo', [en, hans])).toBe(null)
  expect(resolveIn('zh-Bopo', [en, hans, hant])).toBe('zh-Hant')
  expect(resolveIn('Chinese (Traditional)', [en, hans, hant])).toBe('zh-Hant')
  expect(resolveIn(chinese + u(0xff08, 0x7e41, 0x9ad4, 0xff09), [en, hans, hant])).toBe('zh-Hant')
  expect(resolveIn('Chinese (Taiwan)', [en, hans, hant])).toBe('zh-Hant')
  expect(resolveIn('Chinese (Hong Kong)', [en, hans])).toBe(null)
  // Korean "Traditional".
  expect(resolveIn(u(0xc911, 0xad6d, 0xc5b4) + ' (' + u(0xc815, 0xccb4) + ')', [en, { tag: 'zh-Hans', names: [u(0xc911, 0xad6d, 0xc5b4)] }])).toBe(null)
  // Simplified as before.
  expect(resolveIn('Chinese', [en, hans, hant])).toBe('zh-Hans')
  expect(resolveIn('zh-Hans-TW', [en, hans, hant])).toBe('zh-Hans')
})

test('invisible and format characters: refused in text and names; text of only invisible marks is empty', () => {
  const en = EN as any
  const bad = [0x85, 0x80, 0x9f, 0xad, 0x061c, 0x200b, 0x200e, 0x200f, 0x2060, 0x2064, 0xfeff, 0xfff9, 0xfffb]
  for (const c of bad) expect(BAD_CHARS.test(`a${u(c)}b`)).toBe(true)
  // A tag character (U+E0041).
  expect(BAD_CHARS.test(`a${u(0xdb40, 0xdc41)}b`)).toBe(true)
  // ZWNJ and ZWJ stay: Devanagari and emoji need them.
  expect(BAD_CHARS.test(`${u(0x0915, 0x094d, 0x200d, 0x0937)}`)).toBe(false)
  expect(BAD_CHARS.test(u(0x200c))).toBe(false)
  expect(isBlank(u(0x200d, 0x200c, 0x20, 0x034f, 0xfe0f))).toBe(true)
  expect(isBlank(u(0x0915, 0x200d))).toBe(false)
  const base = { tag: 'fr', aliases: ['french', u(0x200d, 0x200c)], messages: { 'action.saveNow': 'Enregistrer' } }
  expect(validateLocale({ ...base, endonym: u(0x200d, 0x200c) }, en).file).toBe(null)
  const ok = validateLocale({ ...base, endonym: 'Fran' + u(0xe7) + 'ais' }, en)
  expect(ok.file?.aliases).toEqual(['french'])
  const blank = validateLocale({ ...base, endonym: 'Francais', messages: { 'action.saveNow': u(0x200d, 0xfe0f) } }, en)
  expect(blank.file?.messages['action.saveNow']).toBe(undefined)
  const nel = validateLocale({ ...base, endonym: 'Francais', messages: { 'action.saveNow': `Enre${u(0x85)}gistrer` } }, en)
  expect(nel.file?.messages['action.saveNow']).toBe(undefined)
  expect(validateLocale({ ...base, endonym: 'Fran' + u(0x200f) + 'cais' }, en).file).toBe(null)
  // A tag longer than any locale needs.
  expect(validateLocale({ ...base, tag: 'fr' + '-abcdefgh'.repeat(4), endonym: 'Francais' }, en).file).toBe(null)
})

test('price and free-of-charge words per language', () => {
  const cases: [string, string][] = [
    ['de', 'Kostenfrei testen'],
    ['de', 'gebührenfrei'],
    ['fr', 'Modèles gratuits'],
    ['fr', 'une option payante'],
    ['es', 'sin costes'],
    ['it', 'modelli gratuiti'],
    ['pt-BR', 'sem custos'],
    ['ro', 'modele gratuite'],
    ['ro', 'pre' + u(0x163) + 'uri'],
    ['id', 'model berbayar'],
    ['ja', u(0x7121, 0x511f)],
    ['ko', u(0xbb34, 0xc0c1)],
    ['zh-Hans', u(0x4ed8, 0x8d39)],
    ['zh-Hant', u(0x4ed8, 0x8cbb)],
    ['zh-Hant', u(0x8cec, 0x55ae)],
    ['en', 'at no charge'],
  ]
  for (const [tag, text] of cases) expect(bannedHits(tag, { k: text }).length > 0).toBe(true)
  // Plain words stay clear.
  expect(bannedHits('en', { k: 'Saved recently, 80 percent' }).length).toBe(0)
  expect(bannedHits('de', { k: 'Ein günstiger Moment' }).length > 0).toBe(true)
  expect(bannedHits('de', { k: 'Ein guter Moment' }).length).toBe(0)
})
