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

import { baseName, nativePath, normPath, resetClock, saveFolder, winPath } from './core'
import { noteCompact, writeDiag } from './diag'
import { verifiedSave } from './handoff'
import { isSavePath, openAppLink } from './open'
import { compactOrSlash } from './save'
import { saveTail, TAIL_N } from './refresh'
import { adoptFolderOf, knownSessionFolders, readProjectFolder } from './folders'
import { sentSave } from './sent'
import { linkHop, recoverSave, snapshot } from './vault'
import { S, SEND_CHOICE_KEY, setBank, setCache, SETTINGS_KEY } from './shared'
import { stateChanged } from './model'
import { DONE_STATUSES } from './working'
import { graphemes } from './svg-kit'
import { t } from './i18n/index'
import { hopDisk } from './views'

export const keyOf = (mode: 'clear' | 'new', nonce = '') => (mode === 'clear' ? `hop-clear.${nonce}` : 'hop-new')
const CLEAR_MAX_AGE_MS = 10 * 60_000
const NEW_MAX_AGE_MS = 10 * 60_000
export const hopDraft = () => t('cmd.hop.draft')

export const NEW_PROMPT_HEAD = 'Continue from my save: '
export function newSessionPrompt(path: string) {
  return `${NEW_PROMPT_HEAD}${winPath(path)}`
}

export function savePathOf(text: string) {
  if (!text.startsWith(NEW_PROMPT_HEAD)) return null
  return savePathIn(text)
}

function savePathIn(text: string) {
  let path = (text.slice(NEW_PROMPT_HEAD.length).split(/\r?\n/)[0] ?? '').trim().replace(/[.,;:!?)\s]+$/, '')
  const pairs: Record<string, string> = { '"': '"', "'": "'", '`': '`', '“': '”', '‘': '’', '<': '>', '(': ')' }
  const close = pairs[path[0] ?? '']
  if (close !== undefined && path.length > 1 && path.endsWith(close)) path = path.slice(1, -1).trim()
  path = path.replace(/[.,;:!?\s]+$/, '')
  return path === '' ? null : nativePath(path)
}

export function isSaveFilePath(path: string, myReprime: string | null, reprimePath: string, root: string, sessionDirs: readonly string[] = []) {
  if (!isSavePath(path)) return false
  if (/\.(notes|tail|draft)\.md$/i.test(path) || /\.tmp$/i.test(path) || /(^|[\\/])\.staging([\\/]|$)/i.test(path)) return false
  if (/(^|[\\/])(session-[^\\/]*|[^\\/]*savepoints-map)\.md$/i.test(path)) return false
  const p = normPath(path)
  if (myReprime !== null && p === normPath(myReprime)) return true
  for (const d of sessionDirs) {
    const dir = normPath(d).replace(/\/+$/, '')
    if (dir !== '' && p.startsWith(`${dir}/`) && !p.slice(dir.length + 1).includes('/')) return true
  }
  if (/\/\.claude\/savepoints\/[^/]+\.md$/.test(p)) return true
  if (reprimePath === 'auto' || reprimePath.trim() === '') return false
  if (/\.md$/i.test(reprimePath)) return p === normPath(/^([A-Za-z]:[\\/]|[\\/])/.test(reprimePath) || root === '' ? reprimePath : `${root.replace(/[\\/]+$/, '')}/${reprimePath}`)
  const dir = normPath(saveFolder(reprimePath, root, ''))
  return p.startsWith(`${dir}/`) && !p.slice(dir.length + 1).includes('/')
}

export async function namedSave($: any, asNamed: string): Promise<{ text: string; why: null; log: null } | { text: null; why: string; log: string }> {
  const named = nativePath(asNamed)
  const root = String(await $.session.root().catch(() => ''))
  const proj = await readProjectFolder($).catch(() => null)
  const dirs = [...(await knownSessionFolders($).catch(() => [] as string[])), ...(proj ? [proj] : [])]
  const name = baseName(named)
  if (!isSaveFilePath(named, S.myReprime, S.opts.reprimePath, root, dirs)) return { text: null, why: t('cmd.hop.notSaveFolder', { name }), log: `${name} is not in a saves folder` }
  await recoverSave($, named)
  const text = await $.fs.read(named).catch(() => null)
  if (typeof text !== 'string' || text.trim() === '') return { text: null, why: t('cmd.hop.noSaveAt', { name }), log: `no save at ${name} (missing, empty or unreadable)` }
  const sent = await sentSave($, named, text, 'named')
  if (sent.isTooLong) return { text: null, why: t('cmd.hop.tooLargeAttach', { name, n: sent.text.length }), log: `${name} is too large to attach (${sent.text.length} characters)` }
  return { text, why: null, log: null }
}

export type Ticket = { path: string; armedAt: number; root: string; mode: 'clear' | 'new'; nonce: string; from: string; mtimeMs?: number; text?: string }

export function newSessionUrl(folder: string, prompt?: string) {
  const q = prompt ? `&q=${encodeURIComponent(prompt)}` : ''
  return `claude://code/new?folder=${encodeURIComponent(folder)}${q}`
}

async function writeTicket($: any, mode: 'clear' | 'new', path: string): Promise<Ticket | null> {
  const nonce = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
  const root = String(await $.session.root().catch(() => ''))
  const from = String(await $.session.id().catch(() => ''))
  const stat: any = await $.fs.stat(path).catch(() => null)
  const text = String(await $.fs.read(path).catch(() => ''))
  if (text.trim() === '') {
    $.ui.toast(t('cmd.hop.emptySave'))
    return null
  }
  const sent = await sentSave($, path, text, 'hop')
  if (sent.isTooLong) {
    $.ui.toast(t('cmd.hop.tooLarge', { n: sent.text.length }))
    return null
  }
  const tk: Ticket = { path, armedAt: Date.now(), root, mode, nonce, from, mtimeMs: Number(stat?.mtimeMs) || undefined, text }
  const isStored = await $.store.set(keyOf(mode, nonce), tk).then(() => true).catch(() => false)
  if (!isStored) {
    noteCompact('hop', `ticket not stored (${mode})`)
    $.ui.toast(t('cmd.hop.noStore'))
    return null
  }
  return tk
}

export function isSameSave(tk: Ticket, stat: { size?: number; mtimeMs?: number } | null, current: string | null = null) {
  if (!stat || Number(stat.size) === 0) return false
  if (typeof tk.text === 'string' && tk.text !== '') return current === tk.text
  return tk.mtimeMs === undefined || Math.abs(Number(stat.mtimeMs) - tk.mtimeMs) <= 5_000
}

async function isSendOnItsOwn($: any) {
  if (S.opts.hopContinue !== 'auto') return false
  const own: any = await $.store.get(SEND_CHOICE_KEY).catch(() => 'unreadable')
  if (own === 'unreadable') return false
  if (own === 'auto' || own === 'wait') return own === 'auto'
  const kept: any = await $.store.get(SETTINGS_KEY).catch(() => 'unreadable')
  if (kept === 'unreadable') return false
  const v = kept && typeof kept === 'object' ? kept.hopContinue : undefined
  if (v === 'auto' || v === 'wait') return v === 'auto'
  return S.opts.hopContinue === 'auto'
}

export function busyAgents(list: readonly any[]) {
  return list.filter(a => {
    if (a === null || typeof a !== 'object') return true
    const st = String(a.status ?? '')
    if (DONE_STATUSES.has(st)) return false
    if (st === 'idle') return a.kind === 'in_process_teammate'
    return true
  })
}

export type HopRefusal = { why: string; isAgents: boolean }
export const agentsUnknown = (): HopRefusal => ({ why: t('cmd.hop.agentsUnknown'), isAgents: true })
const AGENT_LIST_MS = 3_000

export async function clearGuard($: any): Promise<HopRefusal | null> {
  if (S.opts.continueBy === 'compact') return null
  const list: any = await Promise.race([
    $.agent.list().catch(() => null),
    new Promise(res => $.clock.after(AGENT_LIST_MS, () => res(null))),
  ]).catch(() => null)
  if (!Array.isArray(list)) return agentsUnknown()
  const busy = busyAgents(list)
  if (busy.length === 0) return null
  const names = busy
    .slice(0, 2)
    .map(a => {
      const n = String(a.name ?? a.description ?? t('cmd.hop.anAgent'))
      return cutName(n)
    })
    .join(', ')
  return { why: t('cmd.hop.agentsBusy', { n: busy.length, names }), isAgents: true }
}

export function cutName(n: string) {
  const g = graphemes(n)
  return g.length > 40 ? `${g.slice(0, 39).join('')}…` : n
}

export function isAgentRefusal(r: HopRefusal) {
  return r.isAgents
}

export async function hopCheck($: any, isLeaving = true): Promise<HopRefusal | null> {
  const v = await verifiedSave($, isLeaving)
  if (v.path === null) return { why: v.why, isAgents: false }
  return clearGuard($)
}

async function checkedSave($: any, checked: string | null, isLeaving = true) {
  const v = await verifiedSave($, isLeaving)
  if (v.path === null) return v
  if (checked !== null && normPath(v.path) !== normPath(checked)) return { path: null, why: t('cmd.hop.saveChanged') }
  return v
}

export async function hopArm($: any, checked: string | null = null) {
  const v = await checkedSave($, checked)
  if (v.path === null) {
    $.ui.toast(v.why)
    return
  }
  if ((await snapshot($, v.path, 'a clear').catch(() => false)) === false) {
    $.ui.toast(t('cmd.hop.noHistoryClear'))
    return
  }
  const tk = await writeTicket($, 'clear', v.path)
  if (!tk) return
  const busy = await clearGuard($)
  if (busy) {
    await $.store.delete(keyOf('clear', tk.nonce)).catch(() => undefined)
    $.ui.toast(busy.why)
    return
  }
  S.hopNonce = tk.nonce
  noteCompact('hop', `armed clear ${baseName(v.path)}`)
  try {
    await $.command.run({ command: 'clear' })
    noteCompact('hop', 'clear ran')
  } catch (err: any) {
    noteCompact('hop', `clear rejected: ${String(err?.message ?? err).slice(0, 160)}`)
    S.hopNonce = null
    await $.store.delete(keyOf('clear', tk.nonce)).catch(() => undefined)
    $.ui.toast(t('cmd.hop.clearFailed'))
  }
  void writeDiag($).catch(() => undefined)
}

export async function newSessionArm($: any) {
  const open = await readTicket($, 'new')
  if (open && open.mode === 'new' && Date.now() - open.armedAt < 15_000) {
    $.ui.toast(t('cmd.hop.newOpening'))
    return true
  }
  const v = await verifiedSave($)
  if (v.path === null) {
    $.ui.toast(v.why)
    return false
  }
  if ((await snapshot($, v.path, 'a new session').catch(() => false)) === false) {
    $.ui.toast(t('cmd.hop.noHistoryNew'))
    return false
  }
  const tk = await writeTicket($, 'new', v.path)
  if (!tk) return false
  const url = newSessionUrl(tk.root, newSessionPrompt(v.path))
  const isOpened = await openAppLink($, url)
  noteCompact('hop', `armed new ${baseName(v.path)}; link ${isOpened ? 'opened' : 'refused'}: ${url.slice(0, 200)}`)
  if (!isOpened) {
    await $.store.delete(keyOf('new')).catch(() => undefined)
    await $.ui.copy({ text: url }).catch(() => undefined)
    $.ui.toast(t('cmd.hop.linkRefused'))
    return false
  }
  $.ui.toast(t('cmd.hop.opening'))
  void writeDiag($).catch(() => undefined)
  return true
}

export function isMyClearTicket(tk: Ticket | null, nonce: string | null) {
  return tk !== null && tk.mode === 'clear' && nonce !== null && tk.nonce === nonce
}

export function isMyNewTicket(tk: Ticket | null, me: string, turns: number, root: string, now: number) {
  return tk !== null && tk.mode === 'new' && me !== tk.from && turns === 0 && normPath(root) === normPath(tk.root) && Number.isFinite(tk.armedAt) && now - tk.armedAt <= NEW_MAX_AGE_MS
}

async function readTicket($: any, mode: 'clear' | 'new', nonce = ''): Promise<Ticket | null> {
  const tk: any = await $.store.get(keyOf(mode, nonce)).catch(() => undefined)
  return tk && typeof tk.path === 'string' && (tk.mode === 'clear' || tk.mode === 'new') ? (tk as Ticket) : null
}

export async function hopLand($: any) {
  if (S.hopNonce === null) return
  const tk = await readTicket($, 'clear', S.hopNonce)
  if (!tk || tk.mode !== 'clear') return
  if (!isMyClearTicket(tk, S.hopNonce)) {
    noteCompact('hop', 'clear ticket left: not this chat')
    return
  }
  S.hopNonce = null
  if (!(await $.store.delete(keyOf('clear', tk.nonce)).then(() => true).catch(() => false))) {
    noteCompact('hop', 'clear ticket not claimed: delete refused')
    $.ui.toast(t('cmd.hop.notTaken', { draft: hopDraft() }))
    return
  }
  const age = Number.isFinite(Number(tk.armedAt)) ? Date.now() - Number(tk.armedAt) : Infinity
  if (age > CLEAR_MAX_AGE_MS) {
    noteCompact('hop', `clear ticket too old: ${age} ms`)
    $.ui.toast(t('cmd.hop.tooOld', { line: newSessionPrompt(tk.path) }))
    void writeDiag($).catch(() => undefined)
    return
  }
  await land($, tk, age, false)
}

let lastDecline = ''

export async function newSessionLand($: any, firstText: string): Promise<'landed' | 'declined' | 'none'> {
  const named = savePathOf(firstText)
  if (named === null) return 'none'
  const tk = await readTicket($, 'new')
  if (!tk || tk.mode !== 'new') return 'none'
  if (normPath(named) !== normPath(winPath(tk.path))) {
    noteCompact('hop', 'new-session ticket left: the first message names another save')
    void writeDiag($).catch(() => undefined)
    return 'none'
  }
  const age = Date.now() - Number(tk.armedAt ?? 0)
  if (age > NEW_MAX_AGE_MS) {
    await $.store.delete(keyOf('new')).catch(() => undefined)
    noteCompact('hop', `new-session ticket expired after ${age} ms`)
    return 'none'
  }
  const root = String(await $.session.root().catch(() => ''))
  const me = String(await $.session.id().catch(() => ''))
  const turns = Number(await $.session.turns().catch(() => 1))
  if (!isMyNewTicket(tk, me, turns, root, Date.now())) {
    const why = me === tk.from ? 'the chat that asked' : turns > 0 ? `${turns} turns already` : normPath(root) !== normPath(tk.root) ? `root ${root || '(none)'} is not ${tk.root}` : 'out of time'
    if (why !== 'the chat that asked' && why !== lastDecline) {
      lastDecline = why
      noteCompact('hop', `new-session ticket left: ${why}`)
      void writeDiag($).catch(() => undefined)
    }
    return 'none'
  }
  if (!(await $.store.delete(keyOf('new')).then(() => true).catch(() => false))) {
    noteCompact('hop', 'new-session ticket not claimed: delete refused')
    return 'none'
  }
  return (await land($, tk, age, true)) ? 'landed' : 'declined'
}

async function land($: any, tk: Ticket, age: number, isNewSession: boolean): Promise<boolean> {
  await recoverSave($, tk.path)
  const stat: any = await $.fs.stat(tk.path).catch(() => null)
  const current = await $.fs.read(tk.path).then((x: any) => String(x ?? '')).catch(() => null)
  if (!isSameSave(tk, stat, current)) {
    noteCompact('hop', `landed after ${age} ms; save missing or changed, nothing sent`)
    $.ui.toast(t('cmd.hop.gone'))
    void writeDiag($).catch(() => undefined)
    return false
  }
  const sent = await sentSave($, tk.path, current ?? '', 'hop')
  if (sent.isTooLong) {
    noteCompact('hop', `landed after ${age} ms; ${sent.text.length} characters as sent now, nothing sent`)
    $.ui.toast(t('cmd.hop.tooLarge', { n: sent.text.length }))
    void writeDiag($).catch(() => undefined)
    return false
  }
  S.reprimeFile = tk.path
  S.reprimeText = typeof tk.text === 'string' && tk.text.trim() !== '' ? tk.text : null
  S.isReprimeDue = true
  S.isHopSeed = true
  await adoptFolderOf($, tk.path).catch(() => undefined)
  S.hopKind = isNewSession ? 'new' : 'clear'
  await linkHop($, tk.path, String(await $.session.id().catch(() => '')).slice(0, 8), hopDisk(S.hopKind)).catch(() => undefined)
  await setBank($, b => ({ ...b, carriedFrom: tk.path }))
  await stateChanged($)
  if (isNewSession) {
    noteCompact('hop', `new session landed after ${age} ms; save attached to the first message`)
    void writeDiag($).catch(() => undefined)
    return true
  }
  await continueHere($, tk, `chat landed after ${age} ms;`)
  return true
}

async function continueHere($: any, tk: Ticket, where: string) {
  const isOnItsOwn = (await isSendOnItsOwn($)) && S.opts.hopContinue === 'auto'
  if (isOnItsOwn) {
    const sent: any = await $.prompt
      .submit({ text: hopDraft() })
      .then((r: any) => (r && typeof r === 'object' && 'drop' in r ? { isSent: false, reason: `dropped: ${String(r.drop)}` } : { isSent: true }))
      .catch((e: any) => ({ isSent: false, reason: String(e?.message ?? e) }))
    noteCompact('hop', `${where} ${sent.isSent ? 'continued on its own' : `send refused: ${String(sent.reason ?? '').slice(0, 120)}`}`)
    if (sent.isSent) {
      $.ui.toast(t('cmd.hop.continuing'))
      void writeDiag($).catch(() => undefined)
      return
    }
  }
  let isDraft = false
  {
    const r: any = await $.prompt.fill({ text: hopDraft() }).catch((e: any) => ({ isFilled: false, reason: String(e?.message ?? e) }))
    isDraft = r?.isFilled === true
    noteCompact('hop', `${where} draft ${isDraft ? 'filled' : `not filled: ${String(r?.reason ?? '').slice(0, 120)}`}`)
  }
  $.ui.toast(isDraft ? t('cmd.hop.ready') : t('cmd.hop.readyType', { draft: hopDraft() }))
  void writeDiag($).catch(() => undefined)
}

export async function compactArm($: any, checked: string | null = null) {
  if (S.refreshStep !== null || S.isForking) {
    $.ui.toast(t('cmd.hop.busy'))
    return
  }
  if (S.compactPending !== null) {
    $.ui.toast(t('cmd.hop.compactOnWay'))
    return
  }
  S.compactPending = { at: Date.now(), result: null, why: '' }
  try {
    await compactRun($, checked)
  } catch (err: any) {
    dropDueSave()
    noteCompact('hop', `compact and continue failed: ${String(err?.message ?? err).slice(0, 160)}`)
    $.ui.toast(t('cmd.hop.compactError'))
  } finally {
    S.compactPending = null
  }
}

async function compactRun($: any, checked: string | null) {
  const v = await checkedSave($, checked, false)
  if (v.path === null) {
    $.ui.toast(v.why)
    return
  }
  const text = String(await $.fs.read(v.path).catch(() => ''))
  if (text.trim() === '') {
    $.ui.toast(t('cmd.hop.emptySave'))
    return
  }
  const sent = await sentSave($, v.path, text, 'compact')
  if (sent.isTooLong) {
    $.ui.toast(t('cmd.hop.tooLarge', { n: sent.text.length }))
    return
  }
  const stat: any = await $.fs.stat(v.path).catch(() => null)
  const tk: Ticket = { path: v.path, armedAt: Date.now(), root: '', mode: 'clear', nonce: '', from: '', mtimeMs: Number(stat?.mtimeMs) || undefined }
  {
    noteCompact('hop', `compact and continue: ${baseName(v.path)}`)
    S.tailFile = await saveTail($, v.path).catch(() => null)
    S.reprimeFile = v.path
    S.reprimeText = text
    S.isReprimeDue = true
    S.isCompactSeed = true
    const r: any = await compactOrSlash($, `Keep the latest decisions, open threads and next steps. After this compaction the save ${winPath(v.path)}${S.tailFile ? ` and the last ${TAIL_N} messages (${winPath(S.tailFile)})` : ''} are put back word for word with the next message: do not restate them.`)
    const p = S.compactPending
    if (r?.skip !== undefined || p?.result !== 'done') {
      const why = r?.skip !== undefined ? String(r.skip) : p?.result === 'skip' ? p.why : ''
      const whyLog = p?.result === 'skip' && p.whyLog ? p.whyLog : why
      dropDueSave()
      noteCompact('hop', `compact and continue stopped: ${(whyLog || 'no compaction ran').slice(0, 160)}`)
      $.ui.toast(why ? t('cmd.hop.compactSkippedWhy', { why: why.slice(0, 120) }) : t('cmd.hop.compactSkipped'))
      void writeDiag($).catch(() => undefined)
      return
    }
    await setCache($, c => resetClock(c, Date.now()))
    await continueHere($, tk, r?.via === 'slash' ? 'compacted via /compact;' : 'compacted chat;')
  }
}

export function compactSettled(r: any, log?: string) {
  const p = S.compactPending
  if (!p) return
  p.result = r?.skip !== undefined ? 'skip' : 'done'
  p.why = r?.skip !== undefined ? String(r.skip) : ''
  p.whyLog = r?.skip !== undefined ? (log ?? p.why) : ''
}

export function dropDueSave() {
  S.tailFile = null
  S.isReprimeDue = false
  S.isCompactSeed = false
  S.isHopSeed = false
  S.reprimeText = null
  S.reprimeFile = null
}

