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

// The settings dock: plain data to a Scene (picture plus hit regions), with
// the same click layer and marks as the drawer. Counts, never
// money. Nothing is cut off: hints wrap in full; a control with no room moves
// under its text at full width.

import type { DoctorCheck, DoctorRun } from './doctor'
import { threadArtBody } from './art'
import { brandTip, pageLyt, pageYai } from './brand-pages'
import { clock, count, langKey, languages, percent, t, tokens, ts } from './i18n/index'
import { isDoneFlash, type FlashKind } from './flash'
import { esc, fit, isWideChar, palette, Scene, textRun, textW, wrapLines, type Palette, type VisBox } from './svg-kit'
import { size, when, type MenuOpts, type MenuSave } from './menu-scenes'
import { archiveView, bareDay, dayLabel, dayOf, filterSaves, hhmmOf, hopLabel, kindLabel, orderSessions, pageList, PER_PAGES, perDay, rangeOf, SAVES_QUERY, savesListView, SCOPE_LABELS, SESSION_QUERY, SORTS, tagsShown, timelineView, type ArchiveItem, type DroppedItem, type SavesQuery, type SavesScope, type SessionInfo, type SessionKind, type SessionQuery, type TimeEvent } from './views'

// One settings table for apply and Undo lives in menu-scenes.ts.
import { previewH, usagePreview } from './usage'
import { BAND_SEGMENTS, cacheHue, cacheMins, cacheShare, ringSvg, saveHint, segOf, type BandOpts, type MenuCache } from './menu-scenes'
export { BAND_SEGMENTS, segOf, type BandOpts }

// Only data savepoint tracks itself. Never money.
export type PaneLive = {
  ctx: number | null // share of the compact point, 0 to 100+
  cacheLeft: number | null // ms until the prompt cache cools; null when unknown
  cacheTtl: number | null // the cache's lifetime in ms (5 min or 1 h)
  warmToday: number // keep-warm requests that read the cache today
  warmHours: number[] // the last 12 hours, oldest first
  warmReadMax?: number // the largest cached read of today's keep-warm requests (the chat's size then), 0: none
  judge: { turns: number; low: number; medium: number; high: number; routed: number } | null // the session's tally, with the switches on or off; null: not read
}

export type PaneData = {
  opts: MenuOpts & BandOpts & { language?: string }
  jevKeyFrom?: 'option' | null // whether the Jev key option is set; never the key
  width: number // px
  scheme: 'dark' | 'light'
  version: string
  now: number
  logo?: string
  brand?: Record<string, string> // brand marks for this scheme by name (assets/brand), read at runtime
  applied: string | null
  flash: { id: string; label: string; kind?: FlashKind } | null
  undo?: { label: string; at?: number; field?: string } | null // field: the setting Undo puts back
  isArmed: boolean // Uninstall asks again
  isPaused: boolean
  saveFolder: string
  folders?: { id: string; label: string; path: string; isUsed: boolean; isSettings: boolean }[]
  savesPerPage?: number
  deleteArmed?: string | null // the save whose Delete asks again
  session?: { id8: string; title: string; now: string; hasSave: boolean; hasNote: boolean; sessions: number; continues?: string | null; infos?: SessionInfo[]; events?: TimeEvent[]; archive?: ArchiveItem[]; dropped?: DroppedItem[] } | null
  sessQuery?: SessionQuery // the Session tab's sub-view, filters, picked session and page
  saves: MenuSave[] // every save of the scope shown (the list filters, sorts and pages them)
  savesCount: number
  savesScope?: SavesScope
  savesQuery?: SavesQuery
  scopeCounts?: Partial<Record<SavesScope, number>>
  scopeFolders?: Partial<Record<SavesScope, string>>
  sessionFolder?: string | null // this session's own folder, when one is set (Reset)
  projectCustom?: string | null // this project's own folder, when one is set (Set folder, Reset)
  isSavesUnreadable?: boolean
  savesPage?: number
  savesPages?: number
  lastSaveMs?: number | null // this chat's last save, else the project's newest; never the page's
  lastSaveName?: string | null // that save's file name, when known
  live?: PaneLive | null
  tab?: string // the active tab (default Saving)
  cache?: MenuCache | null // the band's cache clock; null or absent: not known yet
  historyView?: 'session' | 'saves' // History's two-way switch
  aboutView?: 'about' | 'doctor'
  doctor?: DoctorRun | null // the last Doctor run; null: not run yet
  doctorArmed?: string | null // the check whose Fix confirm is open
  doctorBusy?: boolean // Run checks pressed and still showing its running state
}

// Full explanations: what each setting does, in everyday words.
// Getters: each read is in the shown language.
export const LONG_HINTS: Record<string, string> = {
  get bankMode() { return t('settings.hint.bankMode') },
  get autoBankAt() { return t('settings.hint.autoBankAt') },
  get saveModel() { return t('settings.hint.saveModel') },
  get keepWarm() { return t('settings.hint.keepWarm') },
  get compactModel() { return t('settings.hint.compactModel') },
  get hopContinue() { return t('settings.hint.hopContinue') },
  get usagePrompt() { return t('settings.hint.usagePrompt') },
  get motion() { return t('settings.hint.motion') },
  get bandDetail() { return t('settings.hint.bandDetail') },
  get bandVerdict() { return t('settings.hint.bandVerdict') },
  get bandUncommitted() { return t('settings.hint.bandUncommitted') },
  get bandArt() { return t('settings.hint.bandArt') },
  get appearance() { return t('settings.hint.appearance') },
  get language() { return t('settings.hint.language') },
}

// The Look page's language picker: a setting of its own beside the shared
// table, so the dock's set: path and Undo read it like any other. Its
// options are Auto, then every loaded language in its own name: a new
// language file shows here with no code change.
// Built once per language state (langKey changes on every switch and load),
// so a Look draw, which asks for it from several parts, builds it once.
let langSegMemo: { key: string; seg: ReturnType<typeof buildLangSeg> } | null = null
let langSegBuilt = 0
function buildLangSeg() {
  langSegBuilt++
  const options: [string, string][] = [['auto', t('lang.auto')], ...languages().map(l => [l.tag, l.endonym] as [string, string])]
  return { label: t('settings.lang.label'), hint: t('settings.lang.hint'), options, tint: 'b' as const, icon: 'globe', isNumber: false }
}
export function langSeg() {
  const key = langKey()
  if (langSegMemo?.key !== key) langSegMemo = { key, seg: buildLangSeg() }
  return langSegMemo.seg
}
// Tests: how many times the language setting was built.
export const langSegBuildsForTest = () => langSegBuilt

// Pure: the Undo banner's words, made when drawn: a language change names
// the field and the pick in the language shown now, not the one pressed in.
// A setting's Undo names the setting and the value it was set to; a removed
// note quotes its first line. One keyed sentence each, so word order is the
// language's own.
export function undoWords(u: { label: string; field?: string; kind?: string; value?: string; first?: string }, pick: unknown) {
  if (u.kind === 'note' && u.first !== undefined) return t('drawer.undo.removed', { note: u.first })
  if (u.field === 'language') return t('drawer.undo.setting', { name: langSeg().label, value: languageWords(pick) })
  const g = u.field !== undefined && u.value !== undefined ? paneSeg(u.field) : undefined
  if (!g) return u.label
  return t('drawer.undo.setting', { name: g.label, value: g.options.find(o => o[0] === u.value)?.[1] ?? u.value! })
}
const onOffOpts = (): Opt[] => [['on', t('settings.on')], ['off', t('settings.off')]]

export function paneSeg(field: string) {
  return field === 'language' ? langSeg() : segOf(field)
}

// A language pick in its own name. A tag with no file loaded is named as
// typed, cut short so a long one cannot stretch the chip, and says so.
export function languageWords(v: unknown) {
  const sel = typeof v === 'string' && v !== '' ? v : 'auto'
  const name = langSeg().options.find(o => o[0] === sel)?.[1]
  return name ?? t('settings.lang.noFile', { tag: fit(sel, 72, 12) })
}

// The grid cell shown as picked: a pick with no file loaded falls back, so
// Auto takes the selection rather than no cell at all.
export function shownLangPick(v: unknown) {
  const sel = typeof v === 'string' && v !== '' ? v : 'auto'
  return langSeg().options.some(o => o[0] === sel) ? sel : 'auto'
}

// Nine pages in four groups, the same order at every width. The tab ids
// stay as stored (a remembered tab still opens); TAB_LABELS holds the names
// shown where they differ.
export const PANE_TABS = ['Saving', 'Continue', 'History', 'Cost', 'Judge', 'Look', 'About', 'Lyt', 'YounndAI'] as const
// The stored tab ids, apart from the names shown (an id equals its English
// name only by history; code compares ids, never names).
export const TAB_ID = { Saving: 'Saving', Continue: 'Continue', History: 'History', Cost: 'Cost', Judge: 'Judge', Look: 'Look', About: 'About', Lyt: 'Lyt', YounndAI: 'YounndAI', Saves: 'Saves' } as const
const TAB_NAME: Record<string, () => string> = {
  Saving: () => t('settings.tab.saving'),
  Continue: () => t('settings.tab.continue'),
  History: () => t('settings.tab.history'),
  Cost: () => t('settings.tab.requests'),
  Judge: () => t('settings.tab.judge'),
  Look: () => t('settings.tab.look'),
  About: () => t('settings.tab.about'),
  // Brand names, never translated.
  Lyt: () => 'Lyt',
  YounndAI: () => 'YounndAI',
}
export function tabLabel(id: string) {
  return TAB_NAME[id]?.() ?? id
}
// Group labels are getters, read in the shown language.
export const PANE_GROUPS: { readonly label: string | null; tabs: string[] }[] = [
  { get label() { return t('settings.group.work') }, tabs: ['Saving', 'Continue', 'History'] },
  { get label() { return t('settings.group.activity') }, tabs: ['Cost', 'Judge'] },
  { label: null, tabs: ['Look'] },
  { label: null, tabs: ['About', 'Lyt', 'YounndAI'] },
]
export const PANE_TAB_KEY = 'pane-tab'
// The side rail from this dock width; a labelled top strip below it.
export const RAIL_MIN = 880
export const RAIL_W = 156
const TAB_ICONS: Record<string, string> = { Saving: 'save', Continue: 'chat', History: 'history', Cost: 'send', Judge: 'scale', Look: 'sun', About: 'info', Lyt: 'brand:lyt-icon', YounndAI: 'brand:younndai-icon' }
// Tabs of earlier versions, and the page that holds their settings now.
const OLD_TABS: Record<string, string> = { Session: 'History', Saves: 'History', Band: 'Look' }
export const SCOPE_ORDER: SavesScope[] = ['session', 'project', 'global', 'custom', 'all']

export function tabOf(t: string | undefined | null) {
  if (t && OLD_TABS[t]) return OLD_TABS[t]!
  return t && (PANE_TABS as readonly string[]).includes(t) ? t : 'Saving'
}

// The language's clock time; a time that is not a number keeps the old
// placeholder rather than throwing from Intl.
const hhmm = (ms: number) => (Number.isFinite(ms) ? clock(ms) : 'NaN:NaN')

// ---------------------------------------------------------------- measure

export const FONT = 'Segoe UI, system-ui, sans-serif'
export const MONO = 'Cascadia Mono, Consolas, ui-monospace, monospace'
// Monospace text: 0.6 em a character, except wide characters (Hangul, kana,
// ideographs), which the mono fonts lack: the fallback font draws them at
// about 1 em, as textW counts them ("오후 1:59" in a timeline row).
export const monoW = (s: string, sz: number) => {
  let em = 0
  for (const ch of s) em += isWideChar(ch) ? 1 : 0.6
  return em * sz
}
const capsW = (s: string, sz: number) => textW(s.toUpperCase(), sz, true) + 0.6 * s.length
const natW = (label: string) => Math.max(textW(label, 12, true) + 20, 32)
const nrm = (x: string) => x.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()

// Pure: words to lines that fit a width. A word wider than the line breaks
// by user-seen characters, with the line-start rules of svg-kit's wrapLines.
// A stand-in for one placeholder, so a sentence can be drawn in parts around
// it (a bold name, a large value) while the words keep the language's order.
export const MARK = '\uE000'
// Pure: the words before and after MARK in a rendered sentence.
export function around(text: string): [string, string] {
  const i = text.indexOf(MARK)
  return i < 0 ? [text, ''] : [text.slice(0, i), text.slice(i + MARK.length)]
}

export function wrapText(text: string, sz: number, width: number, bold = false): string[] {
  return wrapLines(String(text), width, sz, bold)
}

// Pure: a path in lines that break after a separator, never inside a name.
function wrapPath(path: string, sz: number, width: number) {
  const parts = path.match(/[^\\/]+[\\/]?|[\\/]/g) ?? [path]
  const out: string[] = []
  let cur = ''
  for (const p of parts) {
    if (monoW(cur + p, sz) <= width) cur += p
    else {
      if (cur) out.push(cur)
      cur = p
      while (monoW(cur, sz) > width && cur.length > 1) {
        const n = Math.max(1, Math.floor(width / (sz * 0.6)))
        out.push(cur.slice(0, n))
        cur = cur.slice(n)
      }
    }
  }
  if (cur) out.push(cur)
  return out
}

// ---------------------------------------------------------------- tokens over the kit palette

export type Tint = 'b' | 'g' | 'a' | 'r' | 'o' | 'n'
type Tok = {
  text: string; dim: string; cap: string; panel: string; pedge: string; ctl: string; cedge: string; field: string
  atext: string; afill: string; asoft: string; accM: string; onacc: string; ok: string; warn: string; warnBg: string; div: string
  tint: Record<Tint, [string, string]>; glow: number; lanes: string[]
}
function tokOf(p: Palette): Tok {
  return {
    text: p.t1, dim: p.t2, cap: p.t3, panel: p.pan, pedge: p.panE, ctl: p.ctl, cedge: p.ctlE, field: p.fld,
    atext: p.acc, afill: p.accF, asoft: p.accS, accM: p.accM, onacc: p.onAcc, ok: p.ok, warn: p.warn, warnBg: p.warnBg, div: p.div,
    tint: { ...p.tint, o: [p.hov, p.t2], n: [p.ctl, p.t2] },
    glow: p.scheme === 'dark' ? 0.22 : 0.132,
    lanes: LANES[p.scheme],
  }
}

// Session lanes: one colour per session, the newest first (the accent).
const LANES: Record<'dark' | 'light', string[]> = {
  dark: ['#9aa3ff', '#58c4b8', '#e8b860', '#d685c9', '#8fa0b0', '#f0907a'],
  light: ['#4352e0', '#13807a', '#a15c00', '#a8339a', '#5a6b7d', '#c2410c'],
}
export function laneColor(scheme: 'dark' | 'light', lane: number) {
  const l = LANES[scheme]
  return l[((lane % l.length) + l.length) % l.length]!
}

export const PAD = 16
export const GAP = 8

export type Kind = 'normal' | 'primary' | 'quiet' | 'warn' | 'ok'
export type Opt = [string, string] // [value, label]

// Shared with onboard-scenes.ts, so the setup steps are drawn from the same
// parts as the dock.
export class Frame {
  s: Scene
  t: Tok
  w: number
  cols: number
  inner: number
  left: number // where page tiles start; beside the rail when it shows
  d: PaneData
  constructor(s: Scene, d: PaneData) {
    this.s = s
    this.d = d
    this.t = tokOf(s.p)
    this.w = d.width
    this.cols = d.width < 440 ? 1 : d.width < 640 ? 2 : 3
    this.inner = d.width - 2 * PAD
    this.left = PAD
  }
  // Page tiles from x, inner wide; columns follow the room (3 at 640, 2 at 440).
  setColumn(x: number, inner: number) {
    this.left = x
    this.inner = inner
    const w = inner + 2 * PAD
    this.cols = w < 440 ? 1 : w < 640 ? 2 : 3
  }
  add(x: string) {
    this.s.parts.push(x)
  }
  rect(x: number, y: number, w: number, h: number, r = 0, fill = 'none', stroke?: string, sw = 1, extra = '') {
    if (stroke) {
      const o = sw / 2
      this.add(`<rect x="${x + o}" y="${y + o}" width="${Math.max(0, w - sw)}" height="${Math.max(0, h - sw)}" rx="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" ${extra}></rect>`)
    } else this.add(`<rect x="${x}" y="${y}" width="${Math.max(0, w)}" height="${Math.max(0, h)}" rx="${r}" fill="${fill}" ${extra}></rect>`)
  }
  line(x1: number, y1: number, x2: number, y2: number, color?: string) {
    this.add(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color ?? this.t.div}"></line>`)
  }
  // Text at a baseline. A width cap cuts with an ellipsis, only as a last
  // resort: the callers wrap first (nothing cut off).
  text(x: number, y: number, str: string, sz = 12, weight = 400, fill?: string, anchor: 'start' | 'middle' | 'end' = 'start', maxw?: number, mono = false, caps = false) {
    const raw = caps ? str.toUpperCase() : str
    const bold = weight >= 600
    const wOf = (v: string) => (mono ? monoW(v, sz) : caps ? capsW(v, sz) : textW(v, sz, bold))
    let shown = raw
    if (maxw !== undefined && wOf(shown) > maxw + 0.01) {
      shown = mono ? `${raw.slice(0, Math.max(1, Math.floor(maxw / (sz * 0.6)) - 1))}…` : fit(raw, maxw - (caps ? 0.6 * raw.length : 0), sz, bold || caps)
    }
    if (shown === '') return 0
    const ls = caps ? ' letter-spacing="0.6"' : ''
    this.add(`<text x="${x}" y="${y}" font-family="${mono ? MONO : FONT}" font-size="${sz}" font-weight="${weight}" fill="${fill ?? this.t.text}" text-anchor="${anchor}"${ls}>${esc(shown)}</text>`)
    this.s.texts.push(textRun(x, y, wOf(shown), sz, anchor))
    return wOf(shown)
  }
  para(x: number, y: number, str: string, sz: number, width: number, fill?: string, lh = 16, weight = 400) {
    const lines = wrapText(str, sz, width, weight >= 600)
    lines.forEach((ln, i) => this.text(x, y + i * lh, ln, sz, weight, fill))
    return lines.length
  }
  icon(name: string, x: number, y: number, sz = 16, color?: string) {
    this.s.icon(name, x, y, sz, color ?? this.t.text)
  }
  hit(id: string, x: number, y: number, w: number, h: number, vis?: VisBox) {
    this.s.hit(id, x, y, w, h, vis ?? { x, y, w, h, r: 8 })
  }
  place(id: string, x: number, y: number, w: number, h: number) {
    this.s.place(id, x, y, w, h)
  }
  chip(x: number, y: number, sz: number, tint: Tint, name: string, isize?: number, r = 8) {
    const [bg, fg] = this.t.tint[tint]
    if (tint === 'n') this.rect(x, y, sz, sz, r, bg, this.t.cedge)
    else this.rect(x, y, sz, sz, r, bg)
    const is = isize ?? (sz >= 28 ? 16 : 14)
    const o = (sz - is) / 2
    this.icon(name, x + o, y + o, is, fg)
  }
  tile(x: number, y: number, w: number, h: number, r = 12, sel = false, warn = false) {
    const tk = this.t
    this.s.cards.push({ x, y, w, h })
    if (sel) {
      this.rect(x, y, w, h, r, tk.panel)
      this.rect(x, y, w, h, r, tk.asoft, tk.afill, 1.5)
    } else if (warn) {
      this.rect(x, y, w, h, r, tk.panel)
      this.rect(x, y, w, h, r, tk.warnBg, tk.warn, 1)
    } else this.rect(x, y, w, h, r, tk.panel, tk.pedge)
  }
  btnW(label: string | null, icon?: string, kind: Kind = 'normal') {
    if (label === null) return 28
    return Math.ceil(textW(label, 12, kind === 'primary' || kind === 'warn') + (icon ? 20 : 0) + 24)
  }
  // A button; a flash on its id shows in place (Opened, Copied), green only
  // for a success.
  // o.isIconRight puts the icon after the label (Next, Set it up); o.isOff
  // draws a disabled button with no hit region (Back on the first step).
  button(id: string | null, x: number, y: number, label: string | null, kind: Kind = 'normal', icon?: string, w?: number, o: { isIconRight?: boolean; isOff?: boolean } = {}) {
    const tk = this.t
    const flash = id && this.d.flash?.id === id ? this.d.flash : null
    const fl = flash?.label ?? null
    if (fl !== null && label !== null) {
      label = fl
      if (isDoneFlash(flash)) {
        kind = 'ok'
        icon = 'check'
      }
    } else if (fl !== null && isDoneFlash(flash)) {
      kind = 'ok'
      icon = 'check'
    }
    const bw = Math.max(w ?? 0, this.btnW(label, icon, kind))
    const h = 28
    let fg = tk.text
    if (o.isOff) {
      this.rect(x, y, bw, h, 8, tk.ctl, tk.cedge, 1, 'opacity="0.55"')
      fg = tk.cap
    } else if (kind === 'primary') {
      this.rect(x, y, bw, h, 8, tk.afill, undefined, 1, 'filter="url(#sh)"')
      fg = tk.onacc
    } else if (kind === 'quiet') fg = tk.dim
    else if (kind === 'warn') {
      this.rect(x, y, bw, h, 8, tk.warnBg, tk.warn)
      fg = tk.warn
    } else if (kind === 'ok') {
      this.rect(x, y, bw, h, 8, tk.tint.g[0])
      fg = tk.ok
    } else this.rect(x, y, bw, h, 8, tk.ctl, tk.cedge, 1, 'filter="url(#sh)"')
    if (label === null) this.icon(icon ?? 'info', x + (bw - 16) / 2, y + 6, 16, fg)
    else {
      const bold = kind === 'primary' || kind === 'warn'
      if (icon && o.isIconRight) {
        this.text(x + 12, y + 18.2, label, 12, bold ? 600 : 400, fg, 'start', bw - 44)
        this.icon(icon, x + bw - 26, y + 7, 14, fg)
      } else if (icon) {
        this.icon(icon, x + 12, y + 7, 14, fg)
        this.text(x + 32, y + 18.2, label, 12, bold ? 600 : 400, fg, 'start', bw - 44)
      } else this.text(x + bw / 2, y + 18.2, label, 12, bold ? 600 : 400, fg, 'middle', bw - 16)
    }
    if (id && !o.isOff) this.hit(id, x, y, bw, h, { x, y, w: bw, h, r: 8 })
    return bw
  }
  pillW(label: string) {
    return Math.round(capsW(label, 9.5) + 14)
  }
  // A small caps tag (Soon, Optional, Experimental).
  pill(x: number, y: number, label: string, tint: Tint = 'b', anchor: 'start' | 'end' = 'start') {
    const [bg, fg] = this.t.tint[tint]
    const w = this.pillW(label)
    if (anchor === 'end') x -= w
    if (tint === 'n') this.rect(x, y, w, 18, 9, bg, this.t.cedge)
    else this.rect(x, y, w, 18, 9, bg)
    this.text(x + w / 2, y + 12.5, label, 9.5, 600, fg, 'middle', undefined, false, true)
    return w
  }
  badgeW(label: string, sz = 11) {
    return Math.ceil(textW(label, sz) + 16)
  }
  badge(x: number, y: number, label: string, tint: Tint = 'o', h = 20, anchor: 'start' | 'end' = 'start', sz = 11) {
    const [bg, fg] = this.t.tint[tint]
    const w = this.badgeW(label, sz)
    if (anchor === 'end') x -= w
    this.rect(x, y, w, h, h / 2, bg)
    this.text(x + 8, y + h / 2 + sz * 0.36, label, sz, 400, fg)
    return w
  }
  // Segmented rows: as few rows as fit, each option at its natural width or more.
  segRows(w: number, opts: Opt[]) {
    for (let k = 1; k <= opts.length; k++) {
      const per = Math.ceil(opts.length / k)
      let ok = true
      for (let i = 0; i < opts.length; i += per) if (opts.slice(i, i + per).reduce((n, o) => n + natW(o[1]), 0) > w - 4 + 1.5) ok = false
      if (ok) return k
    }
    return opts.length
  }
  segH(w: number, opts: Opt[]) {
    return this.segRows(w, opts) * 36 - 8
  }
  // One track; the picked option filled with the accent (tokens: white text in both themes).
  seg(prefix: string, x: number, y: number, w: number, opts: Opt[], sel: string) {
    const tk = this.t
    const k = this.segRows(w, opts)
    const per = Math.ceil(opts.length / k)
    let yy = y
    for (let g = 0; g < opts.length; g += per) {
      const row = opts.slice(g, g + per)
      this.rect(x, yy, w, 28, 8, tk.field, tk.cedge)
      const nat = row.map(o => natW(o[1]))
      const sum = nat.reduce((a, b) => a + b, 0)
      const k2 = sum > w - 4 ? (w - 4) / sum : 1
      const extra = Math.max(0, (w - 4 - sum) / row.length)
      let cx = x + 2
      row.forEach(([value, label], i) => {
        const ow = nat[i]! * k2 + extra
        const on = value === sel
        const x0 = Math.round(cx)
        const x1 = Math.round(cx + ow)
        if (on) this.rect(x0, yy + 2, x1 - x0, 24, 6, tk.afill, undefined, 1, 'filter="url(#sh)"')
        else if (i > 0 && row[i - 1]![0] !== sel) this.line(x0 + 0.5, yy + 8, x0 + 0.5, yy + 20, tk.pedge)
        this.text(cx + ow / 2, yy + 18.2, label, 12, on ? 600 : 400, on ? tk.onacc : tk.dim, 'middle', ow - 6)
        this.hit(`${prefix}${value}`, x0, yy, x1 - x0, 28, { x: x0, y: yy + 2, w: x1 - x0, h: 24, r: 6 })
        cx += ow
      })
      yy += 36
    }
    return yy - 8 - y
  }
  // The kit toggle: 42 x 22, knob r 8; x, y is the track's corner.
  sw(id: string, x: number, y: number, on: boolean) {
    const tk = this.t
    if (on) {
      this.rect(x, y, 42, 22, 11, tk.afill)
      this.add(`<circle cx="${x + 31}" cy="${y + 11}" r="8" fill="${tk.onacc}"></circle>`)
    } else {
      this.rect(x, y, 42, 22, 11, tk.field, tk.pedge)
      this.add(`<circle cx="${x + 11}" cy="${y + 11}" r="8" fill="${tk.dim}"></circle>`)
    }
    this.hit(id, x - 1, y - 3, 44, 28, { x, y, w: 42, h: 22, r: 11 })
  }
  chipbtnW(label: string, count?: number, xmark = false) {
    const cw = count !== undefined ? textW(String(count), 11) + 6 : 0
    return Math.ceil(textW(label, 11.5) + cw + 20 + (xmark ? 16 : 0))
  }
  chipbtn(id: string, x: number, y: number, label: string, count?: number, on = false, xmark = false) {
    const tk = this.t
    const w = this.chipbtnW(label, count, xmark)
    if (on) this.rect(x, y, w, 28, 14, tk.asoft)
    else this.rect(x, y, w, 28, 14, 'none', tk.cedge)
    this.text(x + 10, y + 18, label, 11.5, on ? 600 : 400, on ? tk.atext : tk.text)
    if (count !== undefined) this.text(x + 10 + textW(label, 11.5, on) + 6, y + 18, String(count), 11, 400, tk.cap)
    if (xmark) this.icon('x', x + w - 22, y + 9, 10, tk.dim)
    this.hit(id, x, y, w, 28, { x, y, w, h: 28, r: 14 })
    return w
  }
  // Pages: older and newer arrows around page numbers (0-based ids), anchored at its right end.
  pagerW(page: number, pages: number, slots: number) {
    return (pageList(page, pages, slots).length + 2) * 32 - 4
  }
  pager(prefix: string, xend: number, y: number, page: number, pages: number, slots: number) {
    const tk = this.t
    const items: (number | '…' | 'prev' | 'next')[] = ['prev', ...pageList(page, pages, slots), 'next']
    let x = xend - items.length * 32 + 4
    for (const it of items) {
      const isCur = it === page
      const isOff = (it === 'prev' && page <= 0) || (it === 'next' && page >= pages - 1)
      if (isCur) this.rect(x, y, 28, 28, 8, tk.asoft)
      else if (it === 'prev' || it === 'next') this.rect(x, y, 28, 28, 8, tk.ctl, tk.cedge, 1, isOff ? 'opacity="0.5"' : 'filter="url(#sh)"')
      if (it === 'prev') this.icon('left', x + 7, y + 7, 14, isOff ? tk.cap : tk.text)
      else if (it === 'next') this.icon('right', x + 7, y + 7, 14, isOff ? tk.cap : tk.text)
      else if (it === '…') this.text(x + 14, y + 18.2, '…', 12, 400, tk.dim, 'middle')
      else this.text(x + 14, y + 18.2, String(it + 1), 12, isCur ? 600 : 400, isCur ? tk.atext : tk.dim, 'middle')
      if (!isOff && !isCur && it !== '…') this.hit(`${prefix}${it}`, x, y, 28, 28, { x, y, w: 28, h: 28, r: 8 })
      x += 32
    }
    return items.length * 32 - 4
  }
  // The current-value echo: a soft accent pill at the right (dashed when planned).
  echoW(label: string) {
    return Math.ceil(textW(label, 11.5, true) + 20)
  }
  echo(xEnd: number, y: number, label: string, soon = false, h = 24) {
    const tk = this.t
    const w = this.echoW(label)
    if (soon) {
      this.rect(xEnd - w, y, w, h, h / 2, 'none', tk.cedge, 1, 'stroke-dasharray="3 3"')
      this.text(xEnd - w / 2, y + h / 2 + 4.1, label, 11.5, 600, tk.dim, 'middle')
    } else {
      this.rect(xEnd - w, y, w, h, h / 2, tk.asoft)
      this.text(xEnd - w / 2, y + h / 2 + 4.1, label, 11.5, 600, tk.atext, 'middle')
    }
    return w
  }
}

// ---------------------------------------------------------------- bento engine

export type Tile = { kind: 'tile'; span: [number, number, number]; only?: number[]; height: (f: Frame, w: number) => number; draw: (f: Frame, x: number, y: number, w: number, h: number) => void }
type Caption = { kind: 'cap'; cap: string; about: string; echo?: string; soon?: boolean }
type Strip = { kind: 'strip'; tiles: Tile[] }
export type Item = Tile | Caption | Strip

export const tile = (span: [number, number, number], height: Tile['height'], draw: Tile['draw'], only?: number[]): Tile => ({ kind: 'tile', span, height, draw, only })
const caption = (cap: string, about: string, echo?: string, soon = false): Caption => ({ kind: 'cap', cap, about, echo, soon })

function placeCaption(f: Frame, c: Caption, y: number) {
  const ew = c.echo ? f.echo(f.w - PAD, y + 1, c.echo, c.soon, 22) : 0
  f.text(f.left + 2, y + 14, c.cap, 10.5, 600, f.t.cap, 'start', f.inner - 4 - (c.echo ? ew + 10 : 0), false, true)
  // With an echo pill, the about text starts below it so the pill cannot overlap it.
  const ay = c.echo ? y + 40 : y + 32
  const n = f.para(f.left + 2, ay, c.about, 11.5, f.inner - 4, f.t.dim)
  return ay + (n - 1) * 16 + 12
}

export function layout(f: Frame, y: number, items: Item[]) {
  const cols = f.cols
  const cw = (f.inner - (cols - 1) * GAP) / cols
  type Row = { kind: 'row'; tiles: [Tile, number][] } | { kind: 'raw'; it: Caption | Strip }
  const rows: Row[] = []
  let cur: [Tile, number][] = []
  let used = 0
  const flush = () => {
    if (cur.length > 0) {
      cur[cur.length - 1]![1] += cols - used
      rows.push({ kind: 'row', tiles: cur })
    }
    cur = []
    used = 0
  }
  for (const it of items) {
    if (it.kind !== 'tile') {
      flush()
      rows.push({ kind: 'raw', it })
      continue
    }
    if (it.only && !it.only.includes(cols)) continue
    const n = Math.min(it.span[cols - 1]!, cols)
    if (used + n > cols) flush()
    cur.push([it, n])
    used += n
  }
  flush()
  for (const r of rows) {
    if (r.kind === 'raw' && r.it.kind === 'cap') {
      y = placeCaption(f, r.it, y)
      continue
    }
    if (r.kind === 'raw' && r.it.kind === 'strip') {
      const ts = r.it.tiles
      const n = ts.length
      const tw = (f.inner - (n - 1) * GAP) / n
      const xs = Array.from({ length: n + 1 }, (_, i) => Math.round(f.left + i * (tw + GAP)))
      const ws = ts.map((_, i) => Math.round(f.left + i * (tw + GAP) + tw) - xs[i]!)
      const h = Math.ceil(Math.max(...ts.map((tl, i) => tl.height(f, ws[i]!))) / 4) * 4
      ts.forEach((tl, i) => tl.draw(f, xs[i]!, y, ws[i]!, h))
      y += h + GAP
      continue
    }
    if (r.kind !== 'row') continue
    let x = f.left
    const geo: [Tile, number, number][] = []
    for (const [t, n] of r.tiles) {
      const w = n * cw + (n - 1) * GAP
      geo.push([t, Math.round(x), Math.round(x + w) - Math.round(x)])
      x += w + GAP
    }
    const h = Math.ceil(Math.max(...geo.map(([tl, , w]) => tl.height(f, w))) / 4) * 4
    for (const [tl, x0, w] of geo) tl.draw(f, x0, y, w, h)
    y += h + GAP
  }
  return y
}

// ---------------------------------------------------------------- tiles

type Dot = 'ok' | 'cap' | 'warn'

// The page's hero: tinted icon, title, the value echo, intro, one status line.
// An empty status draws neither the line nor its divider (a page whose cards
// already say each fact).
function hero(icon: string, tint: Tint, title: string, intro: string, status: string, echo: string | null, dot: Dot = 'ok'): Tile {
  const geo = (f: Frame, w: number) => {
    const wide = w >= 420
    const ew = echo ? f.echoW(echo) : 0
    const tx0 = wide ? 76 : 68
    // The echo sits beside the title when both fit, else on its own line under it.
    const isEchoBelow = echo !== null && tx0 + textW(title, 18, true) + 10 > w - 16 - ew
    const tx = wide ? 76 : 16
    const tw = w - tx - 16
    const lines = intro === '' ? [] : wrapText(intro, 12.5, tw)
    // No intro: the status rule sits just under the title.
    const top = (intro === '' ? (wide ? 50 : 56) : (wide ? 62 : 78)) + (isEchoBelow ? 30 : 0) // a clear gap so the echo pill cannot overlap the intro
    const st = wrapText(status, 12, w - 32 - 14, true)
    return { wide, tx, tw, lines, top, st, isEchoBelow }
  }
  return tile([1, 2, 3], (f, w) => {
    const g = geo(f, w)
    if (status === '') return g.top + (g.lines.length - 1) * 18 + 16
    return g.top + (g.lines.length - 1) * 18 + 22 + 1 + 14 + g.st.length * 17 + 10
  }, (f, x, y, w, h) => {
    const tk = f.t
    const g = geo(f, w)
    f.tile(x, y, w, h)
    f.rect(x, y, w, h, 12, 'url(#sp-glow)')
    if (g.wide) {
      f.chip(x + 16, y + 16, 44, tint, icon, 22, 12)
      f.text(x + 76, y + 36, title, 18, 600, undefined, 'start', w - 76 - 16)
    } else {
      f.chip(x + 16, y + 16, 40, tint, icon, 20, 11)
      f.text(x + 68, y + 42, title, 18, 600, undefined, 'start', w - 68 - 16)
    }
    if (echo) {
      if (g.isEchoBelow) f.echo(x + (g.wide ? 76 : 68) + f.echoW(echo), y + (g.wide ? 48 : 54), echo)
      // Centred on the title, clear of the intro's first line.
      else f.echo(x + w - 16, y + (g.wide ? 14 : 20), echo)
    }
    g.lines.forEach((ln, i) => f.text(x + g.tx, y + g.top + i * 18, ln, 12.5, 400, tk.dim))
    if (status === '') return
    const dy = y + g.top + (g.lines.length - 1) * 18 + 22
    f.line(x + 16, dy + 0.5, x + w - 16, dy + 0.5, tk.pedge)
    g.st.forEach((ln, i) => {
      const by = dy + 14 + 12 + i * 17
      if (i === 0) f.add(`<circle cx="${x + 19}" cy="${by - 4}" r="3.5" fill="${dot === 'ok' ? tk.ok : dot === 'warn' ? tk.warn : tk.cap}"></circle>`)
      f.text(x + 30, by, ln, 12, 600, tk.text)
    })
  })
}

export type Ctl =
  | { kind: 'seg'; id: string; opts: Opt[]; sel: string }
  | { kind: 'slider'; id: string; stops: number[]; sel: number }
  | { kind: 'switch'; id: string; on: boolean }
  | { kind: 'buttons'; btns: { id: string; label: string; short?: string; icon?: string; kind?: Kind }[] }
  | { kind: 'value'; value: string }
  // A key chip (status dot, masked key, small buttons at its right) in a
  // KEYFIELD_H row; while editing the native Input takes the same row alone
  // (it draws its own field and Save) and only a placement box is kept.
  // One line under it: the store, the edit hint with Cancel, or the get link.
  | { kind: 'keychip'; id: string; mode: 'stored' | 'edit' | 'empty'; text: string; btns: { id: string; label: string | null; icon?: string; kind?: Kind }[]; line: string; link?: { id: string; label: string; icon?: string } }

// look 'c': the setup's tighter tile rhythm (settingRhythm).
type SettingOpts = { foot?: { text: string; btn: { id: string; label: string; icon?: string } }; span?: [number, number, number]; pill?: string; ptint?: Tint; applied?: boolean; soon?: boolean; inline?: boolean; warn?: boolean; look?: 'c' }

// The text column starts beside the 28 px icon, so label and hint never run
// under it.
export const SETTING_TX = 50

export function settingRhythm(look: 'c' | undefined, isInline: boolean) {
  if (look === 'c') return isInline ? { chip: 18, lab: 29, hint: 45, gap: 11, ctlGap: 16, bottom: 12, min: 64 } : { chip: 12, lab: 24, hint: 40, gap: 6, ctlGap: 16, bottom: 12, min: 64 }
  return { chip: 12, lab: 30, hint: 48, gap: 6, ctlGap: 12, bottom: 14, min: 64 }
}

// The control sits at the right when it fits beside three lines of hint,
// else under the text at full width.
export function setting(icon: string, tint: Tint, label: string, hint: string, ctl: Ctl, o: SettingOpts = {}): Tile {
  const ctlW = (f: Frame, w: number) => {
    if (ctl.kind === 'seg') return Math.min(w - 24, Math.max(ctl.opts.reduce((n, op) => n + natW(op[1]), 0) + 4, 120))
    if (ctl.kind === 'buttons') return ctl.btns.reduce((n, b) => n + f.btnW(b.label, b.icon, b.kind), 0) + 8 * (ctl.btns.length - 1)
    if (ctl.kind === 'value') return Math.ceil(textW(ctl.value, 12) + 24)
    return w - 24
  }
  const isInline = (f: Frame, w: number) => {
    // A switch sits beside its text while its label fits there; else it
    // moves under the text.
    if (ctl.kind === 'switch') {
      const room = w - 50 - (12 + 42 + 8 + 24) - (o.applied ? 66 : 0)
      return room >= 90 && textW(label, 12.5, true) <= room
    }
    if (o.inline === false || w < 400) return false
    if ((ctl.kind !== 'seg' && ctl.kind !== 'buttons' && ctl.kind !== 'value') || ctlW(f, w) > w * 0.42) return false
    return wrapText(hint, 11.5, w - 50 - 12 - ctlW(f, w) - 16).length <= 3
  }
  const geo = (f: Frame, w: number) => {
    const inl = isInline(f, w)
    const tx = SETTING_TX
    let right = 12
    if (inl && ctl.kind !== 'switch') right = 12 + ctlW(f, w) + 16
    if (ctl.kind === 'switch' && inl) right = 12 + 42 + 8 + 24
    const tw = w - tx - right
    let labExtra = 0
    if (o.pill) labExtra = f.pillW(o.pill) + 8
    if (o.applied) labExtra = Math.max(labExtra, 66)
    // The value ("75%" at 18 px) gets its measured room beside the label.
    if (ctl.kind === 'slider') labExtra = Math.max(labExtra, Math.ceil(textW(percent(ctl.sel), 18, true)) + 12)
    const labRoom = inl ? tw : w - tx - 12
    const below = !!o.pill && textW(label, 12.5, true) > labRoom - labExtra
    if (below) labExtra = o.applied ? 66 : 0
    // The hint stays in the text column beside the icon, inline or not.
    const hx = tx
    const lines = wrapText(hint, 11.5, labRoom)
    // Labels wrap too (nothing cut off); each extra line moves the rest down.
    const labLines = wrapText(label, 12.5, Math.max(40, labRoom - labExtra), true)
    const extraL = (labLines.length - 1) * 17
    const R = settingRhythm(o.look, inl)
    // Baseline of the hint's last line, and where a stacked control starts.
    const hintEnd = R.hint + (lines.length - 1) * 16 + (below ? 24 : 0) + extraL
    const ctlY = hintEnd + R.ctlGap + (ctl.kind === 'slider' ? 8 : 0)
    return { inl, tx, tw, labExtra, labRoom, below, hx, lines, labLines, extraL, R, hintEnd, ctlY }
  }
  const ctlH = (f: Frame, w: number) => (ctl.kind === 'seg' ? f.segH(w - 24, ctl.opts) : ctl.kind === 'slider' ? 50 : ctl.kind === 'switch' ? 22 : ctl.kind === 'keychip' ? keychipH(ctl) : 28)
  // The bottom line: text then its button, or the button under the text when narrow.
  const footFits = (f: Frame, w: number) => !o.foot || SETTING_TX + textW(o.foot.text, 11.5) + 10 + f.btnW(o.foot.btn.label, o.foot.btn.icon, 'quiet') <= w - 12
  const footH = (f: Frame, w: number) => (!o.foot ? 0 : footFits(f, w) ? FOOT_H : FOOT_H + 24)
  const heightOf = (f: Frame, w: number) => {
    const g = geo(f, w)
    const fh = footH(f, w)
    if (g.inl) return Math.max(g.R.min, g.hintEnd + g.R.gap + 8) + fh
    return g.ctlY + ctlH(f, w) + g.R.bottom + (ctl.kind === 'switch' ? 6 : 0) + fh
  }
  return tile(o.span ?? [1, 1, 1], heightOf, (f, x, y, w, h) => {
    const tk = f.t
    const g = geo(f, w)
    const R = g.R
    f.tile(x, y, w, h, 12, false, o.warn)
    if (o.soon) f.add('<g opacity="0.6">')
    f.chip(x + 12, y + R.chip, 28, tint, icon)
    const lw = f.text(x + g.tx, y + R.lab, g.labLines[0] ?? label, 12.5, 600, o.soon ? tk.dim : tk.text)
    g.labLines.slice(1).forEach((ln, i) => f.text(x + g.tx, y + R.lab + 17 + i * 17, ln, 12.5, 600, o.soon ? tk.dim : tk.text))
    if (o.pill && g.below) f.pill(x + g.tx, y + R.lab + 8 + g.extraL, o.pill, o.ptint ?? 'b')
    else if (o.pill) {
      if (g.inl) f.pill(x + g.tx + lw + 8, y + R.lab - 13, o.pill, o.ptint ?? 'b')
      else f.pill(x + w - 12, y + R.lab - 13, o.pill, o.ptint ?? 'b', 'end')
    }
    if (ctl.kind === 'slider') f.text(x + w - 12, y + R.lab + 2, percent(ctl.sel), 18, 600, tk.atext, 'end')
    if (o.applied) {
      const ax = x + g.tx + lw + 8
      f.s.check(ax, y + R.lab - 11, 14, tk.ok, false)
      f.text(ax + 18, y + R.lab, t('settings.applied'), 11.5, 600, tk.ok)
    }
    const hy = y + R.hint + (g.below ? 24 : 0) + g.extraL
    g.lines.forEach((ln, i) => f.text(x + g.hx, hy + i * 16, ln, 11.5, 400, tk.dim))
    if (ctl.kind === 'switch') {
      if (o.soon) f.add('</g>')
      if (g.inl) {
        const sy = o.look === 'c' ? Math.round((h - 22) / 2) : R.lab - 15
        f.text(x + w - 12 - 42 - 8, y + sy + 15, ctl.on ? t('settings.on') : t('settings.off'), 11.5, 400, tk.dim, 'end')
        f.sw(ctl.id, x + w - 12 - 42, y + sy, ctl.on)
      } else {
        // No room beside the text: the switch goes under it, its word after it.
        f.sw(ctl.id, x + 12, y + g.ctlY + 3, ctl.on)
        f.text(x + 12 + 42 + 8, y + g.ctlY + 18, ctl.on ? t('settings.on') : t('settings.off'), 11.5, 400, tk.dim)
      }
      return
    }
    if (o.foot) {
      // One small muted line at the bottom, its link button after it.
      const fy = y + h - R.bottom - 28
      if (footFits(f, w)) {
        const tw = f.text(x + g.tx, fy + 18, o.foot.text, 11.5, 400, tk.dim)
        f.button(o.foot.btn.id, x + g.tx + tw + 10, fy, o.foot.btn.label, 'quiet', o.foot.btn.icon)
      } else {
        f.text(x + g.tx, fy - 6, o.foot.text, 11.5, 400, tk.dim)
        f.button(o.foot.btn.id, x + g.tx, fy, o.foot.btn.label, 'quiet', o.foot.btn.icon)
      }
    }
    let cx: number
    let cy: number
    let cw: number
    const bodyH = h - footH(f, w)
    if (g.inl) {
      cw = ctlW(f, w)
      cx = x + w - 12 - cw
      cy = y + Math.round((bodyH - ctlH(f, w)) / 2)
    } else {
      cw = w - 24
      cx = x + 12
      cy = y + g.ctlY
    }
    drawCtl(f, ctl, cx, cy, cw, o.soon === true)
    if (o.soon) f.add('</g>')
  })
}

// The reserved band for the native Input: one 40 px row, nothing drawn in it.
export const KEYFIELD_H = 40
// Pure: the key row's height. A button row (Cancel, the get-a-key link) is
// 28 px; a status line alone is one 20 px text row, so no slack stays below it.
export function keychipH(ctl: { mode: string; link?: unknown }) {
  return KEYFIELD_H + 8 + (ctl.mode === 'edit' || ctl.link ? 28 : 20)
}
// The card's bottom line (hint text and its link button), with its gap.
export const FOOT_H = 28 + 10

export function drawCtl(f: Frame, ctl: Ctl, x: number, y: number, w: number, isSoon: boolean) {
  const tk = f.t
  if (ctl.kind === 'seg') f.seg(ctl.id, x, y, w, ctl.opts, ctl.sel)
  else if (ctl.kind === 'buttons') {
    // A button with a short label uses it when the full row does not fit the width.
    const fullW = ctl.btns.reduce((n, b) => n + f.btnW(b.label, b.icon, b.kind), 0) + 8 * (ctl.btns.length - 1)
    let bx = x
    for (const b of ctl.btns) bx += f.button(isSoon ? null : b.id, bx, y, fullW > w && b.short ? b.short : b.label, b.kind ?? 'normal', b.icon) + 8
  } else if (ctl.kind === 'keychip') {
    // The row starts at the card's text left edge. Stored or empty: the chip
    // with its buttons inside at the right. Editing: only a placement box for
    // the native Input, the same size, so nothing jumps.
    const kx = x + SETTING_TX - 12
    const kw = x + w - kx
    const ly = y + KEYFIELD_H + 8
    if (ctl.mode === 'edit') {
      f.place(ctl.id, kx, y, kw, KEYFIELD_H)
      f.text(kx, ly + 18.2, ctl.line, 11.5, 400, tk.dim, 'start', kw - 16 - ctl.btns.reduce((n, b) => n + f.btnW(b.label, b.icon, b.kind) + 8, 0))
    } else {
      f.rect(kx, y, kw, KEYFIELD_H, 8, tk.field, tk.cedge)
      f.add(`<circle cx="${kx + 16}" cy="${y + KEYFIELD_H / 2}" r="4" fill="${ctl.mode === 'stored' ? tk.ok : tk.cap}"/>`)
      const bw = ctl.btns.reduce((n, b) => n + f.btnW(b.label, b.icon, b.kind) + 8, 0)
      f.text(kx + 28, y + 24.5, ctl.text, 12.5, 600, tk.text, 'start', kw - 28 - bw - 6)
      if (ctl.link) f.button(ctl.link.id, kx - 12, ly, ctl.link.label, 'quiet', ctl.link.icon, undefined, { isIconRight: true })
      // The status line sits on the 20 px row under the chip.
      else if (ctl.line) f.text(kx, ly + 14.1, ctl.line, 11.5, 400, tk.dim, 'start', kw)
    }
    // Buttons right-aligned: inside the chip, or on the line row while editing.
    let bx = kx + kw - (ctl.mode === 'edit' ? 0 : 6)
    const by = ctl.mode === 'edit' ? ly : y + (KEYFIELD_H - 28) / 2
    for (const b of [...ctl.btns].reverse()) {
      bx -= f.btnW(b.label, b.icon, b.kind)
      f.button(b.id, bx, by, b.label, b.kind ?? 'normal', b.icon)
      bx -= 8
    }
  } else if (ctl.kind === 'value') {
    const vw = Math.ceil(textW(ctl.value, 12) + 24)
    f.rect(x, y, vw, 28, 8, tk.field, tk.cedge, 1, 'stroke-dasharray="3 3"')
    f.text(x + 12, y + 18.2, ctl.value, 12, 400, tk.dim)
  } else if (ctl.kind === 'slider') {
    const { stops, sel } = ctl
    const lo = stops[0]!
    const hi = stops[stops.length - 1]!
    const tx0 = x + 12
    const tw = w - 24
    const pos = (v: number) => tx0 + ((v - lo) / (hi - lo)) * tw
    const ty = y + 10
    f.rect(tx0, ty - 2, tw, 4, 2, tk.cedge)
    f.rect(tx0, ty - 2, Math.round(pos(sel) - tx0), 4, 2, tk.afill)
    const mids = [lo - 1e9, ...stops.slice(0, -1).map((v, i) => (v + stops[i + 1]!) / 2), hi + 1e9]
    stops.forEach((v, i) => {
      const px = Math.round(pos(v))
      f.add(`<circle cx="${px}" cy="${ty}" r="3" fill="${v <= sel ? tk.afill : tk.cedge}"></circle>`)
      f.text(px, y + 40, percent(v), 10.5, v === sel ? 600 : 400, v === sel ? tk.atext : tk.cap, 'middle')
      const a = i === 0 ? x : Math.round(pos(mids[i]!))
      const b = i === stops.length - 1 ? x + w : Math.round(pos(mids[i + 1]!))
      f.hit(`${ctl.id}${v}`, a, y - 4, b - a, 50, { x: px - 12, y: ty - 12, w: 24, h: 24, r: 12 })
    })
    const px = Math.round(pos(sel))
    f.add(`<circle cx="${px}" cy="${ty}" r="8" fill="${tk.onacc}" stroke="${tk.afill}" stroke-width="2.5" filter="url(#sh)"></circle>`)
  }
}

// A live tile: caption, a big value, an optional picture, the explanation.
// pre: words drawn small before the value, for languages that put them first.
function live(cap: string, value: string, unit: string, sub: string, o: { viz?: (f: Frame, x: number, y: number, w: number) => void; span?: [number, number, number]; only?: number[]; tint?: Tint; hid?: string; pre?: string } = {}): Tile {
  const subLines = (w: number) => wrapText(sub, 11.5, w - 24 - (o.hid ? 20 : 0))
  return tile(o.span ?? [1, 1, 1], (_f, w) => 58 + (o.viz ? 34 : 0) + subLines(w).length * 16 + 8, (f, x, y, w, h) => {
    const tk = f.t
    f.tile(x, y, w, h)
    f.add(`<circle cx="${x + 15}" cy="${y + 18}" r="3" fill="${tk.tint[o.tint ?? 'b'][1]}"></circle>`)
    f.text(x + 24, y + 22, cap, 10.5, 600, tk.cap, 'start', w - 36 - (o.hid ? 16 : 0), false, true)
    const pre = (o.pre ?? '').trim()
    const pw = pre ? f.text(x + 12, y + 50, pre, 11.5, 400, tk.dim, 'start', w - 24) + 6 : 0
    const vw = pw + f.text(x + 12 + pw, y + 50, value, 18, 600, tk.text, 'start', w - 24 - pw)
    if (unit) f.text(x + 12 + vw + 6, y + 50, unit, 11.5, 400, tk.dim, 'start', w - 24 - vw - 6)
    let yy = y + 58
    if (o.viz) {
      o.viz(f, x + 12, yy + 4, w - 24)
      yy += 34
    }
    subLines(w).forEach((ln, i) => f.text(x + 12, yy + 12 + i * 16, ln, 11.5, 400, tk.dim))
    if (o.hid) {
      f.icon('right', x + w - 26, y + 12, 14, tk.cap)
      f.hit(o.hid, x, y, w, h, { x, y, w, h, r: 12 })
    }
  }, o.only)
}

function info(icon: string, tint: Tint, cap: string, title: string, text: string): Tile {
  const lines = (w: number) => wrapText(text, 11.5, w - 24)
  return tile([1, 1, 1], (_f, w) => 52 + 8 + lines(w).length * 16 + 6, (f, x, y, w, h) => {
    const tk = f.t
    f.tile(x, y, w, h)
    f.chip(x + 12, y + 12, 28, tint, icon)
    f.text(x + 50, y + 22, cap, 10.5, 600, tk.cap, 'start', w - 62, false, true)
    f.text(x + 50, y + 38, title, 12.5, 600, undefined, 'start', w - 62)
    lines(w).forEach((ln, i) => f.text(x + 12, y + 64 + i * 16, ln, 11.5, 400, tk.dim))
  })
}

// Choice cards: a setting whose options need their full text.
function choice(icon: string, tint: Tint, label: string, hint: string, field: string, cards: [string, string, string][], sel: string, note: string | null, applied: boolean): Tile {
  const geo = (w: number) => {
    const cols = w >= 440 ? 2 : 1
    const cw = (w - 24 - GAP * (cols - 1)) / cols
    const bodies = cards.map(c => wrapText(c[2], 11.5, cw - 38 - 12))
    const ch = Math.max(...bodies.map(b => 46 + (b.length - 1) * 16 + 14))
    const hl = wrapText(hint, 11.5, w - 62)
    const top = 48 + (hl.length - 1) * 16 + 14
    const nrows = Math.ceil(cards.length / cols)
    const nl = note ? wrapText(note, 11, w - 24) : []
    return { cols, cw, bodies, ch, hl, top, nrows, nl }
  }
  return tile([1, 2, 3], (_f, w) => {
    const g = geo(w)
    return g.top + g.nrows * g.ch + (g.nrows - 1) * GAP + (g.nl.length ? 10 + g.nl.length * 15 : 0) + 12
  }, (f, x, y, w, h) => {
    const tk = f.t
    const g = geo(w)
    f.tile(x, y, w, h)
    f.chip(x + 12, y + 12, 28, tint, icon)
    const lw = f.text(x + 50, y + 30, label, 12.5, 600, undefined, 'start', w - 62 - (applied ? 66 : 0))
    if (applied) {
      f.s.check(x + 50 + lw + 8, y + 19, 14, tk.ok, false)
      f.text(x + 50 + lw + 26, y + 30, t('settings.applied'), 11.5, 600, tk.ok)
    }
    g.hl.forEach((ln, i) => f.text(x + 50, y + 48 + i * 16, ln, 11.5, 400, tk.dim))
    cards.forEach(([key, title], j) => {
      const cx = Math.round(x + 12 + (j % g.cols) * (g.cw + GAP))
      const cy = y + g.top + Math.floor(j / g.cols) * (g.ch + GAP)
      const cww = Math.round(x + 12 + (j % g.cols) * (g.cw + GAP) + g.cw) - cx
      const on = key === sel
      if (on) {
        f.rect(cx, cy, cww, g.ch, 10, tk.asoft, tk.afill, 1.5)
        f.add(`<circle cx="${cx + 20}" cy="${cy + 22}" r="8" fill="${tk.afill}"></circle>`)
        f.s.check(cx + 14.5, cy + 16.5, 11, tk.onacc, false)
      } else {
        f.rect(cx, cy, cww, g.ch, 10, tk.field, tk.pedge)
        f.add(`<circle cx="${cx + 20}" cy="${cy + 22}" r="7.5" fill="none" stroke="${tk.cedge}" stroke-width="1.5"></circle>`)
      }
      f.text(cx + 38, cy + 26.5, title, 12.5, 600, undefined, 'start', cww - 50)
      g.bodies[j]!.forEach((ln, i) => f.text(cx + 38, cy + 45 + i * 16, ln, 11.5, 400, tk.dim))
      f.hit(`set:${field}:${key}`, cx, cy, cww, g.ch, { x: cx, y: cy, w: cww, h: g.ch, r: 10 })
    })
    if (g.nl.length) {
      const ny = y + g.top + g.nrows * g.ch + (g.nrows - 1) * GAP + 10
      g.nl.forEach((ln, i) => f.text(x + 12, ny + 11 + i * 15, ln, 11, 400, tk.cap))
    }
  })
}

// ---------------------------------------------------------------- shell: header with the master switch, tabs, toast


// The author's name, never translated.
const AUTHOR = 'Alexandru Mareș'

function shell(f: Frame, tab: string) {
  const tk = f.t
  const W = f.w
  const d = f.d
  const lw = f.s.logo(d.logo, PAD, 16, 32)
  const tx = PAD + (lw ? 42 : 0)
  const nw = f.text(tx, 31, 'savepoint', 15, 600)
  f.text(tx + nw + 8, 31, d.version, 10.5, 600, tk.cap, 'start', undefined, false, true)
  // "by {author}" as one sentence: the words around the name keep their
  // language's order; the name is drawn bold and underlined.
  const [byPre, byPost] = around(t('settings.by', { author: MARK }))
  const bw = textW(byPre, 11.5)
  const nmw = textW(AUTHOR, 11.5, true)
  if (byPre.trim()) f.text(tx, 48, byPre.trimEnd(), 11.5, 400, tk.dim)
  f.text(tx + bw, 48, AUTHOR, 11.5, 600, tk.dim)
  if (byPost.trim()) f.text(tx + bw + nmw + (textW(byPost, 11.5) - textW(byPost.trimStart(), 11.5)), 48, byPost.trim(), 11.5, 400, tk.dim)
  f.rect(tx + bw, 50.5, Math.round(nmw), 1, 0, tk.dim, undefined, 1, 'opacity="0.5"')
  f.hit('madeby-h', tx + bw - 4, 36, nmw + 8, 28)
  // The master switch's word says what the switch does now.
  const paused = d.isPaused
  const word = paused ? t('settings.master.off') : t('settings.master.on')
  const ww = textW(word, 12, !paused)
  const sx = W - PAD - 42
  f.text(sx - 10, 36.2, word, 12, paused ? 400 : 600, paused ? tk.dim : tk.text, 'end')
  f.hit('toggle-paused-word', sx - 10 - ww - 6, 18, ww + 10, 28, { x: sx - 10 - ww - 6, y: 18, w: ww + 10, h: 28, r: 8 })
  f.sw('toggle-paused', sx, 21, !paused)
  let y = 64
  if (paused) {
    // One sentence plus Turn on.
    const turnOn = t('settings.master.turnOn')
    const bW = f.btnW(turnOn, 'power')
    const isSide = f.inner >= 400
    const textRoom = f.inner - 36 - 12 - (isSide ? bW + 12 : 0)
    const lines = wrapText(t('settings.master.pausedLead'), 12, textRoom, true)
    const lead = lines.length
    const h = Math.max(isSide ? 48 : 0, 20 + lines.length * 16) + (isSide ? 0 : 36)
    f.rect(PAD, y, f.inner, h, 10, tk.tint.o[0])
    f.icon('clock', PAD + 12, y + 10, 16, tk.dim)
    lines.forEach((ln, i) => f.text(PAD + 36, y + 22 + i * 16, ln, 12, i < lead ? 600 : 400, tk.text))
    if (isSide) f.button('toggle-paused-on', W - PAD - 12 - bW, y + Math.round((h - 28) / 2), turnOn, 'normal', 'power')
    else f.button('toggle-paused-on', PAD + 36, y + 20 + lines.length * 16, turnOn, 'normal', 'power')
    y += h + 8
  }
  if (W >= RAIL_MIN) {
    railEnd = rail(f, y, tab)
    f.setColumn(PAD + RAIL_W + PAD, W - 2 * PAD - RAIL_W - PAD)
  } else y = strip(f, y, tab)
  // The Judge page draws Applied and Undo in the row that changed.
  const isRowUndo = tab === TAB_ID.Judge && !!d.undo && d.applied === d.undo.field && (JUDGE_FIELDS as readonly string[]).includes(d.undo.field ?? '')
  if (d.undo && !isRowUndo) {
    // A setting changed: the toast over the page, with Undo.
    const L = f.left
    const R = L + f.inner
    const undo = t('settings.undo')
    const uw = textW(undo, 12, true)
    const room = f.inner - 34 - uw - 40
    const lines = wrapText(t('settings.toast.applied', { what: d.undo.label }), 12, room, true)
    const h = 20 + lines.length * 16
    f.rect(L, y, f.inner, h, 10, tk.asoft)
    f.s.check(L + 12, y + 11, 14, tk.atext, false)
    lines.forEach((ln, i) => f.text(L + 34, y + 22.2 + i * 16, ln, 12, 600, tk.text))
    f.icon('undo', R - 12 - uw - 18, y + 11, 14, tk.atext)
    f.text(R - 12, y + 22.2, undo, 12, 600, tk.atext, 'end')
    f.hit('undo', R - 12 - uw - 24, y + 4, uw + 30, 28, { x: R - 12 - uw - 24, y: y + 4, w: uw + 30, h: 28, r: 8 })
    y += h + 8
  }
  return y
}

// The bottom of the rail, so the picture is never shorter than it.
let railEnd = 0

// Narrow docks: one labelled strip, WORK and ACTIVITY over their tabs. The
// brand pages (Lyt, YounndAI) get full labelled tabs when every label fits
// its cell at the width's size; otherwise they leave the strip and About's
// buttons lead to them.
const BRAND_TABS = new Set<string>(['Lyt', 'YounndAI'])
const ICON_TABS = new Set<string>()
const stripBase = (W: number) => W >= 480 ? 11.5 : W >= 400 ? 10.5 : 10
export function stripTabs(inner: number, W = inner + 2 * PAD): readonly string[] {
  const cell = Math.floor(inner / PANE_TABS.length)
  const fits = PANE_TABS.every(n => textW(tabLabel(n), stripBase(W), true) <= cell - 2 * STRIP_INSET)
  return fits ? PANE_TABS : PANE_TABS.filter(n => !BRAND_TABS.has(n))
}
let STRIP: readonly string[] = PANE_TABS
// The width of one labelled strip cell for a strip inner wide.
export const stripCell = (inner: number) => inner / stripTabs(inner).length
const unitsBefore = (i: number) => i
// Narrow docks: one labelled strip, WORK and ACTIVITY over their tabs.
export const STRIP_H = 76
export const STRIP_INSET = 5
function strip(f: Frame, y: number, tab: string) {
  const tk = f.t
  const W = f.w
  const H = STRIP_H
  f.tile(PAD, y, f.inner, H)
  STRIP = stripTabs(f.inner, W)
  const cell = f.inner / STRIP.length
  // One size for every label, small enough that each fits its cell in bold
  // (the active tab is bold), so a long label never takes an ellipsis.
  const sz = stripLabelSize(W, cell)
  let at = 0
  PANE_GROUPS.forEach((g, gi) => {
    const gx = Math.round(PAD + cell * unitsBefore(at))
    const n = g.tabs.filter(t => STRIP.includes(t)).length
    const gEnd = Math.round(PAD + cell * unitsBefore(at + n))
    if (gi > 0) f.line(gx + 0.5, y + 24, gx + 0.5, y + 66, tk.pedge)
    if (g.label) {
      f.text(gx + 10, y + 16, g.label, 10.5, 600, tk.cap, 'start', (gEnd - gx) - 14, false, true)
      // The section line runs from after the label to the group's end.
      // Measured as drawn: upper case with its letter spacing.
      const lx = Math.round(gx + 10 + capsW(g.label, 10.5) + 6)
      if (lx < gEnd - 12) f.line(lx, y + 12.5, gEnd - 8, y + 12.5, tk.pedge)
    }
    at += n
  })
  STRIP.forEach((name, i) => {
    const isIcon = ICON_TABS.has(name)
    const u0 = unitsBefore(i)
    const u1 = u0 + 1
    const cx = PAD + cell * (u0 + u1) / 2
    const x0 = Math.round(PAD + cell * u0)
    const x1 = Math.round(PAD + cell * u1)
    const on = name === tab
    const bx = Math.round(cx - 14)
    const ic = TAB_ICONS[name]!
    const top = y + 17
    // One rect per tab: the active pill and the hover box are the same box,
    // framing icon and label STRIP_INSET in from the cell edges and the
    // tile's bottom, so even the focus ring (2 px wider) stays inside the tile.
    const box = { x: x0 + STRIP_INSET, y: top + 5, w: x1 - x0 - 2 * STRIP_INSET, h: H - 22 - STRIP_INSET, r: 8 }
    if (on) f.rect(box.x, box.y, box.w, box.h, box.r, tk.asoft)
    if (isIcon) f.icon(ic, Math.round(cx - 6.5), top + 22, 13, on ? tk.atext : tk.dim)
    else f.icon(ic, bx + 6, top + 10, 16, on ? tk.atext : tk.dim)
    // The label may use its whole cell: "Requests" needs it at 340 px.
    if (!isIcon) f.text(Math.round(cx), top + 48, tabLabel(name), sz, on ? 600 : 400, on ? tk.atext : tk.dim, 'middle', x1 - x0)
    f.hit(`tab:${name}`, x0, top + 5, x1 - x0, H - 22 - STRIP_INSET, box)
  })
  return y + H + 8
}

// The strip's label size: the width's size, stepped down by half a point
// while a bold label is wider than its cell (pt-BR "Salvamento").
// Kept per width and label set (the labels change with the language).
const stripSizes = new Map<string, number>()
export function stripLabelSize(W: number, cell: number) {
  const base = stripBase(W)
  const room = Math.floor(cell)
  const labels = STRIP.map(tabLabel)
  const key = `${base}|${room}|${labels.join('\u0001')}`
  const kept = stripSizes.get(key)
  if (kept !== undefined) return kept
  let sz = base
  while (sz > 9 && labels.some(l => textW(l, sz, true) > room + 0.01)) sz -= 0.5
  if (stripSizes.size >= 256) stripSizes.clear()
  stripSizes.set(key, sz)
  return sz
}

// Wide docks: the side rail, WORK and ACTIVITY as headers (labels, not buttons).
function rail(f: Frame, y: number, tab: string) {
  const tk = f.t
  const x = PAD
  const w = RAIL_W
  const ROW = 28
  let h = 8
  PANE_GROUPS.forEach((g, gi) => {
    if (gi > 0 && !g.label) h += 9
    if (g.label) h += 22
    h += g.tabs.length * ROW
  })
  h += 8
  f.tile(x, y, w, h)
  let yy = y + 8
  PANE_GROUPS.forEach((g, gi) => {
    if (gi > 0 && !g.label) {
      f.line(x + 10, yy + 4.5, x + w - 10, yy + 4.5, tk.pedge)
      yy += 9
    }
    if (g.label) {
      f.text(x + 12, yy + 16, g.label, 10.5, 600, tk.cap, 'start', w - 24, false, true)
      yy += 22
    }
    for (const name of g.tabs) {
      const on = name === tab
      // The active pill and the hover box are the same rect.
      const box = { x: x + 6, y: yy + 2, w: w - 12, h: ROW - 4, r: 8 }
      if (on) f.rect(box.x, box.y, box.w, box.h, box.r, tk.asoft)
      f.icon(TAB_ICONS[name]!, x + 14, yy + 6, 16, on ? tk.atext : tk.dim)
      f.text(x + 38, yy + 18.5, tabLabel(name), 12.5, on ? 600 : 400, on ? tk.atext : tk.text, 'start', w - 50)
      f.hit(`tab:${name}`, x + 4, yy, w - 8, ROW, box)
      yy += ROW
    }
  })
  return y + h + GAP
}

// ---------------------------------------------------------------- words for values

const labelOf = (field: string, value: unknown) => segOf(field)?.options.find(o => o[0] === String(value))?.[1] ?? String(value ?? '')
const optsOf = (field: string): Opt[] => (segOf(field)?.options ?? []).map(([v, l]) => [v, l])
const onOff = (v: unknown) => (String(v) === 'off' ? 'off' : 'on')

function lastSaveWords(d: PaneData) {
  const ms = d.lastSaveMs ?? null
  if (ms === null) return null
  const isToday = new Date(ms).toDateString() === new Date(d.now).toDateString()
  return { clock: isToday ? hhmm(ms) : dayLabel(dayOf(ms), true), ago: when(ms, d.now) }
}

// ---------------------------------------------------------------- live pictures

function vizFill(at: number, used: number | null) {
  return (f: Frame, x: number, y: number, w: number) => {
    const tk = f.t
    f.rect(x, y + 4, w, 6, 3, tk.cedge)
    if (used !== null) f.rect(x, y + 4, Math.round((w * Math.min(100, Math.max(0, used))) / 100), 6, 3, tk.afill)
    const px = Math.round(x + (w * at) / 100)
    f.rect(px - 1, y, 2, 14, 1, tk.text)
    const point = t('settings.saving.vizPoint', { pct: percent(at) })
    const compact = t('settings.saving.vizCompact')
    // The two captions never overlap: the save point's moves left of the
    // compact one, or under it when there is no room to the left.
    const pointW = textW(point, 10.5) // i18n-measure
    const limit = x + w - textW(compact, 10.5) - 8 // i18n-measure
    const end = Math.min(px - 5, limit)
    const isStacked = end - pointW < x
    f.text(isStacked ? px - 5 : end, isStacked ? y + 37 : y + 24, point, 10.5, 400, tk.cap, 'end')
    f.text(x + w, y + 24, compact, 10.5, 400, tk.cap, 'end')
  }
}

function vizPings(hours: number[]) {
  return (f: Frame, x: number, y: number, w: number) => {
    const tk = f.t
    const hs = hours.length === 12 ? hours : Array.from({ length: 12 }, () => 0)
    const bw = w / 12
    hs.forEach((v, i) => {
      const bx = Math.round(x + i * bw)
      f.rect(bx, y + (v > 0 ? 2 : 10), Math.max(3, Math.round(bw) - 3), v > 0 ? 12 : 4, 2, v > 0 ? tk.tint.a[1] : tk.cedge)
    })
    f.text(x, y + 26, t('settings.cost.last12'), 10.5, 400, tk.cap)
    f.text(x + w, y + 26, t('settings.now'), 10.5, 400, tk.cap, 'end')
  }
}

// ---------------------------------------------------------------- pages


function pageSaving(d: PaneData): Item[] {
  const o = d.opts
  const last = lastSaveWords(d)
  const lv = d.live ?? null
  const quick = t('settings.saving.quickBy', { model: labelOf('saveModel', o.saveModel) })
  const echo = o.bankMode === 'off' ? t('settings.saving.byHand') : labelOf('bankMode', o.bankMode)
  const ctx = lv?.ctx ?? null
  return [
    hero('save', 'b', t('settings.saving.title'), t('settings.saving.intro'), (last ? t('settings.saving.status', { last: t('settings.saving.lastAt', { when: last.clock }), quick }) : quick), echo),
    live(t('settings.saving.last'), last ? last.clock : t('settings.saving.lastNone'), last ? last.ago : '', last ? (d.lastSaveName ? t('settings.saving.lastNamed', { name: d.lastSaveName }) : t('settings.saving.lastOpen')) : t('settings.saving.lastFirst'), { hid: 'history:saves' }),
    // The save point is said once, by the Save point setting below.
    ctx === null
      ? live(t('settings.saving.chat'), t('settings.saving.noReading'), '', '', { viz: vizFill(o.autoBankAt, ctx) })
      : (([pre, post]) => live(t('settings.saving.chat'), percent(ctx), post.trim(), '', { viz: vizFill(o.autoBankAt, ctx), pre }))(around(t('settings.saving.ofWay', { pct: MARK }))),
    setting('save', 'b', t('settings.saving.when'), LONG_HINTS.bankMode!, { kind: 'seg', id: 'set:bankMode:', opts: optsOf('bankMode'), sel: o.bankMode }, { span: [1, 2, 3], applied: d.applied === 'bankMode' }),
    setting('gauge', 'b', t('settings.saving.point'), LONG_HINTS.autoBankAt!, { kind: 'slider', id: 'set:autoBankAt:', stops: optsOf('autoBankAt').map(x => Number(x[0])), sel: Number(o.autoBankAt) }, { span: [1, 2, 3], applied: d.applied === 'autoBankAt' }),
    setting('bot', 'b', t('settings.saving.quick'), LONG_HINTS.saveModel!, { kind: 'seg', id: 'set:saveModel:', opts: optsOf('saveModel'), sel: o.saveModel }, { applied: d.applied === 'saveModel' }),
    usageCard(d),
    setting('folder', 'g', t('settings.saving.where'), t('settings.saving.whereHint'), { kind: 'buttons', btns: [{ id: 'folder', label: t('settings.openFolder'), icon: 'folder' }] }, { span: [1, 1, 2] }),
  ]
}

// Settings > Saving: the usage prompt switch with the row it turns on.
function usageCardDraw(f: Frame, x: number, y: number, w: number, isOn: boolean, isMeasure: boolean) {
  const tk = f.t
  const lines = wrapText(t('settings.usage.hint'), 11.5, w - 50 - 12 - 42 - 12)
  const top = 47 + 15 * (lines.length - 1) + 14
  const pw = w - 24
  const ph = previewH(pw - 12)
  const h = Math.ceil(top + 22 + ph + 12 + 12)
  if (isMeasure) return h
  f.tile(x, y, w, h)
  f.chip(x + 12, y + 12, 28, 'b', 'alert')
  f.text(x + 50, y + 30, t('settings.usage.title'), 12.5, 600, undefined, 'start', w - 50 - 42 - 24)
  lines.forEach((ln, i) => f.text(x + 50, y + 47 + 15 * i, ln, 11.5, 400, tk.dim))
  f.sw('toggle:usagePrompt', x + w - 12 - 42, y + 15, isOn)
  f.text(x + 12, y + top + 10, isOn ? t('settings.usage.inBand') : t('settings.usage.never'), 10.5, 600, tk.cap, 'start', w - 24, false, true)
  const py = y + top + 22
  f.rect(x + 12, py - 6, pw, ph + 12, 10, tk.field, tk.pedge)
  f.add(usagePreview(f.d.scheme, x + 18, py, pw - 12, !isOn).svg)
  return h
}
function usageCard(d: PaneData): Tile {
  const isOn = d.opts.usagePrompt !== 'off'
  return tile([1, 2, 3], (f, w) => usageCardDraw(f, 0, 0, w, isOn, true), (f, x, y, w) => void usageCardDraw(f, x, y, w, isOn, false))
}

// ---------------------------------------------------------------- the cache clock

const clockWord = (temp: string) => (temp === 'warm' ? t('settings.clock.warm') : temp === 'cooling' ? t('settings.clock.cooling') : temp === 'cold' ? t('settings.clock.cold') : '')

// Pure: the Cache clock tile's explanation: what the next reply and a save
// now read, and what keep warm does. Only tracked data; never money.
export function cacheClockSub(c: MenuCache | null | undefined, keepWarm: string, saveModel: string) {
  const who = saveModel === 'haiku' ? 'Haiku' : 'Sonnet'
  if (!c || c.temp === null) return t('settings.clock.sub.none')
  const save = c.isForkable && !c.isShortChat ? 'fork' : c.isShortChat ? 'short' : 'model'
  // Whether keep warm is on is said once, by the pill beside Save now.
  if (c.temp === 'cold') return t('settings.clock.sub.cold', { model: who })
  // Whole sentences, one per case, so each language keeps its own clause order.
  if (c.temp === 'cooling') return save === 'fork' ? t('settings.clock.sub.cooling.fork') : save === 'short' ? t('settings.clock.sub.cooling.short', { model: who }) : t('settings.clock.sub.cooling.model', { model: who })
  return save === 'fork' ? t('settings.clock.sub.warm.fork') : save === 'short' ? t('settings.clock.sub.warm.short', { model: who }) : t('settings.clock.sub.warm.model', { model: who })
}

function cacheClock(d: PaneData): Tile {
  const c = d.cache ?? null
  const temp = c?.temp ?? null
  const isKw = d.opts.keepWarm !== 'off'
  const TX = 108
  const lines = (w: number) => wrapText(cacheClockSub(c, d.opts.keepWarm, d.opts.saveModel), 11.5, w - TX - 12)
  const hasLine = (temp === 'warm' || temp === 'cooling') && c?.coolsAt != null
  // The action row: the keep-warm control (button or pill), Save now, and
  // the hint beside them, or under them when it does not fit (nothing cut).
  const lead = (f: Frame): { kind: 'btn' | 'pill' | null; label: string; w: number } => {
    if (temp === null) return { kind: null, label: '', w: 0 }
    if (c?.isWarming) return { kind: 'pill', label: t('settings.clock.warming'), w: f.badgeW(t('settings.clock.warming')) }
    if (isKw) {
      // How long is said once, by the Keep warm setting on the same page.
      const label = t('settings.clock.keptOn')
      return { kind: 'pill', label, w: f.badgeW(label) }
    }
    if (temp === 'warm' || temp === 'cooling') return { kind: 'btn', label: t('settings.clock.warmNow'), w: f.btnW(t('settings.clock.warmNow'), 'flame') }
    return { kind: null, label: '', w: 0 }
  }
  const hint = saveHint(c, d.opts.saveModel)
  const isHintBelow = (f: Frame, w: number) => {
    const l = lead(f)
    return temp !== null && 12 + (l.w ? l.w + 8 : 0) + f.btnW(t('settings.clock.saveNow'), 'save') + 10 + textW(hint, 11.5) > w - 12
  }
  const geo = (f: Frame, w: number) => {
    const n = lines(w).length
    const top = Math.max(40 + 84 + 20, 84 + (n - 1) * 16 + 24)
    const by = hasLine ? top + 44 : top
    return { n, top, by, h: by + 28 + 12 + (isHintBelow(f, w) ? 20 : 0) }
  }
  return tile([1, 2, 3], (f, w) => geo(f, w).h, (f, x, y, w, h) => {
    const tk = f.t
    const g = geo(f, w)
    const life = c?.ttl == null ? '' : c.ttl >= 3_600_000 ? t('settings.clock.life1h') : t('settings.clock.lifeMin', { n: Math.round(c.ttl / 60_000) })
    const hue = cacheHue(temp, f.d.scheme, f.s.p)
    f.tile(x, y, w, h)
    f.add(`<circle cx="${x + 15}" cy="${y + 18}" r="3" fill="${hue}"></circle>`)
    f.text(x + 24, y + 22, t('settings.clock.title'), 10.5, 600, tk.cap, 'start', w - 140, false, true)
    if (life) f.badge(x + w - 12, y + 9, life, 'o', 20, 'end')
    // The ring, 84 px, the minutes inside.
    const cx = x + 54
    const cy = y + 82
    const breath = temp === 'cooling' ? f.s.loop('0%,100%{opacity:0.15}50%{opacity:0.8}', 2400) : null
    f.add(ringSvg(cx, cy, 34, 6, c, hue, tk.cedge, breath))
    const big = temp === null ? '–' : temp === 'cold' ? '0' : String(cacheMins(c!))
    f.text(cx, cy + 5, big, 22, 600, temp === 'cold' ? tk.dim : tk.text, 'middle')
    const mins = temp === 'cold' ? 0 : temp === null ? 0 : cacheMins(c!)
    const cap = ringCaption(temp === null ? [t('settings.clock.noReply'), ts('settings.clock.noReply')] : [t('settings.clock.minLeft', { n: mins }), ts('settings.clock.minLeft', { n: mins })]) // i18n-measure
    if (cap) f.text(cx, cy + 20, cap.text, cap.size, 400, tk.cap, 'middle')
    const tx = x + TX
    const word = temp === null ? t('settings.clock.unknown') : clockWord(temp)
    const vw = f.text(tx, y + 62, word, 18, 600, temp === null ? tk.text : hue)
    const room = x + w - 12 - tx - vw - 8
    // With the timeline drawn, its right end carries the cooling time.
    const unitsOf = (): string[] => {
      if (temp === null) return Array.of(t('settings.clock.thisChat'))
      if (temp === 'cold') return Array.of(t('settings.clock.cooled'), t('settings.clock.cooledShort'))
      if (hasLine || c?.coolsAt == null) return []
      return Array.of(t('settings.clock.coolsAt', { time: hhmmOf(c.coolsAt) }), hhmmOf(c.coolsAt))
    }
    const units = unitsOf()
    const unit = units.find(u => textW(u, 11.5) <= room) ?? ''
    if (unit) f.text(tx + vw + 8, y + 62, unit, 11.5, 400, tk.dim)
    lines(w).forEach((ln, i) => f.text(tx, y + 84 + i * 16, ln, 11.5, 400, tk.dim))
    // From Claude's last reply to the moment it cools; now as a tick.
    if (hasLine && c) {
      const ty = y + g.top + 4
      const bx0 = x + 12
      const bx1 = x + w - 12
      f.rect(bx0, ty + 6, bx1 - bx0, 6, 3, tk.cedge)
      const nx = Math.round(bx0 + (bx1 - bx0) * (1 - cacheShare(c)))
      f.rect(nx, ty + 6, bx1 - nx, 6, 3, hue)
      f.rect(nx - 1, ty + 1, 2, 16, 1, tk.text)
      // "now" sits above its tick, so the two ends always keep their times.
      const na = nx > bx1 - 20 ? 'end' : nx < bx0 + 20 ? 'start' : 'middle'
      f.text(nx, ty - 2, t('settings.now'), 10.5, 600, tk.text, na)
      // The left end is when the cache last restarted; a keep-warm ping is no reply.
      const start = c.coolsAt! - (c.ttl ?? 3_600_000)
      const isPinged = c.lastReplyAt != null && c.lastReplyAt < start - 60_000
      f.text(bx0, ty + 30, isPinged ? t('settings.clock.keptWarm', { time: hhmmOf(start) }) : t('settings.clock.lastReply', { time: hhmmOf(c.lastReplyAt ?? start) }), 10.5, 400, tk.cap)
      f.text(bx1, ty + 30, t('settings.clock.cools', { time: hhmmOf(c.coolsAt!) }), 10.5, 400, tk.cap, 'end')
    }
    // Actions: Keep warm now while it can help, else the keep-warm-on pill;
    // Save now with its hint by warmth.
    const by = y + g.by
    if (temp === null) {
      f.text(x + 12, by + 18.2, t('settings.clock.nothing'), 11.5, 400, tk.dim)
      return
    }
    let nx = x + 12
    const l = lead(f)
    if (l.kind === 'pill') nx += f.badge(nx, by + 4, l.label, 'a', 20) + 8
    else if (l.kind === 'btn') nx += f.button('cache:warm', nx, by, l.label, 'normal', 'flame') + 8
    const sw = f.button('cache:save', nx, by, t('settings.clock.saveNow'), 'normal', 'save')
    if (isHintBelow(f, w)) f.text(x + 12, by + 46, hint, 11.5, 400, tk.dim)
    else f.text(nx + sw + 10, by + 18.2, hint, 11.5, 400, tk.dim)
  })
}

export const JEV_GET_URL = 'https://typesafe.ai'
// The only link, shown only while there is no key.
export const jevKeyGet = () => ({ id: 'jev-key:get', label: t('settings.jev.get'), icon: 'external' })
// Pure: what the chip shows: Key set or No key, never any part of the key.
export function jevKeyState(from: 'option' | null) {
  return from === null ? t('settings.jev.none') : t('settings.jev.stored')
}
// Pure: the one line under the chip (with no key, the get-a-key link shows instead).
export function jevKeyLine(from: 'option' | null) {
  return from === 'option' ? t('settings.jev.env') : ''
}

// Pure: what keep warm did today, only once it read the cache today. The
// count shows on the tile already, so the line gives the size each request
// kept warm: the cold re-read it held off.
export function warmBenefit(lv: PaneLive | null): string | null {
  const n = lv?.warmToday ?? 0
  const tok = lv?.warmReadMax ?? 0
  return n > 0 && tok > 0 ? t('settings.cost.pingsKept', { tokens: tokens(tok) }) : null
}

function pageCost(d: PaneData): Item[] {
  const o = d.opts
  const lv = d.live ?? null
  return [
    hero('send', 'a', t('settings.cost.title'), t('settings.cost.intro'), t('settings.cost.status'), null),
    caption(t('settings.cost.warm'), t('settings.cost.warmText')),
    cacheClock(d),
    setting('flame', 'a', t('settings.cost.keepWarm'), LONG_HINTS.keepWarm!, { kind: 'seg', id: 'set:keepWarm:', opts: optsOf('keepWarm'), sel: o.keepWarm }, { span: [1, 2, 2], applied: d.applied === 'keepWarm' }),
    live(t('settings.cost.pings'), count(lv?.warmToday ?? 0), around(t('settings.cost.today', { value: MARK }))[1].trim(), warmBenefit(lv) ?? (o.keepWarm === 'off' ? t('settings.cost.pingsOff') : t('settings.cost.pingsOn')), { viz: vizPings(lv?.warmHours ?? []), tint: 'a', span: [1, 2, 1], pre: around(t('settings.cost.today', { value: MARK }))[0] }),
    caption(t('settings.cost.summaries'), t('settings.cost.summariesText'), labelOf('compactModel', o.compactModel)),
    setting('cpu', 'b', t('settings.cost.compactModel'), LONG_HINTS.compactModel!, { kind: 'seg', id: 'set:compactModel:', opts: optsOf('compactModel'), sel: o.compactModel }, { span: [1, 2, 3], applied: d.applied === 'compactModel' }),
  ]
}

// Pure: the Jev key tile's buttons by where the key comes from. Remove only
// for the key savepoint keeps itself; an outside key is removed where it lives.
// Pure: the key card's control for the current state.
export function jevKeyCtl(d: PaneData): Extract<Ctl, { kind: 'keychip' }> {
  const from = d.jevKeyFrom ?? null
  return {
    kind: 'keychip',
    id: 'jev-key:field',
    mode: from === null ? 'empty' : 'stored',
    text: jevKeyState(from),
    btns: jevKeyButtons(from),
    line: jevKeyLine(from),
    link: from === null ? jevKeyGet() : undefined,
  }
}
// One button: it opens savepoint's settings dialog (/plugin configure),
// where Claude Code keeps the key in secure storage.
export function jevKeyButtons(from: 'option' | null): { id: string; label: string | null; icon?: string; kind?: Kind }[] {
  return [{ id: 'jev-key:configure', label: t('settings.jev.configure'), ...(from === null ? { kind: 'primary' as const } : {}) }]
}

// ---------------------------------------------------------------- Judge page
// Two cards, decisions first, with one right-aligned control column. Card 1: what the judge may decide, each
// switch a row with its effect and its own count, the session total and the
// Run log at the foot. Card 2: who judges, the Jev key inside the Jev choice
// while it is picked. Each fact once: Applied and Undo show in the row that
// changed, so the shell's toast does not repeat the switch on this page.

// The effect sentence names the judge picked: one whole sentence per judge.
export function judgeEffortText(who: string) {
  return who === 'jev' ? t('settings.judge.effortTextJev') : t('settings.judge.effortTextHaiku')
}
// The rule as stepPlan applies it (hooks/effort.ts): only under
// ROUTE_MAX_CTX, warm cache or cold, and the routed request is the whole
// chat. The page names no token count (copy rule: no token jargon); the
// Judge guide gives the number.
export const judgeRouteText = () => t('settings.judge.routeText')
export const jevFallback = () => t('settings.judge.jevFallback')
export const judgeWhoList = (): [string, string, string][] => [
  ['haiku', t('settings.judge.haiku'), t('settings.judge.haikuText')],
  ['jev', t('settings.judge.jev'), t('settings.judge.jevText')],
]
// The switches this page draws: their Applied and Undo show in their own row.
export const JUDGE_FIELDS = ['effortMode', 'routeMode', 'judge'] as const
// Pure: the count lines. Counts only, never money.
export function judgeEffortCount(j: { low: number; medium: number; high: number }) {
  return t('settings.judge.effortCount', { low: count(j.low), medium: count(j.medium), high: count(j.high) })
}
export function judgeRouteCount(n: number) {
  return t('settings.judge.routeCount', { n })
}
export function judgeTotal(n: number) {
  return t('settings.judge.total', { n })
}

const JUDGE_TX = 56 // the row text column, beside the 28 px icon

// The one control column: every switch on the page the same width, right-aligned.
// At least JUDGE_CTL_W; wider when a row's labels need it on one line, never
// wider than the card's text column.
export const JUDGE_CTL_W = 132
export function judgeCtlW(rows: { opts: Opt[] }[], w: number) {
  const need = Math.max(JUDGE_CTL_W, ...rows.map(r => Math.ceil(r.opts.reduce((n, o) => n + natW(o[1]), 0) + 4)))
  return Math.max(JUDGE_CTL_W, Math.min(need, w - JUDGE_TX - 16))
}

type JudgeRow = { field: string; icon: string; tint: Tint; label: string; pill?: string; text: string; opts: Opt[]; sel: string; count: string | null }

// Applied, then Undo while it is offered for this field; x, y is the baseline start.
function appliedMarkW(f: Frame, field: string) {
  const aw = 18 + textW(t('settings.applied'), 11.5, true)
  return f.d.undo?.field === field ? aw + 14 + 18 + textW(t('settings.undo'), 11.5, true) : aw
}
// Shown in the row while that row's change can still be undone: it clears
// when Undo is pressed or its time runs out, so the row returns to its height.
function isMarked(d: PaneData, field: string) {
  return d.applied === field && d.undo?.field === field
}
function appliedMark(f: Frame, x: number, y: number, field: string) {
  const tk = f.t
  f.s.check(x, y - 11, 14, tk.ok, false)
  const aw = f.text(x + 18, y, t('settings.applied'), 11.5, 600, tk.ok)
  if (f.d.undo?.field !== field) return
  const ux = x + 18 + aw + 14
  f.icon('undo', ux, y - 11, 14, tk.atext)
  const uw = f.text(ux + 18, y, t('settings.undo'), 11.5, 600, tk.atext)
  f.hit('undo', ux - 6, y - 18, uw + 30, 26, { x: ux - 6, y: y - 18, w: uw + 30, h: 26, r: 8 })
}

function judgeDecisions(rows: JudgeRow[], isOn: boolean, total: number): Tile {
  const head = (w: number) => {
    const wide = w >= 420
    const tx = wide ? 76 : 16
    const lines = wrapText(t('settings.judge.intro'), 12.5, w - tx - 16)
    const top = wide ? 62 : 78
    return { wide, tx, lines, top, h: top + (lines.length - 1) * 18 + 16 }
  }
  const rowGeo = (f: Frame, w: number, r: JudgeRow) => {
    // The switch keeps the right column while the text has room beside it, else it goes under the text.
    const cw = judgeCtlW(rows, w)
    const isStacked = w - JUDGE_TX - 16 - cw - 16 < 220
    const tw = w - JUDGE_TX - (isStacked ? 16 : 16 + cw + 16)
    const pw = r.pill ? f.pillW(r.pill) : 0
    const isPillBelow = !!r.pill && textW(r.label, 12.5, true) + 8 + pw > tw
    const lines = wrapText(r.text, 11.5, tw)
    const textY = 54 + (isPillBelow ? 24 : 0)
    let end = textY + (lines.length - 1) * 16
    const appliedY = isMarked(f.d, r.field) ? (end += 22) : null
    const countY = r.count ? (end += 22) : null
    const ctlY = isStacked ? end + 14 : 16
    // The switch's own measured height: two rows when its labels wrap.
    const sh = f.segH(cw, r.opts)
    const h = isStacked ? ctlY + sh + 16 : Math.max(60, end + 18, ctlY + sh + 16)
    return { cw, isStacked, tw, isPillBelow, lines, textY, appliedY, countY, ctlY, h }
  }
  const foot = (f: Frame, w: number) => {
    const bw = f.btnW(t('settings.runLog.open'), 'log', 'quiet')
    const isBelow = 16 + textW(judgeTotal(total), 11.5) + 12 + bw > w - 16
    return { bw, isBelow, h: isBelow ? 52 + 34 : 52 }
  }
  return tile([1, 2, 3], (f, w) => head(w).h + rows.reduce((n, r) => n + rowGeo(f, w, r).h, 0) + foot(f, w).h, (f, x, y, w, h) => {
    const tk = f.t
    f.tile(x, y, w, h)
    f.rect(x, y, w, h, 12, 'url(#sp-glow)')
    // The page's mark, title, On or Off, one intro sentence.
    const hg = head(w)
    if (hg.wide) {
      f.chip(x + 16, y + 16, 44, 'b', 'scale', 22, 12)
      f.text(x + 76, y + 36, t('settings.judge.title'), 18, 600)
      f.echo(x + w - 16, y + 14, isOn ? t('settings.on') : t('settings.off'))
    } else {
      f.chip(x + 16, y + 16, 40, 'b', 'scale', 20, 11)
      f.text(x + 68, y + 42, t('settings.judge.title'), 18, 600)
      f.echo(x + w - 16, y + 20, isOn ? t('settings.on') : t('settings.off'))
    }
    hg.lines.forEach((ln, i) => f.text(x + hg.tx, y + hg.top + i * 18, ln, 12.5, 400, tk.dim))
    let yy = y + hg.h
    for (const r of rows) {
      const g = rowGeo(f, w, r)
      f.line(x + 16, yy + 0.5, x + w - 16, yy + 0.5, tk.pedge)
      f.chip(x + 16, yy + 16, 28, r.tint, r.icon)
      const lw = f.text(x + JUDGE_TX, yy + 34, r.label, 12.5, 600, tk.text, 'start', g.tw)
      if (r.pill) {
        if (g.isPillBelow) f.pill(x + JUDGE_TX, yy + 42, r.pill, 'a')
        else f.pill(x + JUDGE_TX + lw + 8, yy + 21, r.pill, 'a')
      }
      g.lines.forEach((ln, i) => f.text(x + JUDGE_TX, yy + g.textY + i * 16, ln, 11.5, 400, tk.dim))
      // The change and its Undo, in the row that changed: nothing over the pill.
      if (g.appliedY !== null) appliedMark(f, x + JUDGE_TX, yy + g.appliedY, r.field)
      if (g.countY !== null && r.count) {
        f.add(`<circle cx="${x + JUDGE_TX + 3}" cy="${yy + g.countY - 4}" r="3" fill="${tk.tint[r.tint][1]}"></circle>`)
        f.text(x + JUDGE_TX + 12, yy + g.countY, r.count, 11.5, 600, tk.text, 'start', g.tw - 12)
      }
      f.seg(`set:${r.field}:`, g.isStacked ? x + JUDGE_TX : x + w - 16 - g.cw, yy + g.ctlY, g.cw, r.opts, r.sel)
      yy += g.h
    }
    // The session total once, and the Run log.
    const fg = foot(f, w)
    f.line(x + 16, yy + 0.5, x + w - 16, yy + 0.5, tk.pedge)
    f.text(x + 16, yy + 30, judgeTotal(total), 11.5, 400, tk.dim, 'start', w - 32)
    if (fg.isBelow) f.button('runlog', x + 4, yy + 42, t('settings.runLog.open'), 'quiet', 'log')
    else f.button('runlog', x + w - 16 - fg.bw, yy + 12, t('settings.runLog.open'), 'quiet', 'log')
  })
}

function judgeWho(d: PaneData, who: string): Tile {
  const ctl = jevKeyCtl(d)
  const geo = (w: number) => {
    const rw = w - 24
    return judgeWhoList().map(([key, , body]) => {
      const lines = wrapText(body, 11.5, rw - 38 - 12)
      const isOpen = key === 'jev' && who === 'jev'
      const fb = isOpen ? wrapText(jevFallback(), 11, rw - 38 - 12) : []
      const pickH = 46 + (lines.length - 1) * 16 + 14
      const h = isOpen ? pickH - 2 + keychipH(ctl) + 4 + fb.length * 15 + 14 : pickH
      return { key, lines, isOpen, fb, pickH, h }
    })
  }
  return tile([1, 2, 3], (_f, w) => 52 + geo(w).reduce((n, r) => n + r.h + GAP, 0) - GAP + 12, (f, x, y, w, h) => {
    const tk = f.t
    f.tile(x, y, w, h)
    f.chip(x + 12, y + 12, 28, 'b', 'user')
    const lw = f.text(x + 50, y + 31, t('settings.judge.who'), 12.5, 600, tk.text, 'start', w - 62)
    // Right-aligned on the title line; after the title when the card is narrow.
    if (isMarked(d, 'judge')) appliedMark(f, Math.max(x + 50 + lw + 12, x + w - 16 - appliedMarkW(f, 'judge')), y + 31, 'judge')
    let ry = y + 52
    const rx = x + 12
    const rw = w - 24
    const whoList = judgeWhoList()
    geo(w).forEach((r, j) => {
      const [key, title] = whoList[j]!
      if (key === who) {
        f.rect(rx, ry, rw, r.h, 10, tk.asoft, tk.afill, 1.5)
        f.add(`<circle cx="${rx + 20}" cy="${ry + 22}" r="8" fill="${tk.afill}"></circle>`)
        f.s.check(rx + 14.5, ry + 16.5, 11, tk.onacc, false)
      } else {
        f.rect(rx, ry, rw, r.h, 10, tk.field, tk.pedge)
        f.add(`<circle cx="${rx + 20}" cy="${ry + 22}" r="7.5" fill="none" stroke="${tk.cedge}" stroke-width="1.5"></circle>`)
      }
      f.text(rx + 38, ry + 26.5, title, 12.5, 600, tk.text, 'start', rw - 50)
      r.lines.forEach((ln, i) => f.text(rx + 38, ry + 45 + i * 16, ln, 11.5, 400, tk.dim))
      // The pick is the part above the key, so the key's buttons keep their own presses.
      const ph = r.isOpen ? r.pickH - 8 : r.h
      f.hit(`set:judge:${key}`, rx, ry, rw, ph, { x: rx, y: ry, w: rw, h: ph, r: 10 })
      if (r.isOpen) {
        const ky = ry + r.pickH - 2
        // drawCtl starts the key row at x + 38, this row's text column.
        drawCtl(f, ctl, rx, ky, rw - 12, false)
        const fy = ky + keychipH(ctl) + 4
        r.fb.forEach((ln, i) => f.text(rx + 38, fy + 11 + i * 15, ln, 11, 400, tk.cap))
      }
      ry += r.h + GAP
    })
  })
}

function pageJudge(d: PaneData): Item[] {
  const o = d.opts
  const who = o.judge ?? 'haiku'
  const j = d.live?.judge ?? null
  const isEffort = (o.effortMode ?? 'off') !== 'off'
  const isRoute = (o.routeMode ?? 'off') !== 'off'
  const hasPicks = j !== null && j.turns > 0
  const rows: JudgeRow[] = [
    { field: 'effortMode', icon: 'gauge', tint: 'g', label: t('settings.judge.effort'), text: judgeEffortText(who), opts: optsOf('effortMode'), sel: o.effortMode ?? 'off', count: isEffort && hasPicks ? judgeEffortCount(j!) : null },
    { field: 'routeMode', icon: 'zap', tint: 'a', label: t('settings.judge.route'), pill: t('settings.experimental'), text: judgeRouteText(), opts: optsOf('routeMode'), sel: o.routeMode ?? 'off', count: isRoute && hasPicks ? judgeRouteCount(j!.routed) : null },
  ]
  return [judgeDecisions(rows, isEffort || isRoute, j?.turns ?? 0), judgeWho(d, who)]
}

function pageContinue(d: PaneData): Item[] {
  const o = d.opts
  const by = o.continueBy ?? 'clear'
  const send = o.hopContinue ?? 'auto'
  return [
    // No status or echo: the intro says both act from the save, and the two
    // choices below show what is picked.
    hero('chat', 'g', t('settings.cont.title'), t('settings.cont.intro'), '', null),
    info('restore', 'g', t('settings.cont.inMenu'), t('settings.cont.clear'), t('settings.cont.clearText')),
    info('chat-plus', 'g', t('settings.cont.inMenu'), t('settings.cont.new'), t('settings.cont.newText')),
    choice('refresh', 'g', t('settings.cont.by'), t('settings.cont.byHint'), 'continueBy', [
      ['clear', t('settings.cont.clearing'), t('settings.cont.clearingText')],
      ['compact', t('settings.cont.compacting'), t('settings.cont.compactingText')],
    ], by, null, d.applied === 'continueBy'),
    choice('send', 'g', t('settings.cont.send'), t('settings.cont.sendHint'), 'hopContinue', [
      ['auto', t('settings.cont.auto'), t('settings.cont.autoText')],
      ['wait', t('settings.cont.wait'), t('settings.cont.waitText')],
    ], send, null, d.applied === 'hopContinue'),
    caption(t('settings.cont.soon'), t('settings.cont.soonText'), '', true),
    setting('chat', 'g', t('settings.cont.band'), t('settings.cont.bandHint'), { kind: 'value', value: t('settings.cont.whenAdvised') }, { span: [1, 2, 1], soon: true }),
    setting('key', 'g', t('settings.cont.own'), t('settings.cont.ownHint'), { kind: 'value', value: t('settings.cont.none') }, { soon: true }),
  ]
}

// The Band tab's preview: the strip as it reads with the settings below.
function bandPreview(d: PaneData): Tile {
  const o = d.opts
  const detail = o.bandVerdict === 'always' ? t('settings.look.detailVerdict') : t('settings.look.detail')
  const badge = t('settings.look.badge')
  const geo = (f: Frame, w: number) => {
    const bw = w - 24
    const isDetail = o.bandDetail !== 'hidden'
    const isBadge = o.bandUncommitted !== 'hidden'
    const badgeW = isBadge ? f.badgeW(badge, 10.5) : 0
    // Narrow: the count moves under the detail line instead of cutting it.
    const isBadgeBelow = isBadge && isDetail && 24 + textW(detail, 11.5) + 12 + badgeW + 12 > bw
    const boxH = 52 + (isBadgeBelow ? 22 : 0)
    return { bw, isDetail, isBadge, isBadgeBelow, boxH }
  }
  return tile([1, 2, 3], (f, w) => {
    const g = geo(f, w)
    return 34 + g.boxH + 12
  }, (f, x, y, w, h) => {
    const tk = f.t
    const g = geo(f, w)
    f.tile(x, y, w, h)
    f.text(x + 12, y + 22, t('settings.look.preview'), 10.5, 600, tk.cap, 'start', undefined, false, true)
    f.text(x + w - 12, y + 22, t('settings.look.follows'), 11.5, 400, tk.dim, 'end')
    const bx = x + 12
    const by = y + 34
    const bw = g.bw
    f.rect(bx, by, bw, g.boxH, 10, tk.field, tk.cedge)
    if (o.bandArt !== 'off') f.rect(bx + bw * 0.55, by + 1, bw * 0.45 - 1, g.boxH - 2, 9, 'url(#sp-glow)', undefined, 1, 'opacity="0.9"')
    f.add(`<circle cx="${bx + 14}" cy="${by + 18}" r="4" fill="${tk.ok}"></circle>`)
    const sw = f.text(bx + 24, by + 22, t('settings.look.saved'), 12.5, 600)
    f.text(bx + 24 + sw + 8, by + 22, t('settings.look.nothingNew'), 12.5, 400, tk.dim, 'start', bw - 24 - sw - 8 - 76)
    if (g.isDetail) f.text(bx + 24, by + 40, detail, 11.5, 400, tk.cap)
    f.icon('external', bx + bw - 64, by + 12, 14, tk.dim)
    f.icon('menu', bx + bw - 32, by + 12, 14, tk.dim)
    if (g.isBadge) {
      if (g.isBadgeBelow) f.badge(bx + 24, by + 48, badge, 'o', 18, 'start', 10.5)
      else f.badge(bx + bw - 12, by + 28, badge, 'o', 18, 'end', 10.5)
    }
  })
}

// The theme picker: Match, Light, Dark.
const themeOpts = (): Opt[] => [['auto', t('settings.look.match')], ['light', t('settings.look.light')], ['dark', t('settings.look.dark')]]

// The language grid: Auto first, then each language in its own name. Cells
// are measured with the CJK-aware textW, so no name is cut.
export function langGrid(w: number) {
  const opts = langSeg().options
  const natural = Math.max(...opts.map(o => textW(o[1], 12, true))) + 24
  const cols = Math.max(1, Math.min(5, Math.floor((w + GAP) / (Math.max(natural, 104) + GAP))))
  const cw = (w - (cols - 1) * GAP) / cols
  return { cols, cw, rows: Math.ceil(opts.length / cols) }
}

// isBare: setup's Language step, where the hero above already names it:
// the art, then the grid, with no second title.
export function languageTile(d: PaneData, isArt = false, isBare = false): Tile {
  const sel = shownLangPick(d.opts.language)
  const hint = LONG_HINTS.language!
  const lines = (w: number) => wrapText(hint, 11.5, w - SETTING_TX - 12)
  const ART = isArt ? 72 : 0
  const headH = (w: number) => (isBare ? 4 : 48 + (lines(w).length - 1) * 16 + 16)
  return tile([1, 2, 3], (_f, w) => ART + headH(w) + langGrid(w - 24).rows * 34 + 6 + (isBare ? 6 : 0), (f, x, y, w, h) => {
    const tk = f.t
    f.tile(x, y, w, h)
    if (ART) {
      f.add(threadArtBody('language', f.s.p as any, x + 12, y + 8, w - 24, 60))
      y += ART
    }
    if (isBare) {
      drawLangGrid(f, x, y + headH(w), w, sel)
      return
    }
    f.chip(x + 12, y + 12, 28, 'b', 'globe')
    const lw = f.text(x + SETTING_TX, y + 30, t('settings.lang.label'), 12.5, 600)
    if (d.applied === 'language') {
      f.s.check(x + SETTING_TX + lw + 8, y + 19, 14, tk.ok, false)
      f.text(x + SETTING_TX + lw + 26, y + 30, t('settings.applied'), 11.5, 600, tk.ok)
    }
    lines(w).forEach((ln, i) => f.text(x + SETTING_TX, y + 48 + i * 16, ln, 11.5, 400, tk.dim))
    drawLangGrid(f, x, y + headH(w), w, sel)
  })
}

function drawLangGrid(f: Frame, x: number, gy: number, w: number, sel: string) {
  const tk = f.t
  const g = langGrid(w - 24)
  {
    langSeg().options.forEach(([v, label], i) => {
      const cx = Math.round(x + 12 + (i % g.cols) * (g.cw + GAP))
      const cy = gy + Math.floor(i / g.cols) * 34
      const cw = Math.round(g.cw)
      const on = v === sel
      f.rect(cx, cy, cw, 28, 8, on ? tk.asoft : tk.field, on ? tk.afill : tk.cedge, on ? 1.5 : 1)
      f.text(cx + 12, cy + 18.2, label, 12, on ? 600 : 400, on ? tk.atext : tk.text, 'start', cw - 20)
      f.hit(`set:language:${v}`, cx, cy, cw, 28, { x: cx, y: cy, w: cw, h: 28, r: 8 })
    })
  }
}

function pageLook(d: PaneData): Item[] {
  const o = d.opts
  const isArt = o.bandArt !== 'off'
  const isMotion = o.motion !== 'off'
  const lang = languageWords(o.language)
  // No status line: the cards below say the theme, language, art and motion once.
  return [
    hero('sun', 'a', t('settings.look.title'), t('settings.look.intro'), '', t('settings.look.echo', { theme: labelOf('appearance', o.appearance ?? 'auto'), lang })),
    setting('sun', 'a', t('settings.look.theme'), LONG_HINTS.appearance!, { kind: 'seg', id: 'set:appearance:', opts: themeOpts(), sel: o.appearance ?? 'auto' }, { span: [1, 2, 3], applied: d.applied === 'appearance' }),
    languageTile(d),
    // Motion and Background art: the same On/Off control and the same span.
    // Two equal halves at every width (a strip), so neither stretches.
    { kind: 'strip', tiles: [
      setting('wind', 'a', t('settings.look.motion'), LONG_HINTS.motion!, { kind: 'seg', id: 'set:motion:', opts: onOffOpts(), sel: isMotion ? 'on' : 'off' }, { inline: false, applied: d.applied === 'motion' }),
      setting('image', 'a', t('settings.look.art'), LONG_HINTS.bandArt!, { kind: 'seg', id: 'set:bandArt:', opts: onOffOpts(), sel: isArt ? 'on' : 'off' }, { inline: false, applied: d.applied === 'bandArt' }),
    ] },
    caption(t('settings.look.band'), t('settings.look.bandText')),
    bandPreview(d),
    setting('align', 'a', t('settings.look.second'), LONG_HINTS.bandDetail!, { kind: 'seg', id: 'set:bandDetail:', opts: optsOf('bandDetail'), sel: o.bandDetail ?? 'always' }, { span: [1, 2, 2], applied: d.applied === 'bandDetail' }),
    setting('scale', 'b', t('settings.look.verdict'), LONG_HINTS.bandVerdict!, { kind: 'seg', id: 'set:bandVerdict:', opts: optsOf('bandVerdict'), sel: o.bandVerdict ?? 'needed' }, { span: [1, 2, 1], applied: d.applied === 'bandVerdict' }),
    setting('commit', 'g', t('settings.look.uncommitted'), LONG_HINTS.bandUncommitted!, { kind: 'seg', id: 'set:bandUncommitted:', opts: optsOf('bandUncommitted'), sel: o.bandUncommitted ?? 'needed' }, { span: [1, 2, 3], applied: d.applied === 'bandUncommitted' }),
  ]
}

// ---------------------------------------------------------------- Doctor

const STATUS_TINT: Record<string, Tint> = { needs: 'r', note: 'a', ok: 'g', skip: 'n' }
const STATUS_ICON: Record<string, string> = { needs: 'alert', note: 'bell', ok: 'check', skip: 'clock' }

// About's first tile: the health summary and the way in.
function doctorTile(d: PaneData): Tile {
  const run = d.doctor ?? null
  const c = run ? doctorCountsOf(run.checks) : null
  const text = c === null ? t('settings.doc.desc') : c.needs > 0 ? t('settings.doc.tileNeeds', { healthy: count(c.healthy), total: count(c.total), needs: c.needs }) : t('settings.doc.tileOk', { healthy: count(c.healthy), total: count(c.total) })
  return setting('pulse', c && c.needs > 0 ? 'r' : 'g', t('settings.doc.title'), text, { kind: 'buttons', btns: [{ id: 'about:doctor', label: t('settings.doc.open'), icon: 'right', kind: 'primary' }] }, { span: [1, 2, 3] })
}

function doctorCountsOf(checks: readonly DoctorCheck[]) {
  const run = checks.filter(x => x.status !== 'skip')
  return { healthy: run.filter(x => x.status !== 'needs').length, total: run.length, needs: checks.filter(x => x.status === 'needs').length }
}

// A's checklist: needs-you first, one tile and one Fix per row; Fix opens the
// confirm under its row, naming the exact files.
export function checkGeo(f: Frame | null, c: DoctorCheck, w: number, armed: boolean) {
  const fixW = c.fix && c.status === 'needs' ? (f ? f.btnW(t('settings.doc.fix'), undefined, 'normal') : 44) : 0
  const tw = w - 24 - 34 - (fixW ? fixW + 8 : 0)
  const title = wrapText(c.title, 12, tw, true)
  const det = wrapText(c.detail, 11.5, tw)
  let h = 10 + title.length * 16 + det.length * 15 + 10
  let conf: { label: string[]; what: string[]; files: string[][]; note: string[]; h: number } | null = null
  if (armed && c.fix) {
    const cw = w - 24 - 34 - 24
    const label = wrapText(t('settings.doc.fixTitle', { fix: c.fix.label }), 12, cw, true)
    const what = wrapText(c.fix.what, 11.5, cw)
    const files = c.fix.files.map(p => wrapPath(p.replace(/\//g, '\\'), 11.5, cw))
    const note = c.fix.files.length ? wrapText(t('settings.doc.restore'), 11.5, cw) : []
    const ch = 12 + label.length * 16 + what.length * 16 + files.reduce((n, l) => n + l.length * 15, 0) + (note.length ? 4 + note.length * 16 : 0) + 8 + 28 + 12
    conf = { label, what, files, note, h: ch }
    h += ch + 6
  }
  return { fixW, tw, title, det, h, conf }
}


function doctorList(d: PaneData) {
  const run = d.doctor ?? null
  const checks = run?.checks ?? []
  const groups: ['needs' | 'note' | 'ok' | 'skip', DoctorCheck[]][] = [
    ['needs', checks.filter(c => c.status === 'needs')],
    ['note', checks.filter(c => c.status === 'note')],
    ['ok', checks.filter(c => c.status === 'ok')],
    ['skip', checks.filter(c => c.status === 'skip')],
  ]
  const groupHead = (g: 'needs' | 'note' | 'ok' | 'skip', n: number) => (g === 'needs' ? t('settings.doc.group.needs', { n: count(n) }) : g === 'note' ? t('settings.doc.group.notes', { n: count(n) }) : g === 'ok' ? t('settings.doc.group.ok', { n: count(n) }) : t('settings.doc.group.skip', { n: count(n) }))
  const heightOf = (f: Frame, w: number) => {
    if (run === null) return 46 + wrapText(t('settings.doc.empty'), 11.5, w - 24).length * 16 + 4
    let h = 8
    for (const [, cs] of groups) {
      if (cs.length === 0) continue
      h += 28
      for (const c of cs) h += checkGeo(f, c, w, d.doctorArmed === c.id).h
    }
    return h + 4
  }
  return { heightOf, draw: (f: Frame, x: number, y: number, w: number, h: number) => {
    const tk = f.t
    if (run === null) {
      f.text(x + 12, y + 28, t('settings.doc.none'), 12.5, 600)
      wrapText(t('settings.doc.empty'), 11.5, w - 24).forEach((ln, i) => f.text(x + 12, y + 46 + i * 16, ln, 11.5, 400, tk.dim))
      return
    }
    let yy = y + 8
    for (const [gid, cs] of groups) {
      if (cs.length === 0) continue
      f.text(x + 12, yy + 18, groupHead(gid, cs.length), 10.5, 600, tk.cap, 'start', w - 24, false, true)
      yy += 28
      cs.forEach((c, i) => {
        const armed = d.doctorArmed === c.id
        const g = checkGeo(f, c, w, armed)
        if (i > 0) f.line(x + 12, yy + 0.5, x + w - 12, yy + 0.5)
        f.chip(x + 12, yy + 10, 24, STATUS_TINT[c.status]!, STATUS_ICON[c.status]!, 14)
        g.title.forEach((ln, k) => f.text(x + 46, yy + 24 + k * 16, ln, 12, 600))
        g.det.forEach((ln, k) => f.text(x + 46, yy + 24 + g.title.length * 16 + k * 15, ln, 11.5, 400, tk.dim))
        if (g.fixW) f.button(`doc-fix:${c.id}`, x + w - 12 - g.fixW, yy + 8, t('settings.doc.fix'), armed ? 'primary' : 'normal')
        if (g.conf && c.fix) {
          const cy = yy + 10 + g.title.length * 16 + g.det.length * 15 + 10
          const cx = x + 46
          const cw = w - 12 - 46
          f.rect(cx, cy, cw, g.conf.h, 10, tk.asoft, tk.afill)
          let ly = cy + 22
          g.conf.label.forEach(ln => {
            f.text(cx + 12, ly, ln, 12, 600, tk.text)
            ly += 16
          })
          g.conf.what.forEach(ln => {
            f.text(cx + 12, ly, ln, 11.5, 400, tk.text)
            ly += 16
          })
          for (const fl of g.conf.files) {
            fl.forEach(ln => {
              f.text(cx + 12, ly, ln, 11.5, 400, tk.text)
              ly += 15
            })
          }
          if (g.conf.note.length) {
            ly += 4
            g.conf.note.forEach(ln => {
              f.text(cx + 12, ly, ln, 11.5, 400, tk.dim)
              ly += 16
            })
          }
          const yw = f.button(`doc-yes:${c.id}`, cx + 12, ly - 4, t('settings.doc.yes'), 'primary')
          f.button('doc-no', cx + 12 + yw + 8, ly - 4, t('settings.doc.no'), 'quiet')
        }
        yy += g.h
      })
    }
  } }
}

// One two-column card: title, ring, Run checks and the thread into the
// shield tile on the left; the checklist on the right. Stacked when narrow.
export const DOCTOR_LEFT_W = 210
function doctorCard(d: PaneData): Tile {
  const run = d.doctor ?? null
  const c = run ? doctorCountsOf(run.checks) : null
  const checksN = run === null ? '' : t('settings.doc.checks', { n: run.checks.length })
  const sub = run === null ? t('settings.doc.notRun') : c && c.needs ? t('settings.doc.lastRunNeeds', { time: hhmm(run.at), checks: checksN, needs: c.needs }) : t('settings.doc.lastRun', { time: hhmm(run.at), checks: checksN })
  const list = doctorList(d)
  const isWide = (w: number) => w >= 520
  const leftW = (w: number) => (isWide(w) ? DOCTOR_LEFT_W : w)
  const leftH = (w: number) => {
    const lw = leftW(w) - 24
    return 18 + 24 + wrapText(t('settings.doc.desc'), 11.5, lw).length * 16 + 12 + 100 + 14 + 28 + 14 + wrapText(sub, 11.5, lw).length * 16 + 12 + 28 + 14 + 60 + 12
  }
  const listW = (w: number) => (isWide(w) ? w - DOCTOR_LEFT_W - 8 : w)
  const heightOf = (f: Frame, w: number) => (isWide(w) ? Math.max(leftH(w), list.heightOf(f, listW(w)) + 8) : leftH(w) + list.heightOf(f, w) + 4)
  return tile([1, 2, 3], heightOf, (f, x, y, w, h) => {
    const tk = f.t
    f.tile(x, y, w, h)
    const lw = leftW(w) - 24
    const lx = x + 12
    let ly = y + 18 + 18
    f.text(lx, ly, t('settings.doc.title'), 17, 600)
    ly += 8
    wrapText(t('settings.doc.desc'), 11.5, lw).forEach(ln => {
      ly += 16
      f.text(lx, ly, ln, 11.5, 400, tk.dim)
    })
    ly += 12
    const cx = lx + 48
    const cy = ly + 50
    const share = c && c.total > 0 ? c.healthy / c.total : 0
    const col = c === null ? tk.cap : c.needs > 0 ? tk.tint.a[1] : tk.ok
    f.add(`<circle cx="${cx}" cy="${cy}" r="42" fill="none" stroke="${tk.cedge}" stroke-width="7"></circle>`)
    if (c && share > 0) {
      const len = 2 * Math.PI * 42
      f.add(`<circle cx="${cx}" cy="${cy}" r="42" fill="none" stroke="${col}" stroke-width="7" stroke-linecap="round" stroke-dasharray="${(len * share).toFixed(1)} ${len.toFixed(1)}" transform="rotate(-90 ${cx} ${cy})"></circle>`)
    }
    f.text(cx, cy + 6, c === null ? '–' : t('settings.doc.ring', { healthy: count(c.healthy), total: count(c.total) }), 18, 600, tk.text, 'middle')
    f.text(cx, cy + 22, t('settings.doc.healthy'), 10.5, 400, tk.cap, 'middle')
    ly += 100 + 14
    f.button('doc-run', lx, ly, d.doctorBusy ? t('settings.doc.running') : t('settings.doc.run'), 'primary', 'refresh', f.btnW(t('settings.doc.run'), 'refresh', 'primary'))
    ly += 28 + 14
    wrapText(sub, 11.5, lw).forEach((ln, i) => f.text(lx, ly + 4 + i * 16, ln, 11.5, 400, tk.dim))
    ly += wrapText(sub, 11.5, lw).length * 16 + 12
    f.button('about:back', lx, ly, t('settings.doc.back'), 'quiet', 'left')
    ly += 28 + 14
    f.add(threadArtBody(c && c.needs === 0 ? 'healthy' : 'doctor', f.s.p as any, lx, ly, Math.min(lw, 200), 56))
    if (isWide(w)) {
      f.line(x + DOCTOR_LEFT_W + 0.5, y + 14, x + DOCTOR_LEFT_W + 0.5, y + h - 14)
      list.draw(f, x + DOCTOR_LEFT_W + 8, y + 4, listW(w), h - 4)
    } else list.draw(f, x, y + leftH(w), w, h - leftH(w))
  })
}

function pageDoctor(d: PaneData): Item[] {
  return [doctorCard(d)]
}

function pageAbout(d: PaneData): Item[] {
  if (d.aboutView === 'doctor') return pageDoctor(d)
  const armed = d.isArmed
  const unHint = armed ? t('settings.about.unArmed') : t('settings.about.unHint')
  const unBtns = armed ? [{ id: 'uninstall', label: t('settings.about.unAgain'), short: ts('settings.about.unAgain'), icon: 'power', kind: 'warn' as const }, { id: 'cancel', label: t('settings.cancel') }] : [{ id: 'uninstall', label: t('settings.about.uninstall'), icon: 'power' }]
  return [
    doctorTile(d),
    // The version is in the header, the licence in the intro: said once each.
    hero('info', 'b', t('settings.about.title'), t('settings.about.intro'), '', null),
    // The person and the company, one row each.
    setting('brand:allemaar-icon', 'g', t('settings.about.madeBy', { name: AUTHOR }), t('settings.about.madeByHint'), { kind: 'buttons', btns: [{ id: 'madeby', label: 'allemaar.com', icon: 'external' }] }, { span: [1, 2, 3] }),
    setting('brand:younndai-icon', 'b', t('settings.about.part', { brand: 'YounndAI™' }), t('settings.about.partHint'), { kind: 'buttons', btns: [{ id: 'go-tab:YounndAI', label: 'YounndAI', icon: 'right' }, { id: 'link:younndai', label: 'younndai.com', icon: 'external' }] }, { span: [1, 2, 3] }),
    setting('sparkles', 'b', t('settings.about.setup'), t('settings.about.setupHint'), { kind: 'buttons', btns: [{ id: 'about:setup', label: t('settings.about.runSetup'), icon: 'sparkles' }] }),
    caption(t('settings.about.links'), t('settings.about.linksText')),
    setting('github', 'b', t('settings.about.github'), t('settings.about.githubHint'), { kind: 'buttons', btns: [{ id: 'github', label: t('settings.about.openGithub'), icon: 'external', kind: 'quiet' }] }),
    setting('bug', 'r', t('settings.about.bug'), t('settings.about.bugHint'), { kind: 'buttons', btns: [{ id: 'bug', label: t('settings.about.bugButton'), icon: 'note', kind: 'quiet' }] }),
    setting('refresh', 'g', t('settings.about.updates'), t('settings.about.updatesHint'), { kind: 'buttons', btns: [{ id: 'updates', label: t('settings.about.checkUpdates'), icon: 'refresh' }] }),
    setting('log', 'b', t('settings.about.runLog'), t('settings.about.runLogHint'), { kind: 'buttons', btns: [{ id: 'runlog', label: t('settings.runLog.open'), icon: 'log' }] }),
    caption(t('settings.about.remove'), t('settings.about.removeText')),
    setting('power', 'r', t('settings.about.uninstall'), unHint, { kind: 'buttons', btns: unBtns }, { span: [1, 2, 3], warn: armed }),
  ]
}

// ---------------------------------------------------------------- Saves tab

function winSlash(path: string) {
  return /^[A-Za-z]:/.test(path) ? path.replace(/\//g, '\\') : path
}

function scopeFolderTitle(scope: SavesScope) {
  if (scope === 'session') return t('settings.saves.folder.session')
  if (scope === 'project') return t('settings.saves.folder.project')
  if (scope === 'global') return t('settings.saves.folder.global')
  if (scope === 'custom') return t('settings.saves.folder.custom')
  return t('settings.saves.folder.all')
}

function scopeTile(d: PaneData, scope: SavesScope, scopes: SavesScope[]): Tile {
  const counts = d.scopeCounts ?? {}
  const opts: Opt[] = scopes.map(k => [k, counts[k] !== undefined ? t('settings.saves.placeCount', { place: SCOPE_LABELS[k][0], n: count(counts[k]!) }) : SCOPE_LABELS[k][0]])
  return tile([1, 2, 3], (f, w) => 12 + 18 + 8 + f.segH(w - 24, opts) + 12, (f, x, y, w, h) => {
    f.tile(x, y, w, h)
    const rw = f.text(x + w - 12, y + 24, t('settings.saves.countsPer'), 11.5, 400, f.t.dim, 'end')
    f.text(x + 12, y + 24, t('settings.saves.showFrom'), 10.5, 600, f.t.cap, 'start', w - 24 - rw - 10, false, true)
    f.seg('saves-scope:', x + 12, y + 38, w - 24, opts, scope)
  })
}

function folderTile(d: PaneData, scope: SavesScope, folder: string, isUnreadable: boolean): Tile {
  const folders = d.scopeFolders ?? {}
  const inUse = folders.session ?? d.saveFolder
  const isUsed = folder !== '' && nrm(folder) === nrm(inUse)
  const isOwn = isUsed && !!d.sessionFolder && nrm(d.sessionFolder) === nrm(folder)
  const pick: { id: string; label: string; icon: string } | null = isOwn ? { id: 'reset-folder', label: t('settings.saves.reset'), icon: 'refresh' } : !isUsed && folder !== '' ? { id: `use:${folder}`, label: t('settings.saves.useHere'), icon: 'check' } : null
  // The project folder can be set for every chat in the project (path entry in the prompt box).
  const proj = scope === 'project' ? [{ id: 'project-folder:set', label: d.projectCustom ? t('settings.saves.change') : t('settings.saves.setFolder'), icon: 'folder-open' }, ...(d.projectCustom ? [{ id: 'project-folder:reset', label: t('settings.saves.default'), icon: 'refresh' }] : [])] : []
  const btns = [...(pick ? [pick] : []), ...proj, { id: `copy:${folder}`, label: t('settings.saves.copyPath'), icon: 'copy' }, { id: `folder:${folder}`, label: t('settings.openFolder'), icon: 'folder' }]
  const shown = winSlash(folder || t('settings.saves.noFolder'))
  const geo = (f: Frame, w: number) => {
    const widths = btns.map(b => f.btnW(d.flash?.id === b.id ? d.flash.label : b.label, b.icon))
    const bw = widths.reduce((a, b) => a + b, 0) + 8 * (widths.length - 1)
    const inl = w >= 560
    const pw = inl ? w - 50 - 12 - bw - 16 : w - 62
    // Narrow: the buttons flow onto as many rows as they need.
    let rows = 1
    let rx = 0
    for (const bw1 of widths) {
      if (rx > 0 && rx + bw1 > w - 62) {
        rows++
        rx = 0
      }
      rx += bw1 + 8
    }
    const warnLines = isUnreadable ? wrapText(t('settings.saves.unreadWarn'), 11.5, inl ? pw : w - 62, true) : []
    return { inl, bw, widths, lines: wrapPath(shown, 11, pw), pw, rows, warnLines }
  }
  return tile([1, 2, 2], (f, w) => {
    const g = geo(f, w)
    const base = 44 + g.lines.length * 16 + 4 + g.warnLines.length * 16
    return g.inl ? Math.max(64, base) : base + 8 + g.rows * 36 - 8 + 12
  }, (f, x, y, w, h) => {
    const tk = f.t
    const g = geo(f, w)
    f.tile(x, y, w, h, 12, false, isUnreadable)
    f.chip(x + 12, y + 12, 28, isUnreadable ? 'r' : 'g', isUnreadable ? 'alert' : 'folder')
    const title = scopeFolderTitle(scope)
    const lw = f.text(x + 50, y + 30, title, 12.5, 600)
    if (isUnreadable) f.badge(x + 50 + lw + 8, y + 16, t('settings.saves.cannotRead'), 'r')
    else if (isUsed) f.badge(x + 50 + lw + 8, y + 16, t('settings.saves.inUse'), 'g')
    g.lines.forEach((ln, i) => f.text(x + 50, y + 48 + i * 16, ln, 11, 400, tk.dim, 'start', g.pw, true))
    let yy = y + 48 + (g.lines.length - 1) * 16
    g.warnLines.forEach(ln => {
      yy += 16
      f.text(x + 50, yy + 2, ln, 11.5, 600, tk.warn)
    })
    let bx = g.inl ? x + w - 12 - g.bw : x + 50
    let by = g.inl ? y + 12 : y + h - 12 - g.rows * 36 + 8
    btns.forEach((b, i) => {
      if (!g.inl && bx > x + 50 && bx + g.widths[i]! > x + w - 12) {
        bx = x + 50
        by += 36
      }
      bx += f.button(b.id, bx, by, b.label, 'normal', b.icon) + 8
    })
  })
}

function chartTile(d: PaneData, q: SavesQuery): Tile {
  const geo = (w: number) => {
    const n = w - 24 >= 28 * 28 ? 28 : w - 24 >= 21 * 28 ? 21 : 14
    const days = perDay(filterSaves(d.saves, q, 'day'), d.now, n)
    const lit = q.day ?? days[days.length - 1]!.day
    const litN = days.find(v => v.day === lit)?.n ?? filterSaves(d.saves, { ...q, day: lit }).length
    const right = t('settings.saves.dayCount', { day: dayLabel(lit), saves: t('settings.n.saves', { n: litN }) })
    const title = t('settings.saves.perDay', { n })
    // Narrow: the picked day's count takes its own line under the caption.
    const isTwo = 12 + capsW(title, 10.5) + 10 + textW(right, 11.5, true) > w - 12
    return { n, days, right, title, isTwo }
  }
  return tile([1, 2, 3], (_f, w) => 132 + (geo(w).isTwo ? 18 : 0), (f, x, y, w, h) => {
    const tk = f.t
    const { n, days, right, title, isTwo } = geo(w)
    f.tile(x, y, w, h)
    const dy = isTwo ? 18 : 0
    f.text(x + 12, y + 24, title, 10.5, 600, tk.cap, 'start', undefined, false, true)
    if (isTwo) f.text(x + 12, y + 42, right, 11.5, 600, tk.text)
    else f.text(x + w - 12, y + 24, right, 11.5, 600, tk.text, 'end')
    f.text(x + 12, y + 42 + dy, t('settings.saves.pressDay'), 11.5, 400, tk.dim, 'start', w - 24)
    const top = y + 54 + dy
    const BH = 44
    const bw = (w - 24) / n
    const mx = Math.max(1, ...days.map(v => v.n))
    days.forEach((v, i) => {
      const bx = Math.round(x + 12 + i * bw)
      const ww = Math.max(4, Math.floor(bw) - 3)
      const hh = v.n === 0 ? 2 : Math.max(5, Math.round((v.n / mx) * BH))
      const isOn = q.day === v.day || (q.day === null && i === n - 1)
      f.rect(bx, top + BH - hh, ww, hh, 2, v.n === 0 ? tk.pedge : isOn ? tk.afill : tk.accM)
      if (v.n > 0 || q.day === v.day) f.hit(`saves-day:${v.day}`, bx, top, Math.max(ww, Math.floor(bw)), BH, { x: bx - 1, y: top - 1, w: ww + 2, h: BH + 2, r: 3 })
    })
    f.text(x + 12, top + BH + 18, dayLabel(days[0]!.day, true), 10.5, 400, tk.cap)
    for (let i = 7; i < n - 3; i += 7) f.text(Math.round(x + 12 + i * bw), top + BH + 18, dayLabel(days[i]!.day, true), 10.5, 400, tk.cap)
    f.text(x + w - 12, top + BH + 18, t('settings.saves.today'), 10.5, 400, tk.cap, 'end')
  })
}

function toolbarTile(d: PaneData, q: SavesQuery, per: number): Tile {
  const lv = savesListView(d.saves, q, per)
  const perOpts: Opt[] = PER_PAGES.map(v => [String(v), String(v)])
  const geo = (f: Frame, w: number) => {
    const narrow = w < 420
    const sortOpts: Opt[] = SORTS.map(([k, wide, short]) => [k, narrow ? short : wide])
    const sw = Math.ceil(sortOpts.reduce((n, o) => n + natW(o[1]), 0) + 4)
    const isFindIcon = sw + 8 + f.btnW(t('settings.saves.find'), 'find') > w - 24
    const fw = isFindIcon ? 28 : f.btnW(t('settings.saves.find'), 'find')
    const pw = Math.ceil(perOpts.reduce((n, o) => n + natW(o[1]), 0) + 4)
    const lab = textW(t('settings.saves.perPage'), 11.5) + 8
    const one = sw + 8 + fw + 16 + lab + pw <= w - 24
    // Tags: chips on, then the rest by rank, as many as fit; "+N" pages on.
    const ranked = lv.tags.filter(([tg]) => !q.tags.includes(tg))
    const start = Math.min(Math.max(0, q.tagStart), Math.max(0, ranked.length - 1))
    const x0 = textW(t('settings.saves.tags'), 11.5) + 10
    const chips: { id: string; label: string; count?: number; on: boolean; x: boolean }[] = []
    let cx = x0
    for (const tg of q.tags) {
      const c = lv.tags.find(([r]) => r === tg)?.[1] ?? 0
      const lab2 = tg.length > 18 ? `${tg.slice(0, 17).trimEnd()}…` : tg
      chips.push({ id: `saves-tag:${tg}`, label: lab2, count: c, on: true, x: true })
      cx += f.chipbtnW(lab2, c, true) + 6
    }
    let shownN = 0
    for (const [tg, c] of ranked.slice(start, start + 6)) {
      const lab2 = tg.length > 18 ? `${tg.slice(0, 17).trimEnd()}…` : tg
      const cw = f.chipbtnW(lab2, c) + 6
      if (cx + cw > w - 24 - 44) break
      chips.push({ id: `saves-tag:${tg}`, label: lab2, count: c, on: false, x: false })
      cx += cw
      shownN++
    }
    const rest = ranked.length - start - shownN
    const more = rest > 0 ? { id: `saves-tagmore:${start + Math.max(1, shownN)}`, label: `+${rest}` } : start > 0 ? { id: 'saves-tagmore:0', label: t('settings.saves.top') } : null
    const hasTags = chips.length > 0 || more !== null
    // Active filters: chips, then the match count and Clear; they take a
    // second line when the count does not fit beside the chips.
    const clearW = f.btnW(narrow ? t('settings.saves.clear') : t('settings.saves.clearFilters'), 'x', 'quiet')
    // The find words are the person's own; a very long one is the only text cut here.
    const findWord = q.find ? fit(t('settings.saves.findChip', { words: q.find }), w - 24 - 36, 11.5) : ''
    const matchText = narrow ? t('settings.saves.of', { n: count(lv.matched.length), total: count(lv.total) }) : t('settings.saves.matchOf', { n: lv.matched.length, total: count(lv.total) })
    const fchips: { id: string; label: string; x: number; line: number }[] = []
    let fx = 0
    let fl = 0
    for (const [id, label] of [...(q.day ? [['saves-day-x', t('settings.saves.dayChip', { day: dayLabel(q.day, true) })]] : []), ...(q.find ? [['saves-find-x', findWord]] : [])] as [string, string][]) {
      const cw = f.chipbtnW(label, undefined, true)
      if (fx > 0 && fx + cw > w - 24) {
        fl++
        fx = 0
      }
      fchips.push({ id, label, x: fx, line: fl })
      fx += cw + 6
    }
    // The match count and Clear follow the chips, or take the next line.
    if (fx > 0 && fx + 4 + textW(matchText, 11.5) + 8 + clearW > w - 24) {
      fl++
      fx = 0
    }
    const matchAt = { x: fx, line: fl }
    const filterLines = fl + 1
    return { narrow, sortOpts, sw, isFindIcon, fw, pw, lab, one, chips, more, hasTags, x0, clearW, matchText, fchips, matchAt, filterLines }
  }
  const filterRow = lv.isFiltered
  return tile([1, 2, 3], (f, w) => {
    const g = geo(f, w)
    return 12 + 28 + (g.one ? 0 : 36) + (g.hasTags ? 36 : 0) + (filterRow ? g.filterLines * 36 : 0) + 12
  }, (f, x, y, w, h) => {
    const tk = f.t
    const g = geo(f, w)
    f.tile(x, y, w, h)
    f.seg('saves-sort:', x + 12, y + 12, g.sw, g.sortOpts, q.sort)
    if (g.isFindIcon) f.button('saves-find', x + 12 + g.sw + 8, y + 12, null, 'normal', 'find')
    else f.button('saves-find', x + 12 + g.sw + 8, y + 12, t('settings.saves.find'), 'normal', 'find')
    const py = g.one ? y + 12 : y + 48
    let px: number
    if (!g.one) {
      f.text(x + 12, py + 18.2, t('settings.saves.perPage'), 11.5, 400, tk.dim)
      px = x + 12 + Math.round(g.lab)
    } else {
      px = x + w - 12 - g.pw
      f.text(px - 8, py + 18.2, t('settings.saves.perPage'), 11.5, 400, tk.dim, 'end')
    }
    f.seg('set:savesPerPage:', px, py, g.pw, perOpts, String(per))
    let ty = py + 36
    if (g.hasTags) {
      f.text(x + 12, ty + 18, t('settings.saves.tags'), 11.5, 400, tk.dim)
      let cx = x + 12 + g.x0
      for (const c of g.chips) cx += f.chipbtn(c.id, Math.round(cx), ty, c.label, c.count, c.on, c.x) + 6
      if (g.more) f.chipbtn(g.more.id, Math.round(cx), ty, g.more.label)
      ty += 36
    }
    if (filterRow) {
      // Active filters: day and find as removable chips, the match count, Clear filters.
      for (const c of g.fchips) f.chipbtn(c.id, x + 12 + c.x, ty + c.line * 36, c.label, undefined, true, true)
      const my = ty + g.matchAt.line * 36
      f.text(x + 12 + g.matchAt.x + 4, my + 18, g.matchText, 11.5, 400, tk.dim)
      f.button('saves-clear', x + w - 12 - g.clearW, my, g.narrow ? t('settings.saves.clear') : t('settings.saves.clearFilters'), 'quiet', 'x')
    }
  })
}


function listTile(d: PaneData, q: SavesQuery, per: number, scope: SavesScope): Tile {
  const lv = savesListView(d.saves, q, per)
  const DH = 30
  type Part = { kind: 'day'; day: string } | { kind: 'row'; r: (typeof lv.shown)[number] }
  const parts: Part[] = []
  let lastDay = ''
  for (const r of lv.shown) {
    const k = dayOf(r.mtimeMs)
    if (lv.isByDay && k !== lastDay) parts.push({ kind: 'day', day: k })
    lastDay = k
    parts.push({ kind: 'row', r })
  }
  // Empty: say why and offer the next step.
  type Empty = [string, string, { id: string; label: string; icon: string; kind?: Kind }[]]
  const emptyCard = (title: string, text: string, btns: Empty[2]): Empty => [title, text, btns]
  const emptyOf = (): Empty | null => {
    if (parts.length > 0) return null
    if (d.isSavesUnreadable) return emptyCard(t('settings.saves.emptyUnread'), t('settings.saves.emptyUnreadText'), [{ id: 'saves-retry', label: t('settings.saves.retry'), icon: 'refresh' }, { id: `folder:${(d.scopeFolders ?? {})[scope] ?? d.saveFolder}`, label: t('settings.openFolder'), icon: 'folder', kind: 'quiet' }])
    // No saves at all: filters cannot be the reason, so the empty-folder cards below speak.
    if (lv.isFiltered && lv.total > 0) return emptyCard(t('settings.saves.emptyMatch'), t('settings.saves.emptyMatchText', { n: lv.total }), [{ id: 'saves-clear', label: t('settings.saves.clearFilters'), icon: 'x' }])
    const inProject = (d.scopeCounts ?? {}).project
    if (scope === 'session' && inProject) return emptyCard(t('settings.saves.emptySession'), t('settings.saves.emptySessionTextProject', { n: inProject }), [{ id: 'saves-scope:project', label: t('settings.saves.showProject'), icon: 'folder' }])
    if (scope === 'session') return emptyCard(t('settings.saves.emptySession'), t('settings.saves.emptySessionText'), [])
    return emptyCard(t('settings.saves.emptyHere'), t('settings.saving.lastFirst'), [])
  }
  const empty = emptyOf()
  const geoRow = (f: Frame, w: number, r: (typeof lv.shown)[number]) => {
    const tm = lv.isByDay ? hhmmOf(r.mtimeMs) : t('settings.saves.rowTime', { day: dayLabel(dayOf(r.mtimeMs), true), time: hhmmOf(r.mtimeMs) })
    const tw = textW(tm, 11.5)
    const szw = textW(size(r.bytes), 11)
    // Titles are never cut: they wrap.
    const titleLines = wrapText(r.title, 12.5, w - 24 - tw - 10 - szw - 10, true)
    const armed = d.deleteArmed === r.path
    const armLines = armed ? wrapText(t('settings.saves.delNote'), 11.5, w - 24, true) : []
    return { tm, tw, titleLines, armed, armLines, h: 68 + (titleLines.length - 1) * 16 + (armed ? 6 + armLines.length * 16 : 0) }
  }
  return tile([1, 2, 3], (f, w) => {
    if (empty) return 12 + 28 + 10 + wrapText(empty[1], 11.5, w - 62).length * 16 + (empty[2].length ? 14 + 28 : 0) + 14
    return 6 + parts.reduce((n, p) => n + (p.kind === 'day' ? DH : geoRow(f, w, p.r).h), 0) + 4
  }, (f, x, y, w, h) => {
    const tk = f.t
    f.tile(x, y, w, h)
    if (empty) {
      f.chip(x + 12, y + 12, 28, d.isSavesUnreadable ? 'r' : 'b', d.isSavesUnreadable ? 'alert' : 'inbox')
      f.text(x + 50, y + 30, empty[0], 12.5, 600, undefined, 'start', w - 62)
      const n = f.para(x + 50, y + 48, empty[1], 11.5, w - 62, tk.dim)
      let bx = x + 50
      for (const b of empty[2]) bx += f.button(b.id, bx, y + 48 + (n - 1) * 16 + 14, b.label, b.kind ?? 'normal', b.icon) + 8
      return
    }
    let yy = y + 6
    let first = true
    const wide = d.width >= 640
    for (const p of parts) {
      if (p.kind === 'day') {
        const st = lv.days.get(p.day)
        const cw = f.text(x + 12, yy + 19, dayLabel(p.day), 10.5, 600, tk.cap, 'start', undefined, false, true)
        const sess = st?.sessions ?? []
        const ids = `${sess.slice(0, 3).join(', ')}${sess.length > 3 ? ` +${sess.length - 3}` : ''}`
        const saves = st ? t('settings.n.saves', { n: st.n }) : ''
        const rest = !st ? '' : sess.length > 0 ? t('settings.saves.dayRestSess', { m: sess.length, saves, size: size(st.bytes), ids }) : t('settings.saves.dayRest', { saves, size: size(st.bytes) })
        f.text(x + 12 + cw + 10, yy + 19, rest, 11, 400, tk.dim, 'start', w - 36 - cw - 10)
        yy += DH
        first = true
        continue
      }
      const r = p.r
      const g = geoRow(f, w, r)
      if (!first) f.line(x + 12, yy + 0.5, x + w - 12, yy + 0.5)
      first = false
      f.text(x + 12, yy + 22, g.tm, 11.5, 400, tk.dim)
      f.text(x + w - 12, yy + 22, size(r.bytes), 11, 400, tk.cap, 'end')
      g.titleLines.forEach((ln, i) => f.text(x + 12 + g.tw + 10, yy + 22 + i * 16, ln, 12.5, 600))
      // Line 2: session, tags; Open, Copy path, Copy continue, Share, Delete in fixed slots.
      const openW = f.btnW(t('settings.saves.open'), 'external')
      const delW = f.btnW(t('settings.saves.confirm'), 'trash', 'warn')
      const actW = openW + 4 + 28 + 4 + 28 + 4 + 28 + 4 + delW
      const ax = x + w - 12 - actW
      const ay = yy + 32 + (g.titleLines.length - 1) * 16
      let sx = x + 12
      const sess = (r as { session?: string }).session
      if (sess) sx += f.text(sx, ay + 18, sess, 11, 400, tk.cap, 'start', undefined, true) + 10
      const tags = tagsShown(r)
      const max = wide ? 3 : 2
      let more = 0
      for (let i = 0; i < tags.length; i++) {
        const tg = tags[i]!.length > 18 ? `${tags[i]!.slice(0, 17).trimEnd()}…` : tags[i]!
        const cw = f.badgeW(tg)
        if (i >= max || sx + cw > ax - 8) {
          more = tags.length - i
          break
        }
        f.badge(sx, ay + 4, tg, 'o')
        sx += cw + 5
      }
      if (more && sx + 30 < ax - 8) f.badge(sx, ay + 4, `+${more}`, 'b')
      let bx = ax
      bx += f.button(`open:${r.path}`, bx, ay, t('settings.saves.open'), 'quiet', 'external', openW) + 4
      bx += f.button(`copy:${r.path}`, bx, ay, null, 'quiet', 'copy') + 4
      bx += f.button(`cont:${r.path}`, bx, ay, null, 'quiet', 'chat') + 4
      bx += f.button(`share:${r.path}`, bx, ay, null, 'quiet', 'send') + 4
      if (g.armed) {
        f.button(`del:${r.path}`, bx, ay, t('settings.saves.confirm'), 'warn', 'trash', delW)
        g.armLines.forEach((ln, i) => f.text(x + 12, ay + 46 + i * 16, ln, 11.5, 600, tk.warn))
      } else f.button(`del:${r.path}`, bx + delW - 28, ay, null, 'quiet', 'trash')
      yy += g.h
    }
  })
}

function pagerRow(prefix: string, summary: string, page: number, pages: number): Tile {
  const slots = (f: Frame) => (f.w < 560 ? 5 : 7)
  const isTwo = (f: Frame, w: number) => pages > 1 && textW(summary, 11.5) + 12 > w - f.pagerW(page, pages, slots(f))
  return tile([1, 2, 3], (f, w) => (isTwo(f, w) ? 28 + 8 + 20 : 28), (f, x, y, w) => {
    if (pages > 1) f.pager(prefix, x + w, y, page, pages, slots(f))
    if (summary) f.text(x + 2, isTwo(f, w) ? y + 28 + 8 + 14 : y + 18.2, summary, 11.5, 400, f.t.dim)
  })
}

function pageSaves(d: PaneData): Item[] {
  const q = d.savesQuery ?? SAVES_QUERY
  const per = d.savesPerPage ?? 5
  const scope = d.savesScope ?? q.scope
  const folders = d.scopeFolders ?? {}
  const counts = d.scopeCounts ?? {}
  const scopes = SCOPE_ORDER.filter(k => k === 'all' || k === 'session' || k === 'project' || k === 'global' || folders[k] !== undefined)
  const lv = savesListView(d.saves, q, per)
  const bytes = d.saves.reduce((n, r) => n + r.bytes, 0)
  const newest = d.saves.reduce((m, r) => Math.max(m, r.mtimeMs), 0)
  const oldest = d.saves.reduce((m, r) => Math.min(m, r.mtimeMs), Number.POSITIVE_INFINITY)
  const newestW = new Date(newest).toDateString() === new Date(d.now).toDateString() ? hhmm(newest) : dayLabel(dayOf(newest), true)
  const some = { n: d.saves.length, size: size(bytes), newest: newestW }
  let headLine = d.saves.length === 0
    ? (scope === 'all' ? t('settings.saves.none.all') : scope === 'session' ? t('settings.saves.none.session') : scope === 'global' ? t('settings.saves.none.global') : scope === 'custom' ? t('settings.saves.none.custom') : t('settings.saves.none.project'))
    : (scope === 'all' ? t('settings.saves.some.all', some) : scope === 'session' ? t('settings.saves.some.session', some) : scope === 'global' ? t('settings.saves.some.global', some) : scope === 'custom' ? t('settings.saves.some.custom', some) : t('settings.saves.some.project', some))
  let dot: Dot = d.saves.length === 0 ? 'cap' : 'ok'
  if (scope === 'session' && d.saves.length === 0 && counts.project !== undefined) headLine = t('settings.saves.none.sessionProject', { n: count(counts.project) })
  if (d.isSavesUnreadable) {
    headLine = t('settings.saves.unreadable')
    dot = 'warn'
  }
  const items: Item[] = [
    hero('folder', 'g', t('settings.saves.title'), '', headLine, null, dot),
    scopeTile(d, scope, scopes),
  ]
  if (scope === 'all') {
    const projects = new Set(d.saves.map(r => r.project).filter(Boolean)).size
    items.push(info('grid', 'g', t('settings.saves.folder.all'), t('settings.saves.every'), t('settings.saves.across', { n: projects })))
  } else items.push(folderTile(d, scope, folders[scope] ?? d.saveFolder, d.isSavesUnreadable === true))
  if (d.saves.length > 0 && !d.isSavesUnreadable) {
    const isToday = new Date(newest).toDateString() === new Date(d.now).toDateString()
    const dayW = (ms: number) => bareDay(dayOf(ms))
    const oldestW = dayW(oldest)
    items.push(live(t('settings.saves.here'), count(d.saves.length), size(bytes), isToday ? t('settings.saves.rangeToday', { time: hhmm(newest), oldest: oldestW }) : t('settings.saves.range', { time: hhmm(newest), day: dayW(newest), oldest: oldestW }), { only: [3], span: [1, 1, 1] }))
  }
  if (!d.isSavesUnreadable) items.push(chartTile(d, q))
  if (d.saves.length > 0 && !d.isSavesUnreadable) items.push(toolbarTile(d, q, per))
  items.push(listTile(d, q, per, scope))
  if (lv.matched.length > 0) items.push(pagerRow('saves-page:', t('settings.pager.range', { from: count(lv.from + 1), to: count(lv.from + lv.shown.length), total: count(lv.matched.length) }), lv.page, lv.pages))
  return items
}

// ---------------------------------------------------------------- Session tab

const KTINT: Record<SessionKind, Tint> = { here: 'b', new: 'a', clear: 'b', first: 'o', restored: 'g' }
// An archive item's badge by its kind id: the tint and the shown word.
function arcChip(kind: string): [Tint, string] {
  if (kind === 'done') return ['g', t('settings.sess.badge.done')]
  if (kind === 'superseded') return ['o', t('settings.sess.badge.superseded')]
  if (kind === 'lifted') return ['b', t('settings.sess.badge.lifted')]
  if (kind === 'question') return ['a', t('settings.sess.badge.question')]
  return ['o', t('settings.sess.badge.other')]
}
const arcKinds = (): [string, string][] => [['done', t('settings.sess.kind.done')], ['superseded', t('settings.sess.kind.superseded')], ['lifted', t('settings.sess.kind.lifted')], ['question', t('settings.sess.kind.question')]]

type SessData = NonNullable<PaneData['session']>

function sessionCard(d: PaneData, v: SessData): Tile {
  const acts: { id: string; label: string; icon: string; kind: Kind }[] = [
    { id: 'sess-open-save', label: t('settings.sess.openSave'), icon: 'external', kind: 'normal' },
    ...(v.hasNote ? [{ id: 'sess-open-note', label: t('settings.sess.note'), icon: 'log', kind: 'normal' as Kind }] : []),
    { id: 'sess-copy', label: t('settings.saves.copyPath'), icon: 'copy', kind: 'quiet' },
  ]
  const sub = v.continues ? t('settings.sess.continues', { id: v.id8, from: v.continues }) : v.sessions > 1 ? t('settings.sess.inWork', { n: v.sessions }) : t('settings.sess.one')
  const geo = (f: Frame, w: number) => {
    const idw = monoW(v.id8, 11.5)
    const title = wrapText(v.title, 13, w - 24 - idw - 40, true)
    const subL = wrapText(sub, 11.5, w - 24)
    const now = v.now ? wrapText(t('settings.sess.now', { text: v.now }), 11.5, w - 24) : []
    let rows = 1
    let bx = 12
    for (const a of acts) {
      const bw = f.btnW(d.flash?.id === a.id ? d.flash.label : a.label, a.icon, a.kind)
      if (bx > 12 && bx + bw > w - 12) {
        rows++
        bx = 12
      }
      bx += bw + 8
    }
    return { title, subL, now, rows }
  }
  return tile([1, 2, 2], (f, w) => {
    const g = geo(f, w)
    return 12 + 16 + (g.title.length - 1) * 17 + 20 * g.subL.length + 8 + g.now.length * 16 + 10 + g.rows * 36 + 6
  }, (f, x, y, w, h) => {
    const tk = f.t
    const g = geo(f, w)
    f.tile(x, y, w, h)
    g.title.forEach((ln, i) => f.text(x + 12, y + 28 + i * 17, ln, 13, 600))
    f.text(x + w - 12 - 32, y + 28, v.id8, 11.5, 400, tk.dim, 'end', undefined, true)
    f.button('sess-copy-id', x + w - 12 - 28, y + 10, null, 'quiet', 'copy')
    let yy = y + 28 + (g.title.length - 1) * 17
    g.subL.forEach(ln => {
      yy += 20
      f.text(x + 12, yy, ln, 11.5, 400, v.continues ? tk.text : tk.dim)
    })
    yy += 24
    g.now.forEach((ln, i) => f.text(x + 12, yy + i * 16, ln, 11.5, 400, tk.text))
    let bx = x + 12
    let by = yy + Math.max(0, g.now.length - 1) * 16 + (g.now.length ? 14 : -10)
    for (const a of acts) {
      const bw = f.btnW(d.flash?.id === a.id ? d.flash.label : a.label, a.icon, a.kind)
      if (bx > x + 12 && bx + bw > x + w - 12) {
        bx = x + 12
        by += 36
      }
      f.button(a.id, bx, by, a.label, a.kind, a.icon)
      bx += bw + 8
    }
  })
}

function sessionsTile(d: PaneData, v: SessData, q: SessionQuery): Tile {
  const SR = 52
  const order = orderSessions(v.infos ?? [], q.order)
  const ordOpts: Opt[] = [['newest', t('settings.sess.newest')], ['oldest', t('settings.sess.oldest')]]
  const copyAll = t('settings.sess.copyAll')
  const sessCap = t('settings.sess.sessions')
  const geo = (f: Frame, w: number) => {
    const aw = f.btnW(d.flash?.id === 'sess-copyall' ? d.flash.label : copyAll, 'copy', 'quiet')
    const ow = Math.ceil(ordOpts.reduce((n, o) => n + natW(o[1]), 0) + 4)
    const capW = capsW(sessCap, 10.5)
    // Narrow: the caption takes its own line above the controls.
    const isCapAbove = capW > w - 24 - aw - ow - 24
    const narrow = w < 440
    // The title follows the dates on one line when it fits; else it takes
    // its own lines under them (titles are never cut).
    const rows = order.map(si => {
      const rng = rangeOf(si, d.now, narrow)
      const beside = wrapText(si.title, 12, w - 40 - textW(rng, 11.5) - 10)
      const isBelow = beside.length > 1
      const title = isBelow ? wrapText(si.title, 12, w - 40) : beside
      return { si, rng, title, isBelow, h: SR + (isBelow ? title.length * 16 : 0) }
    })
    const note = wrapText(t('settings.sess.noteSessions'), 11, w - 24)
    return { aw, ow, isCapAbove, rows, note, narrow }
  }
  return tile([1, 2, 3], (f, w) => {
    const g = geo(f, w)
    return 12 + 28 + (g.isCapAbove ? 26 : 0) + 10 + g.rows.reduce((n, r) => n + r.h, 0) + 8 + g.note.length * 15 + 10
  }, (f, x, y, w, h) => {
    const tk = f.t
    const g = geo(f, w)
    f.tile(x, y, w, h)
    let cy = y + 12
    if (g.isCapAbove) {
      f.text(x + 12, y + 24, sessCap, 10.5, 600, tk.cap, 'start', w - 24, false, true)
      cy += 26
    }
    f.button('sess-copyall', x + w - 12 - g.aw, cy, copyAll, 'quiet', 'copy')
    f.seg('sess-order:', Math.floor(x + w - 12 - g.aw - 8 - g.ow), cy, g.ow, ordOpts, q.order)
    if (!g.isCapAbove) f.text(x + 12, y + 30, sessCap, 10.5, 600, tk.cap, 'start', w - 24 - g.aw - g.ow - 24, false, true)
    let yy = cy + 38
    g.rows.forEach(({ si, rng, title, isBelow, h: rh }, i) => {
      if (i) f.line(x + 12, yy + 0.5, x + w - 12, yy + 0.5)
      if (q.pick === si.id8) f.rect(x + 4, yy + 3, w - 8, rh - 6, 8, tk.asoft)
      f.add(`<circle cx="${x + 17}" cy="${yy + 19}" r="4.5" fill="${laneColor(f.s.p.scheme, si.lane)}"></circle>`)
      const iw = f.text(x + 28, yy + 23, si.id8, 11.5, 600, undefined, 'start', undefined, true)
      f.button(`sess-copyid:${si.id8}`, x + 28 + iw + 4, yy + 6, null, 'quiet', 'copy')
      const snw = f.text(x + w - 12, yy + 23, t('settings.n.snaps', { n: si.snaps }), 11.5, 400, tk.dim, 'end')
      const kl = kindLabel(si.kind, g.narrow)
      const kw = f.badge(x + w - 12 - snw - 10, yy + 9, kl, KTINT[si.kind] ?? 'o', 20, 'end')
      f.text(x + 28, yy + 42, rng, 11.5, 400, tk.dim)
      if (isBelow) title.forEach((ln, k) => f.text(x + 28, yy + 58 + k * 16, ln, 12, 400, tk.text))
      else title.forEach((ln, k) => f.text(x + 28 + textW(rng, 11.5) + 10, yy + 42 + k * 16, ln, 12, 400, tk.text))
      const hx = x + 28 + iw + 36
      const hw = w - 12 - snw - kw - 20 - (28 + iw + 36)
      if (hw >= 8) f.hit(`sess-pick:${si.id8}`, hx, yy + 4, hw, Math.max(28, rh - 8), { x: x + 4, y: yy + 3, w: w - 8, h: rh - 6, r: 8 })
      yy += rh
    })
    g.note.forEach((ln, i) => f.text(x + 12, yy + 18 + i * 15, ln, 11, 400, tk.cap))
  })
}

function stat(id: string, icon: string, cap: string, n: number, text: string, sel: boolean): Tile {
  // A narrow tile puts its caption under the icon, never cut.
  const isCapBelow = (w: number) => capsW(cap, 10.5) > w - 44
  return tile([1, 1, 1], (_f, w) => 52 + (isCapBelow(w) ? 20 : 0) + wrapText(text, 11, w - 24).length * 15 + 10, (f, x, y, w, h) => {
    const tk = f.t
    const dy = isCapBelow(w) ? 20 : 0
    f.tile(x, y, w, h, 12, sel)
    f.icon(icon, x + 12, y + 12, 14, sel ? tk.atext : tk.dim)
    if (dy) f.text(x + 12, y + 44, cap, 10.5, 600, sel ? tk.atext : tk.cap, 'start', undefined, false, true)
    else f.text(x + 32, y + 24, cap, 10.5, 600, sel ? tk.atext : tk.cap, 'start', undefined, false, true)
    f.text(x + 12, y + 48 + dy, String(n), 18, 600, tk.text)
    f.para(x + 12, y + 66 + dy, text, 11, w - 24, tk.dim, 15)
    f.hit(id, x, y, w, h, { x, y, w, h, r: 12 })
  })
}

function filterTile(prefix: string, opts: Opt[], sel: string, pick: string | null, pickLane: number): Tile {
  return tile([1, 2, 3], (f, w) => f.segH(w, opts) + (pick ? 36 : 0), (f, x, y, w) => {
    const nat = Math.ceil(opts.reduce((n, o) => n + natW(o[1]), 0) + 4)
    const sw = nat > w ? w : nat
    f.seg(prefix, x, y, sw, opts, sel)
    if (pick) {
      const yy = y + f.segH(sw, opts) + 8
      const pw = f.chipbtn('sess-unpick', x, yy, t('settings.sess.pickChip', { id: pick }), undefined, true, true)
      f.add(`<circle cx="${x + pw + 12}" cy="${yy + 14}" r="4.5" fill="${laneColor(f.s.p.scheme, pickLane)}"></circle>`)
      f.text(x + pw + 22, yy + 18, t('settings.sess.onlyThis'), 11.5, 400, f.t.dim, 'start', w - pw - 26)
    }
  })
}

function footerOf(f: Frame, x: number, yy: number, w: number, prefix: string, summary: string, page: number, pages: number) {
  const slots = w < 560 ? 5 : 7
  f.line(x + 12, yy + 0.5, x + w - 12, yy + 0.5)
  if (pages > 1) f.pager(prefix, x + w - 12, yy + 7, page, pages, slots)
  const isTwo = pages > 1 && textW(summary, 11.5) + 24 > w - 24 - f.pagerW(page, pages, slots)
  if (summary) f.text(x + 12, isTwo ? yy + 7 + 28 + 8 + 14 : yy + 7 + 18.2, summary, 11.5, 400, f.t.dim)
}
const footH = (f: Frame, w: number, summary: string, page: number, pages: number) => (pages > 1 && textW(summary, 11.5) + 24 > w - 24 - f.pagerW(page, pages, w < 560 ? 5 : 7) ? 8 + 1 + 6 + 28 + 8 + 20 + 10 : 8 + 1 + 6 + 28 + 10)

function timelineTile(d: PaneData, events: TimeEvent[], q: SessionQuery, laneOf: (id8: string) => number): Tile {
  const tv = timelineView(events, q)
  const DH = 30
  type Part = { kind: 'day'; day: string } | { kind: 'ev'; e: TimeEvent }
  const parts: Part[] = []
  let last = ''
  for (const e of tv.shown) {
    const k = dayOf(e.at)
    if (k !== last) parts.push({ kind: 'day', day: k })
    last = k
    parts.push({ kind: 'ev', e })
  }
  const summary = tv.matched.length === 0 ? '' : t('settings.sess.events', { from: count(tv.from + 1), to: count(tv.from + tv.shown.length), total: count(tv.matched.length) })
  const emptyText = q.tl === 'hops' ? t('settings.sess.noHops') : t('settings.sess.noEvents')
  // The reason words come from the save (English data); the hop is an id worded by hopLabel.
  const reasonOf = (e: TimeEvent) => (e.reason ? e.reason.replace(/^an? /, '') : t('settings.sess.reasonDefault'))
  const howOf = (e: TimeEvent) => hopLabel(e.hop)
  const hopLine = (e: TimeEvent) => t('settings.sess.hopLine', { time: hhmmOf(e.at), how: howOf(e) })
  const hopIds = (e: TimeEvent) => t('settings.sess.hopIds', { from: String(e.from), to: String(e.to) })
  // A hop's ids take a second line when they do not fit beside its words.
  const isHopTwo = (e: TimeEvent, w: number) => 36 + textW(hopLine(e), 12, true) + 10 + monoW(hopIds(e), 11.5) > w - 44
  const geo = (f: Frame, w: number) => {
    const bw = Math.max(0, ...parts.filter(p => p.kind === 'ev' && p.e.kind === 'snap').map(p => f.badgeW(reasonOf((p as { e: TimeEvent }).e))))
    return parts.map(p => {
      if (p.kind === 'day') return { p, lines: [] as string[], tx: 0, h: DH }
      if (p.e.kind === 'hop') return { p, lines: [] as string[], tx: 0, h: isHopTwo(p.e, w) ? 52 : 36 }
      const tx = 12 + 12 + monoW(hhmmOf(p.e.at), 11.5) + 8 + bw + 8
      const lines = wrapText(p.e.text ? t('settings.sess.nowThen', { text: p.e.text }) : t('settings.sess.snapshot'), 11.5, w - tx - 12 - 26)
      return { p, lines, tx, h: Math.max(32, 12 + lines.length * 16 + 4) }
    })
  }
  return tile([1, 2, 3], (f, w) => (parts.length === 0 ? 12 + wrapText(emptyText, 11.5, w - 24).length * 16 + 12 : 6 + geo(f, w).reduce((n, r) => n + r.h, 0)) + footH(f, w, summary, tv.page, tv.pages), (f, x, y, w, h) => {
    const tk = f.t
    f.tile(x, y, w, h)
    let yy = y + 6
    if (parts.length === 0) yy = y + 12 + f.para(x + 12, y + 24, emptyText, 11.5, w - 24, tk.dim) * 16
    for (const r of geo(f, w)) {
      const p = r.p
      if (p.kind === 'day') {
        const st = tv.days.get(p.day)
        const cw = f.text(x + 12, yy + 19, dayLabel(p.day), 10.5, 600, tk.cap, 'start', undefined, false, true)
        f.text(x + 12 + cw + 10, yy + 19, st ? t('settings.sess.dayStats', { events: t('settings.n.events', { n: st.n }), sessions: t('settings.n.sessions', { n: st.sessions.length }) }) : '', 11, 400, tk.dim, 'start', w - 36 - cw - 10)
      } else if (p.e.kind === 'hop') {
        const e = p.e
        const isNew = /new/i.test(e.hop ?? '')
        const [bg, fg] = tk.tint[isNew ? 'a' : 'b']
        const two = isHopTwo(e, w)
        f.rect(x + 8, yy + 2, w - 16, two ? 48 : 32, 8, bg)
        f.icon('chat-plus', x + 16, yy + 11, 14, fg)
        const hw = f.text(x + 36, yy + 22, hopLine(e), 12, 600, fg)
        if (two) f.text(x + 36, yy + 39, hopIds(e), 11.5, 400, fg, 'start', undefined, true)
        else f.text(x + 36 + hw + 10, yy + 22, hopIds(e), 11.5, 400, fg, 'start', undefined, true)
        f.button(`sess-hopcopy:${e.from}:${e.to}`, x + w - 12 - 28, yy + 4, null, 'quiet', 'copy')
      } else {
        const e = p.e
        f.rect(x + 12, yy + 4, 3, r.h - 8, 1.5, laneColor(f.s.p.scheme, laneOf(e.session)))
        const tw = f.text(x + 24, yy + 21, hhmmOf(e.at), 11.5, 400, tk.dim, 'start', undefined, true)
        const reason = reasonOf(e)
        // The tint reads the save's own reason word (data), never the shown default.
        const raw = e.reason ?? ''
        f.badge(x + 24 + tw + 8, yy + 7, reason, /compact/i.test(raw) ? 'g' : /clear|session|hop/i.test(raw) ? 'b' : 'o')
        r.lines.forEach((ln, i) => f.text(x + r.tx, yy + 21 + i * 16, ln, 11.5, 400, e.text ? tk.text : tk.dim))
        if (e.path) {
          f.icon('external', x + w - 12 - 18, yy + 9, 14, tk.dim)
          f.hit(`sess-row:${e.path}`, x + 8, yy + 2, w - 16, Math.max(28, r.h - 4), { x: x + 6, y: yy + 2, w: w - 12, h: r.h - 4, r: 8 })
        }
      }
      yy += r.h
    }
    footerOf(f, x, yy, w, 'sess-page:', summary, tv.page, tv.pages)
  })
}

function archiveTile(items: ArchiveItem[], q: SessionQuery): Tile {
  const av = archiveView(items, q)
  const summary = av.matched.length === 0 ? '' : t('settings.pager.range', { from: count(av.from + 1), to: count(av.from + av.shown.length), total: count(av.matched.length) })
  const emptyText = t('settings.sess.noArchive')
  const rows = (f: Frame, w: number) => {
    const out: { kind: 'day' | 'it'; day?: string; it?: ArchiveItem; lines: string[]; h: number }[] = []
    let last = '?'
    for (const it of av.shown) {
      if (it.day !== last) out.push({ kind: 'day', day: it.day, lines: [], h: 30 })
      last = it.day
      const [, label] = arcChip(it.kind)
      const ls = wrapText(it.text, 11.5, w - 24 - f.badgeW(label) - 10)
      out.push({ kind: 'it', it, lines: ls, h: 12 + ls.length * 16 + 4 })
    }
    return out
  }
  return tile([1, 2, 3], (f, w) => (av.shown.length === 0 ? 12 + wrapText(emptyText, 11.5, w - 24).length * 16 + 12 : 6 + rows(f, w).reduce((n, r) => n + r.h, 0)) + footH(f, w, summary, av.page, av.pages), (f, x, y, w, h) => {
    const tk = f.t
    f.tile(x, y, w, h)
    let yy = y + 6
    if (av.shown.length === 0) yy = y + 12 + f.para(x + 12, y + 24, emptyText, 11.5, w - 24, tk.dim) * 16
    for (const r of rows(f, w)) {
      if (r.kind === 'day') f.text(x + 12, yy + 19, r.day ? dayLabel(r.day) : t('settings.sess.undated'), 10.5, 600, tk.cap, 'start', undefined, false, true)
      else {
        const [tint, label] = arcChip(r.it!.kind)
        const bw = f.badge(x + 12, yy + 6, label, tint)
        r.lines.forEach((ln, i) => f.text(x + 12 + bw + 10, yy + 20 + i * 16, ln, 11.5, 400, tk.text))
      }
      yy += r.h
    }
    footerOf(f, x, yy, w, 'sess-page:', summary, av.page, av.pages)
  })
}

function droppedTile(d: PaneData, items: DroppedItem[]): Tile {
  const rows = (f: Frame, w: number) => {
    const bw = f.btnW(t('settings.sess.bringBack'), 'undo')
    const cw = f.badgeW(t('settings.sess.droppedBadge'))
    return items.map((it, i) => {
      const ls = wrapText(it.text, 11.5, w - 24 - cw - 10 - bw - 12)
      return { it, i, ls, h: Math.max(44, 14 + ls.length * 16 + 6) }
    })
  }
  return tile([1, 2, 3], (f, w) => {
    const rs = rows(f, w)
    const body = rs.length === 0 ? 12 + 16 + 12 : 6 + rs.reduce((n, r) => n + r.h, 0)
    return body + 8 + 1 + 8 + wrapText(t('settings.sess.noteDropped'), 11.5, w - 24).length * 16 + 10
  }, (f, x, y, w, h) => {
    const tk = f.t
    f.tile(x, y, w, h)
    const rs = rows(f, w)
    let yy = y + 6
    if (rs.length === 0) {
      f.text(x + 12, y + 24, t('settings.sess.noDropped'), 11.5, 400, tk.dim)
      yy = y + 12 + 16 + 6
    }
    const bring = t('settings.sess.bringBack')
    const dropped = t('settings.sess.droppedBadge')
    const bw = f.btnW(bring, 'undo')
    rs.forEach(r => {
      if (r.i) f.line(x + 12, yy + 0.5, x + w - 12, yy + 0.5)
      f.badge(x + 12, yy + 10, dropped, 'r')
      r.ls.forEach((ln, j) => f.text(x + 12 + f.badgeW(dropped) + 10, yy + 24 + j * 16, ln, 11.5, 400, tk.text))
      f.button(`sess-bring:${r.i}`, x + w - 12 - bw, yy + 8, bring, 'quiet', 'undo', bw)
      yy += r.h
    })
    yy += 8
    f.line(x + 12, yy + 0.5, x + w - 12, yy + 0.5)
    f.para(x + 12, yy + 22, t('settings.sess.noteDropped'), 11.5, w - 24, tk.dim)
  })
}

function pageSession(d: PaneData): Item[] {
  const v = d.session
  const intro = t('settings.sess.intro')
  if (!v || !v.hasSave) {
    return [
      // "No save yet" is said once, by the card below.
      hero('clock', 'b', t('settings.sess.title'), intro, '', null, 'cap'),
      setting('save', 'b', t('settings.sess.noSave'), t('settings.sess.noSaveHint'), { kind: 'buttons', btns: [{ id: 'go-tab:Saving', label: t('settings.sess.savingSettings'), icon: 'right' }] }, { span: [1, 2, 3] }),
    ]
  }
  const q = d.sessQuery ?? SESSION_QUERY
  const infos = v.infos ?? []
  const events = v.events ?? []
  const archive = v.archive ?? []
  const dropped = v.dropped ?? []
  const laneOf = (id8: string) => infos.find(x => x.id8 === id8)?.lane ?? 0
  const snaps = events.filter(e => e.kind === 'snap').length
  const hops = events.filter(e => e.kind === 'hop').length
  const nSess = Math.max(v.sessions, infos.length, 1)
  const items: Item[] = [
    hero('clock', 'b', t('settings.sess.title'), intro, t('settings.sess.status', { sessions: t('settings.n.sessions', { n: nSess }), snaps: t('settings.n.snapshots', { n: snaps }), hops: t('settings.n.hops', { n: hops }) }), null),
    sessionCard(d, v),
    setting('refresh', 'b', t('settings.sess.review'), t('settings.sess.reviewHint'), { kind: 'buttons', btns: [{ id: 'sess-review', label: t('settings.sess.reviewBtn'), icon: 'refresh', kind: 'primary' }] }, { span: [1, 2, 1], inline: false }),
    sessionsTile(d, v, q),
    { kind: 'strip', tiles: [
      stat('sess-sub:timeline', 'history', t('settings.sess.timeline'), events.length, t('settings.sess.timelineText'), q.sub === 'timeline'),
      stat('sess-sub:archive', 'archive', t('settings.sess.archive'), archive.length, t('settings.sess.archiveText'), q.sub === 'archive'),
      stat('sess-sub:dropped', 'ban', t('settings.sess.dropped'), dropped.length, t('settings.sess.droppedText'), q.sub === 'dropped'),
    ] },
  ]
  if (q.sub === 'timeline') items.push(filterTile('sess-tl:', [['all', t('settings.sess.all')], ['snaps', t('settings.sess.snapshots')], ['hops', t('settings.sess.hops')]], q.tl, q.pick, laneOf(q.pick ?? '')), timelineTile(d, events, q, laneOf))
  else if (q.sub === 'archive') {
    const cnt = (k: string) => archive.filter(a => a.kind === k && (q.pick === null || a.session === q.pick)).length
    items.push(filterTile('sess-arc:', [['all', t('settings.sess.all')], ...arcKinds().map(([k, lab]): Opt => [k, t('settings.sess.kindCount', { kind: lab, n: count(cnt(k)) })])], q.arc, q.pick, laneOf(q.pick ?? '')), archiveTile(archive, q))
  } else items.push(droppedTile(d, dropped))
  return items
}

// ---------------------------------------------------------------- the page

// History: the session's timeline and the saves list behind one switch.
export const historyOpts = (): Opt[] => [['session', t('settings.hist.session')], ['saves', t('settings.hist.saves')]]
function historySwitch(view: string): Tile {
  return tile([1, 2, 3], (f, w) => f.segH(Math.min(w - 24, 320), historyOpts()) + 24, (f, x, y, w, h) => {
    f.tile(x, y, w, h)
    f.seg('history:', x + 12, y + 12, Math.min(w - 24, 320), historyOpts(), view)
  })
}

function pageHistory(d: PaneData): Item[] {
  const view = d.historyView ?? (d.tab === TAB_ID.Saves ? 'saves' : 'session')
  // Share and Settle open as dock views from here (and from the drawer).
  const ways = setting('send', 'b', t('settings.hist.ways'), t('settings.hist.waysHint'), { kind: 'buttons', btns: [{ id: 'dock:export', label: t('settings.hist.share'), icon: 'send' }, { id: 'dock:settle', label: t('settings.hist.settle'), icon: 'scale' }] }, { span: [1, 2, 3] })
  // At the top, under the switch: at the bottom of a long list it fell under the dock's scroll edge.
  return [historySwitch(view), ways, ...(view === 'saves' ? pageSaves(d) : pageSession(d))]
}

const PAGES: Record<string, (d: PaneData) => Item[]> = { Saving: pageSaving, Continue: pageContinue, History: pageHistory, Cost: pageCost, Judge: pageJudge, Look: pageLook, About: pageAbout, Lyt: pageLyt, YounndAI: pageYai }

// The hero's soft accent glow (one gradient for the whole picture).
export function addGlow(f: Frame) {
  f.add(`<defs><radialGradient id="sp-glow" cx="0" cy="0" r="1" gradientUnits="objectBoundingBox"><stop offset="0" stop-color="${f.t.afill}" stop-opacity="${f.t.glow}"></stop><stop offset="1" stop-color="${f.t.afill}" stop-opacity="0"></stop></radialGradient></defs>`)
}

export function paneScene(d: PaneData) {
  const s = new Scene(d.width, 0, palette(d.scheme), d.opts.motion !== 'off')
  s.brand = d.brand ?? {}
  const f = new Frame(s, d)
  const tab = tabOf(d.tab)
  addGlow(f)
  railEnd = 0
  let y = shell(f, tab)
  y = Math.max(layout(f, y, PAGES[tab]!(d)), railEnd)
  // One spare row under the last tile: the desktop dock can scroll a few px short of the end.
  s.h = Math.ceil((y - GAP + 8) / 20) * 20 + 20
  return s
}

// A copy says it copied only when isCopied confirmed it.
export function tipFor(id: string | null, deleteArmed?: string | null, flash?: { id: string; label: string; kind?: string } | null, isNarrow = false) {
  if (!id) return ''
  // The copy confirmed (pane.tsx copyWith): by the flash's kind, never its words.
  const isCopied = flash?.id === id && flash.kind === 'done'
  if (id.startsWith('sess-copyid:')) return isCopied ? t('settings.tip.copiedId', { id: id.slice(12) }) : t('settings.tip.copyId')
  if (id === 'sess-copy-id') return isCopied ? t('settings.tip.copiedSessionId') : t('settings.tip.copyId')
  if (id.startsWith('sess-hopcopy:')) return isCopied ? t('settings.tip.copiedId', { id: id.split(':')[2] ?? '' }) : t('settings.tip.copyNewId')
  if (id.startsWith('sess-row:')) return t('settings.tip.openSnapshot')
  if (id.startsWith('sess-pick:')) return t('settings.tip.onlySession')
  if (id.startsWith('saves-day:')) return t('settings.tip.onlyDay', { day: dayLabel(id.slice(10)) })
  if (id === 'saves-find' && isNarrow) return t('settings.tip.find')
  if (id.startsWith('open:') && isNarrow) return t('settings.tip.openSave')
  if (id === 'jev-key:configure') return t('settings.tip.jevConfigure')
  if (id === 'project-folder:set') return t('settings.tip.projectSet')
  if (id === 'project-folder:reset') return t('settings.tip.projectReset')
  if (id.startsWith('folder:')) return t('settings.tip.openFolder')
  if (id.startsWith('copy:')) return isCopied ? t('settings.tip.copiedPath') : t('settings.tip.copyPath')
  if (id.startsWith('cont:')) return isCopied ? t('settings.tip.copiedCont') : t('settings.tip.copyCont')
  if (id.startsWith('share:')) return t('settings.tip.share')
  if (id.startsWith('del:')) return deleteArmed === id.slice(4) ? t('settings.tip.deleteArmed') : t('settings.tip.delete')
  if (id === 'toggle-paused' || id === 'toggle-paused-word') return t('settings.tip.paused')
  if (id === 'cache:warm') return t('settings.tip.warm')
  if (id === 'cache:save') return t('settings.tip.save')
  return paneTip(id) ?? tipByPrefix(id)
}

// Every other control's tooltip, by id, then by its family.
function paneTip(id: string): string | undefined {
  switch (id) {
    case 'jev-key:get': return t('settings.tip.jevGet')
    case 'about:doctor': return t('settings.tip.doctor')
    case 'about:setup': return t('settings.tip.setup')
    case 'about:back': return t('settings.tip.back')
    case 'dock:export': return t('settings.tip.export')
    case 'dock:settle': return t('settings.tip.settle')
    case 'doc-run': return t('settings.tip.docRun')
    case 'doc-no': return t('settings.tip.docNo')
    case 'history:session': return t('settings.tip.histSession')
    case 'history:saves': return t('settings.tip.histSaves')
    case 'toggle:motion': return t('settings.tip.motion')
    case 'set:motion:on': return t('settings.tip.motionOn')
    case 'set:motion:off': return t('settings.tip.motionOff')
    case 'toggle:bandArt': return t('settings.tip.art')
    case 'madeby-h':
    case 'madeby': return 'allemaar.com'
    case 'github': return t('settings.tip.github')
    case 'bug': return t('settings.tip.bug')
    case 'updates': return t('settings.tip.updates')
    case 'runlog': return t('settings.tip.runlog')
    case 'uninstall': return t('settings.tip.uninstall')
    case 'cancel': return t('settings.tip.cancel')
    case 'undo': return t('settings.tip.undo')
    case 'folder': return t('settings.tip.folder')
    case 'toggle-paused-on': return t('settings.tip.turnOn')
    case 'sess-review': return t('settings.tip.review')
  }
  return undefined
}

function fieldTip(field: string) {
  switch (field) {
    case 'bankMode': return t('settings.tip.field.bankMode')
    case 'autoBankAt': return t('settings.tip.field.autoBankAt')
    case 'saveModel': return t('settings.tip.field.saveModel')
    case 'keepWarm': return t('settings.tip.field.keepWarm')
    case 'compactModel': return t('settings.tip.field.compactModel')
    case 'continueBy': return t('settings.tip.field.continueBy')
    case 'hopContinue': return t('settings.tip.field.hopContinue')
    case 'judge': return t('settings.tip.field.judge')
    case 'effortMode': return t('settings.tip.field.effortMode')
    case 'routeMode': return t('settings.tip.field.routeMode')
    case 'appearance': return t('settings.tip.field.appearance')
    case 'bandDetail': return t('settings.tip.field.bandDetail')
    case 'bandVerdict': return t('settings.tip.field.bandVerdict')
    case 'bandUncommitted': return t('settings.tip.field.bandUncommitted')
    case 'savesPerPage': return t('settings.tip.field.savesPerPage')
  }
  return t('settings.tip.field.other')
}

function tipByPrefix(id: string) {
  // Navigation tabs and rail entries carry no tooltip.
  if (id.startsWith('tab:')) return ''
  // The brand pages: a link shows where it goes; a copy says what it copies.
  if (id.startsWith('link:')) return brandTip(id)
  if (id === 'brand-copy:lyt-prompt') return t('settings.tip.copyPrompt')
  if (id.startsWith('brand-copy:')) return t('settings.tip.copyCmd')
  if (id.startsWith('go-tab:')) return t('settings.tip.openTab', { page: tabLabel(id.slice(7)) })
  if (id.startsWith('set:')) {
    const [, field = '', v = ''] = id.split(':')
    // A language cell's tip names the language only: the hint above the
    // grid already says what Auto does.
    if (field === 'language') return langSeg().options.find(o => o[0] === v)?.[1] ?? v
    const lab = segOf(field)?.options.find(o => o[0] === v)?.[1] ?? v
    // A field tip that is a sentence ends in a stop; drop it before the colon.
    return t('settings.tip.set', { what: fieldTip(field).replace(/[.。．]+$/u, ''), value: lab })
  }
  if (id.startsWith('toggle:')) return t('settings.tip.toggle')
  if (id.startsWith('doc-fix:')) return t('settings.tip.docFix')
  if (id.startsWith('doc-yes:')) return t('settings.tip.docYes')
  if (id.startsWith('open:')) return t('settings.tip.open')
  if (id.startsWith('use:')) return t('settings.tip.use')
  if (id.startsWith('saves-')) return t('settings.tip.saves')
  if (id.startsWith('sess-')) return t('settings.tip.sess')
  return ''
}

// The caption under the ring's minutes stays inside the ring: full words, then
// the short form, then a smaller size; none of them fitting leaves the number alone.
// The ring's inside is 31 px across from the centre; the caption's lowest edge
// sits 21 px below it, so the chord there is the room.
export const RING_CAPTION_W = Math.floor(2 * Math.sqrt(31 * 31 - 21 * 21) - 4)
export function ringCaption(forms: string[]): { text: string; size: number } | null {
  // A plural with no short form steps down to a smaller caption before it is
  // dropped; English always fits at 10.5.
  for (const size of [10.5, 9, 8, 7.5]) for (const text of forms) if (textW(text, size) <= RING_CAPTION_W) return { text, size }
  return null
}
