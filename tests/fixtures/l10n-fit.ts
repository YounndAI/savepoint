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

import { DEFAULT_OPTIONS } from '../../hooks/core'
import { EN } from '../../hooks/i18n/en'
import { reachableCategories, SLOT, isPlural, type Entry, type LocaleFile, type Text } from '../../hooks/i18n/check'
import { loadLocales, LOCALES_DIR, resetI18nForTest, setLanguage, t, tr } from '../../hooks/i18n/index'
import * as MS from '../../hooks/menu-scenes'
import * as PS from '../../hooks/pane-scenes'
import * as OS from '../../hooks/onboard-scenes'
import * as ST from '../../hooks/state'
import * as BP from '../../hooks/band-pure'
import * as US from '../../hooks/usage'
import { CELL, fit, Scene, textW } from '../../hooks/svg-kit'
import { EXAMPLE_CONFLICT } from '../../hooks/settle'
import { bandBase, bandRows as sampleRows, bandVariants, type BandVariant } from './samples'
import * as DOC from '../../hooks/doctor-checks'

export const PSEUDO_TAGS = ['en-XA', 'qps-Hani', 'qps-Deva'] as const
export type PseudoTag = (typeof PSEUDO_TAGS)[number]
export const PSEUDO_INTL: Partial<Record<PseudoTag, string>> = { 'qps-Hani': 'ja', 'qps-Deva': 'hi' }
export const OPEN = '⟦'
export const CLOSE = '⟧'

const ACCENT: Record<string, string> = {
  a: 'å', b: 'ƀ', c: 'ç', d: 'ð', e: 'é', f: 'ƒ', g: 'ĝ', h: 'ĥ', i: 'î', j: 'ĵ', k: 'ķ', l: 'ļ', m: 'ɱ', n: 'ñ', o: 'ö', p: 'þ', q: 'ǫ', r: 'ŕ', s: 'š', t: 'ţ', u: 'û', v: 'ṽ', w: 'ŵ', x: 'ẋ', y: 'ý', z: 'ž',
  A: 'Å', B: 'Ɓ', C: 'Ç', D: 'Ð', E: 'É', F: 'Ƒ', G: 'Ĝ', H: 'Ĥ', I: 'Î', J: 'Ĵ', K: 'Ķ', L: 'Ļ', M: 'Ṁ', N: 'Ñ', O: 'Ö', P: 'Þ', Q: 'Ǫ', R: 'Ŕ', S: 'Š', T: 'Ţ', U: 'Û', V: 'Ṽ', W: 'Ŵ', X: 'Ẋ', Y: 'Ý', Z: 'Ž',
}
const FILLER = 'ļöŕéɱ îþšûɱ ðöļöŕ šîţ åɱéţ çöñšéçţéţûŕ åðîþîšçîñĝ éļîţ šéð ðö éîûšɱöð ţéɱþöŕ'.split(' ')
function seedOf(key: string) {
  let h = 2166136261
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619) >>> 0
  return h
}
const HANI = [...'保存設定変更表示読込閉開戻送会話記録自動確認作業状態時間']
const DEVA = ['क', 'कि', 'मा', 'रे', 'सु', 'तो', 'ने', 'ला', 'प्र', 'हा', 'दी', 'गु', 'वा', 'से', 'ज्ञ', 'यो']
const CJK_PUNCT: Record<string, string> = { '.': '。', ',': '、', ':': '：', ';': '；', '?': '？', '(': '（', ')': '）' }

function bySlots(s: string, fn: (part: string) => string) {
  const out: string[] = []
  let at = 0
  for (const m of s.matchAll(new RegExp(SLOT.source, 'g'))) {
    out.push(fn(s.slice(at, m.index)), m[0])
    at = m.index! + m[0].length
  }
  out.push(fn(s.slice(at)))
  return out.join('')
}
const letters = (s: string) => (s.replace(new RegExp(SLOT.source, 'g'), '').match(/[A-Za-z]/g) ?? []).length

function pseudoText(tag: PseudoTag, s: string, seed: number, salt = 0): string {
  if (letters(s) === 0) return s
  let body: string
  if (tag === 'en-XA') {
    body = bySlots(s, p => p.replace(/[A-Za-z]/g, c => ACCENT[c] ?? c))
    const extra = Math.round(letters(s) * 0.35) + salt
    let fill = ''
    for (let k = seed; fill.length < extra + 1; k++) fill += ' ' + FILLER[k % FILLER.length]
    body += fill.slice(0, extra + 1).trimEnd()
  } else if (tag === 'qps-Hani') {
    body = bySlots(s, p => {
      let i = seed % HANI.length
      const words = p.replace(/[A-Za-z]+/g, w => {
        const n = Math.max(1, Math.ceil(w.length * 0.6))
        let o = ''
        for (let k = 0; k < n; k++) o += HANI[(w.charCodeAt(k % w.length) + k + i++) % HANI.length]
        return o
      })
      return words.replace(/[.,:;?()]/g, c => CJK_PUNCT[c] ?? c).replace(/(?<=[\u3000-\u9fff\uff08-\uff1f]) +(?=[\u3000-\u9fff\uff08-\uff1f])/g, '')
    })
  } else {
    body = bySlots(s, p => p.replace(/[A-Za-z]/g, c => DEVA[c.toLowerCase().charCodeAt(0) % DEVA.length]!))
    const extra = Math.round(letters(s) * 0.2) + salt
    if (extra > 0) body += ' ' + Array.from({ length: extra }, (_, k) => DEVA[(k * 5 + seed) % DEVA.length]).join('')
  }
  return `${OPEN}${body}${CLOSE}`
}

function pseudoForm(tag: PseudoTag, t: Text, seed: number, salt = 0): Text {
  return typeof t === 'string' ? pseudoText(tag, t, seed, salt) : t.short === undefined ? { full: pseudoText(tag, t.full, seed, salt) } : { full: pseudoText(tag, t.full, seed, salt), short: pseudoText(tag, t.short, seed + 1, salt) }
}

function pseudoEntry(tag: PseudoTag, e: unknown, seed: number, salt = 0): Entry {
  if (!isPlural(e)) return pseudoForm(tag, e as Text, seed, salt)
  const p = e as any
  const out: any = { plural: p.plural }
  for (const c of reachableCategories(PSEUDO_INTL[tag] ?? tag, p.cap)) out[c] = pseudoForm(tag, (p[c] ?? p.other) as Text, seed, salt)
  if (p.over !== undefined) out.over = pseudoForm(tag, p.over, seed, salt)
  return out
}

export function pseudoLocale(tag: PseudoTag, en: Record<string, unknown> = EN as any): LocaleFile {
  const messages: Record<string, Entry> = {}
  for (const [key, e] of Object.entries(en)) messages[key] = pseudoEntry(tag, e, seedOf(key))
  const endonym = tag === 'en-XA' ? 'Pseudo accented' : tag === 'qps-Hani' ? 'Pseudo CJK' : 'Pseudo Devanagari'
  const intl = PSEUDO_INTL[tag]
  return { tag, endonym, aliases: [], ...(intl ? { intl } : {}), messages }
}

export function distinctLocale(file: LocaleFile, en: Record<string, unknown> = EN as any): LocaleFile {
  const tag = file.tag as PseudoTag
  const owner = new Map<string, string>()
  const messages: Record<string, Entry> = {}
  for (const [key, entry] of Object.entries(file.messages)) {
    let e = entry
    for (let k = 1; k < 64 && formsOfEntry(e).some(f => f.startsWith(OPEN) && owner.has(f)); k++) e = pseudoEntry(tag, en[key], seedOf(key) + k * 7919, k > 4 ? 1 : 0)
    for (const f of formsOfEntry(e)) if (f.startsWith(OPEN) && !owner.has(f)) owner.set(f, key)
    messages[key] = e
  }
  return { ...file, messages }
}

export function pseudoLocales(): Record<PseudoTag, LocaleFile> {
  return Object.fromEntries(PSEUDO_TAGS.map(t => [t, pseudoLocale(t)])) as Record<PseudoTag, LocaleFile>
}

function fakeHost(files: Record<string, string>) {
  const root = 'C:/l10n-fit/savepoint'
  const dir = `${root}/${LOCALES_DIR}`
  const store = new Map<string, unknown>()
  const state = new Map<string, unknown>()
  return {
    plugin: { root: root + '/' },
    fs: {
      list: async (p: string) => {
        if (p !== dir) throw new Error('ENOENT')
        return Object.keys(files).map(name => ({ name, kind: 'file', size: files[name]!.length, mtimeMs: 0, isLink: false }))
      },
      read: async (p: string) => {
        const name = p.slice(dir.length + 1)
        if (p.startsWith(dir + '/') && name in files) return files[name]
        throw new Error('ENOENT')
      },
    },
    store: { get: async (k: string) => store.get(k), set: async (k: string, v: unknown) => void store.set(k, v) },
    settings: { read: async () => undefined },
    state: {
      get: async (r: any) => ({ value: state.get(r.key), version: 0 }),
      set: async (r: any, v: unknown) => (state.set(r.key, v), { isSet: true, version: 1 }),
    },
  }
}

type Sch = 'dark' | 'light'
export type Site = 'band-word' | 'band-line1' | 'band-line' | 'button' | 'text'
export type Run = { surface: string; width: number; raw: string; shown: string; slot: number | null; w: number; x: number | null; frameW: number; site: Site; isGuess?: boolean; isBoxBad?: boolean }
export type Job = { surface: string; width: number; draw: () => Run[] }

const NOW = new Date(2026, 10, 24, 18, 50).getTime()
const opts: any = { ...DEFAULT_OPTIONS, keepWarm: '24h', motion: 'off' }
const cache = { temp: 'warm' as const, left: 3_480_000, ttl: 3_600_000, isWarming: false, coolsAt: null, isForkable: true }
const saves = [
  { path: 'a.md', title: 'Launch plan for the spring newsletter', mtimeMs: NOW - 4 * 60_000, bytes: 40000, project: 'example' },
  { path: 'b.md', title: 'Research notes on reader interviews', mtimeMs: NOW - 26 * 3_600_000, bytes: 12000, project: 'example' },
]
function pane(sch: Sch, width: number, tab: string, extra: any = {}): any {
  return { opts, width, scheme: sch, version: '1.0.0', now: NOW, applied: null, flash: null, isArmed: false, isPaused: false,
    saveFolder: '~/.claude/savepoints', saves, savesCount: 2, tab, cache, live: { ctx: 12, cacheLeft: 3_480_000, cacheTtl: 3_600_000, warmToday: 3, warmReadMax: 480_000, warmHours: [0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 0], judge: null },
    session: null, jevKeyFrom: null, ...extra }
}
function menu(width: number, view: string, extra: any = {}): any {
  return { view, opts, flash: null, applied: null, saves: { rows: saves, count: 2, bytes: 52000, page: 0, pages: 1, scope: 'project' },
    notes: [{ stamp: '18:40', text: 'Ask the design team about the cover photo', line: '- 18:40 Ask the design team about the cover photo' }],
    width, scheme: 'dark', stateTag: 'Ready', stateKey: 'saved', version: '1.0.0', now: NOW, cache, ...extra }
}

let buttonLabels = new Set<string>()
let boxes: { raw: string; left: number; w: number; frameW: number; y?: number }[] = []
let calls: { raw: string; shown: string; slot: number | null; left: number; w: number; frameW: number; size: number; bold: boolean; isButton?: boolean }[] = []

function instrument(): () => void {
  const undo: (() => void)[] = []
  const wrap = (proto: any, name: string, labelsOf: (a: any[]) => unknown[]) => {
    const orig = proto?.[name]
    if (typeof orig !== 'function') return
    proto[name] = function (this: any, ...a: any[]) {
      for (const l of labelsOf(a)) if (typeof l === 'string' && l !== '') buttonLabels.add(l)
      return orig.apply(this, a)
    }
    undo.push(() => (proto[name] = orig))
  }
  const sp: any = Scene.prototype
  wrap(sp, 'pill', a => [a[4]])
  const box = (proto: any, name: string, of: (self: any, a: any[]) => { label: unknown; left: number; w: number; y?: number } | null) => {
    const orig = proto?.[name]
    if (typeof orig !== 'function') return
    proto[name] = function (this: any, ...a: any[]) {
      const b = of(this, a)
      if (b && typeof b.label === 'string' && b.label !== '') boxes.push({ raw: b.label, left: b.left, w: b.w, frameW: this.w, ...(b.y === undefined ? {} : { y: b.y }) })
      return orig.apply(this, a)
    }
    undo.push(() => (proto[name] = orig))
  }
  box(sp, 'pill', (_, a) => {
    const o = a[5] ?? {}
    const w = Math.max(o.w ?? 0, Math.ceil(textW(String(a[4] ?? ''), 12, true) + 2 * NATIVE_PAD + (o.icon || o.spin ? 20 : 0)))
    return { label: a[4], left: o.anchor === 'end' ? a[1] - w : a[1], w }
  })
  wrap(sp, 'link', a => [a[4]])
  wrap(sp, 'toast', a => [a[3]])
  wrap(sp, 'chipButton', a => [a[4]])
  wrap(sp, 'segments', a => (Array.isArray(a[4]) ? a[4].map((o: any) => o?.[1]) : []))
  const fp: any = (PS as any).Frame?.prototype
  wrap(fp, 'button', a => [a[3]])
  box(fp, 'button', (self, a) => (typeof self.btnW === 'function' ? { label: a[3], left: a[1], y: a[2], w: Math.max(a[6] ?? 0, self.btnW(a[3], a[5], a[4])) } : null))
  wrap(fp, 'pill', a => [a[2]])
  wrap(fp, 'chipbtn', a => [a[3]])
  wrap(fp, 'echo', a => [a[2]])
  wrap(fp, 'seg', a => (Array.isArray(a[4]) ? a[4].map((o: any) => o?.[1]) : []))
  const sText = sp.text
  sp.text = function (this: any, x: number, rowY: number, rowH: number, s: string, o: any = {}) {
    const w = sText.call(this, x, rowY, rowH, s, o)
    const raw = o.caps ? String(s).toUpperCase() : String(s)
    calls.push({ raw, shown: lastShown(this.parts), slot: o.maxW ?? o.slot ?? null, left: leftOf(x, w, o.anchor), w, frameW: this.w, size: o.size ?? 12, bold: !!o.bold, ...(o.isButton ? { isButton: true } : {}) })
    return w
  }
  undo.push(() => (sp.text = sText))
  if (fp && typeof fp.text === 'function') {
    const fText = fp.text
    fp.text = function (this: any, x: number, y: number, str: string, sz = 12, weight = 400, fill?: string, anchor = 'start', maxw?: number, mono = false, caps = false) {
      const w = fText.call(this, x, y, str, sz, weight, fill, anchor, maxw, mono, caps)
      const raw = caps ? String(str).toUpperCase() : String(str)
      calls.push({ raw, shown: lastShown(this.s?.parts ?? []), slot: maxw ?? null, left: leftOf(x, w, anchor), w, frameW: this.w, size: sz, bold: weight >= 600 })
      return w
    }
    undo.push(() => (fp.text = fText))
  }
  return () => undo.reverse().forEach(u => u())
}
const leftOf = (x: number, w: number, anchor?: string) => (anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w : x)
function lastShown(parts: string[]) {
  const last = parts[parts.length - 1] ?? ''
  const m = /<text\b[^>]*>([\s\S]*?)<\/text>\s*$/.exec(last)
  return m ? unesc(m[1]!.replace(/<[^>]+>/g, '')) : ''
}
const unesc = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')

function badBoxes(): Set<string> {
  const bad = new Set<string>()
  const rowed = boxes.filter(b => b.y !== undefined)
  for (const b of rowed) {
    if (b.left < -0.5 || b.left + b.w > b.frameW + 0.5) bad.add(b.raw)
    for (const o of rowed) if (o !== b && o.y === b.y && o.left < b.left + b.w - 0.5 && b.left < o.left + o.w - 0.5) bad.add(b.raw)
  }
  return bad
}

function runsOf(surface: string, width: number, svg: string, frameW: number): Run[] {
  const out: Run[] = []
  const left = [...calls]
  const bad = badBoxes()
  for (const m of svg.matchAll(/<text\b([^>]*)>([\s\S]*?)<\/text>/g)) {
    const shown = unesc(m[2]!.replace(/<[^>]+>/g, ''))
    if (shown.trim() === '') continue
    const at = left.findIndex(c => c.shown === shown)
    const call = at >= 0 ? left.splice(at, 1)[0]! : null
    const bx = call ? null : boxes.find(b => b.raw === shown) ?? null
    const size = Number(/font-size="([\d.]+)"/.exec(m[1]!)?.[1] ?? 12)
    const bold = Number(/font-weight="(\d+)"/.exec(m[1]!)?.[1] ?? 400) >= 600
    const cutHead = !call && shown.endsWith('\u2026') ? shown.slice(0, -1).trimEnd() : null
    const from = cutHead === null ? [] : [...new Set([...buttonLabels].filter(l => l !== shown && l.startsWith(cutHead)))]
    const label = from.length === 1 ? from[0]! : null
    const raw = call?.raw ?? label ?? shown
    const isButton = [...buttonLabels].some(l => l === raw || l.toUpperCase() === raw || (cutHead !== null && l.startsWith(cutHead)))
    out.push({ surface, width, raw, shown, slot: call?.slot ?? null, w: call ? textW(raw, call.size, call.bold) : bx ? bx.w : textW(raw, size, bold), x: call?.left ?? bx?.left ?? null, frameW: call?.frameW ?? bx?.frameW ?? frameW, site: isButton || call?.isButton === true ? 'button' : 'text', ...(call || bx || label ? {} : { isGuess: true }), ...(bad.has(raw) ? { isBoxBad: true } : {}) })
  }
  return out
}
export function sceneJob(surface: string, width: number, make: () => any): Job {
  return {
    surface, width,
    draw: () => {
      buttonLabels = new Set()
      calls = []
      boxes = []
      const s = make()
      const svg = typeof s.svg === 'function' ? s.svg() : String(s.svg ?? '')
      return runsOf(surface, width, svg, s.w ?? s.width ?? width)
    },
  }
}

type BandCase = { id: string; state: string; snap: any; v?: BandVariant }
function bandCases(): { cases: BandCase[]; unsampled: string[] } {
  const st: any = ST
  const base = bandBase(NOW)
  const rows = sampleRows(NOW)
  const cases: BandCase[] = []
  const unsampled: string[] = []
  const picks = (state: string, snap: any, id: string) => {
    try { return st.copyIdOf(state, snap) === id } catch { return false }
  }
  for (const id of Object.keys(st.COPY ?? {})) {
    const r = rows[id]
    const snap = r ? { ...base, ...r[1] } : null
    if (!r || !picks(r[0], snap, id)) { unsampled.push(id); continue }
    cases.push({ id, state: r[0], snap })
  }
  for (const v of bandVariants(NOW)) {
    const snap = { ...base, ...v.snap }
    if (!picks(v.state, snap, v.row)) { unsampled.push(`variant ${v.id} (does not pick ${v.row})`); continue }
    cases.push({ id: v.id, state: v.state, snap, v })
  }
  return { cases, unsampled }
}

const TXT = 12.5
const PAD_X = 8

export function bandSlots(textCols: number, word: string) {
  const lineRoom = textCols * CELL * 0.94
  const wordRoom = lineRoom - 16 - 15
  return { lineRoom, wordRoom, l1Room: wordRoom - textW(word, TXT, true), tip2Room: Math.max(40, lineRoom - 22.5) }
}

export const bandTextCols = (bodyCols: number, colCols: number) => Math.max(24, bodyCols - colCols - 9)
export const bandBodyCols = (W: number) => (W - 6) / CELL

function bandJob(c: BandCase, W: number, extraTips: () => string[] = () => []): Job {
  return {
    surface: `band:${c.id}`, width: W,
    draw: () => {
      const st: any = ST, bp: any = BP
      const v = c.v
      const o: any = { ...DEFAULT_OPTIONS, ...(v?.opts ?? {}) }
      const isHidden = o.bandUncommitted === 'hidden'
      const bodyCols = bandBodyCols(W)
      const v0 = st.view(c.state, c.snap)
      const words = bp.bandWordsOf(c.state, v0, c.snap, o, v?.isWorking === true, false)
      const vv = isHidden ? st.viewWithoutUncommitted(v0) : v0
      const isQuiet = vv.action?.id === 'open-save' || vv.action?.id === 'keep-warm'
      const btns = bp.bandButtons(vv.action, isQuiet, v?.isQueued === true, v?.isMenuOpen === true)
      const textCols = bandTextCols(bodyCols, BP.stripCols(btns.length))
      const nw = bp.narrowWords(c.state, vv, words.verdict0, words.verdict, textCols, o.bandDetail)
      const shown = v?.isMenuOpen ? st.withFacts(nw.v, bp.drawerFacts(nw.v.facts)) : nw.v
      const lines: { text: string }[] = bp.bandTextOf({ state: c.state, v: shown, cacheFact: words.cache.fact, isRuler: false, verdict: nw.verdict, pick: v?.pick ?? null, isPaused: v?.isPaused === true && !v?.isMenuOpen, bandDetail: o.bandDetail, hoverTip: '', textCols, bodyCols, longRun: null, keptFact: !v?.isMenuOpen && nw.v === vv ? (words.cache.kept ?? null) : null }).restLines
      const slots = bandSlots(textCols, shown.word)
      const x0 = 1 + PAD_X
      const wordX = x0 + 16 + CELL
      const sentX = wordX + textW(shown.word, TXT, true) + CELL
      const run = (raw: string, slot: number, x: number, site: Site, bold = false): Run => ({ surface: `band:${c.id}`, width: W, raw, shown: fit(raw, slot, TXT, bold), slot, w: textW(raw, TXT, bold), x, frameW: W, site })
      const out = [run(shown.word, slots.wordRoom, wordX, 'band-word', true), run(shown.sentence, slots.l1Room, sentX, 'band-line1')]
      for (const ln of lines) out.push(run(ln.text, slots.lineRoom, x0 + 3 * CELL, 'band-line'))
      for (const tip of [...btns.map((b: any) => b.tip as string), ...extraTips()]) {
        if (!tip) continue
        const [a, b] = BP.tipLines(tip, shown.word, textCols)
        out.push(run(a, Math.max(40, slots.l1Room), sentX, 'band-line'))
        if (b !== null) out.push(run(b, slots.tip2Room, x0 + 3 * CELL, 'band-line'))
      }
      return out
    },
  }
}

export const NATIVE_PAD = 12
export const nativeSlot = (colCols: number) => colCols * CELL - 2 * NATIVE_PAD
function nativeBandJob(c: BandCase, W: number): Job {
  return {
    surface: `band-native:${c.id}`, width: W,
    draw: () => {
      const st: any = ST
      const v0 = st.view(c.state, c.snap)
      const out: Run[] = []
      const isQueued = c.v?.isQueued === true
      const label = v0.action ? (isQueued ? t('band.action.queued', { label: v0.action.label }) : v0.action.label) : ''
      const menuLabel = c.v?.isMenuOpen ? t('band.action.close') : t('band.action.menu')
      const colCols = BP.nativeCols([label, menuLabel])
      const slot = nativeSlot(colCols)
      const x = W - 1 - PAD_X - colCols * CELL + NATIVE_PAD
      for (const l of [label, menuLabel]) if (l) out.push({ surface: `band-native:${c.id}`, width: W, raw: l, shown: fit(l, slot, 12, true), slot, w: textW(l, 12, true), x, frameW: W, site: 'button' })
      return out
    },
  }
}

export const WIDTHS = { band: [575, 820], drawer: [560, 730], pane: [480, 900] } as const

function paneStates(W: number): Job[] {
  const ps: any = PS, os: any = OS
  const scene = (id: string, tab: string, extra: any) => sceneJob(`settings:${id}`, W, () => ps.paneScene(pane('dark', W, tab, extra)))
  const setup = (id: string, step: number, extra: any) => sceneJob(`onboarding:${id}`, W, () => os.setupScene({ ...pane('dark', W, 'Saving'), step, fileName: '2026-11-24-example.md', folderWhere: 'project', ...extra }))
  const base = { isPaused: false, folder: 'C:/Users/a/Notes/saves', folderExists: true, folderLink: null, runLog: { path: 'C:/Users/a/.claude/savepoint/diag/run.log', state: 'ok' as const }, leftovers: [] as string[], hooksDir: 'C:/Users/a/.claude/mods/savepoint/hooks', installedVersion: '1.0.0', runningVersion: '1.0.0', stored: {}, opts: { keepWarm: 'off', effortMode: 'off', routeMode: 'off', saveModel: 'sonnet', compactModel: 'sonnet', appearance: 'auto', language: 'auto' }, appScheme: 'dark' as const }
  const lang = (o: any) => ({ pick: 'auto', tag: 'en', source: 'claude', claudeLanguage: null, isRepairDue: false, files: [], missing: {}, ...o })
  const checks = DOC.buildChecks({ ...base, isPaused: true, folderLink: 'C:/Users/a/Notes/link', runLog: { path: base.runLog.path, state: 'bad' }, leftovers: ['C:/Users/a/.claude/mods/savepoint/hooks/old.ts', 'C:/Users/a/.claude/mods/savepoint/hooks/older.ts'], installedVersion: '0.9.0', stored: { motion: 'sideways' }, opts: { ...base.opts, keepWarm: '1h', appearance: 'light' }, lang: lang({ pick: 'xx', source: 'missing' }) } as any)
  const checksSkip = DOC.buildChecks({ ...base, folder: null, folderExists: null, runLog: null, leftovers: null, installedVersion: null, stored: null, appScheme: null, lang: null } as any)
  const checksNote = DOC.buildChecks({ ...base, folderExists: false, runLog: { path: base.runLog.path, state: 'missing' }, opts: { ...base.opts, appearance: 'dark' }, lang: lang({ files: [{ name: 'xx.json', tag: 'xx', problems: [{ key: 'band.word.saved', reason: 'not a string', drop: false }], more: 0 }] }) } as any)
  const checksOk = DOC.buildChecks({ ...base, lang: lang({ missing: { ro: ['band.word.saved'] } }) } as any)
  const checksPlain = DOC.buildChecks({ ...base, lang: lang({}) } as any)
  const armedId = checks.find(c => c.fix)!.id
  const at = NOW - 3 * 60_000
  const day = (ms: number) => new Date(ms).toISOString().slice(0, 10)
  const tagged = saves.map((r, i) => ({ ...r, tags: i === 0 ? ['launch', 'newsletter'] : ['research'] }))
  const infos = [
    { id8: 'a1b2c3d4', title: 'Launch plan for the spring newsletter', start: NOW - 5 * 3_600_000, end: NOW - 60_000, kind: 'here', began: '', snaps: 3, isHere: true, lane: 0 },
    { id8: 'e5f6a7b8', title: 'Research notes on reader interviews', start: NOW - 30 * 3_600_000, end: NOW - 26 * 3_600_000, kind: 'new', began: '', snaps: 1, isHere: false, lane: 1 },
  ]
  const events = [
    { at: NOW - 60_000, kind: 'snap', session: 'a1b2c3d4', reason: 'a compaction', text: 'Draft sent to the editor', path: 'a.md' },
    { at: NOW - 2 * 3_600_000, kind: 'snap', session: 'a1b2c3d4', reason: '', text: '', path: null },
    { at: NOW - 26 * 3_600_000, kind: 'hop', session: 'e5f6a7b8', reason: '', text: '', path: null, from: 'e5f6a7b8', to: 'a1b2c3d4', hop: '' },
  ]
  const archive = [
    { day: day(NOW), kind: 'done', text: 'Pick the cover photo', session: 'a1b2c3d4' },
    { day: day(NOW), kind: 'superseded', text: 'Send on Monday', session: 'a1b2c3d4' },
    { day: day(NOW), kind: 'lifted', text: 'Ask the design team', session: 'a1b2c3d4' },
    { day: '', kind: 'question', text: 'Which list gets it first?', session: 'e5f6a7b8' },
    { day: '', kind: 'other', text: 'Old note', session: 'e5f6a7b8' },
  ]
  const session = { id8: 'a1b2c3d4', title: 'Launch plan for the spring newsletter', now: 'Draft sent to the editor', hasSave: true, hasNote: true, sessions: 2, continues: null, infos, events, archive, dropped: [{ day: day(NOW), text: 'Mention the podcast', line: '- Mention the podcast' }] }
  const sq = { sub: 'timeline', tl: 'all', arc: 'all', pick: null, order: 'newest', page: 0 }
  const q = { scope: 'project', sort: 'newest', day: null, tags: [], find: null, tagStart: 0, page: 0 }
  const savesView = (extra: any) => ({ historyView: 'saves', saves: tagged, scopeCounts: { session: 1, project: 2, global: 0, all: 5 }, scopeFolders: { project: 'C:/work/example/.claude/savepoints', global: '~/.claude/savepoints' }, savesQuery: q, savesScope: 'project', ...extra })
  return [
    scene('History/saves', 'History', savesView({})),
    scene('History/saves-filtered', 'History', savesView({ savesQuery: { ...q, day: day(NOW), find: 'launch', tags: ['launch'] }, deleteArmed: 'a.md' })),
    scene('History/saves-none-match', 'History', savesView({ savesQuery: { ...q, find: 'zebra' } })),
    scene('History/saves-all', 'History', savesView({ savesScope: 'all', savesQuery: { ...q, scope: 'all' } })),
    scene('History/saves-session-empty', 'History', savesView({ saves: [], savesScope: 'session', savesQuery: { ...q, scope: 'session' }, sessionFolder: 'C:/work/example/.claude/savepoints' })),
    scene('History/saves-session-alone', 'History', savesView({ saves: [], savesScope: 'session', savesQuery: { ...q, scope: 'session' }, scopeCounts: {} })),
    scene('History/saves-global-empty', 'History', savesView({ saves: [], savesScope: 'global', savesQuery: { ...q, scope: 'global' } })),
    scene('History/saves-custom', 'History', savesView({ savesScope: 'custom', savesQuery: { ...q, scope: 'custom' }, scopeFolders: { custom: 'D:/notes' }, projectCustom: 'D:/notes' })),
    scene('History/saves-unreadable', 'History', savesView({ saves: [], isSavesUnreadable: true })),
    scene('History/session', 'History', { historyView: 'session', session, sessQuery: sq }),
    scene('History/session-picked', 'History', { historyView: 'session', session: { ...session, continues: 'e5f6a7b8', sessions: 1 }, sessQuery: { ...sq, pick: 'a1b2c3d4', tl: 'hops' } }),
    scene('History/session-empty-tl', 'History', { historyView: 'session', session: { ...session, events: [] }, sessQuery: sq }),
    scene('History/session-archive', 'History', { historyView: 'session', session, sessQuery: { ...sq, sub: 'archive' } }),
    scene('History/session-archive-empty', 'History', { historyView: 'session', session: { ...session, archive: [] }, sessQuery: { ...sq, sub: 'archive' } }),
    scene('History/session-dropped', 'History', { historyView: 'session', session, sessQuery: { ...sq, sub: 'dropped' } }),
    scene('History/session-dropped-empty', 'History', { historyView: 'session', session: { ...session, dropped: [] }, sessQuery: { ...sq, sub: 'dropped' } }),
    scene('History/no-save', 'History', { historyView: 'session', session: null }),
    scene('History/saves-project-empty', 'History', savesView({ saves: [], saveFolder: '', scopeFolders: {} })),
    scene('History/saves-own-folder', 'History', savesView({ savesScope: 'session', savesQuery: { ...q, scope: 'session' }, saves: saves.map(r => ({ ...r, mtimeMs: r.mtimeMs - 3 * 86_400_000 })), saveFolder: 'D:/notes/chats', sessionFolder: 'D:/notes/chats', scopeFolders: { session: 'D:/notes/chats' }, projectCustom: 'D:/notes' })),
    scene('History/session-one', 'History', { historyView: 'session', session: { ...session, sessions: 1, infos: infos.slice(0, 1), events: [] }, sessQuery: { ...sq, tl: 'hops' } }),
    scene('Saving/paused-undo', 'Saving', { isPaused: true, undo: { label: 'Save point 80%', field: 'autoBankAt' }, lastSaveMs: NOW - 60 * 60_000, lastSaveName: '2026-11-24-example.md', live: { ctx: null, cacheLeft: null, cacheTtl: null, warmToday: 0, warmHours: [], judge: null }, opts: { ...opts, bankMode: 'off', usagePrompt: 'off' } }),
    scene('Saving/last-unnamed', 'Saving', { lastSaveMs: NOW - 3 * 86_400_000 }),
    scene('Cost/cooling', 'Cost', { cache: { temp: 'cooling', left: 120_000, ttl: 300_000, isWarming: false, coolsAt: NOW + 120_000, isForkable: false, lastReplyAt: NOW - 400_000, isShortChat: true }, opts: { ...opts, keepWarm: 'off' } }),
    scene('Cost/cold', 'Cost', { cache: { temp: 'cold', left: 0, ttl: 300_000, isWarming: false, coolsAt: null, isForkable: false }, opts: { ...opts, keepWarm: 'off' }, live: { ctx: 12, cacheLeft: null, cacheTtl: null, warmToday: 0, warmHours: [], judge: null } }),
    scene('Cost/unknown', 'Cost', { cache: { temp: null, left: null, ttl: null, isWarming: false, coolsAt: null, isForkable: false }, live: { ctx: 12, cacheLeft: null, cacheTtl: null, warmToday: 0, warmHours: [], judge: null } }),
    scene('Cost/warming', 'Cost', { cache: { temp: 'warm', left: 3_000_000, ttl: 3_600_000, isWarming: true, coolsAt: NOW + 3_000_000, isForkable: false, lastReplyAt: NOW - 600_000 } }),
    scene('Judge/tally', 'Judge', { opts: { ...opts, effortMode: 'auto', routeMode: 'haiku' }, live: { ctx: 12, cacheLeft: null, cacheTtl: null, warmToday: 0, warmHours: [], judge: { turns: 5, low: 2, medium: 2, high: 1, routed: 1 } }, applied: 'effortMode', undo: { label: 'Effort per message Auto', field: 'effortMode' } }),
    scene('Judge/key-none', 'Judge', { opts: { ...opts, judge: 'jev' }, jevKeyFrom: null }),
    scene('Judge/key-set', 'Judge', { opts: { ...opts, judge: 'jev' }, jevKeyFrom: 'option' }),
    scene('Look/verdict-always', 'Look', { opts: { ...opts, bandVerdict: 'always', language: 'xx-unknown' }, applied: 'language' }),
    scene('About/armed', 'About', { isArmed: true, doctor: { checks, at } }),
    scene('About/doctor-run', 'About', { aboutView: 'doctor', doctor: { checks, at }, doctorArmed: armedId, doctorBusy: true }),
    ...checks.filter(c => c.fix && c.id !== armedId).map(c => scene(`About/doctor-fix-${c.id}`, 'About', { aboutView: 'doctor', doctor: { checks, at }, doctorArmed: c.id })),
    scene('About/doctor-ok', 'About', { doctor: { checks: checksOk, at } }),
    scene('About/doctor-ok-card', 'About', { aboutView: 'doctor', doctor: { checks: checksOk, at } }),
    scene('About/doctor-skip-card', 'About', { aboutView: 'doctor', doctor: { checks: checksSkip, at } }),
    scene('About/doctor-note-card', 'About', { aboutView: 'doctor', doctor: { checks: checksNote, at } }),
    scene('About/doctor-plain-card', 'About', { aboutView: 'doctor', doctor: { checks: checksPlain, at } }),
    setup('where-global', 1, { folderWhere: 'global' }),
    setup('where-set', 1, { folderWhere: 'custom', saveFolder: '' }),
    setup('where-session', 1, { folderWhere: 'session', saveFolder: 'D:/notes/chats' }),
    setup('save-point-applied', 2, { applied: 'autoBankAt', undo: { label: 'Save point 80%', field: 'autoBankAt' } }),
    setup('done-off', os.SETUP_STEPS, { opts: { ...opts, bankMode: 'off', keepWarm: 'off', effortMode: 'auto', routeMode: 'haiku' } }),
    setup('done-remind', os.SETUP_STEPS, { opts: { ...opts, bankMode: 'remind', keepWarm: 'inf', effortMode: 'auto' } }),
    setup('done-compact', os.SETUP_STEPS, { opts: { ...opts, bankMode: 'auto-compact', routeMode: 'haiku', motion: 'on' } }),
  ]
}

export function jobs(): { jobs: Job[]; unsampled: string[] } {
  const out: Job[] = []
  const { cases, unsampled } = bandCases()
  const os0: any = OS
  const usageTips = () => Object.values(US.USAGE_TIPS).map(r => tr(r))
  const drawerTips = () => Object.values((MS as any).DRAWER_TIPS as Record<string, string[]>).flat()
  for (const W of WIDTHS.band) {
    for (const c of cases) out.push(bandJob(c, W))
    for (const c of cases) if (c.v === undefined || c.v.isQueued || c.v.isMenuOpen) out.push(nativeBandJob(c, W))
    const inner = W - 2 - 2 * PAD_X
    for (const level of [80, 95] as const) {
      out.push(sceneJob(`band:usage-${level}`, W, () => US.usageScene(inner, 'dark', level, false, true, NOW + 40 * 60_000, NOW)))
      out.push(sceneJob(`band:usage-${level}-no-reset`, W, () => US.usageScene(inner, 'dark', level, false, true, undefined, NOW)))
      out.push(sceneJob(`band:usage-${level}-open`, W, () => US.usageScene(inner, 'dark', level, true, false, NOW + 26 * 3_600_000, NOW)))
    }
    const unsaved = cases.find(c => c.id === 'unsaved')
    if (unsaved) out.push({ ...bandJob(unsaved, W, usageTips), surface: 'band:usage-tips' })
    if (unsaved) out.push({ ...bandJob(unsaved, W, drawerTips), surface: 'band:drawer-tips' })
    out.push(sceneJob('band:welcome', W, () => os0.welcomeScene({ width: inner, scheme: 'dark', isMotion: false, version: '1.0.0' })))
  }
  const ms: any = MS
  for (const W of WIDTHS.drawer) {
    out.push(sceneJob('drawer:home', W, () => ms.drawerScene(menu(W, 'home'), null)))
    out.push(sceneJob('drawer:note', W, () => ms.noteScene(menu(W, 'note'), null)))
    out.push(sceneJob('drawer:saves', W, () => ms.savesScene(menu(W, 'saves'), null)))
    out.push(sceneJob('drawer:all', W, () => ms.savesScene(menu(W, 'all', { saves: { rows: saves, count: 2, bytes: 52000, page: 0, pages: 1, scope: 'all' } }), null)))
    out.push(sceneJob('drawer:settle', W, () => ms.settleScene(menu(W, 'settle', { settle: { list: [EXAMPLE_CONFLICT], index: 0, pick: 'newer', flash: null, isLoaded: true, isExample: true } }), null)))
    out.push(sceneJob('drawer:export', W, () => ms.exportScene(menu(W, 'export', { exportView: { on: { summary: true, next: true, decisions: true, notes: false, facts: true, where: false }, isHiding: false, summary: 'Launch plan for the spring newsletter', title: 'Launch plan', preview: ['Next: send the draft to the editor', 'Decisions: 4'], hidden: ['notes', 'where'], foot: '2 parts hidden', flash: null, isEmpty: false } }), null)))
    const cold = { ...cache, temp: 'cold' as const, left: 0 }
    const cooling = { ...cache, temp: 'cooling' as const, left: 600_000 }
    const flash = (id: string, key: string, kind: string) => ({ id, get label() { return (t as any)(key) }, kind })
    out.push(sceneJob('drawer:home/paused', W, () => ms.drawerScene(menu(W, 'home', { isPaused: true }), null)))
    out.push(sceneJob('drawer:home/armed', W, () => ms.drawerScene(menu(W, 'home', { armSecs: 20, flash: flash('hop', 'drawer.armed', 'armed') }), null)))
    out.push(sceneJob('drawer:home/saving', W, () => ms.drawerScene(menu(W, 'home', { flash: flash('save', 'flash.saving', 'pending') }), null)))
    out.push(sceneJob('drawer:home/remind-cold', W, () => ms.drawerScene(menu(W, 'home', { opts: { ...opts, bankMode: 'remind', continueBy: 'compact' }, cache: cold, conflicts: 2 }), null)))
    out.push(sceneJob('drawer:home/off-cooling', W, () => ms.drawerScene(menu(W, 'home', { opts: { ...opts, bankMode: 'off', keepWarm: 'off' }, cache: cooling, conflicts: 1 }), null)))
    out.push(sceneJob('drawer:home/off-warm', W, () => ms.drawerScene(menu(W, 'home', { opts: { ...opts, bankMode: 'off', keepWarm: '3h' } }), null)))
    out.push(sceneJob('drawer:home/compact-always', W, () => ms.drawerScene(menu(W, 'home', { opts: { ...opts, bankMode: 'auto-compact', saveAhead: 'off', keepWarm: 'inf' }, cache: null, saves: null }), null)))
    out.push(sceneJob('drawer:home/save-point-only', W, () => ms.drawerScene(menu(W, 'home', { opts: { ...opts, saveAhead: 'off' } }), null)))
    out.push(sceneJob('drawer:home/none', W, () => ms.drawerScene(menu(W, 'home', { saves: { rows: [], count: 0, bytes: 0, page: 0, pages: 1, scope: 'project' } }), null)))
    out.push(sceneJob('drawer:home/unread', W, () => ms.drawerScene(menu(W, 'home', { saves: { rows: [], count: 0, bytes: 0, page: 0, pages: 1, scope: 'project', isUnreadable: true } }), null)))
    const notes = [0, 1, 2, 3].map(i => ({ stamp: '18:40', text: `Note ${i + 1} about the cover photo`, line: `- 18:4${i} note ${i}` }))
    out.push(sceneJob('drawer:note/writing', W, () => ms.noteScene(menu(W, 'note', { isNoteWriting: true, notes }), null)))
    out.push(sceneJob('drawer:note/empty', W, () => ms.noteScene(menu(W, 'note', { notes: [] }), null)))
    out.push(sceneJob('drawer:saves/opened', W, () => ms.savesScene(menu(W, 'saves', { flash: flash('open:a.md', 'flash.couldNotOpen', 'refused') }), null)))
    out.push(sceneJob('drawer:saves/empty', W, () => ms.savesScene(menu(W, 'saves', { saves: { rows: [], count: 0, bytes: 0, page: 0, pages: 1, scope: 'project' } }), null)))
    out.push(sceneJob('drawer:saves/unread', W, () => ms.savesScene(menu(W, 'saves', { saves: { rows: [], count: 0, bytes: 0, page: 0, pages: 1, scope: 'project', isUnreadable: true } }), null)))
    out.push(sceneJob('drawer:all/empty', W, () => ms.savesScene(menu(W, 'all', { saves: { rows: [], count: 0, bytes: 0, page: 0, pages: 1, scope: 'all' } }), null)))
    out.push(sceneJob('drawer:all/pages', W, () => ms.savesScene(menu(W, 'all', { saves: { rows: saves, count: 12, bytes: 3_200_000, page: 1, pages: 3, scope: 'project' } }), null)))
    const real = { ...EXAMPLE_CONFLICT, older: EXAMPLE_CONFLICT.older ? { ...EXAMPLE_CONFLICT.older, id: 'D4' } : EXAMPLE_CONFLICT.older, newer: EXAMPLE_CONFLICT.newer ? { ...EXAMPLE_CONFLICT.newer, id: '' } : EXAMPLE_CONFLICT.newer }
    out.push(sceneJob('drawer:settle/real', W, () => ms.settleScene(menu(W, 'settle', { settle: { list: [real, EXAMPLE_CONFLICT], index: 0, pick: 'reword', flash: null, isLoaded: true } }), null)))
    out.push(sceneJob('drawer:settle/question', W, () => ms.settleScene(menu(W, 'settle', { settle: { list: [{ ...EXAMPLE_CONFLICT, older: null, newer: null }], index: 0, pick: 'newer', flash: null, isLoaded: true } }), null)))
    out.push(sceneJob('drawer:settle/none', W, () => ms.settleScene(menu(W, 'settle', { settle: { list: [], index: 0, pick: 'newer', flash: null, isLoaded: true } }), null)))
    out.push(sceneJob('drawer:settle/reading', W, () => ms.settleScene(menu(W, 'settle', { settle: { list: [], index: 0, pick: 'newer', flash: null, isLoaded: false } }), null)))
    out.push(sceneJob('drawer:export/empty', W, () => ms.exportScene(menu(W, 'export', { exportView: { on: {}, isHiding: false, summary: '', title: '', preview: [], hidden: [], foot: '', flash: null, isEmpty: true } }), null)))
    out.push(sceneJob('drawer:export/which', W, () => ms.exportScene(menu(W, 'export', { exportView: { on: { summary: true, next: true, decisions: true, notes: false, facts: true, where: false }, isHiding: true, summary: 'Launch plan', title: 'Launch plan', preview: ['Next: send the draft'], hidden: [], foot: '', flash: null, isEmpty: false, which: 'Launch plan, 18:40' } }), null)))
  }
  {
    const W = 900
    const cold = { ...cache, temp: 'cold' as const, left: 0 }
    out.push(sceneJob('drawer:home', W, () => ms.drawerScene(menu(W, 'home'), null)))
    out.push(sceneJob('drawer:home/paused', W, () => ms.drawerScene(menu(W, 'home', { isPaused: true }), null)))
    out.push(sceneJob('drawer:home/remind-cold', W, () => ms.drawerScene(menu(W, 'home', { opts: { ...opts, bankMode: 'remind', continueBy: 'compact' }, cache: cold, conflicts: 2 }), null)))
    out.push(sceneJob('drawer:home/compact-always', W, () => ms.drawerScene(menu(W, 'home', { opts: { ...opts, bankMode: 'auto-compact', saveAhead: 'off', keepWarm: '3h' }, cache: null, saves: null }), null)))
    out.push(sceneJob('drawer:home/none', W, () => ms.drawerScene(menu(W, 'home', { saves: { rows: [], count: 0, bytes: 0, page: 0, pages: 1, scope: 'project' } }), null)))
    out.push(sceneJob('drawer:home/conflicts', W, () => ms.drawerScene(menu(W, 'home', { conflicts: 3 }), null)))
    out.push(sceneJob('drawer:home/unread', W, () => ms.drawerScene(menu(W, 'home', { saves: { rows: [], count: 0, bytes: 0, page: 0, pages: 1, scope: 'project', isUnreadable: true } }), null)))
  }
  const ps: any = PS, os: any = OS
  for (const W of WIDTHS.pane) {
    for (const tab of ps.PANE_TABS as readonly string[]) out.push(sceneJob(`settings:${tab}`, W, () => ps.paneScene(pane('dark', W, tab))))
    out.push(sceneJob('settings:Judge/key-stored', W, () => ps.paneScene(pane('dark', W, 'Judge', { opts: { ...opts, judge: 'jev' }, jevKeyFrom: 'option' }))))
    out.push(sceneJob('settings:About/doctor', W, () => ps.paneScene(pane('dark', W, 'About', { aboutView: 'doctor' }))))
    for (let i = 0; i <= os.SETUP_STEPS; i++) out.push(sceneJob(`onboarding:${i + 1 > os.SETUP_STEPS ? 'done' : 'step-' + (i + 1)}`, W, () => os.setupScene({ ...pane('dark', W, 'Saving'), step: i, fileName: '2026-11-24-example.md', folderWhere: 'project' })))
    for (const job of paneStates(W)) out.push(job)
  }
  out.push(sceneJob('band:welcome-wide', 1600, () => os0.welcomeScene({ width: 1600 - 2 - 2 * PAD_X, scheme: 'dark', isMotion: false, version: '1.0.0' })))
  return { jobs: out, unsampled }
}

type Form = { key: string; re: RegExp; loose: RegExp; head: string; fixed: number; parts: string[] }
const reEsc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
function formsOfEntry(e: unknown): string[] {
  const text = (t: any): string[] => (typeof t === 'string' ? [t] : t && typeof t === 'object' ? [t.full, t.short].filter((x: unknown): x is string => typeof x === 'string') : [])
  if (!isPlural(e)) return text(e)
  return Object.entries(e as any).filter(([k]) => k !== 'plural' && k !== 'cap').flatMap(([, b]) => text(b))
}
const VALUE = '(?:\\u27e6[^\\u27e6\\u27e7]*\\u27e7|[^\\u27e6\\u27e7\\u00c0-\\u024f\\u1e00-\\u1eff\\u0900-\\u097f\\u3000-\\u9fff\\uff00-\\uffef])+?'
function formsOf(file: LocaleFile): Form[] {
  const out: Form[] = []
  for (const [key, e] of Object.entries(file.messages)) {
    for (const f of formsOfEntry(e)) {
      if (!f.startsWith(OPEN)) continue
      const parts = f.split(new RegExp(SLOT.source, 'g')).filter((_, i) => i % 2 === 0)
      const loose = parts.map(x => reEsc(x.replace(/\s+/g, '')))
      out.push({ key, re: new RegExp('^' + parts.map(reEsc).join('[\\s\\S]+?') + '$'), loose: new RegExp('^' + loose.join('[\\s\\S]+?') + '$'), head: parts[0]!, fixed: parts.join('').length, parts })
    }
  }
  return out
}

type Span = { text: string; kind: 'whole' | 'cut' | 'open' | 'close' | 'middle'; end: number }
function spans(s: string, isInWrap = false): Span[] {
  const out: Span[] = []
  if (isInWrap && !s.includes(OPEN) && !s.includes(CLOSE)) return [{ text: s, kind: 'middle', end: s.length }]
  let depth = 0, start = -1
  for (let i = 0; i < s.length; i++) {
    if (s[i] === OPEN) { if (depth === 0) start = i; depth++ }
    else if (s[i] === CLOSE) {
      if (depth === 0) out.push({ text: s.slice(0, i + 1), kind: 'close', end: i + 1 })
      else if (--depth === 0) out.push({ text: s.slice(start, i + 1), kind: 'whole', end: i + 1 })
    }
  }
  if (depth > 0) {
    const rest = s.slice(start)
    out.push({ text: rest, kind: rest.endsWith('…') ? 'cut' : 'open', end: s.length })
  }
  return out
}
function best(found: Form[]): string[] {
  const top = Math.max(0, ...found.map(f => f.fixed))
  return [...new Set(found.filter(f => f.fixed >= top * 0.5).map(f => f.key))]
}
function keysOf(text: string, isCut: boolean, forms: Form[], isLoose = false): string[] {
  if (isLoose) {
    const bare = text.replace(/\s+/g, '')
    return best(forms.filter(f => f.loose.test(bare)))
  }
  if (!isCut) return best(forms.filter(f => f.re.test(text)))
  const pre = text.slice(0, -1).trimEnd()
  const scored = forms.map(f => ({ key: f.key, score: prefixScore(pre, f.parts) })).filter(x => x.score > OPEN.length)
  const top = Math.max(0, ...scored.map(x => x.score))
  return [...new Set(scored.filter(x => x.score === top).map(x => x.key))]
}

export function prefixScore(pre: string, parts: string[]): number {
  let pos = 0
  let score = 0
  for (let k = 0; k < parts.length; k++) {
    const part = parts[k]!
    if (k > 0) {
      if (pos + 1 > pre.length) return score
      if (part === '') continue
      const at = pre.indexOf(part, pos + 1)
      if (at < 0) {
        for (let s = pos + 1; s < pre.length; s++) if (part.startsWith(pre.slice(s))) return score + (pre.length - s)
        return score
      }
      pos = at
    }
    const rest = pre.slice(pos)
    if (rest.length <= part.length) return part.startsWith(rest) ? score + rest.length : -1
    if (!rest.startsWith(part)) return -1
    score += part.length
    pos += part.length
  }
  return pos === pre.length ? score : -1
}
function innerSpans(s: string): { text: string; end: number }[] {
  const out: { text: string; end: number }[] = []
  const open: number[] = []
  for (let i = 1; i < s.length - 1; i++) {
    if (s[i] === OPEN) open.push(i)
    else if (s[i] === CLOSE && open.length) {
      const at = open.pop()!
      out.push({ text: s.slice(at, i + 1), end: i + 1 })
    }
  }
  return out
}
const outside = (s: string) => s.replace(/⟦[^⟦⟧]*(?:⟧|$)/g, ' ').replace(/^[^⟦]*⟧/, ' ')

export type Status = 'fits' | 'truncated' | 'wrapped' | 'overflow'
export type Hit = { key: string; locale: string; surface: string; width: number; site: Site; slotW: number | null; textW: number; status: Status; mustFit: boolean }
export type KeyRow = { key: string; mustFit: boolean; worst: Status; uses: number; worstHit: Hit | null }
export type FitReport = { locales: string[]; surfaces: number; drawn: number; keysInCatalog: number; keysCovered: string[]; keysNotDrawn: string[]; hits: Hit[]; keys: KeyRow[]; failures: Hit[]; unattributed: string[]; unkeyed: Record<string, string[]>; unsampled: string[]; errors: string[] }

export const MUST_FIT_KEY = /^(action|button|btn|confirm|flash)\.|\.(word|l1|line1|button|btn|confirm|label)$|^band\.(word|state)\.|^drawer\.act\.|^drawer\.(open|remove|armed|scope\.project|scope\.all|all|all\.count|settleN)$/
const MUST_FIT_SITE: ReadonlySet<Site> = new Set(['band-word', 'band-line1', 'button'])
const RANK: Record<Status, number> = { fits: 0, wrapped: 1, overflow: 2, truncated: 3 }

export async function runFit(o: { locales?: readonly PseudoTag[]; only?: (surface: string) => boolean; extra?: Job[] } = {}): Promise<FitReport> {
  const locales = o.locales ?? PSEUDO_TAGS
  const raw = pseudoLocales()
  const files = Object.fromEntries(PSEUDO_TAGS.map(t => [t, distinctLocale(raw[t])])) as Record<PseudoTag, LocaleFile>
  const host = fakeHost(Object.fromEntries(locales.map(t => [`${t}.json`, JSON.stringify(files[t])])))
  const hits: Hit[] = []
  const unkeyed: Record<string, Set<string>> = {}
  const errors: string[] = []
  const { jobs: all, unsampled } = jobs()
  const list = [...(o.only ? all.filter(j => o.only!(j.surface)) : all), ...(o.extra ?? [])]
  const drawnSurfaces = new Set<string>()
  const unattributed = new Set<string>()
  const restore = instrument()
  resetI18nForTest()
  try {
    await loadLocales(host)
    for (const tag of locales) {
      if (!(await setLanguage(host, tag))) { errors.push(`${tag}: the core did not switch to it`); continue }
      const forms = formsOf(files[tag])
      for (const job of list) {
        let runs: Run[]
        try {
          runs = job.draw()
        } catch (e: any) {
          errors.push(`${tag} ${job.surface} ${job.width}: ${String(e?.message ?? e).slice(0, 160)}`)
          continue
        }
        drawnSurfaces.add(job.surface)
        let pending: { text: string; run: Run } | null = null
        for (const r of runs) {
          for (const w of outside(r.raw).match(/[A-Za-z][A-Za-z'’-]{2,}(?:\s+[A-Za-z][A-Za-z'’-]*)*/g) ?? []) (unkeyed[job.surface] ??= new Set()).add(w)
          const cutAt = r.shown !== r.raw ? r.shown.replace(/…$/, '').trimEnd().length : r.slot !== null && r.w > r.slot + 0.01 ? 0 : Infinity
          const drawnW = r.slot === null ? r.w : Math.min(r.w, r.slot)
          const isOver = r.isBoxBad === true || (r.x !== null && (r.x < -0.5 || r.x + drawnW > r.frameW + 0.5))
          for (const sp of spans(r.raw, pending !== null)) {
            if (sp.kind === 'open') { pending = { text: sp.text, run: r }; continue }
            if (sp.kind === 'middle') { if (pending) pending.text += sp.text; continue }
            if (sp.kind === 'close') {
              if (!pending) continue
              const text = `${pending.text}${sp.text}`
              for (const key of keysOf(text, false, forms, true)) add(key, tag, pending.run, 'wrapped')
              pending = null
              continue
            }
            const st: Status = sp.kind === 'cut' || sp.end > cutAt ? 'truncated' : isOver ? 'overflow' : 'fits'
            const found = keysOf(sp.text, sp.kind === 'cut', forms)
            const isAmbiguous = sp.kind === 'cut' && r.isGuess === true && found.length > 1
            if ((found.length === 0 || isAmbiguous) && sp.kind === 'cut') unattributed.add(`[${tag}] ${job.surface} @${job.width}: ${sp.text}`)
            if (!isAmbiguous) for (const key of found) add(key, tag, r, st)
            if (sp.kind === 'whole') {
              const startAt = sp.end - sp.text.length
              for (const inner of innerSpans(sp.text)) {
                const ist: Status = startAt + inner.end > cutAt ? 'truncated' : 'fits'
                for (const key of keysOf(inner.text, false, forms)) add(key, tag, { ...r, site: 'text' }, ist)
              }
            }
          }
        }
      }
    }
  } finally {
    restore()
    resetI18nForTest()
  }
  function add(key: string, locale: string, r: Run, status: Status) {
    const mustFit = MUST_FIT_KEY.test(key) || MUST_FIT_SITE.has(r.site)
    hits.push({ key, locale, surface: r.surface, width: r.width, site: r.site, slotW: r.slot === null ? null : Math.round(r.slot * 10) / 10, textW: Math.round(r.w * 10) / 10, status, mustFit })
  }
  const byKey = new Map<string, KeyRow>()
  for (const h of hits) {
    const row = byKey.get(h.key) ?? { key: h.key, mustFit: false, worst: 'fits' as Status, uses: 0, worstHit: null }
    row.uses++
    row.mustFit ||= h.mustFit
    if (row.worstHit === null || RANK[h.status] > RANK[row.worst]) { row.worst = h.status; row.worstHit = h }
    byKey.set(h.key, row)
  }
  const keys = [...byKey.values()].sort((a, b) => (a.key < b.key ? -1 : 1))
  const catalog = Object.keys(EN)
  const covered = keys.map(k => k.key)
  return {
    locales: [...locales],
    surfaces: drawnSurfaces.size,
    drawn: list.length * locales.length,
    keysInCatalog: catalog.length,
    keysCovered: covered,
    keysNotDrawn: catalog.filter(k => !byKey.has(k) && formsOfEntry((EN as any)[k]).some(f => letters(f) > 0)),
    hits,
    keys,
    failures: hits.filter(h => h.mustFit && (h.status === 'truncated' || h.status === 'overflow')),
    unattributed: [...unattributed],
    unkeyed: Object.fromEntries(Object.entries(unkeyed).map(([s, w]) => [s, [...w].slice(0, 12)])),
    unsampled,
    errors,
  }
}

export type KnownCuts = ReadonlyMap<string, readonly [number, 'truncated' | 'overflow']>
export function cutDrift(hits: readonly Hit[], known: KnownCuts, keyRe: RegExp): { unknown: string[]; gone: string[]; spread: string[] } {
  const seen = new Map<string, { surfaces: Set<string>; status: 'truncated' | 'overflow' }>()
  for (const h of hits) {
    if (!keyRe.test(h.key) || (h.status !== 'truncated' && h.status !== 'overflow')) continue
    const k = `${h.key} [${h.locale}] @${h.width}`
    const v = seen.get(k) ?? { surfaces: new Set<string>(), status: 'truncated' as const }
    v.surfaces.add(h.surface)
    if (h.status === 'overflow') v.status = 'overflow'
    seen.set(k, v)
  }
  const spread: string[] = []
  for (const [k, v] of seen) {
    const was = known.get(k)
    if (was && (v.surfaces.size > was[0] || (v.status === 'overflow' && was[1] === 'truncated'))) spread.push(`${k}: ${v.surfaces.size} surfaces, ${v.status}`)
  }
  return { unknown: [...seen.keys()].filter(k => !known.has(k)), gone: [...known.keys()].filter(k => !seen.has(k)), spread }
}

export function summary(r: FitReport, isAll = false): string {
  const out: string[] = []
  out.push(`l10n fit: ${r.locales.join(', ')} · ${r.surfaces} surfaces · ${r.drawn} draws`)
  out.push(`keys: ${r.keysCovered.length} drawn of ${r.keysInCatalog} in the catalog${r.keysNotDrawn.length ? `; ${r.keysNotDrawn.length} not drawn yet (${r.keysNotDrawn.slice(0, 6).join(', ')}${r.keysNotDrawn.length > 6 ? ', …' : ''})` : ''}`)
  const bad = r.keys.filter(k => k.worst !== 'fits')
  out.push(`mustFit failures: ${r.failures.length}${r.failures.length ? '' : ' (none)'}`)
  for (const f of r.failures.slice(0, 40)) out.push(`  FAIL ${f.key} [${f.locale}] ${f.surface} @${f.width}: ${f.status}, text ${f.textW} px in ${f.slotW ?? 'frame'} px`)
  out.push(`report-only: ${bad.filter(k => !(r.failures.some(f => f.key === k.key))).length} keys cut, wrapped or past the frame (mustFit keys count here only when they wrap)`)
  for (const k of isAll ? r.keys : bad) {
    const h = k.worstHit
    out.push(`  ${k.worst.padEnd(9)} ${k.key}${k.mustFit ? ' (mustFit)' : ''} · ${k.uses} uses${h ? ` · worst ${h.locale} ${h.surface} @${h.width}: ${h.textW}/${h.slotW ?? 'frame'} px` : ''}`)
  }
  const surfaces = Object.keys(r.unkeyed).length
  if (surfaces) out.push(`English not keyed yet: on ${surfaces} surfaces (see unkeyed in the JSON)`)
  if (r.unattributed.length) { out.push(`cuts no key could be named for: ${r.unattributed.length}`); for (const u of r.unattributed.slice(0, 10)) out.push(`  ${u}`) }
  if (r.unsampled.length) out.push(`band rows with no sample snapshot: ${r.unsampled.join(', ')}`)
  if (r.errors.length) { out.push(`draw errors: ${r.errors.length}`); for (const e of r.errors.slice(0, 10)) out.push(`  ${e}`) }
  return out.join('\n')
}

async function main(argv: string[]) {
  const r = await runFit()
  const con = (globalThis as any).console
  con.log(argv.includes('--json') ? JSON.stringify(r, null, 1) : summary(r, argv.includes('--all')))
  return r.failures.length === 0 && r.errors.length === 0 && r.unsampled.length === 0
}
const proc: any = (globalThis as any).process
if (proc?.argv?.[1] && /l10n-fit\.ts$/.test(String(proc.argv[1]))) {
  main(proc.argv.slice(2)).then(ok => { proc.exitCode = ok ? 0 : 1 }, e => { (globalThis as any).console.error(e); proc.exitCode = 2 })
}
