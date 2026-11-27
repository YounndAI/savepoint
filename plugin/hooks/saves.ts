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

// The Saves and All saves views' data: saves newest by file time (this
// project) or from the save index (every project), five at a time; the
// .notes.md and .tail.md sidecars folded into their save; the title read from
// each save's H1. Read on demand; nothing is deleted (the engine has no delete
// call).

import { baseName, parentDir } from './core'
import { reprimeTarget, SAVE_INDEX_KEY, SAVE_INDEX_MAX, TITLE_MAX } from './save'
import { S } from './shared'
import { fmTags, splitFrontmatter } from './vault'
import type { SavesScope } from './views'
// The list's pure helpers (sort, filter, tag counts, saves per day, paging).
export { filterSaves, pageList, perDay, savesListView, sortSaves, tagCounts } from './views'

export const PER_PAGE = 5

export type SaveRow = { path: string; name: string; title: string; mtimeMs: number; bytes: number; project: string; tags?: string[]; session?: string }
export type SavesView = { folder: string; rows: SaveRow[]; count: number; bytes: number; page: number; pages: number; scope: 'project' | 'all'; at: number; isUnreadable?: boolean }

const SAVE_NAME = /^\d{4}-\d{2}-\d{2}-[^.]+\.md$/i

// Pure: which list entries are saves (not sidecars), newest first.
export function pickSaves(entries: readonly any[]) {
  return entries
    .filter(x => x?.kind === 'file' && SAVE_NAME.test(String(x.name)))
    .sort((a, b) => (Number(b.mtimeMs) || 0) - (Number(a.mtimeMs) || 0))
}

// The whole title: the layout wraps or ellipsizes it.
export function titleOf(text: string, fallback: string) {
  const m = /^#\s+(.+)$/m.exec(text)
  return m?.[1] ? m[1].trim().slice(0, TITLE_MAX) : fallback
}

// Pure: a save's tags, most important first, from its "Tags:" line.
// Older saves have none. Markdown marks, backticks and a leading # are dropped.
export function tagsOf(text: string): string[] {
  const fm = fmTags(splitFrontmatter(text).yaml)
  if (fm.length > 0) return fm.slice(0, 8)
  const m = /^[*_\s>-]*tags[*_]*\s*:[*_]*\s*(.+)$/im.exec(text)
  if (!m?.[1]) return []
  return m[1]
    .split(/\s*[·,|;]\s*/)
    .map(t => t.replace(/[`*_]/g, '').replace(/^#/, '').trim())
    .filter(t => t !== '')
    .slice(0, 8)
}

// Pure: the page window, clamped.
export function pageOf(count: number, page: number, per = PER_PAGE) {
  const pages = Math.max(1, Math.ceil(count / per))
  const p = Math.min(Math.max(0, page), pages - 1)
  return { page: p, pages, from: p * per, to: Math.min(count, p * per + per) }
}

// A save's head (title and tags), read once per file version: the pane's
// lists filter and sort every save of a scope, not one page.
const heads = new Map<string, { mtimeMs: number; size: number; title: string; tags: string[] }>()
const HEADS_MAX = 2_000

async function headOf($: any, path: string, name: string, mtimeMs: number, size: number) {
  const kept = heads.get(path)
  if (kept && kept.mtimeMs === mtimeMs && kept.size === size) return kept
  const head = String(await $.fs.read(path).catch(() => '')).slice(0, 1_500)
  const h = { mtimeMs, size, title: titleOf(head, name), tags: tagsOf(head) }
  if (heads.size >= HEADS_MAX) heads.delete(heads.keys().next().value as string)
  heads.set(path, h)
  return h
}

// Pure: the session a save belongs to, from its name (<date>-<id8>.md).
export function sessionOfName(name: string) {
  return /^\d{4}-\d{2}-\d{2}-([^.]+)\.md$/i.exec(name)?.[1] ?? ''
}

export type ScopeList = { scope: SavesScope; folder: string; rows: SaveRow[]; count: number; bytes: number; isUnreadable: boolean; counts: Partial<Record<SavesScope, number>>; folders: Partial<Record<SavesScope, string>> }

// Pure: which scopes the Saves tab offers, and the folder of each. This
// session reads the folder in use; Custom is the folder in use when it is
// neither the project's nor the global one (a session or settings folder).
export function scopeFolders(inUse: string, project: string | null, global: string | null): Partial<Record<SavesScope, string>> {
  const n = (x: string) => x.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
  const out: Partial<Record<SavesScope, string>> = { session: inUse }
  if (project && (!global || n(project) !== n(global))) out.project = project
  if (global) out.global = global
  if (inUse !== '' && (!out.project || n(inUse) !== n(out.project)) && (!global || n(inUse) !== n(global))) out.custom = inUse
  return out
}

// Every save of one scope, with heads, plus a count for
// each scope. `chain` is this session and the sessions linked to it.
export async function loadScope($: any, scope: SavesScope, chain: readonly string[], project: string | null, global: string | null): Promise<ScopeList> {
  const own = await reprimeTarget($)
  const inUse = (parentDir(own) ?? '.').replace(/[\\/]+$/, '')
  const folders = scopeFolders(inUse, project, global)
  const pick: SavesScope = scope === 'all' || folders[scope] !== undefined ? scope : 'session'
  const ids = new Set(chain.length > 0 ? chain : [S.sessionId8 ?? ''])
  const listed = new Map<string, { entries: any[]; isUnreadable: boolean }>()
  const listOf = async (folder: string) => {
    const kept = listed.get(folder)
    if (kept) return kept
    let isUnreadable = false
    const isThere = await $.fs.exists(folder).catch(() => true)
    const entries: any[] = await $.fs.list(folder).catch(() => {
      isUnreadable = isThere
      return []
    })
    const r = { entries: pickSaves(entries), isUnreadable }
    listed.set(folder, r)
    return r
  }
  const counts: Partial<Record<SavesScope, number>> = {}
  for (const k of ['session', 'project', 'global', 'custom'] as const) {
    const f = folders[k]
    if (f === undefined) continue
    const l = await listOf(f)
    counts[k] = k === 'session' ? l.entries.filter(e => ids.has(sessionOfName(String(e.name)))).length : l.entries.length
  }
  const idx: any = await $.store.get(SAVE_INDEX_KEY).catch(() => null)
  const all: any[] = (Array.isArray(idx) ? idx : []).filter((r: any) => r !== null && typeof r === 'object' && typeof r.path === 'string' && r.path !== '').slice(0, SAVE_INDEX_MAX)
  counts.all = all.length
  const here = baseName(S.sessionRoot ?? '') || 'outside a project'
  if (pick === 'all') {
    const rows: SaveRow[] = all.map(r => ({ path: String(r.path), name: baseName(String(r.path)), title: String(r.title ?? baseName(String(r.path))), mtimeMs: Number(r.at) || 0, bytes: Number(r.bytes) || 0, project: String(r.project ?? ''), tags: Array.isArray(r.tags) ? r.tags.map(String).slice(0, 8) : [], session: sessionOfName(baseName(String(r.path))) }))
    return { scope: pick, folder: '', rows, count: rows.length, bytes: rows.reduce((n, r) => n + r.bytes, 0), isUnreadable: false, counts, folders }
  }
  const folder = folders[pick]!
  const l = await listOf(folder)
  const entries = pick === 'session' ? l.entries.filter(e => ids.has(sessionOfName(String(e.name)))) : l.entries
  const rows: SaveRow[] = []
  for (const e of entries) {
    const name = String(e.name)
    const path = `${folder}/${name}`
    const h = await headOf($, path, name, Number(e.mtimeMs) || 0, Number(e.size) || 0)
    rows.push({ path, name, title: h.title, mtimeMs: Number(e.mtimeMs) || 0, bytes: Number(e.size) || 0, project: here, tags: h.tags, session: sessionOfName(name) })
  }
  return { scope: pick, folder, rows, count: rows.length, bytes: rows.reduce((n, r) => n + r.bytes, 0), isUnreadable: l.isUnreadable, counts, folders }
}

export async function loadSaves($: any, scope: 'project' | 'all' = 'project', page = 0, per = PER_PAGE): Promise<SavesView> {
  const own = await reprimeTarget($)
  const folder = (parentDir(own) ?? '.').replace(/[\\/]+$/, '')
  const project = baseName(S.sessionRoot ?? '') || 'outside a project'
  if (scope === 'all') {
    const idx: any = await $.store.get(SAVE_INDEX_KEY).catch(() => null)
    // The index is stored data: keep well-formed rows only, at most the writer's cap.
    const all: any[] = (Array.isArray(idx) ? idx : []).filter((r: any) => r !== null && typeof r === 'object' && typeof r.path === 'string' && r.path !== '').slice(0, SAVE_INDEX_MAX)
    const w = pageOf(all.length, page, per)
    const bytes = all.reduce((n, r) => n + (Number(r.bytes) || 0), 0)
    const rows: SaveRow[] = all.slice(w.from, w.to).map(r => ({ path: String(r.path), name: baseName(String(r.path)), title: String(r.title ?? baseName(String(r.path))), mtimeMs: Number(r.at) || 0, bytes: Number(r.bytes) || 0, project: String(r.project ?? ''), tags: Array.isArray(r.tags) ? r.tags.map(String).slice(0, 8) : [] }))
    return { folder, rows, count: all.length, bytes, page: w.page, pages: w.pages, scope, at: Date.now() }
  }
  // A folder that cannot be listed is not an empty one.
  // A missing folder is normal before the first save; the store says which.
  let isUnreadable = false
  // A failed existence check is unknown, not "missing".
  const isThere = await $.fs.exists(folder).catch(() => true)
  const entries: any[] = await $.fs.list(folder).catch(() => {
    isUnreadable = isThere
    return []
  })
  const saves = pickSaves(entries)
  const bytes = entries.filter(x => x?.kind === 'file').reduce((n, x) => n + (Number(x.size) || 0), 0)
  const w = pageOf(saves.length, page, per)
  const rows: SaveRow[] = []
  for (const e of saves.slice(w.from, w.to)) {
    const path = `${folder}/${e.name}`
    const head = String(await $.fs.read(path).catch(() => '')).slice(0, 1_500)
    rows.push({ path, name: String(e.name), title: titleOf(head, String(e.name)), mtimeMs: Number(e.mtimeMs) || 0, bytes: Number(e.size) || 0, project, tags: tagsOf(head) })
  }
  return { folder, rows, count: saves.length, bytes, page: w.page, pages: w.pages, scope, at: Date.now(), isUnreadable }
}
