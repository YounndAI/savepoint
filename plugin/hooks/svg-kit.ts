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

// The drawing kit. Native controls cannot hold a designed layout on desktop,
// so each view is one image-mode Svg drawn here, with hover, press and focus
// marks drawn into that same picture (withMarks), and a transparent Client
// over it takes the pointer and keys (svg-hit.tsx). Every control registers a
// hit region (for the click layer) and a visual box (for its marks). Pure: no
// engine calls.

export const CELL = 7.5 // px per band cell
export const ROW = 20 // px per band row
export const ROW_PX = ROW // the one row height every view sizes by

export type Region = { id: string; x: number; y: number; w: number; h: number }
export type VisBox = { x: number; y: number; w: number; h: number; r: number }
export type Box = { x: number; y: number; w: number; h: number }

// Four surfaces (card, panel, control, field), one accent for selected and
// focus, tints with one meaning each.
export type Palette = {
  scheme: 'dark' | 'light'
  t1: string // titles, labels, values
  t2: string // hints, inactive
  t3: string // group captions
  pan: string
  panE: string
  ctl: string
  ctlE: string
  fld: string
  acc: string // accent text and focus ring
  accF: string // selected fill
  accS: string // accent tint (toast)
  onAcc: string
  accM: string // a muted accent (chart bars that are not picked)
  div: string
  hov: string // hover tint
  sh: string
  tint: Record<'b' | 'g' | 'a' | 'r', [string, string]> // [tile fill, icon]
  ok: string
  warn: string
  warnBg: string
  cardA: number // drawer card fill opacity: the band tint shows through
  cardEA: number // drawer card border opacity
}

// A flash's look comes from its kind (flash.ts isDoneFlash), never its words.

// The soft shadow every raised control uses, as SVG defs (one copy).
export function shadowDefs(p: Palette) {
  return `<defs><filter id="sh" x="-20%" y="-40%" width="140%" height="200%"><feDropShadow dx="0" dy="1" stdDeviation="0.6" flood-color="${p.sh}"></feDropShadow><feDropShadow dx="0" dy="3" stdDeviation="3" flood-color="${p.sh}" flood-opacity="0.6"></feDropShadow></filter></defs>`
}

// An SVG root with the kit's colour scheme and a transparent background.
export function svgRoot(w: number, h: number, p: Palette, body: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><style>:root,svg{color-scheme:${p.scheme};background:transparent}</style>${body}</svg>`
}

export function palette(scheme: 'dark' | 'light'): Palette {
  return scheme === 'dark'
    ? {
        scheme, t1: '#ececef', t2: '#a9a9b3', t3: '#959ab0',
        pan: '#1a1b1f', panE: '#2c2e35', ctl: '#25272d', ctlE: '#3b3e46', fld: '#0c0d0f',
        acc: '#9aa3ff', accF: '#5563ee', accS: 'rgba(139,150,255,0.17)', onAcc: '#ffffff', accM: '#3d4170',
        div: '#26282e', hov: 'rgba(255,255,255,0.07)', sh: 'rgba(0,0,0,0.45)',
        tint: { b: ['rgba(139,150,255,0.17)', '#b3baff'], g: ['rgba(74,222,128,0.14)', '#74e8a6'], a: ['rgba(251,191,36,0.14)', '#fcd34d'], r: ['rgba(251,113,133,0.15)', '#fda4af'] },
        ok: '#74e8a6', warn: '#fda4af', warnBg: 'rgba(251,113,133,0.15)', cardA: 0.88, cardEA: 0.75,
      }
    : {
        scheme, t1: '#1d1d20', t2: '#55555e', t3: '#565b74',
        pan: '#f6f6f9', panE: '#e1e3e9', ctl: '#ffffff', ctlE: '#cfd2da', fld: '#ffffff',
        acc: '#3a49d1', accF: '#4352e0', accS: 'rgba(67,82,224,0.11)', onAcc: '#ffffff', accM: '#c5caf3',
        div: '#e8e9ee', hov: 'rgba(0,0,0,0.05)', sh: 'rgba(20,20,40,0.14)',
        tint: { b: ['rgba(67,82,224,0.11)', '#3a49d1'], g: ['rgba(19,128,63,0.11)', '#13803f'], a: ['rgba(161,92,0,0.11)', '#995700'], r: ['rgba(190,24,68,0.10)', '#b8163f'] },
        ok: '#13803f', warn: '#b8163f', warnBg: 'rgba(190,24,68,0.10)', cardA: 0.9, cardEA: 0.8,
      }
}

// Approximate Segoe UI advance widths in em (the Svg has no text measure).
// The no-break spaces that number formats use (U+00A0, U+202F) are narrow.
const NARROW = new Set([...'iljtfr.,:;|!\'"()[] \u00A0\u202F'])
const WIDE = new Set([...'mwMW@%'])
// CJK ideographs and extensions, kana, bopomofo, Hangul syllables and jamo,
// CJK symbols, enclosed and compatibility forms, vertical and small forms and
// full-width forms draw at about 1 em.
export function isWideChar(ch: string) {
  const c = ch.codePointAt(0) ?? 0
  return (c >= 0x1100 && c <= 0x11ff) || (c >= 0x2e80 && c <= 0x33ff) || (c >= 0x3400 && c <= 0x4dbf) || (c >= 0x4e00 && c <= 0x9fff) || (c >= 0xa960 && c <= 0xa97f) || (c >= 0xac00 && c <= 0xd7ff) || (c >= 0xf900 && c <= 0xfaff) || (c >= 0xfe10 && c <= 0xfe19) || (c >= 0xfe30 && c <= 0xfe6f) || (c >= 0xff01 && c <= 0xff60) || (c >= 0xffe0 && c <= 0xffe6) || (c >= 0x20000 && c <= 0x323af)
}

// Devanagari letters. Measured from the Nirmala UI font file (the Windows
// font for Devanagari) on 2026-11-25: consonants average 0.69 em, vowels
// 0.81 em, vowel signs 0.26 em, against 0.49 em for Segoe UI lowercase, which
// this table counts as 0.53. Shaping shrinks conjuncts, so the value stays at
// the Latin default until a desktop check of Devanagari text sets it here.
export const DEVANAGARI_EM = 0.53

// Marks that sit on the letter before them (accents, Devanagari vowel signs
// below or above, virama, nukta, anusvara) and joiners take no advance.
const ZERO_W = /^[\p{Mn}\p{Me}\p{Cf}]$/u
// Spacing marks (Devanagari vowel signs beside the letter) are narrow.
const SPACING_MARK = /^\p{Mc}$/u
// Graphemes whose width is not the sum of their code points: emoji, flags,
// keycaps and Hangul syllables spelled as separate jamo.
const SPECIAL = /[\p{Extended_Pictographic}\p{Regional_Indicator}\u20E3\u1160-\u11FF\uD7B0-\uD7FF]/u
// Code points a grapheme split may join to their neighbour.
const JOINS = /[\p{M}\p{Cf}\p{Extended_Pictographic}\p{Regional_Indicator}\u1100-\u11FF\uA960-\uA97F\uD7B0-\uD7FF\r]/u
const EMOJI = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u
const EMOJI_SHOWN = /\p{Emoji_Presentation}|\uFE0F|\p{Regional_Indicator}/u
const KEYCAP = /^[0-9#*]\uFE0F?\u20E3$/u

const isLeadJamo = (c: number) => (c >= 0x1100 && c <= 0x115f) || (c >= 0xa960 && c <= 0xa97f)
const isVowelJamo = (c: number) => (c >= 0x1160 && c <= 0x11a7) || (c >= 0xd7b0 && c <= 0xd7c6)
const isTailJamo = (c: number) => (c >= 0x11a8 && c <= 0x11ff) || (c >= 0xd7cb && c <= 0xd7fb)
const isSyllable = (c: number) => c >= 0xac00 && c <= 0xd7a3
const isDevaConsonant = (c: number) => (c >= 0x0915 && c <= 0x0939) || (c >= 0x0958 && c <= 0x095f) || (c >= 0x0978 && c <= 0x097f)

// Non-ASCII advances are kept once measured (the accent and mark checks are
// the slow part); the cache is emptied when full, so it stays small.
const EM_CACHE = new Map<string, number>()
const EM_CACHE_MAX = 4096
function charEm(ch: string): number {
  if (ch.length === 1 && ch.charCodeAt(0) < 0x80) return measureChar(ch)
  const kept = EM_CACHE.get(ch)
  if (kept !== undefined) return kept
  const em = measureChar(ch)
  if (EM_CACHE.size >= EM_CACHE_MAX) EM_CACHE.clear()
  EM_CACHE.set(ch, em)
  return em
}

function measureChar(ch: string): number {
  // A combining mark inside a wide range (the Japanese voiced marks U+3099
  // and U+309A, the ideographic tone marks) sits on the kana before it.
  if (ch.charCodeAt(0) >= 0x80 && ZERO_W.test(ch)) return 0
  if (isWideChar(ch)) return 1
  if (NARROW.has(ch)) return 0.3
  if (WIDE.has(ch)) return 0.86
  if (ch >= 'A' && ch <= 'Z') return 0.64
  if (ch >= '0' && ch <= '9') return 0.56
  if (ch === '…' || ch === '·' || ch === '›' || ch === '‹') return 0.5
  const c = ch.codePointAt(0) ?? 0
  if (c < 0x80) return 0.53
  if (ZERO_W.test(ch)) return 0
  if (SPACING_MARK.test(ch)) return 0.3
  // A precomposed Latin capital with a diacritic (Ș, Ä, É) measures like its
  // base letter, the same as its decomposed spelling.
  if ((c >= 0xc0 && c <= 0x24f) || (c >= 0x1e00 && c <= 0x1eff)) {
    const base = ch.normalize('NFD')[0] ?? ''
    if (base >= 'A' && base <= 'Z') return charEm(base)
  }
  if (c >= 0x0900 && c <= 0x097f) return DEVANAGARI_EM
  return 0.53
}

// Add one grapheme's advance to a running total, code point by code point,
// so a sum over graphemes equals a sum over the whole string.
function addEm(em: number, g: string) {
  if (g.length === 1 && g.charCodeAt(0) < 0x80) return em + charEm(g)
  if (SPECIAL.test(g)) {
    if (KEYCAP.test(g)) return em + 1
    if (EMOJI.test(g) && (EMOJI_SHOWN.test(g) || g.length > 2)) return em + 1
    const first = g.codePointAt(0) ?? 0
    if (g.length > 1 && (isLeadJamo(first) || isSyllable(first))) return em + 1
  }
  for (const ch of g) em += charEm(ch)
  return em
}
const addCodePoint = (em: number, ch: string) => em + charEm(ch)

type Seg = { segment(s: string): Iterable<{ segment: string }> }
let segmenter: Seg | null | undefined
function getSegmenter() {
  if (segmenter === undefined) {
    const Ctor = (Intl as unknown as { Segmenter?: new (l?: string, o?: { granularity: string }) => Seg }).Segmenter
    try { segmenter = Ctor ? new Ctor(undefined, { granularity: 'grapheme' }) : null } catch { segmenter = null }
  }
  return segmenter
}

// Grapheme indices where a word starts in a run written without spaces
// (Intl.Segmenter's dictionary breaks for Japanese and Chinese). Empty
// without a word segmenter: the caller then breaks by grapheme as before.
let wordSeg: Seg | null | undefined
export function wordStarts(gs: readonly string[]): Set<number> {
  if (wordSeg === undefined) {
    const Ctor = (Intl as unknown as { Segmenter?: new (l?: string, o?: { granularity: string }) => Seg }).Segmenter
    try { wordSeg = Ctor ? new Ctor('ja', { granularity: 'word' }) : null } catch { wordSeg = null }
  }
  const out = new Set<number>()
  if (!wordSeg) return out
  // Code unit offsets to grapheme indices.
  const at = new Map<number, number>()
  let off = 0
  gs.forEach((g, k) => { at.set(off, k); off += g.length })
  let pos = 0
  for (const x of wordSeg.segment(gs.join(''))) {
    const k = at.get(pos)
    if (k !== undefined && k > 0) out.add(k)
    pos += x.segment.length
  }
  return out
}

function* segmentsOf(seg: Seg, s: string) {
  for (const x of seg.segment(s)) yield x.segment
}

// User-seen characters: Intl.Segmenter when the runtime has it, else the
// fallback split.
function eachGrapheme(s: string): Iterable<string> {
  const seg = getSegmenter()
  return seg ? segmentsOf(seg, s) : graphemesFallback(s)
}

export function graphemes(s: string): string[] {
  return Array.from(eachGrapheme(s))
}

// Hangul jamo that continue a syllable: a lead before a lead, vowel or
// syllable; a vowel after a lead-vowel; a tail after a vowel or a syllable.
function jamoJoins(prev: number, c: number) {
  if (isLeadJamo(prev)) return isLeadJamo(c) || isVowelJamo(c) || isSyllable(c)
  const isLV = isSyllable(prev) && (prev - 0xac00) % 28 === 0
  if (isVowelJamo(prev) || isLV) return isVowelJamo(c) || isTailJamo(c)
  if (isTailJamo(prev) || isSyllable(prev)) return isTailJamo(c)
  return false
}

// The split without Intl.Segmenter: code points with marks, joiners, emoji
// modifiers and tags kept on the character before them; a virama joins the
// next consonant; regional indicators pair into flags; jamo form syllables.
export function graphemesFallback(s: string): string[] {
  const out: string[] = []
  let prev = -1
  let isFlagOpen = false
  for (const ch of s) {
    const c = ch.codePointAt(0) ?? 0
    const isRI = c >= 0x1f1e6 && c <= 0x1f1ff
    const attach: boolean = out.length > 0 && (
      ZERO_W.test(ch) || SPACING_MARK.test(ch) ||
      (c >= 0x1f3fb && c <= 0x1f3ff) || (c >= 0xe0020 && c <= 0xe007f) ||
      prev === 0x200d || (prev === 0x094d && isDevaConsonant(c)) ||
      (isRI && isFlagOpen) || jamoJoins(prev, c))
    if (attach) out[out.length - 1] += ch
    else out.push(ch)
    isFlagOpen = isRI && !attach
    prev = c
  }
  return out
}

export function textW(s: string, size = 12, bold = false) {
  let em = 0
  // Most text has no emoji, flag, keycap or jamo: one advance per code point.
  if (!SPECIAL.test(s)) for (const ch of s) em += charEm(ch)
  else for (const g of eachGrapheme(s)) em = addEm(em, g)
  return em * size * (bold ? 1.06 : 1)
}

const ELLIPSIS_EM = 0.5

// Cut text to a width with an ellipsis, never inside a combined character.
// One pass: each grapheme is measured once.
export function fit(s: string, maxW: number, size = 12, bold = false) {
  if (maxW <= 0) return ''
  const isSimple = !JOINS.test(s)
  const add = isSimple ? addCodePoint : addEm
  let em = 0
  let end = 0
  let cutEnd = 0
  let isOver = false
  for (const g of isSimple ? s : eachGrapheme(s)) {
    em = add(em, g)
    end += g.length
    if (!isOver) {
      if ((em + ELLIPSIS_EM) * size * (bold ? 1.06 : 1) <= maxW) cutEnd = end
      else isOver = true
    }
    // Advances never shrink the total, so once past the width the whole
    // text cannot fit: stop measuring.
    if (isOver && em * size * (bold ? 1.06 : 1) > maxW) break
  }
  if (em * size * (bold ? 1.06 : 1) <= maxW) return s
  return cutEnd === 0 ? '' : `${s.slice(0, cutEnd).trimEnd()}…`
}

// Characters XML forbids (C0 controls except tab, line feed and carriage return,
// U+FFFE, U+FFFF, and a surrogate without its pair) are dropped so one bad
// label can't invalidate the picture. With the u flag a paired surrogate is
// one code point and never matches the surrogate range.
const XML_BAD = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF\uD800-\uDFFF]/gu
export const esc = (s: string) => s.replace(XML_BAD, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const FONT = `font-family="Segoe UI, system-ui, sans-serif"`

// Icons: simple 24-unit line drawings made for savepoint, drawn at 14 to 18 px.
export const ICONS: Record<string, string> = {
  save: 'M5 4h11l3 3v12a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1z M8 4v5h7V4 M8 20v-6h8v6',
  note: 'M5 4h14v10l-6 6H5z M13 20v-6h6',
  chat: 'M4 5h16v11H10l-5 4v-4H4z M12 8v5 M9.5 10.5h5',
  copy: 'M9 9h11v11H9z M5 15H4V4h11v1',
  folder: 'M3 7a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z',
  sliders: 'M4 7h9 M19 7h1 M4 17h3 M13 17h7 M16 4.5v5 M10 14.5v5',
  flame: 'M12 3c.5 3 5 5 5 10a5 5 0 0 1-10 0c0-2.5 1.5-3.5 2-5.5 1 1 2 2.2 2 3.5 0-3 .3-5.5 1-8z',
  scale: 'M12 4v16 M8 20h8 M5 7h14 M5 7l-2.5 6a2.5 2.5 0 0 0 5 0z M19 7l-2.5 6a2.5 2.5 0 0 0 5 0z',
  cpu: 'M7 7h10v10H7z M10 3v4 M14 3v4 M10 17v4 M14 17v4 M3 10h4 M3 14h4 M17 10h4 M17 14h4',
  palette: 'M12 3a9 9 0 1 0 0 18c1.4 0 2-1 2-2 0-1.2-1-1.6-.4-2.6.5-.8 1.6-.9 3.4-.9a4 4 0 0 0 4-4c0-4.7-4-8.5-9-8.5z M7.5 11h.01 M10 7.5h.01 M14.5 7.5h.01',
  info: 'M12 3a9 9 0 1 1 0 18a9 9 0 1 1 0-18z M12 11v5 M12 7.8h.01',
  external: 'M14 4h6v6 M20 4l-9 9 M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
  x: 'M7 7l10 10 M17 7L7 17',
  menu: 'M4 7h16 M4 12h16 M4 17h16',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  clock: 'M12 3a9 9 0 1 1 0 18a9 9 0 1 1 0-18z M12 7v5l3.5 2',
  log: 'M9 6h11 M9 12h11 M9 18h11 M4.5 6h.01 M4.5 12h.01 M4.5 18h.01',
  refresh: 'M20 12a8 8 0 1 1-2.3-5.7 M20 4v4.5h-4.5',
  power: 'M12 3v8 M6.6 6.6a7.6 7.6 0 1 0 10.8 0',
  play: 'M8 5.5v13l10.5-6.5z',
  left: 'M14.5 6.5L9 12l5.5 5.5',
  right: 'M9.5 6.5L15 12l-5.5 5.5',
  layers: 'M12 4l8 4-8 4-8-4z M4 12l8 4 8-4 M4 16l8 4 8-4',
  gauge: 'M12 3a9 9 0 1 0 9 9 M12 3v9h9',
  bot: 'M6 8h12v10H6z M12 4v4 M9.5 12.5h.01 M14.5 12.5h.01 M9.5 15.5h5',
  sun: 'M12 8a4 4 0 1 1 0 8a4 4 0 1 1 0-8z M12 2.5v2 M12 19.5v2 M2.5 12h2 M19.5 12h2 M5.3 5.3l1.4 1.4 M17.3 17.3l1.4 1.4 M5.3 18.7l1.4-1.4 M17.3 6.7l1.4-1.4',
  wand: 'M5 19l10-10 M14 5l1-2 1 2 2 1-2 1-1 2-1-2-2-1z',
  key: 'M8 14a4 4 0 1 1 0-8a4 4 0 1 1 0 8z M11 10h10 M17 10v3 M20 10v3',
  trash: 'M4 7h16 M9.5 7V4.5h5V7 M6.5 7l.8 12.5a1 1 0 0 0 1 .9h7.4a1 1 0 0 0 1-.9L17.5 7 M10 11v5.5 M14 11v5.5',
  find: 'M10.5 4a6.5 6.5 0 1 1 0 13a6.5 6.5 0 1 1 0-13z M15.3 15.3L20 20',
  'restore': 'M4 12a8 8 0 1 0 2.3-5.7 M4 4v4.5h4.5',
  'history': 'M4 12a8 8 0 1 0 2.3-5.7 M4 4v4.5h4.5 M12 8v4l3 2',
  'archive': 'M4 5h16v4H4z M5.5 9v9.5a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1V9 M10 13h4',
  'folder-open': 'M3 18V7a1 1 0 0 1 1-1h5l2 2h7a1 1 0 0 1 1 1v2 M3 18l2.6-6.3a1 1 0 0 1 .9-.7H21l-2.7 6.4a1 1 0 0 1-.9.6z',
  'pen': 'M5 19l.8-3.6L15.6 5.6a1.9 1.9 0 0 1 2.8 2.8L8.6 18.2z M13.8 7.4l2.8 2.8',
  'sparkles': 'M11 4l1.6 4.4L17 10l-4.4 1.6L11 16l-1.6-4.4L5 10l4.4-1.6z M18 15l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z',
  'bell': 'M6.5 16v-5a5.5 5.5 0 0 1 11 0v5l1.5 2H5z M10 20.5h4',
  'arrow-r': 'M5 12h14 M13 6l6 6-6 6',
  'eye-off': 'M3 4l18 16 M9.9 6.2A9 9 0 0 1 12 6c5 0 8.3 4.2 9 6-.4 1-1.3 2.4-2.6 3.6 M6.6 7.7C4.6 9 3.4 10.9 3 12c.7 1.8 4 6 9 6a9 9 0 0 0 3.6-.7 M10 10.2a2.6 2.6 0 0 0 3.6 3.6',
  'github': 'M15 21v-3.5a4 4 0 0 0-1-3c3 0 6-1.8 6-5.3a4.6 4.6 0 0 0-1-3.2 4.3 4.3 0 0 0-.1-3.2s-1 0-3 1.4a10 10 0 0 0-5.8 0C8 1.8 7 1.8 7 1.8a4.3 4.3 0 0 0-.1 3.2 4.6 4.6 0 0 0-1 3.2c0 3.5 3 5.3 6 5.3a4 4 0 0 0-1 3v3.5 M9 18.5c-4 1.5-4.5-1.5-6-2',
  'wind': 'M3 9h10a2.5 2.5 0 1 0-2.5-2.5 M3 13h14a2.5 2.5 0 1 1-2.5 2.5 M3 17h6',
  'zap': 'M13 3L5 13.5h6.5L11 21l8-10.5h-6.5z',
  'done': 'M12 3a9 9 0 1 1 0 18a9 9 0 1 1 0-18z M8.5 12.3l2.4 2.4 4.8-5',
  'send': 'M20 4L3.5 10.5l6.5 3 3 6.5z M20 4l-10 9.5',
  'align': 'M4 6h16 M4 12h11 M4 18h13',
  'commit': 'M12 9a3 3 0 1 1 0 6a3 3 0 1 1 0-6z M3 12h6 M15 12h6',
  'image': 'M4 5h16v14H4z M9 8.5a1.5 1.5 0 1 1 0 3a1.5 1.5 0 1 1 0-3z M20 15l-4-4-8 8',
  'bug': 'M8 9.5a4 4 0 0 1 8 0V15a4 4 0 0 1-8 0z M12 11v8 M9.5 5.5L8 4 M14.5 5.5L16 4 M4 12h4 M16 12h4 M5 18l3-1.5 M19 18l-3-1.5',
  'user': 'M12 4a4 4 0 1 1 0 8a4 4 0 1 1 0-8z M5 20a7 7 0 0 1 14 0',
  'inbox': 'M4 13l2.5-7h11L20 13v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z M4 13h4.5l1.5 2.5h4l1.5-2.5H20',
  'ban': 'M12 3a9 9 0 1 1 0 18a9 9 0 1 1 0-18z M5.6 5.6l12.8 12.8',
  'undo': 'M9 14L4.5 9.5 9 5 M4.5 9.5H15a5 5 0 0 1 0 10h-3',
  'grid': 'M4.5 4.5h6v6h-6z M13.5 4.5h6v6h-6z M4.5 13.5h6v6h-6z M13.5 13.5h6v6h-6z',
  'coin': 'M12 3a9 9 0 1 1 0 18a9 9 0 1 1 0-18z M14.6 9.3c-.5-.9-1.5-1.4-2.6-1.4-1.5 0-2.6.8-2.6 2 0 2.6 5.2 1.4 5.2 4.1 0 1.2-1.1 2-2.6 2-1.1 0-2.1-.5-2.6-1.4 M12 6.3v1.6 M12 16v1.7',
  'crack': 'M12 3a9 9 0 1 1 0 18a9 9 0 1 1 0-18z M12.5 3.5l-2 5.5 3 2.5-2.5 5 1 3',
  'alert': 'M12 4l9 16H3z M12 10v4.5 M12 17.3h.01',
  globe: 'M12 3a9 9 0 1 1 0 18a9 9 0 1 1 0-18z M3 12h18 M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9 M12 3c-2.5 2.5-3.5 5.5-3.5 9s1 6.5 3.5 9',
  pulse: 'M3 12h4l2-5 3 10 2-5h7',
}

// Names other surfaces use for a glyph the set already has.
export const ICON_ALIAS: Record<string, string> = {
  'open': 'external',
  'chev-r': 'right',
  'chev-l': 'left',
  'timer': 'clock',
  'off': 'power',
  'chat-plus': 'chat',
  'coins': 'coin',
  'search': 'find',
}
export const iconPath = (name: string) => ICONS[ICON_ALIAS[name] ?? name]

// Line breaking inside a word (CJK runs have no spaces): no line starts
// with CJK closing punctuation or a full-width closing bracket, and none
// ends with a full-width opening bracket (basic kinsoku). Small kana and the
// prolonged sound mark never start a line either. ASCII brackets are left
// out, so English breaks exactly as before; the curly quotes, which English
// uses too, count only inside a word that holds wide characters.
const NO_LINE_START = new Set([...'、。，．・：；？！ーｰ」』）］｝〉》〕】〗〙〛｠' +
  'ぁぃぅぇぉっゃゅょゎゕゖァィゥェォッャュョヮヵヶ' +
  // The ideographic iteration mark repeats the character before it.
  '\u3005'])
const NO_LINE_END = new Set([...'「『（［｛〈《〔【〖〘〚｟'])
// Curly quotes: closing ones never start a line, opening ones never end one.
const QUOTE_CLOSE = new Set(['”', '’'])
const QUOTE_OPEN = new Set(['“', '‘'])

// Pure: break text into lines that fit a width (words, then characters).
// Widths add up left to right as textW does; each grapheme is measured a
// bounded number of times. bold measures as textW does for bold text.
export function wrapLines(text: string, maxW: number, size = 12, bold = false): string[] {
  const cut = { isWide: false }
  const plain = wrapCore(text, maxW, size, bold, false, cut)
  // Word breaks in wide text only when they cost no extra line, and only
  // when a wide word was cut at all (most text never is).
  if (!cut.isWide) return plain
  const words = wrapCore(text, maxW, size, bold, true, cut)
  return words.length <= plain.length ? words : plain
}

function wrapCore(text: string, maxW: number, size: number, bold: boolean, isWordPref: boolean, cutSeen: { isWide: boolean }) {
  const out: string[] = []
  const isSimple = !JOINS.test(text)
  const add = isSimple ? addCodePoint : addEm
  const space = charEm(' ')
  const px = size * (bold ? 1.06 : 1)
  for (const para of text.split(String.fromCharCode(10))) {
    let line = ''
    let lineEm = 0
    for (const word of para.split(' ')) {
      let nextEm = line === '' ? 0 : lineEm + space
      // The plain path needs no array unless the word must be cut.
      let gs: string[] | null = isSimple ? null : graphemes(word)
      if (gs) for (const g of gs) nextEm = add(nextEm, g)
      else for (const ch of word) nextEm = addCodePoint(nextEm, ch)
      if (nextEm * px <= maxW) {
        line = line === '' ? word : `${line} ${word}`
        lineEm = nextEm
        continue
      }
      if (!gs) gs = Array.from(word)
      if (line !== '') out.push(line)
      const isWideWord = gs.some(g => isWideChar(g))
      const noStart = (g: string | undefined) => g !== undefined && (NO_LINE_START.has(g) || (isWideWord && QUOTE_CLOSE.has(g)))
      const noEnd = (g: string | undefined) => g !== undefined && (NO_LINE_END.has(g) || (isWideWord && QUOTE_OPEN.has(g)))
      // Place the word, cutting it by grapheme while it is too wide.
      let i = 0
      // Where the line before the current one starts, when this word cut it.
      let pieceAt = -1
      let starts: Set<number> | undefined
      for (;;) {
        let em = 0
        let j = i
        while (j < gs.length) {
          const e = add(em, gs[j] as string)
          if (e * px > maxW) break
          em = e
          j++
        }
        if (j === gs.length || gs.length - i <= 1) {
          // No orphan: a wide word's last line of one or two characters
          // (「す。」) takes characters from the line before it, at a break
          // the line-start rules allow, so it reads as a word, not a stub.
          const prevAt = pieceAt
          if (isWideWord && prevAt >= 0 && gs.length - i <= 2 && i - prevAt >= 5) {
            let k = i - 1
            while (k > prevAt + 2 && (gs.length - k < 3 || noStart(gs[k]) || noEnd(gs[k - 1]))) k--
            let tailEm = 0
            for (const g of gs.slice(k)) tailEm = add(tailEm, g)
            if (k > prevAt + 2 && k < i && tailEm * px <= maxW) {
              out[out.length - 1] = gs.slice(prevAt, k).join('')
              i = k
            }
          }
          line = gs.slice(i).join('')
          lineEm = 0
          for (const g of gs.slice(i)) lineEm = add(lineEm, g)
          break
        }
        if (isWideWord) cutSeen.isWide = true
        const isBad = (k: number) => noStart(gs![i + k]) || noEnd(gs![i + k - 1])
        let cut = Math.max(j - i, 1)
        // Move the break back while it would start a line with closing
        // punctuation or end one with an opening bracket.
        while (cut > 1 && isBad(cut)) cut--
        // No break back there: keep the closing marks on this line (they
        // hang past the width) and carry an opening bracket on, so a line
        // never holds a lone bracket or starts with a closing mark.
        if (isBad(cut)) {
          cut = Math.max(j - i, 1)
          while (i + cut < gs.length && isBad(cut)) cut++
        }
        // Wide text: prefer a word boundary (保存し|て圧縮 becomes 保存して|圧縮)
        // within the last 40% of the line, so verbs and nouns stay whole.
        if (isWordPref && isWideWord && i + cut < gs.length) {
          starts ??= wordStarts(gs)
          if (!starts.has(i + cut)) {
            for (let b = cut - 1; b >= Math.max(1, Math.ceil(cut * 0.6)); b--) {
              if (starts.has(i + b) && !isBad(b)) { cut = b; break }
            }
          }
        }
        if (i + cut >= gs.length) {
          line = gs.slice(i).join('')
          lineEm = 0
          for (const g of gs.slice(i)) lineEm = add(lineEm, g)
          break
        }
        out.push(gs.slice(i, i + cut).join(''))
        pieceAt = i
        i += cut
      }
    }
    out.push(line)
  }
  return out
}

type Kind = 'normal' | 'primary' | 'warn' | 'ok' | 'quiet'
// slot and isButton never change the drawing: they tell the width harness
// (plugin/tests/fixtures/l10n-fit.ts) the room the layout gives a run that is not cut
// (up to the next icon, switch or edge) and that the run is a button label.
type TextOpts = { size?: number; bold?: boolean; color?: string; anchor?: 'start' | 'middle' | 'end'; maxW?: number; caps?: boolean; mono?: boolean; slot?: number; isButton?: boolean }

// Motion: one calm move per real change, 150 to 250 ms,
// ease-out, no overshoot; loops only for busy and due. With motion off every
// animation is left out and the picture is its still form.
export const EASE = 'cubic-bezier(0.2, 0.7, 0.2, 1)'

export class Scene {
  parts: string[] = []
  regions: Region[] = []
  vis: Record<string, VisBox> = {}
  cards: Box[] = [] // card outlines, so a tooltip can stay inside its own card
  texts: Box[] = [] // drawn text runs, so a tooltip never covers words
  keyframes: string[] = []
  w: number
  h: number
  p: Palette
  isMotion: boolean
  isEnter = false // the whole view rises in (a new view or the drawer opening)
  brand: Record<string, string> = {} // brand marks by name (assets/brand), read at runtime: icon('brand:<name>')
  n = 0
  // Plain fields, no parameter properties: type-strip-only loaders refuse them.
  constructor(w: number, height: number, p: Palette, isMotion: boolean) {
    this.w = w
    this.h = height
    this.p = p
    this.isMotion = isMotion
  }

  // A one-shot animation. Off: the desktop restarts every animation in a
  // picture on each band redraw, even when the source is unchanged, so a
  // one-shot replays and looks glitchy.
  // Kept as a switch in case a later build stops restarting images.
  static isOneShotOn = false
  once(frames: string, ms = 200, delay = 0) {
    if (!this.isMotion || !Scene.isOneShotOn) return ''
    const name = `sa${this.n++}`
    this.keyframes.push(`@keyframes ${name}{${frames}}`)
    return ` style="animation:${name} ${ms}ms ${EASE} ${delay}ms both"`
  }

  // A loop (busy, due): runs while its state holds; none with motion off.
  loop(frames: string, ms: number, timing = 'ease-in-out', origin?: string) {
    if (!this.isMotion) return ''
    const name = `sl${this.n++}`
    this.keyframes.push(`@keyframes ${name}{${frames}}`)
    return ` style="animation:${name} ${ms}ms ${timing} infinite${origin ? `;transform-origin:${origin}` : ''}"`
  }

  // A hit region (click layer) and the visual box the hover mark tints.
  hit(id: string, x: number, y: number, w: number, h: number, vis?: VisBox) {
    this.regions.push({ id, x, y, w, h })
    this.vis[id] = vis ?? { x, y, w, h, r: 8 }
  }
  // Where a native control sits: a box to place it, with no click region of
  // ours over it.
  place(id: string, x: number, y: number, w: number, h: number) {
    this.vis[id] = { x, y, w, h, r: 8 }
  }

  text(x: number, rowY: number, rowH: number, s: string, o: TextOpts = {}) {
    const size = o.size ?? 12
    const raw = o.caps ? s.toUpperCase() : s
    const shown = o.maxW !== undefined ? fit(raw, o.maxW, size, o.bold) : raw
    if (shown === '') return 0
    const base = rowY + rowH / 2 + size * 0.36
    const ls = o.caps ? ' letter-spacing="0.8"' : ''
    const fam = o.mono ? 'font-family="Consolas, Cascadia Mono, monospace"' : FONT
    this.parts.push(`<text x="${x}" y="${base}" font-size="${size}" font-weight="${o.bold ? 600 : 400}" fill="${o.color ?? this.p.t1}" text-anchor="${o.anchor ?? 'start'}"${ls} ${fam}>${esc(shown)}</text>`)
    const tw = textW(shown, size, o.bold) + (o.caps ? shown.length * 0.8 : 0)
    this.texts.push(textRun(x, base, tw, size, o.anchor))
    return tw
  }

  icon(name: string, x: number, y: number, size = 16, color?: string) {
    // A brand mark in place of a line icon, in the icon's colour; a missing
    // file draws the info icon.
    if (name.startsWith('brand:')) {
      const s = nestSvg(this.brand[name.slice(6)], x, y, size, size, undefined, color ?? this.p.t1)
      if (s) return void this.parts.push(s)
      name = 'info'
    }
    const d = iconPath(name)
    if (!d) return
    const k = size / 24
    this.parts.push(`<g transform="translate(${x} ${y}) scale(${k})"><path d="${d}" fill="none" stroke="${color ?? this.p.t1}" stroke-width="${(1.7 / k).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round"></path></g>`)
  }

  // A check that draws itself once (a confirmation), or sits still.
  check(x: number, y: number, size: number, color: string, isNew: boolean) {
    const k = size / 24
    const draw = isNew ? this.once('from{stroke-dashoffset:22}to{stroke-dashoffset:0}', 240, 40) : ''
    this.parts.push(`<g transform="translate(${x} ${y}) scale(${k})"><path d="${ICONS.check}" fill="none" stroke="${color}" stroke-width="${(2 / k).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="22"${draw}></path></g>`)
  }

  // A tinted 24 px tile with an icon: one colour, one meaning.
  tile(x: number, y: number, tint: 'b' | 'g' | 'a' | 'r', icon: string, isDim = false) {
    const [bg, fg] = this.p.tint[tint]
    this.parts.push(`<rect x="${x}" y="${y}" width="24" height="24" rx="7" fill="${bg}"${isDim ? ' opacity="0.5"' : ''}></rect>`)
    this.icon(icon, x + 5, y + 5, 14, isDim ? this.p.t2 : fg)
  }

  spinner(x: number, y: number, size: number, color: string) {
    const r = size / 2 - 1.5
    const c = 2 * Math.PI * r
    const cx = x + size / 2
    const cy = y + size / 2
    const spin = this.loop('to{transform:rotate(360deg)}', 900, 'linear', `${cx}px ${cy}px`)
    this.parts.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-dasharray="${(c * 0.7).toFixed(1)} ${c.toFixed(1)}"${spin}></circle>`)
  }

  // A button: a raised control, primary in the accent, quiet as text.
  pill(id: string, x: number, rowY: number, rowH: number, label: string, o: { kind?: Kind; w?: number; anchor?: 'start' | 'end'; icon?: string; spin?: boolean; isNewCheck?: boolean; isDue?: boolean } = {}) {
    const p = this.p
    const kind = o.kind ?? 'normal'
    const ic = o.icon || o.spin ? 20 : 0
    const w = Math.max(o.w ?? 0, Math.ceil(textW(label, 12, true) + 24 + ic))
    const x0 = o.anchor === 'end' ? x - w : x
    const h = 28
    const y = rowY + (rowH - h) / 2
    const fill = kind === 'primary' ? p.accF : kind === 'warn' ? p.warnBg : kind === 'ok' ? p.tint.g[0] : kind === 'quiet' ? 'none' : p.ctl
    const edge = kind === 'normal' ? ` stroke="${p.ctlE}"` : ''
    const color = kind === 'primary' ? p.onAcc : kind === 'warn' ? p.warn : kind === 'ok' ? p.ok : p.t1
    const shadow = kind === 'normal' || kind === 'primary' ? ' filter="url(#sh)"' : ''
    if (o.isDue && kind === 'primary') {
      // Due: a soft amber breath around the button (the one loop that asks).
      const breath = this.loop('0%,100%{opacity:0.15}50%{opacity:0.8}', 2400)
      this.parts.push(`<rect x="${x0 - 3}" y="${y - 3}" width="${w + 6}" height="${h + 6}" rx="10" fill="none" stroke="${p.tint.a[1]}" stroke-width="1.5"${breath || ' opacity="0.6"'}></rect>`)
    }
    this.parts.push(`<rect x="${x0 + 0.5}" y="${y + 0.5}" width="${w - 1}" height="${h - 1}" rx="8" fill="${fill}"${edge}${shadow}></rect>`)
    if (o.spin) this.spinner(x0 + 11, y + 7, 14, color)
    else if (o.icon === 'check') this.check(x0 + 11, y + 7, 14, color, o.isNewCheck === true)
    else if (o.icon) this.icon(o.icon, x0 + 11, y + 7, 14, color)
    this.parts.push(`<text x="${x0 + (w + ic) / 2}" y="${y + 18.3}" font-size="12" font-weight="600" fill="${color}" text-anchor="middle" ${FONT}>${esc(label)}</text>`)
    this.hit(id, x0, rowY, w, rowH, { x: x0, y, w, h, r: 8 })
    return w
  }

  // The savepoint logo, nested at (x, y) and size px. `svg` is the brand file
  // for this scheme (assets/brand), read at runtime, never copied here.
  logo(svg: string | undefined, x: number, y: number, size: number) {
    if (!svg) return 0
    const body = svg.replace(/<\?xml[^>]*>/g, '').replace(/<!DOCTYPE[^>]*>/gi, '').trim()
    const nested = body.replace(/<svg\b[^>]*?\bviewBox="([^"]+)"[^>]*>/, (_m, vb) => `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="${vb}" preserveAspectRatio="xMidYMid meet">`)
    if (!nested.startsWith('<svg x=')) return 0
    this.parts.push(nested)
    return size
  }

  // A status tag (Soon): dashed, not clickable.
  // A save's tag: a quiet filled chip, anchored at its start.
  chip(x: number, rowY: number, rowH: number, label: string) {
    const [bg, fg] = this.p.tint.g
    const w = Math.ceil(textW(label, 11, false) + 14)
    const y = rowY + (rowH - 20) / 2
    this.parts.push(`<rect x="${x}" y="${y}" width="${w}" height="20" rx="10" fill="${bg}"></rect>`)
    this.parts.push(`<text x="${x + w / 2}" y="${y + 13.8}" font-size="11" fill="${fg}" text-anchor="middle" ${FONT}>${esc(label)}</text>`)
    return w
  }

  tag(x: number, rowY: number, rowH: number, label: string, anchor: 'start' | 'end' = 'end') {
    const w = Math.ceil(textW(label, 11, true) + 14)
    const x0 = anchor === 'end' ? x - w : x
    const y = rowY + (rowH - 20) / 2
    this.parts.push(`<rect x="${x0 + 0.5}" y="${y + 0.5}" width="${w - 1}" height="19" rx="9.5" fill="none" stroke="${this.p.ctlE}" stroke-dasharray="3 3"></rect>`)
    this.parts.push(`<text x="${x0 + w / 2}" y="${y + 13.8}" font-size="11" font-weight="600" fill="${this.p.t2}" text-anchor="middle" ${FONT}>${esc(label)}</text>`)
    return w
  }

  // A 28 px icon button with a drawn chevron: Back, Newer, Older.
  // A square icon button; its words show as a tip in the band line.
  iconAction(id: string, x: number, rowY: number, rowH: number, icon: string, kind: 'quiet' | 'ok' | 'warn' = 'quiet', d = 30, color?: string) {
    const p = this.p
    const y = rowY + (rowH - d) / 2
    const fill = kind === 'warn' ? p.tint.r[0] : kind === 'ok' ? p.tint.g[0] : 'none'
    const fg = kind === 'warn' ? p.tint.r[1] : kind === 'ok' ? p.tint.g[1] : (color ?? p.t1)
    const ic = d >= 28 ? 16 : 14
    this.parts.push(`<rect x="${x + 0.5}" y="${y + 0.5}" width="${d - 1}" height="${d - 1}" rx="${d >= 28 ? 8 : 6}" fill="${fill}"></rect>`)
    this.icon(icon, x + (d - ic) / 2, y + (d - ic) / 2, ic, fg)
    this.hit(id, x, rowY, d, rowH, { x, y, w: d, h: d, r: d >= 28 ? 8 : 6 })
    return d
  }

  // A small coloured label (a kind, a reason): filled, or an outline ('o').
  badge(x: number, rowY: number, rowH: number, label: string, tint: 'b' | 'g' | 'a' | 'r' | 'o', anchor: 'start' | 'end' = 'start') {
    const p = this.p
    const w = Math.ceil(textW(label, 11) + 14)
    const x0 = anchor === 'end' ? x - w : x
    const y = rowY + (rowH - 20) / 2
    const [bg, fg] = tint === 'o' ? ['none', p.t2] : p.tint[tint]
    this.parts.push(`<rect x="${x0 + 0.5}" y="${y + 0.5}" width="${w - 1}" height="19" rx="9.5" fill="${bg}"${tint === 'o' ? ` stroke="${p.ctlE}"` : ''}></rect>`)
    this.parts.push(`<text x="${x0 + w / 2}" y="${y + 13.8}" font-size="11" fill="${fg}" text-anchor="middle" ${FONT}>${esc(label)}</text>`)
    return w
  }

  // A pressable filter chip: an outline when off; the accent tint when on,
  // with an x when pressing it removes the filter. A count follows the label.
  chipButton(id: string, x: number, rowY: number, rowH: number, label: string, o: { isOn?: boolean; count?: number; isX?: boolean; maxW?: number } = {}) {
    const p = this.p
    // The count sits a fixed gap after the label (a leading space collapsed in some renders).
    const cnt = o.count !== undefined ? String(o.count) : ''
    const cw = cnt ? textW(cnt, 11) + 5 : 0
    const xw = o.isX ? 18 : 0
    const room = o.maxW !== undefined ? o.maxW - 16 - xw - cw : Infinity
    const lab = fit(label, room, 11.5)
    const w = Math.ceil(textW(lab, 11.5) + cw + 16 + xw)
    const h = 22
    const y = rowY + (rowH - h) / 2
    const fill = o.isOn ? p.accS : 'none'
    const edge = o.isOn ? '' : ` stroke="${p.ctlE}"`
    this.parts.push(`<rect x="${x + 0.5}" y="${y + 0.5}" width="${w - 1}" height="${h - 1}" rx="11" fill="${fill}"${edge}></rect>`)
    const lw = textW(lab, 11.5)
    this.parts.push(`<text x="${x + 8}" y="${y + 15}" font-size="11.5" fill="${o.isOn ? p.t1 : p.t1}" ${FONT}>${esc(lab)}</text>`)
    if (cnt) this.parts.push(`<text x="${x + 8 + lw + 5}" y="${y + 15}" font-size="11" fill="${p.t2}" ${FONT}>${esc(cnt)}</text>`)
    if (o.isX) this.icon('x', x + w - 19, y + 6, 10, p.t2)
    this.hit(id, x, rowY, w, rowH, { x, y, w, h, r: 11 })
    return w
  }

  // Pages: older and newer arrows around page numbers, "…" for the gaps,
  // anchored at its right end. Ids: <prefix>prev, <prefix>next, <prefix><n>.
  pager(prefix: string, xEnd: number, rowY: number, rowH: number, page: number, list: (number | '…')[], pages: number) {
    const p = this.p
    const items: { id: string | null; label: string; w: number; isOn?: boolean; isArrow?: 'left' | 'right'; isOff?: boolean }[] = []
    items.push({ id: page > 0 ? `${prefix}prev` : null, label: '', w: 26, isArrow: 'left', isOff: page <= 0 })
    for (const it of list) {
      if (it === '…') items.push({ id: null, label: '…', w: 14 })
      else items.push({ id: `${prefix}${it}`, label: String(it + 1), w: Math.max(24, Math.ceil(textW(String(it + 1), 11.5) + 12)), isOn: it === page })
    }
    items.push({ id: page < pages - 1 ? `${prefix}next` : null, label: '', w: 26, isArrow: 'right', isOff: page >= pages - 1 })
    const total = items.reduce((n, it) => n + it.w, 0) + (items.length - 1) * 2
    let x = xEnd - total
    const y = rowY + (rowH - 24) / 2
    for (const it of items) {
      if (it.isArrow) this.icon(it.isArrow, x + 4, y + 3, 18, it.isOff ? p.ctlE : p.t2)
      else if (it.isOn) {
        this.parts.push(`<rect x="${x}" y="${y}" width="${it.w}" height="24" rx="6" fill="${p.accF}"></rect>`)
        this.parts.push(`<text x="${x + it.w / 2}" y="${y + 16.2}" font-size="11.5" font-weight="600" fill="${p.onAcc}" text-anchor="middle" ${FONT}>${esc(it.label)}</text>`)
      } else this.parts.push(`<text x="${x + it.w / 2}" y="${y + 16.2}" font-size="11.5" fill="${p.t2}" text-anchor="middle" ${FONT}>${esc(it.label)}</text>`)
      if (it.id && !it.isOn) this.hit(it.id, x, rowY, it.w, rowH, { x, y, w: it.w, h: 24, r: 6 })
      x += it.w + 2
    }
    return total
  }

  dot(cx: number, cy: number, r: number, color: string) {
    this.parts.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${color}"></circle>`)
  }

  rect(x: number, y: number, w: number, h: number, fill: string, r = 0, opacity?: number) {
    this.parts.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"${opacity !== undefined ? ` opacity="${opacity}"` : ''}></rect>`)
  }

  iconButton(id: string, x: number, rowY: number, rowH: number, dir: 'left' | 'right', isDisabled = false) {
    const p = this.p
    const d = 28
    const y = rowY + (rowH - d) / 2
    const op = isDisabled ? ' opacity="0.4"' : ''
    this.parts.push(`<g${op}><rect x="${x + 0.5}" y="${y + 0.5}" width="${d - 1}" height="${d - 1}" rx="8" fill="${p.ctl}" stroke="${p.ctlE}"${isDisabled ? '' : ' filter="url(#sh)"'}></rect></g>`)
    this.icon(dir, x + 5, y + 5, 18, isDisabled ? p.t2 : p.t1)
    if (!isDisabled) this.hit(id, x, rowY, d, rowH, { x, y, w: d, h: d, r: 8 })
    return d
  }

  // A segmented control: the selected option filled with the accent; on a
  // change the fill slides over from the old option.
  segments(idPrefix: string, x: number, rowY: number, rowH: number, options: [string, string][], current: string, maxW?: number, prev?: string) {
    const p = this.p
    let widths = options.map(([, lab]) => Math.ceil(textW(lab, 12, true) + 22))
    const total0 = widths.reduce((a, b) => a + b, 0) + 6
    if (maxW !== undefined && total0 > maxW) {
      const k = (maxW - 6) / (total0 - 6)
      widths = widths.map(w => Math.floor(w * k))
    }
    const total = widths.reduce((a, b) => a + b, 0) + 6
    const h = 28
    const y = rowY + (rowH - h) / 2
    this.parts.push(`<rect x="${x + 0.5}" y="${y + 0.5}" width="${total - 1}" height="${h - 1}" rx="8" fill="${p.fld}" stroke="${p.panE}"></rect>`)
    const xs: number[] = []
    let cx = x + 3
    for (const w of widths) {
      xs.push(cx)
      cx += w
    }
    const at = options.findIndex(o => o[0] === current)
    const from = prev === undefined ? -1 : options.findIndex(o => o[0] === prev)
    if (at >= 0) {
      const slide = from >= 0 && from !== at ? this.once(`from{transform:translateX(${(xs[from] ?? 0) - (xs[at] ?? 0)}px)}to{transform:none}`, 200) : ''
      this.parts.push(`<rect x="${xs[at]}" y="${y + 3}" width="${widths[at]}" height="${h - 6}" rx="6" fill="${p.accF}" filter="url(#sh)"${slide}></rect>`)
    }
    options.forEach(([value, lab], i) => {
      const sw = widths[i] ?? 0
      const on = i === at
      this.parts.push(`<text x="${(xs[i] ?? 0) + sw / 2}" y="${y + 18.3}" font-size="12" font-weight="600" fill="${on ? p.onAcc : p.t2}" text-anchor="middle" ${FONT}>${esc(fit(lab, sw - 8, 12, true))}</text>`)
      this.hit(`${idPrefix}${value}`, xs[i] ?? 0, rowY, sw, rowH, { x: xs[i] ?? 0, y: y + 3, w: sw, h: h - 6, r: 6 })
    })
    return total
  }

  // The tab bar: a sunken track, the active tab raised, its icon in
  // the accent and a 2 px accent bar under its label; it slides on a change.
  tabs(idPrefix: string, x: number, rowY: number, rowH: number, list: readonly string[], active: string, cell: number, icons: Record<string, string>, prev?: string, isIconsOnly = false) {
    const p = this.p
    const h = 35
    const y = rowY + (rowH - h) / 2
    this.parts.push(`<rect x="${x + 0.5}" y="${y + 0.5}" width="${list.length * cell - 1}" height="${h - 1}" rx="10" fill="${p.fld}" stroke="${p.panE}"></rect>`)
    const at = list.indexOf(active)
    const from = prev === undefined ? -1 : list.indexOf(prev)
    if (at >= 0) {
      const slide = from >= 0 && from !== at ? this.once(`from{transform:translateX(${(from - at) * cell}px)}to{transform:none}`, 220) : ''
      this.parts.push(`<rect x="${x + at * cell + 4}" y="${y + 4}" width="${cell - 8}" height="${h - 8}" rx="7" fill="${p.ctl}" stroke="${p.ctlE}" filter="url(#sh)"${slide}></rect>`)
    }
    list.forEach((t, i) => {
      const cx = x + i * cell
      const on = i === at
      const ic = icons[t]
      if (isIconsOnly && ic) {
        // Narrow: the icon alone, the accent bar under it; the page title names the tab.
        const ix = cx + (cell - 16) / 2
        this.icon(ic, ix, y + 8, 16, on ? p.acc : p.t2)
        if (on) this.parts.push(`<rect x="${ix}" y="${y + h - 8}" width="16" height="2" rx="1" fill="${p.accF}"></rect>`)
        this.hit(`${idPrefix}${t}`, cx, rowY, cell, rowH, { x: cx + 4, y: y + 4, w: cell - 8, h: h - 8, r: 7 })
        return
      }
      const label = fit(t, cell - 30, 12, true)
      const lw = textW(label, 12, true)
      const lx = cx + (cell - lw - (ic ? 19 : 0)) / 2
      if (ic) this.icon(ic, lx, y + 10.5, 14, on ? p.acc : p.t2)
      this.parts.push(`<text x="${lx + (ic ? 19 : 0)}" y="${y + 21.8}" font-size="12" font-weight="${on ? 600 : 400}" fill="${on ? p.t1 : p.t2}" ${FONT}>${esc(label)}</text>`)
      if (on) this.parts.push(`<rect x="${lx + (ic ? 19 : 0)}" y="${y + h - 8}" width="${lw}" height="2" rx="1" fill="${p.accF}"></rect>`)
      this.hit(`${idPrefix}${t}`, cx, rowY, cell, rowH, { x: cx + 4, y: y + 4, w: cell - 8, h: h - 8, r: 7 })
    })
    return list.length * cell
  }

  // An on/off switch: accent when on; the knob slides on a change.
  toggle(id: string, x: number, rowY: number, rowH: number, isOn: boolean, isDisabled = false, prevOn?: boolean) {
    const p = this.p
    const w = 42
    const h = 22
    const y = rowY + (rowH - h) / 2
    const op = isDisabled ? ' opacity="0.45"' : ''
    const slide = prevOn !== undefined && prevOn !== isOn ? this.once(`from{transform:translateX(${isOn ? -20 : 20}px)}to{transform:none}`, 180) : ''
    const track = isOn ? `fill="${p.accF}"` : `fill="${p.fld}" stroke="${p.panE}"${isDisabled ? ' stroke-dasharray="3 3"' : ''}`
    this.parts.push(`<g${op}><rect x="${x + 0.5}" y="${y + 0.5}" width="${w - 1}" height="${h - 1}" rx="11" ${track}></rect><circle cx="${isOn ? x + w - 11 : x + 11}" cy="${y + 11}" r="8" fill="${isOn ? p.onAcc : p.t2}"${slide}></circle></g>`)
    if (!isDisabled) this.hit(id, x - 4, rowY, w + 8, rowH, { x, y, w, h, r: 11 })
    return w
  }

  // A panel: the raised group surface.
  panel(x: number, y: number, w: number, h: number) {
    this.parts.push(`<rect x="${x + 0.5}" y="${y + 0.5}" width="${w - 1}" height="${h - 1}" rx="10" fill="${this.p.pan}" stroke="${this.p.panE}"></rect>`)
  }

  divider(x: number, y: number, w: number) {
    this.parts.push(`<rect x="${x}" y="${y}" width="${w}" height="1" fill="${this.p.div}"></rect>`)
  }

  // A text link in the accent with an icon, anchored at its right end.
  // isQuiet: the hint colour, for links that are not real choices (GitHub,
  // Report a bug, Hide band); the accent stays for selected, on and primary.
  link(id: string, xEnd: number, rowY: number, rowH: number, label: string, icon?: string, isQuiet = false) {
    const p = { ...this.p, acc: isQuiet ? this.p.t2 : this.p.acc }
    const tw = textW(label, 12, true)
    const w = tw + (icon ? 19 : 0)
    const x0 = xEnd - w
    if (icon) this.icon(icon, x0, rowY + (rowH - 14) / 2, 14, p.acc)
    this.parts.push(`<text x="${x0 + (icon ? 19 : 0)}" y="${rowY + rowH / 2 + 4.3}" font-size="12" font-weight="600" fill="${p.acc}" ${FONT}>${esc(label)}</text>`)
    this.hit(id, x0 - 4, rowY, w + 8, rowH, { x: x0 - 5, y: rowY + 2, w: w + 10, h: rowH - 4, r: 6 })
    return w
  }

  // The author credit: "by" in the hint colour, the name the only press
  // target, quiet (hint colour, dotted underline). Returns its width.
  credit(x: number, rowY: number, rowH: number, size = 11.5, id = 'madeby') {
    const p = this.p
    const by = 'by '
    const name = 'Alexandru Mareș'
    const bw = textW(by, size)
    const nw = textW(name, size, true)
    const base = rowY + rowH / 2 + size * 0.36
    this.parts.push(`<text x="${x}" y="${base}" font-size="${size}" fill="${p.t2}" xml:space="preserve" ${FONT}>${by}</text>`)
    this.parts.push(`<text x="${x + bw}" y="${base}" font-size="${size}" font-weight="600" fill="${p.t2}" ${FONT}>${name}</text>`)
    this.parts.push(`<rect x="${x + bw}" y="${base + 2.5}" width="${nw}" height="1" fill="${p.t2}" opacity="0.5"></rect>`)
    this.hit(id, x + bw - 3, rowY, nw + 6, rowH, { x: x + bw - 4, y: rowY + 3, w: nw + 8, h: rowH - 6, r: 6 })
    return bw + nw
  }

  // A doorway card: tinted tile, title, one-line summary, chevron.
  card(id: string, x: number, y: number, w: number, h: number, title: string, summary: string, tint: 'b' | 'g' | 'a' | 'r', icon: string) {
    const p = this.p
    this.panel(x, y, w, h)
    this.tile(x + 12, y + (h - 24) / 2, tint, icon)
    this.text(x + 46, y + 5, 20, title, { size: 13, bold: true, maxW: w - 80 })
    this.text(x + 46, y + 23, 20, summary, { color: p.t2, size: 11.5, maxW: w - 80 })
    this.icon('right', x + w - 26, y + (h - 16) / 2, 16, p.t2)
    this.hit(id, x, y, w, h, { x, y, w, h, r: 10 })
  }

  // A drawn text field: wrapped text, placeholder, a blinking caret while it
  // is typed into. The click layer types (svg-hit.tsx).
  field(id: string, x: number, y: number, w: number, h: number, text: string, placeholder: string, isEditing: boolean) {
    const p = this.p
    this.parts.push(`<rect x="${x + 0.5}" y="${y + 0.5}" width="${w - 1}" height="${h - 1}" rx="8" fill="${p.fld}" stroke="${isEditing ? p.acc : p.ctlE}" stroke-width="${isEditing ? 1.5 : 1}"></rect>`)
    const pad = 12
    const lineH = 17
    const maxLines = Math.max(1, Math.floor((h - 14) / lineH))
    const lines = text === '' ? [] : wrapLines(text, w - pad * 2 - 6)
    const shown = lines.slice(-maxLines)
    if (shown.length === 0) this.parts.push(`<text x="${x + pad}" y="${y + 20.5}" font-size="12" fill="${p.t2}" ${FONT}>${esc(fit(placeholder, w - pad * 2))}</text>`)
    shown.forEach((ln, i) => {
      this.parts.push(`<text x="${x + pad}" y="${y + 20.5 + i * lineH}" font-size="12" fill="${p.t1}" xml:space="preserve" ${FONT}>${esc(ln)}</text>`)
    })
    if (isEditing) {
      const last = shown[shown.length - 1] ?? ''
      const cx = x + pad + textW(last, 12) + 1
      const cy = y + 10 + Math.max(0, shown.length - 1) * lineH
      const blink = this.isMotion ? ' style="animation:sp-blink 1.05s steps(1) infinite"' : ''
      this.parts.push(`<rect x="${cx}" y="${cy}" width="1.5" height="14" fill="${p.acc}"${blink}></rect>`)
    }
    this.hit(id, x, y, w, h, { x, y, w, h, r: 8 })
  }

  // The note writer: a field-like button. Pressed, the prompt box below
  // takes the note (keys never reach a mod's picture on the desktop).
  writeBox(id: string, x: number, y: number, w: number, h: number, isWriting: boolean) {
    const p = this.p
    this.parts.push(`<rect x="${x + 0.5}" y="${y + 0.5}" width="${w - 1}" height="${h - 1}" rx="8" fill="${p.fld}" stroke="${isWriting ? p.acc : p.ctlE}" stroke-width="${isWriting ? 1.5 : 1}"${isWriting ? '' : ' stroke-dasharray="4 3"'}></rect>`)
    this.tile(x + 14, y + (h - 24) / 2, 'b', 'note')
    const title = isWriting ? 'Writing in the prompt box below' : 'Write a note'
    const sub = isWriting ? 'It starts with /save-note. Press Enter there to keep it; it shows up here.' : 'Click: the prompt box below gets /save-note and you type the note there.'
    this.text(x + 48, y + h / 2 - 19, 20, title, { size: 12.5, bold: true, maxW: w - 64 })
    this.text(x + 48, y + h / 2 - 1, 20, sub, { size: 11.5, color: p.t2, maxW: w - 64 })
    if (isWriting) this.icon('right', x + w - 30, y + (h - 16) / 2, 16, p.acc)
    this.hit(id, x, y, w, h, { x, y, w, h, r: 8 })
  }

  // A toast (in the header): accent tint, a check that draws itself, the
  // words, and Undo when offered; it rises in once.
  toast(xEnd: number, rowY: number, rowH: number, label: string, undoId: string | null, isNew: boolean, maxW = 360) {
    const p = this.p
    const undoW = undoId ? textW('Undo', 12, true) + 16 : 0
    const words = fit(label, maxW - 34 - undoW, 12, true)
    const w = Math.ceil(textW(words, 12, true) + 34 + undoW)
    const x0 = xEnd - w
    const y = rowY + (rowH - 26) / 2
    const rise = isNew ? this.once('from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}', 200) : ''
    this.parts.push(`<g${rise}>`)
    this.parts.push(`<rect x="${x0}" y="${y}" width="${w}" height="26" rx="13" fill="${p.accS}"></rect>`)
    this.check(x0 + 10, y + 6, 14, p.acc, isNew)
    this.parts.push(`<text x="${x0 + 30}" y="${y + 17.3}" font-size="12" font-weight="600" fill="${p.t1}" ${FONT}>${esc(words)}</text>`)
    if (undoId) this.parts.push(`<text x="${xEnd - 12}" y="${y + 17.3}" font-size="12" font-weight="600" fill="${p.acc}" text-anchor="end" ${FONT}>Undo</text>`)
    this.parts.push('</g>')
    if (undoId) this.hit(undoId, xEnd - undoW - 6, rowY, undoW + 6, rowH, { x: xEnd - undoW - 4, y, w: undoW + 4, h: 26, r: 13 })
    return w
  }

  svg() {
    const p = this.p
    const enter = this.isEnter && this.isMotion && Scene.isOneShotOn
    const kf = this.keyframes.join('') + (enter ? `@keyframes sp-enter{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}` : '')
    const style = `<style>:root,svg{color-scheme:${p.scheme};background:transparent}@keyframes sp-blink{50%{opacity:0}}${kf}</style>`
    const defs = `<defs><filter id="sh" x="-20%" y="-40%" width="140%" height="200%"><feDropShadow dx="0" dy="1" stdDeviation="0.6" flood-color="${p.sh}"></feDropShadow><feDropShadow dx="0" dy="3" stdDeviation="3" flood-color="${p.sh}" flood-opacity="0.6"></feDropShadow></filter></defs>`
    const rise = enter ? ` style="animation:sp-enter 180ms ${EASE} both"` : ''
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${this.w}" height="${this.h}" viewBox="0 0 ${this.w} ${this.h}">${style}${defs}<g${rise}>${this.parts.join('')}</g></svg>`
  }
}

// The marks a view's picture carries for pointer and keyboard: pressed wash,
// hover tint, focus ring, the drawer's hover line, then the tooltip last.
// They are drawn into the view's own picture (withMarks), never a second Svg:
// the desktop does not repaint a separate hover picture when it is removed.
export type Marks = { hover: string | null; focus: string | null; pressed?: string | null; tip?: string; line?: { x: number; y: number; h: number; text: string; maxW: number }; regions?: readonly Region[]; cards?: readonly Box[]; texts?: readonly Box[] }

// Pure: the box a text run covers, from its baseline and anchor.
export function textRun(x: number, base: number, w: number, size: number, anchor: 'start' | 'middle' | 'end' = 'start'): Box {
  const x0 = anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w : x
  return { x: x0, y: base - size * 0.8, w, h: size * 1.05 }
}

const hits = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y

// Pure: where a tooltip goes. Above the control, else below, right, left;
// never over its own control's drawn box (3 px clear), never over a native control's
// box (a vis box with no click region), another control or any drawn text,
// and inside the card that holds the control when any spot there is free.
export function tipBox(w: number, h: number, vis: Record<string, VisBox>, hover: string, tw: number, regions: readonly Region[] = [], cards: readonly Box[] = [], texts: readonly Box[] = []) {
  const hv = vis[hover]!
  const th = 24
  const cx = Math.round(Math.min(Math.max(2, hv.x + hv.w / 2 - tw / 2), w - tw - 2))
  const cy = Math.round(hv.y + hv.h / 2 - th / 2)
  const lx = Math.round(hv.x)
  const rx = Math.round(hv.x + hv.w - tw)
  const cands = [
    { x: cx, y: hv.y - 28 },
    { x: cx, y: hv.y + hv.h + 4 },
    { x: hv.x + hv.w + 6, y: cy },
    { x: hv.x - tw - 6, y: cy },
    { x: lx, y: hv.y - 28 },
    { x: rx, y: hv.y - 28 },
    { x: lx, y: hv.y + hv.h + 4 },
    { x: rx, y: hv.y + hv.h + 4 },
  ].map(c => ({ ...c, w: tw, h: th }))
  const ids = new Set(regions.map(r => r.id))
  const natives = regions.length ? Object.entries(vis).filter(([id]) => !ids.has(id)).map(([, v]) => v) : []
  const others = [...Object.entries(vis).filter(([id]) => id !== hover && ids.has(id)).map(([, v]) => v), ...regions.filter(r => r.id !== hover)]
  const grow = (b: Box) => ({ x: b.x - 3, y: b.y - 3, w: b.w + 6, h: b.h + 6 })
  const own = [grow(hv)]
  const ok = cands.filter(c => c.x >= 2 && c.y >= 0 && c.x + c.w <= w - 2 && c.y + c.h <= h && !own.some(o => hits(c, o)) && !natives.some(n => hits(c, n)) && !others.some(o => hits(c, o)) && !texts.some(t => hits(c, t)))
  const card = cards.find(k => hv.x >= k.x && hv.y >= k.y && hv.x + hv.w <= k.x + k.w && hv.y + hv.h <= k.y + k.h)
  const inside = (c: Box) => !!card && c.x >= card.x && c.y >= card.y && c.x + c.w <= card.x + card.w && c.y + c.h <= card.y + card.h
  // No free spot (a dense chip grid): no tooltip; the control's own label stands.
  return ok.find(inside) ?? ok[0] ?? null
}

export function marksParts(w: number, h: number, p: Palette, vis: Record<string, VisBox>, m: Marks) {
  const parts: string[] = []
  // A pressed control: a brief accent wash and ring, so every press is seen.
  const pv = m.pressed ? vis[m.pressed] : undefined
  if (pv) parts.push(`<rect x="${pv.x}" y="${pv.y}" width="${pv.w}" height="${pv.h}" rx="${pv.r}" fill="${p.acc}" fill-opacity="0.22" stroke="${p.acc}" stroke-width="1.5"></rect>`)
  const hv = m.hover ? vis[m.hover] : undefined
  if (hv) parts.push(`<rect x="${hv.x}" y="${hv.y}" width="${hv.w}" height="${hv.h}" rx="${hv.r}" fill="${p.hov}"></rect>`)
  const fv = m.focus ? vis[m.focus] : undefined
  if (fv) parts.push(`<rect x="${fv.x - 2}" y="${fv.y - 2}" width="${fv.w + 4}" height="${fv.h + 4}" rx="${fv.r + 2}" fill="none" stroke="${p.acc}" stroke-width="2"></rect>`)
  if (m.line && m.line.text !== '') parts.push(`<text x="${m.line.x}" y="${m.line.y + m.line.h / 2 + 4.1}" font-size="11.5" fill="${p.t2}" ${FONT}>${esc(fit(m.line.text, m.line.maxW, 11.5))}</text>`)
  if (hv && m.tip) {
    const tw = Math.ceil(textW(m.tip, 11.5)) + 16
    const b = tipBox(w, h, vis, m.hover!, tw, m.regions, m.cards, m.texts)
    if (b) parts.push(`<rect x="${b.x}" y="${b.y}" width="${tw}" height="24" rx="6" fill="${p.t1}"></rect><text x="${b.x + tw / 2}" y="${b.y + 16}" font-size="11.5" fill="${p.pan}" text-anchor="middle" ${FONT}>${esc(m.tip)}</text>`)
  }
  return parts.join('')
}

// Pure: the picture with its marks drawn on top, inside the same Svg.
export function withMarks(svg: string, marks: string) {
  return marks === '' ? svg : svg.replace(/<\/svg>\s*$/, `${marks}</svg>`)
}

// Pure: the picture without its one-shot entry motion, used once it has
// played, so a hover redraw does not play it again.
export function stillOf(svg: string) {
  return svg.replace(/ style="animation:sp-enter[^"]*"/, '')
}

// The marks alone as a picture (tests compare its boxes with the view's).
export function overlaySvg(w: number, h: number, p: Palette, vis: Record<string, VisBox>, hover: string | null, focus: string | null, line?: Marks['line'], tip?: string, pressed?: string | null) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><style>:root,svg{color-scheme:${p.scheme};background:transparent}</style>${marksParts(w, h, p, vis, { hover, focus, line, tip, pressed })}</svg>`
}

// Pure: the click layer's regions, cut around native controls. A native
// control's box is a vis box with no region of its own (Frame.place); no
// region may lie over it, so the click layer never takes its pointer.
export function clickRegions(regions: readonly Region[], vis: Record<string, VisBox>): Region[] {
  const ids = new Set(regions.map(r => r.id))
  const natives = Object.entries(vis).filter(([id]) => !ids.has(id)).map(([, v]) => v)
  return regions.filter(r => !natives.some(n => hits(r, n)))
}

// Pure: the region under a px point, or null. The topmost (last drawn)
// region wins where two overlap, as in svg-hit.tsx.
export function regionAt(regions: readonly Region[], px: number, py: number) {
  for (let i = regions.length - 1; i >= 0; i--) {
    const r = regions[i]!
    if (px >= r.x && px < r.x + r.w && py >= r.y && py < r.y + r.h) return r.id
  }
  return null
}

// Pure: keep regions inside a rectangle and shift them to its origin.
export function regionsIn(regions: readonly Region[], x: number, y: number, w: number, h: number): Region[] {
  return regions
    .filter(r => r.x + r.w > x && r.x < x + w && r.y + r.h > y && r.y < y + h)
    .map(r => ({ id: r.id, x: r.x - x, y: r.y - y, w: r.w, h: r.h }))
}

// A brand file (assets/brand) nested at (x, y) in a w x h box, keeping its
// view box. fill paints a one-colour icon; recolor swaps the marks' own
// near-white or near-black fill for a colour (the rail and row icons).
// '' when the file is missing or has no view box.
export function nestSvg(svg: string | undefined, x: number, y: number, w: number, h: number, fill?: string, recolor?: string) {
  if (!svg) return ''
  let body = svg.replace(/<\?xml[^>]*>/g, '').replace(/<!DOCTYPE[^>]*>/gi, '').trim()
  if (recolor) body = body.replace(/rgb\(\s*(242|13)\s*,\s*\1\s*,\s*\1\s*\)/g, recolor)
  const style = `fill-rule:evenodd;clip-rule:evenodd${fill ? `;fill:${fill}` : ''}`
  const out = body.replace(/<svg\b[^>]*?\bviewBox="([^"]+)"[^>]*>/, (_m, vb) => `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="${vb}" preserveAspectRatio="xMidYMid meet" overflow="visible" style="${style}">`)
  return out.startsWith('<svg x=') ? out : ''
}
