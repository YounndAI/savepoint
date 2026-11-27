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

// Checks for tests and scripts/i18n-check.mjs only, never loaded by the mod:
// price words per language and the source scans.

import { CATEGORIES, isPlural, type Entry } from './check'
import type { EnEntry } from './en'
import { parseTag } from './resolve'

// Price and money words, per language. A backstop for native review, not a
// replacement: words with common plain meanings ("cher" dear, "costa" coast,
// "günstig" favourable) are listed only inside phrases.
export const PRICE_WORDS: Record<string, string[]> = {
  en: ['price', 'prices', 'pricing', 'cost', 'costs', 'costly', 'cheap', 'cheaper', 'cheapest', 'expensive', 'money', 'pay', 'paid', 'payment', 'dollar', 'dollars', 'bill', 'billed', 'billing', 'invoice', 'spend', 'spent', 'spending', 'fee', 'fees', 'charged', 'credits', 'budget', 'expense', 'expenses', 'tariff', 'free of charge', 'no charge', 'cent', 'cents', 'usd', 'eur'],
  fr: ['prix', 'coût', 'coûts', 'coûte', 'coûter', 'moins cher', 'plus cher', 'payer', 'payant', 'paiement', 'argent', 'facture', 'facturé', 'facturation', 'dépense', 'dépenses', 'dépenser', 'tarif', 'tarifs', 'frais', 'gratuit', 'gratuite', 'gratuitement', 'gratuits', 'gratuites', 'payante', 'payantes', 'moins chère', 'plus chère', 'coûteux', 'coûteuse', 'crédits'],
  de: ['preis', 'preise', 'kosten', 'kostet', 'kostenlos', 'kostenpflichtig', 'billig', 'billiger', 'günstiger', 'preiswert', 'teuer', 'teurer', 'bezahlen', 'zahlung', 'geld', 'rechnung', 'ausgaben', 'gebühr', 'gebühren', 'gesamtkosten', 'gratis', 'kostenfrei', 'gebührenfrei', 'kostengünstig', 'bezahlung'],
  es: ['precio', 'precios', 'coste', 'costo', 'cuesta', 'barato', 'más barato', 'más caro', 'pagar', 'pago', 'dinero', 'factura', 'gasto', 'gastos', 'gastar', 'tarifa', 'gratis', 'gratuito', 'gratuita', 'costes', 'costos', 'gratuitos', 'gratuitas', 'más barata', 'más económico', 'más económica', 'créditos'],
  it: ['prezzo', 'prezzi', 'costo', 'costi', 'costa meno', 'costa di più', 'economico', 'più caro', 'pagare', 'pagamento', 'soldi', 'denaro', 'fattura', 'spendere', 'tariffa', 'gratis', 'gratuito', 'gratuita', 'gratuiti', 'gratuite', 'costano meno', 'più economico', 'più economica', 'spese', 'crediti'],
  'pt-BR': ['preço', 'preços', 'custo', 'custa', 'barato', 'mais barato', 'mais caro', 'pagar', 'pagamento', 'dinheiro', 'fatura', 'gasto', 'gastos', 'gastar', 'tarifa', 'grátis', 'gratis', 'gratuito', 'gratuita', 'de graça', 'custos', 'gratuitos', 'gratuitas', 'cobrança', 'mais econômico', 'mais econômica', 'créditos'],
  ro: ['preț', 'preţ', 'prețul', 'prețuri', 'cost', 'costă', 'costuri', 'ieftin', 'ieftină', 'mai ieftin', 'scump', 'scumpă', 'plată', 'plăți', 'plăti', 'bani', 'factură', 'cheltuială', 'cheltuieli', 'cheltui', 'tarif', 'gratuit', 'gratuită', 'gratis', 'prețului', 'preţuri', 'preţul', 'costul', 'gratuite', 'plătește', 'plăteşte', 'taxe', 'credite'],
  id: ['harga', 'biaya', 'murah', 'mahal', 'bayar', 'pembayaran', 'uang', 'tagihan', 'tarif', 'gratis', 'berbayar', 'membayar', 'cuma-cuma', 'ongkos', 'pengeluaran'],
  ja: ['価格', '料金', '費用', 'コスト', '値段', '支払', 'お金', '請求', '安く', '安い', '課金', '有料', '無料', '安価', '無償', '有償', '予算'],
  ko: ['가격', '비용', '요금', '저렴', '비싸', '결제', '지불', '청구', '유료', '무료', '과금', '무상', '유상', '공짜', '예산', '크레딧'],
  'zh-Hans': ['价格', '费用', '成本', '便宜', '昂贵', '付款', '支付', '账单', '花费', '收费', '计费', '免费', '付费', '扣费', '预算'],
  'zh-Hant': ['價格', '費用', '成本', '便宜', '昂貴', '付款', '支付', '帳單', '花費', '收費', '計費', '免費', '付費', '扣費', '預算', '賬單'],
}

// The word list for a tag, whatever its case ("pt-br" finds pt-BR), else
// the nearest shorter tag ("zh-Hans-CN" finds zh-Hans), else a list of the
// same language ("fr-CA" finds fr, "pt-PT" finds pt-BR). Chinese goes by
// script: zh-Hant, zh-TW and zh-HK get the Traditional list.
export function priceWordsFor(tag: string): string[] {
  const zh = parseTag(tag.toLowerCase())
  if (zh?.lang === 'zh') return PRICE_WORDS[zh.script === 'hant' ? 'zh-Hant' : 'zh-Hans']!
  const keys = Object.keys(PRICE_WORDS)
  const parts = tag.toLowerCase().split('-')
  for (let n = parts.length; n > 0; n--) {
    const want = parts.slice(0, n).join('-')
    const own = keys.find(k => k.toLowerCase() === want)
    if (own !== undefined) return PRICE_WORDS[own]!
  }
  const same = keys.find(k => k.toLowerCase().split('-')[0] === parts[0])
  return same === undefined ? [] : PRICE_WORDS[same]!
}

// Scripts written without spaces between words: a word there is found
// anywhere in the text. Devanagari is written with spaces, so it gets word
// boundaries (मूल्य is not a hit inside मूल्यांकन, "evaluation"). Korean
// attaches particles to words (비용이), so it matches inside words.
const NO_SPACES = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u

// Every text in an entry; anything that is not text is skipped, never thrown on.
function textsOf(e: unknown): string[] {
  if (typeof e === 'string') return [e]
  if (!e || typeof e !== 'object' || Array.isArray(e)) return []
  const o = e as any
  if (!isPlural(o)) return [o.full, o.short].filter((x): x is string => typeof x === 'string')
  return [...CATEGORIES, 'over'].flatMap(c => textsOf((o as any)[c]))
}

// English words always count too: an untranslated "cost" is still a price word.
export function bannedHits(tag: string, messages: Record<string, Entry | EnEntry | unknown>, extra: string[] = []): { key: string; word: string }[] {
  const words = [...new Set([...priceWordsFor(tag), ...PRICE_WORDS.en!, ...extra])]
  const out: { key: string; word: string }[] = []
  if (!messages || typeof messages !== 'object') return out
  for (const [key, e] of Object.entries(messages)) {
    const text = textsOf(e).join('\n').normalize('NFC')
    for (const w of words) {
      const word = w.normalize('NFC')
      const isHit = NO_SPACES.test(word) ? text.includes(word) : new RegExp(`(?<![\\p{L}\\p{N}\\p{M}])${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+')}(?![\\p{L}\\p{N}\\p{M}])`, 'iu').test(text)
      if (isHit) out.push({ key, word: w })
    }
  }
  return out
}

// ---- source scans ---------------------------------------------------------

// Comments are blanked (same length, line breaks kept) before scanning, so a
// t('x') in a comment is not a use.
export function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\/|(^|[^:\\'"`])\/\/[^\n]*/g, (m, pre: string | undefined) => (pre ?? '') + m.slice((pre ?? '').length).replace(/[^\n]/g, ' '))
}

// The key-use scan over source text: t('x'), ts('x') and ref('x') with a
// literal first argument. A call with anything else is reported as dynamic.
// Files with their own local t() (not imported from i18n) are skipped by the caller.
const CALL = /(?<![\w$.])(t|ts|ref)\(\s*/g

export function findKeyUses(src: string): { keys: string[]; dynamic: string[] } {
  const keys: string[] = []
  const dynamic: string[] = []
  const code = stripComments(src)
  for (const m of code.matchAll(CALL)) {
    const rest = code.slice(m.index! + m[0].length)
    const lit = /^'([^'\\\n]+)'|^"([^"\\\n]+)"/.exec(rest)
    if (lit) keys.push(lit[1] ?? lit[2]!)
    else dynamic.push(`${m[1]}(${rest.slice(0, 40).split('\n')[0]}`)
  }
  return { keys, dynamic }
}

// Whether a source imports the i18n t/ts/ref (only those files are scanned for keys).
export function usesI18n(src: string): boolean {
  return /from\s+['"]\.{1,2}\/(?:[\w-]+\/)*i18n(?:\/index)?['"]/.test(src)
}

// Catalog keys across the sources: unused and unknown keys flagged. One key
// may be used in several places (full and short forms, a shared label).
export function checkKeyUses(sources: Record<string, string>, catalog: Record<string, unknown>) {
  const seen = new Set<string>()
  const unknown: string[] = []
  const dynamic: string[] = []
  for (const [file, src] of Object.entries(sources)) {
    const r = findKeyUses(src)
    for (const k of r.keys) {
      if (!Object.hasOwn(catalog, k)) unknown.push(`${file}: ${k}`)
      seen.add(k)
    }
    for (const d of r.dynamic) dynamic.push(`${file}: ${d}`)
  }
  return { unused: Object.keys(catalog).filter(k => !seen.has(k)), unknown, dynamic }
}

// Design guard: code must never parse what t()/ts()/tr() returned (compare
// it, search it, match it, key a table by it), because the text changes with
// the language. Decisions go by ids. Finds:
// - `t(...)` results used with ===, !==, .startsWith, .endsWith, .includes,
//   .indexOf, .match, .search, .split or .test, or compared from the left;
// - `t(...)` passed to .split, .startsWith, .includes, .get, .has and the like;
// - a variable assigned from t/ts/tr, then compared, searched or used as a key;
// - with `english` (the English catalog's texts), a string literal equal to
//   one of them in a comparison or a search (`label === 'Saving…'`).
const PARSE = /(?<![\w$.])(?:t|ts|tr)\([^()\n]*(?:\([^()\n]*\)[^()\n]*)*\)\s*(?:[!=]==?|\.(?:startsWith|endsWith|includes|indexOf|match|matchAll|search|split|test)\()|(?:[!=]==?\s*|\.test\(\s*)(?<![\w$.])(?:t|ts|tr)\(/g
const SEARCHES = 'startsWith|endsWith|includes|indexOf|lastIndexOf|match|matchAll|search|split|replace|replaceAll|test|get|has|set'
const AS_ARG = new RegExp(String.raw`\.(?:${SEARCHES})\(\s*(?:t|ts|tr)\(`, 'g')
// An object keyed by shown text: `{ [t('x')]: 1 }` or a lookup `o[t('x')]`.
const KEYED = /[\w$)\]]\s*\[\s*(?:t|ts|tr)\(|\[\s*(?:t|ts|tr)\([^\]\n]*\]\s*:/g
const ASSIGNED = /(?:\b(?:const|let|var)\s+)?\b([A-Za-z_$][\w$]*)\s*(?::\s*[\w<>[\]| ]+)?=\s*(?:t|ts|tr)\(/g
const LITERAL = /'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"/g

function lineOf(code: string, at: number) {
  return code.slice(0, at).split('\n').length
}

// Texts an English literal must not be compared with or searched for: whole
// texts, and the runs between placeholders ("not committed" of "{n} not
// committed"), each with a letter and a space, a capital or a non-ASCII mark.
export function englishTexts(catalog: Record<string, unknown>): Set<string> {
  const out = new Set<string>()
  for (const e of Object.values(catalog))
    for (const x of textsOf(e))
      for (const run of x.split(/\{[^}]*\}/)) {
        const s = x.includes('{') ? run.trim() : run
        if (/[A-Za-z]/.test(s) && /[\sA-Z\u0080-\uffff]/.test(s)) out.add(s)
      }
  return out
}

export function findParsedText(src: string, english?: ReadonlySet<string>): string[] {
  const code = stripComments(src)
  const hits = new Map<string, string>()
  const add = (at: number, what: string) => {
    const k = `${lineOf(code, at)}:${at}`
    if (![...hits.keys()].some(h => h.split(':')[0] === k.split(':')[0])) hits.set(k, `line ${lineOf(code, at)}: ${what.slice(0, 60)}`)
  }
  for (const m of code.matchAll(PARSE)) add(m.index!, m[0])
  for (const m of code.matchAll(AS_ARG)) add(m.index!, m[0])
  for (const m of code.matchAll(KEYED)) add(m.index!, m[0])
  const names = new Set<string>()
  for (const m of code.matchAll(ASSIGNED)) if (!['t', 'ts', 'tr', 'ref'].includes(m[1]!)) names.add(m[1]!)
  for (const n of names) {
    const id = n.replace(/\$/g, '\\$')
    const use = new RegExp(String.raw`(?<![\w$.])${id}\s*[!=]==?|[!=]==?\s*${id}(?![\w$])|(?<![\w$.])${id}\.(?:${SEARCHES})\(|\.(?:${SEARCHES})\(\s*${id}\s*[,)]|\bswitch\s*\(\s*${id}\s*\)|[\w$)\]]\s*\[\s*${id}\s*\]|\[\s*${id}\s*\]\s*:`, 'g')
    for (const m of code.matchAll(use)) add(m.index!, m[0])
  }
  if (english && english.size > 0) {
    for (const m of code.matchAll(LITERAL)) {
      const text = m[1] ?? m[2] ?? ''
      let value = text
      try {
        value = JSON.parse(`"${text.replace(/\\'/g, "'").replace(/"/g, '\\"')}"`)
      } catch {}
      // A start of a text ('Nothing to keep'), or two or more words anywhere in one ('not committed').
      const isPart = value.length >= 4 && /\s/.test(value) && [...english].some(e => e.startsWith(value) || (/\S\s+\S/.test(value) && e.includes(value)))
      if (!english.has(value) && !isPart) continue
      const before = code.slice(Math.max(0, m.index! - 24), m.index!)
      const after = code.slice(m.index! + m[0].length, m.index! + m[0].length + 6)
      const isCompared = /(?:[!=]==?|\bcase)\s*$/.test(before) || /^\s*[!=]==?/.test(after) || new RegExp(String.raw`\.(?:${SEARCHES})\(\s*$`).test(before)
      if (isCompared) add(m.index!, `${before.trim().slice(-12)} ${m[0]}`)
    }
  }
  // A line marked `i18n-measure` reads shown text only to measure its width,
  // never to decide what it means; the marker says so in review.
  const lines = src.split('\n')
  const isMeasured = (k: string) => /\bi18n-measure\b/.test(lines[Number(k.split(':')[0]) - 1] ?? '')
  return [...hits.entries()].filter(([k]) => !isMeasured(k)).sort((a, b) => Number(a[0].split(':')[1]) - Number(b[0].split(':')[1])).map(([, v]) => v)
}

// The string literals of a source, nested template literals included: a
// small lexer (quotes, templates with ${...} at any depth, comments, regex
// literals), so one nested template cannot throw the rest of a file out of
// step. text: the literal's own characters, ${...} removed.
export type Literal = { at: number; end: number; text: string; isTemplate: boolean }
const REGEX_BEFORE = /(?:^|[(,=:[!&|?{};+\-*%<>~^]|\breturn|\btypeof|\bcase|\bin|\bof)\s*$/

export function literalsOf(src: string): Literal[] {
  const out: Literal[] = []
  const n = src.length
  const quoted = (from: number): number => {
    const q = src[from]
    let j = from + 1
    while (j < n && src[j] !== q && src[j] !== '\n') j += src[j] === '\\' ? 2 : 1
    out.push({ at: from, end: j + 1, text: src.slice(from + 1, j), isTemplate: false })
    return j + 1
  }
  // A template from the backtick at `from`; returns the index after it.
  const template = (from: number): number => {
    let j = from + 1
    let text = ''
    while (j < n && src[j] !== '`') {
      if (src[j] === '\\') {
        text += src.slice(j, j + 2)
        j += 2
      } else if (src[j] === '$' && src[j + 1] === '{') j = code(j + 2, true)
      else text += src[j++]
    }
    out.push({ at: from, end: j + 1, text, isTemplate: true })
    return j + 1
  }
  // Code from `from` to the closing brace at depth 0 (isInner) or the end.
  const code = (from: number, isInner: boolean): number => {
    let j = from
    let depth = 0
    while (j < n) {
      const c = src[j]!
      if (c === '/' && src[j + 1] === '/') {
        while (j < n && src[j] !== '\n') j++
      } else if (c === '/' && src[j + 1] === '*') {
        const e = src.indexOf('*/', j + 2)
        j = e < 0 ? n : e + 2
      } else if (c === "'" || c === '"') j = quoted(j)
      else if (c === '`') j = template(j)
      else if (c === '/' && REGEX_BEFORE.test(src.slice(Math.max(0, j - 12), j))) {
        let k = j + 1
        let isClass = false
        while (k < n && src[k] !== '\n' && (isClass || src[k] !== '/')) {
          if (src[k] === '\\') k++
          else if (src[k] === '[') isClass = true
          else if (src[k] === ']') isClass = false
          k++
        }
        j = k + 1
      } else if (c === '{') {
        depth++
        j++
      } else if (c === '}') {
        if (depth === 0 && isInner) return j + 1
        depth--
        j++
      } else j++
    }
    return j
  }
  let i = 0
  while (i < n) i = code(i, false)
  return out.sort((a, b) => a.at - b.at)
}

// The source with every literal's characters and every comment blanked to
// spaces (line breaks kept), so brackets can be read structurally.
function blanked(src: string, lits: readonly Literal[]): string {
  const chars = stripComments(src).split('')
  for (const l of lits) for (let k = l.at + 1; k < l.end - 1 && k < chars.length; k++) if (chars[k] !== '\n') chars[k] = ' '
  return chars.join('')
}

// Calls whose arguments are shown to a person as they are.
const SHOWN_CALL = /\$\.ui\.(?:toast|submit|confirm|notify)\(|(?<![\w$.])say\(/g
// Calls whose text goes to the run log, which stays English.
const LOG_CALL = /(?<![\w$.])(?:noteCompact|logOnce|note|log)\(/g
// JSX attributes whose value is shown.
const SHOWN_ATTR = /\b(?:placeholder|submitLabel|label|title|alt|aria-label|tooltip|hint)=\s*\{?\s*$/

// Design guard (reporting only until the strings move): string literals in
// UI code that look like English words shown to a person, shown JSX
// attribute values and JSX text included, and any word literal handed to a
// toast, submit or say() call. Ids, keys, paths, CSS, colours and anything
// in the allowlist are skipped.
export function findHardcoded(src: string, allow: readonly (string | RegExp)[] = []): string[] {
  const lits = literalsOf(src)
  const code = blanked(src, lits)
  const lineAt = (at: number) => src.slice(0, at).split('\n').length
  const argsOf = (re: RegExp) => {
    const spans: [number, number][] = []
    for (const m of code.matchAll(re)) {
      let depth = 1
      let j = m.index! + m[0].length
      while (j < code.length && depth > 0) {
        if (code[j] === '(') depth++
        else if (code[j] === ')') depth--
        j++
      }
      spans.push([m.index!, j])
    }
    return spans
  }
  const spans = argsOf(SHOWN_CALL)
  const logged = argsOf(LOG_CALL)
  const isAllowed = (s: string) => allow.some(a => (typeof a === 'string' ? a === s : a.test(s)))
  const hits = new Map<number, string>()
  const add = (at: number, s: string) => {
    const line = lineAt(at)
    if (!hits.has(line)) hits.set(line, s.slice(0, 60))
  }
  for (const l of lits) {
    const s = l.text
    if (stripComments(src)[l.at] !== src[l.at]) continue
    const before = code.slice(Math.max(0, l.at - 40), l.at)
    if (/(?:import|from|require\(|(?<![\w$.])(?:t|ts|ref|tr)\(\s*)$/.test(before.trimEnd()) || /from\s*$/.test(before)) continue
    if (isAllowed(s) || logged.some(([a, b]) => l.at > a && l.at < b)) continue
    const after = code.slice(l.end, l.end + 6)
    const isCompared = /(?:[!=]==?|\bcase)\s*$/.test(before) || /^\s*[!=]==?/.test(after)
    const isShownArg = !isCompared && spans.some(([a, b]) => l.at > a && l.at < b) && /[A-Za-z]{3,}/.test(s) && !/^[a-z][\w-]*(?:[.:][\w-]+)+$/.test(s)
    const isAttr = SHOWN_ATTR.test(before) && /[A-Za-z]{2,}/.test(s)
    if (!isShownArg && !isAttr) {
      if (!/[A-Za-z]{2,}\s+[A-Za-z]{2,}/.test(s) && !/^[A-Z][a-z]+[.!?…]?$/.test(s)) continue
      if (/^[\w.-]+$/.test(s) && !/^[A-Z][a-z]+$/.test(s)) continue
      if (/^(?:#|\.|\/|https?:|[a-z-]+:\s|M\d|<)/.test(s)) continue
    }
    add(l.at, s)
  }
  // JSX text: words between a capitalised element's opening and closing tags.
  for (const m of code.matchAll(/<([A-Z][\w.]*)(?:\s[^<>{}]*)?>([^<>{}]+)<\/\1>/g)) {
    const s = src.slice(m.index! + m[0].indexOf('>') + 1, m.index! + m[0].lastIndexOf('</')).trim()
    if (!/[A-Za-z]{2,}/.test(s) || isAllowed(s)) continue
    add(m.index!, s)
  }
  return [...hits.entries()].sort((a, b) => a[0] - b[0]).map(([line, s]) => `line ${line}: ${s}`)
}
