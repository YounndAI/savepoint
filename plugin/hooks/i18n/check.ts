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

// Pure checks on language files: shape, placeholder and plural-category
// parity with English. The loader runs validateLocale on every file; the
// price words and source scans live in guards.ts (tests and scripts only).

import type { EnEntry } from './en'

export type Text = string | { full: string; short?: string }
export type PluralEntry = { plural: string; cap?: number; zero?: Text; one?: Text; two?: Text; few?: Text; many?: Text; other: Text; over?: Text }
export type Entry = Text | PluralEntry
export type LocaleFile = { tag: string; endonym: string; aliases: string[]; intl?: string; messages: Record<string, Entry> }

// drop: the key is not used and English shows instead. A kept problem still
// fails the release check.
export type Problem = { key: string | null; reason: string; drop: boolean }

export const CATEGORIES = ['zero', 'one', 'two', 'few', 'many', 'other'] as const

// A placeholder: {name}. The renderer, the checks and the English catalog
// test all use this one pattern.
export const SLOT = /\{([A-Za-z][A-Za-z0-9_]*)\}/g

// At most this many problems are kept per file; the rest are counted.
export const MAX_PROBLEMS = 50

export function isPlural(e: unknown): e is PluralEntry {
  return !!e && typeof e === 'object' && typeof (e as any).plural === 'string'
}

function isText(e: unknown): e is Text {
  if (typeof e === 'string') return true
  if (!e || typeof e !== 'object' || Array.isArray(e)) return false
  const o = e as any
  return typeof o.full === 'string' && (o.short === undefined || typeof o.short === 'string') && Object.keys(o).every(k => k === 'full' || k === 'short')
}

export function slotsOf(s: string): Set<string> {
  const out = new Set<string>()
  for (const m of s.matchAll(SLOT)) out.add(m[1]!)
  return out
}

function textSlots(t: Text): Set<string> {
  return typeof t === 'string' ? slotsOf(t) : new Set([...slotsOf(t.full), ...(t.short === undefined ? [] : slotsOf(t.short))])
}

function same(a: Set<string>, b: Set<string>) {
  return a.size === b.size && [...a].every(x => b.has(x))
}

const fmt = (s: Set<string>) => (s.size ? [...s].sort().map(x => `{${x}}`).join(' ') : 'none')
const fullOf = (t: Text) => (typeof t === 'string' ? t : t.full)
const formsOf = (t: Text) => (typeof t === 'string' ? [t] : [t.full, ...(t.short === undefined ? [] : [t.short])])

// Slots English uses in an entry, plural argument included, {max} excluded.
export function entrySlots(e: EnEntry | Entry): Set<string> {
  if (!isPlural(e)) return textSlots(e as Text)
  const out = new Set<string>([e.plural])
  for (const c of [...CATEGORIES, 'over'] as const) {
    const b = (e as any)[c] as Text | undefined
    if (b !== undefined) for (const x of textSlots(b)) if (x !== 'max') out.add(x)
  }
  return out
}

// One Intl.PluralRules per locale and what it chooses, worked out once.
type PluralInfo = { rules: Intl.PluralRules | null; all: string[]; reach: Map<number, string[]> }
const PLURALS = new Map<string, PluralInfo>()
function pluralInfo(tag: string): PluralInfo {
  let p = PLURALS.get(tag)
  if (p) return p
  try {
    const rules = new Intl.PluralRules(tag)
    p = { rules, all: [...rules.resolvedOptions().pluralCategories], reach: new Map() }
  } catch {
    p = { rules: null, all: ['one', 'other'], reach: new Map() }
  }
  PLURALS.set(tag, p)
  return p
}

export function pluralCategories(tag: string): string[] {
  return [...pluralInfo(tag).all]
}

// Counts below this are checked for an uncapped count. A category that only
// far larger counts choose (French, Spanish, Italian and Portuguese `many`
// starts at a million) is optional there: without it `other` shows.
export const UNCAPPED_LIMIT = 10_000

// Integer plural rules decide by n below 100, n % 10 and n % 100 (the
// million rules lie past UNCAPPED_LIMIT anyway), so 0..199 meets every
// category 0..9999 does; a test checks that for the launch languages.
const SCAN_TOP = 199

// Categories a count needs: those its rules choose for 0..cap (then `over`
// takes over), or for 0..9999 when English sets no cap. `other` always.
export function reachableCategories(tag: string, cap?: number): string[] {
  const p = pluralInfo(tag)
  const top = Math.min(cap !== undefined && cap < UNCAPPED_LIMIT ? Math.max(0, Math.floor(cap)) : UNCAPPED_LIMIT - 1, SCAN_TOP)
  const hit = p.reach.get(top)
  if (hit) return [...hit]
  if (!p.rules) return [...p.all]
  const out = new Set<string>(['other'])
  for (let n = 0; n <= top; n++) out.add(p.rules.select(n))
  const list = p.all.filter(c => out.has(c))
  p.reach.set(top, list)
  return [...list]
}

// Private-use tags (qaa-qtz, x-...): pseudo-locales and test files.
const PRIVATE_TAG = /^(?:x-|q[a-t][a-z](?:-|$))/i

// A usable Intl tag: one ICU has data for (never a silent fallback to the
// host's rules, as "zz" gets), naming the file's language. A private-use
// tag may name any supported locale, but only as an explicit "intl".
export function intlOk(intl: unknown, tag: string, isOverride = false): boolean {
  if (typeof intl !== 'string' || isBlank(intl)) return false
  try {
    const [canon] = Intl.getCanonicalLocales(intl)
    if (!canon || Intl.PluralRules.supportedLocalesOf([canon]).length === 0) return false
    if (canon.split('-')[0]!.toLowerCase() === tag.split('-')[0]!.toLowerCase()) return true
    return isOverride && PRIVATE_TAG.test(tag)
  } catch {
    return false
  }
}

// Characters XML forbids (the picker and every view are SVG), DEL, unpaired
// surrogates, and what breaks one drawn line or turns it around: tab, line
// breaks, the line and paragraph separators, bidi embeddings, overrides and
// isolates; C1 controls (NEL among them), the soft hyphen, the zero-width
// space, word joiner and invisible operators, the byte order mark inside
// text, the direction marks (LRM, RLM, ALM), interlinear annotation marks
// and tag characters (U+E0000-E007F). Text holding one is dropped and
// English shows. ZWNJ and ZWJ (U+200C, U+200D) stay: Devanagari and emoji need them.
export const BAD_CHARS = /[\u0000-\u001F\u007F-\u009F\u00AD\u061C\u200B\u200E\u200F\u2028\u2029\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff\ufff9-\ufffb\ufffe\uffff]|\uDB40[\uDC00-\uDC7F]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/
// Marks that draw nothing on their own and that BAD_CHARS lets through:
// ZWNJ, ZWJ, the grapheme joiner, variation selectors, Hangul fillers,
// Mongolian selectors, Khmer inherent vowels.
const INVISIBLE = /[\u034F\u115F\u1160\u17B4\u17B5\u180B-\u180F\u200C\u200D\u3164\uFE00-\uFE0F\uFFA0]/g
// Nothing to see: empty, spaces, or only marks that draw nothing.
export function isBlank(s: string) {
  return s.replace(INVISIBLE, '').trim() === ''
}
// Longer than this (UTF-16 units) is dropped: a message, and a name (endonym or alias).
// The longest English message is about 125.
export const MAX_TEXT = 1000
export const MAX_NAME = 64

function checkEntry(key: string, en: EnEntry, e: unknown, intlTag: string): Problem[] {
  const bad = (reason: string): Problem[] => [{ key, reason, drop: true }]
  const want = entrySlots(en)
  if (!isPlural(en)) {
    if (!isText(e)) return bad('not text: a string or { full, short }')
    const forms = formsOf(e)
    if (forms.some(isBlank) && fullOf(en as Text).trim() !== '') return bad('empty text')
    if (forms.some(f => BAD_CHARS.test(f))) return bad('a control character')
    if (forms.some(f => f.length > MAX_TEXT)) return bad(`longer than ${MAX_TEXT} characters`)
    if (!same(slotsOf(forms[0]!), want)) return bad(`placeholders ${fmt(slotsOf(forms[0]!))}, English has ${fmt(want)}`)
    // The short form stands in for the full one, so it keeps every placeholder (English shorts do).
    for (const f of forms.slice(1)) {
      const have = slotsOf(f)
      for (const x of have) if (!want.has(x)) return bad(`short form has {${x}}, English has ${fmt(want)}`)
      for (const x of want) if (!have.has(x)) return bad(`short form leaves out {${x}}`)
    }
    return []
  }
  if (!isPlural(e)) return bad(`not a plural on {${en.plural}}`)
  if (e.plural !== en.plural) return bad(`plural on {${e.plural}}, English counts {${en.plural}}`)
  if ((e as any).cap !== undefined) return bad('cap belongs to English only')
  for (const k of Object.keys(e)) if (k !== 'plural' && k !== 'over' && !(CATEGORIES as readonly string[]).includes(k)) return bad(`unknown field "${k}"`)
  if ((e as any).other === undefined) return bad('missing plural category "other"')
  // Each branch is rendered on its own, so each must stand on its own: no
  // blank form, and every placeholder English needs besides the count (a
  // branch may leave the count out: "one line").
  const enOther = (en as any).other as Text
  const needEach = new Set([...slotsOf(fullOf(enOther))].filter(x => x !== en.plural && x !== 'max'))
  const enOver = (en as any).over as Text | undefined
  const needOver = enOver === undefined ? new Set<string>() : new Set([...slotsOf(fullOf(enOver))].filter(x => x !== en.plural))
  const branches: [string, unknown][] = Object.entries(e).filter(([k]) => k !== 'plural')
  for (const [k, b] of branches) {
    if (!isText(b)) return bad(`branch "${k}" is not text`)
    if (formsOf(b).some(isBlank)) return bad(`branch "${k}" is empty`)
    if (formsOf(b).some(f => BAD_CHARS.test(f))) return bad(`branch "${k}" has a control character`)
    if (formsOf(b).some(f => f.length > MAX_TEXT)) return bad(`branch "${k}" is longer than ${MAX_TEXT} characters`)
    for (const x of textSlots(b)) if (!want.has(x) && !(k === 'over' && x === 'max')) return bad(`branch "${k}" has {${x}}, English has ${fmt(want)}`)
    const need = k === 'over' ? needOver : needEach
    // Full and short forms alike: ts() shows the short one.
    const [full, short] = formsOf(b)
    for (const x of need) if (!slotsOf(full!).has(x)) return bad(`branch "${k}" leaves out {${x}}`)
    if (short !== undefined) for (const x of need) if (!slotsOf(short).has(x)) return bad(`branch "${k}" short form leaves out {${x}}`)
  }
  const used = new Set([e.plural, ...branches.flatMap(([, b]) => [...textSlots(b as Text)]).filter(x => x !== 'max')])
  if (!same(used, want)) return bad(`placeholders ${fmt(used)}, English has ${fmt(want)}`)
  if (en.over !== undefined && e.over === undefined) return bad('missing "over" (English caps this count)')
  if (en.over === undefined && e.over !== undefined) return bad('"over" without a cap in English')
  const out: Problem[] = []
  const need = reachableCategories(intlTag, en.cap)
  for (const c of need) if ((e as any)[c] === undefined) out.push({ key, reason: `missing plural category "${c}"`, drop: false })
  // A category the count never reaches: one the rules never choose, or, for
  // a capped count, one no count up to the cap chooses. zero is also allowed
  // as an exact 0 (pt-BR "0 alterações"), so it is never reported.
  const isCapped = en.cap !== undefined && en.cap < UNCAPPED_LIMIT
  const can = isCapped ? need : pluralCategories(intlTag)
  for (const c of CATEGORIES) {
    if (c === 'zero' || (e as any)[c] === undefined || can.includes(c)) continue
    out.push({ key, reason: isCapped ? `plural category "${c}" is never chosen for counts up to ${en.cap} in ${intlTag}` : `plural category "${c}" is never chosen in ${intlTag}`, drop: false })
  }
  return out
}

// Shape first (a bad shape rejects the file), then each message against English.
export function validateLocale(raw: unknown, en: Record<string, EnEntry>): { file: LocaleFile | null; problems: Problem[]; more: number } {
  const o = raw as any
  const fail = (reason: string) => ({ file: null, problems: [{ key: null, reason, drop: true }], more: 0 })
  if (!o || typeof o !== 'object' || Array.isArray(o)) return fail('not a JSON object')
  // At most 35 characters: more than any locale tag needs.
  if (typeof o.tag !== 'string' || o.tag.length > 35 || !/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(o.tag)) return fail('missing or bad "tag"')
  if (typeof o.endonym !== 'string' || isBlank(o.endonym)) return fail('missing "endonym"')
  if (BAD_CHARS.test(o.endonym)) return fail('"endonym" has a control character or line break')
  if (o.endonym.trim().length > MAX_NAME) return fail(`"endonym" is longer than ${MAX_NAME} characters`)
  if (o.aliases !== undefined && (!Array.isArray(o.aliases) || o.aliases.some((a: unknown) => typeof a !== 'string'))) return fail('"aliases" must be a list of strings')
  if (o.intl !== undefined && typeof o.intl !== 'string') return fail('"intl" must be a string')
  if (!o.messages || typeof o.messages !== 'object' || Array.isArray(o.messages)) return fail('missing "messages"')
  const problems: Problem[] = []
  let more = 0
  const add = (p: Problem) => {
    if (problems.length < MAX_PROBLEMS) problems.push(p)
    else more++
  }
  // One effective locale for checks and formatting: a bad override is reported and the tag used.
  let intl: string | undefined
  if (o.intl !== undefined) {
    if (intlOk(o.intl, o.tag, true)) intl = o.intl
    else add({ key: null, reason: `"intl" ${JSON.stringify(String(o.intl).slice(0, 20))} is not a locale for ${o.tag}; ${o.tag} used`, drop: false })
  }
  if (intl === undefined && !intlOk(o.tag, o.tag)) add({ key: null, reason: `tag ${o.tag} is not a known locale; English number rules used`, drop: false })
  const intlTag = intl ?? o.tag
  const messages: Record<string, Entry> = {}
  for (const [key, e] of Object.entries(o.messages as Record<string, unknown>)) {
    if (!Object.hasOwn(en, key)) {
      add({ key, reason: 'unknown key', drop: true })
      continue
    }
    const ps = checkEntry(key, en[key]!, e, intlTag)
    for (const p of ps) add(p)
    if (!ps.some(p => p.drop)) messages[key] = e as Entry
  }
  for (const key of Object.keys(en)) if (!Object.hasOwn(o.messages, key)) add({ key, reason: 'missing', drop: false })
  const aliases: string[] = []
  for (const a of (o.aliases ?? []) as string[]) {
    if (BAD_CHARS.test(a)) add({ key: null, reason: 'an alias has a control character; left out', drop: false })
    else if (a.trim().length > MAX_NAME) add({ key: null, reason: `an alias is longer than ${MAX_NAME} characters; left out`, drop: false })
    else if (!isBlank(a)) aliases.push(a.trim())
  }
  const file: LocaleFile = { tag: o.tag, endonym: o.endonym.trim(), aliases, ...(intl ? { intl } : {}), messages }
  return { file, problems, more }
}
