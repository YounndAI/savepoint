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

import { clock, count, hasLanguage, langKey, languageReport, languages, list, loadLocales, LANGUAGE_KEY, LANGUAGE_SLOT, LOCALES_DIR, percent, ref, resetI18nForTest, resolveLang, setLanguage, snapshot, syncLanguage, t, tokens, tr, ts } from '../hooks/i18n/index'
import { pluralCategories, validateLocale } from '../hooks/i18n/check'
import { bannedHits, checkKeyUses, findKeyUses, PRICE_WORDS } from '../hooks/i18n/guards'
import { EN, EN_META } from '../hooks/i18n/en'

const ROOT = 'C:/plug/savepoint'
const DIR = `${ROOT}/${LOCALES_DIR}`

// The newest pick in the store's language slots (what every window reads).
function storedPick(store: Map<string, unknown>) {
  let best: any = null
  for (const [k, v] of store) if (k.startsWith(LANGUAGE_SLOT) && v && typeof v === 'object' && (!best || (v as any).at > best.at)) best = v
  return best?.pick
}

// A plural with every category the language's rules choose.
function plural(tag: string, arg: string, word: (c: string) => string, over?: string) {
  const o: any = { plural: arg }
  for (const c of pluralCategories(tag)) o[c] = word(c)
  if (over !== undefined) o.over = over
  return o
}

function file(tag: string, endonym: string, aliases: string[], m: Record<string, unknown>) {
  return JSON.stringify({ tag, endonym, aliases, messages: m })
}

const FR = file('fr', 'Français', ['french', 'français'], {
  'lang.auto': 'Auto',
  'sep.facts': ' · ',
  'action.saveNow': { full: 'Enregistrer maintenant', short: 'Enregistrer' },
  'drawer.saves.metaAll': plural('fr', 'n', c => (c === 'one' ? 'Enregistré à {size} · {n} ligne' : 'Enregistré à {size} · {n} lignes')),
  'band.fact.changes': plural('fr', 'n', c => (c === 'one' ? '{n} modification' : '{n} modifications'), '{max}+ modifications'),
})
const RO = file('ro', 'Română', ['romanian', 'romana'], {
  'lang.auto': 'Auto',
  'sep.facts': ' · ',
  'action.saveNow': 'Salvează acum',
  'drawer.saves.metaAll': plural('ro', 'n', c => (c === 'one' ? 'Salvat la {size} · {n} rând' : c === 'few' ? 'Salvat la {size} · {n} rânduri' : 'Salvat la {size} · {n} de rânduri')),
  'band.fact.changes': plural('ro', 'n', c => (c === 'one' ? '{n} schimbare' : c === 'few' ? '{n} schimbări' : '{n} de schimbări'), '{max}+ schimbări'),
})
// Japanese with one key left out: that key shows in English.
const JA = file('ja', '日本語', ['japanese', 'nihongo'], {
  'lang.auto': '自動',
  'sep.facts': '・',
  'action.saveNow': { full: '今すぐ保存', short: '保存' },
  'band.fact.changes': plural('ja', 'n', () => '変更 {n} 件', '{max}+ 件の変更'),
})

type Host = { $: any; store: Map<string, unknown>; state: Map<string, unknown>; files: Record<string, string>; failSet: string[]; claude: { language?: string } }

function host(files: Record<string, string> = {}, opts: { claude?: string; store?: Record<string, unknown>; noDir?: boolean; names?: string[]; state?: Map<string, unknown> } = {}): Host {
  const state = opts.state ?? new Map<string, unknown>()
  const store = new Map<string, unknown>(Object.entries(opts.store ?? {}))
  const failSet: string[] = []
  const claude: { language?: string } = opts.claude === undefined ? {} : { language: opts.claude }
  const $ = {
    plugin: { root: ROOT + '/' },
    fs: {
      list: async (p: string) => {
        if (p !== DIR || opts.noDir) throw new Error(`fs.list ${p} failed: ENOENT`)
        return (opts.names ?? Object.keys(files)).map(name => ({ name, kind: 'file', size: 1, mtimeMs: 0, isLink: false }))
      },
      read: async (p: string) => {
        const name = p.slice(DIR.length + 1)
        if (p.startsWith(DIR + '/') && name in files) return files[name]
        throw new Error('ENOENT')
      },
    },
    store: {
      get: async (k: string) => store.get(k),
      keys: async () => [...store.keys()],
      delete: async (k: string) => void store.delete(k),
      set: async (k: string, v: unknown) => {
        const i = failSet.findIndex(p => k.startsWith(p))
        if (i >= 0) {
          failSet.splice(i, 1)
          throw new Error('store refused')
        }
        store.set(k, v)
      },
    },
    settings: { read: async (a: any) => (a?.key === 'language' ? claude.language : { ...claude }) },
    state: {
      get: async (r: any) => ({ value: state.get(r.key), version: 0 }),
      set: async (r: any, v: unknown) => (state.set(r.key, v), { isSet: true, version: 1 }),
    },
  }
  return { $, store, state, files, failSet, claude }
}

const ALL = { 'fr.json': FR, 'ro.json': RO, 'ja.json': JA }

test('English renders with no language files, the folder missing included', async () => {
  resetI18nForTest()
  const h = host({}, { noDir: true })
  const s = await loadLocales(h.$)
  expect(s.tag).toBe('en')
  expect(s.source).toBe('default')
  expect(languages()).toEqual([{ tag: 'en', endonym: 'English' }])
  expect(t('action.saveNow')).toBe('Save now')
  expect(ts('action.saveNow')).toBe('Save')
  expect(t('lang.auto')).toBe('Auto')
  expect(languageReport().files).toEqual([])
})

test('English plurals and the capped count', async () => {
  resetI18nForTest()
  expect(t('drawer.saves.metaAll', { n: 1, size: '12:04' })).toBe('1 save · 12:04')
  expect(t('drawer.saves.metaAll', { n: 31, size: '12:04' })).toBe('31 saves · 12:04')
  expect(t('band.fact.changes', { n: 0 })).toBe('0 changes')
  expect(t('band.fact.changes', { n: 99 })).toBe('99 changes')
  expect(t('band.fact.changes', { n: 140 })).toBe('99+ changes')
  expect(t('band.fact.changes', { n: 1 })).toBe('1 change')
  // English numbers stay ungrouped, as before.
  expect(t('drawer.saves.metaAll', { n: 1234, size: '12:04' })).toBe('1234 saves · 12:04')
})

test('locale discovery: every .json in the folder, nothing else', async () => {
  resetI18nForTest()
  const h = host({ ...ALL, 'notes.txt': 'x' })
  await loadLocales(h.$)
  expect(languages().map(l => l.tag)).toEqual(['en', 'fr', 'ja', 'ro'])
  expect(languages().find(l => l.tag === 'ja')!.endonym).toBe('日本語')
  expect(hasLanguage('ro')).toBe(true)
  expect(hasLanguage('de')).toBe(false)
})

test('a 13th language is one file: it appears, activates and persists', async () => {
  resetI18nForTest()
  const NL = file('nl', 'Nederlands', ['dutch'], { 'lang.auto': 'Automatisch', 'action.saveNow': { full: 'Nu opslaan', short: 'Opslaan' } })
  const h = host({ ...ALL, 'nl.json': NL })
  await loadLocales(h.$)
  expect(languages().map(l => l.tag)).toContain('nl')
  expect(await setLanguage(h.$, 'nl')).toBe(true)
  expect(t('action.saveNow')).toBe('Nu opslaan')
  expect(storedPick(h.store)).toBe('nl')
  // A module reload: fresh state, same store and files.
  resetI18nForTest()
  const s = await loadLocales(h.$)
  expect(s.tag).toBe('nl')
  expect(s.source).toBe('pick')
  expect(resolveLang('dutch')).toBe('nl')
})

test('a missing key falls back to English with English plural rules, logged once', async () => {
  resetI18nForTest()
  const lines: string[] = []
  const h = host(ALL)
  await loadLocales(h.$, { log: l => lines.push(l) })
  await setLanguage(h.$, 'ja')
  expect(t('action.saveNow')).toBe('今すぐ保存')
  expect(ts('action.saveNow')).toBe('保存')
  expect(t('drawer.saves.metaAll', { n: 1, size: '12:04' })).toBe('1 save · 12:04')
  expect(t('drawer.saves.metaAll', { n: 2, size: '12:04' })).toBe('2 saves · 12:04')
  expect(lines.filter(l => l.includes('drawer.saves.metaAll') && l.includes('English shown')).length).toBe(1)
  // Japanese has one plural category.
  expect(t('band.fact.changes', { n: 1 })).toBe('変更 1 件')
  expect(t('band.fact.changes', { n: 500 })).toBe('99+ 件の変更')
})

test('a missing short form uses the same language full form', async () => {
  resetI18nForTest()
  const h = host(ALL)
  await loadLocales(h.$)
  await setLanguage(h.$, 'ro')
  expect(ts('action.saveNow')).toBe('Salvează acum')
})

test('plural categories pick per language: Romanian few, French one for 0', async () => {
  resetI18nForTest()
  const h = host(ALL)
  await loadLocales(h.$)
  await setLanguage(h.$, 'ro')
  expect(t('band.fact.changes', { n: 1 })).toBe('1 schimbare')
  expect(t('band.fact.changes', { n: 2 })).toBe('2 schimbări')
  expect(t('band.fact.changes', { n: 20 })).toBe('20 de schimbări')
  expect(t('band.fact.changes', { n: 120 })).toBe('99+ schimbări')
  await setLanguage(h.$, 'fr')
  expect(t('band.fact.changes', { n: 0 })).toBe('0 modification')
  expect(t('band.fact.changes', { n: 2 })).toBe('2 modifications')
})

test('resolveLang maps names and codes, never Traditional to Simplified', async () => {
  resetI18nForTest()
  const ZH = file('zh-Hans', '简体中文', ['chinese', 'simplified chinese', '中文'], { 'lang.auto': '自动' })
  const PT = file('pt-BR', 'Português (Brasil)', ['portuguese', 'brazilian portuguese'], { 'lang.auto': 'Automático' })
  const ID = file('id', 'Bahasa Indonesia', ['indonesian'], { 'lang.auto': 'Otomatis' })
  await loadLocales(host({ ...ALL, 'zh-Hans.json': ZH, 'pt-BR.json': PT, 'id.json': ID }).$)
  const table: [string, string | null][] = [
    ['japanese', 'ja'], ['Japanese', 'ja'], ['日本語', 'ja'], ['ja', 'ja'], ['ja-JP', 'ja'], ['ja_JP.UTF-8', 'ja'],
    ['french', 'fr'], ['Français', 'fr'], ['francais', 'fr'], ['fr-CA', 'fr'],
    ['romanian', 'ro'], ['Română', 'ro'], ['ro-RO', 'ro'],
    ['zh', 'zh-Hans'], ['zh-CN', 'zh-Hans'], ['zh-SG', 'zh-Hans'], ['zh-Hans-CN', 'zh-Hans'], ['chinese', 'zh-Hans'],
    ['zh-TW', null], ['zh-HK', null], ['zh-MO', null], ['zh-Hant', null], ['zh-Hant-TW', null], ['traditional chinese', null], ['Chinese (Traditional)', null], ['繁體中文', null],
    ['pt', 'pt-BR'], ['pt-PT', 'pt-BR'], ['pt_BR', 'pt-BR'], ['portuguese', 'pt-BR'],
    ['in', 'id'], ['id-ID', 'id'], ['indonesian', 'id'],
    ['english', 'en'], ['en-US', 'en'], ['English', 'en'],
    ['german', null], ['de-DE', null], ['klingon', null], ['', null], ['C', null], ['POSIX', null], ['auto', null],
  ]
  for (const [input, want] of table) expect([input, resolveLang(input)]).toEqual([input, want])
  expect(resolveLang(undefined)).toBe(null)
  expect(resolveLang(42)).toBe(null)
})

test('Auto follows Claude Code language setting, else English; a pick overrides', async () => {
  resetI18nForTest()
  const h = host(ALL, { claude: 'japanese' })
  let s = await loadLocales(h.$)
  expect([s.tag, s.pick, s.source]).toEqual(['ja', 'auto', 'claude'])
  expect(t('lang.auto')).toBe('自動')
  await setLanguage(h.$, 'fr')
  s = snapshot()
  expect([s.tag, s.pick, s.source]).toEqual(['fr', 'fr', 'pick'])
  // Traditional Chinese in Claude Code: English, not Simplified.
  resetI18nForTest()
  s = await loadLocales(host(ALL, { claude: 'zh-TW' }).$)
  expect([s.tag, s.source]).toEqual(['en', 'default'])
  // A pick with no file acts as Auto: English with no Claude setting, and
  // the report says why.
  resetI18nForTest()
  s = await loadLocales(host(ALL, { store: { [LANGUAGE_KEY]: 'de' } }).$)
  expect([s.tag, s.pick, s.source]).toEqual(['en', 'de', 'missing'])
  // ...and Claude Code's language setting when there is one, as Auto would.
  resetI18nForTest()
  s = await loadLocales(host(ALL, { claude: 'japanese', store: { [LANGUAGE_KEY]: 'de' } }).$)
  expect([s.tag, s.pick, s.source]).toEqual(['ja', 'de', 'missing'])
  expect(t('lang.auto')).toBe('自動')
  // Traditional Chinese with no zh-Hant file: English, never Simplified.
  resetI18nForTest()
  s = await loadLocales(host(ALL, { claude: 'zh-TW', store: { [LANGUAGE_KEY]: 'de' } }).$)
  expect([s.tag, s.source]).toEqual(['en', 'missing'])
})

test('a stored Hindi pick (Hindi was dropped, no file ships) acts as Auto', async () => {
  resetI18nForTest()
  let s = await loadLocales(host(ALL, { store: { [LANGUAGE_KEY]: 'hi' } }).$)
  expect([s.tag, s.pick, s.source]).toEqual(['en', 'hi', 'missing'])
  resetI18nForTest()
  s = await loadLocales(host(ALL, { claude: 'japanese', store: { [LANGUAGE_KEY]: 'hi' } }).$)
  expect([s.tag, s.pick, s.source]).toEqual(['ja', 'hi', 'missing'])
  resetI18nForTest()
  s = await loadLocales(host(ALL).$, { fallbackPick: 'hi' })
  expect([s.tag, s.source]).toEqual(['en', 'missing'])
  expect(languages().some(l => l.tag === 'hi')).toBe(false)
})

test('the older settings.language pick is used until the language key is written', async () => {
  resetI18nForTest()
  let s = await loadLocales(host(ALL).$, { fallbackPick: 'ro' })
  expect([s.tag, s.source]).toEqual(['ro', 'pick'])
  resetI18nForTest()
  s = await loadLocales(host(ALL, { store: { [LANGUAGE_KEY]: 'fr' } }).$, { fallbackPick: 'ro' })
  expect(s.tag).toBe('fr')
})

test('live switch bumps the revision; a refused write changes nothing', async () => {
  resetI18nForTest()
  const h = host(ALL)
  const s0 = await loadLocales(h.$)
  const k0 = langKey()
  expect(await setLanguage(h.$, 'fr')).toBe(true)
  const s1 = snapshot()
  expect(s1.revision).toBeGreaterThan(s0.revision)
  expect(langKey()).not.toBe(k0)
  expect(t('action.saveNow')).toBe('Enregistrer maintenant')
  // Same pick again: no bump.
  expect(await setLanguage(h.$, 'fr')).toBe(true)
  expect(snapshot().revision).toBe(s1.revision)
  // Refused store write: still French, same revision, store unchanged.
  h.failSet.push(LANGUAGE_SLOT)
  expect(await setLanguage(h.$, 'ro')).toBe(false)
  expect(snapshot().tag).toBe('fr')
  expect(snapshot().revision).toBe(s1.revision)
  expect(storedPick(h.store)).toBe('fr')
  // Unknown tag: refused before any write.
  expect(await setLanguage(h.$, 'xx')).toBe(false)
  expect(snapshot().tag).toBe('fr')
})

test('a reload always gives a new revision, even for the same language', async () => {
  resetI18nForTest()
  const h = host(ALL, { store: { [LANGUAGE_KEY]: 'fr' } })
  const a = await loadLocales(h.$)
  const b = await loadLocales(h.$)
  expect(b.tag).toBe(a.tag)
  expect(b.revision).toBeGreaterThan(a.revision)
})

test('rapid switches run in order and the last one wins', async () => {
  resetI18nForTest()
  const h = host(ALL)
  await loadLocales(h.$)
  const all = await Promise.all([setLanguage(h.$, 'fr'), setLanguage(h.$, 'ja'), setLanguage(h.$, 'ro')])
  expect(all).toEqual([true, true, true])
  expect(snapshot().tag).toBe('ro')
  expect(storedPick(h.store)).toBe('ro')
})

test('syncLanguage picks up another window and a changed Claude setting', async () => {
  resetI18nForTest()
  const h = host(ALL)
  await loadLocales(h.$)
  expect(await syncLanguage(h.$)).toBe(false)
  // Another window's slot, stamped later than anything shown here.
  h.store.set(`${LANGUAGE_SLOT}other`, { v: 1, pick: 'ro', at: Date.now() + 1000, by: 'other', seq: 1 })
  expect(await syncLanguage(h.$)).toBe(true)
  expect(snapshot().tag).toBe('ro')
  h.store.set(`${LANGUAGE_SLOT}other`, { v: 1, pick: 'auto', at: Date.now() + 2000, by: 'other', seq: 2 })
  h.claude.language = 'french'
  expect(await syncLanguage(h.$)).toBe(true)
  expect([snapshot().tag, snapshot().source]).toEqual(['fr', 'claude'])
})

test('a missing-file pick follows a changed Claude Code language on the tick, like Auto', async () => {
  resetI18nForTest()
  const h = host(ALL, { claude: 'japanese', store: { [LANGUAGE_KEY]: 'de' } })
  let s = await loadLocales(h.$)
  expect([s.tag, s.pick, s.source]).toEqual(['ja', 'de', 'missing'])
  h.claude.language = 'french'
  expect(await syncLanguage(h.$)).toBe(true)
  s = snapshot()
  expect([s.tag, s.pick, s.source]).toEqual(['fr', 'de', 'missing'])
  // A pick with a file does not follow Claude Code.
  resetI18nForTest()
  const p = host(ALL, { claude: 'japanese', store: { [LANGUAGE_KEY]: 'ro' } })
  await loadLocales(p.$)
  p.claude.language = 'french'
  expect(await syncLanguage(p.$)).toBe(false)
  expect(snapshot().tag).toBe('ro')
})

test('a missing Traditional Chinese pick never shows Simplified', async () => {
  const ZH = file('zh-Hans', '简体中文', ['chinese', '中文'], { 'lang.auto': '自动' })
  for (const pick of ['zh-Hant', 'zh-TW', 'zh-Hant-HK']) {
    resetI18nForTest()
    const s = await loadLocales(host({ ...ALL, 'zh-Hans.json': ZH }, { claude: 'zh-CN', store: { [LANGUAGE_KEY]: pick } }).$)
    expect([s.tag, s.pick, s.source]).toEqual(['en', pick, 'missing'])
  }
  // Claude Code in another language still does not win over the Traditional pick.
  resetI18nForTest()
  let s = await loadLocales(host({ ...ALL, 'zh-Hans.json': ZH }, { claude: 'japanese', store: { [LANGUAGE_KEY]: 'zh-Hant' } }).$)
  expect(s.tag).toBe('en')
  // A Traditional file under another code serves it.
  const HANT = file('zh-Hant', '繁體中文', [], { 'lang.auto': '自動' })
  resetI18nForTest()
  s = await loadLocales(host({ 'zh-Hans.json': ZH, 'zh-Hant.json': HANT }, { claude: 'zh-CN', store: { [LANGUAGE_KEY]: 'zh-TW' } }).$)
  expect([s.tag, s.pick, s.source]).toEqual(['zh-Hant', 'zh-TW', 'missing'])
})

test('a stored message ref renders in the language shown when drawn', async () => {
  resetI18nForTest()
  const h = host(ALL)
  await loadLocales(h.$)
  const r = ref('band.fact.changes', { n: 3 })
  expect(tr(r)).toBe('3 changes')
  await setLanguage(h.$, 'fr')
  expect(tr(r)).toBe('3 modifications')
  expect(tr(ref('action.saveNow'), true)).toBe('Enregistrer')
})

test('bad files are skipped and reported; bad keys drop to English', async () => {
  resetI18nForTest()
  const lines: string[] = []
  const badKey = file('it', 'Italiano', [], {
    'action.saveNow': 'Salva {when}',
    'drawer.saves.metaAll': 'Salvato',
    'band.fact.changes': { plural: 'n', one: '{n} modifica', many: '{n} modifiche', other: '{n} modifiche' },
    'nope.key': 'x',
  })
  const h = host({ 'it.json': badKey, 'de.json': '{ not json', 'es.json': JSON.stringify({ tag: 'es', messages: {} }), 'ko.json': file('ja', 'x', [], {}), 'xx.json': 'null' }, { names: ['de.json', 'es.json', 'it.json', 'ko.json', 'xx.json', 'gone.json'] })
  await loadLocales(h.$, { log: l => lines.push(l) })
  expect(languages().map(l => l.tag)).toEqual(['en', 'it'])
  const rep = languageReport().files
  const reasons = (n: string) => rep.find(f => f.name === n)!.problems.map(p => p.reason)
  expect(reasons('de.json')[0]).toContain('not valid JSON')
  expect(reasons('es.json')).toEqual(['missing "endonym"'])
  expect(reasons('ko.json')).toContain('file name should be ja.json')
  expect(reasons('gone.json')[0]).toContain('unreadable')
  expect(reasons('it.json').join('|')).toContain('unknown key')
  expect(lines.length).toBe(rep.filter(f => f.problems.length > 0).length)
  await setLanguage(h.$, 'it')
  expect(t('action.saveNow')).toBe('Save now')
  expect(t('drawer.saves.metaAll', { n: 2, size: '9:00' })).toBe('2 saves · 9:00')
  expect(t('band.fact.changes', { n: 500 })).toBe('99+ changes')
})

test('placeholder parity per language file', () => {
  const en = EN as any
  const keys = (m: Record<string, unknown>, tag = 'fr') => validateLocale({ tag, endonym: 'x', messages: m }, en).problems.filter(p => p.drop).map(p => `${p.key}: ${p.reason}`)
  expect(keys({ 'action.saveNow': 'Enregistrer' })).toEqual([])
  expect(keys({ 'action.saveNow': 'Enregistrer {x}' })[0]).toContain('placeholders {x}')
  expect(keys({ 'drawer.saves.metaAll': plural('fr', 'n', () => 'Enregistré {n}') })[0]).toContain('leaves out {size}')
  expect(keys({ 'drawer.saves.metaAll': plural('fr', 'count', () => '{size} {count}') })[0]).toContain('plural on {count}')
  expect(keys({ 'band.fact.changes': plural('fr', 'n', () => '{n}') })[0]).toContain('missing "over"')
  expect(keys({ 'band.fact.changes': { ...plural('fr', 'n', () => '{n}', '{max}+'), cap: 5 } })[0]).toContain('cap belongs to English')
  expect(keys({ 'sep.facts': { plural: 'n', other: 'x' } })[0]).toContain('not text')
  expect(keys({ 'action.saveNow': { full: 'Enregistrer', short: 'E {y}' } })[0]).toContain('short form has {y}')
  expect(keys({ 'action.saveNow': { full: 'a', extra: 'b' } })[0]).toContain('not text')
  expect(keys({ 'action.saveNow': '' })[0]).toContain('empty text')
})

test('plural-category parity per language file', () => {
  const en = EN as any
  const kept = (tag: string, m: Record<string, unknown>) => validateLocale({ tag, endonym: 'x', messages: m }, en).problems.filter(p => !p.drop && p.reason !== 'missing').map(p => p.reason)
  expect(pluralCategories('ro')).toEqual(expect.arrayContaining(['one', 'few', 'other']))
  expect(kept('ro', { 'band.fact.changes': { plural: 'n', one: '{n}', other: '{n}', over: '{max}+' } })).toContain('missing plural category "few"')
  expect(kept('ja', { 'band.fact.changes': { plural: 'n', one: '{n}', other: '{n}', over: '{max}+' } })).toContain('plural category "one" is never chosen for counts up to 99 in ja')
  expect(kept('ro', { 'band.fact.changes': plural('ro', 'n', () => '{n}', '{max}+') })).toEqual([])
})

test('missing keys are reported but do not reject the file', () => {
  const v = validateLocale({ tag: 'fr', endonym: 'Français', messages: { 'lang.auto': 'Auto' } }, EN as any)
  expect(v.file!.messages['lang.auto']).toBe('Auto')
  // Problems are capped per file; the rest are counted in `more`.
  const missing = v.problems.filter(p => p.reason === 'missing').map(p => p.key as string)
  const want = Object.keys(EN).filter(k => k !== 'lang.auto')
  expect(missing.length + v.more).toBe(want.length)
  expect(missing.every(k => want.includes(k))).toBe(true)
})

test('file shape: tag, endonym, aliases, messages', () => {
  const r = (o: unknown) => validateLocale(o, EN as any).problems[0]?.reason
  expect(r([])).toBe('not a JSON object')
  expect(r({ tag: 'FR', endonym: 'x', messages: {} })).toBe('missing or bad "tag"')
  expect(r({ tag: 'fr', endonym: '', messages: {} })).toBe('missing "endonym"')
  expect(r({ tag: 'fr', endonym: 'x', aliases: [1], messages: {} })).toBe('"aliases" must be a list of strings')
  expect(r({ tag: 'fr', endonym: 'x' })).toBe('missing "messages"')
})

test('alias collisions keep the first owner', async () => {
  resetI18nForTest()
  const A = file('fr', 'Français', ['french'], {})
  const B = file('ro', 'Română', ['french', 'romanian'], {})
  await loadLocales(host({ 'fr.json': A, 'ro.json': B }).$)
  expect(resolveLang('french')).toBe('fr')
  expect(resolveLang('romanian')).toBe('ro')
  // The taken alias is one more problem for ro.json (listed or counted, within the cap).
  const total = () => {
    const f = languageReport().files.find(f => f.name === 'ro.json')!
    return f.problems.length + f.more
  }
  const withTaken = total()
  resetI18nForTest()
  await loadLocales(host({ 'fr.json': A, 'ro.json': file('ro', 'Română', ['romanian'], {}) }).$)
  expect(withTaken - total()).toBe(1)
})

test('banned price words per language', () => {
  expect(bannedHits('en', EN as any)).toEqual([])
  expect(bannedHits('fr', { a: 'Moins cher ainsi', b: 'Chercher', c: 'Le prix', d: 'Cher ami' }).map(h => `${h.key}:${h.word}`)).toEqual(['a:moins cher', 'c:prix'])
  expect(bannedHits('ro', { a: 'Costă mai puțin', b: 'Costumul' }).map(h => h.key)).toEqual(['a'])
  expect(bannedHits('ja', { a: '料金がかかります', b: '保存しました' }).map(h => h.key)).toEqual(['a'])
  expect(bannedHits('de', { a: { full: 'Günstiger', short: 'ok' } }).map(h => h.key)).toEqual(['a'])
  expect(bannedHits('ko', { a: { plural: 'n', other: '비용 {n}' } } as any).map(h => h.key)).toEqual(['a'])
  // An untranslated English word still counts.
  expect(bannedHits('id', { a: 'Cheaper' }).map(h => h.word)).toEqual(['cheaper'])
  expect(Object.keys(PRICE_WORDS).sort()).toEqual(['de', 'en', 'es', 'fr', 'id', 'it', 'ja', 'ko', 'pt-BR', 'ro', 'zh-Hans', 'zh-Hant'])
})

test('literal keys: the scan finds literal uses and flags dynamic ones', () => {
  const src = "const a = t('action.saveNow')\nts(\"lang.auto\")\nconst r = ref( 'drawer.saves.metaAll', { n, size })\nt(key)\nfoo.t('not.me')\nconst nt = 'x'\nlet x = at('y')"
  const r = findKeyUses(src)
  expect(r.keys).toEqual(['action.saveNow', 'lang.auto', 'drawer.saves.metaAll'])
  expect(r.dynamic).toEqual(['t(key)'])
})

test('key uses: unused and unknown keys are reported; reuse is allowed', () => {
  const cat = { 'a.one': 'x', 'a.two': 'y', 'a.three': 'z' }
  const r = checkKeyUses({ 'band.tsx': "t('a.one') t('a.two')", 'menu.tsx': "ts('a.two') t('a.four')" }, cat)
  expect(r.unused).toEqual(['a.three'])
  expect(r.unknown).toEqual(['menu.tsx: a.four'])
  // The real catalog has only example keys; no sources use it yet.
  expect(checkKeyUses({}, EN).unknown).toEqual([])
})

test('English meta and catalog are well formed', () => {
  expect(EN_META.tag).toBe('en')
  // English checked as a language file, its caps aside (they belong to English).
  const messages = Object.fromEntries(Object.entries(EN).map(([k, e]) => [k, typeof e === 'object' && 'cap' in e ? (({ cap: _, ...rest }) => rest)(e as any) : e]))
  expect(validateLocale({ tag: 'en', endonym: 'English', messages }, EN as any).problems).toEqual([])
  for (const e of Object.values(EN) as any[]) if (typeof e === 'object' && 'plural' in e) expect('cap' in e).toBe('over' in e)
})

test('formatters follow the language; English stays as before', async () => {
  resetI18nForTest()
  const at = new Date(2026, 10, 25, 14, 5).getTime()
  expect(clock(at)).toBe('14:05')
  expect(tokens(480_000)).toBe('480k')
  expect(tokens(950)).toBe('950')
  expect(percent(50)).toBe('50%')
  expect(count(1234)).toBe('1234')
  expect(list(['a', 'b', 'c'])).toBe('a, b and c')
  const h = host(ALL)
  await loadLocales(h.$)
  await setLanguage(h.$, 'fr')
  expect(percent(50).replace(/\s/g, ' ')).toBe('50 %')
  expect(list(['a', 'b'])).toBe('a et b')
  await setLanguage(h.$, 'ja')
  expect(tokens(480_000)).toBe('48万')
  expect(t('band.fact.changes', { n: 1234 })).toBe('99+ 件の変更')
})
