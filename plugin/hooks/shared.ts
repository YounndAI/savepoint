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

import { atom, read, update } from 'claude-code'

import type { BankState, CacheState, MeterState, NowState, ReposState } from '../types'
import { DEFAULT_OPTIONS, type Options } from './core'
import type { Flash } from './flash'
import type { Note } from './save'
import type { SaveRow, SavesView } from './saves'
import type { SessionView } from './session-view'
import type { HopId, SavesQuery, SavesScope, SessionQuery } from './views'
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
export const SETTINGS_KEY = 'settings'
export const SEND_CHOICE_KEY = 'send-choice'

const reposAtom = atom({ plugin: 'savepoint', key: 'repos' } as const, { roots: [], dirty: 0, unchecked: 0, checkedAt: null })
const themeAtom = atom({ plugin: 'savepoint', key: 'theme' } as const, null)
const appSchemeAtom = atom({ plugin: 'savepoint', key: 'appScheme' } as const, null)

export type ChatJob = 'save' | 'refresh' | 'warm'

export const S: {
  opts: Options
  ticker: { cancel: () => void } | undefined
  queue: Promise<unknown>
  heldAtMem: number | null
  bankTurnId: string | null
  reprimeFile: string | null
  isReprimeDue: boolean
  autoPausedUntilBelow: boolean
  lastTypedAt: number
  turnSince: number | null
  chatJob: ChatJob | null
  chatJobAt: number
  chatGen: number
  heldSave: string | null
  aheadFails: number
  tickAt: number
  wokeAt: number
  myReprime: string | null
  sessionRoot: string | null
  sessionFolder: string | null
  hopKind: HopId | null
  folderMovedFrom: string | null
  preSaveText: string | null
  turnSavePath: string | null
  lastPick: { effort: string | null; isRouted: boolean } | null
  paneDeleteArmed: string | null
  paneDeleteArmedAt: number
  paneArmedAt: number
  namedAt: number | null
  paneSession: SessionView | null
  sessQuery: SessionQuery
  paneQuery: SavesQuery
  longRun: string | null
  paneFolders: { id: string; label: string; path: string; isUsed: boolean; isSettings: boolean }[] | null
  isSessionFolderRead: boolean
  sessionId8: string | null
  isForking: boolean
  isCompacting: boolean
  compactingSince: number
  refreshStep: string | null
  tailFile: string | null
  failed: { reason: string; at: number } | null
  queuedAction: string | null
  preview: string | null
  isWarming: boolean
  menuView: string | null
  notes: { stamp: string; text: string; line: string }[] | null
  flash: Flash | null
  applied: string | null
  savesScope: 'project' | 'all'
  savesPage: number
  bandHover: string | null
  bandHoverAt: number
  tipTicker: { cancel(): void } | null
  menuHover: string | null
  menuFocus: string | null
  isNoteWriting: boolean
  isPaused: boolean
  isBandHidden: boolean
  paneHover: string | null
  paneArmed: boolean
  paneSaves: { rows: SaveRow[]; count: number; folder: string; page: number; pages: number; latestMs: number | null; isUnreadable?: boolean; rev: number; scope?: SavesScope; counts?: Partial<Record<SavesScope, number>>; folders?: Partial<Record<SavesScope, string>> } | null
  isSavesStale: boolean
  paneTab: string | null
  notesPage: number
  undo: { kind: 'setting' | 'note'; label: string; at: number; field?: string; old?: string; value?: string; first?: string; note?: Note; index?: number } | null
  isTabsFailed: boolean
  projectFolder?: { root: string; path: string | null }
  isShortChat: boolean | null
  lastCheck: string | null
  touched: string[]
  background: string[] | null
  work: WorkTrack
  isMenuRestored: boolean
  saves: SavesView | null
  isHopSeed: boolean
  isCompactSeed: boolean
  hopCheckedPath: string | null
  hopCheckedBy: 'clear' | 'compact' | null
  reprimeText: string | null
  compactPending: { at: number; result: 'done' | 'skip' | null; why: string; whyLog?: string } | null
  hopNonce: string | null
  queuedCompactAt: number | null
  personAt: number
  isModelSave: boolean
  modelSaveWhy: 'cold' | 'short' | null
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
  turnSince: null,
  chatJob: null,
  chatJobAt: 0,
  chatGen: 0,
  heldSave: null,
  aheadFails: 0,
  tickAt: 0,
  wokeAt: 0,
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
  touched: [],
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
  queuedCompactAt: null,
  personAt: 0,
}

const PING_MAX_MS = 3 * 60_000
export function isPingRunning() {
  return (S.isWarming || S.chatJob === 'warm') && Date.now() - S.chatJobAt < PING_MAX_MS
}
export function isChatBusy(job: ChatJob) {
  const isSaveReading = S.isForking && !(job === 'warm' && S.isModelSave)
  return S.chatJob === 'save' || S.chatJob === 'refresh' || isSaveReading || S.refreshStep !== null || isPingRunning()
}
export function claimChat(job: ChatJob) {
  if (isChatBusy(job)) return false
  S.chatJob = job
  S.chatJobAt = Date.now()
  return true
}
export function freeChat(job: ChatJob) {
  if (S.chatJob === job) S.chatJob = null
}
export function isTurnOpen(now: Pick<NowState, 'turnStartedAt'>) {
  return S.turnSince !== null || now.turnStartedAt !== null
}

export async function chatNow($: any) {
  return `${S.chatGen}:${String(await Promise.resolve().then(() => $.session.id()).catch(() => ''))}`
}
export async function isSameChat($: any, chat: string | undefined) {
  if (chat === undefined) return true
  const now = await chatNow($)
  return now === chat || (now.split(':')[0] === chat.split(':')[0] && (now.endsWith(':') || chat.endsWith(':')))
}

export function enqueue(job: () => Promise<unknown>) {
  S.queue = S.queue.then(job).catch(() => undefined)
}

export async function bumpTick($: any) {
  await update($, tickAtom, n => (n + 1) % 1_000_000)
}

export async function updateNow($: any, change: (n: NowState) => NowState) {
  await update($, nowAtom, change)
}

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
