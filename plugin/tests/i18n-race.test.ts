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

import { fmtAge } from '../hooks/core'
import { duration, languageReport, languages, loadLocales, LANGUAGE_KEY, LANGUAGE_SLOT, LOCALES_DIR, pickKey, primeLanguage, requestLanguage, resetI18nForTest, resolveLang, setI18nWaitsForTest, setLanguage, snapshot, swapWindowForTest, syncLanguage, t, TIMERS_LINE, tokens, ts } from '../hooks/i18n/index'
import { validateLocale } from '../hooks/i18n/check'
import { after, waitAtMost } from '../hooks/i18n/timer'
import { EN } from '../hooks/i18n/en'

// Second fix round: late writes, reads that never answer, exact tags, case,
// control characters, short forms, Traditional Chinese words, CJK tokens.

const ROOT = 'C:/plug/savepoint'
const DIR = `${ROOT}/${LOCALES_DIR}`
// Code points kept out of the source as raw characters.
const u = (...c: number[]) => String.fromCharCode(...c)
const never = () => new Promise<never>(() => undefined)
const sleep = (ms: number) => new Promise(done => setTimeout(done, ms))

function file(tag: string, endonym: string, aliases: string[], m: Record<string, unknown>) {
  return JSON.stringify({ tag, endonym, aliases, messages: m })
}

// The newest pick in the store's language slots (what every window reads).
function storedPick(store: Map<string, unknown>) {
  let best: any = null
  for (const [k, v] of store) if (k.startsWith(LANGUAGE_SLOT) && v && typeof v === 'object' && (!best || (v as any).at > best.at)) best = v
  return best?.pick
}

// The pick a store write carries (a stamped record).
const pickOf = (v: unknown) => (v as any)?.pick

type Opts = { store?: Record<string, unknown>; shared?: Map<string, unknown>; entries?: unknown[]; delaySet?: (k: string, v: unknown) => number | null; listNever?: boolean; stateNever?: boolean; setNever?: boolean | ((v: unknown) => boolean); holdDelete?: () => Promise<void> }

function host(files: Record<string, string>, o: Opts = {}) {
  const store = o.shared ?? new Map<string, unknown>(Object.entries(o.store ?? {}))
  const state = new Map<string, unknown>()
  const $ = {
    plugin: { root: ROOT },
    fs: {
      list: async (p: string) => {
        if (o.listNever) return never()
        if (p !== DIR) throw new Error('ENOENT')
        return o.entries ?? Object.keys(files).map(name => ({ name, kind: 'file', size: 1, isLink: false }))
      },
      read: async (p: string) => {
        const name = p.slice(DIR.length + 1)
        if (name in files) return files[name]
        throw new Error('ENOENT')
      },
    },
    store: {
      get: async (k: string) => store.get(k),
      keys: async () => [...store.keys()],
      delete: async (k: string) => {
        if (o.holdDelete) await o.holdDelete()
        store.delete(k)
      },
      set: (k: string, v: unknown) => {
        if (o.setNever === true || (typeof o.setNever === 'function' && o.setNever(v))) return never()
        const ms = o.delaySet?.(k, v) ?? null
        if (ms === null) return Promise.resolve(void store.set(k, v))
        return sleep(ms).then(() => void store.set(k, v))
      },
    },
    settings: { read: async () => undefined },
    state: {
      get: async (r: any) => (o.stateNever ? never() : { value: state.get(r.key), version: 0 }),
      set: async (r: any, v: unknown) => (state.set(r.key, v), { isSet: true, version: 1 }),
    },
  }
  return { $, store, state }
}

const FR = file('fr', 'Français', ['french'], { 'action.saveNow': 'Enregistrer maintenant' })
const RO = file('ro', 'Română', ['romanian'], { 'action.saveNow': 'Salvează acum' })

test('a write that times out never lands later: a newer pick stays, the tick keeps it', async () => {
  resetI18nForTest()
  setI18nWaitsForTest({ readMs: 20 })
  try {
    // The French write answers after 80 ms, past both waits.
    const h = host({ 'fr.json': FR, 'ro.json': RO }, { delaySet: (_k, v) => (pickOf(v) === 'fr' ? 80 : null) })
    await loadLocales(h.$)
    expect(await setLanguage(h.$, 'fr')).toBe(false)
    expect(snapshot().tag).toBe('en')
    expect(await setLanguage(h.$, 'ro')).toBe(true)
    expect(snapshot().tag).toBe('ro')
    await sleep(120)
    // The late French write landed and was put back.
    expect(await syncLanguage(h.$)).toBe(false)
    expect(snapshot().tag).toBe('ro')
    expect(storedPick(h.store)).toBe('ro')
  } finally {
    setI18nWaitsForTest()
  }
})

test('a write that times out with no newer pick is undone: "nothing changed" holds', async () => {
  resetI18nForTest()
  setI18nWaitsForTest({ readMs: 20 })
  try {
    const h = host({ 'fr.json': FR }, { store: { [LANGUAGE_KEY]: 'auto' }, delaySet: (_k, v) => (pickOf(v) === 'fr' ? 60 : null) })
    await loadLocales(h.$)
    expect(await setLanguage(h.$, 'fr')).toBe(false)
    await sleep(100)
    expect(await syncLanguage(h.$)).toBe(false)
    expect(snapshot().tag).toBe('en')
    // The old plain key is never written; the shown pick was stored again above the late French one.
    expect(h.store.get(LANGUAGE_KEY)).toBe('auto')
    expect(storedPick(h.store)).toBe('auto')
    resetI18nForTest()
    expect((await loadLocales(h.$)).tag).toBe('en')
  } finally {
    setI18nWaitsForTest()
  }
})

test('a write slower than the read wait never holds the queue, and the next pick wins when it lands', async () => {
  resetI18nForTest()
  setI18nWaitsForTest({ readMs: 20 })
  try {
    const h = host({ 'fr.json': FR, 'ro.json': RO }, { delaySet: (_k, v) => (pickOf(v) === 'fr' ? 50 : null) })
    await loadLocales(h.$)
    const first = setLanguage(h.$, 'fr')
    const second = setLanguage(h.$, 'ro')
    expect(await first).toBe(false)
    expect(await second).toBe(true)
    await sleep(20)
    expect(storedPick(h.store)).toBe('ro')
    expect(snapshot().tag).toBe('ro')
  } finally {
    setI18nWaitsForTest()
  }
})

test('a folder listing that never answers: the load gives up, English shows, Doctor says why', async () => {
  resetI18nForTest()
  setI18nWaitsForTest({ readMs: 20 })
  try {
    const at = Date.now()
    const s = await loadLocales(host({ 'fr.json': FR }, { listNever: true }).$)
    expect(Date.now() - at < 1000).toBe(true)
    expect(s.tag).toBe('en')
    expect(languageReport().files[0]!.problems[0]!.reason).toContain('no answer')
    // The queue is free again.
    expect(await syncLanguage(host({}).$)).toBe(false)
  } finally {
    setI18nWaitsForTest()
  }
})

test('a kept-language read that never answers: prime gives up within its wait', async () => {
  resetI18nForTest()
  const at = Date.now()
  expect(await primeLanguage(host({}, { stateNever: true }).$, { waitMs: 30 })).toBe(false)
  expect(Date.now() - at < 1000).toBe(true)
})

test('the run log is set before prime; a load starts its lines afresh', async () => {
  resetI18nForTest()
  const h = host({ 'fr.json': file('fr', 'Français', [], { 'lang.auto': 'Auto' }) })
  await loadLocales(h.$)
  await setLanguage(h.$, 'fr')
  resetI18nForTest()
  const lines: string[] = []
  expect(await primeLanguage(h.$, { log: l => lines.push(l) })).toBe(true)
  t('action.saveNow')
  expect(lines.filter(l => l.startsWith('language fr:')).length).toBe(1)
  await loadLocales(h.$, { log: l => lines.push(l) })
  t('action.saveNow')
  expect(lines.filter(l => l.startsWith('language fr:')).length).toBe(2)
})

test('kept state holds only tag, endonym, plural locale and messages', async () => {
  resetI18nForTest()
  const h = host({ 'fr.json': FR })
  await loadLocales(h.$)
  await setLanguage(h.$, 'fr')
  const kept = h.state.get('language') as any
  expect(Object.keys(kept.file).sort()).toEqual(['endonym', 'messages', 'tag'])
})

test('an exact installed tag wins; the generic file beats an unrelated region; ties by tag', async () => {
  resetI18nForTest()
  const F = (tag: string) => file(tag, `French ${tag}`, [], {})
  await loadLocales(host({ 'fr.json': F('fr'), 'fr-FR.json': F('fr-FR'), 'fr-FR-posix.json': F('fr-FR-posix') }).$)
  expect(resolveLang('fr')).toBe('fr')
  expect(resolveLang('fr-CA')).toBe('fr')
  expect(resolveLang('fr-FR')).toBe('fr-FR')
  expect(resolveLang('fr_FR.UTF-8')).toBe('fr-FR')
  expect(resolveLang('fr-FR-posix')).toBe('fr-FR-posix')
  // A script-tagged file is reachable from the bare language; ties go by tag, not by file order.
  resetI18nForTest()
  const S = (tag: string) => file(tag, `Srpski ${tag}`, [], {})
  const entries = ['sr-Latn.json', 'sr-Cyrl.json'].map(name => ({ name, kind: 'file', size: 1, isLink: false }))
  await loadLocales(host({ 'sr-Latn.json': S('sr-Latn'), 'sr-Cyrl.json': S('sr-Cyrl') }, { entries }).$)
  expect(resolveLang('sr')).toBe('sr-Cyrl')
  expect(resolveLang('sr-Latn')).toBe('sr-Latn')
  expect(resolveLang('sr-Latn-RS')).toBe('sr-Latn')
})

test('a pick is found whatever its case and kept as the loaded tag', async () => {
  resetI18nForTest()
  const PT = file('pt-BR', 'Português (Brasil)', ['portuguese'], {})
  const h = host({ 'pt-BR.json': PT }, { store: { [LANGUAGE_KEY]: 'pt-br' } })
  const s = await loadLocales(h.$)
  expect([s.tag, s.pick, s.source]).toEqual(['pt-BR', 'pt-BR', 'pick'])
  expect(await setLanguage(h.$, 'PT-BR')).toBe(true)
  expect(storedPick(h.store)).toBe('pt-BR')
})

test('control characters: a bad endonym drops the file, a bad message drops to English', async () => {
  const v = (o: any) => validateLocale(o, EN as any)
  expect(v({ tag: 'fr', endonym: `Fran${u(7)}ais`, messages: {} }).file).toBe(null)
  expect(v({ tag: 'fr', endonym: `Fran${u(10)}ais`, messages: {} }).file).toBe(null)
  expect(v({ tag: 'fr', endonym: `Fran${u(0xd800)}ais`, messages: {} }).file).toBe(null)
  const r = v({ tag: 'fr', endonym: 'Français', aliases: [`fr${u(1)}`], messages: { 'action.saveNow': `Enregistrer${u(1)}`, 'lang.auto': `A${u(0xfffe)}` } })
  expect(r.file!.messages['action.saveNow']).toBe(undefined)
  expect(r.file!.messages['lang.auto']).toBe(undefined)
  expect(r.file!.aliases).toEqual([])
  resetI18nForTest()
  const h = host({ 'fr.json': JSON.stringify({ tag: 'fr', endonym: 'Français', aliases: [], messages: { 'action.saveNow': `X${u(2)}` } }) })
  await loadLocales(h.$)
  await setLanguage(h.$, 'fr')
  expect(t('action.saveNow')).toBe('Save now')
})

test('short forms keep every placeholder, in plurals and plain text', () => {
  const drops = (m: Record<string, unknown>) => validateLocale({ tag: 'ro', endonym: 'x', messages: m }, EN as any).problems.filter(p => p.drop).map(p => p.reason)
  expect(drops({ 'drawer.saves.metaAll': { plural: 'n', one: 'la {size} {n}', few: { full: 'la {size} {n}', short: '{n}' }, other: 'la {size} {n}' } })).toEqual(['branch "few" short form leaves out {size}'])
  expect(drops({ 'band.fact.changes': { plural: 'n', one: '{n} x', few: '{n} x', other: '{n} x', over: { full: '{max}+ x', short: '+' } } })).toEqual(['branch "over" short form leaves out {max}'])
  expect(drops({ 'dur.hours': { plural: 'h', one: '{h}h{mm}', few: '{h}h{mm}', other: { full: '{h} h {mm}', short: '{h}h' } } })).toEqual(['branch "other" short form leaves out {mm}'])
})

test('Traditional Chinese words never reach Simplified; a Traditional file takes them', async () => {
  resetI18nForTest()
  const ZH = file('zh-Hans', '简体中文', ['chinese', '中文', 'chinois'], {})
  await loadLocales(host({ 'zh-Hans.json': ZH }).$)
  const words = ['zh-min-nan', 'Chinese (guoyu)', 'Chinese (TW)', 'chinese_hk', 'Chinese, mo', 'bahasa Tionghoa tradisional', '중국어 번체', '중국어(대만)', '중국어 (홍콩)', '마카오 중국어', '廣東話', '广东话', 'TRADITIONNEL']
  for (const s of words) expect([s, resolveLang(s)]).toEqual([s, null])
  expect(resolveLang('chinese')).toBe('zh-Hans')
  resetI18nForTest()
  await loadLocales(host({ 'zh-Hans.json': ZH, 'zh-Hant.json': file('zh-Hant', '繁體中文', [], {}) }).$)
  expect(resolveLang('zh-min-nan')).toBe('zh-Hant')
  expect(resolveLang('zh-TW')).toBe('zh-Hant')
})

test('English names: 英文 finds English', () => {
  resetI18nForTest()
  expect(resolveLang('英文')).toBe('en')
})

test('tokens: Japanese and Chinese keep their own digits below ten thousand', async () => {
  resetI18nForTest()
  const h = host({ 'ja.json': file('ja', '日本語', [], {}), 'zh-Hans.json': file('zh-Hans', '简体中文', [], {}), 'de.json': file('de', 'Deutsch', [], {}) })
  await loadLocales(h.$)
  for (const tag of ['ja', 'zh-Hans']) {
    await setLanguage(h.$, tag)
    expect([tag, tokens(1234)]).toEqual([tag, '1234'])
    expect(/k/i.test(tokens(9999))).toBe(false)
    expect(tokens(12_500)).toContain('万')
  }
  await setLanguage(h.$, 'de')
  expect(/^1\s?[kK]/.test(tokens(1234).replace(/\s/g, ' '))).toBe(true)
})

test('duration: English exactly as the band shows ages; units come from the catalog', async () => {
  resetI18nForTest()
  for (const ms of [0, 999, 45_000, 60_000, 12 * 60_000 + 5_000, 3_600_000, 3_900_000, 26 * 3_600_000]) expect([ms, duration(ms)]).toEqual([ms, fmtAge(ms)])
  const h = host({ 'fr.json': file('fr', 'Français', [], { 'dur.minutes': { plural: 'n', one: '{n} min', many: '{n} min', other: '{n} min' } }) })
  await loadLocales(h.$)
  await setLanguage(h.$, 'fr')
  expect(duration(12 * 60_000)).toBe('12 min')
  expect(ts('action.saveNow')).toBe('Save')
  expect(languages().map(l => l.tag)).toEqual(['en', 'fr'])
})

// ---- fix round 3: stamped slots, two windows, press budget, failed load ----

test('two windows, one store: a late write never displaces a newer pick in either window', async () => {
  resetI18nForTest()
  setI18nWaitsForTest({ readMs: 20 })
  try {
    const shared = new Map<string, unknown>()
    const files = { 'fr.json': FR, 'ro.json': RO }
    // Window A's French write answers after 200 ms, past both of A's waits.
    const a = host(files, { shared, delaySet: (_k, v) => (pickOf(v) === 'fr' ? 200 : null) })
    const b = host(files, { shared })
    await loadLocales(a.$)
    expect(await setLanguage(a.$, 'fr')).toBe(false)
    // A's queue lets go after its late wait; then window B picks Romanian.
    await sleep(40)
    const windowA = swapWindowForTest()
    await loadLocales(b.$)
    expect(await setLanguage(b.$, 'ro')).toBe(true)
    const windowB = swapWindowForTest(windowA)
    // A's French lands under its own key; A stores the newest pick (B's) again above it.
    await sleep(240)
    expect(languageReport().isRepairDue).toBe(false)
    expect(storedPick(shared)).toBe('ro')
    // A picks up B's newer pick, never its own late one.
    expect(await syncLanguage(a.$)).toBe(true)
    expect(snapshot().tag).toBe('ro')
    // B never moved off its pick.
    swapWindowForTest(windowB)
    expect(await syncLanguage(b.$)).toBe(false)
    expect(snapshot().tag).toBe('ro')
    expect(storedPick(shared)).toBe('ro')
  } finally {
    setI18nWaitsForTest()
    resetI18nForTest()
  }
})

test('two windows: a superseded write landing late in its own slot is ignored by the newer window', async () => {
  resetI18nForTest()
  setI18nWaitsForTest({ readMs: 20 })
  try {
    const shared = new Map<string, unknown>()
    const files = { 'fr.json': FR, 'ro.json': RO }
    const b = host(files, { shared })
    await loadLocales(b.$)
    expect(await setLanguage(b.$, 'ro')).toBe(true)
    const windowB = swapWindowForTest()
    // A stale record lands in a third window's slot, stamped before B's pick.
    shared.set(`${LANGUAGE_SLOT}stale`, { v: 1, pick: 'fr', at: 1, by: 'stale', seq: 1 })
    swapWindowForTest(windowB)
    expect(await syncLanguage(b.$)).toBe(false)
    expect(snapshot().tag).toBe('ro')
  } finally {
    setI18nWaitsForTest()
    resetI18nForTest()
  }
})

test('one window: a late write that lands after a newer pick is put back to the newer pick', async () => {
  resetI18nForTest()
  setI18nWaitsForTest({ readMs: 20 })
  try {
    const DE = file('de', 'Deutsch', ['german'], {})
    const h = host({ 'fr.json': FR, 'ro.json': RO, 'de.json': DE }, { delaySet: (_k, v) => (pickOf(v) === 'fr' ? 80 : null) })
    await loadLocales(h.$)
    expect(await setLanguage(h.$, 'ro')).toBe(true)
    expect(await setLanguage(h.$, 'fr')).toBe(false)
    expect(await setLanguage(h.$, 'de')).toBe(true)
    await sleep(140)
    expect(await syncLanguage(h.$)).toBe(false)
    expect(snapshot().tag).toBe('de')
    expect(storedPick(h.store)).toBe('de')
    expect(languageReport().isRepairDue).toBe(false)
  } finally {
    setI18nWaitsForTest()
  }
})

test('the old plain-string pick is still read, and a stamped pick wins over it', async () => {
  resetI18nForTest()
  const h = host({ 'fr.json': FR, 'ro.json': RO }, { store: { [LANGUAGE_KEY]: 'ro' } })
  expect((await loadLocales(h.$)).tag).toBe('ro')
  expect(await setLanguage(h.$, 'fr')).toBe(true)
  resetI18nForTest()
  expect((await loadLocales(h.$)).tag).toBe('fr')
  expect(h.store.get(LANGUAGE_KEY)).toBe('ro')
})

test('a press answers at once: requestLanguage queues the switch, or refuses an unknown pick', async () => {
  resetI18nForTest()
  setI18nWaitsForTest({ readMs: 20 })
  try {
    const h = host({ 'fr.json': FR }, { setNever: true })
    await loadLocales(h.$)
    let heard: boolean | null = null
    const at = Date.now()
    expect(requestLanguage(h.$, 'fr', isSet => (heard = isSet))).toBe('pending')
    expect(Date.now() - at < 50).toBe(true)
    expect(requestLanguage(h.$, 'xx')).toBe('refused')
    await sleep(120)
    expect(heard).toBe(false)
    expect(snapshot().tag).toBe('en')
    expect(requestLanguage(host({ 'fr.json': FR }).$, 'fr', isSet => (heard = isSet))).toBe('pending')
    await sleep(20)
    expect(heard).toBe(true)
    expect(snapshot().tag).toBe('fr')
  } finally {
    setI18nWaitsForTest()
  }
})

test('a load that fails answers with the snapshot that holds then, not the one when it was queued', async () => {
  resetI18nForTest()
  const h = host({ 'fr.json': FR })
  await loadLocales(h.$)
  const broken = { get name(): string {
    throw new Error('broken listing')
  } }
  const switching = setLanguage(h.$, 'fr')
  const loading = loadLocales(host({ 'fr.json': FR }, { entries: [broken] }).$)
  expect(await switching).toBe(true)
  expect((await loading).tag).toBe('fr')
})

test('the timer line says whether setTimeout exists', () => {
  expect(TIMERS_LINE.startsWith('timers: setTimeout ')).toBe(true)
})

test('Chinese: every part decides the script before a Chinese alias may match', async () => {
  resetI18nForTest()
  const ZH = file('zh-Hans', '简体中文', ['chinese', '中文', 'chinois', 'chino', 'chinesisch'], {})
  await loadLocales(host({ 'zh-Hans.json': ZH }).$)
  const traditional = ['Chinese (yue)', '中文 (zh-yue)', 'Chinese (hak)', 'zh-hakka', 'zh-min', 'zh-lzh', 'Chinese (lzh)', 'yue', 'Chinois (cantonais)', 'Chino (cantonés)', 'Chinesisch (Kantonesisch)', 'Chinese (Hokkien)', 'Chinese (Hakka)', '中文（客家话）', '중국어 (광둥어)']
  for (const s of traditional) expect([s, resolveLang(s)]).toEqual([s, null])
  // A code that names its script wins over the region.
  expect(resolveLang('zh-Hans-TW')).toBe('zh-Hans')
  expect(resolveLang('Chinese (zh-Hans-HK)')).toBe('zh-Hans')
  expect(resolveLang('chinese')).toBe('zh-Hans')
  expect(resolveLang('zh-CN')).toBe('zh-Hans')
  resetI18nForTest()
  await loadLocales(host({ 'zh-Hans.json': ZH, 'zh-Hant.json': file('zh-Hant', '繁體中文', [], {}) }).$)
  expect(resolveLang('Chinese (yue)')).toBe('zh-Hant')
  expect(resolveLang('zh-hakka')).toBe('zh-Hant')
})

test("an alias never takes another language's code", async () => {
  resetI18nForTest()
  await loadLocales(host({ 'fr.json': file('fr', 'Français', ['french', 'de'], {}) }).$)
  expect(resolveLang('de')).toBe(null)
  expect(resolveLang('french')).toBe('fr')
})

// ---- fix round 4: one key per pick, repairs that store, no deletes that race ----

const DAY = 24 * 60 * 60 * 1000
const DE = file('de', 'Deutsch', ['german'], {})

test('one window: a late repair never erases a later pick', async () => {
  resetI18nForTest()
  setI18nWaitsForTest({ readMs: 20 })
  try {
    // French lands after 60 ms; the repair that stores Auto again lands after 300 ms.
    const h = host({ 'fr.json': FR, 'ro.json': RO }, { delaySet: (_k, v) => (pickOf(v) === 'fr' ? 60 : pickOf(v) === 'auto' ? 300 : null) })
    await loadLocales(h.$)
    expect(await setLanguage(h.$, 'fr')).toBe(false)
    await sleep(110)
    expect(await setLanguage(h.$, 'ro')).toBe(true)
    await sleep(320)
    expect(await syncLanguage(h.$)).toBe(false)
    expect(snapshot().tag).toBe('ro')
    resetI18nForTest()
    expect((await loadLocales(h.$)).tag).toBe('ro')
  } finally {
    setI18nWaitsForTest()
    resetI18nForTest()
  }
})

test('two windows: a peer that took a failed pick comes back once it is repaired', async () => {
  resetI18nForTest()
  setI18nWaitsForTest({ readMs: 20 })
  try {
    const shared = new Map<string, unknown>()
    const files = { 'fr.json': FR, 'de.json': DE }
    // A's French lands after 60 ms; A's repair (German, B's pick) after 200 ms.
    const a = host(files, { shared, delaySet: (_k, v) => (pickOf(v) === 'fr' ? 60 : pickOf(v) === 'de' ? 200 : null) })
    const b = host(files, { shared })
    await loadLocales(b.$)
    expect(await setLanguage(b.$, 'de')).toBe(true)
    const windowB = swapWindowForTest()
    await loadLocales(a.$)
    expect(snapshot().tag).toBe('de')
    expect(await setLanguage(a.$, 'fr')).toBe(false)
    // French has landed; A's repair is on its way.
    await sleep(90)
    const windowA = swapWindowForTest(windowB)
    expect(await syncLanguage(b.$)).toBe(true)
    expect(snapshot().tag).toBe('fr')
    const windowB2 = swapWindowForTest(windowA)
    await sleep(230)
    expect(languageReport().isRepairDue).toBe(false)
    const windowA2 = swapWindowForTest(windowB2)
    expect(await syncLanguage(b.$)).toBe(true)
    expect(snapshot().tag).toBe('de')
    swapWindowForTest(windowA2)
    await syncLanguage(a.$)
    expect(snapshot().tag).toBe('de')
    swapWindowForTest()
    expect((await loadLocales(b.$)).tag).toBe('de')
  } finally {
    setI18nWaitsForTest()
    resetI18nForTest()
  }
})

test('cleanup of an old pick never erases a newer pick of its owner', async () => {
  resetI18nForTest()
  setI18nWaitsForTest({ readMs: 20 })
  let release: () => void = () => undefined
  const gate = new Promise<void>(done => (release = done))
  try {
    const shared = new Map<string, unknown>()
    const files = { 'fr.json': FR, 'ro.json': RO, 'de.json': DE }
    const a = host(files, { shared })
    // B's deletes wait until released.
    const b = host(files, { shared, holdDelete: () => gate })
    // A picked French eight days ago and is still open: its key, stamped then.
    await loadLocales(a.$)
    expect(await setLanguage(a.$, 'fr')).toBe(true)
    const [key, rec] = [...shared].find(([k]) => k.startsWith(LANGUAGE_SLOT)) as [string, any]
    shared.delete(key)
    const aged = { ...rec, at: rec.at - 8 * DAY }
    shared.set(pickKey(aged), aged)
    const windowA = swapWindowForTest()
    await loadLocales(b.$)
    expect(await setLanguage(b.$, 'de')).toBe(true)
    // B's tick finds A's French old and starts removing it.
    await syncLanguage(b.$)
    const windowB = swapWindowForTest(windowA)
    expect(await setLanguage(a.$, 'ro')).toBe(true)
    swapWindowForTest(windowB)
    release()
    await sleep(10)
    swapWindowForTest()
    expect((await loadLocales(b.$)).tag).toBe('ro')
    // Only the old French key went.
    expect([...shared.values()].some(v => pickOf(v) === 'fr')).toBe(false)
  } finally {
    release()
    setI18nWaitsForTest()
    resetI18nForTest()
  }
})

test('the newest pick wins however many windows stored one', async () => {
  const shared = new Map<string, unknown>()
  const files = { 'fr.json': FR, 'de.json': DE }
  for (let i = 0; i < 70; i++) {
    resetI18nForTest()
    await loadLocales(host(files, { shared }).$)
    expect(await setLanguage(host(files, { shared }).$, i === 69 ? 'de' : i % 2 ? 'fr' : 'de')).toBe(true)
    if (i === 68) expect(await setLanguage(host(files, { shared }).$, 'fr')).toBe(true)
  }
  resetI18nForTest()
  expect((await loadLocales(host(files, { shared }).$)).tag).toBe('de')
  resetI18nForTest()
})

test('a clock behind a peer: a successful pick still outranks the peer and is never undone', async () => {
  resetI18nForTest()
  const h = host({ 'fr.json': FR, 'ro.json': RO })
  await loadLocales(h.$)
  // A peer stored French stamped an hour ahead of this clock; this window has not looked yet.
  h.store.set(pickKey({ v: 1, pick: 'fr', at: Date.now() + 3_600_000, by: 'peer', seq: 1 }), { v: 1 })
  expect(await setLanguage(h.$, 'ro')).toBe(true)
  expect(await syncLanguage(h.$)).toBe(false)
  expect(snapshot().tag).toBe('ro')
  resetI18nForTest()
  expect((await loadLocales(h.$)).tag).toBe('ro')
})

test('a write with no answer never holds the queue: the next pick answers at once', async () => {
  resetI18nForTest()
  setI18nWaitsForTest({ readMs: 20 })
  try {
    const h = host({ 'fr.json': FR, 'ro.json': RO }, { setNever: v => pickOf(v) === 'fr' })
    await loadLocales(h.$)
    const at = Date.now()
    expect(await setLanguage(h.$, 'fr')).toBe(false)
    expect(await setLanguage(h.$, 'ro')).toBe(true)
    expect(Date.now() - at < 500).toBe(true)
    expect(snapshot().tag).toBe('ro')
  } finally {
    setI18nWaitsForTest()
    resetI18nForTest()
  }
})

test('old picks go: a closed window after a week, this window at once; the newest stays', async () => {
  resetI18nForTest()
  const old = pickKey({ v: 1, pick: 'fr', at: Date.now() - 8 * DAY, by: 'closed', seq: 1 })
  const recent = pickKey({ v: 1, pick: 'fr', at: Date.now() - DAY, by: 'other', seq: 1 })
  const h = host({ 'fr.json': FR, 'ro.json': RO }, { store: { [old]: { v: 1, pick: 'fr', at: Date.now() - 8 * DAY, by: 'closed', seq: 1 }, [recent]: { v: 1, pick: 'fr', at: Date.now() - DAY, by: 'other', seq: 1 } } })
  await loadLocales(h.$)
  expect(snapshot().tag).toBe('fr')
  expect(await setLanguage(h.$, 'ro')).toBe(true)
  expect(await setLanguage(h.$, 'fr')).toBe(true)
  await syncLanguage(h.$)
  await sleep(5)
  const keys = [...h.store.keys()]
  expect(keys.includes(old)).toBe(false)
  expect(keys.includes(recent)).toBe(true)
  // One key of this window: its newest pick.
  expect(keys.filter(k => k.startsWith(LANGUAGE_SLOT) && k !== recent).length).toBe(1)
  expect(storedPick(h.store)).toBe('fr')
})

test('the $.clock.after fallback runs when setTimeout is missing', async () => {
  const g = globalThis as any
  const st = g.setTimeout
  const ct = g.clearTimeout
  let asked = 0
  let cancels = 0
  const $ = { clock: { after: (ms: number, fn: () => void) => (asked++, st(fn, ms), { cancel: () => void cancels++ }) } }
  let fired = false
  let waited: Promise<void> = Promise.resolve()
  let stop: () => void = () => undefined
  g.setTimeout = undefined
  g.clearTimeout = undefined
  try {
    stop = after($, 10, () => (fired = true))
    waited = waitAtMost($, never(), 10)
  } finally {
    g.setTimeout = st
    g.clearTimeout = ct
  }
  await waited
  await sleep(20)
  expect(fired).toBe(true)
  expect(asked).toBe(2)
  stop()
  expect(cancels > 0).toBe(true)
  // A host clock that refuses: no deadline, and no throw.
  g.setTimeout = undefined
  try {
    expect(typeof after({ clock: { after: () => { throw new Error('refused') } } }, 10, () => undefined)).toBe('function')
  } finally {
    g.setTimeout = st
  }
})

test('Taiwanese, Macanese and a Taiwan romanization never reach Simplified; zh-Hans-TW, zh-Latn and Gan as before', async () => {
  resetI18nForTest()
  const ZH = file('zh-Hans', '简体中文', ['chinese', '中文'], {})
  await loadLocales(host({ 'zh-Hans.json': ZH }).$)
  for (const s of ['中文 (台語)', '中文 (臺語)', '中文（台語）', 'Chinese (臺語)', 'Chinese (Macanese)', 'Chinese (zh-Latn-TW)', 'zh-Latn-TW']) expect([s, resolveLang(s)]).toEqual([s, null])
  expect(resolveLang('zh-Hans-TW')).toBe('zh-Hans')
  expect(resolveLang('zh-Latn')).toBe('zh-Hans')
  resetI18nForTest()
  await loadLocales(host({ 'zh-Hans.json': ZH, 'zh-Hant.json': file('zh-Hant', '繁體中文', [], {}) }).$)
  expect(resolveLang('Chinese (zh-Latn-TW)')).toBe('zh-Hant')
})

test('Gan resolves to Simplified, never to a Traditional file', async () => {
  resetI18nForTest()
  const ZH = file('zh-Hans', '简体中文', ['chinese', '中文'], {})
  const HANT = file('zh-Hant', '繁體中文', ['traditional chinese'], {})
  await loadLocales(host({ 'zh-Hans.json': ZH, 'zh-Hant.json': HANT }).$)
  for (const s of ['gan', 'zh-gan', 'Chinese (gan)', 'gan-CN', 'zh-gan-CN']) expect([s, resolveLang(s)]).toEqual([s, 'zh-Hans'])
  // Cantonese and Hakka stay Traditional.
  for (const s of ['yue', 'zh-hak']) expect([s, resolveLang(s)]).toEqual([s, 'zh-Hant'])
})
