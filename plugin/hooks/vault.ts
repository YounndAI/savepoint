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

import { baseName, cleanText, GIT_ENV, normPath, parentDir, winPath } from './core'
import { noteCompact } from './diag'
import { linkInChain } from './folders'
import { isPersonTurn } from './handoff'
import { activeBlock, assembleBody, checkSave, closedBlock, countersOf, countersText, doneToAsk, fitSave, foldRows, guard, hashOf, isActive, itemIds, itemsOf, ledgerDamage, ledgerPathOf, LINEAGE_RE, parseBody, parseCounters, parseLedger, RULES_CARRIED, rulesOf, serializeRows, straysOf, withoutKnownItems, type Counters, type Facts, type Row, type Section } from './ledger'
import { CAPS } from './protocol'
import { notesForSave, notesPathOf, readNotes } from './save'
import { addKept, freshKept, KEPT_MAX, keptLine, keptLineOf, leftOut, mergeKept, openLeft, partsBefore, partsOf, putBack, topOf } from './kept'
import { getBank, S } from './shared'
import { hopDisk } from './views'

const SAVE_RE = /^(\d{4}-\d{2}-\d{2})-([^.]+)\.md$/i

let noteChain: Promise<unknown> = Promise.resolve()
function locked<T>(fn: () => Promise<T>): Promise<T> {
  const p = noteChain.then(fn, fn)
  noteChain = p.catch(() => undefined)
  return p
}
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
export function resetPendingForTest() {
  pendingArchive.clear()
  isPendingLoaded = false
  keptFrom.clear()
  keptIn = ''
}

async function readNote($: any, path: string): Promise<string | null> {
  const text = await $.fs.read(path).then((t: any) => String(t ?? '')).catch(() => null)
  if (text !== null) return text
  const isThere = await $.fs.exists(path).catch(() => true)
  return isThere ? null : ''
}

export function archiveKey(line: string) {
  return line
    .replace(/\s*\(archived [^)]*\)\s*$/i, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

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

export function tagSlug(t: string) {
  return t
    .toLowerCase()
    .replace(/[^\p{L}\p{N}_/-]+/gu, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
}

export type Front = { title: string; created: string; modified: string; tags: readonly string[]; purpose: string; topic: string; meshVisibility?: string; weight?: number; meta: [string, string][]; after?: [string, string][] }

export function buildFrontmatter(f: Front) {
  const meta = f.meta
    .filter(([, v]) => v !== '' && v !== '""')
    .map(([k, v]) => `${k}: ${v}`)
    .join(', ')
  return ['---', `title: ${q(f.title)}`, `created: ${f.created}`, `modified: ${f.modified}`, `tags: [${f.tags.map(q).join(', ')}]`, `purpose: ${q(f.purpose)}`, `topic: ${q(f.topic)}`, `mesh-visibility: ${f.meshVisibility ?? 'local'}`, `weight: ${f.weight ?? 3}`, `meta: {${meta}}`, ...(f.after ?? []).map(([k, v]) => `${k}: ${v}`), '---', ''].join('\n')
}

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

export function mapNameOf(folder: string) {
  const m = /([^\\/]+)[\\/]\.claude[\\/]savepoints[\\/]*$/.exec(folder)
  const base = m?.[1] ?? baseName(folder.replace(/[\\/]+$/, ''))
  return `${tagSlug(base) || 'saves'}-savepoints-map`
}

const p2s = (n: number) => String(n).padStart(2, '0')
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

async function readLedgerText($: any, path: string) {
  const t = await readNote($, path)
  if (t === null) throw new Error('ledger unreadable')
  return t
}

export type SaveCtx = { isCarried?: boolean; id8: string; folder: string; lineage: string; ledgerPath: string; disk: Row[]; carried: Row[]; promptPrev: string; active: string; closed: string; asked: string[]; metaIds: Counters }

let lastDamage: string | null = null

async function foldersLeft($: any, folder: string): Promise<string[]> {
  const from = (await getBank($).catch(() => null))?.carriedFrom
  return [S.folderMovedFrom, from].map(p => (p ? parentDir(p) : null)).filter((d): d is string => !!d && normPath(d) !== normPath(folder))
}

export async function saveContext($: any, path: string, prevText: string, earlier: readonly string[] = []): Promise<SaveCtx> {
  const id8 = id8OfSave(path) || (S.sessionId8 ?? '')
  const folder = parentDir(path) ?? ''
  let lineage = metaValue(splitFrontmatter(prevText).yaml, 'lineage')
  for (const e of earlier) if (lineage === '') lineage = metaValue(splitFrontmatter(e).yaml, 'lineage')
  if (lineage === '') lineage = id8
  const ledgerPath = ledgerPathOf(folder, lineage)
  await recoverStaged($, ledgerPath)
  const ledgerText = await readLedgerText($, ledgerPath)
  const damaged = ledgerDamage(ledgerText)
  lastDamage = damaged.length > 0 ? `\`ledger/${baseName(ledgerPath)}\` has ${damaged.length} damaged line(s), skipped when read (first at ${damaged.slice(0, 5).join(', ')})` : null
  if (damaged.length > 0) noteCompact('history', `${baseName(ledgerPath)}: ${damaged.length} damaged line(s), first at ${damaged.slice(0, 5).join(', ')}; they stay on disk but are not read`)
  const disk = parseLedger(ledgerText)
  const sources = [prevText, ...earlier].filter(t => t.trim() !== '')
  let metaIds: Counters = { R: 0, D: 0, L: 0, Q: 0 }
  for (const t of sources) {
    const m = parseCounters(metaValue(splitFrontmatter(t).yaml, 'ids'))
    const shown = parseCounters(itemIds(splitFrontmatter(t).body.split(/\r?\n/)).join(' '))
    for (const k of ['R', 'D', 'L', 'Q'] as const) metaIds[k] = Math.max(metaIds[k], m[k], shown[k])
  }
  let carried: Row[] = []
  if (disk.length === 0) {
    for (const d of await foldersLeft($, folder)) {
      await recoverStaged($, ledgerPathOf(d, lineage)).catch(() => false)
      const t = await readNote($, ledgerPathOf(d, lineage))
      if (t === null) throw new Error('ledger of the folder left behind unreadable')
      carried = parseLedger(t)
      if (carried.length > 0) break
    }
  }
  const hasIds = (['R', 'D', 'L', 'Q'] as const).some(k => metaIds[k] > 0)
  if (disk.length === 0 && carried.length === 0 && hasIds) throw new Error('the ledger of this save is missing; refusing to start a fresh one')
  metaIds = countersOf(carried, metaIds)
  const rows = [...disk, ...carried]
  const promptPrev = cleanText(withoutKnownItems(splitFrontmatter(sources[0] ?? '').body, rows))
  return { isCarried: prevText.trim() === '' && sources.length > 0, id8, folder, lineage, ledgerPath, disk, carried, promptPrev, active: activeBlock(rows), closed: closedBlock(rows, Date.now()), asked: doneToAsk(rows), metaIds }
}

export function touchedPaths(paths: readonly string[], root: string): string[] {
  const r = root.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
  return [...paths].reverse().map(p => {
    const n = p.replace(/\\/g, '/')
    return r !== '' && n.toLowerCase().startsWith(r + '/') ? n.slice(r.length + 1) : n
  })
}

export async function gatherFacts($: any): Promise<Facts> {
  const f: Facts = {}
  const root = String(S.sessionRoot ?? (await $.session.root().catch(() => '')) ?? '').replace(/[\\/]+$/, '')
  if (root !== '') f.folder = winPath(root)
  const msgs: any = await $.session.messages().catch(() => null)
  if (Array.isArray(msgs)) f.messages = msgs.filter(isPersonTurn).length
  if (S.lastCheck) f.tests = S.lastCheck
  if (S.touched.length > 0) f.touched = touchedPaths(S.touched, root)
  if (lastDamage !== null) f.ledger = lastDamage
  if (S.background && S.background.length > 0) f.agents = S.background.slice(0, 6)
  if (root === '') return f
  const at = { env: GIT_ENV, timeoutMs: 3000 }
  const told = async (run: () => Promise<unknown>) => {
    const r: any = await Promise.resolve().then(run).catch(() => null)
    return r && Number(r.code ?? r.exitCode ?? 1) === 0 ? String(r.stdout ?? '').trimEnd() : null
  }
  const branch = await told(() => $.process.run(['git', '-C', root, 'rev-parse', '--abbrev-ref', 'HEAD'], at))
  if (!branch) return f
  f.branch = branch
  const head = await told(() => $.process.run(['git', '-C', root, 'rev-parse', '--short', 'HEAD'], at))
  if (head) {
    const ahead = await told(() => $.process.run(['git', '-C', root, 'rev-list', '--count', '@{u}..HEAD'], at))
    f.commit = ahead && ahead !== '0' ? `${head}, ${ahead} ahead` : head
  }
  const st = await told(() => $.process.run(['git', '-C', root, 'status', '--porcelain'], at))
  if (st !== null) f.uncommitted = st.split(/\r?\n/).filter(Boolean).map(l => l.slice(3).trim()).slice(0, 8)
  return f
}

export type Finished = { text: string; id8: string; rows: Row[]; archived: string[]; ledgerPath: string; notePath: string; checks: string[]; log: string[]; minted: string[] }
export type FinishOpts = { at?: number; saveId?: string; facts?: Facts; notes?: string; asked?: readonly string[] }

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
  const base = splitFrontmatter([prevText, ...earlier].find(t => t.trim() !== '') ?? '').body
  const g = guard({ draft: noTags, rows: rows0, metaIds: ctx.metaIds, saveId, session: id8, day: localDay(at), updated: isoLocal(at), by: 'person', personMessages: facts.messages ?? null, prevRules: rulesOf(base), asked: opts.asked, strays: straysOf(base, rows0) })
  const glog = [...g.log.filter(l => l === RULES_CARRIED), ...g.log.filter(l => l !== RULES_CARRIED)]
  if (glog.length > 0) noteCompact('history', `save guard: ${glog.slice(0, 6).join('; ')}`)
  const notePath = `${folder}/session-${id8}.md`
  const archived = [...g.archived]
  if (folder && id8) {
    const held = await archivedIds($, notePath)
    const queued = new Set(archived.map(a => /^- \[([RDLQ]\d+)\]/.exec(a)?.[1] ?? ''))
    for (const it of itemsOf([...rows0, ...g.newRows]).values()) {
      if (isActive(it.status) || it.location !== 'archive' || held.has(it.id) || queued.has(it.id)) continue
      archived.push(`- [${it.id}] ${it.text} ${it.status === 'done' && it.mark?.startsWith('(done') ? it.mark : `(${it.status}${it.target ? ` ${it.target}` : ''})`} (archived ${localDay(at)})`)
    }
  }
  const total = (folder && id8 ? await archiveCount($, notePath) : 0) + archived.length
  const notes = opts.notes ?? notesForSave(await readNotes($, path).catch(() => ''))
  const title = h1Of(noTags, '') || fmValue(old, 'title') || baseName(path).replace(/\.md$/i, '')
  const left = await keepLeft($, ctx, base, g.sections, topOf(g.pre), title, localDay(at))
  facts.kept = left.line
  if (left.open !== undefined) g.changed.push(left.open)
  const oldN = Number(fmValue(old, 'save')) || 0
  const saveN = fmValue(old, 'modified') === isoLocal(at) ? Math.max(1, oldN) : oldN + 1
  const body = assembleBody({ title, id8, savedLocal: localTime(at), saveN, facts, mapName, archiveCount: total, guarded: g, notes })
  const b = await getBank($).catch(() => null)
  const from = typeof b?.carriedFrom === 'string' && normPath(b.carriedFrom) !== normPath(path) ? baseName(b.carriedFrom) : ''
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
  const fitted = fitSave(body, [...rows0, ...g.newRows], CAPS.save_chars - fm.length, ctx.lineage)
  const checks = checkSave(fitted, [...rows0, ...g.newRows], g.counters)
  const known = new Set(ctx.disk.map(r => r.id))
  const minted = [...new Set(rows.map(r => r.id))].filter(id => !known.has(id))
  return { text: `${fm}${fitted}`, id8, rows, archived, ledgerPath: ctx.ledgerPath, notePath, checks, log: g.log, minted }
}

export const keptPathOf = (folder: string, ledgerPath: string) => `${folder}/history/${baseName(ledgerPath).replace(/\.jsonl$/i, '')}.md`

const partOf = (path: string, n: number) => path.replace(/\.md$/i, `.part-${n}.md`)
const keptFrom = new Set<string>()
let keptIn = ''

async function keptText($: any, path: string): Promise<string> {
  const text = await readNote($, path)
  if (text === null) throw new Error(`history/${baseName(path)} unreadable`)
  const clean = text.split(String.fromCharCode(0)).join('')
  if (clean !== text) noteCompact('history', `history/${baseName(path)} holds zero bytes, probably from a crash; the part that can be read stays`)
  return clean.trim() === '' ? '' : clean
}

async function copyParts($: any, from: string, own: string, last: number) {
  for (let n = 1; n <= last || (await $.fs.exists(partOf(from, n))); n++) {
    await recoverStaged($, partOf(own, n))
    const part = await readNote($, partOf(from, n))
    if (part === null) throw new Error('a part of the session history left behind is unreadable')
    if (part === '') continue
    const mine = await readNote($, partOf(own, n))
    if (mine === '') await writeStaged($, partOf(own, n), part)
    else if (mine !== part) noteCompact('history', `history/${baseName(partOf(own, n))} is not the one in the folder left behind; both stay where they are`)
  }
}

async function readKept($: any, folder: string, ledgerPath: string): Promise<{ text: string; from: string[] }> {
  const own = keptPathOf(folder, ledgerPath)
  await refuseLink($, `${folder}/history`, `${folder}/history/${STAGING_DIR}`, own)
  await recoverStaged($, own)
  if (keptIn !== normPath(own)) keptFrom.clear()
  keptIn = normPath(own)
  let text = await keptText($, own)
  const from: string[] = []
  for (const d of await foldersLeft($, folder)) {
    const path = keptPathOf(d, ledgerPath)
    const key = `${normPath(own)}<${normPath(path)}`
    if (text !== '' && keptFrom.has(key)) continue
    await recoverStaged($, path).catch(() => false)
    const theirs = await keptText($, path)
    if (theirs !== '') {
      await copyParts($, path, own, partsBefore(theirs))
      text = text === '' ? theirs : mergeKept(text, theirs)
    }
    from.push(key)
  }
  return { text, from }
}

async function keptPart($: any, folder: string, name: string, text: string): Promise<string> {
  let last = ''
  for (let n = 1; ; n++) {
    const part = `${name}.part-${n}`
    const path = `${folder}/history/${part}.md`
    await recoverStaged($, path)
    if (!(await $.fs.exists(path))) {
      if (last === text) return `${name}.part-${n - 1}`
      await writeStaged($, path, text)
      return part
    }
    last = (await readNote($, path)) ?? ''
  }
}

async function keepLeft($: any, ctx: SaveCtx, base: string, after: Section[], top: Section, title: string, day: string): Promise<{ line?: string; open?: string }> {
  if (ctx.folder === '' || ctx.id8 === '') return {}
  const before = partsOf(base)
  const rows = [...ctx.disk, ...ctx.carried]
  const left = leftOut(partsOf(withoutKnownItems(base, rows)), [top, ...after], rows)
  const own = keptPathOf(ctx.folder, ctx.ledgerPath)
  const name = baseName(own).replace(/\.md$/i, '')
  try {
    const had = await readKept($, ctx.folder, ctx.ledgerPath)
    if (had.text === '' && left.length === 0) return {}
    let text = left.length > 0 ? addKept(had.text, left, title, day) : had.text
    if (text !== (await readNote($, own))) {
      if (text.length > KEPT_MAX) text = addKept(freshKept(text, title, await keptPart($, ctx.folder, name, text)), left.filter(l => l.head === 'State' || l.head === 'Next'), title, day)
      await writeStaged($, own, text)
    }
    for (const k of had.from) keptFrom.add(k)
    if (left.length > 0) noteCompact('history', `${left.length} line(s) left the save or were reworded; kept in history/${name}.md`)
    return { line: keptLine(name, text), open: openLeft(left, before, after) }
  } catch (err: any) {
    const open = openLeft(left, before, after)
    putBack(after, left)
    noteCompact('history', `session history not written (${String(err?.message ?? err).slice(0, 80)}); ${left.length} line(s) stay in the save`)
    return { line: keptLineOf(base)?.slice(2), open }
  }
}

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

export const crashAt: { step: string | null } = { step: null }
const crash = (step: string) => {
  if (crashAt.step === step) throw new Error(`crash after ${step}`)
}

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
export const legacyStagedPathOf = (path: string) => `${path}.tmp`
export type StagedBase = 'new' | { hash: string; len: number } | null
export const baseOf = (prev: string | null): StagedBase => (prev === null ? 'new' : { hash: hashOf(prev), len: prev.length })
export function stagedText(text: string) {
  return `${text}${NL_}${TMP_HEAD}${hashOf(text)} ${text.length} -->${NL_}`
}
export function stagedBody(t: string): string | null {
  const at = t.lastIndexOf(`${NL_}${TMP_HEAD}`)
  if (at < 0) return null
  const body = t.slice(0, at)
  const m = /^<!-- savepoint-staged ([0-9a-f]{8}) (\d+) -->\s*$/.exec(t.slice(at + 1))
  return m && hashOf(body) === m[1] && body.length === Number(m[2]) ? body : null
}
export const basePathOf = (staged: string) => `${staged}.base`
export function baseText(base: Exclude<StagedBase, null>, body: string) {
  return `${base === 'new' ? 'new' : `${base.hash}:${base.len}`} ${hashOf(body)}:${body.length}${NL_}`
}
export function baseFor(t: string, body: string): StagedBase {
  const m = /^(new|([0-9a-f]{8}):(\d+)) ([0-9a-f]{8}):(\d+)\s*$/.exec(t)
  if (!m || m[4] !== hashOf(body) || Number(m[5]) !== body.length) return null
  return m[1] === 'new' ? 'new' : { hash: m[2]!, len: Number(m[3]) }
}
const NL_ = String.fromCharCode(10)

async function refuseLink($: any, ...paths: string[]) {
  for (const p of paths) {
    const st: any = await $.fs.stat(p).catch(() => null)
    if (st?.isLink) throw new Error(`${p} is a link; not written`)
  }
}

export const LEDGER_LIMITS = { fold: 2_500_000, warn: 3_000_000, max: 4_000_000 }
const FOLD_GAIN = 0.85
const PART_MAX = 100_000

export function ledgerPartOf(ledgerPath: string, n: number) {
  return ledgerPath.replace(/\.jsonl$/i, `.part-${n}.jsonl`)
}

async function nextLedgerPart($: any, ledgerPath: string) {
  const dir = parentDir(ledgerPath) ?? ''
  const stem = baseName(ledgerPath).replace(/\.jsonl$/i, '')
  const list: unknown = await $.fs.list(dir).catch(() => [])
  let n = 0
  for (const e of Array.isArray(list) ? list : []) {
    const name = typeof e === 'string' ? e : typeof (e as any)?.name === 'string' ? (e as any).name : ''
    if (!name.startsWith(`${stem}.part-`)) continue
    const k = Number(/\.part-(\d+)\.jsonl$/i.exec(name)?.[1])
    if (Number.isSafeInteger(k) && k < PART_MAX) n = Math.max(n, k)
  }
  const top = n + 20
  while (n < top) {
    n++
    if (!(await $.fs.exists(ledgerPartOf(ledgerPath, n)).catch(() => true))) return ledgerPartOf(ledgerPath, n)
  }
  throw new Error('no free ledger part name')
}

async function writeLedger($: any, ledgerPath: string, had: string, add: readonly Row[]) {
  const next = `${had}${had !== '' && !had.endsWith(NL_) ? NL_ : ''}${serializeRows(add)}`
  const nextBytes = utf8Bytes(next)
  if (nextBytes <= LEDGER_LIMITS.fold) return writeStaged($, ledgerPath, next)
  const folded = serializeRows(foldRows([...parseLedger(had), ...add]))
  const bytes = utf8Bytes(folded)
  if (had === '' || (bytes > nextBytes * FOLD_GAIN && nextBytes <= LEDGER_LIMITS.max)) {
    if (nextBytes > LEDGER_LIMITS.max) throw new Error(`${baseName(ledgerPath)} would be ${nextBytes} bytes; the host cannot write a file over 4 MiB`)
    if (nextBytes > LEDGER_LIMITS.warn) noteCompact('history', `${baseName(ledgerPath)} is ${nextBytes} bytes and folding would not shrink it; the host cannot read or write a file over 4 MiB`)
    return writeStaged($, ledgerPath, next)
  }
  if (bytes > LEDGER_LIMITS.max) throw new Error(`${baseName(ledgerPath)} is ${bytes} bytes even folded; the host cannot write a file over 4 MiB`)
  const damaged = ledgerDamage(had).length
  const part = await nextLedgerPart($, ledgerPath)
  await writeStaged($, part, nextBytes <= LEDGER_LIMITS.max ? next : had)
  crash('ledger-part')
  await writeStaged($, ledgerPath, folded)
  noteCompact('history', `${baseName(ledgerPath)} folded to ${bytes} bytes; its history before now is in ${baseName(part)}${damaged > 0 ? `, with ${damaged} damaged line(s) that were never read` : ''}`)
  if (bytes > LEDGER_LIMITS.warn) noteCompact('history', `${baseName(ledgerPath)} is ${bytes} bytes folded; the host cannot read or write a file over 4 MiB`)
}
export function utf8Bytes(s: string) {
  let n = 0
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    n += c < 0x80 ? 1 : c < 0x800 ? 2 : c >= 0xd800 && c < 0xdc00 ? 4 : c >= 0xdc00 && c < 0xe000 ? 0 : 3
  }
  return n
}
export async function writeStaged($: any, path: string, text: string) {
  const tmp = stagedPathOf(path)
  await refuseLink($, path, tmp)
  const prev = await $.fs.read(path).then((x: any) => String(x ?? '')).catch(() => null)
  const isThere = prev === null ? await $.fs.exists(path).catch(() => true) : true
  const base: StagedBase = prev !== null ? baseOf(prev) : isThere ? null : 'new'
  const staged = stagedText(text)
  await refuseLink($, basePathOf(tmp))
  await $.fs.write(basePathOf(tmp), base === null ? '' : baseText(base, text)).catch(() => undefined)
  await $.fs.write(tmp, staged)
  if (String(await $.fs.read(tmp).catch(() => '')) !== staged) throw new Error(`staged copy of ${baseName(path)} reads back different`)
  crash(`staged:${baseName(path)}`)
  await $.fs.write(path, text)
  crash(`target:${baseName(path)}`)
  if (String(await $.fs.read(path).catch(() => '')) !== text) throw new Error(`${baseName(path)} reads back different; the staged copy is kept`)
  await $.fs.write(tmp, '').catch(() => undefined)
  await $.fs.write(basePathOf(tmp), '').catch(() => undefined)
}

const LATER_EDIT_MS = 5_000

export async function recoverSave($: any, path: string) {
  const folder = parentDir(path)
  if (folder === null || folder === '') return
  const refusal = await saveWriteRefusal($, path).catch(() => 'the write checks could not run')
  if (refusal !== null) {
    noteCompact('history', `recovery of ${baseName(path)} skipped: ${refusal}`)
    return
  }
  const notes = notesPathOf(path)
  const pending = async (p: string) => {
    for (const s of [stagedPathOf(p), legacyStagedPathOf(p)]) {
      const t = await $.fs.read(s).catch(() => null)
      if (typeof t === 'string' && t !== '') return true
    }
    return false
  }
  const ledgerPath = async () => {
    const text = String((await $.fs.read(path).catch(() => '')) ?? '')
    const lineage = metaValue(splitFrontmatter(text).yaml, 'lineage')
    return LINEAGE_RE.test(lineage) ? ledgerPathOf(folder, lineage) : null
  }
  const ledger = await ledgerPath()
  if (!(await pending(path)) && !(await pending(notes)) && !(ledger !== null && ((await pending(ledger)) || (await pending(keptPathOf(folder, ledger)))))) return
  await saveLocked(() => withFolderLock($, folder, async () => {
    await recoverStaged($, notes)
    await recoverStaged($, path)
    const own = await ledgerPath()
    if (own === null) return
    await recoverStaged($, own)
    await recoverStaged($, keptPathOf(folder, own)).catch((err: any) => noteCompact('history', `session history not recovered: ${String(err?.message ?? err).slice(0, 120)}`))
  })).catch((err: any) => noteCompact('history', `recovery of ${baseName(path)} did not run: ${String(err?.message ?? err).slice(0, 120)}`))
}

export async function withSaveFolder<T>($: any, path: string, fn: () => Promise<T>): Promise<T> {
  const folder = parentDir(path)
  if (folder === null || folder === '') return fn()
  const refusal = await saveWriteRefusal($, path)
  if (refusal !== null) throw new Error(refusal)
  return saveLocked(() => withFolderLock($, folder, async () => {
    await recoverStaged($, notesPathOf(path))
    await recoverStaged($, path)
    return fn()
  }))
}

export async function recoverStaged($: any, path: string) {
  const t = await $.fs.read(stagedPathOf(path)).catch(() => null)
  const hadNew = typeof t === 'string' && t !== ''
  const isNew = await recoverFrom($, path, stagedPathOf(path))
  if (hadNew) {
    await clearLegacyStaged($, path)
    return isNew
  }
  return recoverFrom($, path, legacyStagedPathOf(path))
}

async function clearLegacyStaged($: any, path: string) {
  const legacy = legacyStagedPathOf(path)
  const t = await $.fs.read(legacy).catch(() => null)
  if (typeof t !== 'string' || t === '') return
  await refuseLink($, legacy)
  await $.fs.write(legacy, '').catch(() => undefined)
}

async function recoverFrom($: any, path: string, staged: string) {
  const t = await $.fs.read(staged).catch(() => null)
  if (typeof t !== 'string' || t === '') return false
  await refuseLink($, path, staged)
  const body = stagedBody(t)
  const clear = async () => {
    await $.fs.write(staged, '').catch(() => undefined)
    if (await $.fs.exists(basePathOf(staged)).catch(() => false)) {
      await refuseLink($, basePathOf(staged))
      await $.fs.write(basePathOf(staged), '').catch(() => undefined)
    }
  }
  if (body === null) {
    await clear()
    return false
  }
  const base = baseFor(String(await $.fs.read(basePathOf(staged)).catch(() => '') ?? ''), body)
  const cur = await $.fs.read(path).then((x: any) => String(x ?? '')).catch(() => null)
  if (cur === null && (await $.fs.exists(path).catch(() => true))) {
    noteCompact('history', `${baseName(path)} could not be read; its staged copy is kept for later`)
    return false
  }
  if (cur !== null && cur !== '' && cur !== body && !cur.includes(String.fromCharCode(0))) {
    const [st, tt]: any[] = await Promise.all([$.fs.stat(staged).catch(() => null), $.fs.stat(path).catch(() => null)])
    const isLater = !!st && !!tt && Number(tt.mtimeMs) - Number(st.mtimeMs) > LATER_EDIT_MS
    const isBefore = base !== null && base !== 'new' && cur.length === base.len && hashOf(cur) === base.hash
    const isTorn = body.startsWith(cur) && !isLater
    const isEdit = base === null ? isLater : !isBefore && !isTorn
    if (isEdit) {
      noteCompact('history', `${baseName(path)} was changed after its staged copy; the staged copy was not put back`)
      await clear()
      return false
    }
  }
  if (cur !== body) {
    await $.fs.write(path, body)
    if (String(await $.fs.read(path).catch(() => '')) !== body) throw new Error(`${baseName(path)} could not be put back from its staged copy`)
    noteCompact('history', `${baseName(path)} put back from its staged copy after a crash`)
  }
  await clear()
  return cur !== body
}

export async function writeFinished($: any, path: string, fin: Finished, prevText: string): Promise<boolean | 'collision'> {
  if (fin.checks.length > 0) {
    noteCompact('history', `save refused by checks: ${fin.checks.slice(0, 4).join('; ')}`)
    return false
  }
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
    const onDisk = new Set(disk.map(r => r.id))
    if (add.some(r => fin.minted.includes(r.id) && onDisk.has(r.id))) return 'collision'
    if (add.length > 0) {
      await writeLedger($, fin.ledgerPath, had, add)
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

let saveChain: Promise<unknown> = Promise.resolve()
function saveLocked<T>(fn: () => Promise<T>): Promise<T> {
  const p = saveChain.then(fn, fn)
  saveChain = p.catch(() => undefined)
  return p
}

export async function saveWriteRefusal($: any, path: string): Promise<string | null> {
  const folder = parentDir(path)
  if (folder === null || folder === '' || /(^|[\\/])\.\.([\\/]|$)/.test(path)) return `${baseName(path)} is not inside a save folder`
  const link = await linkInChain($, folder)
  if (link !== null) return `${link} is a link`
  for (const p of [path, notesPathOf(path), `${folder}/ledger`, `${folder}/history`, `${folder}/${STAGING_DIR}`]) {
    const st: any = await $.fs.stat(p).catch(() => null)
    if (st?.isLink) return `${p} is a link`
  }
  return null
}

export const LOCK_FILE = '.savepoint.lock'
export const LOCK_STALE_MS = 30_000
const LOCK_WAIT_MS = 20_000
const LOCK_SETTLE_READS = 3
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
      let isMine = (await readLock($, lockPath))?.owner === owner
      for (let i = 0; isMine && held?.owner !== owner && i < LOCK_SETTLE_READS; i++) isMine = (await readLock($, lockPath))?.owner === owner
      if (isMine) break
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

export type DraftText = string | ((now: string) => string)

export function commitSave($: any, path: string, modelText: DraftText, prevText: string, earlier: readonly string[], opts: FinishOpts & { lockOwner?: string } = {}) {
  return saveLocked(async () => {
    const refusal = await saveWriteRefusal($, path)
    if (refusal !== null) {
      noteCompact('history', `save refused: ${refusal}`)
      return { ok: false, text: prevText, fin: null }
    }
    return withFolderLock($, parentDir(path)!, () => commitUnlocked($, path, modelText, prevText, earlier, opts), opts.lockOwner)
  })
}

async function commitUnlocked($: any, path: string, modelText: DraftText, prevText: string, earlier: readonly string[], opts: FinishOpts) {
  {
    await recoverStaged($, notesPathOf(path))
    await recoverStaged($, path)
    let prev = prevText
    for (let attempt = 0; ; attempt++) {
      const now = await $.fs.read(path).then((t: any) => String(t ?? '')).catch(() => null)
      if (now !== null && now.trim() !== '') prev = now
      const fin = await finalizeSave($, path, typeof modelText === 'function' ? modelText(prev) : modelText, prev, earlier, opts)
      const ok = await writeFinished($, path, fin, prev)
      if (ok === 'collision' && attempt < 2) {
        noteCompact('history', 'id collision with another writer; ids minted again')
        continue
      }
      return { ok: ok === true, text: fin.text, fin }
    }
  }
}

export async function ledgerRowsFor($: any, savePath: string, text: string) {
  const folder = parentDir(savePath) ?? ''
  const lineage = metaValue(splitFrontmatter(text).yaml, 'lineage')
  if (folder === '' || lineage === '') return []
  const t = await readNote($, ledgerPathOf(folder, lineage))
  const rows = t === null ? null : parseLedger(t)
  const hasIds = itemIds(text.split(/\r?\n/)).some(id => id !== '')
  if ((rows === null || rows.length === 0) && hasIds) throw new Error('ledger unreadable')
  return rows ?? []
}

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
    if (!(await savePending($, notePath, add, []))) {
      noteCompact('history', `archive queue not stored; save refused, ${add.length} item(s) stay in the save`)
      throw new Error('archive queue not stored')
    }
    pendingArchive.set(notePath, [...queued, ...add])
  }
  return have.length + queued.length + add.length
}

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

export function snapOrder(a: string, b: string) {
  const k = (n: string) => {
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

export async function snapshotIfNewDay($: any, path: string) {
  const read = await $.fs.read(path).then((t: any) => String(t ?? '')).catch(() => null)
  if (read === null) return !(await $.fs.exists(path).catch(() => true))
  const prev = read
  if (prev === '') return true
  if (prev.trim() !== '' && metaValue(splitFrontmatter(prev).yaml, 'lineage') === '') return (await snapshot($, path, 'a rewrite of an unmarked save')) !== false
  const mod = fmValue(splitFrontmatter(prev).yaml, 'modified')
  const st: any = await $.fs.stat(path).catch(() => null)
  const ms = mod ? Date.parse(mod) : Number(st?.mtimeMs)
  if (Number.isFinite(ms) && localDay(ms) !== localDay(Date.now())) return (await snapshot($, path, 'a new day')) !== false
  return true
}

export type TimelineRow = { at: number; text: string }

export function sessionNoteText(n: { id8: string; title: string; created: string; purpose: string; about: string; now: string; save: string | null; deletedNote?: string; mapName: string; timeline: TimelineRow[]; cameFrom: string[]; continuedIn: string[]; archive: string[]; tags: readonly string[]; lineage?: string; hasKept?: boolean }) {
  const meta: [string, string][] = [['map', link(n.mapName)], ['session', q(n.id8)]]
  if (n.save) meta.push(['save', link(n.save)])
  if (n.lineage) meta.push(['lineage', q(n.lineage)], ['ledger', q(`ledger/${n.lineage}.jsonl`)])
  const fm = buildFrontmatter({ title: `Session ${n.id8}: ${n.title}`, created: n.created, modified: isoNow(), tags: n.tags, purpose: n.purpose, topic: 'savepoint session', meta, after: n.lineage ? [['format', '2'], ['status', n.save ? 'active' : 'ended']] : [] })
  const rows = [...n.timeline].sort((a, b) => b.at - a.at)
  const isV2 = Boolean(n.lineage)
  const saves = rows.filter(r => / · snapshot before /.test(r.text)).length + (n.save ? 1 : 0)
  const lines = [
    `# Session ${n.id8}: ${n.title}`,
    ...(isV2 ? [] : ['', n.about || 'One savepoint session: its living save, the snapshots taken where context was lost, the sessions it came from or continued in, and what was archived.', '']),
    isV2 ? `Up: [[${n.mapName}]] · Status: ${n.save ? 'active' : 'ended'} · Saves: ${saves}${n.hasKept ? ` · What left the save: [[history/${n.lineage}]]` : ''}` : `Up: [[${n.mapName}]]`,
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

export function lineageLines(kind: 'Came from' | 'Continued in', hops: readonly string[]) {
  return hops.length === 0 ? [`- ${kind}: none`] : hops.map(l => `- ${kind}: ${l.replace(/^\s*[-*]\s+/, '')}`)
}

export function cutNow(now: string, max = 60) {
  const t = now.replace(/\|/g, '/').trim()
  if (t.length <= max) return t
  const cut = t.slice(0, max)
  const sp = cut.lastIndexOf(' ')
  return `${(sp > max / 2 ? cut.slice(0, sp) : cut).replace(/[\s,;:.]+$/, '')}…`
}

export type MapRow = { name: string; title: string; modified: string; status?: string; now?: string }

export function mapText(rows: MapRow[], folder: string, created = isoNow()) {
  const name = baseName(folder.replace(/[\\/]\.claude[\\/]savepoints[\\/]?$/i, '').replace(/[\\/]+$/, '')) || 'savepoints'
  const fm = buildFrontmatter({ title: `Savepoints: ${name}`, created, modified: isoNow(), tags: ['map'], purpose: 'Navigation front door for the savepoint sessions saved in this folder.', topic: 'savepoint map', meta: [], after: [['format', '2']] })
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
  const lineage = metaValue(yaml, 'lineage') || metaValue(oldSplit.yaml, 'lineage') || undefined
  const hasKept = lineage !== undefined && LINEAGE_RE.test(lineage) && (await $.fs.exists(keptPathOf(parentDir(notePath) ?? '', ledgerPathOf(parentDir(notePath) ?? '', lineage))).catch(() => false))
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
    lineage,
    hasKept,
  })
  const isWritten = await $.fs.write(notePath, note).then(() => true).catch(() => false)
  if (isWritten) {
    const left = (pendingArchive.get(notePath) ?? []).filter(a => !taken.includes(a))
    if (left.length > 0) pendingArchive.set(notePath, left)
    else pendingArchive.delete(notePath)
    if (taken.length > 0) await savePending($, notePath, [], taken)
  } else noteCompact('history', `session note not written; ${taken.length} archive item(s) kept for the next try`)
  await updateMap($, folder)
}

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
  await writeSessionNote($, fromSavePath).catch(() => undefined)
}

export async function continuedFrom($: any, path: string): Promise<string | null> {
  const folder = parentDir(path)
  const me = id8OfSave(path)
  if (!folder || me === '') return null
  const list: any = await $.fs.list(folder).catch(() => [])
  const names = (Array.isArray(list) ? list : []).map((x: any) => String(x?.name ?? ''))
  let last = { at: '', id8: '' }
  for (const name of names) {
    const id8 = /^session-([^.]+)\.md$/i.exec(name)?.[1]
    if (!id8 || id8 === me) continue
    const { body } = splitFrontmatter(String(await $.fs.read(`${folder}/${name}`).catch(() => '')))
    for (const l of bulletsOf(body, 'Continued in')) {
      const at = /· (\d{4}-\d{2}-\d{2} \d{2}:\d{2})\s*$/.exec(l)?.[1] ?? ''
      if (l.includes(`[[session-${me}]]`) && at >= last.at) last = { at, id8 }
    }
  }
  const save = last.id8 === '' ? undefined : names.filter(n => id8OfSave(n) === last.id8).sort().pop()
  return save === undefined ? null : `${folder}/${save}`
}

export async function noteSaveDeleted($: any, savePath: string) {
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
