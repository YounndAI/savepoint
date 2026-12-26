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

import { CAPS, ID_SECTIONS, LOCATIONS, STATUSES, READING_LINE, RESTORE_LINES, SECTION_ORDER, SHORT_WIDTHS, SHORT_WORK_MESSAGES, type Kind, type Location, type Status } from './protocol'
import { isKeptLine, keptLineOf, shortenFree } from './kept'
import { redactKeys } from './transcript'

const NL = String.fromCharCode(10)
const HEAD = { facts: 'Facts', notes: 'Notes', where: 'Where', dropped: 'Dropped', changed: 'Changed since last save' } as const

export type Row = {
  id: string
  kind: Kind
  text: string
  date: string
  status: Status
  location: Location
  by: string
  session: string
  updated: string
  hash: string
  save?: string
  key?: string
  target?: string
  mark?: string
  scope?: string
}

export type Item = { id: string; kind: Kind; text: string; status: Status; location: Location; key?: string; target?: string; mark?: string; scope?: string; isKept?: true; first: Row }

const wordKey = (text: string) => text.replace(/\s+/g, ' ').trim().toLowerCase()
const plainKey = (text: string) => wordKey(text.replace(/["'“”„«»‘’`]/g, '')).replace(/[\s.,;:!?…。，；：！？]+$/, '')
const isSameItem = (kind: Kind, a: string, b: string) => wordKey(a) === wordKey(b) || ((kind === 'L' || kind === 'Q') && plainKey(a) !== '' && plainKey(a) === plainKey(b))

export function itemKey(text: string) {
  return stripMarks(text.replace(/^\s*[-*]\s+/, '').replace(/^\[(?:[RDLQ]\d+|new)\]\s*/, ''))
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

export function hashOf(s: string) {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h.toString(16).padStart(8, '0')
}

export const LINEAGE_RE = /^(?:[0-9a-f]{8}|[a-z0-9][a-z0-9-]{0,63})$/i
export function ledgerPathOf(folder: string, lineage: string) {
  if (!LINEAGE_RE.test(lineage)) throw new Error('lineage id not valid')
  return `${folder}/ledger/${lineage}.jsonl`
}

export function parseLedger(text: string): Row[] {
  const out: Row[] = []
  for (const l of text.split(/\r?\n/)) {
    if (l.trim() === '') continue
    try {
      const r = JSON.parse(l)
      if (isRowShape(r)) out.push(r as Row)
    } catch {
    }
  }
  return out
}

function isRowShape(r: any) {
  return (
    r !== null &&
    typeof r === 'object' &&
    typeof r.id === 'string' &&
    /^[RDLQ][1-9]\d{0,5}$/.test(r.id) &&
    typeof r.text === 'string' &&
    r.kind === r.id[0] &&
    (STATUSES as readonly string[]).includes(r.status) &&
    (LOCATIONS as readonly string[]).includes(r.location) &&
    ['mark', 'key', 'target', 'scope'].every(k => r[k] === undefined || r[k] === null || typeof r[k] === 'string')
  )
}

export function ledgerDamage(text: string): number[] {
  const bad: number[] = []
  const lines = text.split(/\r?\n/)
  lines.forEach((l, i) => {
    if (l.trim() === '') return
    let r: any = null
    try {
      r = JSON.parse(l)
    } catch {
    }
    if (!isRowShape(r)) bad.push(i + 1)
  })
  return bad
}

export function foldRows(rows: readonly Row[]): Row[] {
  const byId = new Map<string, Row[]>()
  for (const r of rows) {
    const list = byId.get(r.id)
    if (list) list.push(r)
    else byId.set(r.id, [r])
  }
  const clean = (r: Row) => {
    const o: any = { ...r }
    for (const k of Object.keys(o)) if (o[k] === undefined) delete o[k]
    return o as Row
  }
  const out: Row[] = []
  for (const [id, list] of byId) {
    const first = list[0]!
    const last = list[list.length - 1]!
    const it = itemsOf(list).get(id)!
    const kept = [first, ...list.slice(1).filter(r => (typeof r.key === 'string' && r.key !== '') || r.mark === KEPT)]
    const now = clean({ ...last, status: it.status, location: it.location, mark: it.mark, key: it.key, target: it.target, scope: it.scope, text: (it.kind === 'L' || it.kind === 'Q') && it.text !== '' ? it.text : last.text })
    out.push(...kept)
    if (JSON.stringify(now) !== JSON.stringify(clean(kept[kept.length - 1]!))) out.push(now)
  }
  return out
}

export function serializeRows(rows: readonly Row[]) {
  return rows.map(r => JSON.stringify(r)).join(NL) + (rows.length ? NL : '')
}

export function itemsOf(rows: readonly Row[]): Map<string, Item> {
  const m = new Map<string, Item>()
  for (const r of rows) {
    const had = m.get(r.id)
    if (!had) {
      m.set(r.id, { id: r.id, kind: r.kind, text: r.text, status: r.status, location: r.location, key: r.key, target: r.target, mark: r.mark, scope: r.scope, ...(r.mark === KEPT ? { isKept: true as const } : {}), first: r })
      continue
    }
    had.status = r.status
    had.location = r.location
    if (r.key !== undefined) had.key = r.key
    if (r.target !== undefined) had.target = r.target
    had.mark = r.mark
    if (r.mark === KEPT) had.isKept = true
    if (r.scope !== undefined) had.scope = r.scope
    if ((r.kind === 'L' || r.kind === 'Q') && r.text !== '') had.text = r.text
  }
  return m
}

export const isActive = (s: Status) => s === 'active' || s === 'reinstated'

export type Counters = Record<Kind, number>

export function parseCounters(v: string): Counters {
  const c: Counters = { R: 0, D: 0, L: 0, Q: 0 }
  for (const m of v.matchAll(/\b([RDLQ])(\d+)\b/g)) c[m[1] as Kind] = Math.max(c[m[1] as Kind], Number(m[2]))
  return c
}
export function countersText(c: Counters) {
  return (['R', 'D', 'L', 'Q'] as Kind[]).filter(k => c[k] > 0).map(k => `${k}${c[k]}`).join(' ')
}
export function countersOf(rows: readonly Row[], meta: Counters): Counters {
  const c = { ...meta }
  for (const r of rows) c[r.kind] = Math.max(c[r.kind], Number(r.id.slice(1)))
  return c
}

export type Marks = { done?: true; note?: string; superseded?: string; reinstated?: string; lifted?: string; overlaps?: string; revives?: string; answered?: string; passed?: true; scope?: string }

const COMMIT_OR_PR = '`?(?:(?=[a-f]*\\d)(?=\\d*[a-f])[0-9a-f]{7,40}|(?:PR )?#\\d+)`?'
const DONE_REF = `(?:(?:in )?${COMMIT_OR_PR}|(?:on )?\\d{4}-\\d{2}-\\d{2})`

const NO_BRACKETS = '[^()]*'
const nested = (inside: string) => `(?:[^()]|\\(${inside}\\))*`
const BALANCED = nested(nested(nested(NO_BRACKETS)))

const MARK_RES: [keyof Marks, RegExp][] = [
  ['done', new RegExp(`\\(done(?:[,:]? ${DONE_REF}(?:(?:,| and) ${DONE_REF})*)?\\)`)],
  ['superseded', /\(superseded by \[([RDLQ][1-9]\d{0,5}|new)\]\)/],
  ['reinstated', /\(reinstated(?: by \[([RDLQ][1-9]\d{0,5}|new)\])?\)/],
  ['lifted', /\(lifted by \[([RDLQ][1-9]\d{0,5}|new)\]\)/],
  ['overlaps', /\(overlaps \[([RDLQ][1-9]\d{0,5}|new)\]\)/],
  ['revives', /\(revives \[([RDLQ][1-9]\d{0,5})\]\)/],
  ['answered', new RegExp(`\\(answered: (${BALANCED})\\)`)],
  ['passed', /\(passed over\)/],
  ['scope', new RegExp(`\\(scope: (${BALANCED})\\)`)],
]

const TAIL_RES: [keyof Marks, RegExp][] = MARK_RES.map(([k, re]) => [k, new RegExp(`(?:^|\\s)${re.source}[.,;。，；]?\\s*$`)])
const DONE_RE = MARK_RES[0]![1]

function setMark(m: Marks, k: keyof Marks, x: RegExpExecArray) {
  ;(m as any)[k] = k === 'done' || k === 'passed' ? true : (x[1] ?? '').trim()
  const note = k === 'done' ? DONE_RE.exec(x[0])![0] : ''
  if (note !== '' && note !== '(done)') m.note = note
}

function tailMarks(text: string, words?: string): { marks: Marks; rest: string } {
  const m: Marks = {}
  let t = text.trimEnd()
  for (let guard = 0; guard < 12 && t !== words; guard++) {
    const hit = TAIL_RES.find(([k, re]) => (m as any)[k] === undefined && re.test(t))
    if (!hit) break
    const [k, re] = hit
    const x = re.exec(t)!
    setMark(m, k, x)
    t = t.slice(0, x.index).trimEnd()
  }
  return { marks: m, rest: t }
}

const NEW_MARKS: Record<Kind, readonly (keyof Marks)[]> = { R: ['done', 'superseded', 'reinstated', 'overlaps', 'revives'], D: ['lifted'], L: ['revives'], Q: ['answered', 'passed', 'revives'] }

export function readNew(kind: Kind, text: string): { marks: Marks; words: string } {
  const marks: Marks = {}
  let t = text.trimEnd()
  let kept = ''
  for (let guard = 0; guard < 12; guard++) {
    const hit = TAIL_RES.find(([, re]) => re.test(t))
    if (!hit) break
    const [k, re] = hit
    const x = re.exec(t)!
    const read: Marks = {}
    setMark(read, k, x)
    const isUsed = NEW_MARKS[kind].includes(k) && marks[k] === undefined && read.note === undefined && read.reinstated !== ''
    if (isUsed) Object.assign(marks, read)
    else kept = x[0] + kept
    t = isUsed ? t.slice(0, x.index).trimEnd() : t.slice(0, x.index)
  }
  return { marks, words: t.trim() === '' ? '' : (t + kept).trim() }
}

export function marksOf(text: string): Marks {
  return tailMarks(text).marks
}

export function stripMarks(text: string) {
  return tailMarks(text).rest.trim()
}

export function newMarks(text: string, ledgerWords: string): { marks: Marks; isRefused: boolean } {
  const words = ledgerWords.trim()
  const { marks, rest } = tailMarks(text.trim(), words)
  if (rest === '' || rest === words) return { marks, isRefused: false }
  const old = marksOf(words) as Record<string, unknown>
  for (const k of Object.keys(old) as (keyof Marks)[]) if (marks[k] === old[k]) delete marks[k]
  const isRefused = marks.done === true && !isShortOf(rest, words)
  if (isRefused) delete marks.done
  if (!marks.done) delete marks.note
  return { marks, isRefused }
}

const SHORT_TAIL = ' …'
export const SHORT_NOTE = /^> Rulings ending in … are shortened here\b/
const shortNote = (lineage: string) => `> Rulings ending in … are shortened here and still hold. Their full words are in ${lineage ? `ledger/${lineage}.jsonl` : 'the ledger of this save'}; read them there before acting on one.`

export function shortLine(text: string, max: number) {
  const first = text.split(/\r?\n/)[0]!.trimEnd()
  if (first === text.trimEnd() && first.length <= max) return text
  let cut = first.slice(0, max)
  const space = cut.lastIndexOf(' ')
  if (cut.length < first.length && first[max] !== ' ' && space > max * 0.6) cut = cut.slice(0, space)
  cut = cut.replace(/[\uD800-\uDBFF]$/, '').replace(/[\s,;:.([…]+$/, '')
  return cut === '' ? text : `${cut}${SHORT_TAIL}`
}

function shortOf(line: string, text: string) {
  return SHORT_WIDTHS.map(w => shortLine(text, w)).find(s => s !== text && line.startsWith(s)) ?? ''
}
const isShortOf = (line: string, text: string) => line !== text && line.endsWith(SHORT_TAIL) && shortOf(line, text) === line

const CUT = / …(?=\s|$)/
function isCutLine(kind: Kind, text: string) {
  const first = stripMarks(text.split(/\r?\n/)[0]!)
  return kind === 'D' ? /…$/.test(first) : kind === 'R' && first.endsWith(SHORT_TAIL)
}
const holdsCut = (kind: Kind, text: string) => kind === 'R' && CUT.test(text.split(/\r?\n/)[0]!)

const KEPT = 'kept'
const SAYS_DONE = /\(done\b[^()]*\)[.,;。，；]?\s*$/i

function namedIds(items: Iterable<Item>): Map<string, string> {
  const out = new Map<string, string>()
  for (const i of items) {
    if (!isActive(i.status)) continue
    const words = i.kind === 'R' ? `${i.scope ?? ''} ${i.mark ?? ''}` : i.kind === 'Q' && /^overlap:/.test(i.key ?? '') ? i.key! : ''
    for (const m of words.matchAll(/\bR[1-9]\d{0,5}\b/g)) if (m[0] !== i.id && !out.has(m[0])) out.set(m[0], i.id)
  }
  return out
}

const byAge = (a: Item, b: Item) => Number(a.id.slice(1)) - Number(b.id.slice(1))

export function doneToAsk(rows: readonly Row[]): string[] {
  const items = [...itemsOf(rows).values()]
  const named = namedIds(items)
  return items
    .filter(i => i.kind === 'R' && i.status === 'active' && !i.mark && !i.isKept && SAYS_DONE.test(i.text) && !named.has(i.id))
    .sort(byAge)
    .slice(0, CAPS.ask_done)
    .map(i => i.id)
}

export function askDoneBlock(ids: readonly string[]) {
  if (ids.length === 0) return ''
  return [
    `These rulings already say done. Answer each on its own line under ## Rulings: ${ids.join(' ')}`,
    'Write "- [R12] (done)" to close it, or "- [R12]" alone when it still holds. Here "done" often means only "built". A line that says how something must look, read, behave or be arranged, that rules something out, or that started something still running, still holds: keep it. Close requests, approvals, commits, runs and pauses that are over. One you do not answer stays open.',
  ].join(NL)
}

export function closedLately(rows: readonly Row[], now: number): string[] {
  const items = itemsOf(rows)
  const at = new Map<string, number>()
  for (const r of rows) if (r.kind === 'R' && r.status === 'done') at.set(r.id, Date.parse(r.updated))
  const ids = [...at]
    .filter(([id, t]) => items.get(id)!.status === 'done' && now - t <= CAPS.closed_hours * 3_600_000)
    .sort((a, b) => b[1] - a[1] || Number(b[0].slice(1)) - Number(a[0].slice(1)))
    .map(([id]) => id)
  const isOver = ids.length > CAPS.closed_lines
  const shown = isOver ? ids.slice(0, CAPS.closed_lines - 1) : ids
  const lines = shown.map(id => {
    const one = redactKeys(items.get(id)!.text).replace(/\s+/g, ' ').trim()
    return `- [${id}] ${one.length <= CAPS.closed_chars ? one : `${one.slice(0, CAPS.closed_chars).replace(/[\uD800-\uDBFF]$/, '')}…`}`
  })
  if (isOver) lines.push(`- And ${ids.length - shown.length} more, in the Archive: ${ids.slice(shown.length).join(' ')}`)
  return lines
}

export function closedBlock(rows: readonly Row[], now: number) {
  const lines = closedLately(rows, now)
  return lines.length === 0 ? '' : ['Rulings closed as done in the last 24 hours. If one still holds, write "- [R12] (reinstated)" under ## Rulings:', ...lines].join(NL)
}

export type Section = { head: string; lines: string[] }
export type Parsed = { pre: string[]; sections: Section[] }

const KNOWN = [...SECTION_ORDER] as string[]

export function canonHead(h: string) {
  const t = h.trim()
  for (const k of KNOWN) if (t.toLowerCase() === k.toLowerCase() || t.toLowerCase().startsWith(`${k.toLowerCase()}:`)) return k
  return t
}

export const CODE_OPEN = /^\s*(`{3,}(?=[^`]*$)|~{3,})/

export function codeLines(lines: readonly string[]): number[] {
  const out = lines.map(() => 0)
  const unclosed = new Map<string, number>()
  let block = 0
  for (let i = 0; i < lines.length; i++) {
    const mark = CODE_OPEN.exec(lines[i]!)?.[1]
    if (mark === undefined || mark.length >= (unclosed.get(mark[0]!) ?? Infinity)) continue
    const isEnd = new RegExp(`^\\s*${mark[0]}{${mark.length},}\\s*$`)
    let end = i + 1
    while (end < lines.length && !isEnd.test(lines[end]!)) end++
    if (end === lines.length) {
      unclosed.set(mark[0]!, mark.length)
      continue
    }
    out.fill(++block, i, end + 1)
    i = end
  }
  return out
}

export function closed(lines: readonly string[]): string[] {
  const inCode = codeLines(lines)
  const from = lines.findIndex((l, i) => inCode[i] === 0 && CODE_OPEN.test(l))
  return from < 0 ? [...lines] : closed([...lines, CODE_OPEN.exec(lines[from]!)![1]!])
}

export function parseBody(body: string): Parsed {
  const pre: string[] = []
  const sections: Section[] = []
  const lines = body.split(/\r?\n/)
  const inCode = codeLines(lines)
  for (const [i, l] of lines.entries()) {
    const m = inCode[i] ? null : /^##\s+(.+?)\s*$/.exec(l)
    if (m) {
      sections.push({ head: canonHead(m[1] ?? ''), lines: [] })
      continue
    }
    if (sections.length === 0) pre.push(l)
    else sections[sections.length - 1]!.lines.push(l)
  }
  return { pre, sections }
}

const TOP_BULLET = /^(?:[-*]|\d+[.)])\s+/

const isContinued = (l: string) => l.trim() !== '' && (/^\s+\S/.test(l) || !/^\s*(\||#|>|\*\*)/.test(l))

export function entryLength(lines: readonly string[], at: number) {
  let n = 1
  for (let i = at + 1; i < lines.length && !TOP_BULLET.test(lines[i]!) && !/^##\s/.test(lines[i]!); i++) if (isContinued(lines[i]!)) n = i - at + 1
  return n
}

export function entriesOf(lines: readonly string[]): string[] {
  const out: string[] = []
  for (const l of lines) {
    if (TOP_BULLET.test(l)) out.push(l.replace(TOP_BULLET, '- ').trimEnd())
    else if (out.length > 0 && isContinued(l)) out[out.length - 1] += `${NL}${l.trimEnd()}`
  }
  return out
}

const isEmptyText = (lines: readonly string[]) => lines.every(l => l.trim() === '' || /^[-*]?\s*(none|n\/a|none found|none yet)\.?\s*$/i.test(l.trim()))

export type GuardIn = {
  draft: string
  rows: readonly Row[]
  metaIds: Counters
  saveId: string
  session: string
  day: string
  updated: string
  by: string
  personMessages: number | null
  prevRules?: readonly string[] | null
  asked?: readonly string[]
  strays?: readonly Stray[]
}

export type Stray = { id: string; kind: Kind; entry: string }

export function straysOf(body: string, rows: readonly Row[]): Stray[] {
  const items = itemsOf(rows)
  const out = new Map<string, Stray>()
  for (const s of parseBody(body).sections) {
    const kind = ID_SECTIONS[s.head]
    if (!kind) continue
    for (const entry of entriesOf(s.lines)) {
      const id = ENTRY_ID.exec(entry)?.[1] ?? ''
      if (id[0] === kind && !items.has(id) && !out.has(id) && /^- \[\w+\] \S/.test(entry)) out.set(id, { id, kind, entry })
    }
  }
  return [...out.values()]
}

export type GuardOut = {
  sections: Section[]
  pre: string[]
  newRows: Row[]
  archived: string[]
  changed: string[]
  log: string[]
  counters: Counters
  modelChanged: string[]
}

type Draft = { id: string; kind: Kind; text: string; marks: Marks; section: string; isNew: boolean; isIdOnly: boolean }

const BULLET_ID = /^- \[([RDLQ])([1-9]\d{0,5})\](.*)$/s
const BULLET_NEW = /^- \[new\]\s*(.*)$/s
const MARK_FIRST = /^\((?:done|superseded|reinstated|lifted|overlaps|revives|answered|passed over|scope)\b/

export function guard(g: GuardIn): GuardOut {
  const log: string[] = []
  const newRows: Row[] = []
  const all = (): Row[] => [...g.rows, ...newRows]
  let state = itemsOf(g.rows)
  const counters = countersOf(g.rows, g.metaIds)
  const row = (r: Omit<Row, 'date' | 'by' | 'session' | 'updated' | 'hash' | 'save'> & { hash?: string }) => {
    const full: Row = { ...r, date: g.day, by: g.by, session: g.session, updated: g.updated, hash: r.hash ?? hashOf(itemKey(r.text)), save: g.saveId }
    newRows.push(full)
    state = itemsOf(all())
    return full
  }
  const sameSave = g.rows.filter(r => r.save === g.saveId)
  const mint = (kind: Kind, text: string, extra: Partial<Row> = {}) => {
    const k = wordKey(text)
    const isOwn = (r: Row) => kind !== 'R' || state.get(r.id)!.first.save === g.saveId
    const again = sameSave.find(r => r.kind === kind && wordKey(r.text) === k && isOwn(r) && (extra.key === undefined || r.key === extra.key)) ?? newRows.find(r => r.kind === kind && wordKey(r.text) === k && r.status === 'active')
    if (again) return again.id
    counters[kind]++
    const id = `${kind}${counters[kind]}`
    row({ id, kind, text, status: 'active', location: 'save', ...extra })
    return id
  }

  const marksFor = (id: string, text: string) => {
    const m = newMarks(text, state.get(id)!.text)
    if (m.isRefused) log.push(`(done) on ${id} not applied: its words differ from the ledger`)
    const words = state.get(id)!.text
    if (id[0] === 'Q' && m.marks.answered === undefined && wordKey(text) !== wordKey(words)) {
      const a = /^([\s\S]*?)(?:^|\s)\(answered: ([\s\S]*)\)[.,;。，；]?\s*$/.exec(text)
      if (a && (a[1]!.trim() === '' || wordKey(a[1]!) === wordKey(words))) m.marks.answered = a[2]!.trim()
    }
    const doneCount = (s: string) => s.split(DONE_RE).length
    if (id[0] === 'R' && !m.marks.done && !m.isRefused && doneCount(text) > doneCount(words)) {
      log.push(`(done) on ${id} not read: it is not at the end of its line`)
      unread.add(id)
    }
    return m.marks
  }
  const unread = new Set<string>()

  const strays = new Map((g.strays ?? []).map(s => [s.id, s]))
  const strayWords = (s: Stray) => readNew(s.kind, s.entry.replace(ENTRY_ID, '')).words
  const heldCut: string[] = []

  const parsed = parseBody(g.draft)
  const modelChanged: string[] = []
  const kept: Section[] = []
  const drafts: Draft[] = []
  const seen = new Set<string>()
  const repeated = new Set<string>()
  for (const s of parsed.sections) {
    if (s.head === HEAD.facts || s.head === HEAD.notes) {
      log.push(`model copy of ${s.head} dropped`)
      continue
    }
    if (s.head === 'Changed since last save') {
      modelChanged.push(...s.lines.filter(l => l.trim() !== ''))
      continue
    }
    const kind = ID_SECTIONS[s.head]
    if (!kind) {
      kept.push(s)
      continue
    }
    for (const e of entriesOf(s.lines)) {
      let id = ''
      let text = ''
      let isNew = false
      const mi = BULLET_ID.exec(e)
      const mn = BULLET_NEW.exec(e)
      if (mi) {
        const want = `${mi[1]}${mi[2]}`
        text = (mi[3] ?? '').trim()
        const known = state.get(want)
        if (known && known.kind === kind) id = want
        else if (!known && (isCutLine(kind, text) || (strays.has(want) && holdsCut(kind, text)))) {
          if (!strays.has(want)) strays.set(want, { id: want, kind, entry: `- [${want}] ${text}` })
          heldCut.push(want)
          continue
        } else {
          log.push(`id ${want} ${known ? `is not a ${s.head} id` : 'is not in the ledger'}; read as new`)
          isNew = true
          const stray = known ? undefined : strays.get(want)
          const old = stray ? strayWords(stray) : ''
          const start = kind === 'R' ? old.slice(0, Math.max(0, old.search(CUT))) : ''
          if (stray && (wordKey(old) === wordKey(readNew(kind, text).words) || (start !== '' && text.startsWith(start)))) strays.delete(want)
        }
      } else if (mn) {
        text = (mn[1] ?? '').trim()
        isNew = true
      } else {
        text = e.replace(/^- /, '').trim()
        isNew = true
      }
      if (id === '' && isEmptyText([text])) continue
      if (id === '' && isCutLine(kind, text) && [...strays.values()].some(s => s.kind === kind && wordKey(strayWords(s)) === wordKey(readNew(kind, text).words))) continue
      if (id !== '' && seen.has(id)) {
        log.push(`${id} repeated in the draft; one kept`)
        repeated.add(id)
        continue
      }
      if (id !== '') seen.add(id)
      drafts.push({ id, kind, text, marks: id === '' ? readNew(kind, text).marks : marksFor(id, text), section: s.head, isNew, isIdOnly: id !== '' && text === '' })
    }
  }

  const flags = new Set(all().map(r => r.key).filter((k): k is string => !!k))

  if (heldCut.length > 0) log.push(`kept as written, no full words in the ledger: ${heldCut.join(' ')}`)

  const closing = new Set(drafts.filter(d => !d.isNew && d.marks.done).map(d => d.id))
  const leaving = new Set(drafts.filter(d => !d.isNew && (d.marks.done || d.marks.superseded !== undefined || d.marks.lifted !== undefined)).map(d => d.id))
  for (const d of drafts) {
    if (d.isNew) {
      const body = readNew(d.kind, d.text).words
      if (body === '') continue
      const isFinished = (i: Item) => closing.has(i.id) || (i.kind === 'R' && SAYS_DONE.test(i.text) && !SAYS_DONE.test(d.text))
      const same = [...state.values()].find(i => i.kind === d.kind && isActive(i.status) && isSameItem(d.kind, i.text, body) && !isFinished(i))
      const isAlike = (i: Item) => (i.kind === 'R' || i.kind === 'D') && i.kind === d.kind && isActive(i.status) && itemKey(i.text) !== '' && itemKey(i.text) === itemKey(body) && !leaving.has(i.id) && !isFinished(i)
      const alike = same || d.marks.done || d.marks.superseded !== undefined || d.marks.lifted !== undefined || d.marks.overlaps !== undefined ? undefined : [...state.values()].find(isAlike)
      d.id = same ? same.id : mint(d.kind, body)
      if (alike && alike.id !== d.id) askAlike(d.id, alike.id)
      if (seen.has(d.id) && same) {
        log.push(`${d.id} written twice; one kept`)
        d.text = ''
        continue
      }
      if (same) d.marks = marksFor(same.id, d.text)
      seen.add(d.id)
      continue
    }
    const it = state.get(d.id)!
    if (d.isIdOnly) continue
    const body = stripMarks(d.text)
    if (body === '' || wordKey(body) === wordKey(stripMarks(it.text))) continue
    if (MARK_FIRST.test(body) || (d.kind === 'Q' && wordKey(body).startsWith(`${wordKey(it.text)} (answered: `))) {
      if (d.marks.answered === undefined && !unread.has(d.id)) {
        log.push(`the mark on ${d.id} was not read: it is not at the end of its line`)
        unread.add(d.id)
      }
      continue
    }
    if (d.kind === 'R' || d.kind === 'D') {
      if (isShortOf(body, it.text)) continue
      const quotes = [...body.matchAll(/"([^"]{3,})"|“([^”]{3,})”/g)].map(m => (m[1] ?? m[2] ?? '').trim())
      const extra = quotes.find(q => !it.text.includes(q))
      if (extra !== undefined) {
        const words = readNew(d.kind, d.text).words
        const nid = mint(d.kind, words)
        if (nid !== d.id) {
          seen.add(nid)
          drafts.push({ id: nid, kind: d.kind, text: words, marks: {}, section: d.section, isNew: false, isIdOnly: true })
          askAlike(nid, d.id)
        }
      }
    } else if (isActive(it.status)) {
      row({ id: d.id, kind: d.kind, text: body, status: it.status, location: it.location })
    }
  }

  const minted = (kind: Kind) => newRows.filter(r => r.kind === kind && !g.rows.some(o => o.id === r.id))
  const resolveTarget = (t: string, self: string) => {
    if (t !== 'new') return t
    const at = self.startsWith('R') ? drafts.findIndex(d => d.id === self) : 0
    for (let i = at - 1; i >= 0; i--) {
      const d = drafts[i]!
      if (d.kind === 'R' && d.isNew && d.id !== '' && d.id !== self) return d.id
    }
    return drafts.find(d => d.kind === 'R' && d.isNew && d.id !== '' && d.id !== self)?.id ?? minted('R').find(r => r.id !== self)?.id ?? ''
  }
  const supersededChain = (from: string, to: string) => {
    let cur: string | undefined = to
    for (let i = 0; i < 50 && cur; i++) {
      if (cur === from) return true
      const it = state.get(cur)
      cur = it && it.status === 'superseded' ? it.target : undefined
    }
    return false
  }
  const valid = (target: string, kind: Kind, self: string) => {
    const t = state.get(target)
    return !!t && t.kind === kind && target !== self
  }
  const changed: string[] = []
  const archived: string[] = []
  const toArchive = (id: string, status: Status, mark: string, target?: string) => {
    const it = state.get(id)!
    row({ id, kind: it.kind, text: it.text, status, location: 'archive', target, ...(status === 'done' && mark !== '(done)' ? { mark } : {}) })
    archived.push(`- [${id}] ${it.text}${mark === '(done)' && marksOf(it.text).done ? '' : ` ${mark}`} (archived ${g.day})`)
  }
  function askAlike(newer: string, older: string) {
    openQuestion(`[conflict] ${newer} and ${older} read alike but quote differently; ${older} keeps its words until you decide. Waiting on: the person.`, `drift:${newer}:${older}`)
  }
  function openQuestion(text: string, key: string) {
    if (flags.has(key)) return ''
    flags.add(key)
    const id = mint('Q', text, { key })
    return id
  }

  const overlapped = new Map<string, string>()
  for (const d of drafts) {
    if (d.kind !== 'R' || d.id === '' || d.marks.overlaps === undefined || !isActive(state.get(d.id)!.status)) continue
    const target = resolveTarget(d.marks.overlaps, d.id)
    if (valid(target, 'R', d.id)) overlapped.set(target, d.id)
  }

  for (const d of drafts) {
    if (d.id === '' || d.text === '' && !d.isIdOnly) continue
    const it = state.get(d.id)
    if (!it) continue
    const m = d.marks
    const isOn = isActive(it.status)
    if (d.kind === 'R') {
      if (m.reinstated !== undefined) {
        const t = resolveTarget(m.reinstated, d.id)
        const by = t === '' ? '' : ` by ${t}`
        if (!isOn && (m.reinstated === '' ? it.status === 'done' : valid(t, 'R', d.id))) {
          row({ id: d.id, kind: 'R', text: it.text, status: 'reinstated', location: 'save', ...(t === '' ? {} : { target: t }) })
          changed.push(`${d.id} reinstated${by}`)
        } else log.push(`(reinstated${m.reinstated === '' ? '' : ` by [${m.reinstated}]`}) on ${d.id} not applied`)
      }
      const namer = m.done ? (namedIds(state.values()).get(d.id) ?? overlapped.get(d.id)) : undefined
      if (m.done && m.reinstated !== undefined) log.push(`(done) on ${d.id} not applied: the same line reinstates it`)
      else if (namer !== undefined) log.push(`(done) on ${d.id} not applied: ${namer} still names it`)
      else if (m.done && isActive(state.get(d.id)!.status)) {
        toArchive(d.id, 'done', m.note ?? '(done)')
        changed.push(`${d.id} done`)
      } else if (m.superseded !== undefined && isActive(state.get(d.id)!.status)) {
        const t = resolveTarget(m.superseded, d.id)
        if (valid(t, 'R', d.id) && !supersededChain(d.id, t)) {
          toArchive(d.id, 'superseded', `(superseded by [${t}])`, t)
          changed.push(`${d.id} superseded by ${t}`)
        } else log.push(`(superseded by [${m.superseded}]) on ${d.id} not applied`)
      }
      if (m.overlaps !== undefined && isActive(state.get(d.id)!.status)) {
        const t = resolveTarget(m.overlaps, d.id)
        if (valid(t, 'R', d.id) && isActive(state.get(t)!.status)) {
          if (it.mark !== `overlaps ${t}`) row({ id: d.id, kind: 'R', text: it.text, status: state.get(d.id)!.status, location: 'save', mark: `overlaps ${t}` })
          openQuestion(`[conflict] ${d.id} and ${t} overlap; ${d.id} holds on the overlap until you decide. Waiting on: the person.`, `overlap:${d.id}:${t}`)
        } else log.push(`(overlaps [${m.overlaps}]) on ${d.id} not applied`)
      }
    } else if (d.kind === 'D') {
      if (m.lifted !== undefined && isOn) {
        const t = resolveTarget(m.lifted, d.id)
        if (valid(t, 'R', d.id)) {
          toArchive(d.id, 'lifted', `(lifted by [${t}])`, t)
          changed.push(`${d.id} lifted by ${t}`)
        } else log.push(`(lifted by [${m.lifted}]) on ${d.id} not applied`)
      }
    } else if (d.kind === 'Q') {
      if (m.answered !== undefined && isOn && !canApply(it, m.answered)) log.push(`answer to ${d.id} not applied: it needs words, or the side it keeps is closed; the question stays open`)
      else if (m.answered !== undefined && isOn) {
        const ans = m.answered
        row({ id: d.id, kind: 'Q', text: it.text, status: 'answered', location: 'archive', mark: `answered: ${ans}` })
        archived.push(`- [${d.id}] ${it.text} (answered: ${ans}) (archived ${g.day})`)
        changed.push(`${d.id} answered: ${ans}`)
        applyAnswer(it, ans)
      } else if (m.passed && isOn) {
        toArchive(d.id, 'passed-over', '(passed over)')
        changed.push(`${d.id} passed over`)
      }
    }
  }

  function canApply(q: Item, ans: string) {
    const pair = PAIR_KEY.exec(q.key ?? '')
    const choice = answerChoice(ans)
    if (!pair || choice === null) return true
    const isOn = (id: string) => isActive(state.get(id)?.status ?? 'done')
    const [newer, older] = [pair[2]!, pair[3]!]
    const isDropped = newer.startsWith('D')
    if (choice === 'reword') return answerWords(ans) !== ''
    if (choice === 'split') return isDropped || (splitScope(ans) !== '' && (isOn(newer) || !isOn(older)))
    const [wins, loses] = choice === 'newer' ? [newer, older] : [older, newer]
    return isOn(wins) || !isOn(loses)
  }

  function applyToDropped(newer: string, older: string, ans: string) {
    const merge = (from: string, into: string) => {
      const it = state.get(from)
      if (!it || from === into || !isActive(it.status)) return
      row({ id: from, kind: 'D', text: it.text, status: 'merged', location: 'archive', target: into })
      archived.push(`- [${from}] ${it.text} (merged into ${into}) (archived ${g.day})`)
      changed.push(`${from} merged into ${into}`)
    }
    const choice = answerChoice(ans)
    if (choice === 'newer') merge(older, newer)
    else if (choice === 'older') merge(newer, older)
    else if (choice === 'split') changed.push(`${newer} and ${older} both stay dropped`)
    else if (choice === 'reword') {
      const nid = mint('D', answerWords(ans))
      merge(newer, nid)
      merge(older, nid)
    }
  }

  function applyAnswer(q: Item, ans: string) {
    const k = q.key ?? ''
    const ov = PAIR_KEY.exec(k)
    if (ov && ov[2]!.startsWith('D')) return applyToDropped(ov[2]!, ov[3]!, ans)
    if (ov) {
      const [newer, older] = [ov[2]!, ov[3]!]
      const markOf = (it: Item) => (ov[1] === 'drift' && it.mark ? { mark: it.mark } : {})
      const sup = (x: string, by: string) => {
        if (state.get(x) && isActive(state.get(x)!.status)) {
          toArchive(x, 'superseded', `(superseded by [${by}])`, by)
          changed.push(`${x} superseded by ${by}`)
        }
      }
      const words = answerWords(ans)
      const unmark = (x: string, scope?: string) => {
        const it = state.get(x)
        if (!it || !isActive(it.status)) return
        row({ id: x, kind: 'R', text: it.text, status: it.status, location: it.location, ...markOf(it), ...(scope !== undefined ? { scope } : {}) })
      }
      const choice = answerChoice(ans)
      if (choice === 'split' && words !== '') {
        const scope = splitScope(ans)
        unmark(newer, scope)
        changed.push(`${newer} scope split: ${scope}`)
      } else if (choice === 'reword' && words !== '') {
        const nid = mint('R', words)
        sup(newer, nid)
        sup(older, nid)
        changed.push(`${nid} new wording replaces ${newer} and ${older}`)
      } else if (choice === 'newer') {
        unmark(newer)
        const o = state.get(older)
        if (o && isActive(o.status)) row({ id: older, kind: 'R', text: o.text, status: o.status, location: o.location, ...markOf(o), scope: `holds except where [${newer}] overlaps; [${newer}] wins there` })
        changed.push(`${newer} wins over ${older} on the overlap; ${older} holds elsewhere`)
      } else if (choice === 'older') {
        unmark(newer, `holds except where [${older}] overlaps; [${older}] wins there`)
        changed.push(`${older} wins over ${newer} on the overlap; ${newer} holds elsewhere`)
      } else log.push(`answer to ${q.id} needs the ruling marks written by hand`)
      return
    }
    const mg = /^merge:(.*)$/.exec(k)
    if (mg && /^\s*yes\b/i.test(ans)) {
      for (const pair of (mg[1] ?? '').split(',')) {
        const [from, into] = pair.split('>')
        const it = from ? state.get(from) : undefined
        if (!it || !into || !isActive(it.status)) continue
        row({ id: from!, kind: it.kind, text: it.text, status: 'merged', location: 'archive', target: into })
        archived.push(`- [${from}] ${it.text} (merged into ${into}) (archived ${g.day})`)
        changed.push(`${from} merged into ${into}`)
      }
    }
  }

  const asked = new Set(g.asked ?? [])
  const isAnswered = (d: Draft) => d.isIdOnly && asked.has(d.id)
  for (const d of drafts) {
    const it = state.get(d.id)
    if (!isAnswered(d) || repeated.has(d.id) || !it || it.status !== 'active' || it.mark || it.isKept || !SAYS_DONE.test(it.text)) continue
    row({ id: d.id, kind: 'R', text: it.text, status: it.status, location: it.location, mark: KEPT })
  }
  const unused = drafts.filter(d => asked.has(d.id) && !d.isIdOnly && Object.keys(d.marks).length === 0 && !unread.has(d.id) && !log.some(l => l.startsWith(`(done) on ${d.id} `)) && isActive(state.get(d.id)!.status)).map(d => d.id)
  if (unused.length > 0) log.push(`answer not used: ${unused.join(' ')}`)

  const droppedKeys = new Map([...state.values()].filter(i => i.kind === 'D' && isActive(i.status)).map(i => [itemKey(i.text), i.id] as const))
  const reviveFlag = (d: string, bullet: string, qid: string | null) => {
    const key = `revive:${d}:${hashOf(itemKey(bullet))}`
    if (flags.has(key)) return
    if (qid !== null) {
      const it = state.get(qid)!
      flags.add(key)
      row({ id: qid, kind: 'Q', text: `[conflict] ${it.text.replace(/^\[conflict\]\s*/, '')} (may bring back ${d})`, status: it.status, location: it.location, key })
      return
    }
    openQuestion(`[conflict] "${stripMarks(bullet).slice(0, 80)}" may bring back ${d}. Waiting on: the person.`, key)
  }
  for (const d of drafts) {
    if (d.kind === 'D' || d.id === '') continue
    const it = state.get(d.id)
    if (!it || !isActive(it.status)) continue
    const text = d.isIdOnly ? it.text : d.text
    const target = d.marks.revives ?? droppedKeys.get(itemKey(text))
    if (target && state.get(target)?.kind === 'D' && isActive(state.get(target)!.status)) reviveFlag(target, text, d.kind === 'Q' ? d.id : null)
  }
  const drafted = new Set(drafts.map(d => d.id))
  for (const it of itemsOf(g.rows).values()) {
    if (it.kind === 'D' || drafted.has(it.id) || !isActive(state.get(it.id)!.status)) continue
    const target = droppedKeys.get(itemKey(it.text))
    if (target) reviveFlag(target, it.text, it.kind === 'Q' ? it.id : null)
  }
  for (const s of kept) {
    for (const e of entriesOf(s.lines)) {
      const m = marksOf(e)
      const target = m.revives ?? droppedKeys.get(itemKey(e))
      if (target && state.get(target)?.kind === 'D' && isActive(state.get(target)!.status)) reviveFlag(target, e, null)
    }
  }

  for (const r of sameSave) {
    if (r.status === 'done' && state.get(r.id)!.status !== 'done') continue
    const line = changeLine(r)
    if (line && !changed.includes(line)) changed.push(line)
  }

  const actives = (k: Kind) => [...state.values()].filter(i => i.kind === k && isActive(i.status)).sort((a, b) => Number(b.id.slice(1)) - Number(a.id.slice(1)))
  for (const i of actives('L').slice(CAPS.learned)) {
    toArchive(i.id, 'archived-cap', '(over the Learned cap)')
    changed.push(`${i.id} archived over the cap`)
  }
  for (const i of actives('Q').filter(i => /^\[decide\]/.test(i.text)).slice(CAPS.decide)) {
    toArchive(i.id, 'archived-cap', '(over the decide cap)')
    changed.push(`${i.id} archived over the cap`)
  }

  const sections: Section[] = []
  const draftOrder = new Map<string, number>()
  drafts.forEach((d, n) => {
    if (d.id !== '' && !draftOrder.has(d.id) && !isAnswered(d)) draftOrder.set(d.id, n)
  })
  const ordered = (k: Kind) => {
    const list = actives(k)
    return list.sort((a, b) => (draftOrder.get(a.id) ?? 1e9 + 1e4 - Number(a.id.slice(1))) - (draftOrder.get(b.id) ?? 1e9 + 1e4 - Number(b.id.slice(1))))
  }
  const carried = [...strays.keys()].filter(id => !heldCut.includes(id))
  if (carried.length > 0) log.push(`carried over as written, no readable ledger row: ${carried.join(' ')}`)
  const restored: string[] = []
  const render = (i: Item) => {
    if (!draftOrder.has(i.id)) restored.push(i.id)
    return lineOf(i)
  }
  const idSection = (head: string, kind: Kind) => {
    const list = ordered(kind)
    const left = [...strays.values()].filter(s => s.kind === kind).map(s => s.entry)
    if (list.length + left.length === 0) return null
    if (kind === 'D' && list.length > CAPS.dropped_full) {
      const byNew = [...list].sort((a, b) => Number(b.id.slice(1)) - Number(a.id.slice(1)))
      const full = new Set(byNew.slice(0, CAPS.dropped_full).map(i => i.id))
      return { head, lines: [...list.filter(i => full.has(i.id)).map(render), ...list.filter(i => !full.has(i.id)).map(i => `- [${i.id}] ${stub(i.text)}`), ...left] }
    }
    return { head, lines: [...list.map(render), ...left] }
  }
  const byHead = new Map<string, Section>()
  for (const s of kept) {
    const cur = byHead.get(s.head)
    if (cur) cur.lines.push(...s.lines)
    else byHead.set(s.head, { head: s.head, lines: [...s.lines] })
  }
  for (const [head, kind] of Object.entries(ID_SECTIONS)) {
    const s = idSection(head, kind)
    if (s) byHead.set(head, s)
  }
  if (restored.length > 0) log.push(`restored from the ledger: ${restored.slice(0, 20).join(' ')}${restored.length > 20 ? ` and ${restored.length - 20} more` : ''}`)
  const prevRules = g.prevRules && !isEmptyText(g.prevRules) ? trimBlank(g.prevRules) : null
  if (!byHead.has('Rules') && prevRules) {
    byHead.set('Rules', { head: 'Rules', lines: [...prevRules] })
    log.push(RULES_CARRIED)
    changed.push(RULES_CARRIED)
  }
  const rules = kept.find(s => s.head === 'Rules')
  if (rules && prevRules && trimBlank(rules.lines).length < prevRules.length && !parsed.sections.some(s => ['Learned', 'Open questions', 'Where'].includes(s.head))) {
    log.push('Rules got shorter and no later section follows; the reply may have been cut')
  }
  const isShort = g.personMessages !== null && g.personMessages < SHORT_WORK_MESSAGES
  for (const head of SECTION_ORDER) {
    if (head === HEAD.facts || head === HEAD.notes || head === HEAD.changed) continue
    if (head === HEAD.where) {
      for (const [h, s] of byHead) if (!KNOWN.includes(h)) pushSection(s)
    }
    const s = byHead.get(head)
    if (!s) continue
    if (isShort && head === 'Rules' && !prevRules) continue
    pushSection(s)
  }
  function pushSection(s: Section) {
    const lines = trimBlank(s.lines.flatMap(l => l.split(NL)))
    if (isEmptyText(lines)) return
    sections.push({ head: s.head, lines: ID_SECTIONS[s.head] === undefined ? closed(lines) : lines })
  }
  return { sections, pre: parsed.pre, newRows, archived, changed, log, counters, modelChanged }
}

function changeLine(r: Row) {
  if (r.status === 'superseded') return `${r.id} superseded by ${r.target ?? '?'}`
  if (r.status === 'lifted') return `${r.id} lifted by ${r.target ?? '?'}`
  if (r.status === 'reinstated') return `${r.id} reinstated${r.target ? ` by ${r.target}` : ''}`
  if (r.status === 'done') return `${r.id} done`
  if (r.status === 'answered') return `${r.id} ${r.mark ?? 'answered'}`
  if (r.status === 'passed-over') return `${r.id} passed over`
  if (r.status === 'merged') return `${r.id} merged into ${r.target ?? '?'}`
  if (r.status === 'archived-cap') return `${r.id} archived over the cap`
  return ''
}

export function stub(text: string) {
  const one = text.replace(/\s+/g, ' ').trim()
  return one.length <= 60 ? one : `${one.slice(0, 60)}…`
}

function trimBlank(lines: readonly string[]) {
  let a = 0
  let b = lines.length
  while (a < b && lines[a]!.trim() === '') a++
  while (b > a && lines[b - 1]!.trim() === '') b--
  return lines.slice(a, b)
}

export function activeBlock(rows: readonly Row[]) {
  const items = [...itemsOf(rows).values()].filter(i => isActive(i.status))
  if (items.length === 0) return ''
  const by = (k: Kind, head: string) => {
    const l = items.filter(i => i.kind === k).map(lineOf)
    return l.length ? [`${head}:`, ...l] : []
  }
  return ['Active items, in full (one you leave out stays exactly as it is):', ...by('R', 'Rulings'), ...by('D', 'Dropped'), ...by('L', 'Learned'), ...by('Q', 'Open questions')].join(NL)
}

const lineOf = (i: Item) => `- [${i.id}] ${i.text}${markText(i.mark)}${scopeText(i.scope)}`

const LEDGER_ONLY = 'Also active in the ledger, not in this save yet'
const holdsItems = (head: string) => ID_SECTIONS[head] !== undefined || head === LEDGER_ONLY
const holdsRulings = (head: string) => head === 'Rulings' || head === LEDGER_ONLY

type Piece = { head: string; text: string; isHead: boolean; entry: string }
function piecesOf(body: string): Piece[] {
  const out: Piece[] = []
  let head = ''
  let at = -1
  const lines = body.split(/\r?\n/)
  const inCode = codeLines(lines)
  for (const [i, l] of lines.entries()) {
    const m = inCode[i] ? null : /^##\s+(.+?)\s*$/.exec(l)
    if (m) {
      head = canonHead(m[1] ?? '')
      at = -1
      out.push({ head, text: l, isHead: true, entry: '' })
      continue
    }
    const isBullet = holdsItems(head) && TOP_BULLET.test(l)
    if (!isBullet && at >= 0 && isContinued(l)) {
      const text = [...out.slice(at).map(p => p.text), l].join(NL)
      out.length = at + 1
      out[at]!.text = text
      continue
    }
    if (isBullet) at = out.length
    out.push({ head, text: l, isHead: false, entry: isBullet ? l : '' })
  }
  for (const p of out) {
    if (p.entry === '') continue
    const lines = p.text.split(NL).filter(l => l.trim() !== '')
    const entry = entriesOf(lines)[0] ?? ''
    p.entry = entry.split(NL).length === lines.length ? entry : p.text
  }
  return out
}

const joinPieces = (pieces: readonly Piece[]) => pieces.map(p => p.text).join(NL)
const ENTRY_ID = /^- \[([RDLQ][1-9]\d{0,5})\] ?/

function wasShown(entry: string, own: readonly Row[]): boolean {
  const words = entry.replace(ENTRY_ID, '')
  const marks = new Set(['', ...own.map(r => markText(r.mark))])
  const scopes = new Set(['', ...own.map(r => scopeText(r.scope))])
  return own.some(r => {
    if (!words.startsWith(r.text)) return false
    const rest = words.slice(r.text.length)
    return [...marks].some(m => rest.startsWith(m) && scopes.has(rest.slice(m.length)))
  })
}

function rowsById(rows: readonly Row[]) {
  const out = new Map<string, Row[]>()
  for (const r of rows) {
    const list = out.get(r.id)
    if (list) list.push(r)
    else out.set(r.id, [r])
  }
  return out
}

export function withoutKnownItems(body: string, rows: readonly Row[]): string {
  const byId = rowsById(rows)
  const isKnown = (p: Piece) => {
    if (p.entry === '') return SHORT_NOTE.test(p.text)
    const own = byId.get(ENTRY_ID.exec(p.entry)?.[1] ?? '')
    if (!own) return false
    const words = p.entry.replace(ENTRY_ID, '')
    return words === '' || wasShown(p.entry, own) || own.some(r => (r.kind === 'R' && isShortOf(words, r.text)) || (r.kind === 'D' && words === stub(r.text)))
  }
  const left = piecesOf(body).filter(p => p.isHead || ID_SECTIONS[p.head] === undefined || !isKnown(p))
  const isEmpty = (i: number) => {
    for (let n = i + 1; n < left.length && !left[n]!.isHead; n++) if (left[n]!.text.trim() !== '') return false
    return true
  }
  return joinPieces(left.filter((p, i) => !(p.isHead && ID_SECTIONS[p.head] !== undefined && isEmpty(i)))).replace(/\n{3,}/g, '\n\n')
}

export function fullWords(body: string, rows: readonly Row[]): string {
  return completeSave(body, rows).body
}

export function completeSave(body: string, rows: readonly Row[]): { body: string; cut: string[] } {
  const items = itemsOf(rows)
  const byId = rowsById(rows)
  const cut: string[] = []
  const pieces = piecesOf(body)
  const hasNote = pieces.some(p => p.head === 'Rulings' && SHORT_NOTE.test(p.text))
  for (const p of pieces) {
    if (p.entry === '' || (p.head !== 'Rulings' && p.head !== HEAD.dropped)) continue
    const [first = '', ...more] = p.text.split(NL)
    const id = ENTRY_ID.exec(p.entry)?.[1] ?? ''
    const it = items.get(id)
    const words = first.trimEnd().replace(ENTRY_ID, '')
    if (!it) {
      if (id !== '' && (isCutLine(id[0] as Kind, words) || (hasNote && holdsCut(id[0] as Kind, words)))) cut.push(id)
      continue
    }
    if (it.kind === 'D') {
      if (words !== it.text && words === stub(it.text)) p.text = [`- [${id}] ${it.text}`, ...more].join(NL)
      continue
    }
    if (it.kind !== 'R') continue
    const isWhole = p.entry.startsWith(`- [${id}] ${it.text}`)
    const short = isWhole ? '' : shortOf(words, it.text)
    if (short !== '') p.text = [`${lineOf(it)}${words.slice(short.length)}`, ...more].join(NL)
    else if (wasShown(p.entry, byId.get(id)!)) p.text = p.entry === lineOf(it) ? p.text : lineOf(it)
    else if (isActive(it.status)) p.text += [markText(it.mark), scopeText(it.scope)].filter(s => s !== '' && !p.text.includes(s.trim())).join('')
    const at = words.search(CUT)
    if (!isWhole && short === '' && hasNote && at >= 0 && !it.text.startsWith(words.slice(0, at + SHORT_TAIL.length))) cut.push(id)
  }
  return { body: joinPieces(cut.length > 0 ? pieces : pieces.filter(p => !(p.head === 'Rulings' && SHORT_NOTE.test(p.text)))), cut }
}

function withoutKeptLine(body: string): string {
  const lines = body.split(NL)
  const inCode = codeLines(lines)
  const heads = lines.map((l, i) => (inCode[i] ? undefined : /^##\s+(.+?)\s*$/.exec(l)?.[1]))
  const from = heads.findIndex(h => h !== undefined && canonHead(h) === HEAD.facts)
  if (from < 0) return body
  const next = heads.findIndex((h, i) => i > from && h !== undefined)
  const end = next < 0 ? lines.length : next
  const facts = lines.slice(from + 1, end).filter(l => !isKeptLine(l))
  const own = facts.some(l => l.trim() !== '') ? [lines[from]!, ...facts] : []
  return [...lines.slice(0, from), ...own, ...lines.slice(end)].join(NL)
}

export function shareSave(body: string, rows: readonly Row[]): { text: string; cut: string[] } {
  const { body: whole, cut } = completeSave(body, rows)
  const text = withoutKeptLine(whole)
  if (cut.length === 0) return { text, cut }
  const pieces = piecesOf(text).filter(p => !(p.head === 'Rulings' && SHORT_NOTE.test(p.text)))
  const at = pieces.find(p => p.isHead && p.head === 'Rulings')
  if (at && cut.some(id => id.startsWith('R'))) at.text += `${NL}> Rulings ending in … are shortened in this copy.`
  return { text: joinPieces(pieces), cut }
}

function withLedgerOnly(body: string, rows: readonly Row[]): string {
  const pieces = piecesOf(body)
  const shown = new Set(pieces.map(p => ENTRY_ID.exec(p.entry)?.[1] ?? ''))
  const items = [...itemsOf(rows).values()].filter(i => (i.kind === 'R' || i.kind === 'Q') && isActive(i.status) && !shown.has(i.id))
  if (items.length === 0) return body
  const block = [`## ${LEDGER_ONLY}`, ...items.filter(i => i.kind === 'R').sort(byAge).reverse().map(lineOf), ...items.filter(i => i.kind === 'Q').sort(byAge).map(lineOf), ''].join(NL)
  const at = pieces.findIndex(p => p.isHead && p.head === 'Rulings')
  const next = at < 0 ? -1 : pieces.findIndex((p, i) => i > at && p.isHead)
  if (next < 0) return `${body.trimEnd()}${NL}${NL}${block}`
  return [joinPieces(pieces.slice(0, next)).trimEnd(), '', block, joinPieces(pieces.slice(next))].join(NL)
}

function shortPlan(rows: readonly Row[], otherText: string, over: number): Map<string, string> {
  const plan = new Map<string, string>()
  const items = [...itemsOf(rows).values()]
  const named = namedIds(items)
  const shown = new Set(otherText.match(/\bR[1-9]\d{0,5}\b/g) ?? [])
  const can = items.filter(i => i.kind === 'R' && isActive(i.status) && markText(i.mark) === '' && !i.scope && !i.text.includes('```') && !named.has(i.id) && !shown.has(i.id)).sort(byAge)
  let left = over
  for (const width of SHORT_WIDTHS) {
    for (const i of can) {
      if (left <= 0) return plan
      const now = plan.get(i.id) ?? i.text
      const short = shortLine(i.text, width)
      if (short.length >= now.length) continue
      plan.set(i.id, short)
      left -= now.length - short.length
    }
  }
  return plan
}

function withShortNote(body: string, note: string): string {
  const pieces = piecesOf(body).filter(p => !(p.head === 'Rulings' && SHORT_NOTE.test(p.text)))
  const at = pieces.find(p => p.isHead && holdsRulings(p.head))
  if (at) at.text += `${NL}${note}`
  return joinPieces(pieces)
}

function shortenRulings(body: string, rows: readonly Row[], otherText: string, over: number, lineage: string): string {
  if (over <= 0) return body
  const note = shortNote(lineage)
  const plan = shortPlan(rows, otherText, over + note.length + 1)
  if (plan.size === 0) return body
  const items = itemsOf(rows)
  const pieces = piecesOf(withShortNote(body, note))
  for (const p of pieces) {
    if (!holdsRulings(p.head)) continue
    const it = items.get(ENTRY_ID.exec(p.entry)?.[1] ?? '')
    const short = it ? plan.get(it.id) : undefined
    if (it && short !== undefined && p.entry === lineOf(it)) p.text = `- [${it.id}] ${short}`
  }
  return joinPieces(pieces)
}

const outsideRulings = (body: string, without: readonly string[] = []) => piecesOf(body).filter(p => !holdsRulings(p.head) && !without.includes(p.head)).map(p => p.text).join(NL)

export function fitSave(whole: string, rows: readonly Row[], room: number, lineage: string): string {
  const hasCut = straysOf(whole, rows).some(s => holdsCut(s.kind, s.entry))
  const body = hasCut ? withShortNote(whole, shortNote(lineage)) : whole
  return body.length <= room ? body : shortenRulings(body, rows, outsideRulings(body, [HEAD.facts, HEAD.changed]), body.length - room, lineage)
}

export type Facts = { kept?: string; folder?: string; messages?: number; branch?: string; commit?: string; uncommitted?: string[]; touched?: string[]; ledger?: string; tests?: string; agents?: string[] }

export function factsLines(f: Facts) {
  const out: string[] = []
  if (f.branch) out.push(`- Branch: \`${f.branch}\``)
  if (f.branch && f.commit) out.push(`- Commit: \`${f.commit}\``)
  if (f.branch && f.uncommitted && f.uncommitted.length > 0) out.push(`- Uncommitted: ${f.uncommitted.slice(0, 8).map(p => `\`${p}\``).join(', ')}`)
  if (f.touched && f.touched.length > 0) out.push(`- Changed this chat: ${f.touched.slice(0, 8).map(p => `\`${p}\``).join(', ')}${f.touched.length > 8 ? `, +${f.touched.length - 8} more` : ''}`)
  if (f.ledger) out.push(`- Ledger: ${f.ledger}`)
  if (f.tests) out.push(`- Last check: ${f.tests}`)
  if (f.agents && f.agents.length > 0) out.push(`- Agents running: ${f.agents.join(', ')}`)
  if (f.kept) out.push(`- ${f.kept}`)
  return out
}

export type Assemble = {
  title: string
  id8: string
  savedLocal: string
  saveN: number
  facts: Facts
  mapName: string
  archiveCount: number
  guarded: GuardOut
  notes: string
}

export const ownTop = (pre: readonly string[]) =>
  pre.filter(l => {
    const t = l.trim()
    return t !== '' && !/^#\s/.test(t) && !/^>\s*\*\*Now:\*\*/.test(t) && !/^`Session /.test(t) && !/^Session: \[\[/.test(t) && !/^Reading: /.test(t) && !/^[*_\s>-]*tags[*_]*\s*:/i.test(t) && !/^>/.test(t)
  })

export function assembleBody(a: Assemble) {
  const now = a.guarded.pre.find(l => /^>\s*\*\*Now:\*\*/.test(l.trim())) ?? ''
  const extraPre = ownTop(a.guarded.pre)
  const head = [
    `# ${a.title}`,
    `\`Session ${a.id8} · saved ${a.savedLocal} · save ${a.saveN}${a.facts.messages !== undefined ? ` · ${a.facts.messages} messages` : ''}${a.facts.folder ? ` · ${a.facts.folder}` : ''}\``,
    `Session: [[session-${a.id8}]] · Map: [[${a.mapName}]] · Timeline: [[session-${a.id8}#Timeline]]${a.archiveCount > 0 ? ` · Archive: ${a.archiveCount}` : ''}`,
    READING_LINE,
    '',
  ]
  if (now) head.push(now.trim(), '')
  if (extraPre.length) head.push(...extraPre, '')
  const out = [...head]
  const facts = factsLines(a.facts)
  if (facts.length) out.push('## Facts', ...facts, '')
  for (const s of a.guarded.sections) out.push([`## ${s.head}`, ...s.lines, ''].join(NL))
  const changed = [...a.guarded.changed.map(c => `- ${c}`), ...a.guarded.modelChanged.filter(l => !a.guarded.changed.some(c => l.includes(c)))]
  if (changed.length) out.push('## Changed since last save', ...changed, '')
  if (a.notes.trim() !== '') out.push('## Notes', a.notes.trim(), '')
  return out.join(NL).replace(/\n{3,}/g, '\n\n').trimEnd() + NL
}

export function itemIds(lines: readonly string[], isStrict = false): string[] {
  const inCode = codeLines(lines)
  let isOwner = false
  let isShown = false
  return lines.map((l, i) => {
    const h = /^##\s+(.+?)\s*$/.exec(l)
    if (h) isShown = ID_SECTIONS[canonHead(h[1]!)] !== undefined
    if (h && !inCode[i]) isOwner = isShown
    return ((isOwner || (isShown && !isStrict)) && /^- \[([RDLQ]\d+)\]/.exec(l)?.[1]) || ''
  })
}

export function checkSave(body: string, rows: readonly Row[], metaIds: Counters): string[] {
  const bad: string[] = []
  const ids: string[] = []
  const lines = body.split(/\r?\n/)
  for (const [i, id] of itemIds(lines, true).entries()) {
    if (id === '') continue
    if (!/^- \[(R|D|L|Q)([1-9][0-9]{0,5})\] /.test(lines[i]!)) bad.push(`check:id-format ${id}`)
    if (ids.includes(id)) bad.push(`check:id-unique ${id}`)
    ids.push(id)
  }
  const firsts = new Set<string>()
  const seen = new Set<string>()
  for (const r of rows) {
    if (!seen.has(r.id)) firsts.add(r.id)
    seen.add(r.id)
  }
  const c = countersOf(rows, { R: 0, D: 0, L: 0, Q: 0 })
  for (const k of ['R', 'D', 'L', 'Q'] as Kind[]) if (metaIds[k] < c[k]) bad.push(`check:id-monotonic ${k}`)
  const items = itemsOf(rows)
  const written = new Set(itemIds(lines))
  for (const i of items.values()) {
    if (!isActive(i.status)) continue
    if (!written.has(i.id)) bad.push(`check:omitted-restored ${i.id}`)
  }
  const inCode = codeLines(lines)
  for (const h of [HEAD.facts, HEAD.notes, HEAD.changed]) if (lines.filter((l, i) => !inCode[i] && l.trim() === `## ${h}`).length > 1) bad.push(`check:echo-stripped ${h}`)
  return bad
}

export const RESTORE_MAX = CAPS.restore_chars

export const OVERLAP_VERBATIM = 'savepoint wrote both rulings word for word from the ledger, and the answers below; show them as they are, never re-quoted or reworded.'
export const OVERLAP_ANSWERS = ['newer wins on this point', 'older wins', 'both hold, with the split scope in one line', 'new wording that replaces both'] as const

export function restoreText(saveText: string, rows: readonly Row[], opts: { isLedgerUnread?: boolean; max?: number; now?: number; notes?: string } = {}) {
  const max = Math.min(opts.max ?? RESTORE_MAX, RESTORE_MAX)
  const items = [...itemsOf(rows).values()]
  const byId = new Map(items.map(i => [i.id, i] as const))
  const dropped = items.filter(i => i.kind === 'D' && isActive(i.status)).sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1)))
  const raw = opts.notes === undefined ? stripFm(saveText) : joinPieces(piecesOf(stripFm(saveText)).filter(p => p.head !== HEAD.notes))
  const done = completeSave(filterBody(raw, byId, dropped.length > 0), rows)
  const body = withLedgerOnly(done.body, rows)
  const strayDropped = dropped.length > 0 ? straysOf(raw, rows).filter(s => s.kind === 'D').map(s => s.entry) : []
  const has = (h: string) => new RegExp(`^##\\s+${h}\\s*$`, 'm').test(raw)
  const overlaps = items.filter(i => i.kind === 'Q' && isActive(i.status) && /^overlap:/.test(i.key ?? ''))
  const lines: string[] = [RESTORE_LINES.head, RESTORE_LINES.ids]
  if (opts.isLedgerUnread) lines.push('Warning: the ledger of this save could not be read, so Dropped in full and the latest status of each item are missing here, and rulings ending in … are missing the rest of their words. Say so before relying on them.')
  else if (done.cut.length > 0) lines.push(`Warning: the ledger has no full words for ${done.cut.join(' ')}, so these end in … and are missing the rest of their words. Say so before relying on them.`)
  if (overlaps.length > 0 || /\(overlaps \[R\d+\]\)/.test(body)) lines.push(RESTORE_LINES.overlaps)
  if (has('Dropped') || dropped.length > 0) lines.push(RESTORE_LINES.dropped)
  if (has('Facts')) lines.push(RESTORE_LINES.facts)
  lines.push(RESTORE_LINES.history)
  if (keptLineOf(raw) !== undefined) lines.push(RESTORE_LINES.kept)
  if (opts.notes === undefined ? has('Notes') : opts.notes !== '') lines.push(RESTORE_LINES.notes)
  const out: string[] = []
  for (const q of overlaps) {
    const m = /^overlap:(R\d+):(R\d+)$/.exec(q.key ?? '')
    const a = m ? items.find(i => i.id === m[1]) : undefined
    const b = m ? items.find(i => i.id === m[2]) : undefined
    if (!a || !b) continue
    out.push('', `## Overlap to ask about (${q.id})`, OVERLAP_VERBATIM, `- Newer [${a.id}] (${a.first.date}, ${a.first.by}): ${a.text}`, `- Older [${b.id}] (${b.first.date}, ${b.first.by}): ${b.text}`, `- Offer: ${OVERLAP_ANSWERS.map((t, i) => `${i + 1}. ${t}`).join('; ')}.`, `- Recommend one with a one-sentence reason from the work, ask once, then call mcp__savepoint__settle with qid ${q.id} and the choice (newer, older, split or reword, with words for the last two); only if that tool is missing or fails, record (answered: …) on ${q.id}. If passed over, mark (passed over).`)
  }
  const winners = [...namedIds(items.filter(i => i.kind === 'R' && i.scope).map(i => ({ ...i, mark: undefined })))].map(([id, by]) => ({ it: byId.get(id), by })).filter(w => w.it && !isActive(w.it.status))
  if (winners.length > 0) out.push('', '## Closed rulings a scope above still names', ...winners.map(({ it, by }) => `- [${it!.id}] ${it!.text} (${it!.status}${it!.target ? ` by ${it!.target}` : ''}; named by ${by})`))
  const closed = closedLately(rows, opts.now ?? Date.now())
  if (closed.length > 0) out.push('', '## Closed in the last 24 hours', 'These rulings were carried out and left the save. If one still holds, say so; "- [R12] (reinstated)" in the next save brings it back.', ...closed)
  const full = dropped.length > 0 ? ['', '## Dropped (in full, from the ledger)', ...dropped.map(i => `- [${i.id}] ${i.text}`), ...strayDropped] : []
  const brief = dropped.length > 0 ? ['', '## Dropped (one line each; the ledger holds them in full)', ...dropped.map(i => `- [${i.id}] ${stub(i.text)}`), ...strayDropped] : []
  const compose = (main: string, end: readonly string[]) => [lines.join(NL), '', main.trim(), ...out, ...end].join(NL).trimEnd() + NL
  let text = compose(body, full)
  if (text.length <= max) return text
  const free = shortenFree(body, text.length - max + RESTORE_LINES.shortened.length + 1)
  if (free.isCut) lines.push(RESTORE_LINES.shortened)
  text = compose(free.body, full)
  if (text.length <= max) return text
  text = compose(free.body, brief)
  if (text.length <= max) return text
  if (free.isCut) {
    const notice = lines.pop()!
    text = compose(body, brief)
    if (text.length <= max) return text
    lines.push(notice)
    text = compose(free.body, brief)
  }
  let last = free.body
  if (keptLineOf(raw) !== undefined) {
    lines.splice(lines.indexOf(RESTORE_LINES.kept), 1)
    last = withoutKeptLine(last)
    if (!/^##\s+Facts\s*$/m.test(last)) lines.splice(lines.indexOf(RESTORE_LINES.facts), 1)
    text = compose(last, brief)
    if (text.length <= max) return text
  }
  const lineage = /^meta:.*\blineage:\s*"?([a-z0-9-]+)/im.exec(saveText)?.[1] ?? ''
  const main = shortenRulings(last, rows, `${outsideRulings(body)}${NL}${opts.notes ?? ''}`, text.length - max, lineage)
  text = compose(main, brief)
  if (text.length > max) {
    lines.splice(1, 0, `Warning: this save is over the ${RESTORE_MAX} characters one message can carry, so its end may not reach you. Say so, and read the save file for the rest before relying on it.`)
    text = compose(main, brief)
  }
  return text
}

const isKnownHead = (l: string) => l.startsWith('## ') && KNOWN.includes(canonHead(l.slice(3)))

function filterBody(body: string, byId: Map<string, Item>, isDroppedSent: boolean) {
  const out: string[] = []
  let inDropped = false
  let skipping = false
  const lines = body.split(/\r?\n/)
  const inCode = codeLines(lines)
  const ids = itemIds(lines)
  for (const [i, l] of lines.entries()) {
    const h: RegExpExecArray | null = inCode[i] && !(inDropped && isKnownHead(l)) ? null : /^##\s+(.+?)\s*$/.exec(l)
    if (h) {
      inDropped = isDroppedSent && canonHead(h[1] ?? '') === HEAD.dropped
      skipping = false
      if (inDropped) continue
      out.push(l)
      continue
    }
    if (inDropped) continue
    if (ids[i] !== '') {
      const it = byId.get(ids[i]!)
      skipping = !!it && !isActive(it.status)
      if (skipping) continue
    } else if (skipping && (/^\s+\S/.test(l) || l.trim() === '')) {
      if (l.trim() === '') skipping = false
      else continue
    } else skipping = false
    out.push(l)
  }
  return out.join(NL)
}

function stripFm(text: string) {
  const m = /^---\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/.exec(text)
  return m ? text.slice(m[0].length) : text
}

export const RULES_CARRIED = 'Rules carried forward from the previous save'

export function rulesOf(body: string): string[] | null {
  const out: string[] = []
  let found = false
  for (const s of parseBody(body).sections) {
    if (s.head !== 'Rules') continue
    found = true
    out.push(...s.lines)
  }
  return found && !isEmptyText(out) ? trimBlank(out) : null
}

export function scopeText(scope: string | undefined) {
  return scope ? ` (scope: ${scope})` : ''
}

export function markText(mark: string | undefined) {
  if (mark?.startsWith('overlaps ')) return ` (overlaps [${mark.slice(9)}])`
  if (mark?.startsWith('scope ')) return ` (scope: ${mark.slice(6)})`
  return ''
}

const PAIR_KEY = /^(overlap|drift):(R\d+|D\d+):(R\d+|D\d+)$/
function splitScope(ans: string) {
  const words = answerWords(ans)
  return new RegExp(`^${BALANCED}$`).test(words) ? words : words.replace(/[()]+/g, ' ').replace(/\s+/g, ' ').trim()
}

export type AnswerChoice = 'newer' | 'older' | 'split' | 'reword'
export function answerChoice(ans: string): AnswerChoice | null {
  const a = ans.toLowerCase()
  const tokens: [RegExp, AnswerChoice][] = [
    [/newer wins/, 'newer'],
    [/older wins/, 'older'],
    [/both hold|split scope|\bsplit\b/, 'split'],
    [/new wording|replaces both|\breword/, 'reword'],
  ]
  let best: { at: number; c: AnswerChoice } | null = null
  for (const [re, c] of tokens) {
    const m = re.exec(a)
    if (m && (best === null || m.index < best.at)) best = { at: m.index, c }
  }
  return best?.c ?? null
}

const unquoted = (s: string) => {
  const q = /^(?:"([^"]+)"|“([^”]+)”)[.,;]?$/.exec(s.trim())
  return (q?.[1] ?? q?.[2] ?? s).trim()
}

export function answerWords(ans: string) {
  const whole = unquoted(ans)
  const m = /(?:split scope|both hold|new wording|replaces both|reword(?:ed)?)\s*(?:[,:;—-]\s*|\s+(?:with|to|as)\s+|(?=["“]))(.+)$/is.exec(whole)
  if (!m) return unquoted(/"[^"]{3,}"|“[^”]{3,}”/.exec(whole)?.[0] ?? '')
  return unquoted(m[1]!.replace(/^(?:split scope|with the split scope)\s*[,:;-]?\s*/i, ''))
}
