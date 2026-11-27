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

// The Session tab's data, built by code from the session notes: this
// session's Timeline, then the sessions it came from and continued in,
// newest first. Read-only.

import { baseName, parentDir } from './core'
import { reprimeTarget } from './save'
import { getBank, S } from './shared'
import { bulletsOf, fmValue, h1Of, id8OfSave, localTime, nowLine, splitFrontmatter } from './vault'
import { t } from './i18n/index'
import { archiveItemOf, beganAs, droppedItemOf, hopId, longRunLine, orderSessions, snapParts, type ArchiveItem, type DroppedItem, type SessionInfo, type TimeEvent } from './views'
export { archiveItemOf, beganAs, droppedItemOf, hopLabel, idsText, longRunLine, orderSessions, timelineView } from './views'

export type SessionRow = { when: string; at: number; text: string; path: string | null; session: string; isHere: boolean }
export type SessionView = { id8: string; title: string; now: string; folder: string; savePath: string | null; notePath: string | null; rows: SessionRow[]; sessions: string[]; infos: SessionInfo[]; events: TimeEvent[]; archive: ArchiveItem[]; dropped: DroppedItem[]; rev: number; continues: string | null }

const MAX_SESSIONS = 12
let rev = 0

// A field worded when read (a language switch reaches a loaded view).
function shown<T extends object>(o: T, field: string, words: () => string): T {
  return Object.defineProperty(o, field, { get: words, enumerable: true, configurable: true })
}

// Pure: a Timeline bullet as a row: its time, plain text and the file it links.
export function rowOf(line: string, folder: string, session: string, isHere: boolean): SessionRow | null {
  const m = /^-\s+(\d{4}-\d{2}-\d{2} \d{2}:\d{2})\s+·\s+(.*)$/.exec(line.trim())
  if (!m) return null
  const when = m[1]!
  const raw = m[2]!
  const target = /\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/.exec(raw)?.[1] ?? ''
  // Only a file in this saves folder or its history/ (never "..", a drive or a share).
  const isSafe = target !== '' && !/(^|[\\/])\.\.([\\/]|$)/.test(target) && !/^([A-Za-z]:|[\\/])/.test(target) && !target.includes(':')
  const path = isSafe ? `${folder}/${target}.md` : null
  const text = raw
    .replace(/\[\[([^\]|]+)\|([^\]]*)\]\]/g, '$2')
    .replace(/\[\[([^\]]+)\]\]/g, '$1')
    .replace(/:\s*open\b/, '')
    .replace(/session session-/g, 'session ')
    .replace(/\s+/g, ' ')
    .trim()
  return { when, at: Date.parse(when.replace(' ', 'T')) || 0, text, path, session, isHere }
}

// Pure: the session ids a note links under one section ("[[session-<id8>]]").
// Only a plain id becomes a file name: never "..", a slash or a drive.
export const SESSION_ID = /^[A-Za-z0-9_-]{1,40}$/
export function isSessionId(id: string) {
  return SESSION_ID.test(id) && id !== '..'
}
export function linkedSessions(noteBody: string, section: string) {
  return bulletsOf(noteBody, section)
    .map(l => /\[\[session-([^\]|]+)/.exec(l)?.[1] ?? '')
    .filter(isSessionId)
}

// Pure: a hop line of a session note ("Came from" or "Continued in") as an
// event: who it came from, where it went, how, and when.
export function hopOf(line: string, sid: string, section: 'Came from' | 'Continued in'): TimeEvent | null {
  const other = /\[\[session-([^\]|]+)/.exec(line)?.[1] ?? ''
  if (!isSessionId(other) || !isSessionId(sid)) return null
  const m = /·\s*(\d{4}-\d{2}-\d{2} \d{2}:\d{2})\s*$/.exec(line)
  if (other === '' || !m) return null
  const at = Date.parse(m[1]!.replace(' ', 'T')) || 0
  const parts = line.replace(/^\s*[-*]\s+/, '').split(' · ').map(x => x.trim())
  const word = parts.length >= 3 ? parts[parts.length - 2]! : ''
  // The note stores English words (the file format); the event holds the id.
  const hop = hopId(word) ?? word
  const from = section === 'Came from' ? other : sid
  const to = section === 'Came from' ? sid : other
  return { at, kind: 'hop', session: to, reason: '', text: '', path: null, from, to, hop }
}

export async function loadSessionView($: any): Promise<SessionView | null> {
  const savePath = await reprimeTarget($).catch(() => null)
  const id8 = S.sessionId8 ?? ''
  if (!savePath || id8 === '') return null
  const folder = parentDir(savePath) ?? ''
  let saveText = String(await $.fs.read(savePath).catch(() => ''))
  // A chat continued by a hop has no save of its own until its first save:
  // show the session it continues, so the history is never lost from view.
  let continues: string | null = null
  let shownSave = savePath
  let start = id8
  if (saveText === '') {
    const b = await getBank($).catch(() => null)
    const from = typeof b?.carriedFrom === 'string' ? b.carriedFrom : ''
    const fromText = from ? String(await $.fs.read(from).catch(() => '')) : ''
    if (fromText !== '' && id8OfSave(from) !== '') {
      continues = id8OfSave(from)
      start = continues
      shownSave = from
      saveText = fromText
    }
  }
  const noteFolder = parentDir(shownSave) ?? folder
  const notePath = `${noteFolder}/session-${start}.md`
  const noteText = String(await $.fs.read(notePath).catch(() => ''))
  const body = splitFrontmatter(saveText).body
  const now = Date.now()
  const rows: SessionRow[] = []
  const events: TimeEvent[] = []
  const archive: ArchiveItem[] = []
  const arcKeys = new Set<string>()
  const hops = new Map<string, TimeEvent>()
  const infos: SessionInfo[] = []
  const seen = new Set<string>()
  const queue: string[] = [start]
  const sessions: string[] = []
  while (queue.length > 0 && sessions.length < MAX_SESSIONS) {
    const sid = queue.shift()!
    if (seen.has(sid) || !isSessionId(sid)) continue
    seen.add(sid)
    const text = sid === start ? noteText : String(await $.fs.read(`${noteFolder}/session-${sid}.md`).catch(() => ''))
    if (text === '') continue
    sessions.push(sid)
    const { yaml, body: nb } = splitFrontmatter(text)
    const isHere = sid === start && continues === null
    const mine: TimeEvent[] = []
    for (const l of bulletsOf(nb, 'Timeline')) {
      const r = rowOf(l, noteFolder, sid, sid === start)
      if (!r) continue
      rows.push(r)
      // Hops come from the Came from and Continued in sections, once each.
      if (/^(came from|continued in)\b/i.test(r.text)) continue
      const sp = snapParts(r.text)
      mine.push({ at: r.at, kind: 'snap', session: sid, reason: sp.reason, text: sp.now, path: r.path })
    }
    const came = bulletsOf(nb, 'Came from').map(l => hopOf(l, sid, 'Came from')).filter((x): x is TimeEvent => x !== null)
    const went = bulletsOf(nb, 'Continued in').map(l => hopOf(l, sid, 'Continued in')).filter((x): x is TimeEvent => x !== null)
    for (const h of [...came, ...went]) if (!hops.has(`${h.from}>${h.to}`)) hops.set(`${h.from}>${h.to}`, h)
    for (const l of bulletsOf(nb, 'Archive')) {
      const a = archiveItemOf(l, sid)
      if (a && !arcKeys.has(a.text.toLowerCase())) {
        arcKeys.add(a.text.toLowerCase())
        archive.push(a)
      }
    }
    events.push(...mine)
    const created = Date.parse(fmValue(yaml, 'created')) || 0
    const modified = Date.parse(fmValue(yaml, 'modified')) || 0
    const ats = [created, ...mine.map(e => e.at), ...came.map(e => e.at)].filter(x => x > 0)
    const ends = [modified, ...mine.map(e => e.at), ...went.map(e => e.at)].filter(x => x > 0)
    const first = came.sort((a, b) => a.at - b.at)[0]
    infos.push({
      id8: sid,
      title: fmValue(yaml, 'title').replace(/^Session [^:]+:\s*/, '') || h1Of(nb, sid).replace(/^Session [^:]+:\s*/, ''),
      start: ats.length > 0 ? Math.min(...ats) : now,
      end: ends.length > 0 ? Math.max(...ends) : now,
      kind: isHere ? 'here' : beganAs(first?.hop),
      began: beganAs(first?.hop),
      snaps: mine.length,
      isHere,
      lane: 0,
    })
    queue.push(...linkedSessions(nb, 'Came from'), ...linkedSessions(nb, 'Continued in'))
  }
  // This chat, continued by a hop and not saved yet: its own row and the hop in.
  if (continues) {
    const began = beganAs(S.hopKind)
    // Shown words are getters, so a language switch repaints a loaded view.
    infos.push(shown({ id8, start: now, end: now, kind: 'here', began, snaps: 0, isHere: true, lane: 0 } as SessionInfo, 'title', () => t('cmd.session.unsaved')))
    if (!hops.has(`${continues}>${id8}`)) hops.set(`${continues}>${id8}`, { at: now, kind: 'hop', session: id8, reason: '', text: '', path: null, from: continues, to: id8, hop: S.hopKind ?? began })
    const hopKind = S.hopKind
    const fromName = baseName(shownSave).replace(/\.md$/i, '')
    rows.push(shown({ when: localTime(now), at: now, path: null, session: id8, isHere: true } as SessionRow, 'text', () => continuedHereText(hopKind, fromName)))
  }
  events.push(...hops.values())
  events.sort((a, b) => b.at - a.at)
  // Lanes: the newest session takes the first colour, so this one is always the accent.
  orderSessions(infos, 'newest').forEach((s, i) => (s.lane = i))
  const dropped = bulletsOf(body, 'Dropped').map(droppedItemOf).filter((x): x is DroppedItem => x !== null)
  rev += 1
  const view = {
    id8,
    title: saveText ? h1Of(body, id8) : '',
    now: nowLine(body),
    folder,
    savePath: saveText ? shownSave : null,
    notePath: noteText ? notePath : null,
    rows: rows.sort((a, b) => b.at - a.at),
    sessions,
    infos,
    events,
    archive: archive.sort((a, b) => b.day.localeCompare(a.day)),
    dropped,
    rev,
    continues,
  }
  // With no save the title is shown words: a getter, so a switch repaints it.
  return saveText ? view : shown(view, 'title', () => t('cmd.session.noSave'))
}

// The timeline row for a chat continued here: one whole sentence per hop id.
export function continuedHereText(kind: string | null | undefined, from: string) {
  const id = hopId(kind)
  if (id === 'clear') return t('cmd.session.continuedHere.clear', { from })
  if (id === 'new') return t('cmd.session.continuedHere.new', { from })
  if (id === 'restore') return t('cmd.session.continuedHere.restore', { from })
  if (kind) return t('cmd.session.continuedHere.other', { how: kind, from })
  return t('cmd.session.continuedHere.unknown', { from })
}

// Load the Session tab's data and the band's long-run line together.
export async function refreshSessionView($: any) {
  const v = await loadSessionView($).catch(() => null)
  S.longRun = v ? longRunLine(v.id8, v.infos, v.events, Date.now()) : null
  return v
}

// Pure: the dated timeline as a Markdown table, oldest first, built in code
// from the session note's Timeline and hops (never by the model).
export function timelineTable(events: readonly TimeEvent[]) {
  const two = (n: number) => String(n).padStart(2, '0')
  const when = (at: number) => {
    const d = new Date(at)
    return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`
  }
  const cell = (t: string) => t.replace(/[\r\n]+/g, ' ').replace(/\|/g, '\\|').trim()
  const what = (e: TimeEvent) => (e.kind === 'hop' ? `Continued from ${e.from ?? '?'} in ${e.to ?? '?'}` : e.text || `Snapshot${e.reason ? ` before ${e.reason}` : ''}`)
  const rows = [...events].filter(e => Number.isFinite(e.at) && e.at > 0).sort((a, b) => a.at - b.at)
  if (rows.length === 0) return 'No timeline entries yet.'
  return ['| When | Session | What changed |', '|---|---|---|', ...rows.map(e => `| ${when(e.at)} | ${cell(e.session)} | ${cell(what(e))} |`)].join('\n')
}

// The prompt behind Review this session (also /savepoint review): code puts
// the dated timeline in; Claude only judges whether the save matches it.
export function reviewPrompt(v: { id8: string; savePath: string | null; notePath: string | null; folder: string; events?: readonly TimeEvent[] }) {
  const note = v.notePath ?? `${v.folder}/session-${v.id8}.md`
  // A continued chat before its first save shows the source session: its
  // snapshots are under the source id, not this chat's.
  const hid = /session-([A-Za-z0-9_-]+)\.md$/.exec(note)?.[1] ?? v.id8
  return [
    `Review this savepoint session (${v.id8}).`,
    `Timeline, built by savepoint from the session note ${note} and its hops (oldest first; do not rebuild it):`,
    '',
    timelineTable(v.events ?? []),
    '',
    `1. Check the current save ${v.savePath ?? '(none yet)'} against that timeline, reading the snapshots in history/${hid}/ only where a row needs it: facts it lost, claims now stale, contradictions, a ruling that should be marked (done) or (superseded), a question passed over twice.`,
    '2. Follow the save\'s "How to use this save" rules: history is for facts only, Dropped stays dropped, archived items are not raised again, the newest decision wins.',
    '3. Propose changes to the save as a list and ask before editing it. Do not start other work.',
  ].join('\n')
}

