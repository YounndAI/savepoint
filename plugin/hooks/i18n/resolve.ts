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

export type Candidate = { readonly tag: string; readonly names: readonly string[] }

const LEGACY: Record<string, string> = {
  in: 'id', iw: 'he', ji: 'yi', jw: 'jv',
  eng: 'en', fra: 'fr', fre: 'fr', deu: 'de', ger: 'de', spa: 'es', ita: 'it', por: 'pt', ron: 'ro', rum: 'ro', ind: 'id', jpn: 'ja', kor: 'ko', zho: 'zh', chi: 'zh', cmn: 'zh', gan: 'zh',
}
const HANT_LANGS = new Set(['yue', 'nan', 'hak', 'lzh'])
const HANT_EXT = new Set([...HANT_LANGS, 'min'])
const HANT_VARIANTS = new Set(['hakka', 'guoyu'])
const HANT_REGION = new Set(['tw', 'hk', 'mo'])
const HANT_WORDS = new RegExp(
  [
    'traditional', 'traditionnel', 'tradicional', 'tradizionale', 'traditionell', 'tradisional',
    '繁', '正體', '正体', 'hant', '\\bcht\\b', 'taiwan', 'hong ?kong', 'maca[uon]', '臺灣', '台灣', '台湾', '臺湾', '香港', '澳門', '澳门',
    '粵', '粤', '國語', 'guoyu', '[ck]anton', '廣東', '広東', '广东', 'min[- _]?nan', 'hokkien', 'hakka', '客家', '閩南', '闽南', '文言', 'classical',
    '[台臺][語语話话]',
    '\u30de\u30ab\u30aa', '\u30bf\u30a4\u30ef\u30f3', '\u30db\u30f3\u30b3\u30f3', '\u30ab\u30f3\u30c8\u30f3',
    '\uc815\uccb4',
    '번체', '대만', '홍콩', '마카오', '광둥', '객가', '민난', '호키엔',
    '(?:^|[^a-z])(?:tw|hk|mo)(?:$|[^a-z])',
  ].join('|'),
  'i',
)

export function fold(s: string) {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').toLowerCase().trim()
}

export type Parsed = { lang: string; script: string | null; region: string | null; variants: string[]; isScriptSet: boolean }

export function parseTag(s: string): Parsed | null {
  const m = /^([a-z]{2,3})(?:-([a-z]{3}))?(?:-([a-z]{4}))?(?:-([a-z]{2}|\d{3}))?((?:-[a-z0-9]{1,8})*)$/.exec(s)
  if (!m) return null
  let lang = m[1]!
  const ext = m[2] ?? null
  let script = m[3] ?? null
  const region = m[4] ?? null
  const variants = (m[5] ?? '').split('-').filter(Boolean)
  let isHantLang = HANT_LANGS.has(lang)
  if (isHantLang) lang = 'zh'
  lang = LEGACY[lang] ?? lang
  if (lang === 'zh' && ext !== null) {
    if (ext === 'cht') script = script ?? 'hant'
    else if (ext === 'chs') script = script ?? 'hans'
    else if (HANT_EXT.has(ext)) isHantLang = true
  } else if (ext !== null) return null
  if (lang === 'zh' && script === 'bopo') script = 'hant'
  if (lang === 'zh' && script !== 'hans' && script !== 'hant') script = null
  const isScriptSet = script !== null
  if (lang === 'zh' && variants.some(v => HANT_VARIANTS.has(v))) isHantLang = true
  if (lang === 'zh' && script === null) script = isHantLang || (region !== null && HANT_REGION.has(region)) ? 'hant' : 'hans'
  return { lang, script, region, variants, isScriptSet }
}

function codeOf(name: string) {
  return name.replace(/_/g, '-').replace(/[.@].*$/, '')
}

function chineseScript(raw: string, parts: string[]): 'hant' | 'hans' | null {
  const codes = parts.map(p => parseTag(codeOf(fold(p)))).filter((p): p is Parsed => p !== null && p.lang === 'zh')
  const set = codes.filter(p => p.isScriptSet)
  if (set.some(p => p.script === 'hant')) return 'hant'
  if (set.length > 0) return 'hans'
  if (codes.some(p => p.script === 'hant')) return 'hant'
  return HANT_WORDS.test(fold(raw)) ? 'hant' : null
}

export function isTraditionalChinese(input: unknown): boolean {
  if (typeof input !== 'string') return false
  const raw = input.trim()
  if (raw === '') return false
  const parts = [raw, ...raw.split(/[()（）/,;|]/)].map(p => p.trim()).filter(Boolean)
  if (chineseScript(raw, parts) !== 'hant') return false
  return parts.some(p => parseTag(codeOf(fold(p)))?.lang === 'zh') || HANT_WORDS.test(fold(raw))
}

export function resolveIn(input: unknown, files: readonly Candidate[]): string | null {
  if (typeof input !== 'string') return null
  const raw = input.trim()
  if (raw === '') return null
  const parts = [raw, ...raw.split(/[()（）/,;|]/)].map(p => p.trim()).filter(Boolean)
  const script = chineseScript(raw, parts)
  for (const part of parts) {
    const hit = matchOne(part, script, files)
    if (hit) return hit
  }
  return null
}

export function tagIn(tag: string, files: readonly Candidate[]): string | null {
  const lower = tag.toLowerCase()
  for (const f of files) if (f.tag === tag) return f.tag
  for (const f of files) if (f.tag.toLowerCase() === lower) return f.tag
  return null
}

function fit(want: Parsed, have: Parsed): number | null {
  if (have.lang !== want.lang) return null
  if (have.lang === 'zh' && have.script !== want.script) return null
  if (have.lang !== 'zh' && have.script !== null && want.script !== null && have.script !== want.script) return null
  let score = have.region === null ? 4 : have.region === want.region ? 8 : 0
  if (have.lang !== 'zh') score += have.script === want.script ? 2 : have.script === null ? 1 : 0
  if (have.variants.some(v => !want.variants.includes(v))) score -= 1
  return score
}

function matchOne(text: string, script: 'hant' | 'hans' | null, files: readonly Candidate[]): string | null {
  const name = fold(text)
  if (name === '' || name === 'c' || name === 'posix' || name === 'auto') return null
  const code = codeOf(name)
  const want = parseTag(code)
  if (want && want.lang === 'zh' && script !== null) want.script = script
  if (want) {
    const exact = tagIn(code, files)
    if (exact !== null && fit(want, parseTag(exact.toLowerCase())!) !== null) return exact
    let best: { tag: string; score: number } | null = null
    for (const f of files) {
      const have = parseTag(f.tag.toLowerCase())
      const score = have ? fit(want, have) : null
      if (score === null) continue
      if (!best || score > best.score || (score === best.score && f.tag.toLowerCase() < best.tag.toLowerCase())) best = { tag: f.tag, score }
    }
    if (best) return best.tag
    return null
  }
  let isChineseName = false
  for (const f of files) {
    const p = parseTag(f.tag.toLowerCase())
    if (script === 'hant' && p?.lang === 'zh' && p.script !== 'hant') {
      if (f.names.includes(name)) isChineseName = true
      continue
    }
    if (f.names.includes(name)) return f.tag
  }
  if (!isChineseName) return null
  const hant = files.filter(f => {
    const p = parseTag(f.tag.toLowerCase())
    return p?.lang === 'zh' && p.script === 'hant'
  })
  return hant.map(f => f.tag).sort((a, b) => (a.toLowerCase() < b.toLowerCase() ? -1 : 1))[0] ?? null
}
