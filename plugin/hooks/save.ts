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
import { commitSave, withSaveFolder, writeStaged, gatherFacts, saveContext, saveWriteRefusal, snapshotIfNewDay, updateSessionNote, type SaveCtx } from './vault'
import { factsLines, RULES_CARRIED } from './ledger'
import { currentMark, readMarked, stampSave, type TurnMark } from './handoff'
import { DRAFT_SPEC } from './protocol'

export const SHORT_CHAT_CHARS = 30_000

export function isShortChatOf(msgs: unknown) {
  return Array.isArray(msgs) && msgs.length > 0 && transcriptText(msgs).length < SHORT_CHAT_CHARS
}

export async function refreshShortChat($: any) {
  const msgs: any = await $.session.messages().catch(() => null)
  if (msgs !== null) S.isShortChat = isShortChatOf(msgs)
}
import { getBank, getCache, getMeter, getNow, getRepos, S, setBank } from './shared'
import { setFailed, setFlash, setNow, stateChanged } from './model'

export function reprimeName() {
  return S.myReprime ? baseName(S.myReprime) : S.opts.reprimePath
}

export async function reprimeTarget($: any) {
  const p = S.opts.reprimePath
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
  const own0 = await readSessionFolder($).catch(() => null)
  if (own0 === null && /\.md$/i.test(p)) {
    S.myReprime = abs(p)
    return S.myReprime
  }
  const home = String((await $.env.get('USERPROFILE').catch(() => undefined)) ?? (await $.env.get('HOME').catch(() => undefined)) ?? '')
  const proj = own0 === null ? await readProjectFolder($).catch(() => null) : null
  const folder = own0 ?? proj ?? saveFolder(p, root ?? '', home)
  if (/[\\/]\.claude[\\/]savepoints$/i.test(folder) && !(await $.fs.exists(`${folder}/.gitignore`).catch(() => true))) {
    await $.fs.write(`${folder}/.gitignore`, '# savepoint: session saves stay out of git. Delete this file to commit them.\n*\n').catch(() => undefined)
  }
  const id8 = S.sessionId8
  const own: any[] = ((await $.fs.list(folder).catch(() => [])) as any[])
    .filter(x => x?.kind === 'file' && new RegExp(`^\\d{4}-\\d{2}-\\d{2}-${id8}\\.md$`, 'i').test(String(x.name)))
    .sort((a, b) => (Number(b.mtimeMs) || 0) - (Number(a.mtimeMs) || 0))
  const b = await getBank($)
  if (typeof b.file === 'string' && normPath(b.file).startsWith(`${normPath(folder)}/`) && baseName(b.file).includes(id8) && (own.length === 0 || baseName(b.file).toLowerCase() === String(own[0].name).toLowerCase())) {
    S.myReprime = b.file
    return b.file
  }
  const d = new Date()
  const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const file = own.length > 0 ? `${folder}/${own[0].name}` : `${folder}/${date}-${S.sessionId8}.md`
  const mt = own.length > 0 ? Number(own[0].mtimeMs) || 0 : 0
  if (mt > 0) await setBank($, x => (x.lastBankAt !== null ? x : { ...x, lastBankAt: mt, lastBankPath: file, lastReprimeAt: mt, lastReprimePath: file })).catch(() => undefined)
  await setBank($, x => ({ ...x, file })).catch(() => undefined)
  S.myReprime = file
  return file
}

export function draftPathOf(path: string) {
  return path.replace(/\.md$/i, '.draft.md')
}

export function draftContext(ctx: SaveCtx | null, facts: string[]) {
  return redactKeys([
    ctx && ctx.promptPrev.trim() !== '' ? `The current save, to update (keep what is still true, update what changed, delete what is stale):\n\n${ctx.promptPrev.slice(0, 90_000)}` : 'There is no save yet.',
    ctx && ctx.active !== '' ? ctx.active : '',
    facts.length > 0 ? `Facts savepoint will write itself (read-only context):\n${facts.join('\n')}` : '',
  ].filter(Boolean).join('\n\n'))
}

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
let turnToolSavedAt: number | null = null
let turnRoute: 'tool' | 'file' = 'file'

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

export function notesPathOf(path: string) {
  return path.replace(/\.md$/i, '.notes.md')
}

export async function readNotes($: any, path: string) {
  const text = await $.fs.read(notesPathOf(path)).catch(() => null)
  return typeof text === 'string' ? text.trim() : ''
}

async function readNotesForWrite($: any, path: string) {
  const text = await $.fs.read(notesPathOf(path)).catch(() => null)
  if (typeof text === 'string') return text.trim()
  if (await $.fs.exists(notesPathOf(path)).catch(() => true)) throw new Error('the notes file could not be read; notes not changed')
  return ''
}

export type Note = { id: string; stamp: string; text: string; line: string }

const NOTE_OPEN = /^<!-- savepoint:note id=([A-Za-z0-9_-]+) at=([0-9: -]+?) -->$/
const NOTE_CLOSE = '<!-- /savepoint:note -->'
const NL = String.fromCharCode(10)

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

export function serializeNotes(notes: readonly Note[]) {
  return notes.map(n => `<!-- savepoint:note id=${n.id} at=${n.stamp} -->${NL}${n.text.trim()}${NL}${NOTE_CLOSE}`).join(NL + NL) + (notes.length ? NL : '')
}

export function notesForSave(text: string) {
  return parseNotes(text)
    .map(n => `- ${n.stamp ? `${n.stamp}: ` : ''}${n.text.split(NL).join(`${NL}  `)}`)
    .join(NL)
}

function noteId(now: number) {
  return `${now.toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`
}

async function writeNotes($: any, path: string, notes: readonly Note[]) {
  const refusal = await saveWriteRefusal($, path)
  if (refusal !== null) throw new Error(`${refusal}; notes not written`)
  await writeStaged($, notesPathOf(path), serializeNotes(notes))
}

export async function addNote($: any, text: string) {
  const path = await reprimeTarget($)
  return withSaveFolder($, path, async () => {
    const now = Date.now()
    const notes = parseNotes(await readNotesForWrite($, path))
    const id = noteId(now)
    await writeNotes($, path, [{ id, stamp: stampLocal(now), text: text.trim(), line: id }, ...notes])
    return notesPathOf(path)
  })
}

export async function listNotes($: any) {
  return parseNotes(await readNotes($, await reprimeTarget($)))
}

export async function removeNote($: any, id: string) {
  const path = await reprimeTarget($)
  return withSaveFolder($, path, async () => {
    const notes = parseNotes(await readNotesForWrite($, path))
    const at = notes.findIndex(n => n.id === id)
    if (at < 0) return null
    const [gone] = notes.splice(at, 1)
    await writeNotes($, path, notes)
    return gone ? { note: gone, at } : null
  })
}

export async function restoreNote($: any, note: Note, at: number) {
  const path = await reprimeTarget($)
  await withSaveFolder($, path, async () => {
    const notes = parseNotes(await readNotesForWrite($, path)).filter(n => n.id !== note.id)
    notes.splice(Math.min(Math.max(0, at), notes.length), 0, note)
    await writeNotes($, path, notes)
  })
}

export const SAVE_INDEX_KEY = 'save-index'
export const SAVE_INDEX_MAX = 5000

export type IndexRow = { path: string; project: string; title: string; at: number; bytes: number }

export function upsertIndex(rows: readonly IndexRow[], row: IndexRow) {
  return [row, ...rows.filter(r => r.path !== row.path)].slice(0, SAVE_INDEX_MAX)
}

export const TITLE_MAX = 400

async function indexSave($: any, path: string, body: string, at: number) {
  const prev: any = await $.store.get(SAVE_INDEX_KEY).catch(() => null)
  const rows: IndexRow[] = (Array.isArray(prev) ? prev : []).filter((r: any) => r !== null && typeof r === 'object' && typeof r.path === 'string' && r.path !== '')
  const title = (/^#\s+(.+)$/m.exec(body)?.[1] ?? baseName(path)).trim().slice(0, TITLE_MAX)
  const project = baseName(S.sessionRoot ?? '') || 'outside a project'
  await $.store.set(SAVE_INDEX_KEY, upsertIndex(rows, { path, project, title, at, bytes: body.length })).catch(() => undefined)
}

const BULLET = /^\s*(?:[-*]|\d+[.)])\s+/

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

export function rulingKey(ruling: string) {
  const quote = /"([^"]{3,})"|“([^”]{3,})”/.exec(ruling)
  const raw = quote ? (quote[1] ?? quote[2] ?? '') : ruling.replace(/^- /, '').replace(/\([^)]*\)/g, '')
  return raw.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
}

async function earlierSaves($: any, path: string, id8: string) {
  const prev = String(await $.fs.read(path).catch(() => ''))
  if (prev.trim() !== '') return [prev]
  return hopSources($, id8)
}

async function hopSources($: any, id8: string) {
  const b = await getBank($).catch(() => null)
  const from = typeof b?.carriedFrom === 'string' ? String(await $.fs.read(b.carriedFrom).catch(() => '')) : ''
  const moved = S.folderMovedFrom ? String(await $.fs.read(S.folderMovedFrom).catch(() => '')) : ''
  return [moved, from]
}

async function contextFor($: any, path: string) {
  const prevFile = String(await $.fs.read(path).catch(() => ''))
  const earlier = prevFile.trim() !== '' ? [] : await hopSources($, S.sessionId8 ?? '')
  const ctx = await saveContext($, path, prevFile, earlier).catch(() => null)
  const facts = factsLines(await gatherFacts($).catch(() => ({})))
  return { ctx, facts }
}

export async function forkBank($: any, path: string, at: number, isNoCompact = false) {
  const ctxAt = (await getMeter($).catch(() => null))?.ctxTokens ?? null
  const read = await readMarked($)
  const msgs: any = read.msgs ?? []
  const mark = read.mark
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
  return writeSaved($, path, at, kept, 'conversation', isNoCompact, ctxAt, mark)
}

async function writeSaved($: any, path: string, at: number, body0: string, how: SaveHow, isNoCompact: boolean, ctxAt: number | null, mark: TurnMark | null) {
  if (!(await snapshotIfNewDay($, path).catch(() => false))) {
    await refuseSave($, 'history-copy')
    return 'refused' as const
  }
  const prevFile = String(await $.fs.read(path).catch(() => ''))
  const earlier = prevFile.trim() !== '' ? [] : await hopSources($, S.sessionId8 ?? '')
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
  await stampSave($, path, { turns: mark }).catch(() => undefined)
  await indexSave($, path, body, done).catch(() => undefined)
  S.isSavesStale = true
  if (S.flash?.id === 'save') setFlash('save', ref('flash.savedAt', { time: hm(done) }), 'done')
  await stateChanged($)
  $.ui.toast(saveToast(hm(done), body.split('\n').length, howText(how), (r.fin?.log.includes(RULES_CARRIED) ?? false)))
  if (S.opts.bankMode === 'auto-compact' && !isNoCompact) await autoCompact($)
  return true
}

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

export function saveToast(at: string, lines: number, how: string, isCarried: boolean) {
  return isCarried ? t('msg.save.toastCarried', { time: at, n: lines, how }) : t('msg.save.toast', { time: at, n: lines, how })
}

async function refuseSave($: any, reason: 'history-copy' | 'not-finished') {
  noteCompact('bank', `refused: ${reason}`)
  await setBank($, b => ({ ...b, bankPendingAt: null }))
  $.ui.toast(failToast(reason))
  await setFailed($, reason)
}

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

export async function coldBank($: any, path: string, at: number) {
  const ctxAt = (await getMeter($).catch(() => null))?.ctxTokens ?? null
  const read = await readMarked($)
  const msgs: any = read.msgs ?? []
  const mark = read.mark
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
  return writeSaved($, path, at, kept, model === 'haiku' ? 'haiku' : 'sonnet', false, ctxAt, mark)
}

export async function promptBank($: any, path: string, why: string, isPerson: boolean, at: number) {
  S.bankTurnId = null
  draftMark = await currentMark($)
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
  const r: any = await $.prompt.submit(isPerson ? { text, asUser: true } : { text }).catch(() => ({ drop: true }))
  if (r && typeof r === 'object' && 'drop' in r && r.drop) {
    S.turnSavePath = null
    await setBank($, b => ({ ...b, bankPendingAt: null }))
    $.ui.toast(failToast('no-start'))
    await setFailed($, 'no-start')
  }
}

export async function submitBank($: any, why: string, isPerson: boolean) {
  const at = Date.now()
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
  S.isForking = true
  void stateChanged($).catch(() => undefined)
  let path: string
  let isModel: boolean
  try {
    path = await reprimeTarget($)
    if (!isPerson) await setBank($, b => ({ ...b, lastAutoBankAt: at }))
    const left = cacheLeft(await getCache($), at)
    const isCold = left === null || left < SAVE_FORK_MIN_MS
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
        if (!isPerson && !(await isStillAway($, at))) {
          noteCompact('bank', 'fallback dropped: the person came back')
          return
        }
        await promptBank($, path, why, isPerson, Date.now())
      }
    } finally {
      S.isForking = false
      S.isModelSave = false
      await stateChanged($).catch(() => undefined)
      await reloadIfStale($).catch(() => undefined)
    }
  })()
}

export async function isStillAway($: any, since: number) {
  const now = await getNow($).catch(() => null)
  if (!now || now.turnStartedAt !== null || now.waitingSince !== null) return false
  if (now.idleSince === null || now.idleSince > since) return false
  if (S.lastTypedAt >= since) return false
  const box = await $.prompt.read().catch(() => null)
  return !!box && box.text === ''
}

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

export async function settleBank($: any, turnId: string, isAborted: boolean) {
  if (S.bankTurnId === null || turnId !== S.bankTurnId) return
  S.bankTurnId = null
  const b = await getBank($)
  const pendingAt = b.bankPendingAt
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
  const isFinished = await finishTurnSave($).catch(() => false)
  if (isFinished) {
    S.preSaveText = null
    S.turnSavePath = null
    const isCleared = await $.fs.write(draft, '').then(() => true).catch(() => false)
    if (!isCleared) {
      noteCompact('save', 'the used draft could not be emptied')
      $.ui.toast(t('msg.save.draftNotEmptied'))
    }
  } else {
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

async function finishTurnSave($: any): Promise<boolean> {
  const path = S.turnSavePath ?? (await reprimeTarget($))
  const text = String(await $.fs.read(draftPathOf(path)).catch(() => ''))
  if (text.trim() === '') return false
  return (await commitTurnDraft($, text).catch(() => ({ ok: false }))).ok
}

let draftMark: TurnMark | null | undefined

async function commitTurnDraft($: any, text: string): Promise<{ ok: true; lines: number } | { ok: false; why: string }> {
  const path = S.turnSavePath ?? (await reprimeTarget($))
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
  await stampSave($, path, { turns: draftMark === undefined ? 'now' : draftMark }).catch(() => undefined)
  draftMark = undefined
  const lines = String(r.text ?? '').split('\n').length
  $.ui.toast(saveToast(hm(mt), lines, howText('chat'), (r.fin?.log.includes(RULES_CARRIED) ?? false)))
  return { ok: true, lines }
}

async function autoCompact($: any) {
  const r: any = await compactOrSlash($, undefined).catch((e: any) => ({ skip: String(e?.message ?? e) }))
  if (r?.skip !== undefined) $.ui.toast(t('msg.save.noAutoCompact'))
}

export function compactInstructions(path: string) {
  return `Keep the latest decisions, open threads and next steps. The re-primer at ${path} is re-injected after this compaction, so do not restate it at length.`
}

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
  await Promise.race([refreshUncommitted($, true).catch(() => undefined), $.clock.sleep(CAN_COMPACT_WAIT_MS).catch(() => undefined)])
  const [meter, now, bank, repos] = await Promise.all([getMeter($), getNow($), getBank($), getRepos($)])
  const at = Date.now()
  const share = ctxShare(meter)
  const roots = rootsOf(repos)
  const dirty = Number(repos.dirty) || 0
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

export function alignRows(rows: [string, string, string][]): string[] {
  const len = (s: string) => [...s].length
  const markW = Math.max(3, ...rows.map(r => len(r[0])))
  const nameW = Math.max(8, ...rows.map(r => len(r[1])))
  const pad = (s: string, n: number) => s + ' '.repeat(Math.max(0, n - len(s)))
  return rows.map(([mark, name, text]) => `${pad(mark, markW)}  ${pad(name, nameW)} ${text}`)
}

export async function compactOrSlash($: any, instructions: string | undefined) {
  try {
    const r: any = await $.session.compact(instructions ? { instructions } : undefined)
    noteCompact('plugin', r?.skip !== undefined ? `skip: ${String(r.skip).slice(0, 160)}` : 'done')
    void writeDiag($).catch(() => undefined)
    return r
  } catch (err: any) {
    const why = String(err?.message ?? err).slice(0, 160)
    noteCompact('plugin', `rejected: ${why}`)
    const slashWhy = await $.command
      .run({ command: 'compact', args: instructions ?? '' })
      .then(() => null)
      .catch((e2: any) => String(e2?.message ?? e2))
    noteCompact('slash', slashWhy === null ? '/compact ran' : `rejected: ${slashWhy.slice(0, 160)}`)
    void writeDiag($).catch(() => undefined)
    return slashWhy === null ? { via: 'slash' } : { skip: slashWhy }
  }
}
