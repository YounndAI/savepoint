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

import type { Register } from 'claude-code'

import { noteUsage } from './usage'
import { bandBody, bandIsText, bandMessage, runAction, statusText } from './band'
import { BANK_MARK, baseName, CACHE_MIN_TOKENS, EDIT_TOOLS, fmtTokens, FIVE_MIN, HOLD_WINDOW_MS, isBanked, normPath, ONE_HOUR, readOptions, takeRedrawDue, TICK_MS, ttlOf } from './core'
import { caught, diag, drawFailText, noteCompact, noteLang, safeReason, perfText, primeDiag, rec, resetJudge, writeDiag } from './diag'
import { clearPick, hasOldJevEnv, JEV_CONFIGURE, noteOldJevEnv, setJevOptionKey, logStep, noteRouteRefused, peekJevKey, planStep, resetEffort, startJudge, testJudge, unroute } from './effort'
import { backgroundList, checkLine, recordEdit, recordStep, refreshMeter, refreshUncommitted } from './edits'
import { ownCompaction } from './compact'
import { handoffCopy, handoffSkillsText } from './handoff'
import { busyAgents, compactSettled, dropDueSave, hopLand, namedSave, newSessionLand, savePathOf } from './hop'
import { SETTLE_SPEC } from './settle'
import { exportCommand, menuMessage, menuPress, openOnboard, settleCommand, settleTool, SETTINGS_KEY, toggleMenu } from './menu'
import { refreshSession } from './refresh'
import { addNote, listNotes, notesForSave, canCompactText, checkAfterCompact, compactInstructions, matchBankTurn, maybeAutoBank, readNotes, refreshShortChat, reprimeName, reprimeTarget, SAVE_DRAFT_SPEC, saveDraftTool, setDraftToolReady, settleBank, submitBank } from './save'
import { bumpTick, enqueue, getBank, getCache, getMeter, getTick, S, SEND_CHOICE_KEY, setBank, setCache, setRepos, setTheme, getTheme, getAppScheme } from './shared'
import { AGENT_POLL_MS, backgroundOf, emptyTrack, onPoll, onStop, onSubagent, workingCount } from './working'
import { getModel, noteAppScheme, refreshModel, refreshTheme, setCompacting, setNow, setPreview, stateChanged, TIP_MS } from './model'
import { age as ageWords, RESTORED_MS } from './state'
import { maybeKeepWarm } from './warm'
import { lastAssistantAt, redactKeys, TRANSCRIPT_TAIL, TRANSCRIPT_TAIL_WIDE } from './transcript'

// When the cache clock has no last reply (a resumed or old chat), take its
// time from the transcript tail so a stale chat shows cold. Never guessed.
async function seedLastReply($: any) {
  if ((await getCache($)).lastMainAt !== null) return
  const info: any = await $.session.info().catch(() => null)
  const path = typeof info?.transcriptPath === 'string' ? info.transcriptPath : ''
  if (path === '') return
  const st: any = await $.fs.stat(path).catch(() => null)
  const size = typeof st?.size === 'number' ? st.size : 0
  if (size <= 0) return
  const tailAt = async (tail: number) => {
    const offset = Math.max(0, size - tail)
    const text: any = await $.fs.read(path, { as: 'text', offset, length: size - offset }).catch(() => null)
    return { at: typeof text === 'string' ? lastAssistantAt(text) : null, isWhole: offset === 0 }
  }
  let r = await tailAt(TRANSCRIPT_TAIL)
  if (r.at === null && !r.isWhole) r = await tailAt(TRANSCRIPT_TAIL_WIDE)
  const at = r.at
  if (at === null || at > Date.now()) return
  noteCompact('cache', `seeded last reply from the transcript: ${new Date(at).toISOString()}`)
  await setCache($, c => (c.lastMainAt === null ? ({ ...c, lastMainAt: at, seededAt: at, lastReplyAt: at } as any) : c))
  await stateChanged($)
}
import { adoptFolderOf, checkFolder, readProjectFolder, setProjectFolder, setSessionFolder } from './folders'
import { ledgerRowsFor, linkHop, snapshot } from './vault'
import { restoreText } from './ledger'
import { footerBody, restoreFooter, showBand } from './footer'
import { refreshSessionView } from './session-view'
import { findSaves, openPane, PANE_ID, paneBody, paneMessage, refreshSaveLists, redrawNow, reloadIfStale, reviewSession, setupStepNow } from './pane'
import { SETUP_STEPS } from './onboard-scenes'
import { BRAND_FILES } from './brand-pages'
import { duration, loadLocales, primeLanguage, ref, syncLanguage, t, TIMERS_LINE, waitAtMost } from './i18n/index'
import { flashOf } from './flash'
import { hopDisk } from './views'

const FOOTER_ON = false

// Observe-only hooks return next's result unchanged.

export const THEME_POLL_TICKS = 4 // of the 1 s ticker: at most every 4 s
let themeTicks = 0
// Another window's language pick or a changed Claude Code language setting
// is picked up every LANG_SYNC_TICKS ticks (30 s).
const LANG_SYNC_TICKS = 2
let langTicks = 0
// session.start waits this long for the language files, then goes on; a
// later load redraws when it lands.
const LANG_WAIT_MS = 1_500
// The language kept across a module reload is read with this deadline.
const LANG_PRIME_MS = 300

// The run-log writer for language lines (no paths, short).
function langLine(line: string) {
  noteLang(safeReason(line, undefined, 200))
}

// While Working counts subagents, the live agent list corrects the count
// once a tick. Bounded: a list that errors or stalls past AGENT_POLL_MS
// leaves the count as the events made it.
async function pollWorkAgents($: any) {
  const w = S.work
  const at = Date.now()
  if (workingCount(w, at) === 0 || (!w.tasks.some(t => t.type === 'subagent') && w.subDelta <= 0)) return
  const list: any = await Promise.race([
    $.agent.list().catch(() => null),
    new Promise(res => $.clock.after(AGENT_POLL_MS, () => res(null))),
  ]).catch(() => null)
  if (S.work !== w) return // a Stop or a subagent event came first
  const next = onPoll(w, Array.isArray(list) ? busyAgents(list).length : null, Date.now())
  if (next === w) return
  const before = backgroundOf(w, at)
  S.work = next
  const after = backgroundOf(next, Date.now())
  if (before?.n !== after?.n || before?.finished !== after?.finished) await stateChanged($)
}

// A subagent started or stopped: the Working count moves.
function onSub($: any, isStart: boolean) {
  const before = S.work
  S.work = onSubagent(S.work, isStart, Date.now())
  if (S.work !== before) enqueue(() => stateChanged($))
}

async function onTick($: any) {
  rec('tick', 0)
  // Keep warm has its own setting: pausing automatic saves does not stop it.
  void maybeKeepWarm($).catch(() => undefined)
  void writeDiag($).catch(() => undefined)
  langTicks = (langTicks + 1) % LANG_SYNC_TICKS
  if (langTicks === 0) void syncLanguage($).then(isChanged => void (isChanged && enqueue(() => stateChanged($))), () => undefined)
  void pollWorkAgents($).catch(() => undefined)
  await stateChanged($)
  void refreshUncommitted($).catch(() => undefined)
  if (S.isSavesStale) {
    S.isSavesStale = false
    await refreshSaveLists($).catch(() => undefined)
  }
  if (!S.isPaused) await maybeAutoBank($)
}

// The due save as context blocks, once; clears the due flags. prompt.submit
// uses it for a New session's first message, where prompt.context does not
// carry it on desktop; prompt.context handles every other re-prime.
async function takeDueSave($: any): Promise<{ name: string; text: string }[] | null> {
  if (!S.isReprimeDue || S.reprimeFile === null) return null
  S.isReprimeDue = false
  const file = S.reprimeFile
  const kept = S.reprimeText
  S.reprimeText = null
  const text = kept ?? (await $.fs.read(file).catch(() => null))
  const kind: SaveKind = S.isHopSeed ? 'hop' : S.isCompactSeed ? 'compact' : 'reprime'
  S.isHopSeed = false
  S.isCompactSeed = false
  if (typeof text !== 'string' || text.trim() === '') return null
  return saveBlocks($, file, text, kind, kept ? 'checked text' : 'read from file')
}

type SaveKind = 'hop' | 'compact' | 'reprime' | 'named'

async function saveBlocks($: any, file: string, text: string, kind: SaveKind, how: string): Promise<{ name: string; text: string }[]> {
  const at = Date.now()
  // The save's own time, for "from your save of 2h ago".
  const st: any = await $.fs.stat(file).catch(() => null)
  const savedAt = Number(st?.mtimeMs)
  const restoredSaveAt = Number.isFinite(savedAt) && savedAt > 0 ? savedAt : null
  enqueue(() => setBank($, b => ({ ...b, reprimedAt: at, restoredSaveAt, ...(kind === 'named' ? { carriedFrom: file } : {}) })))
  // End the Restored state on time rather than at the next tick.
  $.clock.after(RESTORED_MS + 100, () => enqueue(() => stateChanged($)))
  noteCompact('restore', `save block attached (${how}, ${text.length} chars)`)
  $.ui.toast(t('cmd.restored', { name: baseName(file) }))
  const why =
    kind === 'hop'
      ? `Your save, carried into this cleared or new session (${file}). Continue from it.`
      : kind === 'named'
        ? `Your save, named in your message (${file}). Continue from it.`
        : kind === 'compact'
          ? `Your save, put back after Compact and continue (${file}). Continue from it; the compaction summary above is Claude's, the save is yours.`
          : `Re-primer written before the last compaction (${file}). Resume from it.`
  // The restore wrapper and every active Dropped item in full come from the
  // ledger; frontmatter and any old callout are stripped in memory.
  // A ledger that cannot be read is said in the restore, never sent as empty.
  const rows = await ledgerRowsFor($, file, text).catch(() => null)
  if (rows === null) noteCompact('restore', `ledger of ${baseName(file)} unreadable; restore says so`)
  const sent = restoreText(text, rows ?? [], { isLedgerUnread: rows === null })
  const whyAll = why
  // A handoff carries the notes as they are now: a note added after the
  // save is not in the save file yet.
  const notes = kind !== 'reprime' ? await readNotes($, file).catch(() => '') : ''
  const withNotes = notes ? `${sent}

## Notes (as of the handoff, word for word)

${notesForSave(notes)}` : sent
  const blocks = [{ name: 'savepoint save', text: `${whyAll}

${redactKeys(withNotes)}` }]
  if (S.tailFile !== null && kind !== 'named') {
    const tailFile = S.tailFile
    const tail = await $.fs.read(tailFile).catch(() => null)
    if (typeof tail === 'string' && tail.trim() !== '') blocks.push({ name: 'savepoint last messages', text: `The last messages before the refresh, word for word (${tailFile}). They are the most recent context; the re-primer covers the rest.

${tail}` })
    S.tailFile = null
  }
  return blocks
}

// The agent tools (main thread only: a subagent never saves or settles).
//
// A matched tool.run registration ({ tool: /re/ }) makes TypeScript 5.6.3 fail with
// TS2589 inside the claude-code types, even for the documented example
// (on('tool.run', { tool: 'mcp__lab__ping' }, () => ({ result: 'pong' }))). The
// matcher itself is right at runtime, and a matcher-less tool.run hook is not an
// option: it would match every tool and turn off backgrounding and live output.
// So `on` is handed to registerAgentTools typed by hand, narrowed to the one shape used here: a tool-name
// RegExp, a handler answering { result } or { deny }, and a catch for its failure.
type ToolRunAnswer = { result: string } | { deny: string }
type ToolRunHandler = ($: any, e: any, next: any) => Promise<ToolRunAnswer>
type ToolRunOn = (
  pattern: 'tool.run',
  matcher: { tool: RegExp },
  hook: ToolRunHandler,
) => { catch: (onError: ($: any, e: any, next: any) => unknown) => unknown }

function unrunnable($: any, e: any, next: any) {
  return next.called ? next(e) : { deny: 'savepoint could not run this tool.' }
}

function registerAgentTools(on: ToolRunOn) {
  on('tool.run', { tool: /^mcp__savepoint__save_draft$/ }, async ($, e, _next) => (e?.agentId ? { deny: 'Only the main conversation can hand over a save.' } : saveDraftTool($, e?.body, typeof e?.turnId === 'string' ? e.turnId : null))).catch(unrunnable)
  on('tool.run', { tool: /^mcp__savepoint__settle$/ }, async ($, e, _next) => (e?.agentId ? { deny: 'Only the main conversation can settle a conflict.' } : settleTool($, e))).catch(unrunnable)
}

// Typed subcommand words stay English (/savepoint find <words>).
const FIND = 'find'

export const register: Register = (on, options) => {
  S.opts = readOptions(options)
  setJevOptionKey((options as any)?.jevKey)

  on('session.start', async ($: any, e: any, next: any) => {
    const r = await next(e)
    await primeDiag($).catch(() => undefined)
    // Whether this runtime has setTimeout (else the language deadlines use $.clock.after).
    noteLang(TIMERS_LINE)
    await restoreFooter($).catch(() => undefined)
    // Settings changed in the menu live in the store and win over the config.
    const kept: any = await $.store.get(SETTINGS_KEY).catch(() => null)
    if (kept && typeof kept === 'object') S.opts = readOptions({ ...options, ...kept })
    // The send choice has its own key (hop.ts isSendOnItsOwn), and the pane
    // shows that key, so what it shows is what happens.
    const choice: any = await $.store.get(SEND_CHOICE_KEY).catch(() => null)
    if (choice === 'auto' || choice === 'wait') S.opts = { ...S.opts, hopContinue: choice }
    S.ticker?.cancel()
    S.ticker = $.clock.every(TICK_MS, () => enqueue(() => onTick($)))
    // The band hover clears on the session clock: on desktop a timer started
    // from a click-layer message redraws nothing.
    S.tipTicker?.cancel()
    S.tipTicker = $.clock.every(1_000, () => {
      // Fallback for Appearance auto while no click layer has reported the
      // app's mode (terminal, band hidden). Counted in session-clock ticks so
      // a test clock drives it too.
      themeTicks = (themeTicks + 1) % THEME_POLL_TICKS
      if (S.opts.appearance === 'auto' && themeTicks === 0) {
        enqueue(async () => {
          if ((await getAppScheme($).catch(() => null)) !== null) return
          if (await refreshTheme($)) await stateChanged($)
        })
      }
      if (S.bandHover !== null && Date.now() - S.bandHoverAt >= TIP_MS) {
        S.bandHover = null
        enqueue(() => stateChanged($))
      }
      // A redraw asked for after its hook returned (a language switch landing):
      // painted here with the session's $, even when the model already moved.
      if (takeRedrawDue()) {
        enqueue(async () => {
          await refreshModel($).catch(() => true)
          await bumpTick($)
        })
      }
    })
    // Repair a TTL wrongly inferred as 5 minutes (a cache miss read as expiry):
    // only the engine may say the cache lives 5 minutes.
    enqueue(() => setCache($, c => (c.ttlMs === FIVE_MIN && !c.ttlFromEngine ? { ...c, ttlMs: ONE_HOUR } : c)).then(() => stateChanged($)))
    enqueue(() => seedLastReply($).catch(() => undefined))
    // Once: the key no longer comes from ~/.config/jev/.env (existence checked only).
    enqueue(() => noteOldJevEnv($).then(() => undefined).catch(() => undefined))
    enqueue(async () => void (await noteUsage($, S.opts.usagePrompt !== 'off').catch(() => false) && (await stateChanged($))))
    await $.command.register({ name: 'save', description: `Save this session into ${reprimeName()}` }).catch(() => undefined)
    await $.command.register({ name: 'save-note', description: 'Add a note every save keeps word for word (no text: list the notes)' }).catch(() => undefined)
    await $.command.register({ name: 'save-settle', description: 'Record your answer to a save conflict: /save-settle Q3 new wording: …' }).catch(() => undefined)
    await $.command.register({ name: 'save-export', description: 'Save a shareable copy of this save: /save-export <file.md>' }).catch(() => undefined)
    await $.command.register({ name: 'can-compact', description: 'Checklist: is it safe to compact now?' }).catch(() => undefined)
    await $.command.register({ name: 'savepoint', description: 'Open the savepoint menu on the band' }).catch(() => undefined)
    await $.command.register({ name: 'savepoint-perf', description: 'savepoint hook call counts and timings since load' }).catch(() => undefined)
    // Agent tools: the turn save hands its draft to code; a settle answer goes
    // through the Settle card's path. A refused register keeps the fallbacks.
    setDraftToolReady(await $.tool.register(SAVE_DRAFT_SPEC).then(() => true, (err: any) => (noteCompact('save', `save_draft not registered: ${String(err?.message ?? err).slice(0, 120)}`), false)))
    await $.tool.register(SETTLE_SPEC).catch((err: any) => noteCompact('menu', `settle tool not registered: ${String(err?.message ?? err).slice(0, 120)}`))
    // Languages after the commands and tools (which must register in this
    // hook), each with a deadline: a slow read never holds the session start.
    // First the language shown before a module reload, until the files are read.
    if (await primeLanguage($, { log: langLine, waitMs: LANG_PRIME_MS }).catch(() => false)) enqueue(() => stateChanged($))
    const langLoad = loadLocales($, { fallbackPick: S.opts.language, log: langLine })
    void langLoad.then(() => enqueue(() => stateChanged($)), () => undefined)
    await waitAtMost($, langLoad, LANG_WAIT_MS).catch(() => undefined)
    enqueue(async () => void (await reprimeTarget($).catch(() => null)))
    enqueue(async () => {
      S.paneSession = await refreshSessionView($).catch(() => S.paneSession)
      await stateChanged($)
    })
    // A settings change reloads the module and re-runs this: skip the
    // breakdown when it ran under a minute ago.
    const lastMeter = await getMeter($).catch(() => null)
    const isFreshMeter = !!lastMeter && Date.now() - lastMeter.at < 60_000 && lastMeter.compactAt !== undefined
    enqueue(() => refreshMeter($, !isFreshMeter))
    enqueue(async () => {
      await refreshTheme($, true)
      await stateChanged($)
    })
    return r
  })

  on('config.set', { key: 'theme' }, async ($: any, e: any, next: any) => {
    const r = await next(e)
    if (r?.deny === undefined) {
      const value = String(r?.value ?? e?.value ?? '') || null
      enqueue(async () => {
        await setTheme($, value)
        await stateChanged($)
      })
    }
    return r
  }).catch(($: any, e: any, next: any) => next(e))

  // New session: the first message the link filled in takes its ticket and
  // arms the save before this prompt's context is built.
  on('prompt.submit', async ($: any, e: any, next: any) => {
    // A message worded "Continue from my save: <path>" restores that save: the
    // New session ticket's checked text if this is its session, otherwise the
    // named file, if it is an existing local Markdown file.
    const text = String(e?.text ?? '')
    // Safety: only the person's own message restores (composer, Remote Control
    // bridge, or the desktop's SDK host). Another session, a channel, a
    // scheduled task or a plugin never pulls a save into this chat.
    const kind = e?.origin?.kind
    const isPerson = kind === undefined || kind === 'composer' || kind === 'bridge' || kind === 'sdk'
    const named = e?.agentId === undefined && isPerson ? savePathOf(text) : null
    // The effort judge starts now and runs while the message goes out.
    if (e?.agentId === undefined && isPerson && named === null && !text.includes(BANK_MARK)) startJudge($, text)
    if (named !== null) {
      // This message names its save: prompt.context must not add another due
      // save to it. Kept 10 s, then forgotten.
      S.namedAt = Date.now()
      const landed = await newSessionLand($, text).catch(() => 'none' as const)
      // The ticket's save changed since the press: the person was told; never
      // read the replacement instead.
      if (landed === 'declined') return next(e)
      // Attach to this message's own context, so it does not depend on when
      // prompt.context runs.
      let blocks: { name: string; text: string }[] | null = null
      if (landed === 'landed' || (S.isReprimeDue && S.reprimeFile !== null && normPath(S.reprimeFile) === normPath(named))) {
        blocks = await takeDueSave($).catch(() => null)
      } else {
        // Only the save the message names: one due for another file is
        // dropped, since the person chose this one.
        if (S.isReprimeDue) {
          noteCompact('restore', `due save ${String(S.reprimeFile ?? '')} dropped: the message names another`)
          dropDueSave()
        }
        const r = await namedSave($, named).catch(() => ({ text: null, why: t('cmd.restore.unread'), log: 'the named save could not be read' }))
        if (r.text === null) {
          noteCompact('restore', `named save not attached: ${String(r.log).slice(0, 160)}`)
          $.ui.toast(r.why)
          void writeDiag($).catch(() => undefined)
        } else {
          blocks = await saveBlocks($, named, r.text, 'named', 'named in the message').catch(() => null)
          if (blocks) await adoptFolderOf($, named).catch(() => undefined)
          if (blocks) {
            S.hopKind = 'restore'
            await linkHop($, named, String(await $.session.id().catch(() => '')).slice(0, 8), hopDisk(S.hopKind)).catch(() => undefined)
          }
        }
      }
      if (blocks) return next({ ...e, context: [...(e?.context ?? []), ...blocks.map(b => b.text)] })
    }
    return next(e)
  }).catch(($: any, e: any, next: any) => next(e))

  // Typing counts as activity: auto-save never fires into a draft.
  on('prompt.edit', ($: any, e: any, next: any) => {
    S.lastTypedAt = Date.now()
    return next(e)
  })

  on('turn.start', ($: any, e: any, next: any) => {
    if (e?.agentId === undefined) {
      const at = Date.now()
      const turnId = String(e?.turnId ?? '')
      const text = String(e?.text ?? '')
      enqueue(() => setNow($, n => ({ ...n, turnStartedAt: at, idleSince: null })))
      enqueue(() => matchBankTurn($, turnId, text))
    }
    return next(e)
  })

  on('turn.step', async function* ($: any, e: any, next: any) {
    const servedAt = Date.now()
    rec('turn.step', 0)
    // Effort per message and the cheaper-model route; nothing is read when
    // both are off.
    const isJ = e?.agentId === undefined && (S.opts.effortMode !== 'off' || S.opts.routeMode !== 'off')
    const cache = isJ && S.opts.routeMode !== 'off' ? await getCache($).catch(() => null) : null
    const haikuAt = cache?.byModel ? Math.max(0, ...Object.entries(cache.byModel).filter(([m]) => /haiku/i.test(m)).map(([, t]) => Number(t) || 0)) || null : null
    const meter = isJ && S.opts.routeMode !== 'off' ? await getMeter($).catch(() => null) : null
    const plan = isJ ? await planStep($, e, haikuAt, meter?.ctxTokens ?? null).catch(() => null) : (clearPick(), null)
    const sent: { effort?: string; model?: string } = {}
    let x = e
    if (plan?.model) {
      // Haiku gets no effort carried over from the chat's model.
      const { effort: _drop, ...rest } = e
      x = { ...rest, model: plan.model }
      sent.model = plan.model
    } else if (plan?.effort && plan.effort !== e?.effort) {
      x = { ...x, effort: plan.effort }
      sent.effort = plan.effort
    }
    let r: any
    if (x === e) r = yield* next(e)
    else {
      // Fall back to the original step only when nothing streamed yet and it
      // was not stopped: a retry after output would show a second answer.
      const g = next(x)
      let isStreamed = false
      try {
        while (true) {
          const it = await g.next()
          if (it.done) {
            r = it.value
            break
          }
          isStreamed = true
          yield it.value
        }
      } catch (err) {
        if (isStreamed || /abort|cancel/i.test(String((err as any)?.name ?? '') + String((err as any)?.message ?? ''))) throw err
        noteRouteRefused(err)
        unroute(String(e?.turnId ?? ''))
        sent.model = undefined
        sent.effort = undefined
        r = yield* next(e)
      }
    }
    const u = r?.usage
    if (u && isJ) logStep(e, sent, u)
    if (u) {
      const isMain = e?.agentId === undefined
      enqueue(() => recordStep($, isMain, e?.index === 0, u, servedAt, String(u?.model ?? e?.model ?? '')))
    }
    return r
  })

  on('tool.call', async ($: any, e: any, next: any) => {
    rec('tool.call', 0)
    const tool = String(e.tool ?? '')
    const isMain = (e.agentId ?? null) === null
    const r = await next(e)
    const endedAt = Date.now()
    const editPath = e.file_path ?? e.notebook_path
    if (EDIT_TOOLS.has(tool) && typeof editPath === 'string' && r?.deny === undefined && r?.isError !== true) {
      const path: string = editPath
      enqueue(() => recordEdit($, path, endedAt, !isMain))
    }
    if (isMain && tool === 'Bash' && typeof e.command === 'string') {
      const code = r?.exitCode ?? r?.exit_code ?? r?.code
      const check = checkLine(e.command, r?.isError !== true, endedAt, typeof code === 'number' ? code : null)
      if (check) S.lastCheck = check
    }
    if (isMain) enqueue(() => setNow($, n => (n.waitingSince === null ? n : { ...n, waitingSince: null })))
    return r
  }).catch(($: any, e: any, next: any) => next(e))

  // Facts: the background work still in flight when the main turn stops.
  on('classic.Stop', ($: any, e: any, next: any) => {
    if (!e?.agent_id) {
      S.background = backgroundList(e?.background_tasks)
      // The Working state: the tasks still running after the turn.
      S.work = onStop(S.work, e?.background_tasks, Date.now())
      enqueue(() => stateChanged($))
    }
    return next(e)
  }).catch(($: any, e: any, next: any) => next(e))

  // Subagents move the Working count between two Stops.
  on('classic.SubagentStart', ($: any, e: any, next: any) => {
    onSub($, true)
    return next(e)
  }).catch(($: any, e: any, next: any) => next(e))
  on('classic.SubagentStop', ($: any, e: any, next: any) => {
    onSub($, false)
    return next(e)
  }).catch(($: any, e: any, next: any) => next(e))

  // A pending permission prompt counts as busy: no auto-save or keep-warm.
  on('classic.PermissionRequest', ($: any, e: any, next: any) => {
    if (!e?.agent_id) {
      const at = Date.now()
      enqueue(() => setNow($, n => ({ ...n, waitingSince: at })))
    }
    return next(e)
  }).catch(($: any, e: any, next: any) => next(e))

  on('turn.complete', async ($: any, e: any, next: any) => {
    const r = await next(e)
    const at = Date.now()
    if (e?.agentId === undefined) {
      const durationMs: number | null = e?.durationMs ?? null
      const turnId = String(e?.turnId ?? '')
      const isAborted = e?.isAborted === true
      enqueue(() => setNow($, n => ({ ...n, turnStartedAt: null, idleSince: at, waitingSince: null, lastTurnMs: durationMs })))
      enqueue(() => refreshMeter($, false))
      enqueue(async () => void (await noteUsage($, S.opts.usagePrompt !== 'off').catch(() => false) && (await stateChanged($))))
      enqueue(() => refreshShortChat($).catch(() => undefined))
      enqueue(() => settleBank($, turnId, isAborted))
      enqueue(() => reloadIfStale($))
      if (S.queuedAction !== null) {
        const id = S.queuedAction
        S.queuedAction = null
        enqueue(async () => void runAction($, id).catch(() => undefined))
      }
      // Not awaited: the queue keeps moving while git runs.
      enqueue(async () => void refreshUncommitted($).catch(() => undefined))
    }
    return r
  })

  // Once per turn with the same shape as session.usage(); limits arrive with the first reply.
  on('session.measure', async ($: any, e: any, next: any) => {
    const r = await next(e)
    if (e?.agentId === undefined) enqueue(async () => void (await noteUsage($, S.opts.usagePrompt !== 'off', e?.rateLimits ? e : undefined).catch(() => false) && (await stateChanged($))))
    return r
  })

  on('classic.PreModelSwitch', async ($: any, e: any, next: any) => {
    const r = await next(e)
    const ttl = ttlOf(e?.cache_ttl)
    if (ttl !== null) enqueue(() => setCache($, c => ({ ...c, ttlMs: ttl, ttlFromEngine: true })))
    const tokens = Number(e?.context_tokens ?? 0)
    if (e?.prompt_cache_warm === true && e?.from_model !== e?.to_model && tokens >= CACHE_MIN_TOKENS) {
      $.ui.toast(t('cmd.modelSwitch', { tokens: fmtTokens(tokens) }))
    }
    return r
  }).catch(($: any, e: any, next: any) => next(e))

  on('classic.PostModelSwitch', async ($: any, e: any, next: any) => {
    const r = await next(e)
    const ttl = ttlOf(e?.cache_ttl)
    const isNewModel = e?.from_model !== e?.to_model
    enqueue(() => setCache($, c => ({ ...c, ttlMs: ttl ?? c.ttlMs, ttlFromEngine: ttl !== null || c.ttlFromEngine, lastMainAt: isNewModel ? null : c.lastMainAt })))
    enqueue(() => refreshMeter($, true))
    return r
  }).catch(($: any, e: any, next: any) => next(e))

  on('classic.SessionStart', async ($: any, e: any, next: any) => {
    const r = await next(e)
    if (e?.source === 'clear') {
      // Effort picks, the band hover and a queued press do not carry over.
      resetEffort()
      S.bandHover = null
      S.queuedAction = null
      diag.turns = []
      resetJudge()
      S.myReprime = null
      S.sessionId8 = null
      S.tailFile = null
      // Facts from the cleared chat never reach the next save.
      S.lastCheck = null
      S.background = null
      S.work = emptyTrack()
      // A new session: its own folder, views and arms start fresh; a
      // continuation adopts its save's folder again when it lands.
      S.sessionFolder = null
      S.isSessionFolderRead = false
      S.folderMovedFrom = null
      S.paneSession = null
      S.sessQuery = { sub: 'timeline', tl: 'all', arc: 'all', pick: null, order: 'newest', page: 0 }
      S.longRun = null
      S.paneDeleteArmed = null
      S.hopKind = null
      S.preSaveText = null
      dropDueSave()
      enqueue(() => setCache($, c => ({ ...c, lastMainAt: null, firstRead: 0, firstWrite: 0 })))
      enqueue(() => setBank($, b => ({ ...b, carriedFrom: null, lastBankAt: null, lastBankPath: null, lastEditAt: null, lastEditPath: null, heldAt: null, heldForEditAt: null, bankPendingAt: null, reprimedAt: null, restoredSaveAt: null, file: null, lastReprimeAt: null, lastReprimePath: null, banks: [], edits: [], agentEdits: [] })))
      enqueue(() => setRepos($, () => ({ roots: [], dirty: 0, unchecked: 0, checkedAt: null })))
      enqueue(() => stateChanged($))
      enqueue(() => hopLand($))
      enqueue(async () => {
        S.paneSession = await refreshSessionView($).catch(() => null)
        await stateChanged($)
      })
    }
    if (e?.prompt_cache_likely_expired === true) {
      $.ui.toast(t('cmd.resumedCold', { tokens: fmtTokens(Number(e?.context_tokens ?? 0)) }))
    }
    return r
  }).catch(($: any, e: any, next: any) => next(e))

  // Main-thread compaction: hold a manual one once while unsaved (remind and
  // auto modes); always tell the summarizer about the save file and arm the
  // re-inject. Awaited state here is fine: compactions run between turns.
  on('session.compact', async ($: any, e: any, next: any) => {
    if (e?.agentId !== undefined) return next(e)
    if (S.opts.bankMode === 'off') {
      // Saving off still shows the compaction on the band; a summary
      // computed ahead is background work, not shown.
      if (e?.trigger === 'precompute') return next(e)
      setCompacting($, true)
      try {
        const r0 = await next(e)
        compactSettled(r0)
        return r0
      } finally {
        setCompacting($, false)
      }
    }
    const bank = await getBank($).catch(() => null)
    const at = Date.now()
    if (bank && e?.trigger === 'manual') {
      const heldAt = bank.heldAt ?? S.heldAtMem
      const isRetry = heldAt !== null && at - heldAt <= HOLD_WINDOW_MS
      const isAlreadyForced = bank.lastEditAt !== null && bank.lastEditAt === bank.heldForEditAt
      if (!isBanked(bank) && !isRetry && !isAlreadyForced) {
        S.heldAtMem = at
        await setBank($, b => ({ ...b, heldAt: at })).catch(() => undefined)
        const held = { skip: t('cmd.compact.held', { age: ageWords(at - (bank.lastEditAt ?? at)) }) }
        compactSettled(held, `held once: the last change, ${Math.round((at - (bank.lastEditAt ?? at)) / 1000)} s ago, is not saved`)
        return held
      }
      S.heldAtMem = null
      await setBank($, b => ({ ...b, heldAt: null, heldForEditAt: isRetry ? b.lastEditAt : b.heldForEditAt })).catch(() => undefined)
    }
    // Copy the save to history before the compaction loses context. A failed
    // copy is reported but does not block: compacting is the person's call.
    if (e?.trigger !== 'precompute' && (await snapshot($, await reprimeTarget($), 'a compaction').catch(() => false)) === false) $.ui.toast(t('cmd.compact.noHistory'))
    // A summary computed ahead would be the chat model's, then not used.
    if (e?.trigger === 'precompute') return S.opts.compactModel === 'same' ? next(e) : { skip: `savepoint compacts with ${S.opts.compactModel} when it is time` }
    // The chosen model writes the summary; on any failure Claude Code's own runs.
    // Compacting is cleared in the finally below on every path, and shown for
    // at most COMPACTING_MAX_MS if the host never settles the hook.
    setCompacting($, true)
    const compact = (x0: any) => compactRun(x0)
    const compactRun = async (x0: any) => {
      // A direct $.session.compact call carries no messages; next() wants a
      // list, so pass the session's own.
      const x = Array.isArray(x0?.messages) ? x0 : { ...x0, messages: await $.session.messages().catch(() => []) }
      if (S.opts.compactModel === 'same') return next(x)
      const msgs = Array.isArray(x?.messages) && x.messages.length > 0 ? x.messages : await $.session.messages().catch(() => [])
      const own = await ownCompaction($, msgs, x?.instructions).catch(() => null)
      if (own) return own
      $.ui.toast(t('cmd.compact.modelFailed', { model: S.opts.compactModel === 'haiku' ? 'Haiku' : 'Sonnet' }))
      return next(x)
    }
    let r: any
    try {
    // Re-prime only from the exact file this session saved, unchanged since
    // that save: never another session's file.
    const path = await reprimeTarget($)
    const stat = await $.fs.stat(path).catch(() => null)
    const isRecorded = !!bank && typeof bank.lastReprimeAt === 'number' && typeof bank.lastReprimePath === 'string'
    const isOurs =
      !!stat &&
      (isRecorded
        ? normPath(bank.lastReprimePath as string) === normPath(path) && Math.abs(stat.mtimeMs - (bank.lastReprimeAt as number)) <= 5_000
        : S.sessionId8 !== null && baseName(path).includes(S.sessionId8))
    if (isOurs) {
      // Compact and continue already armed the checked save: keep its bytes.
      // Otherwise this compaction puts back this session's save, read then,
      // never bytes kept from an earlier press.
      if (!S.isCompactSeed || S.reprimeFile === null) {
        S.reprimeFile = path
        S.reprimeText = null
      }
      S.isReprimeDue = true
      const extra = compactInstructions(path)
      const instructions = String(e?.instructions ?? '').includes(extra) ? e?.instructions : [e?.instructions, extra].filter(Boolean).join('\n')
      r = await compact({ ...e, instructions })
    } else {
      r = await compact(e)
    }
    } finally {
      setCompacting($, false)
    }
    noteCompact(`hook ${String(e?.trigger ?? '')}`, r?.skip !== undefined ? `skip: ${String(r.skip).slice(0, 160)}` : 'done')
    void writeDiag($).catch(() => undefined)
    compactSettled(r)
    if (r?.skip !== undefined) {
      dropDueSave()
    } else {
      enqueue(() => setCache($, c => ({ ...c, lastMainAt: null, firstRead: 0, firstWrite: 0 })))
      enqueue(() => checkAfterCompact($))
    }
    return r
  }).catch(($: any, e: any, next: any) => next(e))

  // Self re-prime: after a compaction the context blocks are re-read; carry
  // the save file in them once.
  on('prompt.context', async ($: any, e: any, next: any) => {
    const r = await next(e)
    // A message that named its own save carries only that one.
    if (S.namedAt !== null && Date.now() - S.namedAt < 10_000) {
      S.namedAt = null
      return r
    }
    const due = await takeDueSave($)
    return due ? { ...r, blocks: [...(r?.blocks ?? []), ...due] } : r
  })

  on('command.run', { command: 'save' }, async ($: any, e: any, next: any) => {
    enqueue(() => submitBank($, 'Save requested with /save.', true))
    enqueue(() => reloadIfStale($))
    return { text: t('cmd.save.into', { name: reprimeName() }) }
  })

  registerAgentTools(on as unknown as ToolRunOn)
  on('command.run', { command: 'save-settle' }, async ($: any, e: any, _next: any) => ({ text: await settleCommand($, String(e?.args ?? '')) }))
  on('command.run', { command: 'save-export' }, async ($: any, e: any, _next: any) => ({ text: await exportCommand($, String(e?.args ?? '')) }))
  on('command.run', { command: 'save-note' }, async ($: any, e: any, next: any) => {
    const text = String(e?.args ?? '').trim()
    const o = e?.origin
    if (text !== '' && !(o?.kind === 'composer' || (o?.kind === 'plugin' && o?.name === 'savepoint'))) return { text: t('cmd.note.onlyYou') }
    if (text === '') {
      const notes = await readNotes($, await reprimeTarget($))
      return { text: notes ? `${t('cmd.note.yours')}\n${notesForSave(notes)}` : t('cmd.note.none') }
    }
    const file = await addNote($, text)
    // An open Notes view shows it at once (the note was typed in the prompt).
    if (S.menuView === 'note' || S.menuView === 'home') {
      S.notes = await listNotes($).catch(() => S.notes)
      S.notesPage = 0
      S.isNoteWriting = false
      S.flash = flashOf('notes', ref('flash.kept'), 'done', Date.now())
      await stateChanged($).catch(() => undefined)
    }
    $.ui.toast(t('cmd.note.noted'))
    return { text: t('cmd.note.notedIn', { name: baseName(file) }) }
  })

  on('command.run', { command: 'can-compact' }, async ($: any, e: any, next: any) => {
    return { text: await canCompactText($) }
  })

  on('command.run', { command: 'savepoint-perf' }, async ($: any, e: any, next: any) => {
    return { text: perfText() }
  })

  on('command.run', { command: 'savepoint' }, async ($: any, e: any, next: any) => {
    const arg = String(e?.args ?? '').trim().toLowerCase()
    if (arg === 'show' || arg.startsWith('show ')) return { text: await setPreview($, arg.slice(4)) }
    if (arg === 'settings') {
      const isOpen = await openPane($)
      return { text: isOpen ? t('cmd.settings.open') : t('cmd.settings.noPane') }
    }
    // The setup words drive the steps from the prompt box: the desktop gives
    // the drawn dock no keys.
    if (arg === 'setup') {
      await showBand($)
      await openOnboard($)
      return { text: t('cmd.setup.welcome') }
    }
    if (arg.startsWith('setup ')) {
      const word = arg.slice(6).trim()
      if (!['next', 'back', 'finish', 'done', 'defaults'].includes(word)) return { text: t('cmd.setup.usage') }
      if (setupStepNow() === null) return { text: t('cmd.setup.notOpen') }
      await paneMessage($, { id: 'pane-all', press: `ob-${word}` })
      const st = setupStepNow()
      return { text: st === null ? t('cmd.setup.closed') : st >= SETUP_STEPS ? t('cmd.setup.done') : t('cmd.setup.step', { n: st + 1, total: SETUP_STEPS }) }
    }
    if (arg === '' || arg === 'menu') {
      const wasHidden = S.isBandHidden
      await showBand($)
      if (S.menuView === null) await toggleMenu($)
      if (wasHidden) return { text: t('cmd.menu.bandBack', { status: await statusText($) }) }
      if (bandIsText) return { text: t('cmd.menu.terminal', { status: await statusText($) }) }
      return { text: t('cmd.menu.open', { status: await statusText($) }) }
    }
    // The Jev key is set only in savepoint's settings dialog (secure storage).
    // A key is never taken as an argument (it would stay in the chat's history).
    if (arg === 'jev-key' || arg.startsWith('jev-key ')) {
      const rest = arg.slice('jev-key'.length).trim()
      const where = { command: `/${JEV_CONFIGURE}` }
      const old = (await hasOldJevEnv($).catch(() => false)) ? ` ${t('cmd.jev.envNote')}` : ''
      if (rest !== '') return { text: t('cmd.jev.notTaken', where) + old }
      const from = await peekJevKey($)
      return { text: (from === 'option' ? t('cmd.jev.statusSet', where) : t('cmd.jev.statusNone', where)) + old }
    }
    // The Judge test: one call to the judge in use (Who judges, Requests tab).
    if (arg === 'judge' || arg === 'judge test') {
      const r = await testJudge($)
      return { text: r.text }
    }
    // This project's own folder: every chat in the project saves there.
    if (arg === 'project-folder' || arg.startsWith('project-folder ')) {
      const raw = String(e?.args ?? '').trim().slice('project-folder'.length).trim().replace(/^["']|["']$/g, '')
      if (raw === '' || raw.toLowerCase() === 'check') {
        const cur = await readProjectFolder($).catch(() => null)
        if (!cur) return { text: t('cmd.folder.projectDefault') }
        const c = await checkFolder($, cur)
        return { text: [t('cmd.folder.projectAt', { dir: cur }), ...c.lines, t('cmd.folder.projectResetHint')].join('\n') }
      }
      const isReset = raw.toLowerCase() === 'reset'
      const r = await setProjectFolder($, isReset ? null : raw)
      await refreshSaveLists($).catch(() => undefined)
      const lines = r.check?.lines ?? []
      if (r.why) return { text: [r.why, ...lines].join('\n') }
      return { text: [isReset ? t('cmd.folder.projectReset') : t('cmd.folder.projectSet', { dir: raw.replace(/[\\/]+$/, '') }), ...lines].join('\n') }
    }
    if (arg === 'folder' || arg.startsWith('folder ')) {
      const raw = String(e?.args ?? '').trim().slice('folder'.length).trim().replace(/^["']|["']$/g, '')
      if (raw === '') return { text: S.sessionFolder ? t('cmd.folder.sessionAt', { dir: S.sessionFolder }) : t('cmd.folder.sessionDefault') }
      const why = await setSessionFolder($, raw.toLowerCase() === 'reset' ? null : raw)
      await refreshSaveLists($).catch(() => undefined)
      return { text: why ?? (raw.toLowerCase() === 'reset' ? t('cmd.folder.sessionReset') : t('cmd.folder.sessionSet', { dir: String(S.sessionFolder) })) }
    }
    // The Saves tab's Find fills "/savepoint find " in the prompt box.
    if (arg === FIND || arg.startsWith(`${FIND} `)) {
      const words = String(e?.args ?? '').trim().slice(4).trim().replace(/^["']|["']$/g, '')
      return { text: await findSaves($, words) }
    }
    if (arg === 'review') {
      const ok = await reviewSession($)
      return { text: ok ? t('cmd.review.sent') : t('cmd.review.notSent') }
    }
    if (arg === 'handoff') return { text: (await handoffCopy($)).text }
    if (arg === 'skills') return { text: await handoffSkillsText($) }
    if (arg === 'refresh') {
      void refreshSession($).catch(() => undefined)
      return { text: t('cmd.refresh.started') }
    }
    return { text: t('cmd.status', { status: await statusText($) }) }
  })

  on('ui.message', async ($: any, e: any, next: any) => {
    if (String(e?.module ?? '').includes('svg-hit') && e?.data?.id === 'app-scheme') {
      if (await noteAppScheme($, e?.data?.dark).catch(() => false)) await stateChanged($)
      return {}
    }
    if (String(e?.module ?? '').includes('svg-hit') && String(e?.data?.id ?? '').startsWith('pane')) {
      await paneMessage($, e?.data).catch((err: any) => noteCompact('pane', `message failed: ${String(err?.message ?? err).slice(0, 160)}`))
      return {}
    }
    if (String(e?.module ?? '').includes('svg-hit') && String(e?.data?.id ?? '').startsWith('band')) {
      await bandMessage($, e?.data).catch((err: any) => noteCompact('band', `message failed: ${String(err?.message ?? err).slice(0, 160)}`))
      return {}
    }
    // Every other click layer is the drawn menu's.
    if (String(e?.module ?? '').includes('svg-hit')) {
      await menuMessage($, e?.data).catch((err: any) => noteCompact('menu', `message failed: ${String(err?.message ?? err).slice(0, 160)}`))
      return {}
    }
    const tab = e?.data?.tab
    if (typeof tab !== 'string' || !String(e?.module ?? '').includes('tabs')) return next(e)
    // tabs.tsx posts the tab; menu.tsx turns it into an id (tabIdOf).
    await menuPress($, e?.data?.id === 'scope' ? `scope:${tab}` : `setup:${tab}`).catch(() => undefined)
    return {}
  })

  // A refused Client: draw the native rows instead (drawnMenu checks this).
  on('ui.fault', async ($: any, e: any, next: any) => {
    S.isTabsFailed = true
    noteCompact('menu', `client fault ${String(e?.module ?? e?.element ?? '')} (${String(e?.phase ?? '')}): ${String(e?.reason ?? '').slice(0, 160)}`)
    void writeDiag($).catch(() => undefined)
    await stateChanged($).catch(() => undefined)
    return next(e)
  })

  on('ui.render', { component: 'SessionMode' }, async ($: any, e: any, next: any) => {
    // Off: wrapping the footer stopped other mods' footer buttons taking
    // clicks. Back on when the cause is known.
    if (!FOOTER_ON) return next(e)
    const t0 = Date.now()
    try {
      await getTick($)
      return await footerBody($, e, next, () => void openMenuFromFooter($).catch(caught('footer')))
    } catch (err: any) {
      noteCompact('footer', `draw failed: ${safeReason(err)}`)
      return next(e)
    } finally {
      rec('r.footer', Date.now() - t0)
    }
  })

  on('ui.render', { component: 'Pane', requestId: PANE_ID }, async ($: any, e: any, next: any) => {
    const t0 = Date.now()
    try {
      await getTick($)
      const scheme = getModel()?.scheme ?? 'dark'
      return paneBody($, e, scheme, await paneLogoOf($, scheme), await paneBrandOf($, scheme))
    } catch (err: any) {
      return drawFailed($, e, next, 'pane', err)
    } finally {
      rec('r.pane', Date.now() - t0)
    }
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($: any, e: any, next: any) => {
    const t0 = Date.now()
    try {
      return await bandBody($, e, next)
    } catch (err: any) {
      return drawFailed($, e, next, 'band', err)
    } finally {
      rec('r.band', Date.now() - t0)
    }
  })
}

// A throwing view draws one plain line instead of the engine's empty view,
// and the reason goes to diag.
export function drawFailed($: any, e: any, next: any, where: string, err: unknown) {
  noteCompact(where, `draw failed: ${safeReason(err)}`)
  void writeDiag($).catch(() => undefined)
  try {
    const { Text } = $.ui.resolve(e)
    if (Text) return <Text key={`sp-draw-fail-${where}`} dimColor>{drawFailText(err)}</Text>
  } catch {}
  return next(e)
}

async function openMenuFromFooter($: any) {
  await showBand($)
  await toggleMenu($)
}

// The Lyt and YounndAI pages' marks (assets/brand), read once per scheme at
// runtime like the logo; a missing file is left out and the page draws
// without it.
const paneBrands = new Map<string, Record<string, string>>()
async function paneBrandOf($: any, scheme: string) {
  const kept = paneBrands.get(scheme)
  if (kept) return kept
  const root = String($.plugin.root ?? '').replace(/[\\/]+$/, '')
  const out: Record<string, string> = {}
  if (root !== '') {
    await Promise.all(BRAND_FILES.map(async b => {
      const text = await $.fs.read(`${root}/assets/brand/${b.file}${b.isSchemed ? `-on${scheme}` : ''}.svg`).catch(() => null)
      if (typeof text === 'string' && text.includes('<svg') && text.length <= 40_000) out[b.name] = text
    }))
  }
  paneBrands.set(scheme, out)
  return out
}

const paneLogos = new Map<string, string | null>()
async function paneLogoOf($: any, scheme: string) {
  if (paneLogos.has(scheme)) return paneLogos.get(scheme) ?? undefined
  const root = String($.plugin.root ?? '').replace(/[\\/]+$/, '')
  const text = root === '' ? null : await $.fs.read(`${root}/assets/brand/savepoint-icon-on${scheme}.svg`).catch(() => null)
  const svg = typeof text === 'string' && text.includes('<svg') && text.length <= 20_000 ? text : null
  paneLogos.set(scheme, svg)
  return svg ?? undefined
}
