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

// Pure views behind the Saves and Session tabs, and the band's long-run line.
// No engine imports: the pane scenes and offline renders use these. Words
// come from the i18n catalog when read, so a language switch reaches them.
import { clock, count, date, snapshot, t, ts } from './i18n/index'

export type SaveItem = { path: string; title: string; mtimeMs: number; bytes: number; project: string; tags?: string[]; session?: string }
export type SavesSort = 'newest' | 'oldest' | 'largest' | 'az'
export type SavesScope = 'session' | 'project' | 'global' | 'custom' | 'all'
export type SavesQuery = { scope: SavesScope; sort: SavesSort; day: string | null; tags: string[]; find: string | null; tagStart: number; page: number }

export const SAVES_QUERY: SavesQuery = { scope: 'project', sort: 'newest', day: null, tags: [], find: null, tagStart: 0, page: 0 }
// Getters: each read gives the shown language's words.
export const SORTS: [SavesSort, string, string][] = [
  ['newest', '', ''], ['oldest', '', ''], ['largest', '', ''], ['az', '', ''],
].map(([id]) => {
  const row = [id] as unknown as [SavesSort, string, string]
  Object.defineProperty(row, 1, { get: () => sortWord(id as SavesSort, false), enumerable: true })
  Object.defineProperty(row, 2, { get: () => sortWord(id as SavesSort, true), enumerable: true })
  return row
})
function sortWord(id: SavesSort, isShort: boolean) {
  if (id === 'newest') return t('views.sort.newest')
  if (id === 'oldest') return t('views.sort.oldest')
  if (id === 'largest') return isShort ? ts('views.sort.largest') : t('views.sort.largest')
  return t('views.sort.az')
}
export const PER_PAGES = [5, 10, 20, 50]
// The four scope names match the drawer's.
const scopePair = (full: () => string, short: () => string): [string, string] => {
  const pair = [] as unknown as [string, string]
  Object.defineProperty(pair, 0, { get: full, enumerable: true })
  Object.defineProperty(pair, 1, { get: short, enumerable: true })
  return pair
}
export const SCOPE_LABELS: Record<SavesScope, [string, string]> = {
  session: scopePair(() => t('views.scope.session'), () => ts('views.scope.session')),
  project: scopePair(() => t('views.scope.project'), () => ts('views.scope.project')),
  global: scopePair(() => t('views.scope.global'), () => t('views.scope.global')),
  custom: scopePair(() => t('views.scope.custom'), () => t('views.scope.custom')),
  all: scopePair(() => t('views.scope.all'), () => ts('views.scope.all')),
}

const p2 = (n: number) => String(n).padStart(2, '0')
export function dayOf(ms: number) {
  const d = new Date(ms)
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`
}
export function hhmmOf(ms: number) {
  return clock(ms)
}
// English keeps its fixed short names; other languages take Intl's.
const isEnglish = () => snapshot().tag === 'en'
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
function dateOfDay(day: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day)
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null
}
// "Sun 23 Nov" (or "23 Nov" short) for a local day.
export function dayLabel(day: string, isShort = false) {
  const d = dateOfDay(day)
  if (!d) return day
  if (!isEnglish()) return date(d.getTime(), isShort ? { day: 'numeric', month: 'short' } : { weekday: 'short', day: 'numeric', month: 'short' })
  return isShort ? `${d.getDate()} ${MONTHS[d.getMonth()]}` : `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`
}

// The short day for inside a sentence: some languages end it with a period
// ("26 nov.", "26. Nov."); the sentence brings its own, so a trailing one
// is dropped.
export const bareDay = (day: string) => dayLabel(day, true).replace(/\.$/u, '')

// A tag that only names the project or savepoint itself says nothing here.
const norm = (x: string) => x.toLowerCase().replace(/[^a-z0-9]+/g, '')
export function isQuietTag(tag: string, project = '') {
  const t = norm(tag)
  return t === '' || t === 'savepoint' || t === 'savepoints' || (project !== '' && t === norm(project))
}
export function tagsShown(row: SaveItem) {
  return (row.tags ?? []).filter(t => !isQuietTag(t, row.project))
}

export function sortSaves(rows: readonly SaveItem[], sort: SavesSort): SaveItem[] {
  const out = [...rows]
  if (sort === 'oldest') return out.sort((a, b) => a.mtimeMs - b.mtimeMs || a.path.localeCompare(b.path))
  if (sort === 'largest') return out.sort((a, b) => b.bytes - a.bytes || b.mtimeMs - a.mtimeMs)
  if (sort === 'az') return out.sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }) || b.mtimeMs - a.mtimeMs)
  return out.sort((a, b) => b.mtimeMs - a.mtimeMs || a.path.localeCompare(b.path))
}

// Find: every word must appear in the title, a tag, the file name, the session or the project.
export function matchFind(row: SaveItem, find: string | null) {
  const words = String(find ?? '').toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0) return true
  const hay = [row.title, ...(row.tags ?? []), row.path.split(/[\\/]/).pop() ?? '', row.session ?? '', row.project].join(' ').toLowerCase()
  return words.every(w => hay.includes(w))
}

export function hasTags(row: SaveItem, tags: readonly string[]) {
  if (tags.length === 0) return true
  const have = new Set((row.tags ?? []).map(t => t.toLowerCase()))
  return tags.every(t => have.has(t.toLowerCase()))
}

// The filters: a day, every chosen tag, the find words. `skip` leaves one out
// (the chart shows every day; the tag chips count what the other filters leave).
export function filterSaves(rows: readonly SaveItem[], q: Pick<SavesQuery, 'day' | 'tags' | 'find'>, skip?: 'day' | 'tags') {
  return rows.filter(r => (skip === 'day' || q.day === null || dayOf(r.mtimeMs) === q.day) && (skip === 'tags' || hasTags(r, q.tags)) && matchFind(r, q.find))
}

// Tags with their counts, most used first (then A to Z); quiet tags left out.
export function tagCounts(rows: readonly SaveItem[]): [string, number][] {
  const n = new Map<string, number>()
  for (const r of rows) for (const t of new Set(tagsShown(r))) n.set(t, (n.get(t) ?? 0) + 1)
  return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
}

// Saves per local day for the last `days` days, oldest first, today last.
export function perDay(rows: readonly SaveItem[], now: number, days: number) {
  const n = new Map<string, number>()
  for (const r of rows) n.set(dayOf(r.mtimeMs), (n.get(dayOf(r.mtimeMs)) ?? 0) + 1)
  const d = new Date(now)
  const out: { day: string; n: number }[] = []
  for (let i = days - 1; i >= 0; i--) {
    const key = dayOf(new Date(d.getFullYear(), d.getMonth(), d.getDate() - i, 12).getTime())
    out.push({ day: key, n: n.get(key) ?? 0 })
  }
  return out
}

// Page numbers to draw: every page when they fit, else the ends, the page and
// its neighbours, with "…" for the gaps. Pages are 0-based.
export function pageList(page: number, pages: number, slots = 7): (number | '…')[] {
  if (pages <= slots) return Array.from({ length: pages }, (_, i) => i)
  const keep = new Set([0, pages - 1, page])
  if (slots >= 7) {
    keep.add(page - 1)
    keep.add(page + 1)
    if (page <= 2) [1, 2, 3].forEach(i => keep.add(i))
    if (page >= pages - 3) [pages - 2, pages - 3, pages - 4].forEach(i => keep.add(i))
  }
  const list = [...keep].filter(i => i >= 0 && i < pages).sort((a, b) => a - b)
  const out: (number | '…')[] = []
  list.forEach((i, k) => {
    if (k > 0 && i - list[k - 1]! > 1) out.push('…')
    out.push(i)
  })
  return out
}

export function clampPage(page: number, count: number, per: number) {
  const pages = Math.max(1, Math.ceil(count / per))
  return { page: Math.min(Math.max(0, page), pages - 1), pages }
}

export type DayStat = { n: number; bytes: number; sessions: string[] }

// Per day: how many saves, their size and the sessions they came from.
export function dayStats<T extends { at: number; session?: string; bytes?: number }>(items: readonly T[]) {
  const out = new Map<string, DayStat>()
  for (const it of items) {
    const k = dayOf(it.at)
    const s = out.get(k) ?? { n: 0, bytes: 0, sessions: [] }
    s.n += 1
    s.bytes += it.bytes ?? 0
    if (it.session && !s.sessions.includes(it.session)) s.sessions.push(it.session)
    out.set(k, s)
  }
  return out
}

export type SavesListView = {
  matched: SaveItem[]
  shown: SaveItem[]
  total: number
  page: number
  pages: number
  from: number
  tags: [string, number][]
  days: Map<string, DayStat>
  isFiltered: boolean
  isByDay: boolean
}

// The list as drawn: filtered, sorted, one page of it, with tag counts and day totals.
export function savesListView(rows: readonly SaveItem[], q: SavesQuery, per: number): SavesListView {
  const matched = sortSaves(filterSaves(rows, q), q.sort)
  const { page, pages } = clampPage(q.page, matched.length, per)
  const from = page * per
  return {
    matched,
    shown: matched.slice(from, from + per),
    total: rows.length,
    page,
    pages,
    from,
    tags: tagCounts(filterSaves(rows, q, 'tags')),
    days: dayStats(matched.map(r => ({ at: r.mtimeMs, session: r.session, bytes: r.bytes }))),
    isFiltered: q.day !== null || q.tags.length > 0 || (q.find ?? '') !== '',
    isByDay: q.sort === 'newest' || q.sort === 'oldest',
  }
}

// ---------- Session tab

export type SessionKind = 'here' | 'clear' | 'new' | 'restored' | 'first'
// How a chat was continued, as an id. Session notes on disk store the English
// words of HOP_DISK (the file format, never the shown language): write them
// with hopDisk(), read them back with hopId().
export type HopId = 'clear' | 'new' | 'restore'
export const HOP_DISK = { clear: 'clear and continue', new: 'new session', restore: 'restore by wording' } as const satisfies Record<HopId, string>
export function hopDisk(id: HopId | null | undefined) {
  return id ? HOP_DISK[id] : ''
}
export function hopId(word: string | null | undefined): HopId | null {
  const k = String(word ?? '').trim().toLowerCase()
  if (k === 'clear' || k === 'new' || k === 'restore') return k
  for (const id of Object.keys(HOP_DISK) as HopId[]) if (HOP_DISK[id] === k) return id
  return null
}
// How a chat was continued, in words: the id's label, else the note's own
// words (an older or foreign note), else "a hop".
// The History timeline's hop label: one whole label per hop id, already in
// sentence case for the shown language. A hand-written kind savepoint does not
// know is save data: shown as written, first letter raised (English data).
export function hopLabel(kind: string | null | undefined) {
  const id = hopId(kind)
  if (id === 'clear') return t('views.hopLabel.clear')
  if (id === 'new') return t('views.hopLabel.new')
  if (id === 'restore') return t('views.hopLabel.restore')
  return kind ? kind.replace(/^./, c => c.toUpperCase()) : t('settings.sess.hopDefault')
}
export type SessionInfo = { id8: string; title: string; start: number; end: number; kind: SessionKind; began: string; snaps: number; isHere: boolean; lane: number }
export type TimeEvent = { at: number; kind: 'snap' | 'hop'; session: string; reason: string; text: string; path: string | null; from?: string; to?: string; hop?: string }
export type ArchiveKind = 'done' | 'superseded' | 'lifted' | 'question' | 'other'
export type ArchiveItem = { day: string; kind: ArchiveKind; text: string; session: string }
export type DroppedItem = { day: string; text: string; line: string }
export type SessionSub = 'timeline' | 'archive' | 'dropped'
export type SessionQuery = { sub: SessionSub; tl: 'all' | 'snaps' | 'hops'; arc: 'all' | ArchiveKind; pick: string | null; order: 'newest' | 'oldest'; page: number }
export const SESSION_QUERY: SessionQuery = { sub: 'timeline', tl: 'all', arc: 'all', pick: null, order: 'newest', page: 0 }
export const SESSION_PAGE = 10

// How a session began, from its "Came from" hop (none: it was the first).
export function beganAs(hop: string | null | undefined): Exclude<SessionKind, 'here'> {
  const k = String(hop ?? '').toLowerCase()
  if (k.includes('clear')) return 'clear'
  if (k.includes('new')) return 'new'
  if (k.includes('restore')) return 'restored'
  return 'first'
}

// The chip's words: full on a wide pane, one word on a narrow one.
// The kind is an id; its words come from the catalog.
export function kindLabel(kind: SessionKind, isNarrow: boolean) {
  switch (kind) {
    case 'here': return isNarrow ? ts('views.kind.here') : t('views.kind.here')
    case 'clear': return isNarrow ? ts('views.kind.clear') : t('views.kind.clear')
    case 'new': return isNarrow ? ts('views.kind.new') : t('views.kind.new')
    case 'restored': return t('views.kind.restored')
    default: return t('views.kind.first')
  }
}

export function orderSessions(infos: readonly SessionInfo[], order: 'newest' | 'oldest') {
  const out = [...infos].sort((a, b) => b.start - a.start || a.id8.localeCompare(b.id8))
  return order === 'oldest' ? out.reverse() : out
}

// "23 Nov 13:40 to now", "23 Nov 11:51 to 13:38", "21 Nov to 23 Nov".
export function rangeOf(s: SessionInfo, now: number, isShort = false) {
  const a = dayLabel(dayOf(s.start), true)
  if (isShort) return s.isHere || dayOf(s.start) === dayOf(s.end) ? t('views.range.start', { day: a, time: hhmmOf(s.start) }) : t('views.range.days', { from: isEnglish() ? a.split(' ')[0]! : a, to: dayLabel(dayOf(s.end), true) })
  if (s.isHere) return t('views.range.toNow', { day: a, time: hhmmOf(s.start) })
  if (dayOf(s.start) === dayOf(s.end)) return t('views.range.sameDay', { day: a, from: hhmmOf(s.start), to: hhmmOf(s.end) })
  void now
  return t('views.range.days', { from: a, to: dayLabel(dayOf(s.end), true) })
}

// Copy all ids: one line per session, "id8 date title", in the order shown.
export function idsText(infos: readonly SessionInfo[]) {
  return infos.map(s => `${s.id8} ${dayOf(s.start)} ${s.title}`).join(String.fromCharCode(10))
}

// The timeline as drawn: one session or all, snapshots, hops or both, a page.
export function timelineView(events: readonly TimeEvent[], q: SessionQuery, per = SESSION_PAGE) {
  const matched = events
    .filter(e => q.tl === 'all' || (q.tl === 'snaps' ? e.kind === 'snap' : e.kind === 'hop'))
    .filter(e => q.pick === null || e.session === q.pick || e.from === q.pick || e.to === q.pick)
    .sort((a, b) => b.at - a.at)
  const { page, pages } = clampPage(q.page, matched.length, per)
  return { matched, shown: matched.slice(page * per, page * per + per), page, pages, from: page * per, days: dayStats(matched) }
}

export function archiveView(items: readonly ArchiveItem[], q: SessionQuery, per = SESSION_PAGE) {
  const matched = items.filter(a => q.arc === 'all' || a.kind === q.arc).filter(a => q.pick === null || a.session === q.pick)
  const { page, pages } = clampPage(q.page, matched.length, per)
  return { matched, shown: matched.slice(page * per, page * per + per), page, pages, from: page * per }
}

// Pure: an Archive bullet as an item: its kind, its day and its words.
export function archiveItemOf(line: string, session: string): ArchiveItem | null {
  const raw = line.trim().replace(/^(?:[-*]|\d+[.)])\s+/, '')
  if (raw === '' || /^none yet$/i.test(raw)) return null
  const day = /\(archived (\d{4}-\d{2}-\d{2})/i.exec(raw)?.[1] ?? /(\d{4}-\d{2}-\d{2})/.exec(raw)?.[1] ?? ''
  // v2 lines carry their ledger status as a mark; v1 "left out" lines stay superseded.
  const kind: ArchiveKind = /\(done\b/i.test(raw)
    ? 'done'
    : /\(superseded\b/i.test(raw) || /left out of a save/i.test(raw)
      ? 'superseded'
      : /\(lifted\b/i.test(raw)
        ? 'lifted'
        : /\(answered:|passed over|from Unasked/i.test(raw)
          ? 'question'
          : 'other' // reinstated, merged into, over a cap
  const text = raw.replace(/\s*\(archived [^)]*\)\s*$/i, '').trim()
  return { day, kind, text, session }
}

// Pure: a Dropped bullet as an item (a lifted one is not dropped any more).
export function droppedItemOf(line: string): DroppedItem | null {
  const raw = line.trim().replace(/^(?:[-*]|\d+[.)])\s+/, '')
  if (raw === '' || /\(lifted\b/i.test(raw) || /^none( yet)?$/i.test(raw)) return null
  const day = /(\d{4}-\d{2}-\d{2})/.exec(raw)?.[1] ?? ''
  return { day, text: raw, line: line.trim() }
}

// Pure: the dropped item's ledger id, when its bullet carries one.
export function droppedIdOf(item: DroppedItem) {
  return /^(?:[-*]\s+)?\[(D[1-9]\d{0,3})\]/.exec(item.line)?.[1] ?? /^\[(D[1-9]\d{0,3})\]/.exec(item.text)?.[1] ?? null
}

// Pure. Bring back, after the person's second press: the Dropped bullet gets
// (lifted by [new]) and its words come back as a new ruling, so the ledger
// guard archives the dropped row as lifted and mints the ruling. Null when
// the bullet is not in the save.
export function liftDropped(saveText: string, item: DroppedItem, words: string): string | null {
  const NL = String.fromCharCode(10)
  const lines = saveText.split(/\r?\n/)
  const id = droppedIdOf(item)
  const want = item.line.trim()
  const at = lines.findIndex(l => (id ? l.startsWith(`- [${id}]`) && /^(\s|$)/.test(l.slice(id.length + 4)) : l.trim() === want))
  if (at < 0) return null
  lines[at] = `${lines[at]!.replace(/\s+$/, '')} (lifted by [new])`
  const text = words.replace(/^\[D\d+\]\s*/, '').replace(/\s*\((?:lifted|archived)[^)]*\)/gi, '').replace(/[\r\n]+/g, ' ').trim()
  const bullet = `- ${text || stubWords(item.text)} (brought back from ${id ?? 'Dropped'})`
  const h = lines.findIndex(l => /^##\s+Rulings\s*$/.test(l))
  if (h >= 0) lines.splice(h + 1, 0, bullet)
  else {
    const d = lines.findIndex(l => /^##\s+Dropped\s*$/.test(l))
    lines.splice(d >= 0 ? d : lines.length, 0, '## Rulings', bullet, '')
  }
  return lines.join(NL)
}
const stubWords = (t: string) => t.replace(/^\[D\d+\]\s*/, '').trim()

// Pure: a snapshot's reason and "Now then" from its timeline text.
export function snapParts(text: string) {
  const m = /^snapshot before\s+(.+?)(?:\s*·\s*Now then:\s*(.*))?$/i.exec(text.trim())
  return m ? { reason: m[1]!.trim(), now: (m[2] ?? '').trim() } : { reason: '', now: text.trim() }
}

// Only once the work has hops. Saves count the snapshots plus each session's
// living save.
export function longRunLine(id8: string, infos: readonly SessionInfo[], events: readonly TimeEvent[], now: number) {
  const hops = events.filter(e => e.kind === 'hop').length
  if (hops === 0 || infos.length === 0 || id8 === '') return null
  const first = Math.min(...infos.map(s => s.start).filter(x => Number.isFinite(x) && x > 0))
  if (!Number.isFinite(first)) return null
  const a = new Date(first)
  const b = new Date(now)
  const days = Math.round((new Date(b.getFullYear(), b.getMonth(), b.getDate()).getTime() - new Date(a.getFullYear(), a.getMonth(), a.getDate()).getTime()) / 86_400_000) + 1
  const saves = events.filter(e => e.kind === 'snap').length + infos.length
  return t('views.longRun', { id: id8, day: count(Math.max(1, days)), sessions: t('views.n.sessions', { n: infos.length }), hops: t('views.n.hops', { n: hops }), saves: t('views.n.saves', { n: saves }) })
}
