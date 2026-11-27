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

// The usage prompt: once per usage window, a row under the band offers a
// save when the five-hour or weekly limit is close. No numbers are shown.

import { CELL, Scene, palette, textW, type Region, type VisBox } from './svg-kit'
import { clock, date, ref, snapshot, t, ts, type MessageRef } from './i18n/index'

export type Limit = { kind: string; pct: number; resetsAt: number }
export type UsageLevel = 80 | 95
export type UsagePrompt = { kind: string; level: UsageLevel; resetsAt: number }
export type UsageStore = { readings: Limit[]; dismissed: string[] }
export const USAGE_KEY = 'savepoint:usage'
const KINDS = new Set(['five_hour', 'seven_day'])

// Pure: epoch ms from a number (s or ms) or a date string; null if unreadable.
function toMs(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v) && v > 0) return v < 1e12 ? v * 1000 : v
  if (typeof v === 'string') { const ms = Date.parse(v); return Number.isFinite(ms) ? ms : null }
  return null
}

// Pure: the five-hour and weekly readings from a usage reply.
export function readLimits(raw: any): Limit[] {
  const list = Array.isArray(raw?.rateLimits) ? raw.rateLimits : []
  const out: Limit[] = []
  for (const w of list) {
    const pct = Number(w?.percentUsed)
    const at = toMs(w?.resetsAt)
    if (!KINDS.has(String(w?.kind)) || !Number.isFinite(pct) || at === null) continue
    out.push({ kind: String(w.kind), pct, resetsAt: at })
  }
  return out
}

const dkey = (kind: string, resetsAt: number, level: UsageLevel) => `${kind}:${resetsAt}:${level}`

// Pure: drops every reading and dismissal whose window has reset.
export function prune(st: UsageStore, now: number): UsageStore {
  return {
    readings: st.readings.filter(r => r.resetsAt > now),
    dismissed: st.dismissed.filter(k => Number(k.split(':')[1]) > now),
  }
}

// Pure: new readings replace the old ones of the same kind.
export function merge(st: UsageStore, fresh: Limit[], now: number): UsageStore {
  const kinds = new Set(fresh.map(f => f.kind))
  return prune({ readings: [...st.readings.filter(r => !kinds.has(r.kind)), ...fresh], dismissed: st.dismissed }, now)
}

// Pure: the prompt to show now, or null. Once per usage window: dismissing
// either level hides the row until that window resets.
export function promptOf(st: UsageStore, now: number, isOn: boolean): UsagePrompt | null {
  if (!isOn) return null
  let best: UsagePrompt | null = null
  for (const r of st.readings) {
    if (r.resetsAt <= now) continue
    const level: UsageLevel | null = r.pct >= 95 ? 95 : r.pct >= 80 ? 80 : null
    if (level === null || st.dismissed.some(k => k.startsWith(`${r.kind}:${r.resetsAt}:`))) continue
    if (!best || level > best.level) best = { kind: r.kind, level, resetsAt: r.resetsAt }
  }
  return best
}

// Pure: the prompt marked as answered for its window.
export function dismiss(st: UsageStore, pr: UsagePrompt): UsageStore {
  const k = dkey(pr.kind, pr.resetsAt, pr.level)
  return st.dismissed.includes(k) ? st : { ...st, dismissed: [...st.dismissed, k] }
}

function readStore(raw: any): UsageStore {
  const readings = Array.isArray(raw?.readings) ? raw.readings.filter((r: any) => typeof r?.kind === 'string' && Number.isFinite(r?.pct) && Number.isFinite(r?.resetsAt)) : []
  const dismissed = Array.isArray(raw?.dismissed) ? raw.dismissed.filter((k: any) => typeof k === 'string') : []
  return { readings, dismissed }
}

// Session state: the last readings and dismissals, kept in $.store.
let st: UsageStore = { readings: [], dismissed: [] }
let isLoaded = false

export function usageState() {
  return st
}
export function setUsageState(next: UsageStore) {
  st = next
  isLoaded = true
}

async function load($: any) {
  if (isLoaded) return
  isLoaded = true
  const raw = await $.store.get(USAGE_KEY).catch(() => null)
  st = prune(readStore(raw), Date.now())
}

// Pure: ours joined with what another session stored: dismissals from both,
// our readings plus theirs for kinds we have none of; reset windows dropped.
export function joinStores(ours: UsageStore, theirs: UsageStore, now: number): UsageStore {
  const kinds = new Set(ours.readings.map(r => r.kind))
  const readings = [...ours.readings, ...theirs.readings.filter(r => !kinds.has(r.kind))]
  const dismissed = [...new Set([...ours.dismissed, ...theirs.dismissed])]
  return prune({ readings, dismissed }, now)
}

// Read, join, write: another session's dismissal is never erased.
async function keep($: any) {
  const raw = await $.store.get(USAGE_KEY).catch(() => null)
  st = joinStores(st, readStore(raw), Date.now())
  await $.store.set(USAGE_KEY, st).catch(() => undefined)
}

// Reads the limits (or takes a measure event's payload). Off: reads nothing.
// True when the prompt to show changed.
export async function noteUsage($: any, isOn: boolean, payload?: any): Promise<boolean> {
  if (!isOn) return false
  await load($)
  const raw = payload ?? (await $.session.usage().catch(() => null))
  const fresh = readLimits(raw)
  const now = Date.now()
  const before = JSON.stringify(promptOf(st, now, true))
  const next = fresh.length ? merge(st, fresh, now) : prune(st, now)
  const isStored = JSON.stringify(next) !== JSON.stringify(st)
  st = next
  if (isStored) await keep($)
  return JSON.stringify(promptOf(st, now, true)) !== before
}

export async function dismissUsage($: any, pr: UsagePrompt) {
  st = dismiss(st, pr)
  await keep($)
}

export function usageKey(now: number, isOn: boolean) {
  return JSON.stringify(promptOf(st, now, isOn))
}

// Hover tips for the row's controls, drawn with tr() in the band text line.
export const USAGE_TIPS: Record<string, MessageRef> = {
  'usage-save': ref('usage.tip.save'),
  'usage-pause': ref('usage.tip.pause'),
  'usage-close': ref('usage.tip.close'),
}

// The row's two lines of text: bold lead, then the rest (also the picture's alt text).
export const usageHead = (level: UsageLevel) => (level === 95 ? t('usage.head.soon') : t('usage.head.near'))
export const usageRest = (level: UsageLevel) => (level === 95 ? t('usage.rest.soon') : t('usage.rest.near'))

const U = { rowH: 40, gapTop: 4, tintH: 36, r: 8, pad: 8, icon: 16, textX: 32, btnGap: 6, closeD: 28 }
export const USAGE_ROW_H = U.rowH
const TXT = 12.5

// Pure: the usage row picture, W x 40. isOpen drops its Save now:
// the drawer's own Save now carries the due ring. hasPause: keep warm is on.
// When the usage window resets, local time: "Resets at 16:40.", or with the
// weekday when it is not today: "Resets Thu 09:00."
export function resetWords(resetsAt: number, now = Date.now(), isShort = false) {
  const isToday = new Date(resetsAt).toDateString() === new Date(now).toDateString()
  // English keeps its 24-hour clock; elsewhere the language's own hour and
  // minute ("16:40", "16 h 40" in Canadian French).
  const time = snapshot().tag === 'en' ? clock(resetsAt) : date(resetsAt, { hour: 'numeric', minute: '2-digit' })
  if (isToday) return isShort ? ts('usage.resets.today', { time }) : t('usage.resets.today', { time })
  const day = date(resetsAt, { weekday: 'short' })
  return isShort ? ts('usage.resets.day', { day, time }) : t('usage.resets.day', { day, time })
}

// A narrow row keeps every control: first the full words, then the short
// forms, then the reset time on a second line under the lead. A row too
// narrow for that drops the reset time, never Pause keep warm.
export function usageScene(W: number, scheme: 'dark' | 'light', level: UsageLevel, isOpen: boolean, hasPause: boolean, resetsAt?: number, now = Date.now()) {
  const r = usageDraw(W, scheme, level, isOpen, hasPause, resetsAt, now, 'full')
  if (r.isRest || !hasPause || level !== 80 || typeof resetsAt !== 'number') return r
  const short = usageDraw(W, scheme, level, isOpen, true, resetsAt, now, 'short')
  if (short.isRest) return short
  const two = usageDraw(W, scheme, level, isOpen, true, resetsAt, now, 'two')
  // Still too narrow: the controls stay and the reset time goes.
  return two.isRest ? two : short
}

type UsageForm = 'full' | 'short' | 'two'
function usageDraw(W: number, scheme: 'dark' | 'light', level: UsageLevel, isOpen: boolean, hasPause: boolean, resetsAt: number | undefined, now: number, form: UsageForm) {
  const isShort = form !== 'full'
  const p = palette(scheme)
  const s = new Scene(W, U.rowH, p, false)
  const ty = U.gapTop
  const th = U.tintH
  const [bg, fg] = level === 95 ? p.tint.a : [p.accS, p.acc]
  s.parts.push(`<rect x="0" y="${ty}" width="${W}" height="${th}" rx="${U.r}" fill="${bg}"></rect>`)
  s.icon('alert', U.pad, ty + (th - U.icon) / 2, U.icon, fg)
  const cx = W - 2 - U.closeD
  s.iconAction('usage-close', cx, ty, th, 'x', 'quiet', U.closeD, p.t2)
  let xEnd = cx - U.btnGap
  if (level === 80 && hasPause) xEnd -= s.pill('usage-pause', xEnd, ty, th, isShort ? ts('usage.action.pause') : t('usage.action.pause'), { anchor: 'end' }) + U.btnGap
  const saveW = isOpen ? -U.btnGap : s.pill('usage-save', xEnd, ty, th, isShort ? ts('usage.action.save') : t('usage.action.save'), { kind: 'primary', anchor: 'end', icon: 'save' })
  const btnStart = xEnd - saveW
  const room = btnStart - 12 - U.textX
  const b = usageHead(level)
  const rest = typeof resetsAt === 'number' ? resetWords(resetsAt, now, form !== 'full') : usageRest(level)
  if (form === 'two') {
    // Lead on the first line, the reset time under it; both must fit whole.
    const isRest = room >= textW(b, TXT, true) && room >= textW(rest, TXT)
    if (isRest) {
      s.text(U.textX, ty + 1, th / 2, b, { size: TXT, bold: true, color: p.t1 })
      s.text(U.textX, ty + th / 2 - 1, th / 2, rest, { size: TXT, color: p.t2 })
    }
    const textEnd = U.textX + Math.max(textW(b, TXT, true), textW(rest, TXT))
    return { svg: s.svg(), parts: s.parts.join(''), regions: s.regions as Region[], vis: s.vis as Record<string, VisBox>, btnStart, textEnd, isRest, cols: Math.round(W / CELL) }
  }
  const bw = Math.min(textW(b, TXT, true), Math.max(0, room))
  s.text(U.textX, ty, th, b, { size: TXT, bold: true, color: p.t1, maxW: Math.max(0, room) })
  const restRoom = room - bw - 4
  const isRest = restRoom > textW(rest, TXT)
  if (isRest) s.text(U.textX + bw + 4, ty, th, rest, { size: TXT, color: p.t2 })
  const textEnd = U.textX + bw + (isRest ? 4 + textW(rest, TXT) : 0)
  return { svg: s.svg(), parts: s.parts.join(''), regions: s.regions as Region[], vis: s.vis as Record<string, VisBox>, btnStart, textEnd, isRest, cols: Math.round(W / CELL) }
}

// The 80% row drawn at a band width of 560, then its geometry scaled into w
// and moved to x, y: plain parts of the caller's picture, with real
// coordinates (no nested svg, no group transform on the texts) and no click
// regions. Off dims it.
export const PREVIEW_W = 560
const X_ATTRS = new Set(['x', 'cx', 'x1', 'x2'])
const Y_ATTRS = new Set(['y', 'cy', 'y1', 'y2'])
const K_ATTRS = new Set(['width', 'height', 'rx', 'ry', 'r', 'font-size', 'letter-spacing'])
export function scaleParts(parts: string, x: number, y: number, k: number) {
  const n = (v: number) => String(Math.round(v * 100) / 100)
  return parts
    .replace(/transform="translate\(([-\d.]+) ([-\d.]+)\) scale\(([-\d.]+)\)"/g, (_, a, b, c) => `transform="translate(${n(x + Number(a) * k)} ${n(y + Number(b) * k)}) scale(${Math.round(Number(c) * k * 1e4) / 1e4})"`)
    .replace(/ ([a-z][a-z0-9-]*)="([-\d.]+)"/g, (m, name, v) => {
      const num = Number(v)
      if (X_ATTRS.has(name)) return ` ${name}="${n(x + num * k)}"`
      if (Y_ATTRS.has(name)) return ` ${name}="${n(y + num * k)}"`
      if (K_ATTRS.has(name)) return ` ${name}="${n(num * k)}"`
      return m
    })
}
// Never larger than life: a room wider than 560 draws the row at its own width.
export const previewH = (w: number) => (U.rowH * w) / Math.max(PREVIEW_W, w)
export function usagePreview(scheme: 'dark' | 'light', x: number, y: number, w: number, isOff: boolean) {
  const rowW = Math.max(PREVIEW_W, w)
  const k = w / rowW
  const h = U.rowH * k
  const parts = scaleParts(usageScene(rowW, scheme, 80, false, true).parts, x, y, k)
  return { h, svg: `<g${isOff ? ' opacity="0.38"' : ''}>${parts}</g>` }
}
