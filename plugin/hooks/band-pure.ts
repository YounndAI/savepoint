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

// The band's pure helpers: buttons, text lines, narrow forms, verdict and
// cache clock. No $, no shared state, so design/render/band.ts draws the
// boards with the same code the band runs.

import { type BandLine, bandLines, bandVerdict, cacheFact, type CacheTemp, cacheTemp, compactVerdict, dropUncommitted, type Fact, GROUP, isCacheShown, isKeptWarm, isVerdictDue, keptWarmWords, SAVE_FORK_MIN_MS, type Snapshot, type Verdict, type View } from './state'
import { langKey, ref, t, tr, type MessageRef } from './i18n/index'
import { CELL, fit, graphemes, iconPath, palette, shadowDefs, svgRoot, textW, wrapLines } from './svg-kit'
import type { StateKey } from './theme'

// Drawn icon buttons: one picture plus a transparent click layer
// (svg-hit.tsx), as the menu does.
const BTN = 28
const BTN_GAP = 6
const ICON_OF: Record<string, string> = { save: 'save', resume: 'play', 'open-save': 'external', 'fresh-start': 'chat', 'keep-warm': 'flame', compact: 'layers', retry: 'refresh' }
const TIP_OF: Record<string, MessageRef> = { save: ref('band.tip.save'), resume: ref('band.tip.resume'), 'open-save': ref('band.tip.openSave'), 'fresh-start': ref('band.tip.freshStart'), 'keep-warm': ref('band.tip.keepWarm'), compact: ref('band.tip.compact'), retry: ref('band.tip.retry') }
const queuedTip = (tip: string, isQueued: boolean) => (isQueued ? t('band.tip.queued', { tip }) : tip)

export type BandBtn = { id: string; icon: string; tip: string; isPrimary: boolean }

export function bandButtons(action: { id: string; label: string } | null, isQuiet: boolean, isQueued: boolean, isMenuOpen: boolean): BandBtn[] {
  const out: BandBtn[] = []
  if (action) {
    const tip = TIP_OF[action.id]
    out.push({ id: action.id, icon: ICON_OF[action.id] ?? 'check', tip: queuedTip(tip ? tr(tip) : action.label, isQueued), isPrimary: !isQuiet })
  }
  if (isMenuOpen) {
    out.push({ id: 'hide-band', icon: 'eye-off', tip: t('band.tip.hide'), isPrimary: false })
    out.push({ id: 'github', icon: 'github', tip: t('band.tip.github'), isPrimary: false })
  }
  out.push({ id: 'menu', icon: isMenuOpen ? 'x' : 'menu', tip: isMenuOpen ? t('band.tip.close') : t('band.tip.menu'), isPrimary: false })
  return out
}

export function stripCols(n: number) {
  return Math.ceil((n * BTN + (n - 1) * BTN_GAP + 6) / CELL)
}

export function bandStrip(btns: BandBtn[], wPx: number, hPx: number, scheme: 'dark' | 'light', hover: string | null) {
  const p = palette(scheme)
  const total = btns.length * BTN + (btns.length - 1) * BTN_GAP
  const x0 = Math.round(wPx - total - 2)
  const y = Math.round((hPx - BTN) / 2)
  const parts: string[] = []
  const regions: { id: string; x: number; y: number; w: number; h: number }[] = []
  let hov = ''
  // Matches the drawer's pill buttons in svg-kit.
  btns.forEach((b, i) => {
    const x = x0 + i * (BTN + BTN_GAP)
    const fill = b.isPrimary ? p.accF : p.ctl
    const fg = b.isPrimary ? p.onAcc : p.t1
    parts.push(`<rect x="${x + 0.5}" y="${y + 0.5}" width="${BTN - 1}" height="${BTN - 1}" rx="8" fill="${fill}"${b.isPrimary ? '' : ` stroke="${p.ctlE}"`} filter="url(#sh)"></rect>`)
    const d = iconPath(b.icon)
    const k = 14 / 24
    if (d) parts.push(`<g transform="translate(${x + 7} ${y + 7}) scale(${k})"><path d="${d}" fill="none" stroke="${fg}" stroke-width="${(1.7 / k).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round"></path></g>`)
    regions.push({ id: b.id, x, y, w: BTN, h: BTN })
    if (hover === b.id) hov += `<rect x="${x}" y="${y}" width="${BTN}" height="${BTN}" rx="8" fill="${p.hov}"></rect>`
  })
  const svg = (body: string) => svgRoot(wPx, hPx, p, `${shadowDefs(p)}${body}`)
  // The hover is drawn into the strip itself: on desktop a separate hover
  // picture stays on screen after it is removed.
  return { svg: svg(parts.join('') + hov), regions, total }
}

// The lines with the cache fact, unless it adds a row or cuts a line that
// fitted without it. Only the facts line may change, and it must not be cut.
export function pickCacheLines<T extends { text: string }>(without: T[], withCache: T[] | null): T[] {
  if (withCache === null) return without
  if (withCache.length !== without.length) return without
  const changed = without.map((l, i) => (l.text === withCache[i]!.text ? -1 : i)).filter(i => i >= 0)
  if (changed.length === 0) return withCache
  if (changed.length > 1) return without
  return withCache[changed[0]!]!.text.endsWith('…') ? without : withCache
}

// The short line 1 and facts when the full line 1 does not fit after
// the icon and word (state.ts COPY holds both forms).
export function narrowOf(v: View, textCols: number): View {
  const room = textCols * CELL * 0.94 - 16 - 15 - textW(v.word, 12.5, true)
  if (textW(v.sentence, 12.5) <= room) return v
  return { ...v, sentence: v.sentenceShort, detail: v.detailShort, facts: v.factsShort }
}

const isDetailShownOf = (state: StateKey, dm: string) => dm === 'always' || (dm === 'needed' && GROUP[state] !== 'rest' && GROUP[state] !== 'cache')

// The narrow forms and the verdict deduped against the facts line actually
// drawn: a short facts line can drop a blocker the full one carried, and the
// verdict then names it. v has the Uncommitted setting applied already.
export function narrowWords(state: StateKey, v: View, verdict0: Verdict | null, verdict: Verdict | null, textCols: number, bandDetail: string, isRuler = false): { v: View; verdict: Verdict | null } {
  const n = narrowOf(v, textCols)
  if (n === v || isRuler) return { v: n, verdict }
  return { v: n, verdict: bandVerdict(state, verdict0, isDetailShownOf(state, bandDetail) ? n.facts : []) }
}

// Shared by bandBody and tests/band-text.test.ts, so the tests read what the
// band draws. restLines: without a hover tip; lines: drawn now, never more
// rows than restLines (a longer hover tip is cut to fit).
export type BandTextIn = { state: StateKey; v: View; cacheFact: string | null; isRuler: boolean; verdict: Verdict | null; pick: { isRouted?: boolean; effort?: string | null } | null; isPaused: boolean; bandDetail: string; hoverTip: string; textCols: number; bodyCols: number; longRun: string | null; verdictFull?: Verdict | null; keptFact?: string | null }
export function bandTextOf(i: BandTextIn): { lines: BandLine[]; restLines: BandLine[] } {
  const { state, v, verdict } = i
  const isDetailShown = isDetailShownOf(state, i.bandDetail)
  // Facts and verdict are cut separately, so a long verdict never pushes the
  // facts off the band. The pick word shows only in rest, attention and cache.
  const isPickShown = GROUP[state] === 'rest' || GROUP[state] === 'attention' || GROUP[state] === 'cache'
  // The model name stays as it is in every language.
  const pickText = i.pick && isPickShown ? (i.pick.isRouted ? 'Haiku' : effortText(i.pick.effort)) : ''
  const pick: Fact[] = pickText ? [{ id: 'pick', text: pickText }] : []
  const base = v.facts
  const facts0 = [...base, ...pick]
  // The keep-warm span is an optional fact like the cache one: shown only when
  // it fits without a new row or a cut. Callers pass null with the drawer
  // open (the drawer says it) and on the narrow band (dropped first).
  const extra: Fact | null = i.isRuler ? null : i.cacheFact ? { id: 'cache', text: i.cacheFact } : i.keptFact ? { id: 'kept-warm', text: i.keptFact } : null
  const factsC = extra ? [...base, extra, ...pick] : facts0
  // No paused prefix when the shown state is Paused itself.
  const isPausedPrefix = i.isPaused && state !== 'paused'
  const shown = (fs: Fact[]): Fact[] => (isDetailShown ? (isPausedPrefix ? [{ id: 'paused', text: t('band.fact.pausedPrefix') }, ...fs] : fs) : [])
  // Up to 4 rows: state, facts, the long-run line (wide bands only), the verdict.
  const linesOf = (fs: Fact[]) => bandLines(fs, verdict, i.textCols * CELL * 0.94, (x: string) => textW(x, 12.5), 3, i.bodyCols * CELL >= 560 ? i.longRun : null)
  const restLines = pickCacheLines(linesOf(shown(facts0)), factsC === facts0 ? null : linesOf(shown(factsC)))
  if (i.hoverTip === '') return { lines: restLines, restLines }
  // The hover tip is text: a drawn tooltip picture stays on screen on desktop.
  // The tip is cut, never the verdict, and the verdict shows in full because
  // the facts it was deduped against are covered.
  const rows = Math.max(1, restLines.length)
  const vFull = i.verdictFull !== undefined ? i.verdictFull : verdict
  const tipParts: Fact[] = [{ id: 'tip', text: i.hoverTip }]
  const hover = bandLines(tipParts, vFull, i.textCols * CELL * 0.94, (x: string) => textW(x, 12.5), rows, null)
  return { lines: hover.slice(0, rows), restLines }
}

// The aura file's stem: every state, Working included, has one art named
// after it (art/final/working-dark.svg); the task count never picks the art.
export function auraStemOf(state: StateKey, _s?: Snapshot): string {
  return state
}

// The cache clock: read by the band's rim, its facts line, the
// drawer and the dock. Whole minutes only (redraws at most once a minute).
// isWarming: a ping runs or keep warm holds the chat between pings.
// kept: "Kept warm up to 3 h" while keep warm holds, else null; it takes the
// cache fact's place on the facts line, and the warm rim shows under any word.
export type CacheView = { temp: CacheTemp | null; left: number | null; ttl: number | null; isWarming: boolean; fact: string | null; kept?: string | null; coolsAt: number | null; isForkable: boolean; isRim: boolean; lastReplyAt: number | null }
export function cacheViewOf(state: StateKey, s: Snapshot): CacheView {
  // coolsAt adds the same whole minutes the clock shows.
  // Cold is 0: a count of minutes since it cooled would redraw every minute for nothing.
  const left = s.cacheLeft === null ? null : s.cacheLeft > 0 ? Math.ceil(s.cacheLeft / 60_000) * 60_000 : 0
  const isHeld = isKeptWarm(s)
  const isWarm = s.isWarming || isHeld
  return { temp: cacheTemp(s.cacheLeft, s.cacheTtl, isWarm), left, ttl: s.cacheTtl ?? null, isWarming: isWarm, fact: isHeld ? null : cacheFact(state, s.cacheLeft, s.cacheTtl, s.isWarming), kept: isHeld ? keptWarmWords(s.keptWarm!) : null, coolsAt: left !== null && left > 0 ? Math.floor(s.at / 60_000) * 60_000 + left : null, isForkable: s.cacheLeft !== null && s.cacheLeft >= SAVE_FORK_MIN_MS, isRim: isHeld || isCacheShown(s.cacheLeft, s.cacheTtl), lastReplyAt: s.lastReplyAt ?? null }
}

// The verdict and cache clock the band draws for a state.
export function bandWordsOf(state: StateKey, v: View, vs: Snapshot, opts: { bandVerdict: string; bandDetail: string; bandUncommitted: string }, isWorking: boolean, isRuler = false): { verdict0: Verdict | null; verdict: Verdict | null; cache: CacheView } {
  // The compact-readiness verdict, shown when it matters or always (Band setting).
  const vo = opts.bandVerdict
  // The verdict follows the state shown: while a turn holds the band at Saved
  // (no state jumps mid-turn), it must not say "work not saved" under it.
  const isShownSaved = state === 'saved' || state === 'restored'
  const verdict0 = isRuler || vo === 'hidden' || (vo === 'needed' && !isVerdictDue(state, vs)) ? null : compactVerdict(isShownSaved ? { ...vs, edits: 0, agentEdits: 0 } : vs, isWorking, opts.bandUncommitted === 'hidden')
  // Only blockers not already shown; Held's "/compact again to go anyway" lives here.
  // Dedupe only against a facts line the band draws (Second line setting).
  const shownFacts = !isDetailShownOf(state, opts.bandDetail) ? [] : opts.bandUncommitted === 'hidden' ? dropUncommitted(v.facts) : v.facts
  const verdict = isRuler ? null : bandVerdict(state, verdict0, shownFacts)
  return { verdict0, verdict, cache: cacheViewOf(state, vs) }
}

// With the drawer open, the band leaves out facts the drawer owns: the save
// point (the Automatic saving card) and the last save's age (the menu's Saved row).
export function drawerFacts(facts: Fact[]): Fact[] {
  return facts.filter(f => f.id !== 'save-point' && f.id !== 'save-age')
}

// The effort fact for the effort picked this prompt, or '' for none.
function effortText(level: string | null | undefined): string {
  if (level === 'low') return t('band.fact.effort.low')
  if (level === 'medium') return t('band.fact.effort.medium')
  if (level === 'high') return t('band.fact.effort.high')
  return ''
}

// Pure: a hover tip cut to the band's own text room, so the icon column
// keeps its place (desktop Text does not truncate inside the row). Line 1
// sits after the state icon and word; what does not fit goes to line 2,
// which replaces the first detail line for TIP_MS. Cut only past two lines.
// The break follows the language: between words, or between characters in
// a language written without spaces (svg-kit wrapLines).
export function tipLines(tip: string, word: string, textCols: number): [string, string | null] {
  const room = textCols * CELL * 0.94
  const w1 = Math.max(40, room - 16 - 15 - textW(word, 12.5, true))
  const w2 = Math.max(40, room - 22.5)
  if (textW(tip, 12.5) <= w1) return [tip, null]
  const first = wrapLines(tip, w1, 12.5)[0] ?? ''
  if (first === '') return [fit(tip, w1, 12.5), null]
  // Any whitespace (a stray newline too) between the lines goes, so line 2
  // never starts blank.
  const rest = tip.slice(first.length).replace(/^\s+/u, '')
  if (rest === '') return [first, null]
  return [first, textW(rest, 12.5) <= w2 ? rest : fit(rest, w2, 12.5)]
}

// The aura's fade measures text by width (fadeW below).
// A minute count before the shown language's minute unit (dur.minutes:
// "10m", "10分", "10 min") counts as two digits, so 10 becoming 9 keeps
// the same picture. A letter right after the unit ("10ms", "10 mins") means
// another word, except a letter of a script written without spaces: Japanese
// "9分前" and Korean "9분전" still count. The pattern is made once per
// language (langKey), not on every line drawn.
let fadeRe: { lang: string; re: RegExp | null } | null = null
const NO_SPACE_LETTER = '\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}\\p{Script=Hangul}'
function fadeReNow() {
  const lang = langKey()
  if (fadeRe?.lang === lang) return fadeRe.re
  const unit = t('dur.minutes', { n: 7 }).replace('7', '')
  const esc = unit.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') // i18n-measure
  const re = unit === '' ? null : new RegExp(`[0-9]{1,2}(?=${esc}(?!(?![${NO_SPACE_LETTER}])[\\p{L}\\p{N}_]))`, 'gu') // i18n-measure
  fadeRe = { lang, re }
  return re
}
// The band measures every line at 12.5 px (design/render/band.ts TXT).
const BAND_TXT = 12.5
// A line's drawn width in pixels for the aura fade, by text width (svg-kit
// textW), so CJK and Devanagari fade where their text really ends;
// a minute count measures as two digits.
export function fadeW(text: string) {
  const re = fadeReNow()
  return textW(re ? text.replace(re, '00') : text, BAND_TXT) // i18n-measure
}
// Where the band's text ends, in aura pixels: line 1 (word and sentence) or
// the widest line under it. band.tsx and the boards share it.
export function auraTextPx(word: string, sentence: string, lines: { text: string }[]) {
  const line1 = 48 + textW(word, BAND_TXT, true) + textW(` ${sentence}`, BAND_TXT) // i18n-measure
  return Math.max(line1, 36 + Math.max(0, ...lines.map(l => fadeW(l.text))))
}

// The native button column in cells, from its widest label: one cell per
// character (the measure before languages, so English columns stay as they
// were), or the label's drawn width where that is wider (CJK, Devanagari).
export function nativeCols(labels: string[]) {
  return Math.max(15, ...labels.map(l => Math.max(graphemes(l).length, Math.ceil(textW(l, 12.5) / CELL)) + 6))
}
