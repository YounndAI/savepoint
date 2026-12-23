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

import { usageKey } from './usage'
import type { NowState } from '../types'
import { baseName, cacheShownLeft, ctxShare, HOLD_WINDOW_MS, isAutoMode, isBanked, isBankPending, needsSave } from './core'
import { keptWarmOf, warmPausedUntil } from './warm'
import { flashOf, type Flash, type FlashKind } from './flash'
import { bumpTick, getAppScheme, getBank, getCache, getMeter, getNow, getRepos, getTheme, S, setAppScheme, setTheme, updateNow } from './shared'
import { bandVerdict, derive, type FailKey, refreshJobOf, shownState, type Snapshot, type Verdict, type View, view } from './state'
import { auraStemOf, bandWordsOf, cacheViewOf, type CacheView } from './band-pure'
import { schemeFor, type Scheme, STATE_KEYS, type StateKey } from './theme'
import { noteCompact } from './diag'
import { langKey, t, ts, type MessageRef } from './i18n/index'
import { backgroundOf } from './working'

const FAILED_MS = 10 * 60_000

export const COMPACTING_MAX_MS = 10 * 60 * 1000
export function isCompactingNow(at: number) {
  return S.isCompacting && at - S.compactingSince < COMPACTING_MAX_MS
}
export function setCompacting($: any, isOn: boolean) {
  S.isCompacting = isOn
  if (isOn) S.compactingSince = Date.now()
  void stateChanged($).catch(() => undefined)
}

export async function snapshot($: any): Promise<Snapshot> {
  const [meter, cache, bank, repos, now] = await Promise.all([getMeter($), getCache($), getBank($), getRepos($), getNow($).catch(() => null)])
  const at = Date.now()
  const job = refreshJobOf(S.refreshStep)
  const isPending = isBankPending(bank, at)
  const isSaved = isBanked(bank)
  const agentEdits = isSaved ? 0 : (bank.agentEdits ?? []).length
  const edits = isSaved ? 0 : agentEdits > 0 ? (bank.edits ?? []).length : Math.max(1, (bank.edits ?? []).length)
  const heldAt = bank.heldAt ?? S.heldAtMem
  const isHeld = heldAt !== null && at - heldAt <= HOLD_WINDOW_MS && !isBanked(bank)
  const failed = S.failed !== null && at - S.failed.at < FAILED_MS ? { reason: S.failed.reason } : null
  const share = ctxShare(meter)
  return {
    ctx: share,
    ctxTokens: meter?.ctxTokens ?? null,
    cacheLeft: cacheShownLeft(cache, at),
    cacheTtl: cache.ttlMs ?? null,
    lastReplyAt: (cache as any).lastReplyAt ?? null,
    isWarming: S.isWarming,
    keptWarm: keptWarmOf(S.opts.keepWarm, now, cacheShownLeft(cache, at), at, cache.ttlMs),
    edits,
    agentEdits,
    uncommitted: repos.dirty,
    unchecked: Number(repos.unchecked) || 0,
    savedAt: bank.lastBankAt,
    step: job?.step ?? (isCompactingNow(at) ? 'compacting' : isPending || S.isForking ? 'saving' : null),
    stepIndex: job?.index ?? null,
    stepCount: job?.count ?? null,
    isCold: job === null && isPending && !S.isForking,
    isSaveQueued: job === null && isPending && !S.isForking && S.bankTurnId === null && now?.turnStartedAt != null,
    isModelSave: S.isForking && S.isModelSave,
    modelSaveWhy: S.isForking && S.isModelSave ? S.modelSaveWhy : null,
    heldEdits: isHeld ? edits : null,
    paused: S.autoPausedUntilBelow ? { share: share ?? 0 } : null,
    failed,
    restoredAt: bank.reprimedAt,
    sourceSavedAt: typeof bank.restoredSaveAt === 'number' ? bank.restoredSaveAt : null,
    chatGrew: typeof meter?.ctxTokens === 'number' && needsSave(bank, meter.ctxTokens),
    warmPausedUntil: warmPausedUntil(),
    isAutoSave: isAutoMode(S.opts.bankMode),
    isAheadOn: isAutoMode(S.opts.bankMode) && S.opts.saveAhead !== 'off',
    isSaveOff: S.opts.bankMode === 'off',
    restoredFile: bank.lastReprimePath ? baseName(bank.lastReprimePath) : bank.carriedFrom ? baseName(bank.carriedFrom) : null,
    carriedFrom: bank.carriedFrom ? baseName(bank.carriedFrom) : null,
    background: backgroundOf(S.work, at),
    suggest: false,
    savePoint: S.opts.autoBankAt,
    at,
  }
}

export async function schemeNow($: any): Promise<Scheme> {
  const row = await getTheme($).catch(() => null)
  const app = await getAppScheme($).catch(() => null)
  const scheme = schemeFor(S.opts.appearance, row, app)
  if (scheme !== lastScheme) noteCompact('theme', `appearance ${S.opts.appearance} app ${app ?? 'unknown'} row ${row ?? 'none'} scheme ${scheme}`)
  lastScheme = scheme
  return scheme
}
let lastScheme: Scheme | null = null

export async function noteAppScheme($: any, dark: unknown): Promise<boolean> {
  if (typeof dark !== 'boolean') return false
  const next: Scheme = dark ? 'dark' : 'light'
  const prev = await getAppScheme($).catch(() => null)
  if (prev === next) return false
  await setAppScheme($, next)
  return true
}

export async function refreshTheme($: any, isFirst = false): Promise<boolean> {
  const rows: any[] = await $.config.list().catch(() => [])
  const row = Array.isArray(rows) ? rows.find(x => x?.key === 'theme') : undefined
  let isChanged = false
  if (row && row.value !== undefined && row.value !== null) {
    const value = String(row.value)
    if (isFirst || value !== (await getTheme($).catch(() => null))) {
      await setTheme($, value)
      isChanged = true
    }
  }
  return isChanged
}

function previewSnap(s: Snapshot, state: StateKey): Snapshot {
  return { ...s, background: state === 'working' ? { n: 2, finished: 0 } : s.background, ctx: 78, edits: 12, uncommitted: 3, heldEdits: 9, cacheLeft: 4 * 60_000, stepIndex: 2, stepCount: 5, paused: { share: 82 }, failed: { reason: 'not-finished' }, restoredFile: s.restoredFile ?? 'save.md', savedAt: s.at - 6 * 60_000 }
}

export async function setPreview($: any, arg: string) {
  const key = arg.trim().toLowerCase()
  if (key === 'ruler') {
    S.preview = 'ruler'
    await stateChanged($)
    return t('band.preview.ruler')
  }
  if (key === '' || key === 'off') {
    S.preview = null
    await stateChanged($)
    return t('band.preview.off')
  }
  const i = STATE_KEYS.indexOf(key as StateKey)
  const next = key === 'next' ? STATE_KEYS[(STATE_KEYS.indexOf((S.preview ?? '') as StateKey) + 1) % STATE_KEYS.length] : i >= 0 ? STATE_KEYS[i] : undefined
  if (!next) return t('band.preview.unknown', { states: STATE_KEYS.join(t('sep.list')) })
  S.preview = next
  await stateChanged($)
  return t('band.preview.on', { state: next })
}

export { bandWordsOf, cacheViewOf, type CacheView }
type Model = { key: string; state: StateKey; v: View; scheme: Scheme; isRuler: boolean; verdict0: Verdict | null; verdict: Verdict | null; verdictFull: Verdict | null; savedAt: number | null; cache: CacheView; artStem: string }
let model: Model | null = null

export async function refreshModel($: any): Promise<boolean> {
  const s = await snapshot($)
  const preview = STATE_KEYS.find(k => k === S.preview)
  const isRuler = S.preview === 'ruler'
  const isWorking = (await getNow($).catch(() => null))?.turnStartedAt != null
  const state: StateKey = isRuler ? 'saved' : (preview ?? shownState(model?.state ?? null, derive(s), isWorking))
  const v: View = isRuler ? rulerView(state) : view(state, preview ? previewSnap(s, preview) : s)
  const scheme = await schemeNow($)
  const vs = preview ? previewSnap(s, preview) : s
  const { verdict0, verdict, cache } = bandWordsOf(state, v, vs, S.opts, isWorking, isRuler)
  const artStem = auraStemOf(state, vs)
  const key = JSON.stringify([state, artStem, v, verdict0, verdict, cache, scheme, isRuler, S.menuView, S.saves?.at ?? 0, S.isTabsFailed, S.flash, S.queuedAction, S.lastPick, S.applied, S.savesScope, S.savesPage, S.menuHover, S.menuFocus, bandHoverNow(Date.now()), (S.notes ?? []).map(n => n.line), S.opts, S.isNoteWriting, S.isPaused, S.isBandHidden, S.paneHover, S.paneArmed && isArmFresh(S.paneArmedAt), S.paneSaves?.rev ?? -1, S.paneSession?.rev ?? -1, S.sessQuery, S.paneQuery, S.longRun, isArmFresh(S.paneDeleteArmedAt) ? S.paneDeleteArmed : null, S.sessionFolder, (S.paneFolders ?? []).map(f => `${f.path}:${f.isUsed}`), S.paneTab, S.paneSaves?.page ?? 0, isFlashShown(), S.notesPage, isUndoShown() ? S.undo?.at : 0, usageKey(Date.now(), S.opts.usagePrompt !== 'off'), langKey()])
  const isChanged = model?.key !== key
  model = { key, state, v, scheme, isRuler, verdict0, verdict, verdictFull: isRuler ? null : bandVerdict(state, verdict0, []), savedAt: s.savedAt, cache, artStem }
  return isChanged
}

function rulerView(state: StateKey): View {
  const detail = t('band.ruler.facts')
  const detailShort = ts('band.ruler.facts')
  return { state, word: t('band.ruler.word'), sentence: t('band.ruler.l1'), sentenceShort: t('band.ruler.short'), detail, detailShort, facts: [{ id: 'note', text: detail }], factsShort: [{ id: 'note', text: detailShort }], action: null }
}

export function getModel() {
  return model
}

export const TIP_MS = 3_000
export function bandHoverNow(at: number) {
  return S.bandHover !== null && at - S.bandHoverAt < TIP_MS ? S.bandHover : null
}

export async function stateChanged($: any) {
  if (await refreshModel($).catch(() => true)) await bumpTick($)
}

export async function setNow($: any, change: (n: NowState) => NowState) {
  await updateNow($, change)
  await stateChanged($)
}

export async function setFailed($: any, reason: Exclude<FailKey, 'unknown'> | null) {
  S.failed = reason === null ? null : { reason, at: Date.now() }
  await stateChanged($)
}

export const FLASH_MS = 5_000
export const HOP_ARM_MS = 20_000
export function isArmFresh(at: number) {
  return Date.now() - at < HOP_ARM_MS
}
export const SAVING_MS = 120_000

export type { Flash, FlashKind } from './flash'
export function setFlash(id: string, label: MessageRef, kind: FlashKind, at?: number) {
  const f = flashOf(id, label, kind, at)
  S.flash = f
  return f
}
export function flashKind(f: { id: string; label: string; at?: number; kind?: FlashKind } | null | undefined): FlashKind | null {
  if (!f) return null
  return f.kind ?? 'info'
}
export function flashMsOf(id: string | undefined, kind?: FlashKind | null) {
  return id === 'hop' ? HOP_ARM_MS : id === 'save' && kind === 'pending' ? SAVING_MS : FLASH_MS
}
export function isFlashShown() {
  return S.flash !== null && (S.flash.at === undefined || Date.now() - S.flash.at < flashMsOf(S.flash.id, flashKind(S.flash)))
}

export const UNDO_MS = 8_000
export function isUndoShown() {
  return S.undo !== null && Date.now() - S.undo.at < UNDO_MS
}
