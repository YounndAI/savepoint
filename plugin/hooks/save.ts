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

// Saving: the session's own save file, the save prompt, notes, the fork save
// (warm cache, no turn), the cold save (Sonnet or Haiku from the transcript,
// no turn), the save turn (fallback when both fail), auto-save, and the
// compaction helpers.


import { type FailKey, SAVE_FORK_MIN_MS } from './state'
import { duration, ref, t } from './i18n/index'
import type { BankState } from '../types'
import {
  AUTO_BANK_COOLDOWN_MS,
  AUTO_IDLE_MS,
  BANK_MARK,
  BANK_PENDING_MS,
  bankStatus,
  EDITS_MAX,
  baseName,
  CAN_COMPACT_WAIT_MS,
  cacheLeft,
  cleanText,
  ctxShare,
  fileBody,
  fmtTokens,
  hm,
  isBanked,
  needsSave,
  isBankPending,
  normPath,
  saveFolder,
  stampLocal,
} from './core'
import { noteCompact, noteFork, writeDiag } from './diag'
import { refreshMeter, refreshUncommitted, rootsOf } from './edits'
import { redactKeys, transcriptText } from './transcript'
import { readProjectFolder, readSessionFolder } from './folders'
import { reloadIfStale } from './pane'
import { commitSave, gatherFacts, saveContext, saveWriteRefusal, snapshotIfNewDay, updateSessionNote, type SaveCtx } from './vault'
import { factsLines, RULES_CARRIED } from './ledger'
import { DRAFT_SPEC } from './protocol'

export const SHORT_CHAT_CHARS = 30_000 // about 8k tokens of conversation

// Pure: a short chat (a save skips the cache for it).
export function isShortChatOf(msgs: unknown) {
  return Array.isArray(msgs) && msgs.length > 0 && transcriptText(msgs).length < SHORT_CHAT_CHARS
}

// The drawer and Requests hints follow the same short-chat rule as the save.
export async function refreshShortChat($: any) {
  const msgs: any = await $.session.messages().catch(() => null)
  if (msgs !== null) S.isShortChat = isShortChatOf(msgs)
}
import { getBank, getCache, getMeter, getNow, getRepos, S, setBank } from './shared'
import { setFailed, setFlash, setNow, stateChanged } from './model'

export function reprimeName() {
  return S.myReprime ? baseName(S.myReprime) : S.opts.reprimePath
}

// One save file per session: <folder>/<YYYY-MM-DD>-<id8>.md, the date of the
// session's first save target, kept in state so a session keeps one file. A
// setting ending in .md is a fixed file instead.
export async function reprimeTarget($: any) {
  const p = S.opts.reprimePath
  // Read the root every time: a desktop session can start in a spare folder
  // and move to its project after.
  const rootNow = String(await $.session.root().catch(() => '')).replace(/[\\/]+$/, '')
  if (rootNow !== '' && (S.sessionRoot === null || normPath(rootNow) !== normPath(S.sessionRoot))) {
    if (S.sessionRoot !== null) S.myReprime = null
    S.sessionRoot = rootNow
  }
  if (S.myReprime !== null) return S.myReprime
  const root = S.sessionRoot
  const abs = (x: string) => (/^([A-Za-z]:[\\/]|[\\/])/.test(x) || !root ? x : `${root}/${x}`)
  if (S.sessionId8 === null) {
    const id = String(await $.session.id().catch(() => '')).slice(0, 8)
    S.sessionId8 = id !== '' ? id : `p${Date.now().toString(36)}`
  }
  // This session's own folder wins over the settings.
  const own0 = await readSessionFolder($).catch(() => null)
  if (own0 === null && /\.md$/i.test(p)) {
    S.myReprime = abs(p)
    return S.myReprime
  }
  const home = String((await $.env.get('USERPROFILE').catch(() => undefined)) ?? (await $.env.get('HOME').catch(() => undefined)) ?? '')
  // Then this project's own folder, then the settings.
  const proj = own0 === null ? await readProjectFolder($).catch(() => null) : null
  const folder = own0 ?? proj ?? saveFolder(p, root ?? '', home)
  // Saves hold the conversation: keep them out of git unless the person
  // decides otherwise (a .gitignore of "*" inside the folder, written once).
  // Only in savepoint's own .claude/savepoints folders: a folder the person
  // picked may sit in a repo they want tracked.
  if (/[\\/]\.claude[\\/]savepoints$/i.test(folder) && !(await $.fs.exists(`${folder}/.gitignore`).catch(() => true))) {
    await $.fs.write(`${folder}/.gitignore`, '# savepoint: session saves stay out of git. Delete this file to commit them.\n*\n').catch(() => undefined)
  }
  const id8 = S.sessionId8
  const own: any[] = ((await $.fs.list(folder).catch(() => [])) as any[])
    .filter(x => x?.kind === 'file' && new RegExp(`^\\d{4}-\\d{2}-\\d{2}-${id8}\\.md$`, 'i').test(String(x.name)))
    .sort((a, b) => (Number(b.mtimeMs) || 0) - (Number(a.mtimeMs) || 0))
  // The state's file wins only while it is this session's newest on disk: a
  // name kept from before a restart must not shadow the file that exists.
  const b = await getBank($)
  if (typeof b.file === 'string' && normPath(b.file).startsWith(`${normPath(folder)}/`) && baseName(b.file).includes(id8) && (own.length === 0 || baseName(b.file).toLowerCase() === String(own[0].name).toLowerCase())) {
    S.myReprime = b.file
    return b.file
  }
  const d = new Date()
  const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const file = own.length > 0 ? `${folder}/${own[0].name}` : `${folder}/${date}-${S.sessionId8}.md`
  // The save record was lost with the state: the file's own time is the last save.
  const mt = own.length > 0 ? Number(own[0].mtimeMs) || 0 : 0
  if (mt > 0) await setBank($, x => (x.lastBankAt !== null ? x : { ...x, lastBankAt: mt, lastBankPath: file, lastReprimeAt: mt, lastReprimePath: file })).catch(() => undefined)
  await setBank($, x => ({ ...x, file })).catch(() => undefined)
  S.myReprime = file
  return file
}

// The turn fallback writes here, never the living save; code guards the
// draft and promotes it.
export function draftPathOf(path: string) {
  return path.replace(/\.md$/i, '.draft.md')
}

// The context a draft is written from: the current save (ids in place), every active item in full, and Facts as read-only.
export function draftContext(ctx: SaveCtx | null, facts: string[]) {
  return redactKeys([
    ctx && ctx.promptPrev.trim() !== '' ? `The current save, to update (keep what is still true, update what changed, delete what is stale):\n\n${ctx.promptPrev.slice(0, 90_000)}` : 'There is no save yet.',
    ctx && ctx.active !== '' ? ctx.active : '',
    facts.length > 0 ? `Facts savepoint will write itself (read-only context):\n${facts.join('\n')}` : '',
  ].filter(Boolean).join('\n\n'))
}

// The turn save's tool: the model passes the draft body; code guards and
// writes it (commitSave). The Write-a-draft-file route is kept only for a
// session where the tool could not be registered.
export const SAVE_DRAFT_NAME = 'save_draft'
export const SAVE_DRAFT_TOOL = `mcp__savepoint__${SAVE_DRAFT_NAME}`
export const SAVE_DRAFT_SPEC = {
  name: SAVE_DRAFT_NAME,
  isDeferred: false,
  description: 'savepoint: hand over this session\'s save draft. Call it once when savepoint asks for a save, with the whole Markdown body. savepoint checks it (ids, rulings, Dropped), writes the save file and answers with the result. Never write the save file yourself.',
  inputSchema: { type: 'object', properties: { body: { type: 'string', description: 'The whole save draft, Markdown, as the save request describes it.' } }, required: ['body'] },
}
let isDraftToolReady = false
export const setDraftToolReady = (v: boolean) => void (isDraftToolReady = v)
// The save turn's tool result: set when save_draft committed the save.
let turnToolSavedAt: number | null = null
let turnRoute: 'tool' | 'file' = 'file'

// save_draft served: commits the body through commitSave when a save turn is
// waiting for it. A refusal goes back to the model as the tool's error.
// Only inside the save turn it was asked in (S.bankTurnId, matched when the
// turn opened with the save request), and once: a repeat after a success is
// refused.
export async function saveDraftTool($: any, body: unknown, turnId: string | null = null): Promise<{ result: string } | { deny: string }> {
  const b = await getBank($)
  if (b.bankPendingAt === null || S.turnSavePath === null) return { deny: 'No save is waiting, so nothing was written. savepoint asks for a save itself (or the person presses Save).' }
  if (S.bankTurnId === null || (turnId !== null && turnId !== S.bankTurnId)) return { deny: 'save_draft works only in the turn that savepoint asked for the save. Nothing was written.' }
  if (turnToolSavedAt !== null) return { deny: 'This save is already written. Reply with one line: banked.' }
  const text = cleanText(String(body ?? ''))
  if (text.trim().length < 40) return { deny: 'The draft is empty or too short. Call save_draft again with the whole save body.' }
  const r = await commitTurnDraft($, text).catch((err: any) => ({ ok: false as const, why: String(err?.message ?? err).slice(0, 160) }))
  if (!r.ok) return { deny: `savepoint could not write the save: ${r.why}. Fix the draft and call save_draft again.` }
  turnToolSavedAt = Date.now()
  noteCompact('save', 'turn save committed by save_draft')
  return { result: `Saved ${reprimeName()}${r.lines ? `, ${r.lines} lines` : ''}. Reply with one line: banked.` }
}

export function bankToolPrompt(path: string, why: string, ctx: SaveCtx | null = null) {
  return [
    `${BANK_MARK} ${why}`,
    `Call the ${SAVE_DRAFT_TOOL} tool once with this session's save draft as its body. Do not write ${path} or any draft file yourself: savepoint checks the draft and writes the save. If the tool answers with a problem, fix the draft and call it again.`,
    DRAFT_SPEC,
    draftContext(ctx, []),
    'Do not start new work. Do not commit.',
    'After the tool answers, reply with one line: banked.',
  ].filter(Boolean).join('\n')
}

export function bankPrompt(path: string, why: string, ctx: SaveCtx | null = null) {
  return [
    `${BANK_MARK} ${why}`,
    `Write this session's save draft into ${draftPathOf(path)} (create it and its folder if missing). Never write ${path} itself: savepoint checks the draft and writes the save.`,
    DRAFT_SPEC,
    draftContext(ctx, []),
    'Do not start new work. Do not commit.',
    'Reply with one line: banked.',
  ].filter(Boolean).join('\n')
}

// Notes for the save: a sidecar file every save copies word for word.
export function notesPathOf(path: string) {
  return path.replace(/\.md$/i, '.notes.md')
}

export async function readNotes($: any, path: string) {
  const text = await $.fs.read(notesPathOf(path)).catch(() => null)
  return typeof text === 'string' ? text.trim() : ''
}

// Notes are blocks between markers: a note may span lines, is removed exactly
// by its id, and the text between the markers is kept as written. Older
// one-line notes ("- <stamp>: <text>") are read too and take markers on the
// next write.
//   <!-- savepoint:note id=m3k9x2 at=2026-11-22 17:41 -->
//   Before the next save: measure the outer container first.
//   <!-- /savepoint:note -->
export type Note = { id: string; stamp: string; text: string; line: string }

const NOTE_OPEN = /^<!-- savepoint:note id=([A-Za-z0-9_-]+) at=([0-9: -]+?) -->$/
const NOTE_CLOSE = '<!-- /savepoint:note -->'
const NL = String.fromCharCode(10)

// Pure: the notes file as entries, newest first (markers, or legacy lines).
export function parseNotes(text: string): Note[] {
  const out: Note[] = []
  const lines = text.split(/\r?\n/)
  for (let i = 0; i < lines.length; i++) {
    const ln = (lines[i] ?? '').trim()
    const m = NOTE_OPEN.exec(ln)
    if (m) {
      const body: string[] = []
      i++
      while (i < lines.length && (lines[i] ?? '').trim() !== NOTE_CLOSE) body.push(lines[i++] ?? '')
      const id = m[1] ?? ''
      out.push({ id, stamp: (m[2] ?? '').trim(), text: body.join(NL).trim(), line: id })
      continue
    }
    if (ln.startsWith('- ')) {
      const lm = /^- (\d{4}-\d{2}-\d{2} \d{2}:\d{2}): ([\s\S]*)$/.exec(ln)
      const id = `l${out.length}${(lm?.[1] ?? '').replace(/\D/g, '')}`
      out.push(lm ? { id, stamp: lm[1] ?? '', text: lm[2] ?? '', line: id } : { id, stamp: '', text: ln.slice(2), line: id })
    }
  }
  return out
}

// Pure: entries back to the file, newest first.
export function serializeNotes(notes: readonly Note[]) {
  return notes.map(n => `<!-- savepoint:note id=${n.id} at=${n.stamp} -->${NL}${n.text.trim()}${NL}${NOTE_CLOSE}`).join(NL + NL) + (notes.length ? NL : '')
}

// Pure: notes as plain bullets for a save (no markers in the save itself).
export function notesForSave(text: string) {
  return parseNotes(text)
    .map(n => `- ${n.stamp ? `${n.stamp}: ` : ''}${n.text.split(NL).join(`${NL}  `)}`)
    .join(NL)
}

function noteId(now: number) {
  return `${now.toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`
}

async function writeNotes($: any, path: string, notes: readonly Note[]) {
  // The save's own folder guard: never write notes through a link.
  const refusal = await saveWriteRefusal($, path)
  if (refusal !== null) throw new Error(`${refusal}; notes not written`)
  await $.fs.write(notesPathOf(path), serializeNotes(notes))
}

export async function addNote($: any, text: string) {
  const path = await reprimeTarget($)
  const now = Date.now()
  const notes = parseNotes(await readNotes($, path))
  const id = noteId(now)
  await writeNotes($, path, [{ id, stamp: stampLocal(now), text: text.trim(), line: id }, ...notes])
  return notesPathOf(path)
}

export async function listNotes($: any) {
  return parseNotes(await readNotes($, await reprimeTarget($)))
}

// Removes one note by its id; returns it and its place, for Undo.
export async function removeNote($: any, id: string) {
  const path = await reprimeTarget($)
  const notes = parseNotes(await readNotes($, path))
  const at = notes.findIndex(n => n.id === id)
  if (at < 0) return null
  const [gone] = notes.splice(at, 1)
  await writeNotes($, path, notes)
  return gone ? { note: gone, at } : null
}

// Puts a removed note back where it was (Undo).
export async function restoreNote($: any, note: Note, at: number) {
  const path = await reprimeTarget($)
  const notes = parseNotes(await readNotes($, path)).filter(n => n.id !== note.id)
  notes.splice(Math.min(Math.max(0, at), notes.length), 0, note)
  await writeNotes($, path, notes)
}

// Every save this person made, across projects, for All saves. $.store is
// shared by every session; newest first, capped.
export const SAVE_INDEX_KEY = 'save-index'
export const SAVE_INDEX_MAX = 5000

export type IndexRow = { path: string; project: string; title: string; at: number; bytes: number }

export function upsertIndex(rows: readonly IndexRow[], row: IndexRow) {
  return [row, ...rows.filter(r => r.path !== row.path)].slice(0, SAVE_INDEX_MAX)
}

// A save's title is kept whole; the layout wraps or ellipsizes it. The cap
// only bounds stored data.
export const TITLE_MAX = 400

async function indexSave($: any, path: string, body: string, at: number) {
  const prev: any = await $.store.get(SAVE_INDEX_KEY).catch(() => null)
  // Stored data: keep well-formed rows only, so one bad row never stops indexing.
  const rows: IndexRow[] = (Array.isArray(prev) ? prev : []).filter((r: any) => r !== null && typeof r === 'object' && typeof r.path === 'string' && r.path !== '')
  const title = (/^#\s+(.+)$/m.exec(body)?.[1] ?? baseName(path)).trim().slice(0, TITLE_MAX)
  const project = baseName(S.sessionRoot ?? '') || 'outside a project'
  await $.store.set(SAVE_INDEX_KEY, upsertIndex(rows, { path, project, title, at, bytes: body.length })).catch(() => undefined)
}

// Rulings carry-over: only the Rulings section counts, a ruling is known by
// its quote, and one ruling is never listed twice.
const BULLET = /^\s*(?:[-*]|\d+[.)])\s+/

// Pure: the lines of the top "## Rulings" section, fences skipped, as
// [start, end) indexes; end stops at the next ## heading.
function rulingsSpan(lines: readonly string[]) {
  let fence = false
  let start = -1
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]!
    if (/^\s*```/.test(l)) fence = !fence
    if (fence) continue
    if (start < 0 && /^##\s+Rulings\s*$/i.test(l.trim())) start = i
    else if (start >= 0 && /^##\s/.test(l)) return { start, end: i }
  }
  return start < 0 ? null : { start, end: lines.length }
}

// Pure: the bullets under "## Rulings" (each with its wrapped lines).
export function rulingsOf(text: string): string[] {
  const lines = text.split(/\r?\n/)
  const span = rulingsSpan(lines)
  if (!span) return []
  const out: string[] = []
  for (const l of lines.slice(span.start + 1, span.end)) {
    if (BULLET.test(l)) out.push(l.replace(BULLET, '- ').trimEnd())
    else if (out.length > 0 && /^\s+\S/.test(l) && !/^\s*#/.test(l)) out[out.length - 1] += ` ${l.trim()}`
  }
  return out
}

// Pure: a ruling's identity: its first quote, or
// its text without notes in brackets, punctuation, case and spacing.
export function rulingKey(ruling: string) {
  const quote = /"([^"]{3,})"|“([^”]{3,})”/.exec(ruling)
  const raw = quote ? (quote[1] ?? quote[2] ?? '') : ruling.replace(/^- /, '').replace(/\([^)]*\)/g, '')
  return raw.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
}

// Earlier sources for a save: the current file, and on a session's first
// save also the save it continued from.
async function earlierSaves($: any, path: string, id8: string) {
  const prev = String(await $.fs.read(path).catch(() => ''))
  if (prev.trim() !== '') return [prev]
  return hopSources($, id8)
}

// A session's first save: the save it continued from, or the folder it left.
async function hopSources($: any, id8: string) {
  const b = await getBank($).catch(() => null)
  const from = typeof b?.carriedFrom === 'string' ? String(await $.fs.read(b.carriedFrom).catch(() => '')) : ''
  // The living save of the folder this session just left, so a folder switch
  // does not start a fresh save and lose its rulings.
  const moved = S.folderMovedFrom ? String(await $.fs.read(S.folderMovedFrom).catch(() => '')) : ''
  return [moved, from]
}

// Save without a turn: a fork of the main thread's cached context writes the
// file. The fork sees the request as the main thread last sent it, so the
// latest assistant reply is added to the prompt.
// The save's starting point for a prompt; null when the ledger cannot be read.
async function contextFor($: any, path: string) {
  const prevFile = String(await $.fs.read(path).catch(() => ''))
  const earlier = prevFile.trim() !== '' ? [] : await hopSources($, S.sessionId8 ?? '')
  const ctx = await saveContext($, path, prevFile, earlier).catch(() => null)
  const facts = factsLines(await gatherFacts($).catch(() => ({})))
  return { ctx, facts }
}

export async function forkBank($: any, path: string, at: number, isNoCompact = false) {
  const ctxAt = (await getMeter($).catch(() => null))?.ctxTokens ?? null
  const msgs: any = await $.session.messages().catch(() => [])
  const lastReply = Array.isArray(msgs)
    ? redactKeys(cleanText(String([...msgs].reverse().find((m: any) => m?.role === 'assistant' && typeof m.text === 'string' && m.text.trim() !== '')?.text ?? ''))).slice(0, 6_000)
    : ''
  const { ctx, facts } = await contextFor($, path)
  const prompt = [
    `${BANK_MARK} Draft this session's save. Output ONLY the Markdown body, nothing before or after it.`,
    DRAFT_SPEC,
    lastReply !== '' ? `Your latest reply (it may not be in the context above):\n\n${lastReply}` : '',
    draftContext(ctx, facts),
  ].filter(Boolean).join('\n\n')
  const started = Date.now()
  const r: any = await $.model.fork({ prompt }).catch(() => null)
  const body = fileBody(r)
  const readTok = Number(r?.usage?.cache_read_input_tokens ?? 0)
  noteFork({ ok: body.length > 200, read: readTok, write: Number(r?.usage?.cache_creation_input_tokens ?? 0), note: `fork-bank ${Math.round((Date.now() - started) / 1000)}s ${body.length} chars${r?.isAnswered ? '' : ` ${r?.reason ?? 'failed'}`}` })
  if (body.length < 200) return false
  const kept = body
  return writeSaved($, path, at, kept, 'conversation', isNoCompact, ctxAt)
}

// Both background saves end here: write, read back, then count it saved.
// ctxAt: the meter when the chat was read for the draft. A turn that ends
// while the model writes is not in the save, so its tokens stay unsaved.
async function writeSaved($: any, path: string, at: number, body0: string, how: SaveHow, isNoCompact: boolean, ctxAt: number | null) {
  // A save from an earlier day goes to history first; then savepoint's own
  // frontmatter tops the new text.
  // true: saved. 'refused': not saved, Save failed shows; the caller must not
  // fall back to a save turn (same wall) nor go on as if saved. false: try a
  // save turn.
  if (!(await snapshotIfNewDay($, path).catch(() => false))) {
    await refuseSave($, 'history-copy')
    return 'refused' as const
  }
  const prevFile = String(await $.fs.read(path).catch(() => ''))
  const earlier = prevFile.trim() !== '' ? [] : await hopSources($, S.sessionId8 ?? '')
  // Never the raw model text: the guard restores every active item, owns the
  // ids and writes the frontmatter. One save id per save, so the refresh
  // double pass reuses its ids.
  const r = await commitSave($, path, body0, prevFile, earlier, { at, saveId: `s${at}` }).catch(() => null)
  if (r === null || !r.ok) {
    await refuseSave($, 'not-finished')
    return 'refused' as const
  }
  const body = r.text
  await updateSessionNote($, path).catch(() => undefined)
  const done = Date.now()
  S.heldAtMem = null
  S.failed = null
  await setBank($, b => ({ ...b, bankedCtx: ctxAt, bankPendingAt: null, heldAt: null, lastBankAt: at, lastBankPath: path, lastReprimeAt: done, lastReprimePath: path, banks: [...(b.banks ?? []), at].slice(-8), edits: (b.edits ?? []).filter(x => x > at), agentEdits: (b.agentEdits ?? []).filter(x => x > at) }))
  await indexSave($, path, body, done).catch(() => undefined)
  // The open lists (drawer Saves, pane Saves) reload on the next tick.
  S.isSavesStale = true
  // The menu's Save now button confirms in place.
  if (S.flash?.id === 'save') setFlash('save', ref('flash.savedAt', { time: hm(done) }), 'done')
  await stateChanged($)
  $.ui.toast(saveToast(hm(done), body.split('\n').length, howText(how), (r.fin?.log.includes(RULES_CARRIED) ?? false)))
  if (S.opts.bankMode === 'auto-compact' && !isNoCompact) await autoCompact($)
  return true
}

// Who wrote a save, by id; its words come from the catalog (howText).
export type SaveHow = 'conversation' | 'haiku' | 'sonnet' | 'chat'
export function howText(how: SaveHow) {
  switch (how) {
    case 'conversation':
      return t('msg.save.how.conversation')
    case 'haiku':
      return t('msg.save.how.haiku')
    case 'sonnet':
      return t('msg.save.how.sonnet')
    case 'chat':
      return t('msg.save.how.chat')
  }
}

// Pure: the save toast. Time, size and who wrote it (howText); no file name, no jargon.
export function saveToast(at: string, lines: number, how: string, isCarried: boolean) {
  return isCarried ? t('msg.save.toastCarried', { time: at, n: lines, how }) : t('msg.save.toast', { time: at, n: lines, how })
}

// A save that cannot go on: its toast, then the band's Save failed.
async function refuseSave($: any, reason: 'history-copy' | 'not-finished') {
  noteCompact('bank', `refused: ${reason}`)
  await setBank($, b => ({ ...b, bankPendingAt: null }))
  $.ui.toast(failToast(reason))
  await setFailed($, reason)
}

// The toast a failed save shows, by its id.
function failToast(reason: Extract<FailKey, 'history-copy' | 'not-finished' | 'no-start' | 'nothing-handed' | 'not-stored' | 'could-not-finish'>) {
  switch (reason) {
    case 'history-copy':
      return t('band.failToast.historyCopy')
    case 'not-finished':
      return t('band.failToast.notFinished')
    case 'no-start':
      return t('band.failToast.noStart')
    case 'nothing-handed':
      return t('band.failToast.nothingHanded')
    case 'not-stored':
      return t('band.failToast.notStored')
    case 'could-not-finish':
      return t('band.failToast.couldNotFinish')
  }
}

// Cold cache: a fork would re-cache the whole chat at full price, so a
// cheaper model writes the save from the transcript instead, outside the
// chat (no turn). The person's messages go in whole.
export async function coldBank($: any, path: string, at: number) {
  const ctxAt = (await getMeter($).catch(() => null))?.ctxTokens ?? null
  const msgs: any = await $.session.messages().catch(() => [])
  if (!Array.isArray(msgs) || msgs.length === 0) return false
  const { ctx, facts } = await contextFor($, path)
  const model = S.opts.saveModel
  const started = Date.now()
  const r: any = await $.model
    .complete({
      model,
      system: 'You read a conversation between a person and Claude Code, an AI agent, and draft the save a fresh agent will resume from. You did not take part in it; write only what the conversation shows, and mark anything you infer as (inferred).',
      prompt: [
        `<conversation>\n${cleanText(transcriptText(msgs))}\n</conversation>`,
        `${BANK_MARK} Draft this session's save. Output ONLY the Markdown body, nothing before or after it.`,
        DRAFT_SPEC,
        'Rulings: quote the person\'s own words exactly as they appear under "## You" above.',
        draftContext(ctx, facts),
      ].filter(Boolean).join('\n\n'),
      maxTokens: 8_000,
      timeoutMs: 180_000,
    })
    .catch(() => null)
  const body = fileBody(r)
  const u = r?.usage ?? {}
  noteFork({ ok: body.length > 200, read: Number(u.cache_read_input_tokens ?? 0), write: Number(u.cache_creation_input_tokens ?? 0), note: `cold-bank ${model} ${Number(u.input_tokens ?? 0)} in ${Number(u.output_tokens ?? 0)} out ${Math.round((Date.now() - started) / 1000)}s ${body.length} chars${r?.isAnswered ? '' : ` ${r?.reason ?? 'failed'}`}` })
  if (body.length < 200) return false
  const kept = body
  return writeSaved($, path, at, kept, model === 'haiku' ? 'haiku' : 'sonnet', false, ctxAt)
}

// /save and the band's Save are the person's own request, so they go in as
// their words. Auto-save stays framed as the plugin's message.
export async function promptBank($: any, path: string, why: string, isPerson: boolean, at: number) {
  S.bankTurnId = null
  // The file before Claude rewrites it: its rulings, Dropped entries,
  // created time and tags carry over in code once the turn ends.
  if (!(await snapshotIfNewDay($, path).catch(() => false))) {
    await refuseSave($, 'history-copy')
    return
  }
  S.preSaveText = String(await $.fs.read(path).catch(() => ''))
  S.turnSavePath = path
  await setBank($, b => ({ ...b, bankPendingAt: at }))
  await stateChanged($)
  const { ctx } = await contextFor($, path)
  turnToolSavedAt = null
  turnRoute = isDraftToolReady ? 'tool' : 'file'
  const ask = turnRoute === 'tool' ? bankToolPrompt : bankPrompt
  const text = isPerson ? ask(path, why, ctx) : ask(path, `${why} The user turned on auto-save (savepoint bankMode ${S.opts.bankMode} in /config).`, ctx)
  // A resolved { drop } is a refusal too, or the band says Saving until the
  // pending window runs out.
  const r: any = await $.prompt.submit(isPerson ? { text, asUser: true } : { text }).catch(() => ({ drop: true }))
  if (r && typeof r === 'object' && 'drop' in r && r.drop) {
    S.turnSavePath = null
    await setBank($, b => ({ ...b, bankPendingAt: null }))
    $.ui.toast(failToast('no-start'))
    await setFailed($, 'no-start')
  }
}

// One save at a time. While the cache is warm the fork runs outside the
// serial queue (it can take tens of seconds); a failed fork falls back to the
// save turn.
export async function submitBank($: any, why: string, isPerson: boolean) {
  const at = Date.now()
  // Never mid-turn, whoever calls: a person's press waits for
  // the turn to end like a band press; an automatic one just stops.
  const now0 = await getNow($)
  if (now0.turnStartedAt !== null || now0.waitingSince !== null) {
    noteCompact('bank', 'held: Claude is working')
    if (isPerson) {
      S.queuedAction = 'save'
      $.ui.toast(t('msg.save.queued'))
      void stateChanged($).catch(() => undefined)
    }
    return
  }
  const bank = await getBank($)
  if (S.isForking || isBankPending(bank, at)) {
    noteCompact('bank', `refused: ${S.isForking ? 'a fork is running' : `pending since ${new Date(bank.bankPendingAt ?? 0).toISOString()}`}`)
    void writeDiag($).catch(() => undefined)
    $.ui.toast(t('msg.save.running'))
    return
  }
  // The band says Saving at once; the checks below can take seconds and the
  // press would feel dead.
  S.isForking = true
  void stateChanged($).catch(() => undefined)
  let path: string
  let isModel: boolean
  try {
    path = await reprimeTarget($)
    if (!isPerson) await setBank($, b => ({ ...b, lastAutoBankAt: at }))
    const left = cacheLeft(await getCache($), at)
    const isCold = left === null || left < SAVE_FORK_MIN_MS
    // A short chat: the fork would re-read the whole cached prefix (~115k
    // tokens even for a 3-message chat) to write a few lines; the save model
    // reads only the conversation, which is quicker and cheaper.
    const msgs: any = await $.session.messages().catch(() => [])
    const isShort = isShortChatOf(msgs)
    S.isShortChat = isShort
    isModel = isCold || isShort
    noteCompact('bank', `${isCold ? `cache cold: ${S.opts.saveModel} save` : isShort ? `short chat: ${S.opts.saveModel} save` : 'fork from cache'} (prep ${Date.now() - at} ms)`)
    void writeDiag($).catch(() => undefined)
    S.isModelSave = isModel
    S.modelSaveWhy = isCold ? 'cold' : isShort ? 'short' : null
    await setBank($, b => ({ ...b, bankPendingAt: at }))
    await stateChanged($)
    $.ui.toast(isCold ? t('msg.save.startCold') : isShort ? t('msg.save.startShort') : t('msg.save.startFork'))
  } catch (err) {
    S.isForking = false
    S.isModelSave = false
    await stateChanged($).catch(() => undefined)
    throw err
  }
  void (async () => {
    try {
      const r = await (isModel ? coldBank($, path, at) : forkBank($, path, at)).catch(() => false as const)
      if (r === false) {
        await setBank($, b => ({ ...b, bankPendingAt: null }))
        // An automatic save's fallback turn goes in only if the person has
        // not come back while the background attempt ran.
        if (!isPerson && !(await isStillAway($, at))) {
          noteCompact('bank', 'fallback dropped: the person came back')
          return
        }
        await promptBank($, path, why, isPerson, Date.now())
      }
    } finally {
      S.isForking = false
      S.isModelSave = false
      // The save redrew while still flagged as running; redraw now, or the
      // band says Saving until the next 15 s tick.
      await stateChanged($).catch(() => undefined)
      // The open save lists reload as soon as the save lands.
      await reloadIfStale($).catch(() => undefined)
    }
  })()
}

// The automatic-save guards again, for a step that runs later: no turn,
// no typing and no new turn since `since`, and an empty prompt box.
export async function isStillAway($: any, since: number) {
  const now = await getNow($).catch(() => null)
  if (!now || now.turnStartedAt !== null || now.waitingSince !== null) return false
  if (now.idleSince === null || now.idleSince > since) return false
  if (S.lastTypedAt >= since) return false
  const box = await $.prompt.read().catch(() => null)
  return !!box && box.text === ''
}

// Auto-save: idle for a while (the desktop reads an empty prompt box, so idle
// time is the real guard), unsaved, past the threshold, not paused, not too
// soon again.
export async function maybeAutoBank($: any) {
  if (S.opts.bankMode !== 'auto' && S.opts.bankMode !== 'auto-compact') return
  if (S.autoPausedUntilBelow) return
  const [meter, now, bank] = await Promise.all([getMeter($), getNow($), getBank($)])
  const at = Date.now()
  const share = ctxShare(meter) ?? 0
  if (share < S.opts.autoBankAt || !needsSave(bank, meter?.ctxTokens ?? 0) || isBankPending(bank, at)) return
  if (now.turnStartedAt !== null || now.waitingSince !== null) return
  if (now.idleSince === null || at - now.idleSince < AUTO_IDLE_MS) return
  if (at - S.lastTypedAt < AUTO_IDLE_MS) return
  if (typeof bank.lastAutoBankAt === 'number' && at - bank.lastAutoBankAt < AUTO_BANK_COOLDOWN_MS) return
  const box = await $.prompt.read().catch(() => null)
  if (!box || box.text !== '') return
  await submitBank($, `Auto-save: context at ${share}% of the compact point.`, false)
}

// After a compaction, if context is still past the auto-save line, pause the
// auto loop until it drops below; otherwise save, compact, save would repeat.
export async function checkAfterCompact($: any) {
  await refreshMeter($, true)
  const meter = await getMeter($)
  const share = ctxShare(meter) ?? 0
  S.autoPausedUntilBelow = S.opts.bankMode.startsWith('auto') && share >= S.opts.autoBankAt
  if (S.autoPausedUntilBelow) $.ui.toast(t('msg.save.autoPaused'))
}

export async function matchBankTurn($: any, turnId: string, text: string) {
  const b = await getBank($)
  if (b.bankPendingAt === null) return
  if (Date.now() - b.bankPendingAt > BANK_PENDING_MS) {
    S.bankTurnId = null
    await setBank($, x => ({ ...x, bankPendingAt: null }))
    return
  }
  if (S.bankTurnId === null && text.includes(BANK_MARK)) S.bankTurnId = turnId
}

// The save turn ended. It only counts if the save file was actually written
// during it (recordEdit stamps lastReprimeAt on that write).
export async function settleBank($: any, turnId: string, isAborted: boolean) {
  if (S.bankTurnId === null || turnId !== S.bankTurnId) return
  S.bankTurnId = null
  const b = await getBank($)
  const pendingAt = b.bankPendingAt
  // Tool route: save_draft already committed the save, or it did not.
  if (turnRoute === 'tool') {
    const isSaved = turnToolSavedAt !== null
    turnToolSavedAt = null
    await setBank($, x => ({ ...x, bankPendingAt: null }))
    S.preSaveText = null
    S.turnSavePath = null
    await stateChanged($)
    if (!isSaved) {
      if (isAborted) return
      $.ui.toast(failToast('nothing-handed'))
      await setFailed($, 'nothing-handed')
      return
    }
    S.isSavesStale = true
    S.heldAtMem = null
    S.failed = null
    if (S.opts.bankMode === 'auto-compact' && !isAborted) await autoCompact($)
    return
  }
  // Fallback route (no tool this session): the turn writes the draft file.
  const draft = draftPathOf(S.turnSavePath ?? (await reprimeTarget($)))
  const st: any = await $.fs.stat(draft).catch(() => null)
  const isWritten = typeof pendingAt === 'number' && st !== null && (Number(st.mtimeMs) || 0) > pendingAt && String(await $.fs.read(draft).catch(() => '')).trim() !== ''
  await setBank($, x => ({ ...x, bankPendingAt: null }))
  await stateChanged($)
  if (!isWritten) {
    if (isAborted) return
    $.ui.toast(failToast('not-stored'))
    await setFailed($, 'not-stored')
    return
  }
  // The model wrote the raw file: finish it even when the turn was stopped
  // after the write, and never compact over a save that did not finish.
  const isFinished = await finishTurnSave($).catch(() => false)
  if (isFinished) {
    S.preSaveText = null
    S.turnSavePath = null
    // Empty the promoted draft so a later turn can never take it again.
    const isCleared = await $.fs.write(draft, '').then(() => true).catch(() => false)
    if (!isCleared) {
      noteCompact('save', 'the used draft could not be emptied')
      $.ui.toast(t('msg.save.draftNotEmptied'))
    }
  } else {
    // The raw file the model wrote does not count as a save: the edit hook
    // stamped it saved; undo that, so compaction and handoff never restore
    // it and the band says Unsaved.
    const now = Date.now()
    await setBank($, b => ({ ...b, lastReprimeAt: null, lastReprimePath: null, edits: [...(b.edits ?? []), now].slice(-(EDITS_MAX + 1)), lastEditAt: now }))
    $.ui.toast(failToast('could-not-finish'))
    await setFailed($, 'could-not-finish')
    return
  }
  S.isSavesStale = true
  S.heldAtMem = null
  S.failed = null
  if (S.opts.bankMode === 'auto-compact' && !isAborted) {
    await autoCompact($)
  }
}

// A save Claude wrote in a turn gets what a background save gets: the
// earlier rulings and Dropped entries back, savepoint's frontmatter, the
// session note. The save time moves to the rewrite.
async function finishTurnSave($: any): Promise<boolean> {
  // The file the turn was told to write, not a target resolved again now.
  const path = S.turnSavePath ?? (await reprimeTarget($))
  const text = String(await $.fs.read(draftPathOf(path)).catch(() => ''))
  if (text.trim() === '') return false
  return (await commitTurnDraft($, text).catch(() => ({ ok: false }))).ok
}

// One turn draft through the one save path: guard, ids, ledger, write, then
// the bank record and the session note. Used by save_draft and the fallback.
async function commitTurnDraft($: any, text: string): Promise<{ ok: true; lines: number } | { ok: false; why: string }> {
  const path = S.turnSavePath ?? (await reprimeTarget($))
  // The living save as it is (the turn writes only the draft).
  const prev = String(await $.fs.read(path).catch(() => S.preSaveText ?? ''))
  const earlier = prev.trim() !== '' ? [] : await hopSources($, S.sessionId8 ?? '')
  const at = Date.now()
  const r = await commitSave($, path, text, prev, earlier, { at, saveId: `s${at}` }).catch(() => null)
  if (r === null || !r.ok) return { ok: false, why: 'the save check refused it or the file could not be written' }
  const st: any = await $.fs.stat(path).catch(() => null)
  const mt = Number(st?.mtimeMs) || Date.now()
  const ctxAt = (await getMeter($).catch(() => null))?.ctxTokens ?? null
  await setBank($, b => ({ ...b, bankedCtx: ctxAt, lastBankAt: mt, lastBankPath: path, lastReprimeAt: mt, lastReprimePath: path, edits: [], agentEdits: [] }))
  await updateSessionNote($, path).catch(() => undefined)
  const lines = String(r.text ?? '').split('\n').length
  // The one toast for a save made in this chat.
  $.ui.toast(saveToast(hm(mt), lines, howText('chat'), (r.fin?.log.includes(RULES_CARRIED) ?? false)))
  return { ok: true, lines }
}

// Auto-compact after a save takes the same route as every other compaction:
// the desktop refuses $.session.compact, so /compact goes through
// $.command.run there.
async function autoCompact($: any) {
  const r: any = await compactOrSlash($, undefined).catch((e: any) => ({ skip: String(e?.message ?? e) }))
  if (r?.skip !== undefined) $.ui.toast(t('msg.save.noAutoCompact'))
}

export function compactInstructions(path: string) {
  return `Keep the latest decisions, open threads and next steps. The re-primer at ${path} is re-injected after this compaction, so do not restate it at length.`
}

// The /can-compact save row: one whole sentence per status; the unsaved
// forms end with the command to run.
export function canBankText(bank: BankState, at: number) {
  const st = bankStatus(bank, at)
  if (st === 'pending') {
    const age = duration(at - (bank.bankPendingAt ?? at))
    return isBanked(bank) ? t('msg.can.bank.pending', { age }) : t('msg.can.bank.pendingUnsaved', { age })
  }
  if (st === 'none') return t('msg.can.bank.none')
  if (st === 'saved') return t('msg.can.bank.saved', { age: duration(at - (bank.lastBankAt ?? at)) })
  return t('msg.can.bank.unsaved', { age: duration(at - (bank.lastEditAt ?? at)) })
}

export async function canCompactText($: any) {
  // Fresh repo state, but never more than a few seconds of waiting.
  await Promise.race([refreshUncommitted($, true).catch(() => undefined), $.clock.sleep(CAN_COMPACT_WAIT_MS).catch(() => undefined)])
  const [meter, now, bank, repos] = await Promise.all([getMeter($), getNow($), getBank($), getRepos($)])
  const at = Date.now()
  const share = ctxShare(meter)
  const roots = rootsOf(repos)
  const dirty = Number(repos.dirty) || 0
  // Same rule as the band's verdict: a repo whose check failed is not clean.
  const unchecked = Number(repos.unchecked) || 0
  const rows: [boolean, string, string][] = [
    [isBanked(bank), t('msg.can.row.save'), canBankText(bank, at)],
    [now.turnStartedAt === null, t('msg.can.row.turn'), now.turnStartedAt === null ? t('msg.can.idle') : t('msg.can.running')],
    [
      dirty === 0 && unchecked === 0,
      t('msg.can.row.repos'),
      roots.length === 0
        ? t('msg.can.noRepos')
        : unchecked > 0
          ? dirty > 0
            ? roots.length === 1
              ? t('msg.can.uncheckedDirty.oneRepo', { unchecked, n: roots.length, dirty })
              : t('msg.can.uncheckedDirty.repos', { unchecked, n: roots.length, dirty })
            : unchecked === 1
              ? t('msg.can.unchecked.one', { unchecked, n: roots.length })
              : t('msg.can.unchecked.many', { unchecked, n: roots.length })
          : dirty === 0
            ? t('msg.can.clean')
            : roots.length === 1
              ? t('msg.can.dirty.oneRepo', { dirty, n: roots.length })
              : t('msg.can.dirty.repos', { dirty, n: roots.length }),
    ],
  ]
  const blockers = rows.filter(r => !r[0])
  // The 'ok' / 'no' / '--' column marks are symbols, not words; the row
  // names keep the English comma list (a fixed column, not a sentence).
  const lines = [
    blockers.length === 0 ? t('msg.can.safe') : t('msg.can.notYet', { list: blockers.map(r => r[1]).join(', ') }),
    ...alignRows([
      ...rows.map(([pass, name, text]): [string, string, string] => [pass ? t('msg.can.mark.ok') : t('msg.can.mark.no'), name, text]),
      ['--', t('msg.can.row.context'), share === null ? t('msg.can.unknown') : meter?.compactAt ? t('msg.can.share', { share }) : t('msg.can.shareBare', { share })],
      ['--', t('msg.can.row.reprime'), S.opts.bankMode === 'off' ? t('msg.can.off') : t('msg.can.reprime', { name: reprimeName() })],
    ]),
  ]
  return lines.join('\n')
}

// Pure: mark, label and text rows in two padded columns, each as wide as its
// longest shown entry (at least English's 3 and 8), so longer localized
// marks and labels keep the rows aligned.
export function alignRows(rows: [string, string, string][]): string[] {
  const len = (s: string) => [...s].length
  const markW = Math.max(3, ...rows.map(r => len(r[0])))
  const nameW = Math.max(8, ...rows.map(r => len(r[1])))
  const pad = (s: string, n: number) => s + ' '.repeat(Math.max(0, n - len(s)))
  return rows.map(([mark, name, text]) => `${pad(mark, markW)}  ${pad(name, nameW)} ${text}`)
}

// The plugin compaction, or /compact sent as the person's own message when
// the plugin call is refused (seen on desktop). Resolves the engine's result,
// { via: 'slash' } for the fallback, or { skip } when neither started.
export async function compactOrSlash($: any, instructions: string | undefined) {
  try {
    const r: any = await $.session.compact(instructions ? { instructions } : undefined)
    noteCompact('plugin', r?.skip !== undefined ? `skip: ${String(r.skip).slice(0, 160)}` : 'done')
    void writeDiag($).catch(() => undefined)
    return r
  } catch (err: any) {
    const why = String(err?.message ?? err).slice(0, 160)
    noteCompact('plugin', `rejected: ${why}`)
    // The desktop runs Claude Code as an SDK session, where compaction runs
    // inside a turn: the engine says to run /compact with $.command.run, not
    // as a submitted prompt. The reason given is this route's own.
    const slashWhy = await $.command
      .run({ command: 'compact', args: instructions ?? '' })
      .then(() => null)
      .catch((e2: any) => String(e2?.message ?? e2))
    noteCompact('slash', slashWhy === null ? '/compact ran' : `rejected: ${slashWhy.slice(0, 160)}`)
    void writeDiag($).catch(() => undefined)
    return slashWhy === null ? { via: 'slash' } : { skip: slashWhy }
  }
}
