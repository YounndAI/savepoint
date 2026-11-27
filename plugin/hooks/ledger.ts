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

// Save format v2.1: stable ids, the never-reuse ledger, the guard that turns
// a model draft into a save body, and the restore text. Pure: callers read and write the files.

import { CAPS, ID_SECTIONS, READING_LINE, RESTORE_LINES, SECTION_ORDER, SHORT_WORK_MESSAGES, type Kind, type Location, type Status } from './protocol'

const NL = String.fromCharCode(10)
// Save-file headings, read from the file format, which stays English in every
// UI language (a UI switch never rewrites a save). Never compare a heading to
// catalog text.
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
  // Added beyond the spec's field list: the save that wrote the row (the
  // refresh double pass reuses its ids), a flag key (overlap, revival,
  // merge proposal), a mark target, and a kept non-status mark.
  save?: string
  key?: string
  target?: string
  mark?: string
  // A ruling's scope after an overlap answer; later rows never clear it.
  scope?: string
}

export type Item = { id: string; kind: Kind; text: string; status: Status; location: Location; key?: string; target?: string; mark?: string; scope?: string; first: Row }

// ---------- keys and hashes

// Pure: an item's identity for matching: no id, no marks, no punctuation or case.
export function itemKey(text: string) {
  return stripMarks(text.replace(/^\s*[-*]\s+/, '').replace(/^\[(?:[RDLQ]\d+|new)\]\s*/, ''))
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

// Pure: FNV-1a, 8 hex digits.
export function hashOf(s: string) {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h.toString(16).padStart(8, '0')
}

// ---------- ledger file

// A lineage is a session id (8 hex) or a safe slug; anything else (a path,
// "..") never reaches a file name.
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
      if (r && typeof r.id === 'string' && /^[RDLQ][1-9]\d{0,3}$/.test(r.id) && typeof r.text === 'string') out.push(r as Row)
    } catch {
      // A torn last line (a crash mid-write) is skipped; earlier rows stand.
    }
  }
  return out
}

export function serializeRows(rows: readonly Row[]) {
  return rows.map(r => JSON.stringify(r)).join(NL) + (rows.length ? NL : '')
}

// Pure: every id's state: the first row's text, the latest row's status.
export function itemsOf(rows: readonly Row[]): Map<string, Item> {
  const m = new Map<string, Item>()
  for (const r of rows) {
    const had = m.get(r.id)
    if (!had) {
      m.set(r.id, { id: r.id, kind: r.kind, text: r.text, status: r.status, location: r.location, key: r.key, target: r.target, mark: r.mark, scope: r.scope, first: r })
      continue
    }
    had.status = r.status
    had.location = r.location
    if (r.key !== undefined) had.key = r.key
    if (r.target !== undefined) had.target = r.target
    had.mark = r.mark
    if (r.scope !== undefined) had.scope = r.scope
    // Rulings and Dropped keep their first words; Learned and questions take updates.
    if ((r.kind === 'L' || r.kind === 'Q') && r.text !== '') had.text = r.text
  }
  return m
}

export const isActive = (s: Status) => s === 'active' || s === 'reinstated'

export type Counters = Record<Kind, number>

// Pure: "R3 D1 Q3" both ways.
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

// ---------- marks

export type Marks = { done?: true; superseded?: string; reinstated?: string; lifted?: string; overlaps?: string; revives?: string; answered?: string; passed?: true; scope?: string }

const MARK_RES: [keyof Marks, RegExp][] = [
  ['done', /\(done\)/],
  // Any kind is read, so a wrong-kind target is seen and refused, not missed.
  ['superseded', /\(superseded by \[([RDLQ][1-9]\d{0,3}|new)\]\)/],
  ['reinstated', /\(reinstated by \[([RDLQ][1-9]\d{0,3}|new)\]\)/],
  ['lifted', /\(lifted by \[([RDLQ][1-9]\d{0,3}|new)\]\)/],
  ['overlaps', /\(overlaps \[([RDLQ][1-9]\d{0,3}|new)\]\)/],
  ['revives', /\(revives \[([RDLQ][1-9]\d{0,3})\]\)/],
  ['answered', /\(answered: ([^)]*)\)/],
  ['passed', /\(passed over\)/],
  // Code-written; read so a model echo is stripped, never applied.
  ['scope', /\(scope: ([^)]*)\)/],
]

// Marks are read only at the end of a bullet, one after another: a mark
// inside the words (a ruling quoting "(done)") is the person's text.
const TAIL_RES: [keyof Marks, RegExp][] = MARK_RES.map(([k, re]) => [k, new RegExp(`(?:^|\\s)${re.source}\\s*$`)])
function tailMarks(text: string): { marks: Marks; rest: string } {
  const m: Marks = {}
  let t = text.trimEnd()
  for (let guard = 0; guard < 12; guard++) {
    const hit = TAIL_RES.find(([k, re]) => (m as any)[k] === undefined && re.test(t))
    if (!hit) break
    const [k, re] = hit
    const x = re.exec(t)!
    ;(m as any)[k] = k === 'done' || k === 'passed' ? true : (x[1] ?? '').trim()
    t = t.slice(0, x.index).trimEnd()
  }
  return { marks: m, rest: t }
}

export function marksOf(text: string): Marks {
  return tailMarks(text).marks
}

export function stripMarks(text: string) {
  return tailMarks(text).rest.trim()
}

// ---------- body sections

export type Section = { head: string; lines: string[] }
export type Parsed = { pre: string[]; sections: Section[] }

const KNOWN = [...SECTION_ORDER] as string[]

// Pure: a heading the model wrote with the spec's explanation after a colon
// gets the bare name back; anything else is kept as written.
function canonHead(h: string) {
  const t = h.trim()
  for (const k of KNOWN) if (t.toLowerCase() === k.toLowerCase() || t.toLowerCase().startsWith(`${k.toLowerCase()}:`)) return k
  return t
}

export function parseBody(body: string): Parsed {
  const pre: string[] = []
  const sections: Section[] = []
  let fence = false
  for (const l of body.split(/\r?\n/)) {
    if (/^\s*```/.test(l)) fence = !fence
    const m = !fence ? /^##\s+(.+?)\s*$/.exec(l) : null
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

// Pure: top-level bullets with their nested lines, as whole entries.
export function entriesOf(lines: readonly string[]): string[] {
  const out: string[] = []
  for (const l of lines) {
    if (TOP_BULLET.test(l)) out.push(l.replace(TOP_BULLET, '- ').trimEnd())
    else if (out.length > 0 && l.trim() !== '' && (/^\s+\S/.test(l) || !/^\s*(\||#|>|\*\*)/.test(l))) out[out.length - 1] += `${NL}${l.trimEnd()}`
  }
  return out
}

const isEmptyText = (lines: readonly string[]) => lines.every(l => l.trim() === '' || /^[-*]?\s*(none|n\/a|none found|none yet)\.?\s*$/i.test(l.trim()))

// ---------- the guard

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
  // The previous save's Rules lines; a draft that leaves the whole section
  // out gets them back word for word.
  prevRules?: readonly string[] | null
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

const BULLET_ID = /^- \[([RDLQ])([1-9]\d{0,3})\](.*)$/s
const BULLET_NEW = /^- \[new\]\s*(.*)$/s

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
  // Rows this save id wrote on an earlier pass: their ids are reused.
  const sameSave = g.rows.filter(r => r.save === g.saveId)
  const mint = (kind: Kind, text: string, extra: Partial<Row> = {}) => {
    const k = itemKey(text)
    const again = sameSave.find(r => r.kind === kind && itemKey(r.text) === k && (extra.key === undefined || r.key === extra.key)) ?? newRows.find(r => r.kind === kind && itemKey(r.text) === k && r.status === 'active')
    if (again) return again.id
    counters[kind]++
    const id = `${kind}${counters[kind]}`
    row({ id, kind, text, status: 'active', location: 'save', ...extra })
    return id
  }

  const parsed = parseBody(g.draft)
  const modelChanged: string[] = []
  const kept: Section[] = []
  const drafts: Draft[] = []
  const seen = new Set<string>()
  for (const s of parsed.sections) {
    // Code-owned: the model's copy goes.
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
        else {
          log.push(`id ${want} ${known ? `is not a ${s.head} id` : 'is not in the ledger'}; read as new`)
          isNew = true
        }
      } else if (mn) {
        text = (mn[1] ?? '').trim()
        isNew = true
      } else {
        text = e.replace(/^- /, '').trim()
        isNew = true
      }
      if (id === '' && isEmptyText([text])) continue
      if (id !== '' && seen.has(id)) {
        log.push(`${id} repeated in the draft; one kept`)
        continue
      }
      if (id !== '') seen.add(id)
      drafts.push({ id, kind, text, marks: marksOf(text), section: s.head, isNew, isIdOnly: id !== '' && text === '' })
    }
  }

  // Flag keys already raised; known before the drift pass, which can open a question.
  const flags = new Set(all().map(r => r.key).filter((k): k is string => !!k))

  // Resolve: known text, drift, new items.
  for (const d of drafts) {
    if (d.isNew) {
      const body = stripMarks(d.text)
      if (body === '') continue
      // A new bullet equal to an active item of its kind is that item.
      const same = [...state.values()].find(i => i.kind === d.kind && isActive(i.status) && itemKey(i.text) === itemKey(body))
      d.id = same ? same.id : mint(d.kind, body)
      if (seen.has(d.id) && same) {
        log.push(`${d.id} written twice; one kept`)
        d.text = ''
        continue
      }
      seen.add(d.id)
      continue
    }
    const it = state.get(d.id)!
    if (d.isIdOnly) continue
    const body = stripMarks(d.text)
    if (body === '' || itemKey(body) === itemKey(it.text)) continue
    if (d.kind === 'R' || d.kind === 'D') {
      // The ledger's words win; a quote the ledger lacks becomes a new item.
      const quotes = [...body.matchAll(/"([^"]{3,})"|“([^”]{3,})”/g)].map(m => (m[1] ?? m[2] ?? '').trim())
      const extra = quotes.find(q => !it.text.includes(q))
      if (extra !== undefined) {
        const nid = mint(d.kind, body)
        if (nid !== d.id) {
          seen.add(nid)
          drafts.push({ id: nid, kind: d.kind, text: body, marks: {}, section: d.section, isNew: false, isIdOnly: true })
          openQuestion(`[conflict] ${nid} and ${d.id} read alike but quote differently; ${d.id} keeps its words until you decide. Waiting on: the person.`, `drift:${nid}:${d.id}`)
        }
      }
    } else if (isActive(it.status)) {
      row({ id: d.id, kind: d.kind, text: body, status: it.status, location: it.location })
    }
  }

  // Marks.
  const minted = (kind: Kind) => newRows.filter(r => r.kind === kind && !g.rows.some(o => o.id === r.id))
  const resolveTarget = (t: string, self: string) => (t === 'new' ? minted('R').find(r => r.id !== self)?.id ?? '' : t)
  const supersededChain = (from: string, to: string) => {
    // Would "from superseded by to" make a cycle? Walk to's targets.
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
    row({ id, kind: it.kind, text: it.text, status, location: 'archive', target })
    archived.push(`- [${id}] ${it.text} ${mark} (archived ${g.day})`)
  }
  function openQuestion(text: string, key: string) {
    if (flags.has(key)) return ''
    flags.add(key)
    const id = mint('Q', text, { key })
    return id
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
        if (!isOn && valid(t, 'R', d.id)) {
          row({ id: d.id, kind: 'R', text: it.text, status: 'reinstated', location: 'save', target: t })
          changed.push(`${d.id} reinstated by ${t}`)
        } else log.push(`(reinstated by [${m.reinstated}]) on ${d.id} not applied`)
      }
      if (m.done && isActive(state.get(d.id)!.status)) {
        toArchive(d.id, 'done', '(done)')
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
      if (m.answered !== undefined && isOn) {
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

  // The answer to a code-opened question applies its ruling marks.
  function applyAnswer(q: Item, ans: string) {
    const k = q.key ?? ''
    const ov = /^overlap:(R\d+):(R\d+)$/.exec(k)
    if (ov) {
      const [newer, older] = [ov[1]!, ov[2]!]
      const sup = (x: string, by: string) => {
        if (state.get(x) && isActive(state.get(x)!.status)) {
          toArchive(x, 'superseded', `(superseded by [${by}])`, by)
          changed.push(`${x} superseded by ${by}`)
        }
      }
      const words = answerWords(ans)
      // The overlap mark on the newer ruling goes once the person answered.
      const unmark = (x: string, scope?: string) => {
        const it = state.get(x)
        if (!it || !isActive(it.status)) return
        row({ id: x, kind: 'R', text: it.text, status: it.status, location: it.location, ...(scope !== undefined ? { scope } : {}) })
      }
      // The answer's own choice token decides, never a word inside the
      // person's split or new wording.
      const choice = answerChoice(ans)
      if (choice === 'split' && words !== '') {
        // Both stay active; the split line rides on the newer ruling.
        unmark(newer, words)
        changed.push(`${newer} scope split: ${words}`)
      } else if (choice === 'reword' && words !== '') {
        // A new ruling in the person's words replaces both.
        const nid = mint('R', words)
        sup(newer, nid)
        sup(older, nid)
        changed.push(`${nid} new wording replaces ${newer} and ${older}`)
      } else if (choice === 'newer') {
        // Newer wins on the overlapping point; the older holds elsewhere.
        unmark(newer)
        const o = state.get(older)
        if (o && isActive(o.status)) row({ id: older, kind: 'R', text: o.text, status: o.status, location: o.location, scope: `holds except where [${newer}] overlaps; [${newer}] wins there` })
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

  // Dropped revivals: a (revives [D#]) mark, or a bullet equal to an active dropped item.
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
  for (const s of kept) {
    for (const e of entriesOf(s.lines)) {
      const m = marksOf(e)
      const target = m.revives ?? droppedKeys.get(itemKey(e))
      if (target && state.get(target)?.kind === 'D' && isActive(state.get(target)!.status)) reviveFlag(target, e, null)
    }
  }

  // Changed lines this save id wrote on an earlier pass count too.
  for (const r of sameSave) {
    const line = changeLine(r)
    if (line && !changed.includes(line)) changed.push(line)
  }

  // Caps: Learned and [decide] overflow to the Archive.
  const actives = (k: Kind) => [...state.values()].filter(i => i.kind === k && isActive(i.status)).sort((a, b) => Number(b.id.slice(1)) - Number(a.id.slice(1)))
  for (const i of actives('L').slice(CAPS.learned)) {
    toArchive(i.id, 'archived-cap', '(over the Learned cap)')
    changed.push(`${i.id} archived over the cap`)
  }
  for (const i of actives('Q').filter(i => /^\[decide\]/.test(i.text)).slice(CAPS.decide)) {
    toArchive(i.id, 'archived-cap', '(over the decide cap)')
    changed.push(`${i.id} archived over the cap`)
  }

  // Every active item, in its section, with the ledger's words.
  const sections: Section[] = []
  const draftOrder = new Map<string, number>()
  drafts.forEach((d, n) => {
    if (d.id !== '' && !draftOrder.has(d.id)) draftOrder.set(d.id, n)
  })
  const ordered = (k: Kind) => {
    const list = actives(k)
    // Draft order first; restored items after, newest first.
    return list.sort((a, b) => (draftOrder.get(a.id) ?? 1e9 + 1e4 - Number(a.id.slice(1))) - (draftOrder.get(b.id) ?? 1e9 + 1e4 - Number(b.id.slice(1))))
  }
  const restored: string[] = []
  const render = (i: Item) => {
    if (!draftOrder.has(i.id)) restored.push(i.id)
    const mark = markText(i.mark)
    // The id is followed by a space; the person's words stay as written.
    return `- [${i.id}] ${i.text}${mark}${scopeText(i.scope)}`
  }
  const idSection = (head: string, kind: Kind) => {
    const list = ordered(kind)
    if (list.length === 0) return null
    if (kind === 'D' && list.length > CAPS.dropped_full) {
      const byNew = [...list].sort((a, b) => Number(b.id.slice(1)) - Number(a.id.slice(1)))
      const full = new Set(byNew.slice(0, CAPS.dropped_full).map(i => i.id))
      return { head, lines: [...list.filter(i => full.has(i.id)).map(render), ...list.filter(i => !full.has(i.id)).map(i => `- [${i.id}] ${stub(i.text)}`)] }
    }
    return { head, lines: list.map(render) }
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
  if (restored.length > 0) log.push(`restored from the ledger: ${restored.join(' ')}`)
  const prevRules = g.prevRules && !isEmptyText(g.prevRules) ? trimBlank(g.prevRules) : null
  if (!byHead.has('Rules') && prevRules) {
    byHead.set('Rules', { head: 'Rules', lines: [...prevRules] })
    log.push(RULES_CARRIED)
    changed.push(RULES_CARRIED)
  }
  const isShort = g.personMessages !== null && g.personMessages < SHORT_WORK_MESSAGES
  for (const head of SECTION_ORDER) {
    if (head === HEAD.facts || head === HEAD.notes || head === HEAD.changed) continue
    if (head === HEAD.where) {
      // Unknown headings keep their place before Where.
      for (const [h, s] of byHead) if (!KNOWN.includes(h)) pushSection(s)
    }
    const s = byHead.get(head)
    if (!s) continue
    if (isShort && head === 'Rules' && !prevRules) continue
    pushSection(s)
  }
  function pushSection(s: Section) {
    const lines = trimBlank(s.lines)
    if (isEmptyText(lines)) return
    sections.push({ head: s.head, lines })
  }
  return { sections, pre: parsed.pre, newRows, archived, changed, log, counters, modelChanged }
}

function changeLine(r: Row) {
  if (r.status === 'superseded') return `${r.id} superseded by ${r.target ?? '?'}`
  if (r.status === 'lifted') return `${r.id} lifted by ${r.target ?? '?'}`
  if (r.status === 'reinstated') return `${r.id} reinstated by ${r.target ?? '?'}`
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

// ---------- the prompt block of active items

// Pure: every active item in full with its id, for the draft prompt.
export function activeBlock(rows: readonly Row[]) {
  const items = [...itemsOf(rows).values()].filter(i => isActive(i.status))
  if (items.length === 0) return ''
  const by = (k: Kind, head: string) => {
    const l = items.filter(i => i.kind === k).map(i => `- [${i.id}] ${i.text}${markText(i.mark)}${scopeText(i.scope)}`)
    return l.length ? [`${head}:`, ...l] : []
  }
  return ['Active items (write "- [id]" alone to keep one unchanged):', ...by('R', 'Rulings'), ...by('D', 'Dropped'), ...by('L', 'Learned'), ...by('Q', 'Open questions')].join(NL)
}

// ---------- assembly

export type Facts = { folder?: string; messages?: number; branch?: string; commit?: string; uncommitted?: string[]; tests?: string; agents?: string[] }

// Pure: the Facts section, only when a field beyond time, folder and messages has a value.
export function factsLines(f: Facts) {
  const out: string[] = []
  if (f.branch) out.push(`- Branch: \`${f.branch}\``)
  if (f.branch && f.commit) out.push(`- Commit: \`${f.commit}\``)
  if (f.branch && f.uncommitted && f.uncommitted.length > 0) out.push(`- Uncommitted: ${f.uncommitted.slice(0, 8).map(p => `\`${p}\``).join(', ')}`)
  if (f.tests) out.push(`- Last check: ${f.tests}`)
  if (f.agents && f.agents.length > 0) out.push(`- Agents running: ${f.agents.join(', ')}`)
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

// Pure: the save body as written (everything below the frontmatter).
export function assembleBody(a: Assemble) {
  const now = a.guarded.pre.find(l => /^>\s*\*\*Now:\*\*/.test(l.trim())) ?? ''
  const extraPre = a.guarded.pre.filter(l => {
    const t = l.trim()
    return t !== '' && !/^#\s/.test(t) && !/^>\s*\*\*Now:\*\*/.test(t) && !/^`Session /.test(t) && !/^Session: \[\[/.test(t) && !/^Reading: /.test(t) && !/^[*_\s>-]*tags[*_]*\s*:/i.test(t) && !/^>/.test(t)
  })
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
  for (const s of a.guarded.sections) out.push(`## ${s.head}`, ...s.lines, '')
  const changed = [...a.guarded.changed.map(c => `- ${c}`), ...a.guarded.modelChanged.filter(l => !a.guarded.changed.some(c => l.includes(c)))]
  if (changed.length) out.push('## Changed since last save', ...changed, '')
  if (a.notes.trim() !== '') out.push('## Notes', a.notes.trim(), '')
  return out.join(NL).replace(/\n{3,}/g, '\n\n').trimEnd() + NL
}

// ---------- invariants (the ABORT checks that code can run on the text)

export function checkSave(body: string, rows: readonly Row[], metaIds: Counters): string[] {
  const bad: string[] = []
  const ids: string[] = []
  for (const l of body.split(/\r?\n/)) {
    const m = /^- \[([RDLQ]\d+)\]/.exec(l)
    if (!m) continue
    if (!/^- \[(R|D|L|Q)([1-9][0-9]{0,3})\] /.test(l) || /^- \[[RDLQ]\d+\]\(/.test(l)) bad.push(`check:id-format ${m[1]}`)
    if (ids.includes(m[1]!)) bad.push(`check:id-unique ${m[1]}`)
    ids.push(m[1]!)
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
  for (const i of items.values()) {
    if (!isActive(i.status)) continue
    if (!ids.includes(i.id)) bad.push(`check:omitted-restored ${i.id}`)
  }
  for (const h of [HEAD.facts, HEAD.notes, HEAD.changed]) if (body.split(/\r?\n/).filter(l => l.trim() === `## ${h}`).length > 1) bad.push(`check:echo-stripped ${h}`)
  return bad
}

// ---------- restore

// Pure: the save as sent with a restore: frontmatter stripped, the wrapper lines whose sections exist, every active Dropped
// item in full from the ledger.
// The host's limit on one restore block.
export const RESTORE_MAX = 100_000

export const OVERLAP_VERBATIM = 'savepoint wrote both rulings word for word from the ledger, and the answers below; show them as they are, never re-quoted or reworded.'
export const OVERLAP_ANSWERS = ['newer wins on this point', 'older wins', 'both hold, with the split scope in one line', 'new wording that replaces both'] as const

export function restoreText(saveText: string, rows: readonly Row[], opts: { isLedgerUnread?: boolean } = {}) {
  const items = [...itemsOf(rows).values()]
  const byId = new Map(items.map(i => [i.id, i] as const))
  const dropped = items.filter(i => i.kind === 'D' && isActive(i.status)).sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1)))
  // The save body as the ledger stands: an item the ledger has closed since
  // (done, superseded, answered) is not sent as current; the Dropped section
  // is sent once, in full, below, instead of the save's stubs.
  const raw = stripFm(saveText)
  const body = filterBody(raw, byId, dropped.length > 0)
  const has = (h: string) => new RegExp(`^##\\s+${h}\\s*$`, 'm').test(raw)
  const overlaps = items.filter(i => i.kind === 'Q' && isActive(i.status) && /^overlap:/.test(i.key ?? ''))
  const lines: string[] = [RESTORE_LINES.head, RESTORE_LINES.ids]
  if (opts.isLedgerUnread) lines.push('Warning: the ledger of this save could not be read, so Dropped in full and the latest status of each item are missing here. Say so before relying on them.')
  if (overlaps.length > 0 || /\(overlaps \[R\d+\]\)/.test(body)) lines.push(RESTORE_LINES.overlaps)
  if (has('Dropped') || dropped.length > 0) lines.push(RESTORE_LINES.dropped)
  if (has('Facts')) lines.push(RESTORE_LINES.facts)
  lines.push(RESTORE_LINES.history)
  if (has('Notes')) lines.push(RESTORE_LINES.notes)
  const out = [lines.join(NL), '', body.trim()]
  for (const q of overlaps) {
    const m = /^overlap:(R\d+):(R\d+)$/.exec(q.key ?? '')
    const a = m ? items.find(i => i.id === m[1]) : undefined
    const b = m ? items.find(i => i.id === m[2]) : undefined
    if (!a || !b) continue
    // Code writes the pair word for word and the four answers; the agent
    // only recommends, asks and records.
    out.push('', `## Overlap to ask about (${q.id})`, OVERLAP_VERBATIM, `- Newer [${a.id}] (${a.first.date}, ${a.first.by}): ${a.text}`, `- Older [${b.id}] (${b.first.date}, ${b.first.by}): ${b.text}`, `- Offer: ${OVERLAP_ANSWERS.map((t, i) => `${i + 1}. ${t}`).join('; ')}.`, `- Recommend one with a one-sentence reason from the work, ask once, then call mcp__savepoint__settle with qid ${q.id} and the choice (newer, older, split or reword, with words for the last two); only if that tool is missing or fails, record (answered: …) on ${q.id}. If passed over, mark (passed over).`)
  }
  const full = dropped.length > 0 ? ['', '## Dropped (in full, from the ledger)', ...dropped.map(i => `- [${i.id}] ${i.text}`)] : []
  let text = [...out, ...full].join(NL).trimEnd() + NL
  // Over the host's limit: Dropped goes back to one line each, then the end is cut and marked.
  if (text.length > RESTORE_MAX && dropped.length > 0) text = [...out, '', '## Dropped (one line each; the save file holds them in full)', ...dropped.map(i => `- [${i.id}] ${stub(i.text)}`)].join(NL).trimEnd() + NL
  if (text.length > RESTORE_MAX) {
    const note = `${NL}[... ${text.length - RESTORE_MAX + 200} characters not sent: over the restore limit; read the save file for the rest]${NL}`
    text = text.slice(0, RESTORE_MAX - note.length) + note
  }
  return text
}

// Pure: the body with closed id bullets removed, and the Dropped section
// removed when the ledger sends it in full.
function filterBody(body: string, byId: Map<string, Item>, isDroppedSent: boolean) {
  const out: string[] = []
  let inDropped = false
  let skipping = false
  for (const l of body.split(/\r?\n/)) {
    const h = /^##\s+(.+?)\s*$/.exec(l)
    if (h) {
      inDropped = isDroppedSent && canonHead(h[1] ?? '') === HEAD.dropped
      skipping = false
      if (inDropped) continue
      out.push(l)
      continue
    }
    if (inDropped) continue
    const m = /^- \[([RDLQ]\d+)\]/.exec(l)
    if (m) {
      const it = byId.get(m[1]!)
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

// Pure: the Rules lines of a save body; null when it has none.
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

// Pure: the mark a ruling line shows after its words.
// Pure: a ruling's scope line after an overlap answer.
export function scopeText(scope: string | undefined) {
  return scope ? ` (scope: ${scope})` : ''
}

export function markText(mark: string | undefined) {
  if (mark?.startsWith('overlaps ')) return ` (overlaps [${mark.slice(9)}])`
  if (mark?.startsWith('scope ')) return ` (scope: ${mark.slice(6)})`
  return ''
}

// Pure: the person's own words in an overlap answer: a quote, else the text
// after the option's label ("both hold, split scope: X", "new wording: Y").
// Pure: which of the four answers an (answered: ...) text records: the
// earliest choice token in it, so the person's words after it never decide.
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

export function answerWords(ans: string) {
  const q = /"([^"]{3,})"|“([^”]{3,})”/.exec(ans)
  if (q) return (q[1] ?? q[2] ?? '').trim()
  const m = /(?:split scope|both hold|new wording|replaces both|reword(?:ed)?)\s*(?:[,:;—-]\s*|\s+(?:with|to|as)\s+)(.+)$/i.exec(ans)
  return (m?.[1] ?? '').replace(/^(?:split scope|with the split scope)\s*[,:;-]?\s*/i, '').trim()
}
