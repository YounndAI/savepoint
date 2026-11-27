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

// The Menu views as pictures. Each view is a pure function of plain data
// (and the previous picture's data) to a Scene. Loops only for busy and due;
// one-shot motion stays off because the desktop restarts it on redraw.
// Region ids are the ones menuPress() handles, plus `set:<field>:<value>`,
// `toggle:<field>`, `note-write`, `toggle-paused`, `hide-band`, `undo`,
// `notesfile`, `notes-newer`, `notes-older`.

import { cacheHueOf, threadArtBody, type ThreadKind } from './art'
import { CHOICES, RECOMMENDED, topicOf, whyText, type ChoiceId, type Conflict } from './settle'
import { hideTip, PARTS, type PartId } from './export'
import { CELL, fit, palette, ROW, Scene, textW, wrapLines } from './svg-kit'
import { clock as hhmm, count, date, decimal, percent, snapshot, t, tr, ts, type MessageRef } from './i18n/index'
import { isDoneFlash, isSameFlash, type FlashKind } from './flash'
import { keptWarmShort, keptWarmWords } from './state'
// Rebuilt on each call, so a language switch reaches the next draw.
export const SCOPES_OF = (): [string, string][] => [['project', t('drawer.scope.project')], ['all', t('drawer.scope.all')]]
export const NOTES_PER_PAGE = 3

export type MenuOpts = { bankMode: string; autoBankAt: number; saveModel: string; keepWarm: string; compactModel: string; motion: string; hopContinue?: string; continueBy?: string; effortMode?: string; routeMode?: string; judge?: string; language?: string; usagePrompt?: string }
export type MenuSave = { path: string; title: string; mtimeMs: number; bytes: number; project: string; tags?: string[] }
export type MenuNote = { stamp: string; text: string; line: string }
export type MenuData = {
  view: string
  opts: MenuOpts
  flash: { id: string; label: string; kind?: FlashKind; msg?: MessageRef } | null
  applied: string | null
  saves: { rows: MenuSave[]; count: number; bytes: number; page: number; pages: number; scope: 'project' | 'all'; isUnreadable?: boolean } | null
  notes: MenuNote[] | null
  notesPage?: number
  width: number // px
  scheme: 'dark' | 'light'
  stateTag: string
  stateKey?: string // the band's state (save-due breathes on Save now)
  version: string
  now: number
  isNoteWriting?: boolean // the prompt box holds "/save-note " for a new note
  undo?: { kind: 'setting' | 'note'; label: string; at?: number } | null
  logo?: string // the brand logo for this scheme (assets/brand), when found
  isPaused?: boolean // the automatic work is switched off (footer or drawer)
  armSecs?: number // the press-twice window, in seconds (model.ts HOP_ARM_MS)
  cache?: MenuCache | null // the cache clock; null or absent: not known yet
  isCompact?: boolean // the short-window drawer
  conflicts?: number // open [conflict] questions in the current save
  settle?: SettleView | null
  exportView?: ExportView | null
  isDock?: boolean // drawn in the settings dock (Export and Settle live there)
}

// The Settle card's data (settle.ts state).
export type SettleView = { list: Conflict[]; index: number; pick: ChoiceId; flash: string | null; isLoaded: boolean; isExample?: boolean }
// The Export card's data (export.ts state, built).
export type ExportView = { on: Record<PartId, boolean>; isHiding: boolean; summary: string; title: string; preview: string[]; hidden: PartId[]; foot: string; flash: { id: string; label: string; kind?: FlashKind } | null; isEmpty: boolean; which?: string | null }

// The cache clock (model.ts CacheView): whole minutes, never money.
export type MenuCache = { temp: 'warm' | 'cooling' | 'cold' | null; left: number | null; ttl: number | null; isWarming: boolean; coolsAt: number | null; isForkable: boolean; lastReplyAt?: number | null; isShortChat?: boolean }

// The band rim's colour (art.ts CACHE_HUE), never the accent; unknown is the
// quiet text colour.
export function cacheHue(temp: MenuCache['temp'], scheme: 'dark' | 'light', p: { t3: string }) {
  return temp === null ? p.t3 : cacheHueOf(temp, scheme)
}

// 0 to 1.
export function cacheShare(c: MenuCache | null | undefined) {
  if (!c || c.left === null || c.left <= 0) return 0
  return Math.min(1, c.left / (c.ttl ?? 3_600_000))
}

// The arc is a path: a dashed, rotated circle does not draw in image mode on
// desktop. `breath` is the cooling loop's style attribute, or '' for still.
export function ringSvg(cx: number, cy: number, r: number, sw: number, c: MenuCache | null | undefined, color: string, track: string, breath: string | null = null) {
  const out: string[] = []
  const temp = c?.temp ?? null
  const trackColor = temp === 'cold' ? color : track
  out.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${trackColor}" stroke-width="${sw}"${temp === null ? ' stroke-dasharray="3 3"' : ''}${temp === 'cold' ? ' opacity="0.55"' : ''}></circle>`)
  const share = cacheShare(c)
  if (share >= 0.999) out.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${color}" stroke-width="${sw}"></circle>`)
  else if (share > 0) {
    const a = share * 2 * Math.PI
    const ex = (cx + r * Math.sin(a)).toFixed(2)
    const ey = (cy - r * Math.cos(a)).toFixed(2)
    out.push(`<path d="M${cx} ${cy - r} A${r} ${r} 0 ${a > Math.PI ? 1 : 0} 1 ${ex} ${ey}" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round"></path>`)
  }
  if (temp === 'cooling' && breath !== null) out.push(`<circle cx="${cx}" cy="${cy}" r="${r + sw + 1.5}" fill="none" stroke="${color}" stroke-width="1.2"${breath || ' opacity="0.6"'}></circle>`)
  return out.join('')
}

// Whole minutes left, at least 1.
export function cacheMins(c: MenuCache) {
  const m = Math.max(1, Math.ceil((c.left ?? 0) / 60_000))
  return m
}

// Must match save.ts: it reads the cache with 2 min or more left and a chat
// that is not short; a short chat, or a colder or unknown cache, goes to the
// save model.
export type SaveHintId = 'writes' | 'warm' | 'haiku' | 'sonnet'
export function saveHintId(c: MenuCache | null | undefined, saveModel: string): SaveHintId {
  if (!c || c.temp === null) return 'writes'
  if (c.isForkable && !c.isShortChat) return 'warm'
  return saveModel === 'haiku' ? 'haiku' : 'sonnet'
}
export function saveHint(c: MenuCache | null | undefined, saveModel: string) {
  const id = saveHintId(c, saveModel)
  if (id === 'writes') return t('drawer.saveHint.writes')
  if (id === 'warm') return t('drawer.saveHint.warm')
  return t('drawer.saveHint.by', { model: id === 'haiku' ? HAIKU : SONNET })
}

// Model and product names stay as they are in every language.
const HAIKU = 'Haiku'
const SONNET = 'Sonnet'
const JEV = 'Jev'
type SegDef = { label: string; hint: string; options: [string, string][]; isNumber?: boolean; tint: 'b' | 'g' | 'a' | 'r'; icon: string }
// A setting's words are read when drawn (getters), so a live language switch
// reaches every surface that reads segOf: the drawer, the dock, onboarding.
function seg(label: () => string, hint: () => string, options: () => [string, string][], o: { isNumber?: boolean; tint: SegDef['tint']; icon: string }): SegDef {
  const d = { get label() { return label() }, get hint() { return hint() }, get options() { return options() }, tint: o.tint, icon: o.icon } as SegDef
  if (o.isNumber) d.isNumber = true
  return d
}
const onOff = (): [string, string][] => [['on', t('settings.on')], ['off', t('settings.off')]]
const pcts = (...ns: number[]): [string, string][] => ns.map(n => [String(n), percent(n)])
const nums = (...ns: number[]): [string, string][] => ns.map(n => [String(n), count(n)])
const shows = (...ids: ('always' | 'needed' | 'hidden')[]): [string, string][] => ids.map(id => [id, id === 'always' ? t('opt.show.always') : id === 'needed' ? t('opt.show.needed') : t('opt.show.hidden')])

export const SEGMENTS: Record<string, SegDef> = {
  bankMode: seg(() => t('opt.bankMode.label'), () => t('opt.bankMode.hint'), () => [['remind', t('opt.bankMode.remind')], ['auto', t('opt.bankMode.auto')], ['auto-compact', t('opt.bankMode.autoCompact')], ['off', t('settings.off')]], { tint: 'b', icon: 'save' }),
  savesPerPage: seg(() => t('opt.savesPerPage.label'), () => t('opt.savesPerPage.hint'), () => nums(5, 10, 20, 50), { isNumber: true, tint: 'g', icon: 'folder' }),
  autoBankAt: seg(() => t('opt.autoBankAt.label'), () => t('opt.autoBankAt.hint'), () => pcts(60, 70, 75, 80, 90), { isNumber: true, tint: 'b', icon: 'gauge' }),
  saveModel: seg(() => t('opt.saveModel.label'), () => t('opt.saveModel.hint'), () => [['sonnet', SONNET], ['haiku', HAIKU]], { tint: 'b', icon: 'bot' }),
  keepWarm: seg(() => t('opt.keepWarm.label'), () => t('opt.keepWarm.hint'), () => [['off', t('settings.off')], ['1h', t('opt.keepWarm.1h')], ['3h', t('opt.keepWarm.3h')], ['8h', t('opt.keepWarm.8h')], ['24h', t('opt.keepWarm.24h')], ['inf', t('opt.keepWarm.inf')]], { tint: 'a', icon: 'flame' }),
  continueBy: seg(() => t('opt.continueBy.label'), () => t('opt.continueBy.hint'), () => [['clear', t('opt.continueBy.clear')], ['compact', t('opt.continueBy.compact')]], { tint: 'g', icon: 'refresh' }),
  hopContinue: seg(() => t('opt.hopContinue.label'), () => t('opt.hopContinue.hint'), () => [['auto', t('opt.hopContinue.auto')], ['wait', t('opt.hopContinue.wait')]], { tint: 'g', icon: 'chat' }),
  compactModel: seg(() => t('opt.compactModel.label'), () => t('opt.compactModel.hint'), () => [['same', t('opt.compactModel.same')], ['sonnet', SONNET], ['haiku', HAIKU]], { tint: 'b', icon: 'cpu' }),
  effortMode: seg(() => t('opt.effortMode.label'), () => t('opt.effortMode.hint'), () => [['off', t('settings.off')], ['auto', t('opt.effortMode.auto')]], { tint: 'b', icon: 'gauge' }),
  routeMode: seg(() => t('opt.routeMode.label'), () => t('opt.routeMode.hint'), () => [['off', t('settings.off')], ['haiku', HAIKU]], { tint: 'b', icon: 'bot' }),
  judge: seg(() => t('opt.judge.label'), () => t('opt.judge.hint'), () => [['haiku', HAIKU], ['jev', JEV]], { tint: 'b', icon: 'scale' }),
  usagePrompt: seg(() => t('opt.usagePrompt.label'), () => t('opt.usagePrompt.hint'), onOff, { tint: 'b', icon: 'alert' }),
  motion: seg(() => t('opt.motion.label'), () => t('opt.motion.hint'), onOff, { tint: 'a', icon: 'wand' }),
}

// segOf is the one lookup for apply, toggle and Undo.
export type BandOpts = { bandDetail?: string; bandVerdict?: string; bandUncommitted?: string; bandArt?: string; appearance?: string }
type Seg = (typeof SEGMENTS)[string]
export const BAND_SEGMENTS: Record<string, Seg> = {
  bandDetail: seg(() => t('opt.bandDetail.label'), () => t('opt.bandDetail.hint'), () => shows('always', 'needed', 'hidden'), { tint: 'a', icon: 'sliders' }),
  bandVerdict: seg(() => t('opt.bandVerdict.label'), () => t('opt.bandVerdict.hint'), () => shows('always', 'needed', 'hidden'), { tint: 'b', icon: 'scale' }),
  bandUncommitted: seg(() => t('opt.bandUncommitted.label'), () => t('opt.bandUncommitted.hint'), () => shows('needed', 'hidden'), { tint: 'g', icon: 'log' }),
  bandArt: seg(() => t('opt.bandArt.label'), () => t('opt.bandArt.hint'), onOff, { tint: 'a', icon: 'palette' }),
  appearance: seg(() => t('opt.appearance.label'), () => t('opt.appearance.hint'), () => [['auto', t('opt.appearance.auto')], ['dark', t('opt.appearance.dark')], ['light', t('opt.appearance.light')]], { tint: 'a', icon: 'sun' }),
}
export function segOf(field: string): Seg | undefined {
  return BAND_SEGMENTS[field] ?? SEGMENTS[field]
}
// Tooltips, each from longest to shortest: the first that fits is shown.
// A full wording and its short form, once when they are the same.
const both = (full: string, short: string) => (full === short ? [full] : [full, short])
// Getters: each read gives the shown language's words.
export const DRAWER_TIPS: Record<string, string[]> = {
  get save() { return [t('drawer.tip.save')] },
  get note() { return both(t('drawer.tip.note'), ts('drawer.tip.note')) },
  get hop() { return both(t('drawer.tip.hop'), ts('drawer.tip.hop')) },
  get 'hop-wait'() { return both(t('drawer.tip.hopWait'), ts('drawer.tip.hopWait')) },
  get 'hop-compact'() { return both(t('drawer.tip.hopCompact'), ts('drawer.tip.hopCompact')) },
  get 'hop-compact-wait'() { return both(t('drawer.tip.hopCompactWait'), ts('drawer.tip.hopCompactWait')) },
  get newsession() { return both(t('drawer.tip.newsession'), ts('drawer.tip.newsession')) },
  get saves() { return [t('drawer.tip.saves')] },
  get all() { return both(t('drawer.tip.all'), ts('drawer.tip.all')) },
  get settings() { return both(t('drawer.tip.settings'), ts('drawer.tip.settings')) },
  get 'toggle-paused'() { return both(t('drawer.tip.pause'), ts('drawer.tip.pause')) },
  get 'toggle-paused-off'() { return [t('drawer.tip.resume')] },
  get 'hide-band'() { return [t('drawer.tip.hideBand')] },
  get github() { return [t('drawer.tip.github')] },
  get madeby() { return both(t('drawer.tip.madeby'), ts('drawer.tip.madeby')) },
  get open() { return [t('drawer.tip.open')] },
  get folder() { return [t('drawer.tip.folder')] },
  get notesfile() { return [t('drawer.tip.notesfile')] },
  get 'note-write'() { return [t('drawer.tip.noteWrite')] },
  get newer() { return [t('drawer.tip.newer')] },
  get older() { return [t('drawer.tip.older')] },
  get 'notes-newer'() { return [t('drawer.tip.notesNewer')] },
  get 'notes-older'() { return [t('drawer.tip.notesOlder')] },
  get remove() { return [t('drawer.tip.remove')] },
  get back() { return [t('drawer.tip.back')] },
  get settle() { return both(t('drawer.tip.settle'), ts('drawer.tip.settle')) },
  get export() { return both(t('drawer.tip.export'), ts('drawer.tip.export')) },
  get 'settle-ask'() { return both(t('drawer.tip.settleAsk'), ts('drawer.tip.settleAsk')) },
  get 'settle-record'() { return both(t('drawer.tip.settleRecord'), ts('drawer.tip.settleRecord')) },
  get 'settle-record-words'() { return both(t('drawer.tip.settleRecordWords'), ts('drawer.tip.settleRecordWords')) },
  get 'settle-later'() { return both(t('drawer.tip.settleLater'), ts('drawer.tip.settleLater')) },
  get 'settle-example'() { return both(t('drawer.tip.settleExample'), ts('drawer.tip.settleExample')) },
  get 'export-hide'() { return [hideTip(), t('drawer.tip.exportHide')] },
  get 'export-copy'() { return [t('drawer.tip.exportCopy')] },
  get 'export-file'() { return both(t('drawer.tip.exportFile'), ts('drawer.tip.exportFile')) },
}

// Pure: the tooltip for a control, the longest that fits `maxW` px, or ''.
// `saveHint`: the live line's id for Save now (saveHintId), added when it fits.
export function drawerTip(id: string | null, o: { continueBy?: string; hopContinue?: string; isPaused?: boolean; saveHint?: string }, maxW: number) {
  if (!id) return ''
  if (id === 'save' && o.saveHint) {
    const full = o.saveHint === 'writes' ? t('drawer.tip.saveWith.writes') : o.saveHint === 'warm' ? t('drawer.tip.saveWith.warm') : t('drawer.tip.saveWith.by', { model: o.saveHint === 'haiku' ? HAIKU : SONNET })
    if (textW(full, 11.5) + 16 <= maxW) return full
  }
  const key = id === 'hop'
    ? `hop${o.continueBy === 'compact' ? '-compact' : ''}${o.hopContinue === 'wait' ? '-wait' : ''}`
    : id === 'toggle-paused' && o.isPaused === true ? 'toggle-paused-off'
    : id.startsWith('open:') ? 'open'
    : id.startsWith('remove:') ? 'remove' : id
  const dyn = id.startsWith('settle-pick:') ? CHOICES.find(c => c.id === id.slice(12))?.tip : id.startsWith('export-part:') ? PARTS.find(x => x.id === id.slice(12))?.tip : undefined
  if (dyn !== undefined) return textW(dyn, 11.5) + 16 <= maxW ? dyn : fit(dyn, maxW - 16, 11.5)
  const list = Object.hasOwn(DRAWER_TIPS, key) ? DRAWER_TIPS[key]! : []
  return list.find(t => textW(t, 11.5) + 16 <= maxW) ?? ''
}

export function when(ms: number, now: number) {
  const m = Math.floor(Math.max(0, now - ms) / 60_000)
  if (m < 1) return t('drawer.when.now')
  if (m < 60) return t('drawer.when.minutes', { n: m })
  const hours = Math.floor(m / 60)
  if (hours < 24) return t('drawer.when.hours', { n: hours })
  const days = Math.floor(hours / 24)
  if (days < 7) return t('drawer.when.days', { n: days })
  // English keeps its ISO day; other languages their own short date.
  return isEnglish() ? new Date(ms).toISOString().slice(0, 10) : date(ms, { year: 'numeric', month: 'short', day: 'numeric' })
}

export function size(n: number) {
  return n >= 1_048_576 ? t('drawer.size.mb', { n: decimal(n / 1_048_576, 1) }) : t('drawer.size.kb', { n: count(Math.max(1, Math.round(n / 1024))) })
}

const up20 = (px: number) => Math.ceil(px / ROW) * ROW
const sectionOf = (view: string) => (view.startsWith('setup:') ? 'setup' : view === 'all' ? 'saves' : view)

function scene(d: MenuData, h: number, prev: MenuData | null) {
  const s = new Scene(d.width, h, palette(d.scheme), d.opts.motion !== 'off')
  s.isEnter = prev === null || sectionOf(prev.view) !== sectionOf(d.view)
  return s
}

// ---- The drawer ----
// Fixed text is never cut: a line that does not fit takes a shorter wording
// or wraps; only a save title too long for a whole tile is cut.

// A drawer card lets the band's state tint show through (cardA, cardEA).
const glassAttrs = (s: Scene) => ` fill-opacity="${s.p.cardA}" stroke-opacity="${s.p.cardEA}"`

function box(s: Scene, x: number, y: number, w: number, h: number, r = 12, fill?: string, isGlass = false) {
  s.parts.push(`<rect x="${x + 0.5}" y="${y + 0.5}" width="${w - 1}" height="${h - 1}" rx="${r}" fill="${fill ?? s.p.pan}" stroke="${fill ? 'none' : s.p.panE}"${isGlass ? glassAttrs(s) : ''}></rect>`)
}

// Text placed by its baseline.
function at(s: Scene, x: number, base: number, str: string, o: { size?: number; bold?: boolean; color?: string; anchor?: 'start' | 'middle' | 'end'; caps?: boolean; maxW?: number; slot?: number; isButton?: boolean } = {}) {
  const size = o.size ?? 12
  return s.text(x, base - 10 - size * 0.36, 20, str, o)
}

// The first wording that fits `maxW` px, else the last one whole. A caller
// whose line must not run into the switch or icon beside it passes the same
// room as the text's maxW, so a language whose shortest wording is still too
// long is cut there with an ellipsis (callers that wrap, and lines English
// already fills, do not).
export function firstFit(options: string[], maxW: number, size = 11.5, bold = false) {
  return options.find(t => textW(t, size, bold) <= maxW) ?? options[options.length - 1] ?? ''
}

// At most `max` lines; the last is cut with an ellipsis only past that cap.
export function wrapTo(text: string, maxW: number, size = 12, bold = false, max = Infinity) {
  const lines = wrapLines(text, bold ? maxW / 1.06 : maxW, size)
  if (lines.length <= max) return lines
  const kept = lines.slice(0, max)
  // Every dropped line joins the last one, so a cut always shows its ellipsis.
  kept[max - 1] = fit(`${kept[max - 1]} ${lines.slice(max).join(' ')}`, maxW, size, bold)
  return kept
}

// English keeps its fixed short names; other languages take Intl's.
const isEnglish = () => snapshot().tag === 'en'
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
// The day and month ("23 Nov"); a whole Intl date in other languages.
export function dayMonth(ms: number) {
  const a = new Date(ms)
  return isEnglish() ? `${a.getDate()} ${MONTHS[a.getMonth()]}` : date(ms, { day: 'numeric', month: 'short' })
}
// 14:49 today, the weekday this week, else the day and month.
export function clock(ms: number, now: number) {
  const a = new Date(ms)
  const b = new Date(now)
  if (a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()) return hhmm(ms)
  const days = (now - ms) / 86_400_000
  if (days >= 0 && days < 6) return isEnglish() ? DAYS[a.getDay()]! : date(ms, { weekday: 'short' })
  return dayMonth(ms)
}

// Settings says only the cache and keep warm; the save point and the paused
// state belong to the Automatic saving card.
// The keep-warm facts, one phrase each, shared by the drawer and the Requests page.
export function coolsWords(c: MenuCache | null | undefined): string | null {
  if (!c || c.temp === null) return null
  return c.temp === 'cold' ? t('drawer.cold') : t('drawer.coolsIn', { n: cacheMins(c) })
}
// The keep-warm span sentences live in state.ts (the band says them too).
export { keptWarmShort, keptWarmWords }

function autoWords(d: MenuData): { line: string; word: string } {
  const o = d.opts
  // English shows the save point as set (75.5 stays 75.5%); others round.
  const pct = isEnglish() ? `${o.autoBankAt}%` : percent(o.autoBankAt)
  if (d.isPaused === true) return { line: t('drawer.paused.line'), word: t('drawer.paused') }
  if (o.bankMode === 'remind') return { line: t('drawer.auto.remind', { pct }), word: ts('drawer.auto.remind', { pct }) }
  if (o.bankMode === 'off' && o.keepWarm === 'off') return { line: t('drawer.auto.byHand'), word: ts('drawer.auto.byHand') }
  if (o.bankMode === 'off') return { line: t('drawer.auto.off'), word: ts('drawer.auto.off') }
  if (o.bankMode === 'auto-compact') return { line: t('drawer.auto.compact', { pct }), word: ts('drawer.auto.compact', { pct }) }
  return { line: t('drawer.auto.save', { pct }), word: ts('drawer.auto.save', { pct }) }
}

type Act = { id: string; icon: string; label: string; short: string }
function drawerActs(d: MenuData): Act[] {
  const isCompact = d.opts.continueBy === 'compact'
  return [
    { id: 'save', icon: 'save', label: t('action.saveNow'), short: t('action.saveNow') },
    { id: 'note', icon: 'note', label: t('drawer.act.note'), short: t('drawer.act.note') },
    isCompact
      ? { id: 'hop', icon: 'restore', label: t('drawer.act.compact'), short: ts('drawer.act.compact') }
      : { id: 'hop', icon: 'restore', label: t('drawer.act.clear'), short: ts('drawer.act.clear') },
    { id: 'newsession', icon: 'chat-plus', label: t('drawer.act.newsession'), short: t('drawer.act.newsession') },
  ]
}

type ActLook = { kind: 'primary' | 'plain' | 'busy' | 'ok' | 'armed' | 'note'; label: string | null; short?: string }
function actLook(d: MenuData, a: Act): ActLook {
  const fl = d.flash?.id === a.id ? d.flash : null
  if (fl === null) return { kind: a.id === 'save' ? 'primary' : 'plain', label: null }
  // By the flash's kind, never its words.
  const f = fl.label
  // The flash's own short form, for the narrow tiles.
  const short = fl.msg ? tr(fl.msg, true) : f
  if (fl.kind === 'armed') return { kind: 'armed', label: f, short }
  if (isDoneFlash(fl)) return { kind: 'ok', label: f, short }
  if (fl.kind === 'pending') return { kind: 'busy', label: f, short }
  return { kind: 'note', label: f, short }
}

function actInk(s: Scene, k: ActLook['kind'], isSave: boolean) {
  const p = s.p
  if (k === 'primary' || (k === 'busy' && isSave)) return { fill: p.accF, edge: '', ink: p.onAcc, label: p.onAcc, hint: p.onAcc, hintOp: 0.8, shadow: true }
  if (k === 'ok') return { fill: p.tint.g[0], edge: '', ink: p.ok, label: p.ok, hint: p.t3, hintOp: 1, shadow: false }
  if (k === 'armed') return { fill: p.warnBg, edge: '', ink: p.warn, label: p.warn, hint: p.warn, hintOp: 1, shadow: false }
  if (k === 'note' || k === 'busy') return { fill: p.ctl, edge: p.ctlE, ink: p.t1, label: p.t1, hint: p.t3, hintOp: 1, shadow: false }
  return { fill: 'none', edge: '', ink: p.t2, label: p.t1, hint: p.t3, hintOp: 1, shadow: false }
}

function actGlyph(s: Scene, d: MenuData, prev: MenuData | null, a: Act, k: ActLook['kind'], x: number, y: number, color: string) {
  if (k === 'busy') return s.spinner(x, y, 16, color)
  if (k === 'ok') {
    const isNew = !(prev?.flash?.id === a.id && isSameFlash(prev.flash, d.flash))
    return s.check(x, y, 16, color, isNew)
  }
  s.icon(a.icon, x, y, 16, color)
}

// Save due: a soft amber breath around Save now (the one loop that asks).
function dueBreath(s: Scene, x: number, y: number, w: number, h: number, r: number) {
  const breath = s.loop('0%,100%{opacity:0.15}50%{opacity:0.8}', 2400)
  s.parts.push(`<rect x="${x - 3}" y="${y - 3}" width="${w + 6}" height="${h + 6}" rx="${r + 2}" fill="none" stroke="${s.p.tint.a[1]}" stroke-width="1.5"${breath || ' opacity="0.6"'}></rect>`)
}

function actSurface(s: Scene, x: number, y: number, w: number, h: number, r: number, ink: ReturnType<typeof actInk>, isCard = false) {
  if (ink.fill === 'none') return
  const glass = isCard && ink.fill === s.p.ctl ? glassAttrs(s) : ''
  s.parts.push(`<rect x="${x + (ink.edge ? 0.5 : 0)}" y="${y + (ink.edge ? 0.5 : 0)}" width="${w - (ink.edge ? 1 : 0)}" height="${h - (ink.edge ? 1 : 0)}" rx="${r}" fill="${ink.fill}"${ink.edge ? ` stroke="${ink.edge}"` : ''}${glass}${ink.shadow ? ' filter="url(#sh)"' : ''}></rect>`)
}

function hintText(s: Scene, x: number, base: number, str: string, ink: ReturnType<typeof actInk>, anchor: 'start' | 'end' = 'start', slot?: number) {
  if (ink.hintOp < 1) s.parts.push(`<g opacity="${ink.hintOp}">`)
  at(s, x, base, str, { size: 11.5, color: ink.hint, anchor, ...(slot === undefined ? {} : { slot }) })
  if (ink.hintOp < 1) s.parts.push('</g>')
}

// Wide drawer columns: actions | Settings and the switch | saves.
const SET_W = 192
const SAVES_W = 185
const GAP = 8
const LABEL_X = 34 // label start inside an action row
// A long continue label takes its short form before the drawer gives up its
// wide layout.
function wideFit(d: MenuData, w: number) {
  const acts = drawerActs(d)
  const colA = w - SET_W - SAVES_W - GAP * 2
  // The wide rows draw only their label; the armed row draws "Press again to
  // confirm" and its window at the row's right end.
  const armW = LABEL_X + textW(t('drawer.armed'), 12, true) + 16 + textW(t('drawer.armWithin', { secs: d.armSecs ?? 20 }), 11.5) + 8
  const fits = (labels: string[]) => {
    const labelW = Math.max(...labels.map(l => textW(l, 12, true)), textW(t('drawer.act.clear'), 12, true))
    // row = 8 inset + the widest content + 8 inset
    return { isWide: colA >= 8 + Math.max(LABEL_X + labelW + 10, armW) + 8, hintX: LABEL_X + Math.ceil(labelW) + 16 }
  }
  const full = fits(acts.map(a => a.label))
  if (full.isWide) return { ...full, colA, isShortHop: false }
  return { ...fits(acts.map(a => (a.id === 'hop' ? a.short : a.label))), colA, isShortHop: true }
}

// Exported for tests: the narrowest picture width that keeps three columns.
export function wideCutoff(d: MenuData) {
  for (let w = 300; w < 2000; w++) if (wideFit({ ...d, width: w - 2 * CARDS_SIDE_INSET }, w - 2 * CARDS_SIDE_INSET).isWide) return w
  return Infinity
}

// 8 rows; the compact drawer (short windows) packs the same tiles into 7.
export const DRAWER_H = 160
export const DRAWER_H_COMPACT = 140
// Without a top gap the desktop draws the drawer flush under the row's text.
export const DRAWER_TOP = 6
// The band frame insets the picture about 8 px at the sides and 13 px below,
// so the cards sit flush at the bottom and 5 px in at the sides: about 13 px
// on all three. The top gap takes what is left.
export const CARDS_SIDE_INSET = 5
export const drawerTopFor = (d: MenuData, contentH: number) => (d.isCompact ? DRAWER_H_COMPACT : DRAWER_H) - contentH
const geom = (d: MenuData) => d.isCompact
  ? { pitch: 28, row: 24, narrowH: 36, narrowGap: 6, sumH: 44 }
  : { pitch: 32, row: 28, narrowH: 40, narrowGap: 8, sumH: 48 }

export function drawerScene(d: MenuData, prev: MenuData | null) {
  const I = CARDS_SIDE_INSET
  // Lay the cards out on the inner width, then shift them, their click
  // regions and their hover boxes in by the side inset.
  const di = { ...d, width: d.width - 2 * I }
  const s = scene(di, d.isCompact ? DRAWER_H_COMPACT : DRAWER_H, prev)
  const f = wideFit(di, di.width)
  if (f.isWide) drawerWide(s, di, prev, f.colA, f.hintX, f.isShortHop)
  else drawerNarrow(s, di, prev)
  s.w = d.width
  s.parts = [`<g transform="translate(${I} 0)">`, ...s.parts, '</g>']
  for (const r of s.regions) r.x += I
  for (const v of Object.values(s.vis)) v.x += I
  return s
}

function drawerWide(s: Scene, d: MenuData, prev: MenuData | null, colA: number, hintX: number, isShortHop: boolean) {
  const p = s.p
  const W = d.width
  const arm = t('drawer.armWithin', { secs: d.armSecs ?? 20 })
  const g = geom(d)
  const H = 16 + 3 * g.pitch + g.row // 140, compact 124: every column ends here
  const T = drawerTopFor(d, H)
  const dy = (g.row - 28) / 2 // compact rows: text 2 px higher
  box(s, 0, T, colA, H, 12, undefined, true)
  drawerActs(d).forEach((a, i) => {
    const x = 8
    const y = T + 8 + i * g.pitch
    const w = colA - 16
    const look = actLook(d, a)
    const ink = actInk(s, look.kind, a.id === 'save')
    if (a.id === 'save' && look.kind === 'primary' && d.stateKey === 'save-due') dueBreath(s, x, y, w, g.row, 8)
    actSurface(s, x, y, w, g.row, 8, ink)
    actGlyph(s, d, prev, a, look.kind, x + 10, y + 6 + dy, ink.ink)
    if (look.kind === 'armed') {
      const armedW = textW(t('drawer.armed'), 12, true)
      at(s, x + LABEL_X, y + 18 + dy, t('drawer.armed'), { bold: true, color: ink.label, slot: w - LABEL_X - 8, isButton: true })
      hintText(s, x + w - 8, y + 18 + dy, arm, ink, 'end', w - 8 - LABEL_X - armedW - 16)
    } else {
      const label = look.label ?? (isShortHop && a.id === 'hop' ? a.short : a.label)
      at(s, x + LABEL_X, y + 18 + dy, label, { bold: true, color: ink.label, slot: w - LABEL_X - 8, isButton: true })
    }
    s.hit(a.id, x, y, w, g.row, { x, y, w, h: g.row, r: 8 })
  })
  const X = colA + GAP
  const isPaused = d.isPaused === true
  const SH = H - 60 // 80, compact 64; the switch below keeps its 52
  const sy = d.isCompact ? -4 : 0 // compact: the header 4 px up, the lines 12 up
  const ly = d.isCompact ? -6 : 0 // compact: one summary line (the second, keep warm, is in Settings)
  box(s, X, T, SET_W, SH, 12, undefined, true)
  s.tile(X + 12, T + 12 + sy, 'b', 'sliders')
  at(s, X + 44, T + 29 + sy, t('drawer.settings'), { size: 12.5, bold: true })
  s.icon('right', X + SET_W - 28, T + 16 + sy, 16, p.t3)
  // Line 1: the ring and when the cache cools; line 2: how long keep warm
  // holds it. Compact keeps one line: the clock when known.
  const cl = coolsWords(d.cache)
  const kw = keptWarmWords(d.opts.keepWarm)
  if (cl) {
    clockGlyph(s, d, X + 17, T + 52 + ly, 5)
    at(s, X + 26, T + 56 + ly, firstFit([cl], SET_W - 26 - 12), { size: 11.5, color: p.t2, maxW: SET_W - 26 - 12 })
  }
  const kws = [kw, keptWarmShort(d.opts.keepWarm)]
  if (!cl) at(s, X + 12, T + 56 + ly, firstFit(kws, SET_W - 24), { size: 11.5, color: p.t2, maxW: SET_W - 24 })
  else if (!d.isCompact) at(s, X + 12, T + 71 + ly, firstFit(kws, SET_W - 24), { size: 11.5, color: p.t2, maxW: SET_W - 24 })
  s.hit('settings', X, T, SET_W, SH, { x: X, y: T, w: SET_W, h: SH, r: 12 })
  const ay = T + SH + 8
  box(s, X, ay, SET_W, 52, 12, undefined, true)
  // The title stops 8 px before the switch.
  at(s, X + 12, ay + 19, firstFit(isPaused ? [t('drawer.paused'), ts('drawer.paused')] : [t('drawer.auto'), ts('drawer.auto')], SET_W - 12 - 42 - 8 - 12, 12.5, true), { size: 12.5, bold: true, color: p.t1, maxW: SET_W - 12 - 42 - 8 - 12 })
  autoSwitch(s, X + SET_W - 12 - 42, ay + 6, !isPaused)
  at(s, X + 12, ay + 40, firstFit(isPaused ? [t('drawer.paused.line'), t('drawer.paused.short')] : [autoWords(d).line, autoWords(d).word], SET_W - 24), { size: 11.5, color: p.t2, maxW: SET_W - 24 })
  s.hit('toggle-paused', X, ay, SET_W, 52, { x: X, y: ay, w: SET_W, h: 52, r: 12 })
  savesTile(s, d, W - SAVES_W, T, SAVES_W, H)
}

function drawerNarrow(s: Scene, d: MenuData, prev: MenuData | null) {
  const p = s.p
  const W = d.width
  const tw = (W - GAP) / 2
  const arm = t('drawer.armWithin', { secs: d.armSecs ?? 20 })
  const g = geom(d)
  const ah = g.narrowH
  const T = drawerTopFor(d, 2 * (ah + g.narrowGap) + g.sumH)
  const dy = (ah - 40) / 2
  drawerActs(d).forEach((a, i) => {
    const x = i % 2 === 0 ? 0 : tw + GAP
    const y = T + (i < 2 ? 0 : ah + g.narrowGap)
    const look = actLook(d, a)
    const ink = actInk(s, look.kind, a.id === 'save')
    if (ink.fill === 'none') box(s, x, y, tw, ah, 10, undefined, true)
    if (a.id === 'save' && look.kind === 'primary' && d.stateKey === 'save-due') dueBreath(s, x, y, tw, ah, 10)
    actSurface(s, x, y, tw, ah, 10, ink, true)
    actGlyph(s, d, prev, a, look.kind, x + 12, y + 12 + dy, ink.ink)
    const room = tw - 36 - 8
    // A flash never falls back to the action's own label: its full form,
    // its short form, else the short form over two lines.
    const label = look.kind === 'armed' ? ts('drawer.armed') : look.label !== null ? firstFit([look.label, look.short ?? look.label], room, 12, true) : firstFit([a.short], room, 12, true)
    const flashLines = look.label !== null && look.kind !== 'armed' && textW(label, 12, true) > room ? wrapTo(label, room, 11.5, true, 2) : null
    // The row's description is its hover tip (band text line); only the
    // second-press warning is drawn under the label.
    const isArm = look.kind === 'armed'
    if (flashLines) flashLines.forEach((ln, j) => at(s, x + 36, y + Math.round(ah / 2) + 4 - (flashLines.length - 1) * 7 + j * 14 + dy, ln, { size: 11.5, bold: true, color: ink.label, slot: room, isButton: true }))
    else at(s, x + 36, y + (isArm ? 17 : Math.round(ah / 2) + 4) + dy, label, { bold: true, color: ink.label, slot: room, isButton: true })
    if (isArm) hintText(s, x + 36, y + 32 + dy, arm, ink, 'start', room)
    s.hit(a.id, x, y, tw, ah, { x, y, w: tw, h: ah, r: 10 })
  })
  const y = T + 2 * (ah + g.narrowGap)
  const sh = g.sumH
  const aw = d.isPaused === true ? 184 : 140
  const sw = (W - aw - GAP * 2) / 2
  const sv = d.saves
  const newest = sv?.rows[0] ? clock(sv.rows[0].mtimeMs, d.now) : ''
  summaryTile(s, 'saves', 0, y, sw, 'history', t('drawer.saves'), sv?.isUnreadable ? [t('drawer.saves.unreadable'), ts('drawer.saves.unreadable')] : sv ? (sv.count === 0 ? [t('drawer.saves.none')] : [t('drawer.saves.countNewest', { n: sv.count, newest }), t('drawer.saves.count', { n: sv.count }), count(sv.count)]) : [t('drawer.saves.open')], false, null, sh, (d.conflicts ?? 0) > 0 ? 56 : 30)
  // Share, and Settle when a conflict waits, at the tile's lower right.
  const iy = y + sh - 27
  smallIcon(s, 'export', sw - 4 - 24, iy, 'send', null)
  if ((d.conflicts ?? 0) > 0) smallIcon(s, 'settle', sw - 4 - 50, iy, 'scale', s.p.tint.a)
  const isPaused = d.isPaused === true
  const o = d.opts
  const cn = coolsWords(d.cache)
  const kw = keptWarmWords(o.keepWarm)
  summaryTile(s, 'settings', sw + GAP, y, sw, 'sliders', t('drawer.settings'), cn ? [t('drawer.pair', { a: cn, b: kw }), cn] : [kw], false, cn ? d : null, sh)
  const ax = W - aw
  const sd = (sh - 48) / 2
  box(s, ax, y, aw, sh, 10, undefined, true)
  // This card owns the save point and the paused state, said once.
  at(s, ax + 10, y + 19 + sd, firstFit(isPaused ? [t('drawer.paused'), ts('drawer.paused')] : [t('drawer.auto'), ts('drawer.auto')], aw - 20, 12, true), { bold: true, color: p.t1, maxW: aw - 20 })
  autoSwitch(s, ax + 10, y + 23 + sd, !isPaused)
  // The wording is picked 8 px short of the edge; one still too long is cut 2 px short.
  at(s, ax + 60, y + 39 + sd, firstFit(isPaused ? [t('drawer.paused.line'), t('drawer.paused.short')] : [autoWords(d).line, autoWords(d).word], aw - 68), { size: 11.5, color: p.t2, maxW: aw - 62 })
  s.hit('toggle-paused', ax, y, aw, sh, { x: ax, y, w: aw, h: sh, r: 10 })
}

// `clock` adds a small cache clock before the line.
function summaryTile(s: Scene, id: string, x: number, y: number, w: number, icon: string, title: string, lines: string[], isStrong: boolean, clock: MenuData | null = null, h = 48, endW = 0) {
  const p = s.p
  const dy = (h - 48) / 2
  box(s, x, y, w, h, 10, undefined, true)
  s.icon(icon, x + 10, y + 9 + dy, 14, p.t2)
  at(s, x + 30, y + 20 + dy, title, { bold: true })
  if (endW === 0) s.icon('right', x + w - 20, y + 9 + dy, 14, p.t3)
  const lx = clock ? x + 25 : x + 10
  if (clock) clockGlyph(s, clock, x + 15, y + 33 + dy, 4.5)
  at(s, lx, y + 37 + dy, firstFit(lines, x + w - 8 - endW - lx, 11.5, isStrong), { size: 11.5, bold: isStrong, color: isStrong ? p.t1 : p.t2, slot: x + w - 8 - endW - lx })
  s.hit(id, x, y, w - endW, h, { x, y, w, h, r: 10 })
}

// Null when the cache is not known yet.
export function cacheLine(d: MenuData, maxW: number): string | null {
  const c = d.cache
  if (!c || c.temp === null) return null
  const m = cacheMins(c)
  const opts =
    c.temp === 'cold' ? [t('drawer.cache.cold'), ts('drawer.cache.cold')]
    : c.temp === 'cooling' ? [t('drawer.coolsIn', { n: m }), t('drawer.cache.left', { n: m }), t('drawer.cache.leftShort', { n: m })]
    : [t('drawer.cache.left', { n: m }), t('drawer.cache.leftShort', { n: m })]
  return firstFit(opts, maxW)
}

function clockGlyph(s: Scene, d: MenuData, cx: number, cy: number, r: number) {
  const c = d.cache ?? null
  const color = cacheHue(c?.temp ?? null, d.scheme, s.p)
  const breath = c?.temp === 'cooling' ? s.loop('0%,100%{opacity:0.15}50%{opacity:0.8}', 2400) : null
  s.parts.push(ringSvg(cx, cy, r, 2, c, color, s.p.ctlE, breath))
}

// The kit switch (Scene.toggle) drawn without its own press target: the
// whole Automatic saving tile is the target.
function autoSwitch(s: Scene, x: number, y: number, isOn: boolean) {
  const n = s.regions.length
  const v = s.vis['toggle-paused']
  s.toggle('toggle-paused', x, y, 22, isOn)
  s.regions.length = n
  if (v) s.vis['toggle-paused'] = v
}

// Rows that do not fit are left to All saves.
function savesTile(s: Scene, d: MenuData, x: number, y: number, w: number, h: number) {
  const p = s.p
  const sv = d.saves
  box(s, x, y, w, h, 12, undefined, true)
  const n = d.conflicts ?? 0
  // The caption keeps its whole word: when it does not fit beside "All 12",
  // All drops its count, then its word (the chevron stays, its tip names it).
  const allW = (label: string | null) => (label === null ? 28 : Math.ceil(textW(label, 12) + 12 + 26))
  const capRoom = (label: string | null) => x + w - 8 - allW(label) - 4 - 28 - 4 - (x + 12)
  const fitsCaps = (c: string, room: number) => textW(c.toUpperCase(), 10.5, true) + 0.8 * [...c].length <= room
  const allLabels: (string | null)[] = sv && sv.count > 0 && n === 0 ? [t('drawer.all.count', { n: sv.count }), t('drawer.all'), null] : [t('drawer.all'), null] // i18n-measure
  const allLabel = n > 0 ? allLabels[0]! : allLabels.find(l => fitsCaps(t('drawer.saves'), capRoom(l)) || fitsCaps(ts('drawer.saves'), capRoom(l))) ?? null
  const aw = allW(allLabel)
  quiet(s, 'all', x + w - 8 - aw, y + 2, aw, allLabel, 'right', true)
  // Share: an icon button beside All (its words are the tooltip).
  const ex = x + w - 8 - aw - 4 - 28
  quiet(s, 'export', ex, y + 2, 28, null, 'send')
  // Open conflicts take the caption's place: amber, the one thing that waits.
  if (n > 0) {
    const room = ex - 4 - (x + 6) - 30
    const label = firstFit([t('drawer.settleN', { n }), ts('drawer.settleN', { n }), count(n)], room, 12, true)
    const bw = Math.ceil(textW(label, 12, true) + 30 + 10)
    s.parts.push(`<rect x="${x + 6}" y="${y + 4}" width="${bw}" height="24" rx="8" fill="${p.tint.a[0]}"></rect>`)
    s.icon('scale', x + 14, y + 9, 14, p.tint.a[1])
    at(s, x + 36, y + 20, label, { bold: true, color: p.tint.a[1], slot: ex - 4 - (x + 36) - 10, isButton: true })
    s.hit('settle', x + 6, y + 2, bw, 28, { x: x + 6, y: y + 4, w: bw, h: 24, r: 8 })
  } else {
    // The caption stops 4 px before Share; letter spacing adds about 0.8 px a letter.
    const room = ex - 4 - (x + 12)
    const cap = [t('drawer.saves'), ts('drawer.saves')].find(c => fitsCaps(c, room)) ?? ts('drawer.saves')
    at(s, x + 12, y + 20, cap, { size: 10.5, bold: true, color: p.t3, caps: true, maxW: room - 0.8 * [...cap].length })
  }
  const rows = sv?.rows ?? []
  const top = y + 32
  if (rows.length === 0) {
    const msg = sv?.isUnreadable ? t('drawer.saves.unreadableLong') : sv ? t('drawer.saves.noneLong') : t('drawer.saves.soon')
    wrapTo(msg, w - 24, 11.5).forEach((ln, i) => at(s, x + 12, top + 16 + i * 16, ln, { size: 11.5, color: p.t2 }))
    return
  }
  const shown = rows.slice(0, 5)
  const times = shown.map(r => clock(r.mtimeMs, d.now))
  const tx = x + 20 + Math.ceil(Math.max(...times.map(t => textW(t, 11.5)))) + 4
  const room = x + w - 4 - tx
  let ry = top
  shown.forEach((r, i) => {
    const isNewest = i === 0
    const lines = wrapTo(r.title, room, 11.5, isNewest, 4)
    const rh = 28 + (lines.length - 1) * 15
    if (ry + rh > y + h - 4) return
    s.dot(x + 12, ry + 14, 3, isNewest ? p.acc : p.ctlE)
    at(s, x + 20, ry + 18, times[i]!, { size: 11.5, color: p.t3 })
    lines.forEach((ln, j) => at(s, tx, ry + 18 + j * 15, ln, { size: 11.5, bold: isNewest, color: isNewest ? p.t1 : p.t2 }))
    s.hit(`open:${r.path}`, x + 4, ry, w - 8, rh, { x: x + 4, y: ry, w: w - 8, h: rh, r: 8 })
    ry += rh
  })
}

// A 24 px icon button; `tint` fills it (amber: something waits).
function smallIcon(s: Scene, id: string, x: number, y: number, icon: string, tint: [string, string] | null) {
  if (tint) s.parts.push(`<rect x="${x}" y="${y}" width="24" height="24" rx="7" fill="${tint[0]}"></rect>`)
  s.icon(icon, x + 5, y + 5, 14, tint ? tint[1] : s.p.t2)
  s.hit(id, x, y, 24, 24, { x, y, w: 24, h: 24, r: 7 })
}

// No surface until hover.
function quiet(s: Scene, id: string, x: number, y: number, w: number, label: string | null, icon: string, isIconRight = false) {
  const p = s.p
  if (label === null) s.icon(icon, x + (w - 16) / 2, y + 6, 16, p.t2)
  else if (isIconRight) {
    at(s, x + 12, y + 18, label, { color: p.t2, slot: w - 12 - 24, isButton: true })
    s.icon(icon, x + w - 24, y + 7, 14, p.t2)
  } else {
    s.icon(icon, x + 10, y + 7, 14, p.t2)
    at(s, x + 30, y + 18, label, { color: p.t2, slot: w - 30 - 4, isButton: true })
  }
  s.hit(id, x, y, w, 28, { x, y, w, h: 28, r: 8 })
  return w
}

// ---- Section views: Notes, Saves, All saves (they take the band over) ----

// Back, the title, its meta line (wrapped under the title when it does not
// fit next to it), and the right-hand control. Returns the header height.
function viewHead(s: Scene, d: MenuData, prev: MenuData | null, title: string, meta: string, right: ((s: Scene) => number) | null) {
  const p = s.p
  s.iconButton('back', 0, 0, 32, 'left')
  const tw = at(s, 38, 21, title, { size: 15, bold: true })
  let rw = 0
  if (d.undo) rw = s.toast(d.width, 0, 32, d.undo.label, 'undo', !(prev?.undo && prev.undo.label === d.undo.label && prev.undo.at === d.undo.at), Math.min(380, d.width - 38 - tw - 20)) + 12
  else if (right) rw = right(s) + 12
  const mx = 38 + tw + 10
  if (meta === '') return 32
  if (textW(meta, 11.5) <= d.width - rw - mx) {
    at(s, mx, 21, meta, { size: 11.5, color: p.t2 })
    return 32
  }
  // Too long beside the title: the meta takes its own lines under it.
  const lines = wrapTo(meta, d.width - 38, 11.5)
  lines.forEach((ln, i) => at(s, 38, 44 + i * 16, ln, { size: 11.5, color: p.t2 }))
  return 32 + lines.length * 16 + 2
}

// A save list row's Open (or its confirmation), right-aligned at `xEnd`.
// The label starts 30 px in and keeps 12 px to the right edge; English keeps 72.
const openW = () => Math.max(72, Math.ceil(30 + textW(t('drawer.open'), 12) + 12))
function openBtn(s: Scene, d: MenuData, prev: MenuData | null, id: string, xEnd: number, y: number) {
  const p = s.p
  const fl = d.flash?.id === id ? d.flash : null
  if (fl === null) return quiet(s, id, xEnd - openW(), y, openW(), t('drawer.open'), 'open')
  const f = fl.label
  const isOk = isDoneFlash(fl)
  const w = Math.max(openW(), Math.ceil(textW(f, 12) + 40))
  const x = xEnd - w
  s.parts.push(`<rect x="${x + (isOk ? 0 : 0.5)}" y="${y + (isOk ? 0 : 0.5)}" width="${w - (isOk ? 0 : 1)}" height="${isOk ? 28 : 27}" rx="8" fill="${isOk ? p.tint.g[0] : p.ctl}"${isOk ? '' : ` stroke="${p.ctlE}"`}></rect>`)
  if (isOk) s.check(x + 10, y + 7, 14, p.ok, !(prev?.flash?.id === id && isSameFlash(prev.flash, fl)))
  else s.icon('open', x + 10, y + 7, 14, p.t1)
  at(s, x + 30, y + 18, f, { color: isOk ? p.ok : p.t1, slot: w - 30 - 4, isButton: true })
  s.hit(id, x, y, w, 28, { x, y, w, h: 28, r: 8 })
  return w
}

// The widest an Open slot gets (its confirmations), so titles never reflow.
const openMax = () => Math.ceil(textW(t('flash.couldNotOpen'), 12) + 40)

// Under 560 px two lines, else one line with columns; titles wrap, never cut.
export function saveRowLayout(r: MenuSave, width: number, withProject: boolean, isFirst: boolean, now: number) {
  const isNarrow = width < 560
  const openX = width - 8 - openW()
  if (isNarrow) {
    const room = width - 8 - openMax() - 10 - 14
    const lines = wrapTo(r.title, room, 12, isFirst)
    const meta = [when(r.mtimeMs, now), ...(withProject && r.project ? [r.project] : []), size(r.bytes)].join(t('sep.facts'))
    const metaLines = wrapTo(meta, room, 11.5)
    return { isNarrow, lines, metaLines, titleX: 14, h: 44 + (lines.length - 1) * 16 + (metaLines.length - 1) * 16, openX }
  }
  const titleX = withProject ? 214 : 94
  const room = width - 8 - Math.max(openMax(), openW() + 10 + 50) - 10 - titleX
  const lines = wrapTo(r.title, room, 12, isFirst)
  return { isNarrow, lines, metaLines: [] as string[], titleX, h: 30 + (lines.length - 1) * 16, openX }
}

function saveRows(s: Scene, d: MenuData, prev: MenuData | null, top: number, rows: MenuSave[], withProject: boolean) {
  const p = s.p
  const W = d.width
  let y = top + 4
  rows.forEach((r, i) => {
    const L = saveRowLayout(r, W, withProject, i === 0, d.now)
    if (i > 0) s.divider(14, y, W - 28)
    const id = `open:${r.path}`
    const isFlashed = d.flash?.id === id
    const oy = y + (L.h - 28) / 2
    openBtn(s, d, prev, id, W - 8, L.isNarrow ? oy : y + 1)
    if (L.isNarrow) {
      L.lines.forEach((ln, j) => at(s, 14, y + 18 + j * 16, ln, { bold: i === 0, color: p.t1 }))
      const my = y + 35 + (L.lines.length - 1) * 16
      L.metaLines.forEach((ln, j) => at(s, 14, my + j * 16, ln, { size: 11.5, color: p.t3 }))
    } else {
      if (!isFlashed) at(s, W - 8 - openW() - 10, y + 19, size(r.bytes), { size: 11.5, color: p.t3, anchor: 'end' })
      at(s, 14, y + 19, when(r.mtimeMs, d.now), { size: 11.5, color: p.t3 })
      if (withProject) at(s, 94, y + 19, firstFit([r.project, fit(r.project, 112, 11.5)], 112), { size: 11.5, color: p.t2 })
      L.lines.forEach((ln, j) => at(s, L.titleX, y + 19 + j * 16, ln, { bold: i === 0, color: p.t1 }))
    }
    y += L.h
  })
  return y + 4
}

// A segmented control with equal parts; the picked part in the accent fill.
function scopeSeg(s: Scene, x: number, y: number, w: number, current: string) {
  const p = s.p
  const h = 28
  s.parts.push(`<rect x="${x + 0.5}" y="${y + 0.5}" width="${w - 1}" height="${h - 1}" rx="8" fill="${p.fld}" stroke="${p.ctlE}"></rect>`)
  const scopes = SCOPES_OF()
  const n = scopes.length
  const sw = (w - 4) / n
  scopes.forEach(([value, label], i) => {
    const sx = x + 2 + i * sw
    const isOn = value === current
    if (isOn) s.parts.push(`<rect x="${sx}" y="${y + 2}" width="${sw}" height="${h - 4}" rx="6" fill="${p.accF}" filter="url(#sh)"></rect>`)
    at(s, sx + sw / 2, y + 18.2, firstFit([label, value === 'project' ? ts('drawer.scope.project') : ts('drawer.scope.all')], sw - 12, 12, isOn), { bold: isOn, color: isOn ? p.onAcc : p.t2, anchor: 'middle', maxW: sw - 12, isButton: true })
    s.hit(`scope:${value}`, sx, y, sw, h, { x: sx, y: y + 2, w: sw, h: h - 4, r: 6 })
  })
}

// A normal kit button that confirms in place (Open folder).
function action(s: Scene, d: MenuData, prev: MenuData | null, id: string, xEnd: number, y: number, label: string, icon: string) {
  const fl = d.flash?.id === id ? d.flash : null
  const f = fl?.label ?? null
  const isOk = fl !== null && isDoneFlash(fl)
  const isNew = f !== null && !(prev?.flash?.id === id && isSameFlash(prev.flash, fl))
  return s.pill(id, xEnd, y, 28, f ?? label, { kind: isOk ? 'ok' : 'normal', anchor: 'end', icon: isOk ? 'check' : icon, isNewCheck: isNew })
}

// ---- Notes (a section) ----

const NOTE_LINES = 4 // a longer note shows its first lines; the notes file holds it all

export function noteScene(d: MenuData, prev: MenuData | null) {
  const W = d.width
  const isNarrow = W < 560
  const all = d.notes ?? []
  const pages = Math.max(1, Math.ceil(all.length / NOTES_PER_PAGE))
  const page = Math.min(Math.max(0, d.notesPage ?? 0), pages - 1)
  const shown = all.slice(page * NOTES_PER_PAGE, page * NOTES_PER_PAGE + NOTES_PER_PAGE)
  // Measure first (the picture's height follows its text).
  const meta = t('drawer.notes.meta', { n: all.length })
  const linkW = Math.ceil(textW(t('drawer.notes.openFile'), 12, true) + 19)
  const flash = d.flash?.id === 'notes' ? d.flash.label : null
  // Open notes file shows only once the file holds a note (none on the empty view).
  const hasFile = all.length > 0
  const helper = d.isNoteWriting ? t('drawer.notes.helperWriting') : t('drawer.notes.helper')
  const helperLines = wrapTo(helper, W - 66, 11.5)
  const boxH = 36 + 16 * helperLines.length
  const pagerW = pages > 1 ? 72 + Math.ceil(textW(t('drawer.range', { from: count(1), to: count(3), total: count(99) }), 11.5)) : 0
  const foot = d.isNoteWriting ? t('drawer.notes.footWriting') : t('drawer.notes.foot')
  const footLines = wrapTo(foot, W - 4 - pagerW - (pagerW ? 14 : 0), 11.5)
  // Remove: icon, label from 30 px, 12 px to the edge; English keeps 86.
  const removeW = Math.max(86, Math.ceil(30 + textW(t('drawer.remove'), 12) + 12))
  const textX = isNarrow ? 14 : 94
  const textRoom = W - 8 - removeW - 10 - textX
  const rowsOf = shown.map(n => {
    const lines = wrapTo(n.text, textRoom, 12, false, NOTE_LINES)
    return { n, lines, h: Math.max(30, (isNarrow ? 16 : 0) + 12 + 16 * lines.length + 2) }
  })
  const emptyLines = wrapTo(t('drawer.notes.empty'), W - 28, 11.5)
  // A dry run of the header gives its height (the meta may wrap at narrow widths).
  const probe = new Scene(W, 0, palette(d.scheme), false)
  const headH = viewHead(probe, d, null, t('drawer.notes.title'), meta, flash || hasFile ? sc => (flash ? sc.toast(W, 0, 32, flash, null, false) : linkW) : null)
  const boxY = headH + 8
  const barY = boxY + boxH + 8
  const barH = Math.max(32, 16 * footLines.length + 12)
  const listY = barY + barH + 4
  const listH = (rowsOf.length ? rowsOf.reduce((n, r) => n + r.h, 0) : 12 + 16 * emptyLines.length) + 8
  const s = scene(d, up20(listY + listH + 4), prev)
  const p = s.p
  const isNewFlash = flash !== null && !(prev?.flash?.id === 'notes' && isSameFlash(prev.flash, d.flash))
  viewHead(s, d, prev, t('drawer.notes.title'), meta, flash || hasFile ? sc => (flash ? sc.toast(W, 0, 32, flash, null, isNewFlash) : sc.link('notesfile', W - 4, 0, 32, t('drawer.notes.openFile'), 'open')) : null)
  // The writer: a dashed box; pressed, the prompt box below gets /save-note.
  const isW = d.isNoteWriting === true
  s.parts.push(`<rect x="0.5" y="${boxY + 0.5}" width="${W - 1}" height="${boxH - 1}" rx="8" fill="${p.fld}" stroke="${isW ? p.acc : p.ctlE}" stroke-width="${isW ? 1.5 : 1}"${isW ? '' : ' stroke-dasharray="4 3"'}></rect>`)
  s.tile(14, boxY + 14, 'b', 'note')
  at(s, 48, boxY + 22, isW ? t('drawer.notes.writing') : t('drawer.notes.write'), { size: 12.5, bold: true })
  helperLines.forEach((ln, i) => at(s, 48, boxY + 39 + i * 16, ln, { size: 11.5, color: p.t2 }))
  if (isW) s.icon('right', W - 30, boxY + (boxH - 16) / 2, 16, p.acc)
  s.hit('note-write', 0, boxY, W, boxH, { x: 0, y: boxY, w: W, h: boxH, r: 8 })
  // The bar: how notes are typed, and the pages.
  footLines.forEach((ln, i) => at(s, 2, barY + 21 + i * 16, ln, { size: 11.5, color: p.t2 }))
  if (pages > 1) {
    s.iconButton('notes-older', W - 28, barY, 32, 'right', page >= pages - 1)
    s.iconButton('notes-newer', W - 62, barY, 32, 'left', page <= 0)
    at(s, W - 72, barY + 21, t('drawer.range', { from: count(page * NOTES_PER_PAGE + 1), to: count(page * NOTES_PER_PAGE + shown.length), total: count(all.length) }), { size: 11.5, color: p.t2, anchor: 'end' })
  }
  box(s, 0, listY, W, listH, 10)
  if (rowsOf.length === 0) emptyLines.forEach((ln, i) => at(s, 14, listY + 22 + i * 16, ln, { size: 11.5, color: p.t2 }))
  let y = listY + 4
  rowsOf.forEach(({ n, lines, h: rh }, i) => {
    if (i > 0) s.divider(14, y, W - 28)
    const rx = W - 8 - removeW
    quiet(s, `remove:${n.line}`, rx, y + 1, removeW, t('drawer.remove'), 'x')
    const ms = n.stamp ? Date.parse(n.stamp.replace(' ', 'T')) : NaN
    at(s, 14, y + 19, Number.isFinite(ms) ? when(ms, d.now) : '', { size: 11.5, color: p.t3 })
    const ty = isNarrow ? y + 35 : y + 19
    lines.forEach((ln, j) => at(s, textX, ty + j * 16, ln, { color: p.t1 }))
    y += rh
  })
  return s
}

// ---- Saves and All saves (sections) ----

export function savesScene(d: MenuData, prev: MenuData | null) {
  const W = d.width
  const isNarrow = W < 560
  const sv = d.saves
  const isAll = d.view === 'all'
  const withProject = isAll && sv?.scope === 'all'
  const rows = (sv?.rows ?? []).slice(0, 5)
  const emptyMsg = isAll && sv?.scope === 'all' ? t('drawer.saves.emptyAll') : sv?.isUnreadable ? t('drawer.saves.emptyUnread') : t('drawer.saves.emptyProject')
  const emptyLines = wrapTo(emptyMsg, W - 28, 11.5)
  const listH = 8 + (rows.length ? rows.reduce((n, r, i) => n + saveRowLayout(r, W, withProject, i === 0, d.now).h, 0) : 12 + 16 * emptyLines.length)
  const meta = isAll ? (sv ? t('drawer.saves.metaAll', { n: sv.count, size: size(sv.bytes) }) : '') : t('drawer.saves.metaProject')
  const segW = 220
  const right = (sc: Scene) => {
    if (isAll) {
      if (isNarrow) return 0
      scopeSeg(sc, W - segW, 2, segW, sv?.scope ?? 'project')
      return segW
    }
    return sc.pill('all', W, 0, 32, t('drawer.allSaves'), { anchor: 'end', icon: 'layers' })
  }
  const probe = new Scene(W, 0, palette(d.scheme), false)
  const headH = viewHead(probe, d, null, isAll ? t('drawer.allSaves') : t('drawer.saves'), meta, right)
  const segY = headH + 6
  const listY = isAll && isNarrow ? segY + 28 + 10 : headH + 8
  const footY = listY + listH + 4
  // The footer: the count or page line, Open folder, newer and older.
  const hasPages = isAll && !!sv && sv.pages > 1
  const folderLabel = d.flash?.id === 'folder' ? d.flash.label : t('drawer.openFolder')
  const folderW = Math.ceil(textW(folderLabel, 12, true) + 44)
  const leftRoom = W - (hasPages ? 74 : 0) - folderW - 12 - 4
  const left = isAll
    ? sv && sv.pages > 1 ? t('drawer.saves.pages', { from: count(sv.page * 5 + 1), to: count(sv.page * 5 + rows.length), total: count(sv.count), page: count(sv.page + 1), pages: count(sv.pages) }) : ''
    : sv ? t('drawer.saves.footProject', { n: sv.count, size: size(sv.bytes) }) : ''
  const leftLines = left ? wrapTo(left, leftRoom, 11.5) : []
  const footH = Math.max(36, 16 * leftLines.length + 12)
  const s = scene(d, up20(footY + footH), prev)
  const p = s.p
  viewHead(s, d, prev, isAll ? t('drawer.allSaves') : t('drawer.saves'), meta, right)
  if (isAll && isNarrow) scopeSeg(s, 0, segY, W, sv?.scope ?? 'project')
  box(s, 0, listY, W, listH, 10)
  if (rows.length === 0) emptyLines.forEach((ln, i) => at(s, 14, listY + 22 + i * 16, ln, { size: 11.5, color: p.t2 }))
  else saveRows(s, d, prev, listY, rows, withProject)
  let rx = W
  if (hasPages) {
    s.iconButton('older', W - 28, footY + 4, 28, 'right', sv!.page >= sv!.pages - 1)
    s.iconButton('newer', W - 62, footY + 4, 28, 'left', sv!.page <= 0)
    rx = W - 74
  }
  action(s, d, prev, 'folder', rx, footY + 4, t('drawer.openFolder'), 'folder')
  leftLines.forEach((ln, i) => at(s, 2, footY + 22 + i * 16, ln, { size: 11.5, color: p.t2 }))
  return s
}

// The scene for the open view, or null for a view without one.
export function menuScene(d: MenuData, prev: MenuData | null = null) {
  if (d.view === 'home') return drawerScene(d, prev)
  if (d.view === 'note') return noteScene(d, prev)
  // Settings live in the pane; a stale setup: view draws the drawer.
  if (d.view.startsWith('setup:')) return drawerScene(d, prev)
  if (d.view === 'saves' || d.view === 'all') return savesScene(d, prev)
  if (d.view === 'settle') return settleScene(d, prev)
  if (d.view === 'export') return exportScene(d, prev)
  return null
}

// Rows in the band each view takes (whole rows: Client heights and absolute tops).
export function sceneRows(h: number) {
  return Math.ceil(h / ROW)
}

export { CELL }

// ---- Settle conflicts and Export (sections) ----

const CAPS = (s: Scene, x: number, base: number, str: string) => at(s, x, base, str, { size: 10.5, bold: true, color: s.p.t3, caps: true })

// An empty state: words at the left, the H2 thread ending in its tile at the right.
const EMPTY_H = 104
function emptyCard(s: Scene, y: number, w: number, kind: ThreadKind, title: string, hint: string) {
  box(s, 0, y, w, EMPTY_H, 12)
  const artW = Math.min(260, Math.max(0, w - 280))
  const tx = 20
  const room = w - tx - (artW > 0 ? artW + 24 : 20)
  const lines = wrapTo(hint, room, 11.5)
  const top = y + EMPTY_H / 2 - (20 + lines.length * 16) / 2
  at(s, tx, top + 16, title, { size: 13, bold: true })
  lines.forEach((ln, i) => at(s, tx, top + 34 + i * 16, ln, { size: 11.5, color: s.p.t2 }))
  if (artW > 0) s.parts.push(threadArtBody(kind, s.p, w - artW - 12, y + 8, artW, EMPTY_H - 16))
  return EMPTY_H
}

type QuoteBox = { label: string; meta: string; lines: string[]; h: number }
function quoteOf(label: string, meta: string, text: string, w: number): QuoteBox {
  // Each language's own quotation marks; English keeps its straight ones.
  const marks: Record<string, [string, string]> = {
    ro: ['„', '”'],
    de: ['„', '“'],
    fr: ['« ', ' »'],
    es: ['«', '»'],
    it: ['«', '»'],
    'pt-BR': ['“', '”'],
    id: ['“', '”'],
    ja: ['「', '」'],
    ko: ['“', '”'],
    'zh-Hans': ['“', '”'],
  }
  const [open, close] = marks[snapshot().tag] ?? ['"', '"']
  const lines = wrapTo(`${open}${text}${close}`, w - 28, 12)
  return { label, meta, lines, h: 30 + lines.length * 17 + 4 }
}
const shortDate = (iso: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso)
  return m ? (isEnglish() ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1] ?? ''}` : dayMonth(new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime())) : iso
}

export function settleScene(d: MenuData, prev: MenuData | null) {
  const W = d.width
  const st = d.settle
  const list = st?.list ?? []
  const c = list[Math.min(st?.index ?? 0, Math.max(0, list.length - 1))]
  const probe = new Scene(W, 0, palette(d.scheme), false)
  if (!c) {
    const meta = st?.isLoaded === false ? t('drawer.settle.reading') : t('drawer.settle.nothing')
    const headH = viewHead(probe, d, null, t('drawer.settle.title'), meta, null)
    const s = scene(d, up20(headH + 8 + EMPTY_H + 8 + 32 + 4), prev)
    viewHead(s, d, prev, t('drawer.settle.title'), meta, null)
    emptyCard(s, headH + 8, W, 'noconflicts', t('drawer.settle.emptyTitle'), t('drawer.settle.emptyHint'))
    // A made-up conflict, labelled as an example, never written to a save.
    s.pill('settle-example', 0, headH + 8 + EMPTY_H + 8, 32, t('drawer.settle.example'), { icon: 'sparkles' })
    return s
  }
  const pick = st?.pick ?? RECOMMENDED
  const choice = CHOICES.find(x => x.id === pick) ?? CHOICES[0]!
  const meta = st?.isExample ? t('drawer.settle.metaExample', { topic: topicOf(c) }) : t('drawer.settle.meta', { i: count((st?.index ?? 0) + 1), n: count(list.length), topic: topicOf(c) })
  const isAskWide = W >= 440
  const right = (sc: Scene) => {
    if (isAskWide) return sc.pill('settle-ask', W, 0, 32, t('drawer.settle.ask'), { anchor: 'end', icon: 'chat' })
    sc.iconAction('settle-ask', W - 30, 1, 30, 'chat')
    return 30
  }
  const headH = viewHead(probe, d, null, t('drawer.settle.title'), meta, right)
  // Measure: the quotes, the four choices, the Why box and the footer.
  const quotes: QuoteBox[] = []
  if (c.older) quotes.push(quoteOf(t('drawer.settle.older'), c.older.id.startsWith('D') ? t('drawer.settle.dropped', { date: shortDate(c.older.date) }) : t('drawer.settle.ruling', { date: shortDate(c.older.date) }), c.older.text, W))
  if (c.newer) quotes.push(quoteOf(t('drawer.settle.newer'), c.newer.id ? t('drawer.settle.ruling', { date: shortDate(c.newer.date) }) : t('drawer.settle.newWords', { date: shortDate(c.newer.date) }), c.newer.text, W))
  if (quotes.length === 0) quotes.push(quoteOf(t('drawer.settle.question'), c.qid, c.question, W))
  const tagW = Math.ceil(textW(t('drawer.settle.recommended'), 11, true) + 16)
  const rowsOf = CHOICES.map(ch => {
    const room = W - 36 - 12 - (ch.id === RECOMMENDED ? tagW + 8 : 0)
    const label = wrapTo(ch.label, room, 12, true)
    const eff = wrapTo(ch.effect, room, 11.5)
    return { ch, label, eff, h: 8 + label.length * 17 + eff.length * 16 + 8 }
  })
  const why = t('drawer.settle.why')
  const whyLines = wrapTo(`${why} ${whyText()}`, W - 28, 12)
  const whyH = 14 + whyLines.length * 17
  const footNote = choice.needsWords ? t('drawer.settle.footWords') : t('drawer.settle.foot')
  const recW = Math.ceil(textW(t('drawer.settle.record'), 12, true) + 24)
  const laterW = Math.ceil(textW(t('drawer.settle.later'), 12, true) + 24)
  const flash = st?.flash ?? null
  const footLines = wrapTo(flash ?? footNote, Math.max(80, W - recW - laterW - 16 - 4), 11.5)
  const footH = Math.max(32, footLines.length * 16 + 12)
  let y = headH + 8
  const capY1 = y
  y += 20
  const qY = y
  y += quotes.reduce((n, q) => n + q.h + 8, 0)
  const capY2 = y
  y += 20
  const chY = y
  y += rowsOf.reduce((n, r) => n + r.h + 6, 0)
  const whyY = y + 2
  const footY = whyY + whyH + 10
  const s = scene(d, up20(footY + footH + 2), prev)
  const p = s.p
  viewHead(s, d, prev, t('drawer.settle.title'), meta, right)
  CAPS(s, 2, capY1 + 13, t('drawer.settle.wordForWord'))
  let qy = qY
  for (const q of quotes) {
    box(s, 0, qy, W, q.h, 10)
    const lw = at(s, 14, qy + 20, q.label, { bold: true })
    at(s, 14 + lw + 8, qy + 20, q.meta, { size: 11, color: p.t2 })
    q.lines.forEach((ln, i) => at(s, 14, qy + 39 + i * 17, ln))
    qy += q.h + 8
  }
  CAPS(s, 2, capY2 + 13, t('drawer.settle.answer'))
  let ry = chY
  for (const { ch, label, eff, h } of rowsOf) {
    const isOn = ch.id === pick
    s.parts.push(`<rect x="0.5" y="${ry + 0.5}" width="${W - 1}" height="${h - 1}" rx="10" fill="${isOn ? p.accS : p.pan}" stroke="${isOn ? p.accF : p.panE}"></rect>`)
    s.parts.push(`<circle cx="18" cy="${ry + 17}" r="6.5" fill="${p.fld}" stroke="${isOn ? p.accF : p.ctlE}" stroke-width="1.3"></circle>`)
    if (isOn) s.parts.push(`<circle cx="18" cy="${ry + 17}" r="3.5" fill="${p.accF}"></circle>`)
    label.forEach((ln, i) => at(s, 36, ry + 21 + i * 17, ln, { bold: true }))
    const ey = ry + 21 + label.length * 17
    eff.forEach((ln, i) => at(s, 36, ey + i * 16, ln, { size: 11.5, color: p.t2 }))
    if (ch.id === RECOMMENDED) {
      const tx = W - 10 - tagW
      s.parts.push(`<rect x="${tx}" y="${ry + 8}" width="${tagW}" height="18" rx="9" fill="${p.accF}"></rect>`)
      at(s, tx + tagW / 2, ry + 21, t('drawer.settle.recommended'), { size: 11, bold: true, color: p.onAcc, anchor: 'middle' })
    }
    s.hit(`settle-pick:${ch.id}`, 0, ry, W, h, { x: 0, y: ry, w: W, h, r: 10 })
    ry += h + 6
  }
  // The Why box: green, the reason for the recommended answer.
  s.parts.push(`<rect x="0" y="${whyY}" width="${W}" height="${whyH}" rx="10" fill="${p.tint.g[0]}"></rect>`)
  whyLines.forEach((ln, i) => {
    const base = whyY + 21 + i * 17
    // The first line starts with the label this draw put there.
    if (i === 0 && ln.startsWith(why)) { // i18n-measure
      const ww = at(s, 14, base, why, { bold: true, color: p.ok })
      at(s, 14 + ww + 4, base, ln.slice(why.length).trim())
    } else at(s, 14, base, ln)
  })
  footLines.forEach((ln, i) => at(s, 2, footY + 20 + i * 16, ln, { size: 11.5, color: flash ? p.t1 : p.t2 }))
  s.pill(choice.needsWords ? 'settle-record-words' : 'settle-record', W, footY, 32, t('drawer.settle.record'), { anchor: 'end', kind: 'primary' })
  s.pill('settle-later', W - recW - 8, footY, 32, t('drawer.settle.later'), { anchor: 'end', kind: 'quiet' })
  return s
}

// Pure: a preview line split into text and [hidden …] tokens.
export function hiddenParts(line: string): { text: string; isHidden: boolean }[] {
  const out: { text: string; isHidden: boolean }[] = []
  let last = 0
  for (const m of line.matchAll(/\[hidden[^\]]*\]/g)) {
    const i = m.index ?? 0
    if (i > last) out.push({ text: line.slice(last, i).trim(), isHidden: false })
    out.push({ text: m[0].slice(1, -1), isHidden: true })
    last = i + m[0].length
  }
  if (last < line.length) out.push({ text: line.slice(last).trimStart(), isHidden: false })
  return out.length ? out : [{ text: line, isHidden: false }]
}

// An amber chip: a part held back from the export.
// The chip for one part held back: one whole sentence per part.
function hiddenChip(id: PartId) {
  switch (id) {
    case 'summary': return t('drawer.export.hidden.summary')
    case 'next': return t('drawer.export.hidden.next')
    case 'decisions': return t('drawer.export.hidden.decisions')
    case 'notes': return t('drawer.export.hidden.notes')
    case 'facts': return t('drawer.export.hidden.facts')
    case 'where': return t('drawer.export.hidden.where')
  }
}

function heldChip(s: Scene, x: number, base: number, label: string) {
  const [bg, fg] = s.p.tint.a
  const w = Math.ceil(textW(label, 11, true) + 12)
  s.parts.push(`<rect x="${x}" y="${base - 13}" width="${w}" height="18" rx="6" fill="${bg}"></rect>`)
  at(s, x + 6, base, label, { size: 11, bold: true, color: fg })
  return w
}

export function exportScene(d: MenuData, prev: MenuData | null) {
  const W = d.width
  const ev = d.exportView
  // A save other than the latest: the header names it (title and time).
  const meta = ev?.which ? t('drawer.export.metaWhich', { which: ev.which }) : t('drawer.export.meta')
  const probe = new Scene(W, 0, palette(d.scheme), false)
  // In the dock the header's thread runs into the share tile, top right,
  // centred on the title block (title and its meta line).
  const ART_W = 150
  const art = d.isDock && W >= 560 ? () => ART_W : null
  const headH = viewHead(probe, d, null, t('drawer.export.title'), meta, art)
  const head = (sc: Scene) => {
    viewHead(sc, d, prev, t('drawer.export.title'), meta, art)
    if (art) sc.parts.push(threadArtBody('export', sc.p, W - ART_W, Math.round(headH / 2 - 22), ART_W, 44))
  }
  if (!ev || ev.isEmpty) {
    const s = scene(d, up20(headH + 8 + EMPTY_H + 4), prev)
    head(s)
    emptyCard(s, headH + 8, W, 'nosaves', t('drawer.export.emptyTitle'), t('drawer.export.emptyHint'))
    return s
  }
  const isWide = W >= 600
  const colW = isWide ? Math.floor((W - 12) * 0.48) : W
  const pvW = isWide ? W - colW - 12 : W
  const rowH = 40
  const sumLines = wrapTo(ev.summary, colW - 28, 11.5)
  const hideTitle = wrapTo(t('drawer.export.hide'), colW - 36 - 56, 12, true)
  const hideHint = wrapTo(t('drawer.export.hideHint'), colW - 36 - 56, 11.5)
  const hideH = 12 + hideTitle.length * 17 + hideHint.length * 16 + 6
  const hy0 = 30 + PARTS.length * rowH + 8
  const checkH = hy0 + hideH + 10 + sumLines.length * 16 + 10
  const pvLines = ev.preview.slice(0, 14).map(l => fit(l, pvW - 48, 12))
  const chipsH = ev.hidden.length ? 24 : 0
  const pvBoxH = 14 + (ev.title ? 22 : 0) + pvLines.length * 17 + chipsH + 8
  const footLines = wrapTo(ev.foot, pvW - 28, 11.5)
  const previewH = 30 + pvBoxH + 8 + footLines.length * 16 + 8 + 32 + 10
  const topY = headH + 10
  const pvY = isWide ? topY : topY + checkH + 10
  const total = isWide ? Math.max(checkH, previewH) : checkH + 10 + previewH
  const s = scene(d, up20(topY + total + 4), prev)
  const p = s.p
  head(s)
  box(s, 0, topY, colW, checkH, 12)
  CAPS(s, 14, topY + 22, t('drawer.export.parts'))
  PARTS.forEach((pt, i) => {
    const y = topY + 30 + i * rowH
    if (i > 0) s.divider(14, y, colW - 28)
    const lw = at(s, 14, y + 17, pt.label, { bold: true })
    if (pt.isPrivate) at(s, 14 + lw + 8, y + 17, t('drawer.export.private'), { size: 11, bold: true, color: p.tint.a[1] })
    at(s, 14, y + 33, fit(pt.hint, colW - 14 - 70, 11.5), { size: 11.5, color: p.t2 })
    s.toggle(`export-part:${pt.id}`, colW - 14 - 42, y + 9, 22, ev.on[pt.id])
  })
  const hy = topY + hy0
  s.parts.push(`<rect x="8" y="${hy}" width="${colW - 16}" height="${hideH}" rx="8" fill="${p.ctl}"></rect>`)
  hideTitle.forEach((ln, i) => at(s, 18, hy + 22 + i * 17, ln, { bold: true }))
  hideHint.forEach((ln, i) => at(s, 18, hy + 22 + hideTitle.length * 17 + i * 16, ln, { size: 11.5, color: p.t2 }))
  s.toggle('export-hide', colW - 14 - 42, hy + (hideH - 22) / 2, 22, ev.isHiding)
  sumLines.forEach((ln, i) => at(s, 14, hy + hideH + 20 + i * 16, ln, { size: 11.5, color: p.t2 }))
  // The preview.
  const px = isWide ? colW + 12 : 0
  box(s, px, pvY, pvW, previewH, 12)
  CAPS(s, px + 14, pvY + 22, t('drawer.export.preview'))
  const bx = px + 12
  const by = pvY + 30
  s.parts.push(`<rect x="${bx + 0.5}" y="${by + 0.5}" width="${pvW - 25}" height="${pvBoxH - 1}" rx="10" fill="${p.ctl}" stroke="${p.panE}"></rect>`)
  let ly = by + 24
  if (ev.title) {
    at(s, bx + 12, ly, fit(ev.title, pvW - 48, 13, true), { size: 13, bold: true })
    ly += 22
  }
  pvLines.forEach(l => {
    const isHead = l.startsWith('## ')
    const body = isHead ? l.slice(3) : l
    // A [hidden …] token shows as an amber chip inside its line.
    let x = bx + 12
    for (const part of hiddenParts(body)) {
      if (part.isHidden) x += heldChip(s, x, ly, part.text) + 4
      else if (part.text) x += at(s, x, ly, part.text, { bold: isHead, color: isHead ? p.t1 : p.t2 }) + 4
    }
    ly += 17
  })
  if (ev.hidden.length) {
    let cx = bx + 12
    for (const id of ev.hidden) {
      const label = hiddenChip(id)
      if (cx + textW(label, 11, true) + 12 > bx + pvW - 36) break
      cx += heldChip(s, cx, ly + 2, label) + 6
    }
  }
  const fy = by + pvBoxH + 8
  footLines.forEach((ln, i) => at(s, px + 14, fy + 14 + i * 16, ln, { size: 11.5, color: p.t2 }))
  const btnY = fy + footLines.length * 16 + 8
  const f = ev.flash
  const isCopied = f?.id === 'export-copy' && isDoneFlash(f)
  const cw = s.pill('export-copy', px + pvW - 12, btnY, 32, f?.id === 'export-copy' ? f.label : t('drawer.export.copy'), { anchor: 'end', kind: isCopied ? 'ok' : 'primary', icon: isCopied ? 'check' : 'copy' })
  s.pill('export-file', px + pvW - 12 - cw - 8, btnY, 32, f?.id === 'export-file' ? f.label : t('drawer.export.file'), { anchor: 'end', icon: 'save' })
  return s
}

// The keep-warm length in the shown language, for the Settings card summary.
export function warmWord(v: string) {
  switch (v) {
    case 'off': return t('native.card.warm.off')
    case '1h': return t('native.card.warm.1h')
    case '3h': return t('native.card.warm.3h')
    case '8h': return t('native.card.warm.8h')
    case '24h': return t('native.card.warm.24h')
    case '2d': return t('native.card.warm.2d')
    case '3d': return t('native.card.warm.3d')
    case '1w': return t('native.card.warm.1w')
    case 'inf': return t('native.card.warm.inf')
    default: return v
  }
}
