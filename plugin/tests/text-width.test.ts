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

import { EN } from '../hooks/i18n/en'
import { COPY, FAIL_TEXT } from '../hooks/state'
import { DEVANAGARI_EM, esc, fit, graphemes, graphemesFallback, textW, wrapLines } from '../hooks/svg-kit'

const near = (a: number, b: number) => Math.abs(a - b) < 1e-6

// The measure, cut and wrap as they were before grapheme support, kept as the
// oracle: English text must measure, cut and wrap exactly as before.
const NARROW = new Set([...'iljtfr.,:;|!\'"()[] '])
const WIDE = new Set([...'mwMW@%'])
function oldWide(ch: string) {
  const c = ch.codePointAt(0) ?? 0
  return (c >= 0x1100 && c <= 0x11ff) || (c >= 0x2e80 && c <= 0x303f) || (c >= 0x3040 && c <= 0x30ff) || (c >= 0x3130 && c <= 0x318f) || (c >= 0x3400 && c <= 0x4dbf) || (c >= 0x4e00 && c <= 0x9fff) || (c >= 0xac00 && c <= 0xd7af) || (c >= 0xf900 && c <= 0xfaff) || (c >= 0xff01 && c <= 0xff60) || (c >= 0x20000 && c <= 0x3134f)
}
function oldW(str: string, size = 12, bold = false) {
  let em = 0
  for (const ch of str) {
    if (oldWide(ch)) em += 1
    else if (NARROW.has(ch)) em += 0.3
    else if (WIDE.has(ch)) em += 0.86
    else if (ch >= 'A' && ch <= 'Z') em += 0.64
    else if (ch >= '0' && ch <= '9') em += 0.56
    else if (ch === '…' || ch === '·' || ch === '›' || ch === '‹') em += 0.5
    else em += 0.53
  }
  return em * size * (bold ? 1.06 : 1)
}
function oldFit(s: string, maxW: number, size = 12, bold = false) {
  if (maxW <= 0) return ''
  if (oldW(s, size, bold) <= maxW) return s
  let out = s
  while (out.length > 0 && oldW(`${out}…`, size, bold) > maxW) out = out.slice(0, -1)
  return out.length === 0 ? '' : `${out.trimEnd()}…`
}
// oldFit without the quadratic re-measure: the same per-character sums in the
// same order, read from a table of the em at each UTF-16 cut (a split
// surrogate pair counts as oldW counts it). Checked against oldFit below.
function oldFitFast(s: string, maxW: number, size = 12, bold = false) {
  if (maxW <= 0) return ''
  const k = size * (bold ? 1.06 : 1)
  const at: number[] = [0]
  let em = 0
  for (let i = 0; i < s.length;) {
    const cp = s.codePointAt(i) ?? 0
    if (cp > 0xffff) at.push(em + oldW(s[i] ?? '', 1))
    em += oldW(String.fromCodePoint(cp), 1)
    at.push(em)
    i += cp > 0xffff ? 2 : 1
  }
  if (em * k <= maxW) return s
  let len = s.length
  while (len > 0 && ((at[len] ?? 0) + 0.5) * k > maxW) len--
  return len === 0 ? '' : `${s.slice(0, len).trimEnd()}…`
}
function oldWrap(text: string, maxW: number, size = 12) {
  const out: string[] = []
  for (const para of text.split(String.fromCharCode(10))) {
    let line = ''
    for (const word of para.split(' ')) {
      const next = line === '' ? word : `${line} ${word}`
      if (oldW(next, size) <= maxW) { line = next; continue }
      if (line !== '') out.push(line)
      line = word
      while (oldW(line, size) > maxW && line.length > 1) {
        let cut = line.length - 1
        while (cut > 1 && oldW(line.slice(0, cut), size) > maxW) cut--
        out.push(line.slice(0, cut))
        line = line.slice(cut)
      }
    }
    out.push(line)
  }
  return out
}

// Every string in the English catalog, the band wording table and the
// failure lines, plus fixed samples.
function strings(v: unknown, out: string[] = []): string[] {
  if (typeof v === 'string') out.push(v)
  else if (v && typeof v === 'object') for (const x of Object.values(v as Record<string, unknown>)) strings(x, out)
  return out
}
const SAMPLE = [
  ...strings(EN), ...strings(COPY), ...strings(FAIL_TEXT),
  'Saved at 12:04 · 31 lines', 'Cools in 58 min · 480k to re-read…', 'Launch plan for the spring newsletter',
  'Research notes on reader interviews', 'Automatic saving › Saves at 75%', 'Kept in secure storage.',
  'Continue from my save.', 'Ready to compact', 'supercalifragilisticexpialidocious-and-then-some-more-text',
  'Enregistré à 12:04', 'Gespeichert – Größe', 'Guardado ¿ahora?', 'Simpan sekarang', 'two  spaces', ' lead', 'trail ',
  'line one\nline two that is longer', '❄ Cooling', '✓ Saved', '● ○ ◉',
]

test('the English sample is broad', () => {
  expect(SAMPLE.length).toBeGreaterThan(100)
})

test('English widths are byte-identical to the old measure', () => {
  for (const s of SAMPLE) for (const size of [10, 11, 12, 13]) {
    expect(textW(s, size)).toBe(oldW(s, size))
    expect(textW(s, size, true)).toBe(oldW(s, size, true))
  }
})

const FIT_W = [0, 4, 12, 20, 33, 44, 60, 75, 90, 120, 160, 220, 300, 480]

test('the fast old-fit oracle equals the old fit', () => {
  const cases = [...SAMPLE.filter((_, i) => i % 8 === 0), 'a\u{1F600}b', '\u{20000}\u{20001}xyz', 'mmmmmmmmmm', '']
  const bad: string[] = []
  for (const s of cases) for (const size of [11, 12]) for (const w of FIT_W) for (const bold of [false, true]) {
    const got = oldFitFast(s, w, size, bold)
    const want = oldFit(s, w, size, bold)
    if (got !== want) bad.push(`${JSON.stringify(s)} ${size} ${w} ${bold}: ${JSON.stringify(got)} vs ${JSON.stringify(want)}`)
  }
  expect(cases.length).toBeGreaterThan(20)
  expect(bad).toEqual([])
})

test('English cuts are identical to the old fit', () => {
  // Every case is compared; one expect lists every mismatch (84k expect calls
  // cost seconds on their own).
  const bad: string[] = []
  for (const s of SAMPLE) for (const size of [11, 12]) for (const w of FIT_W) for (const bold of [false, true]) {
    const got = fit(s, w, size, bold)
    const want = oldFitFast(s, w, size, bold)
    if (got !== want) bad.push(`${JSON.stringify(s)} ${size} ${w} ${bold}: ${JSON.stringify(got)} vs ${JSON.stringify(want)}`)
  }
  expect(bad).toEqual([])
})

test('English wraps are identical to the old wrapLines', () => {
  for (const s of SAMPLE) for (const size of [11, 12]) for (const w of [6, 30, 60, 100, 160, 240, 400]) {
    expect(wrapLines(s, w, size)).toEqual(oldWrap(s, w, size))
  }
})

test('Latin widths are unchanged, lowercase accents included', () => {
  expect(near(textW('é', 10), 5.3)).toBe(true)
  expect(near(textW('ß', 10, true), 5.3 * 1.06)).toBe(true)
  expect(near(textW('ă ț ș', 10), oldW('ă ț ș', 10))).toBe(true)
})

test('precomposed and decomposed capitals measure the same', () => {
  expect(near(textW('Ș', 10), 6.4)).toBe(true)
  expect(near(textW('Ș', 10), textW('S\u0326', 10))).toBe(true)
  expect(near(textW('Ä', 10), textW('A\u0308', 10))).toBe(true)
  expect(near(textW('É', 10), textW('E\u0301', 10))).toBe(true)
  expect(near(textW('Ŵ', 10), textW('W', 10))).toBe(true)
  expect(near(textW('Æ', 10), 5.3)).toBe(true)
})

test('combining accents add no width', () => {
  expect(near(textW('é', 10), textW('e', 10))).toBe(true)
  expect(near(textW('Ș', 10), textW('S', 10))).toBe(true)
})

test('no-break spaces are narrow', () => {
  expect(near(textW('\u00A0', 10), 3)).toBe(true)
  expect(near(textW('\u202F', 10), 3)).toBe(true)
  expect(near(textW('480\u00A0k', 10), textW('480 k', 10))).toBe(true)
})

test('CJK, kana, Hangul and full-width punctuation are 1 em', () => {
  expect(near(textW('保存しました', 10), 60)).toBe(true)
  expect(near(textW('저장됨', 10), 30)).toBe(true)
  expect(near(textW('已保存。', 10), 40)).toBe(true)
  expect(near(textW('（）！', 10), 30)).toBe(true)
})

test('CJK symbol, enclosed, compatibility, small-form and extension blocks are 1 em', () => {
  for (const ch of ['ㄅ', 'ㆍ', 'ㇰ', '㈀', '㉑', '㎏', '\uA960', '︐', '︰', '﹐', '\u{2B740}', '\u{31350}']) {
    expect(near(textW(ch, 10), 10)).toBe(true)
  }
})

test('Hangul spelled as jamo is one syllable wide', () => {
  expect(near(textW('\u1100\u1161', 10), 10)).toBe(true)
  expect(near(textW('\u1100\u1161\u11A8', 10), 10)).toBe(true)
  expect(near(textW('가\u11A8', 10), 10)).toBe(true)
  expect(near(textW('\u1100\u1161\u11A8\u1102\u1161', 10), 20)).toBe(true)
})

test('Devanagari letters use the tunable constant and marks do not count as letters', () => {
  expect(near(textW('क', 10), DEVANAGARI_EM * 10)).toBe(true)
  // क + virama + ष = one conjunct cluster; virama is zero.
  expect(near(textW('क\u094Dष', 10), textW('कष', 10))).toBe(true)
  // Nukta and anusvara are zero; vowel sign i (spacing) is narrow.
  expect(near(textW('क\u093C', 10), textW('क', 10))).toBe(true)
  expect(near(textW('ह\u093F\u0902', 10), DEVANAGARI_EM * 10 + 3)).toBe(true)
})

test('emoji are about 1 em, sequences included', () => {
  expect(near(textW('😀', 10), 10)).toBe(true)
  expect(near(textW('👍🏽', 10), 10)).toBe(true)
  expect(near(textW('👩\u200D💻', 10), 10)).toBe(true)
  expect(near(textW('🇷🇴', 10), 10)).toBe(true)
  expect(near(textW('❄\uFE0F', 10), 10)).toBe(true)
})

test('a text-style symbol without the emoji selector keeps its text width', () => {
  expect(near(textW('❄', 10), 5.3)).toBe(true)
  expect(near(textW('❄ Cooling', 10), oldW('❄ Cooling', 10))).toBe(true)
})

test('keycaps are 1 em', () => {
  expect(near(textW('1\uFE0F\u20E3', 10), 10)).toBe(true)
  expect(near(textW('#\uFE0F\u20E3', 10), 10)).toBe(true)
  expect(near(textW('*\u20E3', 10), 10)).toBe(true)
  expect(near(textW('1\uFE0F\u20E32\uFE0F\u20E3', 10), 20)).toBe(true)
})

test('graphemes keep combined characters whole', () => {
  expect(graphemes('éa')).toEqual(['é', 'a'])
  expect(graphemes('👩\u200D💻x').length).toBe(2)
  expect(graphemes('abc')).toEqual(['a', 'b', 'c'])
})

test('the fallback split matches the segmenter on flags, conjuncts, keycaps and jamo', () => {
  const cases = ['🇺🇸🇷🇴', '🇺🇸🇷', 'क\u094Dष', 'क\u094Dषत\u094Dर', 'क\u094D ', 'ह\u093F\u0902द\u0940', '1\uFE0F\u20E3x', '\u1100\u1161\u11A8가', '가\u11A8a', '👩\u200D💻x', '👍🏽!', 'éa', 'abc']
  for (const s of cases) expect(graphemesFallback(s)).toEqual(graphemes(s))
  expect(graphemesFallback('🇺🇸🇷🇴')).toEqual(['🇺🇸', '🇷🇴'])
  expect(graphemesFallback('क\u094Dष')).toEqual(['क\u094Dष'])
  expect(graphemesFallback('\u1100\u1161\u11A8가')).toEqual(['\u1100\u1161\u11A8', '가'])
})

test('fit cuts at fixed points', () => {
  // S .64, a/v/e/d .53, space .3, j .3, u/s .53, t .3, n/o .53, w .86 em; the ellipsis .5 em.
  expect(fit('Saved just now', 90, 12)).toBe('Saved just now')
  expect(fit('Saved just now', 60, 12)).toBe('Saved jus…')
  expect(fit('Saved just now', 44, 12)).toBe('Saved…')
  expect(fit('Saved just now', 40, 12)).toBe('Saved…')
  expect(fit('Saved just now', 6, 12)).toBe('')
  expect(fit('Saved just now', 0, 12)).toBe('')
  expect(fit('abcdef', 1000, 12)).toBe('abcdef')
})

test('fit never cuts inside a combined character', () => {
  const s = 'éééééé'
  expect(fit(s, textW('éé…', 10), 10)).toBe('éé…')
  expect(fit('😀😀😀😀😀', 25, 10)).toBe('😀😀…')
  expect(fit('🇷🇴🇷🇴🇷🇴', 25, 10)).toBe('🇷🇴🇷🇴…')
  expect(fit('1\uFE0F\u20E32\uFE0F\u20E33\uFE0F\u20E3', 25, 10)).toBe('1\uFE0F\u20E32\uFE0F\u20E3…')
  for (let w = 4; w < 60; w += 3) {
    const out = fit('क\u094Dषत\u094Dरक\u094Dषत\u094Dरक\u094Dषत\u094Dर', w, 10)
    expect(out === '' || graphemes(out.slice(0, -1)).every((g) => graphemes('क\u094Dषत\u094Dर').includes(g))).toBe(true)
  }
})

test('wrapLines breaks long CJK runs by character, not inside clusters', () => {
  expect(wrapLines('保存しました保存しました', 60, 10)).toEqual(['保存しました', '保存しました'])
  expect(wrapLines('🇷🇴🇷🇴🇷🇴🇷🇴', 20, 10)).toEqual(['🇷🇴🇷🇴', '🇷🇴🇷🇴'])
  const lines = wrapLines('क\u094Dषत\u094Dरक\u094Dषत\u094Dरक\u094Dषत\u094Dर', 20, 10)
  expect(lines.join('')).toBe('क\u094Dषत\u094Dरक\u094Dषत\u094Dरक\u094Dषत\u094Dर')
  for (const l of lines) expect(/^[\u093E-\u094D]/.test(l)).toBe(false)
})

test('a long unspaced run wraps in one pass', () => {
  const run = '保存しました'.repeat(400)
  const lines = wrapLines(run, 60, 10)
  expect(lines.length).toBe(400)
  expect(lines.join('')).toBe(run)
  expect(fit('क\u094Dषत\u094Dर'.repeat(400), 120, 10).endsWith('…')).toBe(true)
})

test('wrapLines: no line starts with CJK closing punctuation or ends with an opening bracket', () => {
  // 20 px at size 10 holds two CJK characters.
  expect(wrapLines('日本。語', 20, 10)).toEqual(['日', '本。', '語'])
  expect(wrapLines('保存「設定」', 20, 10)).toEqual(['保存', '「設', '定」'])
  const NO_START = /^[、。，．・：；？！ー」』）］｝〉》〕】〗〙〛｠]/
  const NO_END = /[「『（［｛〈《〔【〖〘〚｟]$/
  const text = '設定を保存しました。次に進みます、「はい」を押してください。'
  for (let w = 20; w <= 120; w += 10) {
    const lines = wrapLines(text, w, 10)
    expect(lines.join('')).toBe(text)
    for (const l of lines.slice(1)) expect(NO_START.test(l)).toBe(false)
    for (const l of lines.slice(0, -1)) expect(NO_END.test(l)).toBe(false)
  }
})

test('wrapLines bold measures like textW bold', () => {
  const s = 'Saved just now and the chat is half full'
  for (let w = 40; w < 260; w += 7) {
    for (const l of wrapLines(s, w, 12, true)) if (l.includes(' ')) expect(textW(l, 12, true) <= w).toBe(true)
  }
})

test('esc drops characters XML forbids and keeps ordinary text', () => {
  expect(esc('Ro\u0001m\u0007ân\u0008ă')).toBe('Română')
  expect(esc('a\tb\nc')).toBe('a\tb\nc')
  expect(esc('<x & "y">')).toBe('&lt;x &amp; &quot;y&quot;&gt;')
})

test('esc drops lone surrogates and the non-characters, keeps paired ones', () => {
  expect(esc('Save \uD83D…')).toBe('Save …')
  expect(esc('a\uDE00b')).toBe('ab')
  expect(esc('😀 ok')).toBe('😀 ok')
  expect(esc('x\uFFFEy\uFFFFz')).toBe('xyz')
})

test('decomposed Japanese voiced kana measure as one em, like the precomposed form', () => {
  // The inputs really are decomposed: two code points, not the composed one.
  expect([...'か\u3099'].length).toBe(2)
  expect('か\u3099').not.toBe('が')
  expect('か\u3099'.normalize('NFC')).toBe('が')
  expect(near(textW('か\u3099', 10), textW('が', 10))).toBe(true)
  expect(near(textW('ハ\u309A', 10), textW('パ', 10))).toBe(true)
  expect(near(textW('か\u3099', 10), 10)).toBe(true)
  expect(fit('か\u3099か\u3099か\u3099', 25, 10)).toBe('か\u3099か\u3099…')
})

test('wrapLines: small kana, the prolonged mark and closing quotes never start a line', () => {
  const NO_START = /^[ぁぃぅぇぉっゃゅょァィゥェォッャュョー”’」。、）]/
  const NO_END = /[“‘「（]$/
  const texts = [
    'チャットを保存しました。チェックもスーパー',
    '保存“设置”已更改‘确认’完成。',
    '「あ」「い」',
    '「保存」）。次',
  ]
  for (const text of texts) for (let w = 20; w <= 120; w += 10) {
    const lines = wrapLines(text, w, 10)
    expect(lines.join('')).toBe(text)
    for (const l of lines.slice(1)) expect(NO_START.test(l)).toBe(false)
    for (const l of lines.slice(0, -1)) expect(NO_END.test(l)).toBe(false)
    // No line is a lone bracket.
    for (const l of lines) expect(l === '「' || l === '」').toBe(false)
  }
  expect(wrapLines('「あ」「い」', 20, 10)).toEqual(['「あ」', '「い」'])
})

test('curly quotes in English words still wrap as before', () => {
  for (const s of ['Press “Save” now', 'don’t’stop’the’long’word', '“supercalifragilistic”']) {
    for (const w of [6, 30, 60, 100]) expect(wrapLines(s, w, 12)).toEqual(oldWrap(s, w, 12))
  }
})

test('wrapLines: the iteration mark never starts a line', () => {
  // 保存日々記録 at 30 px (10 px a character): the mark stays with 日.
  const lines = wrapLines('\u4fdd\u5b58\u65e5\u3005\u8a18\u9332', 30, 10)
  expect(lines.length).toBeGreaterThan(1)
  for (const l of lines) expect(l.startsWith('\u3005')).toBe(false)
  expect(lines.join('')).toBe('\u4fdd\u5b58\u65e5\u3005\u8a18\u9332')
})
