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

// Saves as linked notes: frontmatter written by code, one living
// save per session,
// snapshots in history/<id8>/ where context is lost (a compaction, a clear, a
// session hop, a new day), a session note per session with a timeline and an
// archive, and one map per saves folder.
//
// Format v2.1 (protocol.yon): code owns ids, the ledger, frontmatter, the
// session line, Facts, Notes and the mark log; the model drafts the body;
// ledger.ts guards it. Marked items move to the session note's Archive,
// findable but never re-sent.

import { BANK_MARK, baseName, cleanText, normPath, parentDir } from './core'
import { noteCompact } from './diag'
import { linkInChain } from './folders'
import { activeBlock, assembleBody, checkSave, countersOf, countersText, guard, hashOf, isActive, itemsOf, ledgerPathOf, parseCounters, parseLedger, RULES_CARRIED, rulesOf, serializeRows, type Counters, type Facts, type Row } from './ledger'
import { notesForSave, notesPathOf, readNotes } from './save'
import { getBank, S } from './shared'
import { hopDisk } from './views'

const SAVE_RE = /^(\d{4}-\d{2}-\d{2})-([^.]+)\.md$/i

// Every session-note write takes its turn: a save, a snapshot and a hop link
// rewriting one note at once would lose Archive items.
let noteChain: Promise<unknown> = Promise.resolve()
function locked<T>(fn: () => Promise<T>): Promise<T> {
  const p = noteChain.then(fn, fn)
  noteChain = p.catch(() => undefined)
  return p
}
// Archive items on their way to one note, by note path (never another session's).
// Kept in the store too: the living save no longer holds them, so a restart
// before the note write must not lose them.
const pendingArchive = new Map<string, string[]>()
export const ARCHIVE_PENDING_KEY = 'archive-pending'
let isPendingLoaded = false
async function loadPending($: any) {
  if (isPendingLoaded) return
  const READ_FAILED = Symbol('read failed')
  const kept: any = await $.store.get(ARCHIVE_PENDING_KEY).catch(() => READ_FAILED)
  if (kept === READ_FAILED) return
  isPendingLoaded = true
  if (!kept || typeof kept !== 'object') return
  for (const [k, v] of Object.entries(kept)) {
    if (!Array.isArray(v)) continue
    const items = v.filter((x: unknown): x is string => typeof x === 'string')
    const have = pendingArchive.get(k) ?? []
    const keys = new Set(have.map(archiveKey))
    pendingArchive.set(k, [...have, ...items.filter(i => !keys.has(archiveKey(i)))])
  }
}
// Read, merge, write: another window's queued items in the same key stay.
// add: items queued here; drop: items a note now holds.
async function savePending($: any, notePath: string, add: readonly string[], drop: readonly string[]) {
  const READ_FAILED = Symbol('read failed')
  const kept: any = await $.store.get(ARCHIVE_PENDING_KEY).catch(() => READ_FAILED)
  if (kept === READ_FAILED) return false
  const o: Record<string, string[]> = kept && typeof kept === 'object' ? { ...kept } : {}
  const dropKeys = new Set(drop.map(archiveKey))
  const cur = (Array.isArray(o[notePath]) ? o[notePath]! : []).filter(x => typeof x === 'string' && !dropKeys.has(archiveKey(x)))
  const keys = new Set(cur.map(archiveKey))
  const next = [...cur, ...add.filter(a => !keys.has(archiveKey(a)))]
  if (next.length > 0) o[notePath] = next
  else delete o[notePath]
  return $.store.set(ARCHIVE_PENDING_KEY, o).then(() => true).catch(() => false)
}
// Test seam: forget the in-memory queue, as a restart would.
export function resetPendingForTest() {
  pendingArchive.clear()
  isPendingLoaded = false
}

// Read a note: '' when it does not exist, null when it exists but cannot be
// read. A failed read is never taken for an empty note: a rebuild from ''
// would erase the Archive, Came from and Continued in.
async function readNote($: any, path: string): Promise<string | null> {
  const text = await $.fs.read(path).then((t: any) => String(t ?? '')).catch(() => null)
  if (text !== null) return text
  const isThere = await $.fs.exists(path).catch(() => true)
  return isThere ? null : ''
}

// Pure: an Archive entry's identity: its whole text without the archive stamp.
export function archiveKey(line: string) {
  return line
    .replace(/\s*\(archived [^)]*\)\s*$/i, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}
// ---------- pure helpers

// Pure: a file's YAML frontmatter and its body.
export function splitFrontmatter(text: string): { yaml: string; body: string } {
  const m = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text)
  return m ? { yaml: m[1] ?? '', body: text.slice(m[0].length) } : { yaml: '', body: text }
}

function unq(v: string) {
  const t = v.trim()
  return /^"(.*)"$/.test(t) ? t.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, '\\') : t
}

export function fmValue(yaml: string, key: string) {
  const m = new RegExp(`^${key.replace(/[-]/g, '\\-')}:\\s*(.*)$`, 'm').exec(yaml)
  return m ? unq(m[1] ?? '') : ''
}

// Pure: an inline YAML map ("{a: "x", b: "[[y]]"}") as ordered key/raw-value pairs.
export function parseInlineMap(v: string): [string, string][] {
  const m = /^\{(.*)\}$/.exec(v.trim())
  if (!m) return []
  const out: [string, string][] = []
  let i = 0
  const s = m[1] ?? ''
  while (i < s.length) {
    while (s[i] === ' ' || s[i] === ',') i++
    const k0 = i
    while (i < s.length && s[i] !== ':') i++
    const key = s.slice(k0, i).trim()
    i++
    while (s[i] === ' ') i++
    let val = ''
    if (s[i] === '"') {
      let j = i + 1
      while (j < s.length && !(s[j] === '"' && s[j - 1] !== '\\')) j++
      val = s.slice(i, j + 1)
      i = j + 1
    } else {
      const j0 = i
      while (i < s.length && s[i] !== ',') i++
      val = s.slice(j0, i).trim()
    }
    if (key !== '') out.push([key, val])
  }
  return out
}

export function q(s: string) {
  return `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`
}

const link = (name: string) => `"[[${name.replace(/\.md$/i, '')}]]"`

// Pure: a tag Obsidian accepts: lowercase, no spaces (phrases become
// hyphenated, "code sequence" to "code-sequence").
export function tagSlug(t: string) {
  return t
    .toLowerCase()
    .replace(/[^\p{L}\p{N}_/-]+/gu, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
}

export type Front = { title: string; created: string; modified: string; tags: readonly string[]; purpose: string; topic: string; meshVisibility?: string; weight?: number; meta: [string, string][]; after?: [string, string][] }

// Pure: the frontmatter in the Lyt order; empty meta values left out; new
// top-level keys only after meta.
export function buildFrontmatter(f: Front) {
  const meta = f.meta
    .filter(([, v]) => v !== '' && v !== '""')
    .map(([k, v]) => `${k}: ${v}`)
    .join(', ')
  return ['---', `title: ${q(f.title)}`, `created: ${f.created}`, `modified: ${f.modified}`, `tags: [${f.tags.map(q).join(', ')}]`, `purpose: ${q(f.purpose)}`, `topic: ${q(f.topic)}`, `mesh-visibility: ${f.meshVisibility ?? 'local'}`, `weight: ${f.weight ?? 3}`, `meta: {${meta}}`, ...(f.after ?? []).map(([k, v]) => `${k}: ${v}`), '---', ''].join('\n')
}

// Pure: a "Tags:" line near the top of the body, and the body without it.
export function takeTagsLine(body: string): { tags: string[]; body: string } {
  const lines = body.split(/\r?\n/)
  const at = lines.findIndex((l, i) => i < 12 && /^[*_\s>-]*tags[*_]*\s*:/i.test(l))
  if (at < 0) return { tags: [], body }
  const raw = lines[at]!.replace(/^[*_\s>-]*tags[*_]*\s*:[*_]*\s*/i, '')
  const tags = raw
    .split(/\s*[·,|;]\s*/)
    .map(t => t.replace(/[`*_]/g, '').replace(/^#/, '').trim())
    .filter(t => t !== '')
    .slice(0, 8)
  lines.splice(at, 1)
  return { tags, body: lines.join('\n') }
}

export function fmTags(yaml: string) {
  const v = fmValue(yaml, 'tags')
  const m = /^\[(.*)\]$/.exec(v)
  if (!m) return []
  return (m[1] ?? '')
    .split(',')
    .map(t => unq(t))
    .filter(t => t !== '')
}

export function h1Of(body: string, fallback: string) {
  const m = /^#\s+(.+)$/m.exec(body)
  return m?.[1] ? m[1].trim().slice(0, 120) : fallback
}

// Pure: a section's first paragraph or bullet, as one line.
export function sectionLead(body: string, name: string) {
  const lines = body.split(/\r?\n/)
  const at = lines.findIndex(l => new RegExp(`^##\\s+${name}\\b`, 'i').test(l.trim()))
  if (at < 0) return ''
  const out: string[] = []
  for (const l of lines.slice(at + 1)) {
    if (/^#/.test(l)) break
    if (l.trim() === '') {
      if (out.length > 0) break
      continue
    }
    out.push(l.trim().replace(/^[-*]\s+/, ''))
    if (/^\s*[-*]\s+/.test(l)) break
  }
  return out.join(' ').replace(/\s+/g, ' ').slice(0, 300)
}

export function nowLine(body: string) {
  const m = /^>\s*\*\*Now:\*\*\s*(.+)$/m.exec(body)
  return m?.[1] ? m[1].trim().slice(0, 300) : ''
}

const BULLET = /^\s*(?:[-*]|\d+[.)])\s+/

// Pure: [start, end) of a "## <name>" section's body lines, or null.
function span(lines: readonly string[], name: string) {
  const at = lines.findIndex(l => new RegExp(`^##\\s+${name}\\s*$`, 'i').test(l.trim()))
  if (at < 0) return null
  let end = lines.findIndex((l, i) => i > at && /^##\s/.test(l))
  if (end < 0) end = lines.length
  return { at, end }
}

export function bulletsOf(body: string, name: string): string[] {
  const lines = body.split(/\r?\n/)
  const sp = span(lines, name)
  const own = sp ? lines.slice(sp.at + 1, sp.end).filter(l => BULLET.test(l)).map(l => l.trim()) : []
  // Hops: v2 notes keep them under Lineage as "- Came from: …" and
  // "- Continued in: …"; v1 notes under their own headings. Both are read.
  if (!/^(came from|continued in)$/i.test(name)) return own
  const pre = new RegExp(`^[-*]\\s+${name}:\\s*`, 'i')
  const lin = bulletsOf(body, 'Lineage').filter(l => pre.test(l)).map(l => `- ${l.replace(pre, '')}`).filter(l => !/^- none( yet)?$/i.test(l))
  return [...own, ...lin]
}

export function id8OfSave(path: string) {
  return SAVE_RE.exec(baseName(path))?.[2] ?? ''
}

export const isoNow = (ms = Date.now()) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z')
const p2 = (n: number) => String(n).padStart(2, '0')
export function localDay(ms: number) {
  const d = new Date(ms)
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`
}
export function localTime(ms: number) {
  const d = new Date(ms)
  return `${localDay(ms)} ${p2(d.getHours())}:${p2(d.getMinutes())}`
}
function localStamp(ms: number) {
  const d = new Date(ms)
  return `${localDay(ms)}-${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}`
}

// Pure: the map's basename: one per project, so two projects' maps never share a name.
export function mapNameOf(folder: string) {
  const m = /([^\\/]+)[\\/]\.claude[\\/]savepoints[\\/]*$/.exec(folder)
  const base = m?.[1] ?? baseName(folder.replace(/[\\/]+$/, ''))
  return `${tagSlug(base) || 'saves'}-savepoints-map`
}

// ---------- the save as written (format v2.1, protocol.yon)

const p2s = (n: number) => String(n).padStart(2, '0')
// Pure: local time with its offset, "2026-11-24T04:10:00+02:00".
export function isoLocal(ms = Date.now()) {
  const d = new Date(ms)
  const off = -d.getTimezoneOffset()
  const sign = off >= 0 ? '+' : '-'
  const a = Math.abs(off)
  return `${localDay(ms)}T${p2s(d.getHours())}:${p2s(d.getMinutes())}:${p2s(d.getSeconds())}${sign}${p2s(Math.floor(a / 60))}:${p2s(a % 60)}`
}

function metaOf(yaml: string) {
  return parseInlineMap(`{${/^meta:\s*\{(.*)\}\s*$/m.exec(yaml)?.[1] ?? ''}}`)
}
const metaValue = (yaml: string, key: string) => unq(metaOf(yaml).find(([k]) => k === key)?.[1] ?? '')

// Read a ledger: '' when missing; throws when it exists but cannot be read
// (a save over an unread ledger would mint ids twice).
async function readLedgerText($: any, path: string) {
  const t = await readNote($, path)
  if (t === null) throw new Error('ledger unreadable')
  return t
}

export type SaveCtx = { id8: string; folder: string; lineage: string; ledgerPath: string; disk: Row[]; carried: Row[]; promptPrev: string; active: string; metaIds: Counters }

// What a save starts from: the lineage and the ledger. A save without
// "format: 2" is read as a plain v2 save: missing keys take their defaults.
export async function saveContext($: any, path: string, prevText: string, earlier: readonly string[] = []): Promise<SaveCtx> {
  const id8 = id8OfSave(path) || (S.sessionId8 ?? '')
  const folder = parentDir(path) ?? ''
  let lineage = metaValue(splitFrontmatter(prevText).yaml, 'lineage')
  // A hop: the new session writes to the lineage it came from.
  for (const e of earlier) if (lineage === '') lineage = metaValue(splitFrontmatter(e).yaml, 'lineage')
  if (lineage === '') lineage = id8
  const ledgerPath = ledgerPathOf(folder, lineage)
  await recoverStaged($, ledgerPath)
  const disk = parseLedger(await readLedgerText($, ledgerPath))
  // Counters follow the lineage: the ledger, every source's meta ids, and
  // every id a source save shows.
  const sources = [prevText, ...earlier].filter(t => t.trim() !== '')
  let metaIds: Counters = { R: 0, D: 0, L: 0, Q: 0 }
  for (const t of sources) {
    const m = parseCounters(metaValue(splitFrontmatter(t).yaml, 'ids'))
    const shown = parseCounters([...splitFrontmatter(t).body.matchAll(/^- \[([RDLQ][1-9]\d{0,3})\]/gm)].map(x => x[1]).join(' '))
    for (const k of ['R', 'D', 'L', 'Q'] as const) metaIds[k] = Math.max(metaIds[k], m[k], shown[k])
  }
  // A folder move: the lineage's ledger in the folder left behind comes
  // along (copied, never moved), so ids are never minted twice.
  let carried: Row[] = []
  if (disk.length === 0) {
    const fromDirs = [S.folderMovedFrom ? parentDir(S.folderMovedFrom) : null].filter((d): d is string => !!d && normPath(d) !== normPath(folder))
    for (const d of fromDirs) {
      const t = await readNote($, ledgerPathOf(d, lineage))
      if (t === null) throw new Error('ledger of the folder left behind unreadable')
      carried = parseLedger(t)
      if (carried.length > 0) break
    }
  }
  // A v2 save with ids and no ledger: starting fresh would reuse its ids.
  const hasIds = (['R', 'D', 'L', 'Q'] as const).some(k => metaIds[k] > 0)
  if (disk.length === 0 && carried.length === 0 && hasIds) throw new Error('the ledger of this save is missing; refusing to start a fresh one')
  metaIds = countersOf(carried, metaIds)
  const promptPrev = cleanText(splitFrontmatter(prevText).body)
  return { id8, folder, lineage, ledgerPath, disk, carried, promptPrev, active: activeBlock([...disk, ...carried]), metaIds }
}

// Facts per field, each from its own source; git only where it answers.
export async function gatherFacts($: any): Promise<Facts> {
  const f: Facts = {}
  const root = String(S.sessionRoot ?? (await $.session.root().catch(() => '')) ?? '').replace(/[\\/]+$/, '')
  if (root !== '') f.folder = root.replace(/\//g, '\\')
  const msgs: any = await $.session.messages().catch(() => null)
  if (Array.isArray(msgs)) f.messages = msgs.filter((m: any) => m?.role === 'user' && typeof m.text === 'string' && !m.text.includes(BANK_MARK)).length
  if (S.lastCheck) f.tests = S.lastCheck
  if (S.background && S.background.length > 0) f.agents = S.background.slice(0, 6)
  if (root === '') return f
  const git = async (args: string[]) => {
    const r: any = await Promise.resolve()
      .then(() => $.process.run(['git', '-C', root, ...args], { env: { GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' }, timeoutMs: 3000 }))
      .catch(() => null)
    return r && Number(r.code ?? r.exitCode ?? 1) === 0 ? String(r.stdout ?? '').trim() : null
  }
  const branch = await git(['rev-parse', '--abbrev-ref', 'HEAD'])
  if (!branch) return f
  f.branch = branch
  const head = await git(['rev-parse', '--short', 'HEAD'])
  if (head) {
    const ahead = await git(['rev-list', '--count', '@{u}..HEAD'])
    f.commit = ahead && ahead !== '0' ? `${head}, ${ahead} ahead` : head
  }
  const st = await git(['status', '--porcelain'])
  if (st !== null) f.uncommitted = st.split(/\r?\n/).filter(Boolean).map(l => l.slice(3).trim()).slice(0, 8)
  return f
}

export type Finished = { text: string; id8: string; rows: Row[]; archived: string[]; ledgerPath: string; notePath: string; checks: string[]; log: string[]; minted: string[] }
export type FinishOpts = { at?: number; saveId?: string; facts?: Facts; notes?: string }

// The whole save as written: the guarded body, code-owned lines and
// sections, savepoint's frontmatter. Writes nothing; writeFinished does.
export async function finalizeSave($: any, path: string, modelText: string, prevText: string, earlier: readonly string[], opts: FinishOpts = {}): Promise<Finished> {
  const at = opts.at ?? Date.now()
  const saveId = opts.saveId ?? `s${at}`
  const ctx = await saveContext($, path, prevText, earlier)
  const { id8, folder } = ctx
  const mapName = mapNameOf(folder)
  const old = splitFrontmatter(prevText).yaml
  const oldMeta = metaOf(old)
  const { tags: lineTags, body: noTags } = takeTagsLine(splitFrontmatter(modelText).body)
  const facts = opts.facts ?? (await gatherFacts($).catch(() => ({}) as Facts))
  const rows0 = [...ctx.disk, ...ctx.carried]
  const g = guard({ draft: noTags, rows: rows0, metaIds: ctx.metaIds, saveId, session: id8, day: localDay(at), updated: isoLocal(at), by: 'person', personMessages: facts.messages ?? null, prevRules: rulesOf(splitFrontmatter(prevText).body) })
  // The carry-forward line leads, so the 6-line cut never hides it.
  const glog = [...g.log.filter(l => l === RULES_CARRIED), ...g.log.filter(l => l !== RULES_CARRIED)]
  if (glog.length > 0) noteCompact('history', `save guard: ${glog.slice(0, 6).join('; ')}`)
  const notePath = `${folder}/session-${id8}.md`
  // Archive backlog: every item the ledger has archived that the note does
  // not hold yet (a crash between the ledger and the note) is queued again.
  const archived = [...g.archived]
  if (folder && id8) {
    const held = await archivedIds($, notePath)
    const queued = new Set(archived.map(a => /^- \[([RDLQ]\d+)\]/.exec(a)?.[1] ?? ''))
    for (const it of itemsOf([...rows0, ...g.newRows]).values()) {
      if (isActive(it.status) || it.location !== 'archive' || held.has(it.id) || queued.has(it.id)) continue
      archived.push(`- [${it.id}] ${it.text} (${it.status}${it.target ? ` ${it.target}` : ''}) (archived ${localDay(at)})`)
    }
  }
  const total = (folder && id8 ? await archiveCount($, notePath) : 0) + archived.length
  const notes = opts.notes ?? notesForSave(await readNotes($, path).catch(() => ''))
  const oldN = Number(fmValue(old, 'save')) || 0
  // The refresh double pass writes the same save twice: same number.
  const saveN = fmValue(old, 'modified') === isoLocal(at) ? Math.max(1, oldN) : oldN + 1
  const title = h1Of(noTags, '') || fmValue(old, 'title') || baseName(path).replace(/\.md$/i, '')
  const body = assembleBody({ title, id8, savedLocal: localTime(at), saveN, facts, mapName, archiveCount: total, guarded: g, notes })
  const b = await getBank($).catch(() => null)
  const from = typeof b?.carriedFrom === 'string' && normPath(b.carriedFrom) !== normPath(path) ? baseName(b.carriedFrom) : ''
  // Keep meta keys savepoint does not own (Map Your Knowledge: merge, never drop).
  const ours = new Set(['map', 'session', 'carried-from', 'hop', 'session_note', 'lineage', 'ids'])
  const foreign = oldMeta.filter(([k]) => !ours.has(k))
  const keptFrom = oldMeta.find(([k]) => k === 'carried-from')?.[1] ?? ''
  const keptHop = oldMeta.find(([k]) => k === 'hop')?.[1] ?? ''
  const fm = buildFrontmatter({
    title,
    created: fmValue(old, 'created') || isoLocal(at),
    modified: isoLocal(at),
    tags: (lineTags.length > 0 ? lineTags : fmTags(old)).map(tagSlug).filter(Boolean),
    purpose: sectionLead(body, 'Intent').split(/(?<=\.)\s/)[0]?.slice(0, 200) || fmValue(old, 'purpose'),
    topic: fmValue(old, 'topic') || 'savepoint session',
    meshVisibility: fmValue(old, 'mesh-visibility') || undefined,
    weight: Number(fmValue(old, 'weight')) || undefined,
    meta: [['map', link(mapName)], ['session', q(id8)], ['carried-from', from ? link(from) : keptFrom], ['hop', S.hopKind ? q(hopDisk(S.hopKind)) : keptHop], ...foreign, ['session_note', link(`session-${id8}`)], ['lineage', q(ctx.lineage)], ['ids', q(countersText(g.counters))]],
    after: [['format', '2'], ['save', String(saveN)]],
  })
  const rows = [...ctx.carried, ...g.newRows]
  const checks = checkSave(body, [...rows0, ...g.newRows], g.counters)
  const known = new Set(ctx.disk.map(r => r.id))
  const minted = [...new Set(rows.map(r => r.id))].filter(id => !known.has(id))
  return { text: `${fm}${body}`, id8, rows, archived, ledgerPath: ctx.ledgerPath, notePath, checks, log: g.log, minted }
}

// The ids the note's Archive holds or has queued.
async function archivedIds($: any, notePath: string) {
  await loadPending($)
  const old = await readNote($, notePath)
  if (old === null) throw new Error('session note unreadable')
  const ids = new Set<string>()
  for (const l of [...bulletsOf(splitFrontmatter(old).body, 'Archive'), ...(pendingArchive.get(notePath) ?? [])]) {
    const m = /^-?\s*\[([RDLQ]\d+)\]/.exec(l.trim())
    if (m) ids.add(m[1]!)
  }
  return ids
}

async function archiveCount($: any, notePath: string) {
  await loadPending($)
  const old = (await readNote($, notePath)) ?? ''
  return bulletsOf(splitFrontmatter(old).body, 'Archive').length + (pendingArchive.get(notePath) ?? []).length
}

// Test seam: throw after a write step, as a crash there would.
export const crashAt: { step: string | null } = { step: null }
const crash = (step: string) => {
  if (crashAt.step === step) throw new Error(`crash after ${step}`)
}

// A file written so a crash at any point leaves it recoverable. $.fs has
// no rename or delete, so the staged copy, with a hash trailer, lives in one
// hidden folder, <save folder>/.staging/, under the file's own name (a ledger
// keeps its ledger/ part). The target is written only after the staged copy
// reads back whole, and the staged copy is emptied only after the target
// reads back. A leftover whole staged copy is the newest text and is put
// back by the next save.
const TMP_HEAD = '<!-- savepoint-staged '
export const STAGING_DIR = '.staging'
export function stagedPathOf(path: string) {
  const dir = parentDir(path)
  if (dir === null) return `${STAGING_DIR}/${path}`
  const sep = dir.endsWith('/') || dir.endsWith('\\') ? '' : '/'
  if (baseName(dir).toLowerCase() === 'ledger') {
    const up = parentDir(dir)
    if (up !== null) return `${up}${up.endsWith('/') || up.endsWith('\\') ? '' : '/'}${STAGING_DIR}/ledger/${baseName(path)}`
  }
  return `${dir}${sep}${STAGING_DIR}/${baseName(path)}`
}
// Where staged copies went before 1.0.0: <file>.tmp beside the file. Read
// only to put back a whole copy a crash left there.
export const legacyStagedPathOf = (path: string) => `${path}.tmp`
export function stagedText(text: string) {
  return `${text}${NL_}${TMP_HEAD}${hashOf(text)} ${text.length} -->${NL_}`
}
// Pure: the text a staged copy holds, or null when it is torn or empty.
export function stagedBody(t: string): string | null {
  const at = t.lastIndexOf(`${NL_}${TMP_HEAD}`)
  if (at < 0) return null
  const body = t.slice(0, at)
  const m = /^<!-- savepoint-staged ([0-9a-f]{8}) (\d+) -->\s*$/.exec(t.slice(at + 1))
  return m && hashOf(body) === m[1] && body.length === Number(m[2]) ? body : null
}
const NL_ = String.fromCharCode(10)

// Every file savepoint writes for a save (target, staged copy, ledger, lock)
// is checked here, so a link at the leaf never redirects a write.
async function refuseLink($: any, ...paths: string[]) {
  for (const p of paths) {
    const st: any = await $.fs.stat(p).catch(() => null)
    if (st?.isLink) throw new Error(`${p} is a link; not written`)
  }
}

async function writeStaged($: any, path: string, text: string) {
  const tmp = stagedPathOf(path)
  await refuseLink($, path, tmp)
  const staged = stagedText(text)
  await $.fs.write(tmp, staged)
  if (String(await $.fs.read(tmp).catch(() => '')) !== staged) throw new Error(`staged copy of ${baseName(path)} reads back different`)
  crash(`staged:${baseName(path)}`)
  await $.fs.write(path, text)
  crash(`target:${baseName(path)}`)
  if (String(await $.fs.read(path).catch(() => '')) !== text) throw new Error(`${baseName(path)} reads back different; the staged copy is kept`)
  await $.fs.write(tmp, '').catch(() => undefined)
}

// Put back a whole staged copy left by a crash. true: something was put back.
export async function recoverStaged($: any, path: string) {
  // The old place first: a copy in .staging is newer and wins.
  const isOld = await recoverFrom($, path, legacyStagedPathOf(path))
  const isNew = await recoverFrom($, path, stagedPathOf(path))
  return isNew || isOld
}

async function recoverFrom($: any, path: string, staged: string) {
  const t = await $.fs.read(staged).catch(() => null)
  if (typeof t !== 'string' || t === '') return false
  await refuseLink($, path, staged)
  const body = stagedBody(t)
  // A torn staged copy: the crash came before the target was touched.
  if (body === null) {
    await $.fs.write(staged, '').catch(() => undefined)
    return false
  }
  const cur = await $.fs.read(path).then((x: any) => String(x ?? '')).catch(() => null)
  if (cur !== body) {
    await $.fs.write(path, body)
    if (String(await $.fs.read(path).catch(() => '')) !== body) throw new Error(`${baseName(path)} could not be put back from its staged copy`)
    noteCompact('history', `${baseName(path)} put back from its staged copy after a crash`)
  }
  await $.fs.write(staged, '').catch(() => undefined)
  return cur !== body
}

// Write a finished save in crash order: ledger, Archive, then the save, each staged. The ledger is re-read and merged, never
// rewritten from memory. 'collision': another writer took one of this
// save's new ids first; finalize again.
export async function writeFinished($: any, path: string, fin: Finished, prevText: string): Promise<boolean | 'collision'> {
  if (fin.checks.length > 0) {
    noteCompact('history', `save refused by checks: ${fin.checks.slice(0, 4).join('; ')}`)
    return false
  }
  // Checked on every write, not only when the folder was set: a link put in
  // later would send the save elsewhere.
  const dir = parentDir(path)
  const link = dir ? await linkInChain($, dir) : null
  if (link !== null) {
    noteCompact('history', `save refused: ${link} is a link`)
    return false
  }
  if (fin.rows.length > 0) {
    const had = await readLedgerText($, fin.ledgerPath)
    const disk = parseLedger(had)
    const seen = new Set(disk.map(r => JSON.stringify(r)))
    const add = fin.rows.filter(r => !seen.has(JSON.stringify(r)))
    // An id this save minted that another writer put in the ledger since.
    const onDisk = new Set(disk.map(r => r.id))
    if (add.some(r => fin.minted.includes(r.id) && onDisk.has(r.id))) return 'collision'
    if (add.length > 0) {
      const next = `${had}${had !== '' && !had.endsWith('\n') ? '\n' : ''}${serializeRows(add)}`
      await writeStaged($, fin.ledgerPath, next)
    }
  }
  crash('ledger')
  if (fin.archived.length > 0) await archiveItems($, fin.notePath, fin.archived)
  crash('archive')
  await writeStaged($, path, fin.text)
  crash('staged')
  void prevText
  return true
}

// Saves take turns: ids are minted and the ledger appended under one lock,
// each save re-reading the ledger inside it.
let saveChain: Promise<unknown> = Promise.resolve()
function saveLocked<T>(fn: () => Promise<T>): Promise<T> {
  const p = saveChain.then(fn, fn)
  saveChain = p.catch(() => undefined)
  return p
}

// The save folder guard, run before any write of a save (recovery, staging,
// ledger, history): the save, its notes and every folder it writes into are
// real, not links, and the save sits in its folder. A reason, or null.
export async function saveWriteRefusal($: any, path: string): Promise<string | null> {
  const folder = parentDir(path)
  if (folder === null || folder === '' || /(^|[\/])\.\.([\/]|$)/.test(path)) return `${baseName(path)} is not inside a save folder`
  const link = await linkInChain($, folder)
  if (link !== null) return `${link} is a link`
  for (const p of [path, notesPathOf(path), `${folder}/ledger`, `${folder}/history`, `${folder}/${STAGING_DIR}`]) {
    const st: any = await $.fs.stat(p).catch(() => null)
    if (st?.isLink) return `${p} is a link`
  }
  return null
}

// Saves from two windows take turns through a lock file in the save folder:
// the module lock covers one window only. The lock holds an owner and a
// time; an empty or stale lock is free. Claimed by write, then read back;
// $.fs has no exclusive create or rename, so two claims in the same instant
// can both pass, and the ledger merge inside the save still catches that
// case. Only file writes run under the lock (the model call is done before).
export const LOCK_FILE = '.savepoint.lock'
export const LOCK_STALE_MS = 30_000
const LOCK_WAIT_MS = 20_000
const LOCK_OWNER = `w${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`
const pause = (ms: number) => new Promise<void>(r => setTimeout(r, ms))
export async function withFolderLock<T>($: any, folder: string, fn: () => Promise<T>, owner: string = LOCK_OWNER): Promise<T> {
  const lockPath = `${folder}/${LOCK_FILE}`
  await refuseLink($, lockPath)
  const deadline = Date.now() + LOCK_WAIT_MS
  for (;;) {
    const held = await readLock($, lockPath)
    if (held === null || held.owner === owner || Date.now() - held.at >= LOCK_STALE_MS) {
      await $.fs.write(lockPath, JSON.stringify({ owner, at: Date.now() }))
      if ((await readLock($, lockPath))?.owner === owner) break
    }
    if (Date.now() > deadline) throw new Error('another window is saving; try again in a moment')
    await pause(40 + Math.floor(Math.random() * 40))
  }
  try {
    return await fn()
  } finally {
    if ((await readLock($, lockPath))?.owner === owner) await $.fs.write(lockPath, '').catch(() => undefined)
  }
}
async function readLock($: any, lockPath: string): Promise<{ owner: string; at: number } | null> {
  const t = String((await $.fs.read(lockPath).catch(() => '')) ?? '').trim()
  if (t === '') return null
  try {
    const j = JSON.parse(t)
    return typeof j?.owner === 'string' && typeof j?.at === 'number' ? { owner: j.owner, at: j.at } : null
  } catch {
    return null
  }
}

// Finalize and write: the one path every save takes.
export function commitSave($: any, path: string, modelText: string, prevText: string, earlier: readonly string[], opts: FinishOpts & { lockOwner?: string } = {}) {
  return saveLocked(async () => {
    const refusal = await saveWriteRefusal($, path)
    if (refusal !== null) {
      noteCompact('history', `save refused: ${refusal}`)
      return { ok: false, text: prevText, fin: null }
    }
    return withFolderLock($, parentDir(path)!, () => commitUnlocked($, path, modelText, prevText, earlier, opts), opts.lockOwner)
  })
}

async function commitUnlocked($: any, path: string, modelText: string, prevText: string, earlier: readonly string[], opts: FinishOpts) {
  {
    await recoverStaged($, notesPathOf(path))
    await recoverStaged($, path)
    let prev = prevText
    for (let attempt = 0; ; attempt++) {
      // Inside the lock the file on disk is the truth: another save may
      // have written since the caller read it.
      const now = await $.fs.read(path).then((t: any) => String(t ?? '')).catch(() => null)
      if (now !== null && now.trim() !== '') prev = now
      const fin = await finalizeSave($, path, modelText, prev, earlier, opts)
      const ok = await writeFinished($, path, fin, prev)
      if (ok === 'collision' && attempt < 2) {
        noteCompact('history', 'id collision with another writer; ids minted again')
        continue
      }
      return { ok: ok === true, text: fin.text, fin }
    }
  }
}

// The ledger rows of a save on disk, for a restore.
// Throws when the save has ids and its ledger cannot be read, so a restore
// says so instead of sending an empty ledger as the truth.
export async function ledgerRowsFor($: any, savePath: string, text: string) {
  const folder = parentDir(savePath) ?? ''
  const lineage = metaValue(splitFrontmatter(text).yaml, 'lineage')
  if (folder === '' || lineage === '') return []
  const t = await readNote($, ledgerPathOf(folder, lineage))
  const rows = t === null ? null : parseLedger(t)
  const hasIds = /^- \[[RDLQ][1-9]\d{0,3}\]/m.test(text)
  if ((rows === null || rows.length === 0) && hasIds) throw new Error('ledger unreadable')
  return rows ?? []
}

// Append items to the session note's Archive (word for word, deduped).
// Returns how many the Archive now holds.
// It takes its turn with the note writes, so two saves never drop each
// other's queued items.
export function archiveItems($: any, notePath: string, items: readonly string[]) {
  return locked(() => queueArchive($, notePath, items))
}

async function queueArchive($: any, notePath: string, items: readonly string[]) {
  await loadPending($)
  const old = (await readNote($, notePath)) ?? ''
  const have = bulletsOf(splitFrontmatter(old).body, 'Archive')
  const queued = pendingArchive.get(notePath) ?? []
  const keys = new Set([...have, ...queued].map(archiveKey))
  const add = items.filter(i => {
    const k = archiveKey(i)
    if (k === '' || keys.has(k)) return false
    keys.add(k)
    return true
  })
  if (add.length > 0) {
    // Not stored: the save is refused rather than leave the only copy in
    // memory. finalizeSave throws, the previous save stays.
    if (!(await savePending($, notePath, add, []))) {
      noteCompact('history', `archive queue not stored; save refused, ${add.length} item(s) stay in the save`)
      throw new Error('archive queue not stored')
    }
    pendingArchive.set(notePath, [...queued, ...add])
  }
  return have.length + queued.length + add.length
}

// Copy the living save into history/<id8>/ before something that loses
// context. null: nothing to copy (no save, or it equals the newest snapshot).
// false: the copy failed, so the caller must not discard the original.
// Snapshots take turns, so two never pick one name.
let snapChain: Promise<unknown> = Promise.resolve()
export function snapshot($: any, path: string, reason: string): Promise<string | null | false> {
  const run = () => takeSnapshot($, path, reason)
  const p = snapChain.then(run, run)
  snapChain = p.catch(() => undefined)
  return p
}

async function takeSnapshot($: any, path: string, reason: string): Promise<string | null | false> {
  const read = await $.fs.read(path).then((t: any) => String(t ?? '')).catch(() => null)
  if (read === null) return (await $.fs.exists(path).catch(() => true)) ? false : null
  const text = read
  if (text.trim() === '') return null
  const folder = parentDir(path)
  const id8 = id8OfSave(path) || (S.sessionId8 ?? '')
  if (!folder || id8 === '') return null
  const dir = `${folder}/history/${id8}`
  const list: any = await $.fs.list(dir).catch(() => [])
  const names = (Array.isArray(list) ? list : []).map((x: any) => String(x?.name ?? '')).filter((n: string) => n.endsWith('.md')).sort(snapOrder)
  const last = names[names.length - 1]
  const { body } = splitFrontmatter(text)
  if (last) {
    const prevBody = splitFrontmatter(String(await $.fs.read(`${dir}/${last}`).catch(() => ''))).body
    if (stripBanner(prevBody).trim() === body.trim()) return null
  }
  const now = Date.now()
  let name = `${localStamp(now)}.md`
  for (let n = 2; names.includes(name) || (await $.fs.exists(`${dir}/${name}`).catch(() => false)); n++) name = `${localStamp(now)}-${n}.md`
  const fm = buildFrontmatter({
    title: `${h1Of(body, id8)} (snapshot before ${reason})`,
    created: isoNow(now),
    modified: isoNow(now),
    tags: [],
    purpose: `Read-only copy of ${baseName(path)} before ${reason}.`,
    topic: 'savepoint snapshot',
    weight: 1,
    meta: [['map', link(`session-${id8}`)], ['session', q(id8)], ['snapshot-of', link(baseName(path))], ['reason', q(reason)], ['archived', q(localDay(now))]],
  })
  // The same guard as the save itself, plus the session's snapshot folder
  // and the new file: a link anywhere is refused, never written through.
  const linked = (await saveWriteRefusal($, path)) ?? (await linkInChain($, `${dir}/${name}`))
  if (linked !== null) {
    noteCompact('history', `snapshot refused: a link in the way (${reason})`)
    return false
  }
  const banner = [`> [!archive] Archived ${localDay(now)}`, `> Reason: a snapshot of [[${baseName(path).replace(/\.md$/i, '')}]] before ${reason}, kept as read-only history.`, `> Successor: [[${baseName(path).replace(/\.md$/i, '')}]]`, '> Use it only to recover facts. The living save and its newest decisions win; Dropped stays dropped; its Next and Checklist are not current.'].join('\n')
  const ok = await $.fs.write(`${dir}/${name}`, `${fm}${banner}\n\n${body}`).then(() => true).catch(() => false)
  noteCompact('history', ok ? `snapshot ${name} (${reason})` : `snapshot failed (${reason})`)
  if (ok) await updateSessionNote($, path).catch(() => undefined)
  return ok ? `${dir}/${name}` : false
}

// Pure: snapshot names in time order ("x-2.md" after its unsuffixed twin "x.md").
export function snapOrder(a: string, b: string) {
  const k = (n: string) => {
    // A stamp ends in -HHMMSS; a twin adds -2, -3 after it, so the time is
    // never read as a twin number.
    const m = /^(.*-\d{6})(?:-(\d+))?\.md$/.exec(n) ?? /^(.*?)(?:-(\d+))?\.md$/.exec(n)
    return { stem: m?.[1] ?? n, n: Number(m?.[2] ?? 1) }
  }
  const x = k(a)
  const y = k(b)
  return x.stem === y.stem ? x.n - y.n : x.stem < y.stem ? -1 : 1
}

function stripBanner(body: string) {
  const lines = body.split(/\r?\n/)
  let i = 0
  while (i < lines.length && lines[i]!.startsWith('>')) i++
  while (i < lines.length && lines[i]!.trim() === '') i++
  return lines.slice(i).join('\n')
}

// A save written on an earlier local day: snapshot it before today's rewrite.
// false when that snapshot failed: the caller keeps yesterday's save.
export async function snapshotIfNewDay($: any, path: string) {
  // A file that exists but cannot be read is not "no save yet".
  const read = await $.fs.read(path).then((t: any) => String(t ?? '')).catch(() => null)
  if (read === null) return !(await $.fs.exists(path).catch(() => true))
  const prev = read
  if (prev === '') return true
  // A save without a lineage has no ledger behind it: keep a copy before any
  // rewrite, whatever the day, so its rulings and rules stay findable.
  if (prev.trim() !== '' && metaValue(splitFrontmatter(prev).yaml, 'lineage') === '') return (await snapshot($, path, 'a rewrite of an unmarked save')) !== false
  const mod = fmValue(splitFrontmatter(prev).yaml, 'modified')
  const st: any = await $.fs.stat(path).catch(() => null)
  const ms = mod ? Date.parse(mod) : Number(st?.mtimeMs)
  if (Number.isFinite(ms) && localDay(ms) !== localDay(Date.now())) return (await snapshot($, path, 'a new day')) !== false
  return true
}

// ---------- session note and folder map

export type TimelineRow = { at: number; text: string }

// Pure: the session note.
export function sessionNoteText(n: { id8: string; title: string; created: string; purpose: string; about: string; now: string; save: string | null; deletedNote?: string; mapName: string; timeline: TimelineRow[]; cameFrom: string[]; continuedIn: string[]; archive: string[]; tags: readonly string[]; lineage?: string }) {
  const meta: [string, string][] = [['map', link(n.mapName)], ['session', q(n.id8)]]
  if (n.save) meta.push(['save', link(n.save)])
  if (n.lineage) meta.push(['lineage', q(n.lineage)], ['ledger', q(`ledger/${n.lineage}.jsonl`)])
  const fm = buildFrontmatter({ title: `Session ${n.id8}: ${n.title}`, created: n.created, modified: isoNow(), tags: n.tags, purpose: n.purpose, topic: 'savepoint session', meta, after: n.lineage ? [['format', '2'], ['status', n.save ? 'active' : 'ended']] : [] })
  const rows = [...n.timeline].sort((a, b) => b.at - a.at)
  // v2 (a lineage id): the save owns the intent, so the note leads with
  // Up, status and the save count, and keeps its hops under Lineage.
  const isV2 = Boolean(n.lineage)
  const saves = rows.filter(r => / · snapshot before /.test(r.text)).length + (n.save ? 1 : 0)
  const lines = [
    `# Session ${n.id8}: ${n.title}`,
    ...(isV2 ? [] : ['', n.about || 'One savepoint session: its living save, the snapshots taken where context was lost, the sessions it came from or continued in, and what was archived.', '']),
    isV2 ? `Up: [[${n.mapName}]] · Status: ${n.save ? 'active' : 'ended'} · Saves: ${saves}` : `Up: [[${n.mapName}]]`,
    '',
    '## Living save',
    n.save ? `- [[${n.save.replace(/\.md$/i, '')}]]${n.now ? ` · Now: ${n.now}` : ''}` : `- ${n.deletedNote ?? 'none'}`,
    '',
    '## Lineage',
    ...lineageLines('Came from', n.cameFrom),
    ...lineageLines('Continued in', n.continuedIn),
    '',
    '## Timeline',
    'Newest first, local time. Snapshots are read-only history: use them to recover facts; the living save and its newest decisions win, and nothing dropped comes back.',
    ...(rows.length === 0 ? ['- none yet'] : rows.map(r => `- ${r.text}`)),
    '',
    '## Archive',
    isV2 ? 'Ids and their last status; the ledger holds the full history. Findable, never re-sent with a restore; do not raise them again on your own.' : 'Done, superseded and lifted items, passed-over questions and rulings a rewrite left out, word for word. Findable, never re-sent with a restore; do not raise them again on your own.',
    ...(n.archive.length > 0 ? n.archive : ['- none yet']),
    '',
  ]
  return `${fm}${lines.join('\n')}`
}

// Pure: Lineage bullets for one direction ("- Came from: none" when empty).
export function lineageLines(kind: 'Came from' | 'Continued in', hops: readonly string[]) {
  return hops.length === 0 ? [`- ${kind}: none`] : hops.map(l => `- ${kind}: ${l.replace(/^\s*[-*]\s+/, '')}`)
}

// Pure: Now cut at `max` characters on a word boundary.
export function cutNow(now: string, max = 60) {
  const t = now.replace(/\|/g, '/').trim()
  if (t.length <= max) return t
  const cut = t.slice(0, max)
  const sp = cut.lastIndexOf(' ')
  return `${(sp > max / 2 ? cut.slice(0, sp) : cut).replace(/[\s,;:.]+$/, '')}…`
}

export type MapRow = { name: string; title: string; modified: string; status?: string; now?: string }

// Pure: the folder's root map (minimal Map Your Knowledge), one table row per session.
export function mapText(rows: MapRow[], folder: string, created = isoNow()) {
  const name = baseName(folder.replace(/[\\/]\.claude[\\/]savepoints[\\/]?$/i, '').replace(/[\\/]+$/, '')) || 'savepoints'
  const fm = buildFrontmatter({ title: `Savepoints: ${name}`, created, modified: isoNow(), tags: ['map'], purpose: 'Navigation front door for the savepoint sessions saved in this folder.', topic: 'savepoint map', meta: [], after: [['format', '2']] })
  // Date.parse, not text order: saves mix UTC (v1) and local times with an offset.
  const timeOf = (s: string) => Date.parse(s) || 0
  const sorted = [...rows].sort((a, b) => timeOf(b.modified) - timeOf(a.modified))
  const cell = (s: string) => s.replace(/\|/g, '/').trim()
  return `${fm}${[
    `# Savepoints: ${name}`,
    `Saves in \`${folder}\`. savepoint rewrites this page after each save.`,
    '',
    ...(sorted.length === 0
      ? ['- none yet']
      : [
          '| Session | Title | Status | Last saved | Now |',
          '|---|---|---|---|---|',
          ...sorted.map(r => `| [[${r.name.replace(/\.md$/i, '')}]] | ${cell(r.title.replace(/^Session [^:]+:\s*/, '')) || '(untitled)'} | ${cell(r.status || 'active')} | ${timeOf(r.modified) ? localTime(timeOf(r.modified)) : r.modified.slice(0, 10)} | ${cutNow(r.now ?? '') || '-'} |`),
        ]),
    '',
  ].join('\n')}`
}

// Rewrite this save's session note (timeline, hops, archive), then the map.
export function updateSessionNote($: any, savePath: string, deletedNote?: string) {
  return locked(() => writeSessionNote($, savePath, deletedNote))
}

async function writeSessionNote($: any, savePath: string, deletedNote?: string) {
  const folder = parentDir(savePath)
  const id8 = id8OfSave(savePath) || (S.sessionId8 ?? '')
  if (!folder || id8 === '') return
  const mapName = mapNameOf(folder)
  const text = deletedNote ? '' : String(await $.fs.read(savePath).catch(() => ''))
  const { yaml, body } = splitFrontmatter(text)
  const notePath = `${folder}/session-${id8}.md`
  await loadPending($)
  const old = await readNote($, notePath)
  if (old === null) {
    noteCompact('history', 'session note unreadable; not rewritten, archive items kept for the next try')
    return
  }
  const oldSplit = splitFrontmatter(old)
  // Timeline: every snapshot (reason and that moment's Now line) and every hop.
  const timeline: TimelineRow[] = []
  const list: any = await $.fs.list(`${folder}/history/${id8}`).catch(() => [])
  for (const x of Array.isArray(list) ? list : []) {
    const name = String(x?.name ?? '')
    if (!name.endsWith('.md')) continue
    const t = splitFrontmatter(String(await $.fs.read(`${folder}/history/${id8}/${name}`).catch(() => '')))
    const meta = parseInlineMap(`{${/^meta:\s*\{(.*)\}\s*$/m.exec(t.yaml)?.[1] ?? ''}}`)
    const reason = unq(meta.find(([k]) => k === 'reason')?.[1] ?? '')
    const at = Date.parse(fmValue(t.yaml, 'created')) || Number(x?.mtimeMs) || 0
    const now = nowLine(stripBanner(t.body))
    timeline.push({ at, text: `${localTime(at)} · snapshot before ${reason || 'a change'}: [[history/${id8}/${name.replace(/\.md$/i, '')}|open]]${now ? ` · Now then: ${now}` : ''}` })
  }
  const keepLines = (name: string, none: string) => bulletsOf(oldSplit.body, name).filter(l => l !== none)
  const cameFrom = keepLines('Came from', '- none')
  const carried = /carried-from:\s*"\[\[([^\]]+)\]\]"/.exec(yaml)?.[1] ?? ''
  const hopKind = unq(/hop:\s*("[^"]*")/.exec(yaml)?.[1] ?? '')
  if (carried && !cameFrom.some(l => l.includes(`[[${carried}]]`))) {
    const from8 = id8OfSave(`${carried}.md`)
    cameFrom.push(`- [[${carried}]]${from8 ? ` (session [[session-${from8}]])` : ''}${hopKind ? ` · ${hopKind}` : ''} · ${localTime(Date.parse(fmValue(yaml, 'created')) || Date.now())}`)
  }
  const continuedIn = keepLines('Continued in', '- none yet')
  for (const l of [...cameFrom, ...continuedIn]) {
    const m = /· (\d{4}-\d{2}-\d{2} \d{2}:\d{2})\s*$/.exec(l)
    if (m) timeline.push({ at: Date.parse(m[1]!.replace(' ', 'T')), text: `${m[1]} · ${cameFrom.includes(l) ? 'came from' : 'continued in'} ${l.replace(/^- /, '').replace(/ · \d{4}-\d{2}-\d{2} \d{2}:\d{2}\s*$/, '')}` })
  }
  const kept = keepLines('Archive', '- none yet')
  const keptKeys = new Set(kept.map(archiveKey))
  const archive = [...kept, ...(pendingArchive.get(notePath) ?? []).filter(a => !keptKeys.has(archiveKey(a)))]
  const taken = pendingArchive.get(notePath) ?? []
  const note = sessionNoteText({
    id8,
    title: text ? h1Of(body, id8) : (fmValue(oldSplit.yaml, 'title').replace(/^Session [^:]+:\s*/, '') || id8),
    created: fmValue(oldSplit.yaml, 'created') || isoNow(),
    purpose: fmValue(yaml, 'purpose') || fmValue(oldSplit.yaml, 'purpose'),
    about: text ? sectionLead(body, 'Intent') : sectionLead(oldSplit.body, 'Session'),
    now: nowLine(body),
    save: text ? baseName(savePath) : null,
    deletedNote,
    mapName,
    timeline,
    cameFrom,
    continuedIn,
    archive,
    tags: fmTags(yaml).length > 0 ? fmTags(yaml) : fmTags(oldSplit.yaml),
    lineage: metaValue(yaml, 'lineage') || metaValue(oldSplit.yaml, 'lineage') || undefined,
  })
  // Archive items leave the queue only once the note holds them.
  const isWritten = await $.fs.write(notePath, note).then(() => true).catch(() => false)
  if (isWritten) {
    const left = (pendingArchive.get(notePath) ?? []).filter(a => !taken.includes(a))
    if (left.length > 0) pendingArchive.set(notePath, left)
    else pendingArchive.delete(notePath)
    if (taken.length > 0) await savePending($, notePath, [], taken)
  } else noteCompact('history', `session note not written; ${taken.length} archive item(s) kept for the next try`)
  await updateMap($, folder)
}

// A hop: the session a save came from records where it continued (in its
// own Continued in section only; a hop back to an earlier session counts).
export function linkHop($: any, fromSavePath: string, toId8: string, kind = '') {
  return locked(() => writeHop($, fromSavePath, toId8, kind))
}

async function writeHop($: any, fromSavePath: string, toId8: string, kind: string) {
  const folder = parentDir(fromSavePath)
  const fromId8 = id8OfSave(fromSavePath)
  if (!folder || fromId8 === '' || toId8 === '' || fromId8 === toId8) return
  const notePath = `${folder}/session-${fromId8}.md`
  let old = await readNote($, notePath)
  if (old === null) return
  if (old === '') {
    await writeSessionNote($, fromSavePath).catch(() => undefined)
    old = (await readNote($, notePath)) ?? ''
    if (old === '') return
  }
  const lines = old.split(/\r?\n/)
  // The same hop is recorded once (either layout).
  if (bulletsOf(old, 'Continued in').some(l => l.includes(`[[session-${toId8}]]`) && (kind === '' || l.includes(kind)))) return
  const hop = `[[session-${toId8}]]${kind ? ` · ${kind}` : ''} · ${localTime(Date.now())}`
  const lin = span(lines, 'Lineage')
  if (lin) {
    const kept = lines.slice(lin.at + 1, lin.end).filter(l => l.trim() !== '' && !/^[-*]\s+Continued in:\s*none( yet)?$/i.test(l.trim()))
    lines.splice(lin.at + 1, lin.end - lin.at - 1, ...kept, `- Continued in: ${hop}`, '')
  } else {
    const sp = span(lines, 'Continued in')
    if (!sp) return
    const kept = lines.slice(sp.at + 1, sp.end).filter(l => l.trim() !== '' && l.trim() !== '- none yet')
    lines.splice(sp.at + 1, sp.end - sp.at - 1, ...kept, `- ${hop}`, '')
  }
  await $.fs.write(notePath, lines.join('\n')).catch(() => undefined)
  noteCompact('history', `hop ${fromId8} -> ${toId8}${kind ? ` (${kind})` : ''}`)
  // The hop lives in the session note only. Rewriting the source save here
  // raced its own writer and broke its saved-time checks.
  // Its timeline shows the hop at once, not at its next save.
  await writeSessionNote($, fromSavePath).catch(() => undefined)
}

// A living save moved to the Recycle Bin: its session note says so; its
// snapshots stay in history.
export async function noteSaveDeleted($: any, savePath: string) {
  // Queued Archive items stay queued: the note write below takes them.
  await updateSessionNote($, savePath, `${baseName(savePath).replace(/\.md$/i, '')} was moved to the Recycle Bin on ${localDay(Date.now())}; its snapshots stay in the timeline.`)
}

export async function updateMap($: any, folder: string) {
  const list: any = await $.fs.list(folder).catch(() => [])
  const rows: MapRow[] = []
  for (const x of Array.isArray(list) ? list : []) {
    const name = String(x?.name ?? '')
    if (!/^session-[^.]+\.md$/i.test(name)) continue
    const y = splitFrontmatter(String(await $.fs.read(`${folder}/${name}`).catch(() => ''))).yaml
    const nb = splitFrontmatter(String(await $.fs.read(`${folder}/${name}`).catch(() => ''))).body
    const living = /^##\s+Living save\s*$/m.test(nb) ? (bulletsOf(nb, 'Living save')[0] ?? '') : ''
    rows.push({ name, title: fmValue(y, 'title') || name, modified: fmValue(y, 'modified'), status: fmValue(y, 'status') || (/^- \[\[/.test(living) ? 'active' : 'ended'), now: / · Now: (.*)$/.exec(living)?.[1] ?? '' })
  }
  const path = `${folder}/${mapNameOf(folder)}.md`
  const created = fmValue(splitFrontmatter(String(await $.fs.read(path).catch(() => ''))).yaml, 'created') || isoNow()
  await $.fs.write(path, mapText(rows, folder, created)).catch(() => undefined)
}
