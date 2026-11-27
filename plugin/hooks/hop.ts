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

// Continuing from a save: in this session, or in a new one.
//
// - Clear and continue: verify the save, write a ticket, run /clear here; on
//   classic.SessionStart source clear, arm the save as a prompt.context block.
// - Compact and continue: the same save, but this session compacts instead;
//   it continues only once its compaction hook reports the compaction done.
// - New session: verify the save, write a ticket, open the
//   desktop's documented link claude://code/new for this folder; the new
//   session's first message (filled in by the link, naming the save) takes
//   the ticket in prompt.submit.
//
// Then, per "After a new chat": send "Continue from my save." once, or leave
// it for the person to send. $.store is shared by every session, so a ticket
// names who may take it: a clear ticket carries a nonce
// only this chat holds in memory; a new-session ticket is refused by the chat
// that wrote it and by any session that already has turns. A ticket that is
// not ours is left in place. Every step is logged to the diag file.

import { baseName, normPath, saveFolder, winPath } from './core'
import { noteCompact, writeDiag } from './diag'
import { verifiedSave } from './handoff'
import { isSavePath, openAppLink } from './open'
import { compactOrSlash } from './save'
import { saveTail, TAIL_N } from './refresh'
import { adoptFolderOf, knownSessionFolders, readProjectFolder } from './folders'
import { linkHop, snapshot } from './vault'
import { S, SEND_CHOICE_KEY, setBank, setCache, SETTINGS_KEY } from './shared'
import { stateChanged } from './model'
import { DONE_STATUSES } from './working'
import { graphemes } from './svg-kit'
import { t } from './i18n/index'
import { hopDisk } from './views'

// One key per kind, so a New session press never overwrites a pending clear
// ticket or the reverse.
// A clear ticket is keyed by its nonce, so two windows clearing at once each
// keep their own ticket, and one window's cleanup never removes another's.
export const keyOf = (mode: 'clear' | 'new', nonce = '') => (mode === 'clear' ? `hop-clear.${nonce}` : 'hop-new')
// 10 min: only this chat can take its clear ticket (nonce), so the limit only
// guards against a landing far behind a slow queue (a big saves list).
const CLEAR_MAX_AGE_MS = 10 * 60_000
// The new session exists only once its first message is sent (the link opens
// the new-session screen), so allow time for the folder dialog and that Enter.
const NEW_MAX_AGE_MS = 10 * 60_000
// The line sent (or left as a draft) to start from the save, in the shown
// language: the restore rides on prompt.context, never on
// matching these words.
export const hopDraft = () => t('cmd.hop.draft')

// The first message a New session link fills in. It names the save, so the
// new chat can read it even if savepoint there does not take the ticket.
export const NEW_PROMPT_HEAD = 'Continue from my save: '
export function newSessionPrompt(path: string) {
  return `${NEW_PROMPT_HEAD}${winPath(path)}`
}

// Pure: the save a first message names, when it is a New session message.
// Only the first line names the path: words after it are the person's own.
export function savePathOf(text: string) {
  if (!text.startsWith(NEW_PROMPT_HEAD)) return null
  // A sentence's full stop, or quotes and backticks around a pasted path,
  // are not part of it.
  let path = (text.slice(NEW_PROMPT_HEAD.length).split(/\r?\n/)[0] ?? '').trim().replace(/[.,;:!?)\s]+$/, '')
  // A leading quote is only a wrapper when the path ends with its pair.
  const pairs: Record<string, string> = { '"': '"', "'": "'", '`': '`', '“': '”', '‘': '’', '<': '>', '(': ')' }
  const close = pairs[path[0] ?? '']
  if (close !== undefined && path.length > 1 && path.endsWith(close)) path = path.slice(1, -1).trim()
  path = path.replace(/[.,;:!?\s]+$/, '')
  return path === '' ? null : path
}

// A restore names a file only inside a savepoint saves folder: the default
// .claude/savepoints of any project, the folder set in the settings, the
// fixed file set there, or this session's own save. Never another Markdown
// file the message happens to name. Pure.
export function isSaveFilePath(path: string, myReprime: string | null, reprimePath: string, root: string, sessionDirs: readonly string[] = []) {
  if (!isSavePath(path)) return false
  // A save's notes and last-messages files, session notes and maps are not saves.
  // Drafts and staged copies are not saves: a named restore never skips the guard.
  if (/\.(notes|tail|draft)\.md$/i.test(path) || /\.tmp$/i.test(path) || /(^|[\\/])\.staging([\\/]|$)/i.test(path)) return false
  if (/(^|[\\/])(session-[^\\/]*|[^\\/]*savepoints-map)\.md$/i.test(path)) return false
  const p = normPath(path)
  if (myReprime !== null && p === normPath(myReprime)) return true
  // A folder a session was set to: files directly in it.
  for (const d of sessionDirs) {
    const dir = normPath(d).replace(/\/+$/, '')
    if (dir !== '' && p.startsWith(`${dir}/`) && !p.slice(dir.length + 1).includes('/')) return true
  }
  if (/\/\.claude\/savepoints\/[^/]+\.md$/.test(p)) return true
  if (reprimePath === 'auto' || reprimePath.trim() === '') return false
  // A fixed file: that file, relative to the project unless absolute.
  if (/\.md$/i.test(reprimePath)) return p === normPath(/^([A-Za-z]:[\\/]|[\\/])/.test(reprimePath) || root === '' ? reprimePath : `${root.replace(/[\\/]+$/, '')}/${reprimePath}`)
  const dir = normPath(saveFolder(reprimePath, root, ''))
  return p.startsWith(`${dir}/`) && !p.slice(dir.length + 1).includes('/')
}

// Larger than this, the host shows only the head of a context block, so the
// save would not reach Claude whole (types: 100,000 characters per block).
export const SAVE_MAX_CHARS = 90_000

// The save a message names, read for a restore, or why not (said to the person).
// `why` is shown; `log` is the same reason in English for the run log.
export async function namedSave($: any, named: string): Promise<{ text: string; why: null; log: null } | { text: null; why: string; log: string }> {
  const root = String(await $.session.root().catch(() => ''))
  const proj = await readProjectFolder($).catch(() => null)
  const dirs = [...(await knownSessionFolders($).catch(() => [] as string[])), ...(proj ? [proj] : [])]
  const name = baseName(named)
  if (!isSaveFilePath(named, S.myReprime, S.opts.reprimePath, root, dirs)) return { text: null, why: t('cmd.hop.notSaveFolder', { name }), log: `${name} is not in a saves folder` }
  const text = await $.fs.read(named).catch(() => null)
  if (typeof text !== 'string' || text.trim() === '') return { text: null, why: t('cmd.hop.noSaveAt', { name }), log: `no save at ${name} (missing, empty or unreadable)` }
  if (text.length > SAVE_MAX_CHARS) return { text: null, why: t('cmd.hop.tooLargeAttach', { name, n: text.length }), log: `${name} is too large to attach (${text.length} characters)` }
  return { text, why: null, log: null }
}

// mtimeMs binds the ticket to the save that was checked: a file replaced or
// removed afterwards is not carried.
// text is the save as checked at the press: the continuation carries these
// bytes, never a later read of a file that may have changed.
export type Ticket = { path: string; armedAt: number; root: string; mode: 'clear' | 'new'; nonce: string; from: string; mtimeMs?: number; text?: string }

// The desktop link for a new Code session in a folder, prompt optional
// (support.claude.com article 14729294: q pre-fills, nothing is sent).
export function newSessionUrl(folder: string, prompt?: string) {
  const q = prompt ? `&q=${encodeURIComponent(prompt)}` : ''
  return `claude://code/new?folder=${encodeURIComponent(folder)}${q}`
}

// Returns the ticket, or null when it could not be stored (the caller says so).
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
  // The ticket holds the save in the shared store: a save too large to reach
  // Claude whole is not carried at all.
  if (text.length > SAVE_MAX_CHARS) {
    $.ui.toast(t('cmd.hop.tooLarge', { n: text.length }))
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

// Pure: is the save on disk still the one that was checked? Present, not
// empty, and written at the checked time (within 5 s, as verifiedSave).
export function isSameSave(tk: Ticket, stat: { size?: number; mtimeMs?: number } | null) {
  if (!stat || Number(stat.size) === 0) return false
  return tk.mtimeMs === undefined || Math.abs(Number(stat.mtimeMs) - tk.mtimeMs) <= 5_000
}

// The send choice as stored now, not as this instance loaded it: another
// session or a reload may hold an older value. An unreadable store means
// wait: never send on a guess.
async function isSendOnItsOwn($: any) {
  // What this pane shows wins first: a visible Wait for me never sends, even
  // when a store write failed behind it.
  if (S.opts.hopContinue !== 'auto') return false
  const own: any = await $.store.get(SEND_CHOICE_KEY).catch(() => 'unreadable')
  if (own === 'unreadable') return false
  if (own === 'auto' || own === 'wait') return own === 'auto'
  const kept: any = await $.store.get(SETTINGS_KEY).catch(() => 'unreadable')
  if (kept === 'unreadable') return false
  // Only "auto" sends: an unknown stored value falls back to this session's
  // checked option, never to a send.
  const v = kept && typeof kept === 'object' ? kept.hopContinue : undefined
  if (v === 'auto' || v === 'wait') return v === 'auto'
  return S.opts.hopContinue === 'auto'
}

// Pure: the agents a /clear could cut off. Compaction keeps background
// subagents running (documented); /clear is not documented either way, so
// Clear and continue waits for them. An idle teammate still waits for messages.
// A row that is not an object, or a status savepoint does not know, counts as
// busy: the guard fails closed.
export function busyAgents(list: readonly any[]) {
  return list.filter(a => {
    if (a === null || typeof a !== 'object') return true
    const st = String(a.status ?? '')
    if (DONE_STATUSES.has(st)) return false
    if (st === 'idle') return a.kind === 'in_process_teammate'
    return true
  })
}

// Why Continue here did not clear: the words, and whether running agents
// (or an agent list that could not be read) are the reason. Callers decide
// by isAgents, never by the words.
export type HopRefusal = { why: string; isAgents: boolean }
export const agentsUnknown = (): HopRefusal => ({ why: t('cmd.hop.agentsUnknown'), isAgents: true })
const AGENT_LIST_MS = 3_000

// Why Clear and continue should not clear now, or null. Background shells,
// Monitors and /loop are not visible to a mod, so only agents are checked.
// It fails closed: a list that errors, stalls or is not a list never clears.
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

// Pure: an agent's name cut to 40 user-seen characters (graphemes), so an
// emoji, a combining mark or a Devanagari cluster is never split.
export function cutName(n: string) {
  const g = graphemes(n)
  return g.length > 40 ? `${g.slice(0, 39).join('')}…` : n
}

// Pure: is a refusal about agents (busy, or not checkable), not the save?
export function isAgentRefusal(r: HopRefusal) {
  return r.isAgents
}

// The first press checks the save and the agents, so a refusal comes at once,
// not after two presses. Returns the reason, or null.
export async function hopCheck($: any): Promise<HopRefusal | null> {
  const v = await verifiedSave($)
  if (v.path === null) return { why: v.why, isAgents: false }
  return clearGuard($)
}

// The save the first press accepted, checked once more: the second press
// acts on that save only, never on one written in between.
async function checkedSave($: any, checked: string | null) {
  const v = await verifiedSave($)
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
  // The living save goes to history before the clear; a failed copy stops the
  // clear. It runs before the last agent check, so that check is not stale.
  if ((await snapshot($, v.path, 'a clear').catch(() => false)) === false) {
    $.ui.toast(t('cmd.hop.noHistoryClear'))
    return
  }
  const tk = await writeTicket($, 'clear', v.path)
  if (!tk) return
  // Last look at the agents, after the ticket and right before the clear: an
  // agent started meanwhile still stops it.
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
  // One link at a time: a second press while one is opening would ask Claude
  // for two sessions.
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
  // The new session is created by its first message, so the link always fills
  // that message in; the person presses Enter (no documented link sends it).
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

// Pure: may this chat, after its own /clear, take the ticket? Only with the
// nonce it holds in memory; another chat's ticket is left in place.
export function isMyClearTicket(tk: Ticket | null, nonce: string | null) {
  return tk !== null && tk.mode === 'clear' && nonce !== null && tk.nonce === nonce
}

// Pure: may this brand-new session take a new-session ticket? Not the chat
// that wrote it, not a session already under way, same project, in time.
export function isMyNewTicket(tk: Ticket | null, me: string, turns: number, root: string, now: number) {
  return tk !== null && tk.mode === 'new' && me !== tk.from && turns === 0 && normPath(root) === normPath(tk.root) && Number.isFinite(tk.armedAt) && now - tk.armedAt <= NEW_MAX_AGE_MS
}

async function readTicket($: any, mode: 'clear' | 'new', nonce = ''): Promise<Ticket | null> {
  const tk: any = await $.store.get(keyOf(mode, nonce)).catch(() => undefined)
  return tk && typeof tk.path === 'string' && (tk.mode === 'clear' || tk.mode === 'new') ? (tk as Ticket) : null
}

// This chat after its own /clear (classic.SessionStart source clear).
export async function hopLand($: any) {
  if (S.hopNonce === null) return
  const tk = await readTicket($, 'clear', S.hopNonce)
  if (!tk || tk.mode !== 'clear') return
  // Another chat's clear ticket: not ours to take.
  if (!isMyClearTicket(tk, S.hopNonce)) {
    noteCompact('hop', 'clear ticket left: not this chat')
    return
  }
  S.hopNonce = null
  // Claim it: only a ticket this chat removed may be acted on, so a failed
  // delete can never lead to a second send.
  if (!(await $.store.delete(keyOf('clear', tk.nonce)).then(() => true).catch(() => false))) {
    noteCompact('hop', 'clear ticket not claimed: delete refused')
    $.ui.toast(t('cmd.hop.notTaken', { draft: hopDraft() }))
    return
  }
  // The nonce already proves this is the chat that pressed, so no root check
  // (a cleared desktop chat can report a spare folder for a moment). Only a
  // very late landing is refused, and it says so, since the chat is already
  // cleared. A malformed time counts as expired, never forever.
  const age = Number.isFinite(Number(tk.armedAt)) ? Date.now() - Number(tk.armedAt) : Infinity
  if (age > CLEAR_MAX_AGE_MS) {
    noteCompact('hop', `clear ticket too old: ${age} ms`)
    $.ui.toast(t('cmd.hop.tooOld', { line: newSessionPrompt(tk.path) }))
    void writeDiag($).catch(() => undefined)
    return
  }
  await land($, tk, age, false)
}

// A brand-new session opened by New session.
let lastDecline = ''

// A brand-new session's first message (register.tsx prompt.submit). It takes
// the ticket only when that message is the one the link filled in and names
// this ticket's save: a session opened by hand, or from an older link, never
// matches, so it cannot restore a stale save.
// 'landed': the ticket's checked save is now due; 'declined': this session's
// ticket named that save but it changed, and the person was told, so the
// named file must not be read instead; 'none': no ticket for this message.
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
  // Not the chat that asked, not a session already under way, same project.
  if (!isMyNewTicket(tk, me, turns, root, Date.now())) {
    // Log why, once per reason, so the diag file shows why a new session
    // did not continue.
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
  // The save must still be there to carry; otherwise a sent line would reach
  // Claude with no save.
  const stat: any = await $.fs.stat(tk.path).catch(() => null)
  if (!isSameSave(tk, stat)) {
    noteCompact('hop', `landed after ${age} ms; save missing or changed, nothing sent`)
    $.ui.toast(t('cmd.hop.gone'))
    void writeDiag($).catch(() => undefined)
    return false
  }
  S.reprimeFile = tk.path
  S.reprimeText = typeof tk.text === 'string' && tk.text.trim() !== '' ? tk.text : null
  S.isReprimeDue = true
  S.isHopSeed = true
  // The continued chat keeps saving where its save lives, and the session it
  // came from records where it went.
  await adoptFolderOf($, tk.path).catch(() => undefined)
  S.hopKind = isNewSession ? 'new' : 'clear'
  await linkHop($, tk.path, String(await $.session.id().catch(() => '')).slice(0, 8), hopDisk(S.hopKind)).catch(() => undefined)
  // The chat keeps the link to the save it came from.
  await setBank($, b => ({ ...b, carriedFrom: tk.path }))
  await stateChanged($)
  // A new session is being started by its first message right now: the save
  // rides on that message, nothing more is sent or filled.
  if (isNewSession) {
    noteCompact('hop', `new session landed after ${age} ms; save attached to the first message`)
    void writeDiag($).catch(() => undefined)
    return true
  }
  await continueHere($, tk, `chat landed after ${age} ms;`)
  return true
}

// After a fresh start in this session (clear or compact): send the first line
// on its own, or leave it as a draft, per "Start from the save".
async function continueHere($: any, tk: Ticket, where: string) {
  // The pane may have changed while the store was read: check it again now.
  const isOnItsOwn = (await isSendOnItsOwn($)) && S.opts.hopContinue === 'auto'
  if (isOnItsOwn) {
    // A resolved { drop } means nothing entered: a refusal, not a send.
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
  // Wait for me, or a refused send: the line as a draft in this chat.
  let isDraft = false
  {
    const r: any = await $.prompt.fill({ text: hopDraft() }).catch((e: any) => ({ isFilled: false, reason: String(e?.message ?? e) }))
    isDraft = r?.isFilled === true
    noteCompact('hop', `${where} draft ${isDraft ? 'filled' : `not filled: ${String(r?.reason ?? '').slice(0, 120)}`}`)
  }
  $.ui.toast(isDraft ? t('cmd.hop.ready') : t('cmd.hop.readyType', { draft: hopDraft() }))
  void writeDiag($).catch(() => undefined)
}

// Compact and continue: this session stays; Claude compacts it, the last 10
// messages are kept word for word, and the checked save and current notes come
// back with the next message. Compacting keeps the session (Remote Control,
// background agents, a model or mode set mid-chat); clearing is cheaper and
// cleaner (only the save).
export async function compactArm($: any, checked: string | null = null) {
  if (S.refreshStep !== null || S.isForking) {
    $.ui.toast(t('cmd.hop.busy'))
    return
  }
  // One at a time, reserved before the first await: a second press while one
  // is on its way would compact twice and send twice.
  if (S.compactPending !== null) {
    $.ui.toast(t('cmd.hop.compactOnWay'))
    return
  }
  S.compactPending = { at: Date.now(), result: null, why: '' }
  try {
    await compactRun($, checked)
  } catch (err: any) {
    // Whatever failed, nothing stays due from this press.
    dropDueSave()
    noteCompact('hop', `compact and continue failed: ${String(err?.message ?? err).slice(0, 160)}`)
    $.ui.toast(t('cmd.hop.compactError'))
  } finally {
    S.compactPending = null
  }
}

async function compactRun($: any, checked: string | null) {
  const v = await checkedSave($, checked)
  if (v.path === null) {
    $.ui.toast(v.why)
    return
  }
  // The bytes carried are read once, here; an unreadable save stops it all.
  const text = String(await $.fs.read(v.path).catch(() => ''))
  if (text.trim() === '') {
    $.ui.toast(t('cmd.hop.emptySave'))
    return
  }
  if (text.length > SAVE_MAX_CHARS) {
    $.ui.toast(t('cmd.hop.tooLarge', { n: text.length }))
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
    // Continue only on a compaction this session's hook saw done: /compact
    // resolves after its hook, and a resolved command that compacted nothing,
    // or a hold, must not send the line.
    const p = S.compactPending
    if (r?.skip !== undefined || p?.result !== 'done') {
      const why = r?.skip !== undefined ? String(r.skip) : p?.result === 'skip' ? p.why : ''
      // The run log stays English: our own hold carries an English reason.
      const whyLog = p?.result === 'skip' && p.whyLog ? p.whyLog : why
      dropDueSave()
      noteCompact('hop', `compact and continue stopped: ${(whyLog || 'no compaction ran').slice(0, 160)}`)
      $.ui.toast(why ? t('cmd.hop.compactSkippedWhy', { why: why.slice(0, 120) }) : t('cmd.hop.compactSkipped'))
      void writeDiag($).catch(() => undefined)
      return
    }
    await setCache($, c => ({ ...c, lastMainAt: null, firstRead: 0, firstWrite: 0 }))
    await continueHere($, tk, r?.via === 'slash' ? 'compacted via /compact;' : 'compacted chat;')
  }
}

// The compaction hook's verdict for a Compact and continue on its way.
// `log` is the English reason for the run log; `skip` may be in the shown language.
export function compactSettled(r: any, log?: string) {
  const p = S.compactPending
  if (!p) return
  p.result = r?.skip !== undefined ? 'skip' : 'done'
  p.why = r?.skip !== undefined ? String(r.skip) : ''
  p.whyLog = r?.skip !== undefined ? (log ?? p.why) : ''
}

// Nothing due any more: the whole payload goes, so a later compaction can
// never carry these bytes under another file's name.
export function dropDueSave() {
  S.tailFile = null
  S.isReprimeDue = false
  S.isCompactSeed = false
  S.isHopSeed = false
  S.reprimeText = null
  S.reprimeFile = null
}

