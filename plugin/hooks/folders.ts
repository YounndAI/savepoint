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

// Where saves go: the global folder, this project's, the one set in the
// settings, or one for this session alone. A continuation (Clear, Compact,
// New session, a restore by wording) adopts the folder its save lives in.
// Nothing here imports save.ts.

import { normPath, parentDir, saveFolder } from './core'
import { noteCompact } from './diag'
import { ref, t, tr, type MessageRef } from './i18n/index'
import { isLocalFolder } from './open'
import { S } from './shared'

// Every folder a session was set to, newest first: a restore by wording
// accepts saves from these (hop.ts isSaveFilePath).
export const SESSION_FOLDERS_KEY = 'session-folders'
const SESSION_FOLDERS_MAX = 20
const keyOf = (id8: string) => `session-folder:${id8}`

export type FolderRow = { id: 'global' | 'project' | 'custom' | 'session'; readonly label: string; path: string; isUsed: boolean; isSettings: boolean }

async function homeOf($: any) {
  return String((await $.env.get('USERPROFILE').catch(() => undefined)) || (await $.env.get('HOME').catch(() => undefined)) || '').replace(/[\\/]+$/, '')
}

async function id8Of($: any) {
  return S.sessionId8 ?? String(await $.session.id().catch(() => '')).slice(0, 8)
}

// This session's stored folder, read once per session (save.ts reprimeTarget).
export async function readSessionFolder($: any) {
  if (S.isSessionFolderRead) return S.sessionFolder
  const id8 = await id8Of($)
  if (id8 === '') return S.sessionFolder
  S.isSessionFolderRead = true
  const v: any = await $.store.get(keyOf(id8)).catch(() => null)
  S.sessionFolder = typeof v === 'string' && isLocalFolder(v) ? v.replace(/[\\/]+$/, '') : null
  return S.sessionFolder
}

// Set (or with null, clear) this session's folder. Returns why not, or null.
export async function setSessionFolder($: any, folder: string | null): Promise<string | null> {
  const f = folder === null ? null : folder.trim().replace(/[\\/]+$/, '')
  if (f !== null && (f === '' || !isLocalFolder(f) || !/^([A-Za-z]:[\\/]|[\\/])/.test(f))) return t('msg.folder.needFull')
  const id8 = await id8Of($)
  if (id8 === '') return t('msg.folder.noSession')
  const isStored = await (f === null ? $.store.delete(keyOf(id8)) : $.store.set(keyOf(id8), f)).then(() => true).catch(() => false)
  if (!isStored) return t('msg.folder.notStored')
  // The living save in the old folder carries into the first save in the new one.
  if (S.myReprime !== null && (await $.fs.exists(S.myReprime).catch(() => false))) S.folderMovedFrom = S.myReprime
  S.sessionFolder = f
  S.isSessionFolderRead = true
  // The next save resolves its file again, in the new folder.
  S.myReprime = null
  S.isSavesStale = true
  if (f !== null) {
    const kept: any = await $.store.get(SESSION_FOLDERS_KEY).catch(() => [])
    const list = [f, ...(Array.isArray(kept) ? kept.filter((x: any) => typeof x === 'string' && normPath(x) !== normPath(f)) : [])].slice(0, SESSION_FOLDERS_MAX)
    await $.store.set(SESSION_FOLDERS_KEY, list).catch(() => undefined)
  }
  noteCompact('folder', f === null ? 'session folder cleared' : `session folder ${f}`)
  return null
}

export async function knownSessionFolders($: any): Promise<string[]> {
  const kept: any = await $.store.get(SESSION_FOLDERS_KEY).catch(() => [])
  return Array.isArray(kept) ? kept.filter((x: any) => typeof x === 'string') : []
}

// ---------- this project's own folder (every chat in the project uses it)

const projectKeyOf = (root: string) => `project-folder:${normPath(root)}`

async function rootOf($: any) {
  return String(S.sessionRoot ?? (await $.session.root().catch(() => '')) ?? '').replace(/[\\/]+$/, '')
}

// This project's custom folder, or null (the default .claude/savepoints).
export async function readProjectFolder($: any): Promise<string | null> {
  const root = await rootOf($)
  if (root === '') return null
  if (S.projectFolder !== undefined && S.projectFolder.root === normPath(root)) return S.projectFolder.path
  const v: any = await $.store.get(projectKeyOf(root)).catch(() => null)
  const path = typeof v === 'string' && isLocalFolder(v) ? v.replace(/[\\/]+$/, '') : null
  S.projectFolder = { root: normPath(root), path }
  return path
}

export type FolderCheck = { isOk: boolean; lines: string[] }

// Pure: the path rules a save folder must meet before anything is read.
export function folderPathProblems(folder: string): string[] {
  const f = folder.trim()
  const out: string[] = []
  if (f === '') {
    out.push(t('msg.folder.p.empty'))
    return out
  }
  if (!/^([A-Za-z]:[\\/]|[\\/])/.test(f)) out.push(t('msg.folder.p.notFull'))
  if (!isLocalFolder(f)) out.push(t('msg.folder.p.notLocal'))
  if (/\.md$/i.test(f)) out.push(t('msg.folder.p.isFile'))
  return out
}

// The path and every ancestor that exists: the first link (symlink,
// junction) found, or null. A write into a folder below a link lands
// somewhere else.
export async function linkInChain($: any, path: string): Promise<string | null> {
  let p = path.replace(/[\\/]+$/, '')
  for (let i = 0; i < 64 && p !== ''; i++) {
    const st: any = await $.fs.stat(p).catch(() => null)
    if (st?.isLink) return p
    const up = parentDir(p)
    if (!up || normPath(up) === normPath(p)) break
    p = up.replace(/[\\/]+$/, '')
  }
  return null
}

// The git repo a folder sits in (the folder holding .git), or null.
export async function gitRootOf($: any, folder: string): Promise<string | null> {
  let p = folder.replace(/[\\/]+$/, '')
  for (let i = 0; i < 64 && p !== ''; i++) {
    if (await $.fs.exists(`${p}/.git`).catch(() => false)) return p
    const up = parentDir(p)
    if (!up || normPath(up) === normPath(p)) break
    p = up.replace(/[\\/]+$/, '')
  }
  return null
}

// Doctor-style check of a save folder: path rules, then what is on disk
// (a folder, not a link, its parent there when it does not exist yet).
// Reads only; write access shows on the first save.
export async function checkFolder($: any, folder: string): Promise<FolderCheck> {
  const f = folder.trim().replace(/[\\/]+$/, '')
  const lines = folderPathProblems(f)
  if (lines.length > 0) return { isOk: false, lines: lines.map(l => t('msg.folder.c.fail', { why: l })) }
  const out: string[] = [t('msg.folder.c.fullPath')]
  let isOk = true
  const st: any = await $.fs.stat(f).catch(() => null)
  if (st) {
    if (st.isLink) {
      out.push(t('msg.folder.c.isLink'))
      isOk = false
    } else if (st.kind && st.kind !== 'directory' && st.kind !== 'dir') {
      out.push(t('msg.folder.c.isFile'))
      isOk = false
    } else out.push(t('msg.folder.c.exists'))
  } else {
    const parent = parentDir(f)
    const pst: any = parent ? await $.fs.stat(parent).catch(() => null) : null
    if (!pst) {
      out.push(parent ? t('msg.folder.c.noParentAt', { parent }) : t('msg.folder.c.noParent'))
      isOk = false
    } else if (pst.isLink) {
      out.push(t('msg.folder.c.parentLink'))
      isOk = false
    } else out.push(t('msg.folder.c.new'))
  }
  const link = await linkInChain($, f)
  if (link !== null) {
    out.push(t('msg.folder.c.chainLink', { link }))
    isOk = false
  }
  const repo = await gitRootOf($, f)
  if (repo !== null) out.push(t('msg.folder.c.inRepo', { repo }))
  out.push(t('msg.folder.c.noWrite'))
  return { isOk, lines: out }
}

// Why a project folder was not set, by id. `why` is the same reason in the
// shown language, rendered at the call (toasted or replied at once).
export type FolderRefusal = 'noProject' | 'failedCheck' | 'notStored'
const FOLDER_WHY = { noProject: () => t('msg.folder.noProject'), failedCheck: () => t('msg.folder.failedCheck'), notStored: () => t('msg.folder.notStored') } satisfies Record<FolderRefusal, () => string>
const refuse = (reason: FolderRefusal, check: FolderCheck | null) => ({ why: FOLDER_WHY[reason](), reason, check })

// Set (or with null, reset) this project's folder after the check. Returns
// the check lines and why not (`reason` its id), or null when set.
export async function setProjectFolder($: any, folder: string | null): Promise<{ why: string | null; reason: FolderRefusal | null; check: FolderCheck | null }> {
  const root = await rootOf($)
  if (root === '') return refuse('noProject', null)
  const f = folder === null ? null : folder.trim().replace(/^["']|["']$/g, '').replace(/[\\/]+$/, '')
  const check = f === null ? null : await checkFolder($, f)
  if (check && !check.isOk) return refuse('failedCheck', check)
  const isStored = await (f === null ? $.store.delete(projectKeyOf(root)) : $.store.set(projectKeyOf(root), f)).then(() => true).catch(() => false)
  if (!isStored) return refuse('notStored', check)
  S.projectFolder = { root: normPath(root), path: f }
  // Inside a repo: a .gitignore keeps the saves out of commits (never overwrites one).
  if (f !== null && (await gitRootOf($, f)) !== null && !(await $.fs.exists(`${f}/.gitignore`).catch(() => true))) await $.fs.write(`${f}/.gitignore`, '*\n').catch(() => undefined)
  if (S.sessionFolder === null) {
    if (S.myReprime !== null && (await $.fs.exists(S.myReprime).catch(() => false))) S.folderMovedFrom = S.myReprime
    S.myReprime = null
  }
  S.isSavesStale = true
  noteCompact('folder', f === null ? 'project folder reset' : `project folder ${f}`)
  return { why: null, reason: null, check }
}

// The folder the settings send saves to, ignoring this session's own.
export async function settingsFolder($: any) {
  const root = String(await $.session.root().catch(() => '')).replace(/[\\/]+$/, '')
  const p = S.opts.reprimePath
  if (/\.md$/i.test(p)) return parentDir(/^([A-Za-z]:[\\/]|[\\/])/.test(p) || root === '' ? p : `${root}/${p}`) ?? root
  return saveFolder(p, root, await homeOf($))
}

// A continuation from a save outside the settings' folder keeps that folder
// for this session: the save's place is its way of working.
export async function adoptFolderOf($: any, savePath: string) {
  const dir = parentDir(savePath)
  if (!dir) return
  const def = await settingsFolder($).catch(() => '')
  if (def !== '' && normPath(dir) === normPath(def)) return
  if (S.sessionFolder !== null && normPath(dir) === normPath(S.sessionFolder)) return
  const why = await setSessionFolder($, dir)
  if (why === null) $.ui.toast(t('msg.folder.adopted', { dir }))
}

// The Saves tab's Project and Global folders; Project is null
// outside a project, where it would be the global one.
export async function scopeRoots($: any): Promise<{ project: string | null; global: string | null }> {
  const root = String(await $.session.root().catch(() => '')).replace(/[\\/]+$/, '')
  const home = await homeOf($)
  if (home === '') return { project: null, global: null }
  const global = `${home}/.claude/savepoints`
  const project = (await readProjectFolder($).catch(() => null)) ?? saveFolder('auto', root, home)
  return { project: normPath(project) === normPath(global) ? null : project, global }
}

// The rows of "Where saves go", the one in use marked.
export async function folderRows($: any, inUse: string): Promise<FolderRow[]> {
  const root = String(await $.session.root().catch(() => '')).replace(/[\\/]+$/, '')
  const home = await homeOf($)
  const rows: FolderRow[] = []
  const def = await settingsFolder($).catch(() => '')
  // `label` is a getter: a row list kept for a redraw shows the new language
  // after a switch.
  const add = (id: FolderRow['id'], msg: MessageRef, path: string) => {
    if (path === '' || rows.some(r => normPath(r.path) === normPath(path))) return
    rows.push(Object.defineProperty({ id, path, isUsed: normPath(path) === normPath(inUse), isSettings: def !== '' && normPath(path) === normPath(def) } as any, 'label', { get: () => tr(msg), enumerable: true }) as FolderRow)
  }
  if (S.sessionFolder !== null) add('session', ref('msg.folder.row.session'), S.sessionFolder)
  if (S.opts.reprimePath !== 'auto') add('custom', ref('msg.folder.row.custom'), await settingsFolder($))
  const custom = await readProjectFolder($).catch(() => null)
  const project = custom ?? saveFolder('auto', root, home)
  if (home !== '' && normPath(project) !== normPath(`${home}/.claude/savepoints`)) add('project', custom ? ref('msg.folder.row.projectCustom') : ref('msg.folder.row.project'), project)
  if (home !== '') add('global', ref('msg.folder.row.global'), `${home}/.claude/savepoints`)
  return rows
}
