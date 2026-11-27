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

// The settings pane. Drawn like the band's menu (svg-kit.ts): one picture with
// its hover marks, a transparent click layer (svg-hit.tsx).

import { caught, diag, noteCompact, writeDiag } from './diag'
import { getModel, isArmFresh, isFlashShown, isUndoShown, refreshModel, stateChanged } from './model'
import { applySetting, cacheOfModel, dockMenuData, dockSectionPress, endExample, finishOnboard, loadDockView, MENU_VERSION, menuPress, settleCount, undoLast } from './menu'
import { drawerTip, exportScene, settleScene } from './menu-scenes'
import { settle } from './settle'
import { warmNow } from './warm'
import { jevKeySource, openJevConfigure, peekJevKey } from './effort'
import { JEV_GET_URL, PANE_TAB_KEY, paneScene, paneSeg, TAB_ID, tabOf, tipFor, undoWords, type PaneData, type PaneLive } from './pane-scenes'
import { doctorArmed, doctorBusy, doctorPress, doctorRun, runDoctor } from './doctor'
import { SETUP_DEFAULTS, SETUP_STEPS, setupMove, setupScene, type SetupData } from './onboard-scenes'
import { reprimeName, submitBank } from './save'
import { openPath, openUrl, trashPath } from './open'
import { folderRows, scopeRoots, setProjectFolder, setSessionFolder } from './folders'
import { commitSave, ledgerRowsFor, noteSaveDeleted, updateSessionNote } from './vault'
import { itemsOf } from './ledger'
import { refreshSessionView, reviewPrompt } from './session-view'
import { newSessionPrompt } from './hop'
import { baseName, cacheShownLeft, ctxShare, DEFAULT_OPTIONS, normPath, winPath, type Options } from './core'
import { loadSaves, loadScope, type ScopeList } from './saves'
import { flashOf } from './flash'
import { BRAND_LINKS, brandCopyText } from './brand-pages'
import { bumpTick, getBank, getCache, getMeter, S } from './shared'
import { CELL, clickRegions, marksParts, palette, stillOf, withMarks, type Box, type Region, type VisBox } from './svg-kit'
import { togglePaused } from './footer'
import { langKey, percent, ref, snapshot, t } from './i18n/index'
import { archiveView, droppedIdOf, idsText, liftDropped, orderSessions, savesListView, timelineView, type DroppedItem, type SavesScope, type SavesSort, type SessionQuery } from './views'

const SCOPES: readonly SavesScope[] = ['session', 'project', 'global', 'custom', 'all']
const SORT_KEYS: readonly SavesSort[] = ['newest', 'oldest', 'largest', 'az']

// Confirm from isCopied, not from the promise resolving.
async function copyWith($: any, id: string, text: string) {
  const ok = await $.ui.copy({ text }).then((r: any) => r?.isCopied === true).catch(() => false)
  S.flash = flashOf(id, ok ? ref('flash.copied') : ref('flash.notCopied'), ok ? 'done' : 'refused', Date.now())
  if (!ok) await $.ui.toast(t('settings.say.copyFailed')).catch(() => undefined)
  return stateChanged($)
}

function sessionPages(q: SessionQuery) {
  const v = S.paneSession
  if (!v) return 1
  if (q.sub === 'timeline') return timelineView(v.events, q).pages
  if (q.sub === 'archive') return archiveView(v.archive, q).pages
  return 1
}

// Only what the tab shows acts: every id is checked against the view.
async function sessionPress($: any, id: string) {
  const v = S.paneSession
  if (!v) return
  const q = S.sessQuery
  const set = (next: Partial<SessionQuery>) => {
    S.sessQuery = { ...q, ...next }
    return stateChanged($)
  }
  if (id === 'sess-newer' || id === 'sess-older') return set({ page: Math.min(Math.max(0, q.page + (id === 'sess-older' ? 1 : -1)), sessionPages(q) - 1) })
  if (id.startsWith('sess-page:')) {
    const arg = id.slice(10)
    const page = arg === 'prev' ? q.page - 1 : arg === 'next' ? q.page + 1 : Number(arg)
    if (!Number.isFinite(page)) return
    return set({ page: Math.min(Math.max(0, page), sessionPages(q) - 1) })
  }
  if (id.startsWith('sess-sub:')) {
    const sub = id.slice(9)
    if (sub !== 'timeline' && sub !== 'archive' && sub !== 'dropped') return
    return set({ sub, page: 0 })
  }
  if (id.startsWith('sess-tl:')) {
    const tl = id.slice(8)
    if (tl !== 'all' && tl !== 'snaps' && tl !== 'hops') return
    return set({ tl, page: 0 })
  }
  if (id.startsWith('sess-arc:')) {
    const arc = id.slice(9)
    if (!['all', 'done', 'superseded', 'lifted', 'question'].includes(arc)) return
    return set({ arc: arc as SessionQuery['arc'], page: 0 })
  }
  if (id.startsWith('sess-order:')) {
    const order = id.slice(11)
    if (order !== 'newest' && order !== 'oldest') return
    return set({ order })
  }
  // A session row filters the timeline to it; pressed again, all sessions.
  if (id.startsWith('sess-pick:')) {
    const pick = id.slice(10)
    if (!v.infos.some(x => x.id8 === pick)) return
    return set({ pick: q.pick === pick ? null : pick, page: 0 })
  }
  if (id === 'sess-unpick') return set({ pick: null, page: 0 })
  if (id === 'sess-copy-id') return copyWith($, id, v.id8)
  if (id.startsWith('sess-copyid:')) {
    const id8 = id.slice(12)
    if (!v.infos.some(x => x.id8 === id8)) return
    return copyWith($, id, id8)
  }
  if (id === 'sess-copyall') return copyWith($, id, idsText(orderSessions(v.infos, q.order)))
  if (id.startsWith('sess-hopcopy:')) {
    const [, from, to] = id.split(':')
    if (!v.events.some(e => e.kind === 'hop' && e.from === from && e.to === to) || !to) return
    return copyWith($, id, to)
  }
  // Bring back: the first press arms, a second within 20 s lifts it in code
  // through the one save path. The model never edits ## Dropped.
  if (id.startsWith('sess-bring:')) {
    const it = v.dropped[Number(id.slice(11))]
    if (!it || !v.savePath) return
    const now = Date.now()
    if (!bringArmed || bringArmed.id !== id || now - bringArmed.at > BRING_CONFIRM_MS) {
      bringArmed = { id, at: now }
      S.flash = flashOf(id, ref('flash.pressBringBack'), 'armed', now)
      return stateChanged($)
    }
    bringArmed = null
    const why = await bringBack($, v.savePath, it)
    S.flash = flashOf(id, why ? ref('flash.notBroughtBack') : ref('flash.broughtBack'), why ? 'refused' : 'info', Date.now())
    await $.ui.toast(why ? bringFailed(why) : t('settings.say.broughtBack')).catch(() => undefined)
    await refreshSessionView($).catch(() => undefined)
    return stateChanged($)
  }
  if (id === 'sess-review') return reviewSession($)
  if (id === 'sess-copy' && v.savePath) return copyWith($, id, winPath(v.savePath))
  const path = id === 'sess-open-save' ? v.savePath : id === 'sess-open-note' ? v.notePath : id.startsWith('sess-row:') ? id.slice(9) : null
  if (!path) return
  if (id.startsWith('sess-row:') && !v.events.some(e => e.path === path)) return
  if (!(await $.fs.exists(path).catch(() => false))) return $.ui.toast(t('settings.say.gone')).catch(() => undefined)
  await openPath($, path)
  if (!id.startsWith('sess-row:')) S.flash = flashOf(id, id === 'sess-open-note' ? ref('flash.openedFile') : ref('flash.openedSave'), 'done', Date.now())
  return stateChanged($)
}

const BRING_CONFIRM_MS = 20_000
let bringArmed: { id: string; at: number } | null = null

// Lift a dropped item in code: mark it (lifted by [new]) with its ledger words
// as a new ruling, then commit through commitSave so the guard writes the
// ledger rows. Null on success, else why not, as an id.
export type BringFail = 'unread' | 'missing' | 'unwritten'
// One whole sentence per reason, so no language has to fit a stitched clause.
const bringFailed = (why: BringFail) => (why === 'unread' ? t('settings.say.bringFailed.unread') : why === 'missing' ? t('settings.say.bringFailed.missing') : t('settings.say.bringFailed.unwritten'))
export async function bringBack($: any, savePath: string, it: DroppedItem): Promise<BringFail | null> {
  const text = await $.fs.read(savePath).then((s: any) => String(s ?? '')).catch(() => null)
  if (text === null || text.trim() === '') return 'unread'
  const rows = await ledgerRowsFor($, savePath, text).catch(() => [])
  const did = droppedIdOf(it)
  const words = (did ? itemsOf(rows).get(did)?.text : undefined) ?? it.text
  const next = liftDropped(text, it, words)
  if (next === null) return 'missing'
  const r: any = await commitSave($, savePath, next, text, []).catch(() => null)
  if (!r || !r.ok) return 'unwritten'
  await updateSessionNote($, savePath).catch(() => undefined)
  noteCompact('pane', `bring back ${did ?? 'dropped item'}`)
  return null
}

// Claude walks the session's history and checks the save.
export async function reviewSession($: any) {
  const v = S.paneSession ?? (await refreshSessionView($).catch(() => null))
  if (!v || !v.savePath) {
    await $.ui.toast(t('settings.say.reviewNoSave')).catch(() => undefined)
    return false
  }
  const ok = await $.prompt.submit({ text: reviewPrompt(v), asUser: true }).then((r: any) => !(r && typeof r === 'object' && 'drop' in r)).catch(() => false)
  noteCompact('pane', ok ? 'session review sent' : 'session review not sent')
  S.flash = flashOf('sess-review', ok ? ref('flash.sent') : ref('flash.notSent'), ok ? 'done' : 'refused', Date.now())
  if (!ok) await $.ui.toast(t('settings.say.reviewFailed')).catch(() => undefined)
  await stateChanged($)
  return ok
}

export const PANE_ID = 'savepoint-settings'

// The one place S.paneSaves is built, so no field drops on the way. A load
// that threw is an unreadable folder, never "no saves". Each build bumps rev,
// which is in the redraw key, so a changed row at the same count still redraws.
let paneRev = 0
function toPaneSaves(sv: ScopeList | null): NonNullable<typeof S.paneSaves> {
  paneRev += 1
  if (!sv) return { rows: [], count: 0, folder: S.paneSaves?.folder ?? '', page: 0, pages: 1, latestMs: S.paneSaves?.latestMs ?? null, isUnreadable: true, rev: paneRev, scope: S.paneQuery.scope, counts: S.paneSaves?.counts, folders: S.paneSaves?.folders }
  const latest = sv.rows.reduce((m, r) => Math.max(m, r.mtimeMs), 0)
  const lv = savesListView(sv.rows, S.paneQuery, S.opts.savesPerPage)
  // A delete of the last row on a page moves back a page.
  S.paneQuery = { ...S.paneQuery, scope: sv.scope, page: lv.page }
  return { rows: sv.rows, count: sv.count, folder: sv.folder, page: lv.page, pages: lv.pages, latestMs: latest > 0 ? latest : null, isUnreadable: sv.isUnreadable, rev: paneRev, scope: sv.scope, counts: sv.counts, folders: sv.folders }
}

async function loadPaneSaves($: any) {
  const roots = await scopeRoots($).catch(() => ({ project: null, global: null }))
  const chain = [...(S.paneSession?.sessions ?? []), S.sessionId8 ?? ''].filter(Boolean)
  return loadScope($, S.paneQuery.scope, chain, roots.project, roots.global).catch(() => null)
}

// Only the newest reload applies; the drawer's list reloads only while on
// screen.
let reloadSeq = 0
export async function refreshSaveLists($: any) {
  const seq = ++reloadSeq
  const sv = await refreshSessionView($).catch(() => S.paneSession)
  if (seq !== reloadSeq) return
  S.paneSession = sv
  if (S.paneSaves) {
    const scope = S.paneQuery.scope
    const list = await loadPaneSaves($)
    if (seq !== reloadSeq) return
    if (list && !list.isUnreadable && S.paneQuery.scope === scope) S.paneSaves = toPaneSaves(list)
    S.paneFolders = await folderRows($, S.paneSaves?.folders?.session ?? S.paneSaves?.folder ?? '').catch(() => S.paneFolders)
  }
  if (S.saves && (S.menuView === 'saves' || S.menuView === 'all')) {
    const { scope, page } = S.saves
    const sv2 = await loadSaves($, scope, page).catch(() => null)
    if (sv2 && !sv2.isUnreadable && S.saves?.scope === scope && S.saves.page === page) {
      S.saves = sv2
      S.savesPage = sv2.page
    }
  }
  await stateChanged($)
}

// A save just landed: reload the open lists now, not at the next tick (up to
// 15 s later).
export async function reloadIfStale($: any) {
  if (!S.isSavesStale) return
  S.isSavesStale = false
  await refreshSaveLists($)
}

// Safety: open only a save listed on screen right now. That covers a custom
// save folder without trusting any other path.
export function isListedSave(path: string) {
  return (S.saves?.rows ?? []).some(r => r.path === path) || (S.paneSaves?.rows ?? []).some(r => r.path === path)
}

function isShownFolder(path: string) {
  return (S.paneFolders ?? []).some(f => f.path === path) || Object.values(S.paneSaves?.folders ?? {}).some(f => f === path)
}

// A toast that never throws (a host may answer it with no promise).
async function say($: any, text: string) {
  await Promise.resolve()
    .then(() => $.ui.toast(text))
    .catch(() => undefined)
}

// One redraw now: the model's redraw gate (model.ts) does not see the setup
// step, the welcome's hover or a key focus, so these changes bump the tick.
export async function redrawNow($: any) {
  await refreshModel($).catch(() => undefined)
  await bumpTick($)
}

// null shows the settings tabs; 0 to 6 a setup step; SETUP_STEPS the Done page.
let setupStep: number | null = null
let paneFocus: string | null = null
// History's switch, About's Doctor view, and Remove key's second press.
let historyView: 'session' | 'saves' = 'session'
let aboutView: 'about' | 'doctor' = 'about'
// Export and Settle: dock views over the tabs, opened from the drawer or a page.
let dockView: 'export' | 'settle' | null = null
export const dockViewNow = () => dockView
// The control last pressed, drawn pressed for PRESS_MS (see marksParts).
export const PRESS_MS = 350
let pressed: { id: string; at: number } | null = null
export function pressedNow(now = Date.now()) {
  return pressed && now - pressed.at < PRESS_MS ? pressed.id : null
}
function showPressed($: any, id: string) {
  const mine = { id, at: Date.now() }
  pressed = mine
  void bumpTick($).catch(() => undefined)
  void $.clock
    .sleep(PRESS_MS)
    .then(() => {
      if (pressed !== mine) return
      pressed = null
      return bumpTick($)
    })
    .catch(() => undefined)
}

export function setupStepNow() {
  return setupStep
}

export async function startSetup($: any, step = 0) {
  const isOpen = await openPane($, step)
  if (!isOpen) await say($, t('settings.say.setupFailed'))
  return isOpen
}

// Exactly SETUP_DEFAULTS, through the normal settings path; nothing else
// changes. Returns whether every one now holds.
export async function useDefaults($: any) {
  for (const [field, value] of SETUP_DEFAULTS) {
    const g = paneSeg(field)
    if (!g) continue
    await applySetting($, { field, label: g.label, hint: g.hint, options: g.options, isNumber: g.isNumber }, value)
  }
  const ok = SETUP_DEFAULTS.every(([field, value]) => String((S.opts as any)[field]) === value)
  // Three changes at once: one Undo would only undo the last, so none is offered.
  S.undo = null
  S.applied = null
  noteCompact('pane', `setup defaults ${ok ? 'applied' : 'not all applied'}`)
  if (ok) await say($, t('settings.say.defaults', { pct: percent(Number(SETUP_DEFAULTS.find(([f]) => f === 'autoBankAt')?.[1] ?? 75)) }))
  await redrawNow($)
  return ok
}

// Setting changes go through the dock's own set: path (paneMessage).
async function setupPress($: any, id: string) {
  const step = setupStep ?? 0
  if (id === 'ob-defaults') {
    // Answered only when every default applied; otherwise the step stays
    // (applySetting has already toasted which setting failed).
    if (!(await useDefaults($))) return redrawNow($)
    setupStep = SETUP_STEPS
    paneFocus = null
    await finishOnboard($)
    return redrawNow($)
  }
  if (id === 'ob-folder:project') {
    // Already the folder in use: say so, never a dead press.
    if (S.sessionFolder === null) return say($, t('settings.say.folderSame'))
    const why = await setSessionFolder($, null)
    await say($, why ?? t('settings.say.folderProject'))
    return refreshSaveLists($)
  }
  if (id === 'ob-folder:other' || id === 'ob-change') {
    const r: any = await $.prompt.fill({ text: '/savepoint folder ' }).catch(() => null)
    const ok = r !== null && r?.isFilled !== false
    await say($, ok ? t('settings.say.folderFill') : t('settings.say.folderFillFailed'))
    return redrawNow($)
  }
  const mv = setupMove(id, step)
  if (!mv) return
  setupStep = mv.step
  paneFocus = null
  S.undo = null
  S.applied = null
  if (mv.finish) await finishOnboard($)
  noteCompact('pane', `setup ${id} -> ${mv.step === null ? 'settings' : mv.step}`)
  return redrawNow($)
}

export async function openPane($: any, setup: number | null = null): Promise<boolean> {
  setupStep = setup
  paneFocus = null
  dockView = null
  S.paneSession = await refreshSessionView($).catch(() => null)
  S.paneSaves = toPaneSaves(await loadPaneSaves($))
  S.paneFolders = await folderRows($, S.paneSaves.folders?.session ?? S.paneSaves.folder).catch(() => null)
  S.paneArmed = false
  if (S.paneTab === null) S.paneTab = tabOf(await $.store.get(PANE_TAB_KEY).catch(() => null))
  await refreshPaneLive($)
  await peekJevKey($).catch(() => undefined)
  noteCompact('pane', 'open')
  const isOpen = await $.ui
    .open({ id: PANE_ID, title: 'savepoint', focus: true, closeOnEscape: true })
    // A resolved { isPlaced: false } means the host left the pane undrawn.
    .then((r: any) => {
      if (r?.isPlaced === false) noteCompact('pane', `not placed: ${String(r?.reason ?? '').slice(0, 120)}`)
      return r?.isPlaced !== false
    })
    .catch((err: any) => {
      noteCompact('pane', `open failed: ${String(err?.message ?? err).slice(0, 160)}`)
      return false
    })
  await stateChanged($)
  return isOpen
}

// Find goes through the prompt box because keys never reach the pane.
export async function findSaves($: any, words: string) {
  const find = words.trim().slice(0, 80)
  S.paneQuery = { ...S.paneQuery, find: find === '' ? null : find, page: 0 }
  S.paneTab = TAB_ID.History
  historyView = 'saves'
  setupStep = null
  if (S.paneSaves === null) await openPane($)
  else await redrawNow($)
  void $.store.set(PANE_TAB_KEY, TAB_ID.History).catch(() => undefined)
  if (find === '') return t('settings.say.findCleared')
  const n = S.paneSaves ? savesListView(S.paneSaves.rows, S.paneQuery, S.opts.savesPerPage).matched.length : 0
  return t('settings.say.found', { n, words: find })
}

async function savesPress($: any, id: string) {
  const q = S.paneQuery
  const rows = S.paneSaves?.rows ?? []
  const set = (next: Partial<typeof q>) => {
    S.paneQuery = { ...q, ...next }
    return stateChanged($)
  }
  if (id.startsWith('saves-scope:')) {
    const scope = id.slice(12) as SavesScope
    if (!SCOPES.includes(scope) || scope === q.scope) return
    S.paneQuery = { ...q, scope, page: 0, tagStart: 0 }
    const list = await loadPaneSaves($)
    if (!list) {
      S.paneQuery = q
      return $.ui.toast(t('settings.say.scopeFailed')).catch(() => undefined)
    }
    S.paneSaves = toPaneSaves(list)
    return stateChanged($)
  }
  if (id.startsWith('saves-sort:')) {
    const sort = id.slice(11) as SavesSort
    if (!SORT_KEYS.includes(sort)) return
    return set({ sort, page: 0 })
  }
  if (id.startsWith('saves-day:')) {
    const day = id.slice(10)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return
    return set({ day: q.day === day ? null : day, page: 0 })
  }
  if (id === 'saves-day-x') return set({ day: null, page: 0 })
  if (id === 'saves-find-x') return set({ find: null, page: 0 })
  if (id === 'saves-clear') return set({ day: null, tags: [], find: null, page: 0, tagStart: 0 })
  if (id === 'saves-find') {
    const r: any = await $.prompt.fill({ text: '/savepoint find ' }).catch(() => null)
    const ok = r !== null && r?.isFilled !== false
    if (!ok) await $.ui.toast(t('settings.say.findFillFailed')).catch(() => undefined)
    else await $.ui.toast(t('settings.say.findFill')).catch(() => undefined)
    return stateChanged($)
  }
  if (id.startsWith('saves-tag:')) {
    const tag = id.slice(10)
    if (q.tags.includes(tag)) return set({ tags: q.tags.filter(t => t !== tag), page: 0 })
    if (!rows.some(r => (r.tags ?? []).includes(tag))) return
    return set({ tags: [...q.tags, tag], page: 0 })
  }
  if (id.startsWith('saves-tagmore:')) {
    const n = Number(id.slice(14))
    return Number.isFinite(n) && n >= 0 ? set({ tagStart: n }) : undefined
  }
  if (id.startsWith('saves-page:') || id === 'saves-newer' || id === 'saves-older') {
    const lv = savesListView(rows, q, S.opts.savesPerPage)
    const arg = id.startsWith('saves-page:') ? id.slice(11) : id === 'saves-newer' ? 'prev' : 'next'
    const page = arg === 'prev' ? lv.page - 1 : arg === 'next' ? lv.page + 1 : Number(arg)
    if (!Number.isFinite(page)) return
    return set({ page: Math.min(Math.max(0, page), lv.pages - 1) })
  }
}

// The last pane picture, reused while nothing it shows changes (see menu.tsx).
type Drawn = { key: string; svg: string; regions: Region[]; vis: Record<string, VisBox>; cards: Box[]; texts: Box[]; h: number }
let lastPane: Drawn | null = null

// What the live tiles read, refreshed off the draw path. Only tracked data;
// never money.
type LiveRead = { ctx: number | null; lastMainAt: number | null; seededAt: number | null; ttlFromEngine: boolean; ttl: number | null; lastName: string | null; at: number }
let liveRead: LiveRead | null = null
let liveBusy = false
const LIVE_MS = 15_000

export async function refreshPaneLive($: any) {
  if (liveBusy) return
  liveBusy = true
  try {
    const [meter, cache, bank] = await Promise.all([getMeter($).catch(() => null), getCache($).catch(() => null), getBank($).catch(() => null)])
    const next: LiveRead = { ctx: ctxShare(meter), lastMainAt: cache?.lastMainAt ?? null, seededAt: (cache as any)?.seededAt ?? null, ttlFromEngine: cache?.ttlFromEngine === true, ttl: cache?.ttlMs ?? null, lastName: bank?.lastBankPath ? baseName(bank.lastBankPath) : null, at: Date.now() }
    const was = liveRead
    liveRead = next
    // Redraw only when what the tiles show changed.
    if (was === null || was.ctx !== next.ctx || was.lastMainAt !== next.lastMainAt || was.seededAt !== next.seededAt || was.ttlFromEngine !== next.ttlFromEngine || was.ttl !== next.ttl || was.lastName !== next.lastName) await bumpTick($)
  } catch (err: any) {
    noteCompact('pane', `live read failed: ${String(err?.message ?? err).slice(0, 120)}`)
  } finally {
    liveBusy = false
  }
}

// Today's count and the last 12 hours, oldest first. Only keep-warm pings
// count: saves and refresh checks share the log.
export function warmCounts(log: readonly { at: string; kind?: string; ok: boolean; read: number }[], now: number) {
  const today = new Date(now).toDateString()
  const hours = Array.from({ length: 12 }, () => 0)
  let todayN = 0
  let readMax = 0
  for (const w of log) {
    const at = Date.parse(w.at)
    if (w.kind !== 'warm' || !Number.isFinite(at) || !w.ok || !(w.read > 0)) continue
    if (new Date(at).toDateString() === today) {
      todayN++
      readMax = Math.max(readMax, w.read)
    }
    const ago = Math.floor((now - at) / 3_600_000)
    if (ago >= 0 && ago < 12) hours[11 - ago] = (hours[11 - ago] ?? 0) + 1
  }
  return { today: todayN, hours, readMax }
}

function liveOf(now: number): PaneLive {
  const r = liveRead
  const left = r && r.lastMainAt !== null ? cacheShownLeft({ lastMainAt: r.lastMainAt, ttlMs: r.ttl, seededAt: r.seededAt, ttlFromEngine: r.ttlFromEngine } as any, now) : null
  const warm = warmCounts(diag.warm, now)
  return {
    ctx: r?.ctx ?? null,
    // Whole minutes, so the picture changes at most once a minute.
    cacheLeft: left === null ? null : Math.ceil(left / 60_000) * 60_000,
    cacheTtl: r?.ttl ?? null,
    warmToday: warm.today,
    warmHours: warm.hours,
    warmReadMax: warm.readMax,
    // The session total shows with both switches off too.
    judge: { ...diag.judge },
  }
}

// The settings the pane draws: every option key, taken from the defaults, so
// no control can show the default while its stored value differs.
export function paneOpts(o: any) {
  const out: any = {}
  for (const k of Object.keys(DEFAULT_OPTIONS)) out[k] = o?.[k] ?? (DEFAULT_OPTIONS as any)[k]
  return out as Options
}

export function paneBody($: any, e: any, scheme: 'dark' | 'light', logo: string | undefined, brand?: Record<string, string>) {
  const ui = $.ui.resolve(e)
  const { Box, Text, Svg, Client } = ui
  // No drawn controls (terminal, or a refused click layer): say so plainly,
  // never a dead picture.
  if (!Svg || !Client || S.isTabsFailed) {
    const why = !Svg || !Client ? t('settings.say.desktopOnly') : t('settings.say.drawFailed')
    return (
      <Box key="sp-pane-plain" flexDirection="column" paddingX={1}>
        <Text>{why}</Text>
      </Box>
    )
  }
  const cols = Math.max(40, Math.floor(Number(e?.props?.bodyColumns ?? 60)) - 1)
  const width = cols * CELL - 4
  if (dockView !== null && setupStep === null) return dockViewBody(ui, dockView, cols, scheme)
  const o = S.opts as any
  const u = isUndoShown() ? S.undo : null
  const ps = S.paneSession
  const data: PaneData = {
    // The language pick lives in its own store key (hooks/i18n), not in S.opts.
    opts: { ...paneOpts(o), language: snapshot().pick },
    jevKeyFrom: jevKeySource(),
    width,
    scheme,
    version: MENU_VERSION,
    now: Date.now(),
    logo,
    brand,
    applied: S.applied,
    flash: isFlashShown() ? S.flash : null,
    // Made when drawn, so a language switch shows the Undo in the new language.
    undo: u ? { label: undoWords(u, snapshot().pick), at: u.at, field: u.field } : null,
    isArmed: S.paneArmed && isArmFresh(S.paneArmedAt),
    isPaused: S.isPaused,
    saveFolder: S.paneSaves?.folders?.session ?? S.paneSaves?.folder ?? '',
    folders: S.paneFolders ?? [],
    savesPerPage: S.opts.savesPerPage,
    deleteArmed: isArmFresh(S.paneDeleteArmedAt) ? S.paneDeleteArmed : null,
    session: ps ? { id8: ps.id8, title: ps.title, now: ps.now, hasSave: ps.savePath !== null, hasNote: ps.notePath !== null, sessions: ps.sessions.length, continues: ps.continues, infos: ps.infos, events: ps.events, archive: ps.archive, dropped: ps.dropped } : null,
    sessQuery: S.sessQuery,
    saves: S.paneSaves?.rows ?? [],
    savesCount: S.paneSaves?.count ?? 0,
    savesScope: S.paneSaves?.scope ?? S.paneQuery.scope,
    savesQuery: S.paneQuery,
    scopeCounts: S.paneSaves?.counts ?? {},
    scopeFolders: S.paneSaves?.folders ?? {},
    sessionFolder: S.sessionFolder,
    projectCustom: S.projectFolder?.path ?? null,
    isSavesUnreadable: S.paneSaves?.isUnreadable === true,
    tab: tabOf(S.paneTab),
    lastSaveMs: getModel()?.savedAt ?? S.paneSaves?.latestMs ?? null,
    lastSaveName: getModel()?.savedAt != null ? (liveRead?.lastName ?? null) : null,
    live: liveOf(Date.now()),
    // One cache reading shared by band, drawer and dock.
    cache: cacheOfModel(),
    historyView,
    aboutView,
    doctor: doctorRun(),
    doctorArmed: doctorArmed(),
    doctorBusy: doctorBusy(),
  }
  // The live tiles read atoms off the draw path: a stale reading starts a
  // refresh that redraws only when something they show changed.
  if (liveRead === null || Date.now() - liveRead.at > LIVE_MS) void refreshPaneLive($).catch(() => undefined)
  const setup: SetupData | null = setupStep === null ? null : { ...data, step: setupStep, fileName: reprimeName(), folderWhere: folderWhere(data) }
  const key = JSON.stringify({ ...data, now: Math.floor(data.now / 60_000), setup: setup ? [setup.step, setup.fileName] : null, lang: langKey() })
  if (lastPane === null || lastPane.key !== key) {
    const sc = setup ? setupScene(setup) : paneScene(data)
    sc.h = Math.ceil(sc.h / 20) * 20
    lastPane = { key, svg: sc.svg(), regions: sc.regions, vis: sc.vis, cards: sc.cards, texts: sc.texts, h: sc.h }
  }
  const dr = lastPane
  const rows = Math.ceil(dr.h / 20)
  const tip = setup ? setupTip(S.paneHover) : tipFor(S.paneHover, S.paneDeleteArmed, data.flash, width < 560)
  // Hover, press, focus and tooltip are drawn into the view's own picture.
  const marks = marksParts(width, rows * 20, palette(scheme), dr.vis, { hover: S.paneHover, focus: paneFocus && dr.vis[paneFocus] ? paneFocus : null, tip, pressed: pressedNow(), regions: dr.regions, cards: dr.cards, texts: dr.texts })
  const source = withMarks(dr.svg, marks)
  dr.svg = stillOf(dr.svg)
  return (
    <Box key="sp-pane" position="relative" width={cols} height={rows}>
      <Box key="pp" position="absolute" top={0} left={0}>
        <Svg source={source} alt={t('settings.alt')} width={width} height={rows * 20} />
      </Box>
      <Box key="ph" position="absolute" top={0} left={0}>
        <Client key="pane-hit-all" module="./svg-hit.tsx" width={cols} height={rows} props={{ id: 'pane-all', regions: clickRegions(dr.regions, dr.vis), cellPx: CELL, rowPx: 20, cols, rows }} />
      </Box>
    </Box>
  )
}

// Export or Settle in the dock: the drawer's view, drawn at the dock's width
// inside its 2-cell margin, with the same hover, tooltip and click layer.
// Pure: the dock view's picture at its box size. The picture is as tall as
// its box: a shorter viewBox is centred in the box (letterboxed), which put
// every control 10 px below its hover box and click region.
export function dockViewDraw(view: 'export' | 'settle', cols: number, scheme: 'dark' | 'light') {
  const innerCols = cols - 4
  const w = innerCols * CELL - 4
  const md = dockMenuData(view, w, scheme)
  const sc = view === 'export' ? exportScene(md, null) : settleScene(md, null)
  const rows = Math.ceil(sc.h / 20) + 1
  sc.h = rows * 20
  return { sc, rows, w, innerCols }
}

function dockViewBody(ui: any, view: 'export' | 'settle', cols: number, scheme: 'dark' | 'light') {
  const { Box, Svg, Client } = ui
  const { sc, rows, w, innerCols } = dockViewDraw(view, cols, scheme)
  const tip = drawerTip(S.paneHover, { isPaused: S.isPaused }, Math.min(360, w))
  const marks = marksParts(w, rows * 20, palette(scheme), sc.vis, { hover: S.paneHover, focus: paneFocus && sc.vis[paneFocus] ? paneFocus : null, tip, pressed: pressedNow(), regions: sc.regions, cards: sc.cards, texts: sc.texts })
  return (
    <Box key={`sp-pane-${view}`} position="relative" width={cols} height={rows}>
      <Box key="pp" position="absolute" top={0} left={2}>
        <Svg source={withMarks(stillOf(sc.svg()), marks)} alt={view === 'export' ? t('settings.alt.export') : t('settings.alt.settle')} width={w} height={rows * 20} />
      </Box>
      <Box key="ph" position="absolute" top={0} left={2}>
        <Client key="pane-hit-all" module="./svg-hit.tsx" width={innerCols} height={rows} props={{ id: 'pane-all', regions: clickRegions(sc.regions, sc.vis), cellPx: CELL, rowPx: 20, cols: innerCols, rows }} />
      </Box>
    </Box>
  )
}

export async function openDockView($: any, view: 'export' | 'settle', savePath: string | null = null) {
  await loadDockView($, view, savePath)
  const isOpen = await openPane($)
  dockView = view
  noteCompact('pane', `view ${view}`)
  if (!isOpen) await $.ui.toast(t('settings.say.dockFailed')).catch(() => undefined)
  return redrawNow($)
}

async function closeDockView($: any) {
  dockView = null
  endExample()
  return redrawNow($)
}

// The folder in use, as the Saving page shows it; null when not known yet.
function doctorFolder() {
  const f = S.paneSaves?.folders?.session ?? S.paneSaves?.folder ?? ''
  return f === '' ? null : f
}

function folderWhere(d: PaneData): SetupData['folderWhere'] {
  const f = normPath(d.saveFolder)
  if (d.sessionFolder && normPath(d.sessionFolder) === f) return 'session'
  if (d.scopeFolders?.project && normPath(d.scopeFolders.project) === f) return 'project'
  if (d.scopeFolders?.global && normPath(d.scopeFolders.global) === f) return 'global'
  return f === '' ? 'project' : 'custom'
}

function setupTip(id: string | null) {
  if (id === 'ob-close') return t('settings.tip.obClose')
  if (id?.startsWith('ob-step:')) return t('settings.tip.obStep')
  if (id?.startsWith('ob-edit:')) return t('settings.tip.obEdit')
  return id?.startsWith('set:language:') ? tipFor(id) : ''
}

export async function paneMessage($: any, data: any) {
  if ('focus' in (data ?? {})) {
    const fv = typeof data.focus === 'string' ? data.focus : null
    if (fv === paneFocus) return
    paneFocus = fv
    return redrawNow($)
  }
  if ('hover' in (data ?? {})) {
    const hv = typeof data.hover === 'string' ? data.hover : null
    if (hv === S.paneHover) return
    S.paneHover = hv
    return stateChanged($)
  }
  const id = typeof data?.press === 'string' ? data.press : null
  if (!id) return
  // The run log keeps the action, never the save's path.
  noteCompact('pane', `press ${id.replace(/^(del|share):[\s\S]*$/, '$1:save')}`)
  showPressed($, id)
  void writeDiag($).catch(() => undefined)
  if (id === 'dock:export' || id === 'dock:settle') return openDockView($, id === 'dock:export' ? 'export' : 'settle')
  // Share on a save row: the Export view for that save.
  if (id.startsWith('share:') && dockView === null && setupStep === null) {
    const path = id.slice(6)
    if (!isListedSave(path)) return
    if (S.paneDeleteArmed !== null) S.paneDeleteArmed = null
    return openDockView($, 'export', path)
  }
  if (dockView !== null && setupStep === null) {
    if (id === 'back' || (id === 'settle-later' && settleCount() <= 1 && !settle.isExample)) return closeDockView($)
    if (id.startsWith('settle-') || id.startsWith('export-')) {
      await dockSectionPress($, id)
      return redrawNow($)
    }
    return
  }
  // Delete asks twice; any other press cancels the ask.
  if (id.startsWith('del:')) {
    const path = id.slice(4)
    if (!isListedSave(path)) return
    // The ask lasts HOP_ARM_MS, like the drawer's continue; an old ask is
    // asked again.
    if (S.paneDeleteArmed !== path || !isArmFresh(S.paneDeleteArmedAt)) {
      S.paneDeleteArmed = path
      S.paneDeleteArmedAt = Date.now()
      return stateChanged($)
    }
    S.paneDeleteArmed = null
    const ok = await trashPath($, path)
    if (ok === 'no-bin') {
      await $.ui.toast(t('settings.say.noBin')).catch(() => undefined)
      return stateChanged($)
    }
    if (ok) {
      // Its notes and last-messages files go with it.
      for (const side of [path.replace(/\.md$/i, '.notes.md'), path.replace(/\.md$/i, '.tail.md')]) {
        if ((await $.fs.exists(side).catch(() => false)) && (await trashPath($, side).catch(() => false)) !== true) noteCompact('pane', `sidecar not moved: ${side.endsWith('.notes.md') ? 'notes' : 'last messages'}`)
      }
      await noteSaveDeleted($, path).catch(() => undefined)
      noteCompact('pane', 'save moved to the Recycle Bin')
      await $.ui.toast(t('settings.say.binned', { name: winPath(path).split(/[\\/]/).pop() ?? '' })).catch(() => undefined)
      S.isSavesStale = true
      return reloadIfStale($)
    }
    await $.ui.toast(t('settings.say.notBinned')).catch(() => undefined)
    return stateChanged($)
  }
  if (S.paneDeleteArmed !== null) S.paneDeleteArmed = null
  if (setupStep !== null && id.startsWith('ob-')) return setupPress($, id)
  if (id.startsWith('history:')) {
    const v = id.slice(8)
    if (v !== 'session' && v !== 'saves') return
    if (v === historyView && S.paneTab === TAB_ID.History) return
    historyView = v
    S.paneTab = TAB_ID.History
    void $.store.set(PANE_TAB_KEY, TAB_ID.History).catch(() => undefined)
    if (v === 'saves') {
      const list = await loadPaneSaves($)
      if (list) S.paneSaves = toPaneSaves(list)
    } else S.paneSession = await refreshSessionView($).catch(() => S.paneSession)
    return redrawNow($)
  }
  if (id === 'about:setup') {
    setupStep = 0
    paneFocus = null
    noteCompact('pane', 'setup opened from About')
    return redrawNow($)
  }
  if (id === 'about:doctor' || id === 'about:back') {
    aboutView = id === 'about:doctor' ? 'doctor' : 'about'
    if (aboutView === 'doctor' && doctorRun() === null) return runDoctor($, MENU_VERSION, doctorFolder())
    return redrawNow($)
  }
  if (id.startsWith('doc-')) return doctorPress($, id, MENU_VERSION, doctorFolder())
  if (id.startsWith('sess-')) return sessionPress($, id)
  if (id.startsWith('saves-')) return savesPress($, id)
  if (id.startsWith('set:') || id.startsWith('toggle:')) {
    const parts = id.split(':')
    const field = parts[1] ?? ''
    const g = paneSeg(field)
    if (!g) return
    const isOn = String((S.opts as any)[field]) === g.options[0]![0]
    const value = id.startsWith('toggle:') ? (isOn ? g.options[1]![0] : g.options[0]![0]) : parts[2]
    if (value === undefined) return
    S.flash = null
    S.applied = null
    // A new page size starts the list again from the newest.
    if (field === 'savesPerPage') S.paneQuery = { ...S.paneQuery, page: 0 }
    await applySetting($, { field, label: g.label, hint: g.hint, options: g.options, isNumber: g.isNumber }, value)
    if (field === 'savesPerPage') {
      S.isSavesStale = true
      await reloadIfStale($)
    }
    return
  }
  // Only paths listed on screen.
  if (id.startsWith('copy:') || id.startsWith('cont:')) {
    const path = id.slice(5)
    if (!isListedSave(path) && !(id.startsWith('copy:') && isShownFolder(path))) return
    return copyWith($, id, id.startsWith('cont:') ? newSessionPrompt(path) : winPath(path))
  }
  // The key is set only in savepoint's settings dialog (secure storage).
  if (id === 'jev-key:configure') {
    const how = await openJevConfigure($)
    if (how !== 'ran') await say($, how === 'filled' ? t('settings.say.configureFilled') : t('settings.say.configureType'))
    return
  }
  if (id === 'jev-key:get') return openUrl($, JEV_GET_URL)
  if (id === 'project-folder:set') {
    const r: any = await $.prompt.fill({ text: '/savepoint project-folder ' }).catch(() => null)
    const ok = r !== null && r?.isFilled !== false
    await $.ui.toast(ok ? t('settings.say.projectFill') : t('settings.say.projectFillFailed')).catch(() => undefined)
    return
  }
  if (id === 'project-folder:reset') {
    const r = await setProjectFolder($, null)
    await $.ui.toast(r.why ?? t('settings.say.projectReset')).catch(() => undefined)
    await refreshSaveLists($)
    return
  }
  if (id.startsWith('use:') || id === 'reset-folder') {
    const path = id === 'reset-folder' ? null : id.slice(4)
    if (path !== null && !isShownFolder(path)) return
    // The settings' own folder is "no session folder", not a copy of it.
    const isSettings = path !== null && (S.paneFolders ?? []).some(f => normPath(f.path) === normPath(path) && f.isSettings)
    const why = await setSessionFolder($, isSettings ? null : path)
    if (why) await $.ui.toast(why).catch(() => undefined)
    else if (path === null || isSettings) await $.ui.toast(t('settings.say.sessionSettings')).catch(() => undefined)
    else await $.ui.toast(t('settings.say.sessionFolder', { path: winPath(path) })).catch(() => undefined)
    // The list follows the folder now in use.
    if (!why) S.paneQuery = { ...S.paneQuery, scope: 'session', page: 0 }
    await refreshSaveLists($)
    return
  }
  if (id.startsWith('tab:') || id.startsWith('go-tab:')) {
    // go-tab: a page's own link to another page; its own id, so its hover
    // box never takes the strip tab's.
    const t = tabOf(id.slice(id.indexOf(':') + 1))
    if (t === S.paneTab) return
    S.paneTab = t
    S.paneArmed = false
    if (t === TAB_ID.History && historyView === 'session') S.paneSession = await refreshSessionView($).catch(() => S.paneSession)
    if (t === TAB_ID.History && historyView === 'saves') {
      const list = await loadPaneSaves($)
      if (list) S.paneSaves = toPaneSaves(list)
    }
    if (t !== TAB_ID.About) aboutView = 'about'
    // Redraw first; the remembered tab is written after, never in the way.
    await stateChanged($)
    void $.store.set(PANE_TAB_KEY, t).catch(() => undefined)
    return
  }
  if (id === 'madeby' || id === 'madeby-h') return openUrl($, 'https://allemaar.com/')
  // The Lyt and YounndAI pages: only the fixed links and copy texts in brand-pages.ts.
  if (id.startsWith('link:')) {
    const url = BRAND_LINKS[id]
    if (!url) return
    const r = await openUrl($, url)
    S.flash = flashOf(id, r === null ? ref('flash.couldNotOpen') : ref('flash.openedPage'), r === null ? 'refused' : 'done', Date.now())
    return stateChanged($)
  }
  if (id.startsWith('brand-copy:')) {
    const text = brandCopyText(id)
    return text === null ? undefined : copyWith($, id, text)
  }
  if (id === 'cache:warm') return warmNow($)
  if (id === 'cache:save') {
    S.failed = null
    // The reason goes into the save prompt for the model, which stays English.
    await submitBank($, 'Save requested from the settings.', true)
    return reloadIfStale($).catch(() => undefined)
  }
  if (id === 'toggle-paused' || id === 'toggle-paused-word') return togglePaused($)
  if (id === 'toggle-paused-on') return S.isPaused ? togglePaused($) : undefined
  if (id === 'saves-retry') {
    const list = await loadPaneSaves($)
    if (list) S.paneSaves = toPaneSaves(list)
    if (!list || list.isUnreadable) await $.ui.toast(t('settings.say.stillUnread')).catch(() => undefined)
    return stateChanged($)
  }
  if (id === 'undo') {
    // Undo of Per page reloads the list too, from its first page.
    const isPer = S.undo?.field === 'savesPerPage'
    // The shared Undo (menu.tsx undoLast) also puts a language back.
    await undoLast($)
    if (isPer) {
      S.paneQuery = { ...S.paneQuery, page: 0 }
      S.isSavesStale = true
      await reloadIfStale($)
    }
    return
  }
  if (id === 'uninstall') {
    if (!S.paneArmed || !isArmFresh(S.paneArmedAt)) {
      S.paneArmed = true
      S.paneArmedAt = Date.now()
      return stateChanged($)
    }
    S.paneArmed = false
    await $.ui.close({ id: PANE_ID }).catch(() => undefined)
    return $.command.run({ command: 'plugin' }).catch(() => $.ui.toast(t('settings.say.uninstallFallback')))
  }
  if (id === 'cancel') {
    S.paneArmed = false
    return stateChanged($)
  }
  // Open folder in the pane opens a folder it shows, not the drawer's.
  if (id.startsWith('folder:')) {
    if (!isShownFolder(id.slice(7))) return
    return menuPress($, id)
  }
  if (id === 'folder' && S.paneSaves?.folder) return menuPress($, `folder:${S.paneSaves.folder}`)
  return menuPress($, id)
}
