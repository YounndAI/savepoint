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

import { shortTokens } from '../hooks/state'
import { diag, noteLang } from '../hooks/diag'
import { clock, count, languageReport, languages, loadLocales, LANGUAGE_KEY, LANGUAGE_SLOT, LOCALES_DIR, MAX_KEPT_BYTES, primeLanguage, resetI18nForTest, resolveLang, setLanguage, snapshot, syncLanguage, t, tokens, utf8Bytes } from '../hooks/i18n/index'
import { MAX_NAME, MAX_PROBLEMS, MAX_TEXT, pluralCategories, reachableCategories, SLOT, validateLocale } from '../hooks/i18n/check'
import { bannedHits, englishTexts, findHardcoded, findKeyUses, findParsedText, PRICE_WORDS, priceWordsFor, stripComments, usesI18n } from '../hooks/i18n/guards'
import { EN, EN_PARTS } from '../hooks/i18n/en'
import { pseudoLocale } from './fixtures/l10n-fit'

const ROOT = 'C:/plug/savepoint'
const DIR = `${ROOT}/${LOCALES_DIR}`

// The newest pick in the store's language slots (what every window reads).
function storedPick(store: Map<string, unknown>) {
  let best: any = null
  for (const [k, v] of store) if (k.startsWith(LANGUAGE_SLOT) && v && typeof v === 'object' && (!best || (v as any).at > best.at)) best = v
  return best?.pick
}

function file(tag: string, endonym: string, aliases: string[], m: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  return JSON.stringify({ tag, endonym, aliases, ...extra, messages: m })
}

function plural(tag: string, arg: string, word: (c: string) => string, over?: string, cap?: number) {
  const o: any = { plural: arg }
  for (const c of reachableCategories(tag, cap)) o[c] = word(c)
  if (over !== undefined) o.over = over
  return o
}

type Opts = { claude?: unknown; store?: Record<string, unknown>; root?: string; entries?: unknown[]; state?: Map<string, unknown>; holdList?: Promise<void>; throwSettings?: boolean; throwStore?: boolean }

function host(files: Record<string, string>, o: Opts = {}) {
  const store = new Map<string, unknown>(Object.entries(o.store ?? {}))
  const state = o.state ?? new Map<string, unknown>()
  const claude: { language?: unknown } = o.claude === undefined ? {} : { language: o.claude }
  const $ = {
    plugin: { root: o.root ?? ROOT },
    fs: {
      list: async (p: string) => {
        if (o.holdList) await o.holdList
        if (p !== DIR) throw new Error(`fs.list ${p} failed: ENOENT`)
        return o.entries ?? Object.keys(files).map(name => ({ name, kind: 'file', size: 1, mtimeMs: 0, isLink: false }))
      },
      read: async (p: string) => {
        const name = p.slice(DIR.length + 1)
        if (name in files) return files[name]
        throw new Error(`fs.read ${p} failed: ENOENT`)
      },
    },
    store: {
      get: async (k: string) => store.get(k),
      keys: async () => [...store.keys()],
      delete: async (k: string) => void store.delete(k),
      set: (k: string, v: unknown) => {
        if (o.throwStore) throw new Error('sync throw')
        store.set(k, v)
        return Promise.resolve()
      },
    },
    settings: {
      read: (a?: any) => {
        if (o.throwSettings) throw new Error('sync throw')
        return Promise.resolve(a?.key === 'language' ? claude.language : { ...claude })
      },
    },
    state: {
      get: async (r: any) => ({ value: state.get(r.key), version: 0 }),
      set: async (r: any, v: unknown) => (state.set(r.key, v), { isSet: true, version: 1 }),
    },
  }
  return { $, store, state, claude }
}

const FR = file('fr', 'Français', ['french'], {
  'lang.auto': 'Auto',
  'action.saveNow': 'Enregistrer maintenant',
  'band.fact.changes': plural('fr', 'n', c => (c === 'one' ? '{n} modification' : '{n} modifications'), '{max}+ modifications', 99),
})

test('a plural without "other" is dropped and English shows, no throw', async () => {
  resetI18nForTest()
  const bad = file('ro', 'Română', ['romanian'], { 'doctor.fixed.partly.oneMoved': { plural: 'kept', one: 'Salvat la {moved} · {kept} rând' } })
  const v = validateLocale(JSON.parse(bad), EN as any)
  expect(v.problems.find(p => p.key === 'doctor.fixed.partly.oneMoved')).toEqual({ key: 'doctor.fixed.partly.oneMoved', reason: 'missing plural category "other"', drop: true })
  const h = host({ 'ro.json': bad })
  await loadLocales(h.$)
  await setLanguage(h.$, 'ro')
  expect(t('doctor.fixed.partly.oneMoved', { moved: 1, kept: 2 })).toBe('1 moved to the Recycle Bin; 2 not moved (no Recycle Bin there, or it failed). Nothing was deleted.')
})

test('each plural branch is checked on its own: placeholders and blanks', () => {
  const v = (m: Record<string, unknown>) => validateLocale({ tag: 'ro', endonym: 'x', messages: m }, EN as any).problems.filter(p => p.drop).map(p => p.reason)
  // {moved} left out of the few branch only.
  expect(v({ 'doctor.fixed.partly.oneMoved': { plural: 'kept', one: 'la {moved} {kept}', few: 'Salvat {kept}', other: 'la {moved} {kept}' } })[0]).toBe('branch "few" leaves out {moved}')
  expect(v({ 'doctor.fixed.partly.oneMoved': { plural: 'kept', one: 'la {moved} un rând', few: '  ', other: 'la {moved} {kept}' } })[0]).toBe('branch "few" is empty')
  // A branch may leave out the count itself.
  expect(v({ 'doctor.fixed.partly.oneMoved': { plural: 'kept', one: 'Salvat la {moved} · un rând', few: 'la {moved} {kept}', other: 'la {moved} {kept}' } })).toEqual([])
})

test('"many" is required only where a count can reach it; an exact zero is allowed', () => {
  const kept = (tag: string, m: Record<string, unknown>) => validateLocale({ tag, endonym: 'x', messages: m }, EN as any).problems.filter(p => !p.drop && p.reason !== 'missing').map(p => `${p.key}: ${p.reason}`)
  expect(pluralCategories('fr')).toContain('many')
  expect(reachableCategories('fr', 99)).toEqual(['one', 'other'])
  // Capped at 99: no many needed in French, Spanish, Italian, Portuguese.
  for (const tag of ['fr', 'es', 'it', 'pt-BR']) expect(kept(tag, { 'band.fact.changes': { plural: 'n', one: '{n} x', other: '{n} x', over: '{max}+ x' } })).toEqual([])
  // Uncapped: many (a million and up in French) is optional; other shows.
  expect(kept('fr', { 'doctor.fixed.partly.oneMoved': { plural: 'kept', one: '{moved} {kept}', other: '{moved} {kept}' } })).toEqual([])
  expect(kept('fr', { 'doctor.fixed.partly.oneMoved': { plural: 'kept', one: '{moved} {kept}', many: '{moved} {kept}', other: '{moved} {kept}' } })).toEqual([])
  // Where small counts choose many (Polish 5), it stays required.
  expect(kept('pl', { 'doctor.fixed.partly.oneMoved': { plural: 'kept', one: '{moved} {kept}', few: '{moved} {kept}', other: '{moved} {kept}' } })).toEqual(['doctor.fixed.partly.oneMoved: missing plural category "many"'])
  // A capped count that includes a category it never reaches is reported.
  expect(kept('fr', { 'band.fact.changes': { plural: 'n', one: '{n} x', many: '{n} x', other: '{n} x', over: '{max}+ x' } })).toEqual(['band.fact.changes: plural category "many" is never chosen for counts up to 99 in fr'])
  // zero is never "never chosen".
  expect(kept('pt-BR', { 'band.fact.changes': { plural: 'n', zero: 'Nenhuma alteração', one: '{n} alteração', other: '{n} alterações', over: '{max}+ alterações' } })).toEqual([])
})

test('an exact zero form is used for 0 when the file has one', async () => {
  resetI18nForTest()
  const PT = file('pt-BR', 'Português (Brasil)', ['portuguese'], { 'band.fact.changes': { plural: 'n', zero: '0 alterações', one: '{n} alteração', other: '{n} alterações', over: '{max}+ alterações' } })
  const h = host({ 'pt-BR.json': PT })
  await loadLocales(h.$)
  await setLanguage(h.$, 'pt-BR')
  expect(t('band.fact.changes', { n: 0 })).toBe('0 alterações')
  expect(t('band.fact.changes', { n: 1 })).toBe('1 alteração')
})

test('Traditional Chinese never reaches Simplified: legacy, extlang and names', async () => {
  resetI18nForTest()
  const ZH = file('zh-Hans', '简体中文', ['chinese', '中文', 'chinois', 'zh-TW', 'traditional chinese'], { 'lang.auto': '自动' })
  await loadLocales(host({ 'zh-Hans.json': ZH }).$)
  for (const s of ['zh-CHT', 'zh-yue', 'zh-yue-HK', 'yue', 'yue-HK', 'zh-cmn-TW', 'cmn-TW', 'zh-cmn-HK', 'zh-nan-TW', 'zh-TW', '中文（臺灣）', '中文(臺灣)', '中文（正體）', '中文(正体)', '中文（澳門）', 'Chinese (Macao)', 'chinois traditionnel', 'chino tradicional', 'traditionelles Chinesisch']) expect([s, resolveLang(s)]).toEqual([s, null])
  for (const s of ['zh', 'zh-CHS', 'zh-cmn-CN', 'cmn', 'zh-CN', '中文', 'chinese', 'chinois']) expect([s, resolveLang(s)]).toEqual([s, 'zh-Hans'])
  // With a Traditional file, Traditional goes there.
  resetI18nForTest()
  const HANT = file('zh-Hant', '繁體中文', ['traditional chinese'], { 'lang.auto': '自動' })
  await loadLocales(host({ 'zh-Hans.json': ZH, 'zh-Hant.json': HANT }).$)
  expect(resolveLang('zh-TW')).toBe('zh-Hant')
  expect(resolveLang('zh-CN')).toBe('zh-Hans')
})

test('codes resolve before names; names collide across tags, endonyms and aliases', async () => {
  resetI18nForTest()
  const RO = file('ro', 'Română', ['romanian', 'fr', 'french', 'Français'], {})
  const RO2 = file('mo', 'Română', ['moldovan'], {})
  await loadLocales(host({ 'fr.json': FR, 'ro.json': RO, 'mo.json': RO2 }).$)
  expect(resolveLang('fr')).toBe('fr')
  expect(resolveLang('french')).toBe('fr')
  expect(resolveLang('français')).toBe('fr')
  // Files load in name order: mo.json claims the shared endonym first.
  expect(resolveLang('română')).toBe('mo')
  expect(resolveLang('romanian')).toBe('ro')
  expect(resolveLang('jpn')).toBe(null)
  expect(resolveLang('fra')).toBe('fr')
  // Name problems count toward the file's MAX_PROBLEMS: past it, only the count grows.
  const total = (n: string) => {
    const f = languageReport().files.find(f => f.name === n)!
    expect(f.problems.length <= MAX_PROBLEMS).toBe(true)
    return f.problems.length + f.more
  }
  const withNames = total('ro.json')
  resetI18nForTest()
  await loadLocales(host({ 'fr.json': FR, 'ro.json': file('ro', 'Rumână', ['romanian'], {}) }).$)
  // Three aliases and the endonym were taken.
  expect(withNames - total('ro.json')).toBe(4)
})

test('duplicate tags are found whatever their case', async () => {
  resetI18nForTest()
  const A = file('pt-BR', 'Português', ['portuguese'], {})
  const B = file('pt-br', 'Português 2', [], {})
  await loadLocales(host({ 'pt-BR.json': A, 'pt-br.json': B }).$)
  expect(languages().map(l => l.tag)).toEqual(['en', 'pt-BR'])
  expect(languageReport().files.find(f => f.name === 'pt-br.json')!.problems.map(p => p.reason)).toContain('tag pt-br is already loaded')
})

test('folding keeps Devanagari and kana marks, drops Latin accents', async () => {
  resetI18nForTest()
  const HI = file('hi', 'हिन्दी', ['hindi', 'हिंदी'], {})
  const JA = file('ja', '日本語', ['japanese', 'にほんご'], {})
  await loadLocales(host({ 'hi.json': HI, 'ja.json': JA }).$)
  expect(resolveLang('हिन्दी')).toBe('hi')
  expect(resolveLang('हिंदी')).toBe('hi')
  expect(resolveLang('हद')).toBe(null)
  expect(resolveLang('にほんご')).toBe('ja')
  expect(resolveLang('にほんこ')).toBe(null)
  expect(resolveLang('HINDI')).toBe('hi')
})

test('tokens: English is the band formatter exactly; others compact, never 480.000', async () => {
  resetI18nForTest()
  for (const n of [0, 950, 999, 1000, 12_500, 345_400, 480_000, 999_499, 999_600, 1_200_000, 2_000_000, 950.6]) expect([n, tokens(n)]).toEqual([n, shortTokens(n)])
  const files: Record<string, string> = {}
  for (const tag of ['de', 'it', 'ja', 'fr']) files[`${tag}.json`] = file(tag, tag.toUpperCase() + 'x', [], {})
  const h = host(files)
  await loadLocales(h.$)
  const at = (tag: string, n: number) => setLanguage(h.$, tag).then(() => tokens(n).replace(/[\u00a0\u202f]/g, ' '))
  // German and Italian have no short thousands in some ICU builds: never the 7-character 480.000.
  for (const tag of ['de', 'it']) {
    const out = await at(tag, 480_000)
    expect(out).not.toBe('480.000')
    expect(/^480\s?[kK]/.test(out)).toBe(true)
  }
  expect(await at('de', 1_200_000)).toBe('1,2 Mio.')
  expect(await at('ja', 12_500)).toBe('1.3万')
  expect(await at('fr', 480_000)).toBe('480 k')
})

test('clock: zero-padded 24-hour where the language uses it', async () => {
  resetI18nForTest()
  const nine = new Date(2026, 10, 25, 9, 5).getTime()
  expect(clock(nine)).toBe('09:05')
  const h = host({ 'fr.json': FR, 'de.json': file('de', 'Deutsch', [], {}), 'ko.json': file('ko', '한국어', [], {}) })
  await loadLocales(h.$)
  await setLanguage(h.$, 'fr')
  expect(clock(nine)).toBe('09:05')
  await setLanguage(h.$, 'de')
  expect(clock(new Date(2026, 10, 25, 0, 5).getTime())).toBe('00:05')
  await setLanguage(h.$, 'ko')
  expect(clock(nine)).toContain('9:05')
  // Numbers group only outside English.
  await setLanguage(h.$, 'de')
  expect(count(1234)).toBe('1.234')
})

test('a load runs in the queue: a pick made while it reads wins', async () => {
  resetI18nForTest()
  let release!: () => void
  const hold = new Promise<void>(r => (release = r))
  const h = host({ 'fr.json': FR, 'ja.json': file('ja', '日本語', [], {}) }, { store: { [LANGUAGE_KEY]: 'fr' }, holdList: hold })
  const loading = loadLocales(h.$)
  const picked = setLanguage(h.$, 'ja')
  release()
  await loading
  expect(await picked).toBe(true)
  expect(snapshot().tag).toBe('ja')
  expect(storedPick(h.store)).toBe('ja')
})

test('host calls that throw at once: load still publishes, a switch says false', async () => {
  resetI18nForTest()
  const h = host({ 'fr.json': FR }, { throwSettings: true, throwStore: true })
  const s = await loadLocales(h.$)
  expect(s.tag).toBe('en')
  expect(languages().map(l => l.tag)).toEqual(['en', 'fr'])
  expect(await setLanguage(h.$, 'fr')).toBe(false)
  expect(snapshot().tag).toBe('en')
  expect(await syncLanguage(h.$)).toBe(false)
})

test('a host without the keyed settings read falls back to the whole object', async () => {
  resetI18nForTest()
  const h = host({ 'fr.json': FR }, { claude: 'french' })
  const keyless = { ...h.$, settings: { read: async () => ({ language: 'french', model: 'x' }) } }
  const s = await loadLocales(keyless)
  expect([s.tag, s.source]).toEqual(['fr', 'claude'])
})

test('no plugin folder: English only, reported', async () => {
  resetI18nForTest()
  const s = await loadLocales(host({ 'fr.json': FR }, { root: '' }).$)
  expect(s.tag).toBe('en')
  expect(languageReport().files[0]!.problems[0]!.reason).toContain('plugin folder unknown')
})

test('only plain .json files directly in the folder are read', async () => {
  resetI18nForTest()
  const entries = [
    { name: 'fr.json', kind: 'file', size: 10, isLink: false },
    { name: 'ja.json', kind: 'file', size: 10, isLink: true },
    { name: 'ko.json', kind: 'dir', size: 0, isLink: false },
    { name: 'de.json', kind: 'file', size: 5 * 1024 * 1024, isLink: false },
  ]
  await loadLocales(host({ 'fr.json': FR, 'ja.json': FR, 'ko.json': FR, 'de.json': FR }, { entries }).$)
  expect(languages().map(l => l.tag)).toEqual(['en', 'fr'])
  const r = (n: string) => languageReport().files.find(f => f.name === n)!.problems[0]!.reason
  expect(r('ja.json')).toBe('not a plain file')
  expect(r('ko.json')).toBe('not a plain file')
  expect(r('de.json')).toBe('too large')
})

test('problems are bounded per file; log lines carry no paths', async () => {
  resetI18nForTest()
  const many: Record<string, string> = {}
  for (let i = 0; i < 200; i++) many[`nope.${i}`] = 'x'
  const lines: string[] = []
  const h = host({ 'fr.json': file('fr', 'Français', [], many) })
  await loadLocales(h.$, { log: l => lines.push(l) })
  const f = languageReport().files[0]!
  expect(f.problems.length).toBe(MAX_PROBLEMS)
  expect(f.more).toBeGreaterThan(100)
  // An unreadable folder: the reason has no path.
  resetI18nForTest()
  const broken = { ...h.$, fs: { list: async () => { throw new Error('fs.list C:/Users/someone/x/hooks/i18n/locales failed: EACCES') }, read: h.$.fs.read } }
  await loadLocales(broken, { log: l => lines.push(l) })
  const reason = languageReport().files[0]!.problems[0]!.reason
  expect(reason).toContain('EACCES')
  expect(reason.includes('someone')).toBe(false)
})

test('missing keys: one log line per language, every key listed for Doctor', async () => {
  resetI18nForTest()
  const lines: string[] = []
  const h = host({ 'fr.json': file('fr', 'Français', [], { 'lang.auto': 'Auto' }) })
  await loadLocales(h.$, { log: l => lines.push(l) })
  await setLanguage(h.$, 'fr')
  t('action.saveNow')
  t('drawer.saves.metaAll', { n: 1, size: '1' })
  t('action.saveNow')
  expect(lines.filter(l => l.startsWith('language fr:')).length).toBe(1)
  expect(languageReport().missing.fr!.sort()).toEqual(['action.saveNow', 'drawer.saves.metaAll'])
})

test('a bad intl override is reported and the tag used', () => {
  const v = validateLocale({ tag: 'fr', endonym: 'Français', intl: 'ja-JP', messages: {} }, EN as any)
  expect(v.file!.intl).toBe(undefined)
  expect(v.problems[0]!.reason).toContain('"intl"')
  expect(validateLocale({ tag: 'fr', endonym: 'Français', intl: 'fr-CA', messages: {} }, EN as any).file!.intl).toBe('fr-CA')
})

test('after a module reload the shown language comes back before the files are read', async () => {
  resetI18nForTest()
  const state = new Map<string, unknown>()
  const h = host({ 'fr.json': FR }, { state })
  await loadLocales(h.$)
  await setLanguage(h.$, 'fr')
  expect((state.get('language') as any).tag).toBe('fr')
  resetI18nForTest()
  expect(t('action.saveNow')).toBe('Save now')
  expect(await primeLanguage(h.$)).toBe(true)
  expect(t('action.saveNow')).toBe('Enregistrer maintenant')
  expect(snapshot().pick).toBe('fr')
  // Then the real load takes over.
  const s = await loadLocales(h.$)
  expect(s.tag).toBe('fr')
})

test('English catalog: placeholders match SLOT, parts share no key', () => {
  const texts = (e: any): string[] => (typeof e === 'string' ? [e] : 'full' in e ? [e.full, e.short ?? ''] : Object.entries(e).filter(([k]) => k !== 'plural' && k !== 'cap').flatMap(([, b]) => texts(b)))
  for (const [key, e] of Object.entries(EN)) {
    for (const s of texts(e)) {
      const braces = s.match(/\{[^{}]*\}/g) ?? []
      const slots = [...s.matchAll(SLOT)].map(m => m[0])
      expect([key, braces]).toEqual([key, slots])
    }
  }
  const counts = Object.values(EN_PARTS).reduce((n, p) => n + Object.keys(p).length, 0)
  expect(counts).toBe(Object.keys(EN).length)
})

test('guard: rendered text is never parsed', () => {
  const src = [
    "if (t('lang.auto') === 'Auto') x()",
    "const ok = ts('action.saveNow').startsWith('Save')",
    "if (label === tr(r)) y()",
    "const fine = t('lang.auto')",
    "// t('lang.auto').includes('x') in a comment",
    "draw(t('band.fact.changes', { n: count(3) }))",
  ].join('\n')
  expect(findParsedText(src).map(s => s.split(':')[0])).toEqual(['line 1', 'line 2', 'line 3'])
})

test('guard: split on rendered text, a kept rendered string, a table keyed by it, an English literal', () => {
  const src = [
    "const parts = tip.split(t('sep.facts'))",
    "const label = ts('action.saveNow')",
    "if (label === other) x()",
    "const hit = VERDICTS.get(tr(r))",
    "if (row.label === 'Save now') y()",
    "if (flash.startsWith('Save now')) z()",
    "const fine = t('lang.auto')",
    "draw(fine)",
    "if (id === 'save') w()",
  ].join('\n')
  const english = englishTexts(EN as any)
  expect(english.has('Save now')).toBe(true)
  expect(findParsedText(src, english).map(s => s.split(':')[0])).toEqual(['line 1', 'line 3', 'line 4', 'line 5', 'line 6'])
  // Without the catalog, literals are not looked at.
  expect(findParsedText(src).map(s => s.split(':')[0])).toEqual(['line 1', 'line 3', 'line 4'])
})

test('price words: a longer tag finds its nearest list, then its language', () => {
  expect(priceWordsFor('zh-Hans-CN')).toEqual(PRICE_WORDS['zh-Hans']!)
  expect(priceWordsFor('pt-PT')).toEqual(PRICE_WORDS['pt-BR']!)
  expect(priceWordsFor('fr-CA')).toEqual(PRICE_WORDS.fr!)
  expect(priceWordsFor('nl')).toEqual([])
})

test('intl: an unknown or private tag is reported; a private tag may name a locale as intl', () => {
  const problems = (o: any) => validateLocale({ endonym: 'x', messages: {}, ...o }, EN as any).problems.filter(p => p.key === null).map(p => p.reason)
  expect(problems({ tag: 'zz' }).some(r => r.includes('not a known locale'))).toBe(true)
  expect(problems({ tag: 'qps-Deva' }).some(r => r.includes('not a known locale'))).toBe(true)
  expect(problems({ tag: 'qps-Deva', intl: 'hi' })).toEqual([])
  expect(problems({ tag: 'fr', intl: 'de' }).some(r => r.includes('"intl"'))).toBe(true)
  expect(problems({ tag: 'ro' })).toEqual([])
})

test('a language file over the byte limit is skipped, counted in UTF-8 bytes', () => {
  expect(utf8Bytes('a')).toBe(1)
  expect(utf8Bytes('é')).toBe(2)
  expect(utf8Bytes('日')).toBe(3)
  expect(utf8Bytes('😀')).toBe(4)
})

test('guard: hardcoded English strings are found (report only), allowlist and ids skipped', () => {
  const src = [
    "import { t } from './i18n'",
    "const a = 'Save now'",
    "const b = 'band.fact.changes'",
    "const c = `Saved at ${at}`",
    "const d = '#5563ee'",
    "const e = t('action.saveNow')",
    "/* 'Not in a comment' */",
    "const f = 'Doctor diagnostics stay English'",
  ].join('\n')
  expect(findHardcoded(src, ['Doctor diagnostics stay English'])).toEqual(['line 2: Save now', 'line 4: Saved at '])
  expect(usesI18n(src)).toBe(true)
  expect(usesI18n("import { x } from './vault'")).toBe(false)
})

test('guard: a nested template does not blind the rest of the file; JSX attributes, JSX text and toast/say literals are seen', () => {
  const src = [
    "import { t } from './i18n/index'",
    "noteCompact('pane', `jev-key: ${r.isKept ? `kept (${r.access})` : 'not kept'}`)",
    "const re = /['\"]/g",
    '<Input placeholder="Paste your key" submitLabel="Save" />',
    '<Text>Put the key in the file</Text>',
    "await $.ui.toast('savepoint could not move that save.').catch(() => undefined)",
    "await say($, r.isKept ? (src === 'env' ? t('a.b') : 'Removed') : `The key was not removed: ${r.why ?? 'refused'}`)",
    "const id = 'sess-open'",
  ].join('\n')
  expect(findHardcoded(src, [/^savepoint$/i])).toEqual([
    'line 4: Paste your key',
    'line 5: Put the key in the file',
    'line 6: savepoint could not move that save.',
    'line 7: Removed',
  ])
  // The run-log line (English by rule) and the compared id are not reported.
  expect(findHardcoded(src).some(h => h.startsWith('line 2:'))).toBe(false)
})

test('the key scan skips comments', () => {
  expect(findKeyUses("// t('nope.key')\nt('lang.auto')").keys).toEqual(['lang.auto'])
  expect(stripComments("a // b\nc").split('\n').length).toBe(2)
})

test('language lines have their own run-log ring', () => {
  diag.lang = []
  for (let i = 0; i < 30; i++) noteLang(`line ${i}`)
  expect(diag.lang.length).toBe(20)
  expect(diag.lang[19]!.line).toBe('line 29')
})

// ---- fix round 4: guards, input limits, plural scan ----

test('guard: a search for a catalog fragment, a Map or object keyed by shown text (probe8)', () => {
  const english = englishTexts(EN as any)
  expect(english.has('not committed')).toBe(true)
  const hit = (src: string) => findParsedText(`import { t } from './i18n/index'\n${src}`, english).length > 0
  expect(hit("if (msg.includes('not committed')) go()")).toBe(true)
  expect(hit("if (msg.startsWith('files not committed')) go()")).toBe(true)
  expect(hit("const M = new Map(); M.set(t('band.word.saved'), 1)")).toBe(true)
  expect(hit("const O = { [t('band.word.saved')]: 1 }")).toBe(true)
  expect(hit("const v = O[t('band.word.saved')]")).toBe(true)
  expect(hit("const w = t('band.word.saved')\nconst v = O[w]")).toBe(true)
  expect(hit("const w = t('band.word.saved')\nif (s.includes(w)) go()")).toBe(true)
  // Shown text drawn in a list is no parse.
  expect(hit("const parts = [t('band.word.saved'), t('sep.facts')]")).toBe(false)
})

test('price words: "free of charge" words in every language that has them; Traditional Chinese has its own list', () => {
  for (const tag of ['de', 'ro', 'it', 'es', 'pt-BR']) expect([tag, bannedHits(tag, { a: 'Gratis' }).map(h => h.key)]).toEqual([tag, ['a']])
  expect(bannedHits('pt-BR', { a: 'Grátis' }).map(h => h.key)).toEqual(['a'])
  // English bans "free of charge", not "free" ("free up room" is not a price).
  expect(PRICE_WORDS.en!.includes('free')).toBe(false)
  expect(bannedHits('en', { a: 'Free of charge', b: 'Free up room' }).map(h => h.key)).toEqual(['a'])
  for (const tag of ['zh-Hant', 'zh-TW', 'zh-Hant-HK', 'zh-HK']) expect([tag, priceWordsFor(tag)]).toEqual([tag, PRICE_WORDS['zh-Hant']!])
  expect(bannedHits('zh-Hant', { a: '免費', b: '價格' }).map(h => h.key)).toEqual(['a', 'b'])
  expect(priceWordsFor('zh-CN')).toEqual(PRICE_WORDS['zh-Hans']!)
})

test('input limits: line breaks, tabs, line and paragraph separators, bidi controls and long values fall back to English', () => {
  const v = (o: any) => validateLocale({ tag: 'fr', endonym: 'Français', aliases: [], messages: {}, ...o }, EN as any)
  const bad = [10, 13, 9, 0x2028, 0x2029, 0x202a, 0x202b, 0x202c, 0x202d, 0x202e, 0x2066, 0x2067, 0x2068, 0x2069]
  for (const c of bad) {
    const r = v({ messages: { 'action.saveNow': `Enregistrer${String.fromCharCode(c)}maintenant`, 'lang.auto': { full: 'Auto', short: `A${String.fromCharCode(c)}` } } })
    expect([c, r.file!.messages['action.saveNow'], r.file!.messages['lang.auto']]).toEqual([c, undefined, undefined])
    expect([c, v({ endonym: `Fran${String.fromCharCode(c)}ais` }).file]).toEqual([c, null])
    expect([c, v({ aliases: [`fr${String.fromCharCode(c)}`] }).file!.aliases]).toEqual([c, []])
  }
  const long = 'x '.repeat(600)
  expect(v({ messages: { 'action.saveNow': long } }).file!.messages['action.saveNow']).toBe(undefined)
  expect(v({ messages: { 'action.saveNow': 'y'.repeat(MAX_TEXT) } }).file!.messages['action.saveNow']).toBe('y'.repeat(MAX_TEXT))
  expect(v({ endonym: 'F'.repeat(MAX_NAME + 1) }).file).toBe(null)
  expect(v({ aliases: ['f'.repeat(MAX_NAME + 1), 'french'] }).file!.aliases).toEqual(['french'])
  // A plural branch too.
  expect(v({ messages: { 'band.fact.changes': { plural: 'n', one: `{n} x${String.fromCharCode(0x202e)}`, many: '{n} x', other: '{n} x', over: '{max}+ x' } } }).file!.messages['band.fact.changes']).toBe(undefined)
})

test('plural scan: 0..199 chooses every category 0..9999 does, for the launch languages and the next ones', () => {
  for (const tag of ['en', 'fr', 'de', 'id', 'it', 'ja', 'ko', 'pt-BR', 'es', 'zh-Hans', 'ro', 'pl', 'ru', 'uk', 'tr', 'zh-Hant']) {
    const rules = new Intl.PluralRules(tag)
    const wide = new Set<string>(['other'])
    for (let n = 0; n < 10_000; n++) wide.add(rules.select(n))
    expect([tag, reachableCategories(tag).sort()]).toEqual([tag, [...wide].sort()])
  }
})

test('the kept catalog cap is sized from the real catalog: Devanagari-length text keeps across a reload', () => {
  // qps-Deva stands in for long Devanagari text (a fifth more in filler).
  const deva = pseudoLocale('qps-Deva')
  const bytes = utf8Bytes(JSON.stringify(deva.messages))
  const keys = Object.keys(EN).length
  // Today's catalog with twice the room, and 1,700 keys (the projection
  // with every slice) at today's bytes a key with half again in headroom.
  expect(bytes * 2).toBeLessThanOrEqual(MAX_KEPT_BYTES)
  expect(Math.ceil((bytes / keys) * 1700 * 1.5)).toBeLessThanOrEqual(MAX_KEPT_BYTES)
  // Never above the largest file the loader reads (1 MiB).
  expect(MAX_KEPT_BYTES).toBeLessThanOrEqual(1024 * 1024)
})
