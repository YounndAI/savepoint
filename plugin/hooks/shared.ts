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

// Atoms and the one mutable module-state object. An imported `let` cannot be
// reassigned from another module, so every value more than one module writes
// lives on S.

import { atom, read, update } from 'claude-code'

import type { BankState, CacheState, MeterState, NowState, ReposState } from '../types'
import { DEFAULT_OPTIONS, type Options } from './core'
import type { Flash } from './flash'
import type { HopId } from './views'
import { emptyTrack, type WorkTrack } from './working'

const meterAtom = atom({ plugin: 'savepoint', key: 'meter' } as const, null)
const cacheAtom = atom({ plugin: 'savepoint', key: 'cache' } as const, {
  lastMainAt: null,
  ttlMs: null,
  firstRead: 0,
  firstWrite: 0,
  lastSpawnWrite: null,
  lastGapMs: null,
  ttlFromEngine: false,
})
const nowAtom = atom({ plugin: 'savepoint', key: 'now' } as const, {
  turnStartedAt: null,
  idleSince: null,
  lastTurnMs: null,
  waitingSince: null,
})
const bankAtom = atom({ plugin: 'savepoint', key: 'bank' } as const, {
  lastBankAt: null,
  lastBankPath: null,
  lastEditAt: null,
  lastEditPath: null,
  heldAt: null,
  heldForEditAt: null,
  bankPendingAt: null,
  lastAutoBankAt: null,
  reprimedAt: null,
})
const tickAtom = atom({ plugin: 'savepoint', key: 'tick' } as const, 0)
// savepoint's settings in $.store (they win over the config; menu.tsx applies them).
export const SETTINGS_KEY = 'settings'
// "Start from the save" on its own key (hop.ts reads it first).
export const SEND_CHOICE_KEY = 'send-choice'

// Repo roots of files this session edited, and their uncommitted file count.
const reposAtom = atom({ plugin: 'savepoint', key: 'repos' } as const, { roots: [], dirty: 0, unchecked: 0, checkedAt: null })
// The /config theme row, kept so a reload draws the right scheme at once.
const themeAtom = atom({ plugin: 'savepoint', key: 'theme' } as const, null)
// The desktop app's light or dark mode, as a click layer last reported it
// (null until one does); in $.state so the first draw after a reload has it.
const appSchemeAtom = atom({ plugin: 'savepoint', key: 'appScheme' } as const, null)

export const S: {
  opts: Options
  ticker: { cancel: () => void } | undefined
  queue: Promise<unknown>
  heldAtMem: number | null
  bankTurnId: string | null
  reprimeFile: string | null // set just before a compaction runs
  isReprimeDue: boolean
  autoPausedUntilBelow: boolean
  lastTypedAt: number // prompt box edits; the desktop may not raise them
  myReprime: string | null
  sessionRoot: string | null
  sessionFolder: string | null // this session's own save folder, or null for the settings' folder
  hopKind: HopId | null // how this chat was continued, an id (views.ts HOP_DISK holds its words on disk)
  folderMovedFrom: string | null // the living save in the folder this session just left
  preSaveText: string | null // the save as it was before an in-turn save rewrote it
  turnSavePath: string | null // the file an in-turn save was told to write
  lastPick: { effort: string | null; isRouted: boolean } | null // the last turn's effort or route choice, for the band
  paneDeleteArmed: string | null // the save whose Delete asks again (pane Saves)
  paneDeleteArmedAt: number // when that ask began (HOP_ARM_MS window)
  paneArmedAt: number // when Uninstall's ask began
  namedAt: number | null // when a message named its save (prompt.submit); prompt.context adds no other
  paneSession: import('./session-view').SessionView | null // the Session tab's data
  sessQuery: import('./views').SessionQuery // the Session tab's view: sub-view, filters, picked session, page
  paneQuery: import('./views').SavesQuery // the Saves tab's view: scope, sort, day, tags, find, page
  longRun: string | null // the band's long-run line (session, day, sessions, hops, saves), once the work has hops
  paneFolders: { id: string; label: string; path: string; isUsed: boolean; isSettings: boolean }[] | null // the pane's "Where saves go" rows
  isSessionFolderRead: boolean // the stored folder was read once for this session
  sessionId8: string | null
  isForking: boolean
  isCompacting: boolean // a main-thread compaction is running (band shows Compacting)
  compactingSince: number // when it started (a deadline for a hook that never settles)
  refreshStep: string | null
  tailFile: string | null
  failed: { reason: string; at: number } | null // the last job's failure, until retried or 10 minutes pass
  queuedAction: string | null // a band press made while Claude works runs when the turn ends
  preview: string | null // /savepoint show <state>: the band draws that state for review
  isWarming: boolean // a keep-warm ping is running
  menuView: string | null // the Menu drawer: null closed, 'home', 'note', 'saves' or 'setup:<card>'
  notes: { stamp: string; text: string; line: string }[] | null // kept notes, loaded when the note view opens
  flash: Flash | null // a menu button's in-place confirmation, until the next press (or a few seconds when it has `at`)
  applied: string | null // the setting just changed, tagged Applied in its row
  savesScope: 'project' | 'all' // All saves: this project or every project
  savesPage: number // All saves page, from 0
  bandHover: string | null // the band icon button under the pointer (its tooltip shows)
  bandHoverAt: number // when it was set: a tooltip shows for TIP_MS at most
  tipTicker: { cancel(): void } | null // clears an expired band hover (register.tsx)
  menuHover: string | null // the drawn menu region under the pointer
  menuFocus: string | null // the drawn menu region the keys have focused
  isNoteWriting: boolean // the prompt box was given "/save-note " for a new note
  isPaused: boolean // the footer switch is off: no automatic saves (keep warm runs on its own setting)
  isBandHidden: boolean // the footer hid the band
  paneHover: string | null // the settings pane region under the pointer
  paneArmed: boolean // the pane's Uninstall asks again
  paneSaves: { rows: import('./saves').SaveRow[]; count: number; folder: string; page: number; pages: number; latestMs: number | null; isUnreadable?: boolean; rev: number; scope?: import('./views').SavesScope; counts?: Partial<Record<import('./views').SavesScope, number>>; folders?: Partial<Record<import('./views').SavesScope, string>> } | null // the pane's saves of one scope, every row (built by toPaneSaves, pane.tsx)
  isSavesStale: boolean // a save landed; the tick reloads the open save lists (register.tsx)
  paneTab: string | null // the pane's active tab (also in $.store 'pane-tab')
  notesPage: number // Notes view page, from 0
  undo: { kind: 'setting' | 'note'; label: string; at: number; field?: string; old?: string; value?: string; first?: string; note?: import('./save').Note; index?: number } | null // the last change, undoable for a few seconds; its words are made when drawn (pane-scenes.ts undoWords) from field and value, or the note's first line
  isTabsFailed: boolean // the desktop refused the tabs Client; fall back to buttons
  projectFolder?: { root: string; path: string | null } // this project's custom folder, cached per root (folders.ts)
  isShortChat: boolean | null // the chat is short enough that a save skips the cache (save.ts SHORT_CHAT_CHARS)
  lastCheck: string | null // the chat's last test, build or type-check command and how it ended (Facts)
  background: string[] | null // in-flight background work from the last Stop (Facts)
  work: WorkTrack // the running background tasks, for the Working state (working.ts)
  isMenuRestored: boolean // the drawer view was read back after a settings reload
  saves: import('./saves').SavesView | null // the Saves view's data, loaded when it opens
  isHopSeed: boolean // the due save came from a session hop, not a compaction
  isCompactSeed: boolean // the due save came from Compact and continue (notes ride with it)
  hopCheckedPath: string | null // the save the continue-here button's first press accepted
  hopCheckedBy: 'clear' | 'compact' | null // Continue here by, as it was at that first press
  reprimeText: string | null // the exact save text checked at the press; carried instead of a later read
  compactPending: { at: number; result: 'done' | 'skip' | null; why: string; whyLog?: string } | null // a Compact and continue on its way, and its hook's verdict
  hopNonce: string | null // this chat's own Clear and continue ticket (hop.ts)
  isModelSave: boolean // the running background save is written by saveModel from the transcript
  modelSaveWhy: 'cold' | 'short' | null // why the save model writes it
} = {
  opts: { ...DEFAULT_OPTIONS },
  ticker: undefined,
  queue: Promise.resolve(),
  heldAtMem: null,
  bankTurnId: null,
  reprimeFile: null,
  isReprimeDue: false,
  autoPausedUntilBelow: false,
  lastTypedAt: 0,
  myReprime: null,
  sessionRoot: null,
  sessionFolder: null,
  paneFolders: null,
  paneSession: null,
  sessQuery: { sub: 'timeline', tl: 'all', arc: 'all', pick: null, order: 'newest', page: 0 },
  paneQuery: { scope: 'project', sort: 'newest', day: null, tags: [], find: null, tagStart: 0, page: 0 },
  longRun: null,
  namedAt: null,
  paneDeleteArmed: null,
  paneDeleteArmedAt: 0,
  paneArmedAt: 0,
  preSaveText: null,
  turnSavePath: null,
  lastPick: null,
  hopKind: null,
  folderMovedFrom: null,
  isSessionFolderRead: false,
  sessionId8: null,
  isForking: false,
  isCompacting: false,
  compactingSince: 0,
  refreshStep: null,
  tailFile: null,
  failed: null,
  queuedAction: null,
  preview: null,
  isWarming: false,
  isModelSave: false,
  modelSaveWhy: null,
  menuView: null,
  saves: null,
  isTabsFailed: false,
  isShortChat: null,
  lastCheck: null,
  background: null,
  work: emptyTrack(),
  bandHover: null,
  bandHoverAt: 0,
  tipTicker: null,
  menuHover: null,
  menuFocus: null,
  isNoteWriting: false,
  isPaused: false,
  isBandHidden: false,
  paneHover: null,
  paneArmed: false,
  paneSaves: null,
  isSavesStale: false,
  paneTab: null,
  notesPage: 0,
  undo: null,
  flash: null,
  notes: null,
  applied: null,
  savesScope: 'project',
  savesPage: 0,
  isMenuRestored: false,
  isHopSeed: false,
  isCompactSeed: false,
  hopCheckedPath: null,
  hopCheckedBy: null,
  reprimeText: null,
  compactPending: null,
  hopNonce: null,
}

export function enqueue(job: () => Promise<unknown>) {
  S.queue = S.queue.then(job).catch(() => undefined)
}

// The redraw signal: model.ts bumps it only when the band's model changed.
export async function bumpTick($: any) {
  await update($, tickAtom, n => (n + 1) % 1_000_000)
}

export async function updateNow($: any, change: (n: NowState) => NowState) {
  await update($, nowAtom, change)
}

// Reads and writes go through here: the validator reads atoms only where
// they are declared.
export async function getMeter($: any): Promise<MeterState | null> {
  return read($, meterAtom)
}
export async function setMeter($: any, change: (x: MeterState | null) => MeterState | null) {
  await update($, meterAtom, change)
}
export async function getCache($: any): Promise<CacheState> {
  return read($, cacheAtom)
}
export async function setCache($: any, change: (x: CacheState) => CacheState) {
  await update($, cacheAtom, change)
}
export async function getNow($: any): Promise<NowState> {
  return read($, nowAtom)
}
export async function getBank($: any): Promise<BankState> {
  return read($, bankAtom)
}
export async function setBank($: any, change: (x: BankState) => BankState) {
  await update($, bankAtom, change)
}
export async function getRepos($: any): Promise<ReposState> {
  return read($, reposAtom)
}
export async function setRepos($: any, change: (x: ReposState) => ReposState) {
  await update($, reposAtom, change)
}
export async function getTick($: any): Promise<number> {
  return read($, tickAtom)
}
export async function getTheme($: any): Promise<string | null> {
  return read($, themeAtom)
}
export async function setTheme($: any, value: string | null) {
  await update($, themeAtom, () => value)
}
export async function getAppScheme($: any): Promise<'dark' | 'light' | null> {
  return read($, appSchemeAtom)
}
export async function setAppScheme($: any, value: 'dark' | 'light' | null) {
  await update($, appSchemeAtom, () => value)
}

export type { Flash, FlashKind } from './flash'
