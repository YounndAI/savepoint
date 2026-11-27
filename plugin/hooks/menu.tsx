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

// The Menu: the drawer under the band row, or a section view (Settings,
// Saves, All saves) that takes the band over.

import { caught, diagPath, noteCompact, writeDiag } from './diag'
import { handoffCopy, type CopyResult } from './handoff'
import { clearGuard, compactArm, hopArm, hopCheck, isAgentRefusal, newSessionArm } from './hop'
import { verifiedSave } from './handoff'
import { flashKind, getModel, HOP_ARM_MS, isFlashShown, isUndoShown, refreshTheme, setFlash, stateChanged } from './model'
import { isLocalFolder, isSavePath, openFolder, openPath, openUrl, REPO_URL } from './open'
import { toggleBand, togglePaused } from './footer'
import { isListedSave, openDockView, openPane, reloadIfStale } from './pane'
import { addNote, listNotes, notesPathOf, removeNote, reprimeTarget, restoreNote, submitBank } from './save'
import { loadSaves } from './saves'
import { flashOf } from './flash'
import { getBank, S, SEND_CHOICE_KEY, SETTINGS_KEY } from './shared'
import { isBankPending, redrawLater } from './core'
import { count, decimal, hasLanguage, langKey, percent, ref, requestLanguage, snapshot, t, tr, type MessageRef } from './i18n/index'
import { paneSeg, undoWords } from './pane-scenes'
import { CELL, CELL as CELL_PX, ROW_PX, clickRegions, marksParts, palette, stillOf, withMarks, type Region, type VisBox } from './svg-kit'
import { answerFor, askText, CHOICES, EXAMPLE_CONFLICT, markAnswer, openConflicts, parseSettleArgs, RECOMMENDED, settle, settleToolArgs, wordsPrompt, type ChoiceId, type SettleFail } from './settle'
import { currentExport, defaultExportPath, exporting, exportWhich, exportSummary, loadExport, PARTS, startChoice, writeExport, type PartId } from './export'
import { commitSave, ledgerRowsFor, splitFrontmatter, updateSessionNote } from './vault'
import { DRAWER_H, DRAWER_H_COMPACT, menuScene, NOTES_PER_PAGE, sceneRows, segOf, warmWord, type ExportView, type MenuCache, type MenuData } from './menu-scenes'

// The native settings tabs and the All saves scope tabs: ids (posted back by
// tabs.tsx and kept in the view 'setup:<id>'), worded from the catalog.
export const SETUP_CARDS = ['saving', 'newchat', 'warm', 'judge', 'models', 'look', 'about'] as const
export type SetupCard = (typeof SETUP_CARDS)[number]
const SCOPES = ['project', 'all'] as const
export function tabLabel(id: string) {
  switch (id) {
    case 'saving': return t('settings.tab.saving')
    case 'newchat': return t('native.tab.newChat')
    case 'warm': return t('native.tab.warm')
    case 'judge': return t('settings.tab.judge')
    case 'models': return t('native.tab.models')
    case 'look': return t('settings.tab.look')
    case 'about': return t('settings.tab.about')
    case 'project': return t('native.scope.project')
    case 'all': return t('native.scope.all')
    default: return id
  }
}
// The id behind a posted tab. tabs.tsx posts the id itself (props.ids);
// anything that is not a known id is ignored, never matched by its words.
export function tabIdOf(group: string, posted: string) {
  const ids: readonly string[] = group === 'scope' ? SCOPES : SETUP_CARDS
  return ids.includes(posted) ? posted : null
}

// The band's measured units: a cell is 7.5 px wide, a row 20 px tall, and
// both accept fractions.
const cells = (px: number) => px / CELL_PX
const rows = (px: number) => px / ROW_PX
const COL_LABEL = cells(160)
const COL_CONTROL = cells(300)
const COL_WHEN = cells(80)
const COL_PROJECT = cells(120)
const COL_SIZE = cells(64)
const COL_OPEN = cells(64)
const COL_GAP = cells(12)
const ROW = rows(28)
const ROW_GAP = rows(4)
const BLOCK = rows(8)
const CARD = rows(46)
// The note field spans the drawer less the Done button (about 70 px) and the gap.
const NOTE_W = cells(560)

type Field = { field: string; label: string; hint: string; options: [string, string][]; isNumber?: boolean }
// The native fallback's settings rows, by tab id. Words are getters, so each
// draw reads the shown language; values stay ids. Model names stay as named.
const pct = (n: number) => t('native.opt.full', { pct: percent(n) })
// A save point may be fractional (74.5): shown with its own decimals, as English always showed it.
function exactPercent(n: number) {
  if (Number.isInteger(n) || !Number.isFinite(n)) return percent(n)
  const digits = Math.min(2, (String(n).split('.')[1] ?? '').length)
  return percent(n, digits)
}
export const SECTION_FIELDS: Record<string, Field[]> = {
  saving: [
    { field: 'bankMode', get label() { return t('opt.bankMode.label') }, get hint() { return t('native.bankMode.hint') }, get options(): [string, string][] { return [['remind', t('opt.bankMode.remind')], ['auto', t('opt.bankMode.auto')], ['auto-compact', t('native.bankMode.autoCompact')], ['off', t('native.off')]] } },
    { field: 'autoBankAt', get label() { return t('opt.autoBankAt.label') }, get hint() { return t('native.autoBankAt.hint') }, isNumber: true, get options(): [string, string][] { return [['60', pct(60)], ['70', pct(70)], ['75', pct(75)], ['80', pct(80)], ['90', pct(90)]] } },
    { field: 'saveModel', get label() { return t('native.saveModel.label') }, get hint() { return t('native.saveModel.hint') }, options: [['sonnet', 'Sonnet'], ['haiku', 'Haiku']] },
  ],
  warm: [
    { field: 'keepWarm', get label() { return t('opt.keepWarm.label') }, get hint() { return t('native.keepWarm.hint') }, get options(): [string, string][] { return [['off', t('native.off')], ['1h', t('native.keepWarm.1h')], ['3h', t('native.keepWarm.3h')], ['8h', t('native.keepWarm.8h')], ['24h', t('native.keepWarm.24h')], ['inf', t('native.keepWarm.inf')]] } },
  ],
  models: [
    { field: 'compactModel', get label() { return t('opt.compactModel.label') }, get hint() { return t('opt.compactModel.hint') }, get options(): [string, string][] { return [['same', t('opt.compactModel.same')], ['sonnet', 'Sonnet'], ['haiku', 'Haiku']] } },
  ],
  look: [
    { field: 'appearance', get label() { return t('opt.appearance.label') }, get hint() { return t('native.appearance.hint') }, get options(): [string, string][] { return [['auto', t('opt.appearance.auto')], ['dark', t('opt.appearance.dark')], ['light', t('opt.appearance.light')]] } },
    { field: 'motion', get label() { return t('opt.motion.label') }, get hint() { return t('native.motion.hint') }, get options(): [string, string][] { return [['on', t('native.motion.on')], ['off', t('native.motion.off')]] } },
  ],
}

// Read-only rows for settings with no control yet: label, value, hint.
function sectionInfo(card: string): [string, string, string][] {
  switch (card) {
    case 'saving': return [[t('native.info.where'), t('native.info.auto'), t('native.info.whereHint')]]
    case 'newchat': return [
      [t('native.info.newChat'), t('native.info.whenAdvised'), t('native.info.withJudge')],
      [t('native.info.ownCommand'), t('native.info.none'), t('native.info.ownCommandHint')],
    ]
    case 'judge': return [[t('native.info.whoJudges'), 'Haiku', t('native.info.whoJudgesHint')]]
    case 'models': return [
      [t('native.info.effort'), t('native.off'), t('native.info.later')],
      [t('native.info.quicker'), t('native.off'), t('native.info.quickerHint')],
    ]
    default: return []
  }
}

const VIEW_KEY = 'menu-view'

export function isSection(view: string | null) {
  return view === 'saves' || view === 'all' || view === 'note' || view === 'settle' || view === 'export' || (view ?? '').startsWith('setup:') || view === 'welcome'
}

// Settings live in savepoint's own store: writing Claude Code's config
// reloads the module and closes the menu. The config value is only the
// starting default; the store wins (register.tsx).
export { SETTINGS_KEY }

export async function applySetting($: any, f: Field, value: string, isUndoing = false) {
  if (f.field === 'language') return applyLanguage($, f, value, isUndoing)
  const v: string | number = f.isNumber ? Number(value) : value
  if (String((S.opts as any)[f.field]) === String(v)) return
  // A failed read must not become an empty object: writing that would erase
  // every other saved setting.
  const READ_FAILED = Symbol('read failed')
  const kept: any = await $.store.get(SETTINGS_KEY).catch(() => READ_FAILED)
  let r: string | null = kept === READ_FAILED ? 'settings could not be read' : null
  // The send choice gets a key of its own, written first: another window
  // rewriting the whole settings object from an old copy cannot undo it,
  // and a failed write changes nothing.
  if (!r && f.field === 'hopContinue') r = await $.store.set(SEND_CHOICE_KEY, v).then(() => null).catch((e: any) => `the send choice could not be saved: ${String(e?.message ?? e)}`)
  if (!r) {
    const next = { ...(kept && typeof kept === 'object' ? kept : {}), [f.field]: v }
    r = await $.store.set(SETTINGS_KEY, next).then(() => null).catch((e: any) => String(e?.message ?? e))
    // The send choice's own key already holds it and is what every session
    // reads first, so it counts as saved.
    if (r && f.field === 'hopContinue') {
      noteCompact('menu', `settings object not written for hopContinue: ${r.slice(0, 120)}`)
      r = null
    }
  }
  noteCompact('menu', `set ${f.field}=${v}${r ? ` failed: ${r.slice(0, 120)}` : ''}`)
  if (r) {
    setFlash(`set:${f.field}`, ref('flash.couldNotSave'), 'refused')
    // The pane's rows do not show a flash; a toast reaches both surfaces.
    await $.ui.toast(t('native.toast.notSaved', { name: f.label })).catch(() => undefined)
    return stateChanged($)
  }
  const old = String((S.opts as any)[f.field])
  ;(S.opts as any)[f.field] = v
  S.applied = f.field
  const said = f.options.find(o => o[0] === String(v))?.[1] ?? String(v)
  S.undo = isUndoing ? null : { kind: 'setting', label: `${f.label}: ${said}`, at: Date.now(), field: f.field, old, value: String(v) }
  // Back to Match: the stored theme went stale while Dark or Light (the poll
  // runs only on Match), so read it now, before the redraw.
  if (f.field === 'appearance' && v === 'auto') await refreshTheme($, true).catch(() => false)
  await stateChanged($)
}

// The language has its own store key, written by hooks/i18n: the shown
// language changes only once the pick is stored. The settings object is not
// written, so another window's whole-settings write cannot undo the pick.
async function applyLanguage($: any, f: Field, value: string, isUndoing: boolean) {
  const old = snapshot().pick
  // A press while another switch waits compares with where that one goes,
  // so a press back to the shown language is not lost.
  // A second press of the language still switching is the same request: it
  // is answered with that switch's Switching flash, shown again, so the
  // press is never silent; that switch's outcome then answers both.
  if (pendingLanguage !== null && pendingLanguage.value === value) {
    const p = pendingLanguage
    p.flash = setFlash('set:language', ref('flash.switching'), 'pending', Date.now())
    noteCompact('menu', `set language=${value} pressed again while switching`)
    return stateChanged($)
  }
  if ((pendingLanguage?.value ?? old) === value) return
  // A language with no file loaded (an Undo to a removed file, an old pick):
  // nothing is tried, so the message says it is not available, not that a
  // save failed. An Undo that cannot apply is dropped.
  if (value !== 'auto' && !hasLanguage(value)) {
    noteCompact('menu', `set language=${value} not available`)
    setFlash('set:language', ref('flash.notAvailable'), 'refused')
    if (isUndoing) S.undo = null
    await $.ui.toast(t('native.toast.noLanguage', { tag: value })).catch(() => undefined)
    return stateChanged($)
  }
  // The press answers at once: the switch runs in the language queue, which
  // may wait on a load or a slow store write, and a hook has a time budget.
  // The shown language changes when the write lands (languageDone).
  const press: LanguagePress = { value, flash: null, old, landedAt: landed.count }
  const r = requestLanguage($, value, isSet => void languageDone($, f, press, isUndoing, isSet).catch(() => undefined))
  if (r === 'refused') {
    noteCompact('menu', `set language=${value} refused`)
    setFlash('set:language', ref('flash.notAvailable'), 'refused')
    if (isUndoing) S.undo = null
    await $.ui.toast(t('native.toast.noLanguage', { tag: value })).catch(() => undefined)
    return stateChanged($)
  }
  press.flash = setFlash('set:language', ref('flash.switching'), 'pending', Date.now())
  pendingLanguage = press
  await stateChanged($)
}

// One language press: the pick asked for, its Switching flash, the pick
// shown when it was pressed, and how many switches had landed by then.
type LanguagePress = { value: string; flash: object | null; old: string; landedAt: number }
// The newest press still waiting.
let pendingLanguage: LanguagePress | null = null
// Switches landed in this module and the last one's pick. When another
// switch landed after a press was made, that press's Undo goes back to it:
// the language shown just before this press's switch.
let landed = { count: 0, value: '' }

// Runs after the press's hook has returned: its redraw also goes to the
// session clock (redrawLater), since through this $ the desktop may paint nothing.
async function languageDone($: any, f: Field, press: LanguagePress, isUndoing: boolean, isSet: boolean) {
  const { value } = press
  noteCompact('menu', `set language=${value}${isSet ? '' : ' failed'}`)
  // Only this press's own flash is replaced: a later press keeps its Switching flash.
  const isOurs = press.flash !== null && S.flash === press.flash
  if (pendingLanguage === press) pendingLanguage = null
  redrawLater()
  if (!isSet) {
    if (isOurs || S.flash === null) setFlash('set:language', ref('flash.couldNotSave'), 'refused')
    await $.ui.toast(t('native.toast.notSaved', { name: f.label })).catch(() => undefined)
    return stateChanged($)
  }
  const old = landed.count !== press.landedAt ? landed.value : press.old
  landed = { count: landed.count + 1, value }
  if (isOurs) S.flash = null
  ;(S.opts as any).language = value
  S.applied = 'language'
  const said = f.options.find(o => o[0] === value)?.[1] ?? value
  S.undo = isUndoing ? null : { kind: 'setting', label: `${f.label}: ${said}`, at: Date.now(), field: 'language', old, value }
  await stateChanged($)
}

// First run: no settings stored and the welcome never answered. A failed
// read never counts as a first run.
export const ONBOARD_KEY = 'onboarded'
export async function maybeOnboard($: any) {
  if (S.menuView !== null) return
  const READ_FAILED = Symbol('read failed')
  const [done, kept] = await Promise.all([$.store.get(ONBOARD_KEY).catch(() => READ_FAILED), $.store.get(SETTINGS_KEY).catch(() => READ_FAILED)])
  if (done === READ_FAILED || kept === READ_FAILED) return
  if (done === true || (kept && typeof kept === 'object' && Object.keys(kept).length > 0)) return
  S.menuView = 'welcome'
}

export async function openOnboard($: any) {
  return setView($, 'welcome')
}

// Once answered, the welcome never shows on its own again.
export async function finishOnboard($: any) {
  await $.store.set(ONBOARD_KEY, true).catch(() => undefined)
  noteCompact('menu', 'first run answered')
  if (S.menuView === 'welcome') return setView($, null)
  return stateChanged($)
}

// After a settings reload, reopen the view the person was in (once, fresh only).
export async function restoreMenu($: any) {
  if (S.isMenuRestored) return
  S.isMenuRestored = true
  const kept: any = await $.store.get(VIEW_KEY).catch(() => undefined)
  if (!kept) return
  await $.store.delete(VIEW_KEY).catch(() => undefined)
  if (Date.now() - Number(kept.at ?? 0) > 15_000) return
  if (typeof kept.view === 'string') S.menuView = kept.view
  if (typeof kept.applied === 'string') S.applied = kept.applied
  if (typeof kept.toast === 'string') $.ui.toast(kept.toast)
}

export async function toggleMenu($: any) {
  S.menuView = S.menuView === null ? 'home' : null
  lastDrawn = null
  S.menuHover = null
  S.menuFocus = null
  S.flash = null
  S.applied = null
  noteCompact('menu', S.menuView ? 'drawer open' : 'drawer closed')
  void writeDiag($).catch(() => undefined)
  // The drawer lists this project's newest saves: a list left on another
  // scope or page is not shown; the fresh one follows the first draw.
  if (S.menuView === 'home' && (S.saves?.scope !== 'project' || S.saves.page !== 0)) S.saves = null
  await stateChanged($)
  if (S.menuView === 'home') await refreshDrawerSaves($)
}

// This project's newest saves for the drawer's Saves tile; a failed read
// keeps what is shown.
async function refreshDrawerSaves($: any) {
  const sv = await loadSaves($, 'project', 0).catch(() => null)
  if (!sv || S.menuView !== 'home') return
  if (sv.isUnreadable && S.saves && !S.saves.isUnreadable) return
  S.saves = sv
  await refreshSettle($).catch(() => undefined)
  await stateChanged($)
}

// ---- Settle conflicts ----

// The current save's open conflict questions. A save or ledger that cannot
// be read shows nothing to settle rather than a guess.
export async function refreshSettle($: any) {
  const path = await reprimeTarget($).catch(() => null)
  const text = path ? await $.fs.read(path).then((t: any) => String(t ?? '')).catch(() => null) : null
  const rows = path && text && text.trim() !== '' ? await ledgerRowsFor($, path, text).catch(() => []) : []
  const list = openConflicts(rows)
  const keep = settle.list[settle.index]?.qid
  settle.list = list
  settle.savePath = path
  settle.isLoaded = true
  const at = keep ? list.findIndex(c => c.qid === keep) : -1
  settle.index = at >= 0 ? at : 0
  if (at < 0) settle.pick = RECOMMENDED
  return list.length
}

// Record (answered: …) on the question through the one save path, so the
// ledger guard applies it. The outcome is an id; words come from the catalog.
export type RecordOutcome = { outcome: 'recorded' } | { outcome: 'refused'; reason: 'unreadable' | 'unwritten' }
export async function recordAnswer($: any, savePath: string, qid: string, answer: string): Promise<RecordOutcome> {
  const text = await $.fs.read(savePath).then((s: any) => String(s ?? '')).catch(() => null)
  if (text === null || splitFrontmatter(text).body.trim() === '') return { outcome: 'refused', reason: 'unreadable' }
  const r: any = await commitSave($, savePath, markAnswer(text, qid, answer), text, []).catch(() => null)
  if (!r || !r.ok) return { outcome: 'refused', reason: 'unwritten' }
  await updateSessionNote($, savePath).catch(() => undefined)
  noteCompact('menu', `settle ${qid} answered`)
  return { outcome: 'recorded' }
}
// The Settle footer after Record: a catalog message, the reason kept as an
// id until drawn (each reason its own sentence key).
export function settleFlash(r: RecordOutcome, qid: string): MessageRef {
  if (r.outcome === 'recorded') return ref('drawer.settle.flash.recorded', { qid })
  return r.reason === 'unreadable' ? ref('drawer.settle.flash.notRecordedUnreadable') : ref('drawer.settle.flash.notRecordedUnwritten')
}

// The handoff copy flash: a clipboard failure says so; "Save first" only
// when the save is the reason.
export function copyFlash(r: CopyResult): MessageRef {
  if (r.outcome === 'copied') return ref('flash.copied')
  return r.reason === 'copyFailed' ? ref('flash.couldNotCopy') : ref('flash.saveFirst')
}

// The reply for a refused answer, one whole sentence per reason.
export function recordFailText(r: RecordOutcome) {
  return r.outcome === 'recorded' ? '' : r.reason === 'unreadable' ? t('native.settle.failedUnreadable') : t('native.settle.failedUnwritten')
}

// /save-settle <Q#> <answer>: the words for split scope or new wording.
// isRecorded is the outcome; text is the reply in the shown language; code
// names a failure so a model-facing caller can answer in English.
export type SettleReplyCode = SettleFail | 'noSave' | 'unreadable' | 'unwritten'
export async function settleReply($: any, args: string): Promise<{ isRecorded: boolean; text: string; code?: SettleReplyCode; qid?: string; answer?: string }> {
  const a = parseSettleArgs(args)
  if ('why' in a) return { isRecorded: false, text: a.why, code: a.code }
  const path = await reprimeTarget($).catch(() => null)
  if (!path) return { isRecorded: false, text: t('native.settle.noSave'), code: 'noSave' }
  const r = await recordAnswer($, path, a.qid, a.answer)
  if (r.outcome !== 'recorded') return { isRecorded: false, text: recordFailText(r), code: r.reason }
  await refreshSettle($).catch(() => undefined)
  await stateChanged($)
  return { isRecorded: true, text: t('native.settle.recorded', { qid: a.qid, answer: a.answer }), qid: a.qid, answer: a.answer }
}
export async function settleCommand($: any, args: string): Promise<string> {
  return (await settleReply($, args)).text
}

// Model-facing failure words for the settle tool: English whatever the shown
// language (tool replies go to Claude, like every model-facing text).
export const SETTLE_TOOL_DENY: Record<SettleReplyCode, string> = {
  usage: 'Usage: /save-settle Q3 newer wins on this point (or: older wins; both hold, split scope: …; new wording: …)',
  needWords: 'Type your words after the colon, then press Enter.',
  badStart: 'Start the answer with one of: newer wins on this point; older wins; both hold, split scope: …; new wording: …',
  noSave: 'No save to settle yet.',
  unreadable: 'savepoint could not record the answer: the save could not be read. Nothing changed.',
  unwritten: 'savepoint could not record the answer: the save could not be written. Nothing changed.',
}

// The settle tool, served: the same path as /save-settle and the card.
export async function settleTool($: any, input: any): Promise<{ result: string } | { deny: string }> {
  const a = settleToolArgs(input)
  if ('why' in a) return { deny: a.why }
  // Only an open conflict of the current save; never a made-up question.
  await refreshSettle($).catch(() => undefined)
  const qid = a.args.split(' ')[0]!
  // Tool replies go to Claude: English, like every model-facing text.
  if (!settle.list.some(c => c.qid === qid)) return { deny: `${qid} is not an open conflict in the current save${settle.list.length > 0 ? `; open: ${settle.list.map(c => c.qid).join(', ')}` : ''}. Nothing changed.` }
  const r = await settleReply($, a.args)
  // The result is model-facing, so English whatever the shown language.
  return r.isRecorded ? { result: `Recorded on ${r.qid}: ${r.answer}` } : { deny: SETTLE_TOOL_DENY[r.code ?? 'unwritten'] }
}

// /save-export <file>: the export as a file the person named.
export async function exportCommand($: any, args: string): Promise<string> {
  if (exporting.text === null) await loadExport($, await reprimeTarget($).catch(() => null))
  const r = await writeExport($, args ?? '')
  exporting.flash = r.outcome === 'saved' || r.outcome === 'replaced' ? 'saved' : null
  await stateChanged($)
  return r.text
}

async function fillPrompt($: any, text: string) {
  const r: any = await $.prompt.fill({ text }).catch((e: any) => ({ isFilled: false, reason: String(e?.message ?? e) }))
  return r?.isFilled !== false
}

// The dock's Settle and Export views: load their data, draw, press.
export async function loadDockView($: any, view: 'settle' | 'export', savePath: string | null = null) {
  if (view === 'settle') {
    endExample()
    settle.flash = null
    settle.isLoaded = false
    await refreshSettle($).catch(() => undefined)
    return
  }
  exporting.choice = startChoice()
  const latest = await reprimeTarget($).catch(() => null)
  await loadExport($, savePath ?? latest, latest).catch(() => undefined)
}

export function endExample() {
  if (!settle.isExample) return
  settle.isExample = false
  settle.list = []
  settle.index = 0
  settle.pick = RECOMMENDED
  settle.flash = null
}

export const settleCount = () => settle.list.length

export function dockMenuData(view: 'settle' | 'export', width: number, scheme: 'dark' | 'light'): MenuData {
  return {
    ...menuData(width, scheme, '', ''),
    view,
    isDock: true,
    undo: null,
    settle: view === 'settle' ? { list: settle.list, index: settle.index, pick: settle.pick, flash: settle.flash ? tr(settle.flash) : null, isLoaded: settle.isLoaded, isExample: settle.isExample === true } : null,
    exportView: view === 'export' ? exportViewOf() : null,
  }
}

export function dockSectionPress($: any, id: string) {
  return id.startsWith('settle-') ? settlePress($, id) : exportPress($, id)
}

async function settlePress($: any, id: string) {
  if (id === 'settle-example') {
    settle.list = [EXAMPLE_CONFLICT]
    settle.index = 0
    settle.pick = RECOMMENDED
    settle.isExample = true
    settle.isLoaded = true
    settle.flash = null
    return stateChanged($)
  }
  // The example is shown only: nothing is asked, filled or recorded.
  if (settle.isExample && (id === 'settle-ask' || id === 'settle-record' || id === 'settle-record-words')) {
    settle.flash = ref('drawer.settle.flash.example')
    return stateChanged($)
  }
  if (settle.isExample && id === 'settle-later') {
    endExample()
    return stateChanged($)
  }
  const c = settle.list[settle.index]
  settle.flash = null
  if (id.startsWith('settle-pick:')) {
    const pick = id.slice(12) as ChoiceId
    if (CHOICES.some(x => x.id === pick)) settle.pick = pick
    return stateChanged($)
  }
  if (!c) return stateChanged($)
  if (id === 'settle-later') {
    if (settle.list.length > 1) {
      settle.index = (settle.index + 1) % settle.list.length
      settle.pick = RECOMMENDED
      return stateChanged($)
    }
    return setView($, 'home')
  }
  if (id === 'settle-ask') {
    const ok = await fillPrompt($, askText(c))
    settle.flash = ok ? ref('drawer.settle.flash.asked') : ref('drawer.settle.flash.noPrompt')
    return stateChanged($)
  }
  if (id === 'settle-record-words') {
    const ok = await fillPrompt($, wordsPrompt(c.qid, settle.pick))
    settle.flash = ok ? ref('drawer.settle.flash.words') : ref('drawer.settle.flash.noPrompt')
    return stateChanged($)
  }
  if (id === 'settle-record') {
    if (!settle.savePath) return stateChanged($)
    settle.flash = ref('drawer.settle.flash.recording')
    await stateChanged($)
    const r = await recordAnswer($, settle.savePath, c.qid, answerFor(settle.pick))
    await refreshSettle($).catch(() => undefined)
    settle.flash = settleFlash(r, c.qid)
    return stateChanged($)
  }
}

async function exportPress($: any, id: string) {
  exporting.flash = null
  if (id.startsWith('export-part:')) {
    const pid = id.slice(12) as PartId
    if (PARTS.some(x => x.id === pid)) exporting.choice.on[pid] = !exporting.choice.on[pid]
    return stateChanged($)
  }
  if (id === 'export-hide') {
    exporting.choice.isHiding = !exporting.choice.isHiding
    return stateChanged($)
  }
  const b = currentExport()
  if (!b) return stateChanged($)
  if (id === 'export-copy') {
    const ok = await $.ui.copy({ text: b.text }).then((r: any) => r?.isCopied === true).catch(() => false)
    exporting.flash = ok ? 'copied' : 'copyFailed'
    return stateChanged($)
  }
  if (id === 'export-file') {
    const path = exporting.savePath ? defaultExportPath(exporting.savePath) : 'share.md'
    const ok = await fillPrompt($, `/save-export ${path}`)
    exporting.flash = ok ? 'filled' : 'fillFailed'
    return stateChanged($)
  }
}

async function setView($: any, view: string | null) {
  S.menuView = view
  S.menuHover = null
  S.menuFocus = null
  await stateChanged($)
}

async function openSaves($: any, view: 'saves' | 'all', scope: 'project' | 'all', page: number) {
  S.savesScope = scope
  S.savesPage = page
  const sv = await loadSaves($, scope, page).catch(() => null)
  // A page that could not be read keeps the list shown.
  if (S.saves && (!sv || sv.isUnreadable) && S.menuView === view) {
    await $.ui.toast(t('native.toast.savesUnread')).catch(() => undefined)
    return stateChanged($)
  }
  S.saves = sv
  S.savesPage = S.saves?.page ?? 0
  return setView($, view)
}

export async function menuPress($: any, id: string) {
  noteCompact('menu', `press ${id}`)
  // Read the arm before the flash is cleared below. Armed exactly while
  // "Press again" is drawn (HOP_ARM_MS); a "Save first" refusal never counts
  // as the first press.
  const isHopArmed = id === 'hop' && S.flash?.id === 'hop' && flashKind(S.flash) === 'armed' && isFlashShown()
  if (!id.startsWith('remove:')) S.flash = null
  S.applied = null
  // Back goes one level up.
  if (id === 'back') {
    S.undo = null
    S.isNoteWriting = false
    if (S.menuView !== 'all' && S.menuView !== 'note') lastDrawn = null
    // From All saves, Saves shows this project's newest again, not the
    // scope and page left behind.
    if (S.menuView === 'all') return openSaves($, 'saves', 'project', 0)
    return setView($, 'home')
  }
  if (id === 'undo') return undoLast($)
  if (id === 'open-pane') return openPane($)
  if (id === 'notesfile') return openPath($, notesPathOf(await reprimeTarget($)))
  if (id === 'notes-newer' || id === 'notes-older') {
    const pages = Math.max(1, Math.ceil((S.notes?.length ?? 0) / NOTES_PER_PAGE))
    S.notesPage = Math.min(Math.max(0, S.notesPage + (id === 'notes-older' ? 1 : -1)), pages - 1)
    return stateChanged($)
  }
  if (id === 'note') {
    S.notesPage = 0
    S.notes = await listNotes($).catch(() => [])
    return setView($, 'note')
  }
  // Settle and Export live in the settings dock; the drawer opens them there.
  if (id === 'settle') return openDockView($, 'settle')
  if (id.startsWith('settle-')) return settlePress($, id)
  if (id === 'export') return openDockView($, 'export')
  if (id.startsWith('export-')) return exportPress($, id)
  if (id === 'saves') return openSaves($, 'saves', 'project', 0)
  if (id === 'all') return openSaves($, 'all', S.savesScope, 0)
  if (id === 'newer') return openSaves($, 'all', S.savesScope, S.savesPage - 1)
  if (id === 'older') return openSaves($, 'all', S.savesScope, S.savesPage + 1)
  if (id.startsWith('scope:')) {
    // An unknown id changes nothing; it never falls back to Project.
    const scope = tabIdOf('scope', id.slice(6))
    if (scope === null) return
    return openSaves($, 'all', scope === 'all' ? 'all' : 'project', 0)
  }
  if (id === 'settings') return setView($, 'setup:saving')
  if (id.startsWith('setup:')) {
    const card = tabIdOf('settings', id.slice(6).replace(/:armed$/, ''))
    return card ? setView($, `setup:${card}${id.endsWith(':armed') ? ':armed' : ''}`) : undefined
  }
  if (id === 'uninstall') {
    if (S.menuView !== 'setup:about:armed') return setView($, 'setup:about:armed')
    await setView($, null)
    return $.command.run({ command: 'plugin' }).catch(() => $.ui.toast(t('settings.say.uninstallFallback')))
  }
  if (id === 'cancel') return setView($, 'setup:about')
  if (id === 'runlog') {
    const p = await diagPath($)
    if (!p) return $.ui.toast(t('native.toast.noRunLog')).catch(() => undefined)
    return openPath($, p)
  }
  if (id === 'updates' || id === 'github' || id === 'bug') {
    const url = id === 'updates' ? `${REPO_URL}/releases` : id === 'bug' ? `${REPO_URL}/issues/new` : REPO_URL
    const r = await openUrl($, url)
    if (id === 'updates') setFlash(id, r === null ? ref('flash.couldNotOpen') : ref('flash.openedPage'), r === null ? 'refused' : 'done', Date.now())
    noteCompact('menu', `open ${url} -> ${r === null ? 'not run' : 'ran'}`)
    return stateChanged($)
  }
  if (id.startsWith('open:')) {
    const path = id.slice(5)
    // Confirm after the open ran, not before.
    const isSave = isSavePath(path) && isListedSave(path)
    const r: any = isSave ? await openPath($, path) : null
    if (!isSave) await $.ui.toast(t('native.toast.onlyListed')).catch(() => undefined)
    setFlash(id, r === null ? ref('flash.couldNotOpen') : ref('flash.openedSave'), r === null ? 'refused' : 'done', Date.now())
    return stateChanged($)
  }
  if (id === 'folder' || id.startsWith('folder:')) {
    // The pane passes its own folder (folder:<path>); the drawer uses its list's.
    const folder = id.startsWith('folder:') ? id.slice(7) : S.saves?.folder ?? (await loadSaves($, 'project', 0).catch(() => null))?.folder ?? ''
    const isLocal = isLocalFolder(folder)
    if (folder && !isLocal) await $.ui.toast(t('native.toast.onlyLocal')).catch(() => undefined)
    const r: any = isLocal ? await openFolder($, folder) : null
    noteCompact('menu', `open folder "${folder}" -> ${r === null ? 'not run' : `exit ${String(r?.code ?? r?.exitCode ?? '?')}`}`)
    void writeDiag($).catch(() => undefined)
    setFlash('folder', r === null ? ref('flash.couldNotOpen') : ref('flash.openedFolder'), r === null ? 'refused' : 'done', Date.now())
    return stateChanged($)
  }
  if (id.startsWith('remove:')) {
    const gone = await removeNote($, id.slice(7)).catch(() => null)
    S.notes = await listNotes($).catch(() => [])
    const pages = Math.max(1, Math.ceil((S.notes?.length ?? 0) / NOTES_PER_PAGE))
    S.notesPage = Math.min(S.notesPage, pages - 1)
    if (gone) {
      const first = gone.note.text.split(String.fromCharCode(10))[0] ?? ''
      S.undo = { kind: 'note', label: t('drawer.undo.removed', { note: first }), at: Date.now(), note: gone.note, index: gone.at, first }
    } else {
      setFlash('notes', ref('flash.couldNotRemove'), 'refused', Date.now())
    }
    return stateChanged($)
  }
  // Actions confirm in place; the drawer stays open.
  if (id === 'save') {
    // "Saving…" never stays on screen for good: the save sets "Saved hh:mm",
    // and a save that ended without one clears it.
    const at = Date.now()
    setFlash('save', ref('flash.saving'), 'pending', at)
    await stateChanged($)
    await submitBank($, 'Save requested from the menu.', true).catch(() => undefined)
    if (S.flash?.id === 'save' && flashKind(S.flash) === 'pending' && S.flash.at === at && !S.isForking && !isBankPending(await getBank($), Date.now())) {
      S.flash = null
      await stateChanged($)
    }
    if (S.menuView === 'home') await refreshDrawerSaves($).catch(() => undefined)
    return reloadIfStale($).catch(() => undefined)
  }
  if (id === 'copy') {
    // A clipboard failure says so; "Save first" only when the save is the reason.
    const r = await handoffCopy($)
    S.flash = flashOf('copy', copyFlash(r), r.outcome === 'copied' ? 'done' : 'refused', Date.now())
    return stateChanged($)
  }
  if (id === 'newsession') {
    setFlash(id, ref('flash.opening'), 'pending', Date.now())
    await stateChanged($)
    // The reason, not a guess: newSessionArm toasts why it could not open.
    const isOpened = await newSessionArm($)
    setFlash(id, isOpened ? ref('flash.openedSession') : ref('flash.notOpened'), isOpened ? 'done' : 'refused', Date.now())
    return stateChanged($)
  }
  if (id === 'hop') {
    if (!isHopArmed) {
      // Check the save on the first press: a refusal now, not after two.
      const why = await hopCheck($)
      if (why) {
        $.ui.toast(why.why)
        // A running agent is not a missing save: say "Agents working".
        setFlash('hop', isAgentRefusal(why) ? ref('flash.agents') : ref('flash.saveFirst'), 'refused', Date.now())
        return stateChanged($)
      }
      // Remember which save the first press accepted: the second press acts
      // only on that save, never on a newer or replaced one.
      S.hopCheckedPath = (await verifiedSave($)).path
      // The action the person saw when they pressed: a Continue setting
      // changed before the second press never runs the other one.
      S.hopCheckedBy = S.opts.continueBy
      setFlash('hop', ref('drawer.armed'), 'armed', Date.now())
      return stateChanged($)
    }
    // Re-check before the drawer closes, so a refusal stays visible.
    const v = await verifiedSave($)
    // Agents may have started since the first press.
    const busy = v.path === null ? null : await clearGuard($)
    if (v.path === null || v.path !== S.hopCheckedPath || busy) {
      $.ui.toast(v.path === null ? v.why : busy?.why ?? t('cmd.hop.saveChanged'))
      S.hopCheckedPath = null
      setFlash('hop', busy ? ref('flash.agents') : ref('flash.saveFirst'), 'refused', Date.now())
      return stateChanged($)
    }
    const checked = S.hopCheckedPath
    const checkedBy = S.hopCheckedBy
    S.hopCheckedPath = null
    S.hopCheckedBy = null
    if (checkedBy !== null && checkedBy !== S.opts.continueBy) {
      $.ui.toast(t('native.toast.continueChanged'))
      S.flash = null
      return stateChanged($)
    }
    S.flash = null
    await setView($, null)
    return S.opts.continueBy === 'compact' ? compactArm($, checked) : hopArm($, checked)
  }
  if (id === 'madeby') return openUrl($, 'https://allemaar.com/')
}

export async function keepNote($: any, text: string) {
  const note = text.trim()
  if (note === '') {
    setFlash('notes', ref('flash.typeFirst'), 'refused', Date.now())
    return stateChanged($)
  }
  await addNote($, note)
  S.notes = await listNotes($).catch(() => [])
  S.notesPage = 0
  setFlash('notes', ref('flash.kept'), 'done')
  await stateChanged($)
}


function when(ms: number, now: number) {
  const m = Math.floor(Math.max(0, now - ms) / 60_000)
  if (m < 1) return t('drawer.when.now')
  if (m < 60) return t('drawer.when.minutes', { n: m })
  const hours = Math.floor(m / 60)
  if (hours < 24) return t('drawer.when.hours', { n: hours })
  return new Date(ms).toISOString().slice(0, 10)
}

function size(n: number) {
  return n >= 1_048_576 ? t('drawer.size.mb', { n: decimal(n / 1_048_576, 1) }) : t('drawer.size.kb', { n: count(Math.max(1, Math.round(n / 1024))) })
}

type Tone = { dim: string; text: string; edge: string; hue?: string }
type Look = { accent: string; fill: string; card: string; ok: string; warn: string }

// Spacing uses fixed spacer boxes: gap and padding units do not map to
// pixels cleanly on desktop.
function kit($: any, ui: any, tn: Tone, look: Look) {
  const { Box, Text, Button } = ui
  const press = (id: string) => () => void menuPress($, id).catch(caught('menu'))
  const vsp = (key: string, height: number) => <Box key={`vs-${key}`} height={height} />
  const hsp = (key: string, width = COL_GAP) => <Box key={`hs-${key}`} width={width} minWidth={width} flexShrink={0} />
  const pill = (id: string, label: string, primary = false) => {
    const f = S.flash?.id === id ? S.flash.label : null
    return <Button key={`mn-${id}`} variant={primary && !f ? 'primary' : 'secondary'} label={f ?? label} onPress={press(id)} />
  }
  // One 28 px row; children are separated by the 12 px column gap.
  const line = (key: string, parts: any[]) => {
    const out: any[] = []
    parts.filter(Boolean).forEach((p, i) => {
      if (i > 0) out.push(hsp(`${key}-${i}`))
      out.push(p)
    })
    return (
      <Box key={`ln-${key}`} height={ROW} flexDirection="row" alignItems="center">
        {out}
      </Box>
    )
  }
  const fill = (key: string, child: any) => (
    <Box key={`fl-${key}`} flexGrow={1} flexShrink={1} minWidth={0} flexDirection="row" alignItems="center" justifyContent="flex-start">
      {child}
    </Box>
  )
  const fixed = (key: string, width: number, child: any, end = false) => (
    <Box key={`fx-${key}`} width={width} minWidth={width} flexShrink={0} flexDirection="row" alignItems="center" justifyContent={end ? 'flex-end' : 'flex-start'}>
      {child}
    </Box>
  )
  const dim = (s: string) => <Text color={tn.dim} wrap="truncate-end">{s}</Text>
  const txt = (s: string, bold = false) => <Text bold={bold || undefined} color={tn.text} wrap="truncate-end">{s}</Text>
  const header = (back: string, title: string, meta: string, extra: any = null) =>
    line('head', [pill('back', back), txt(title, true), fill('head-meta', dim(meta)), extra])
  const row = (key: string, label: string, control: any, hint: string, tag?: string | null) =>
    line(`r-${key}`, [fixed(`${key}-l`, COL_LABEL, dim(label)), fixed(`${key}-c`, COL_CONTROL, control), fill(`${key}-h`, dim(hint)), tag ? <Text key={`tag-${key}`} color={look.ok}>{tag}</Text> : null])
  const listRow = (r: { path: string; title: string; mtimeMs: number; bytes: number; project: string }, withProject: boolean, now: number) =>
    line(`s-${r.path}`, [
      fixed(`${r.path}-w`, COL_WHEN, dim(when(r.mtimeMs, now))),
      withProject ? fixed(`${r.path}-p`, COL_PROJECT, dim(r.project)) : null,
      fill(`${r.path}-t`, txt(r.title)),
      fixed(`${r.path}-z`, COL_SIZE, dim(size(r.bytes)), true),
      fixed(`${r.path}-o`, COL_OPEN, pill(`open:${r.path}`, t('drawer.open')), true),
    ])
  const card = (id: string, title: string, summary: string) => (
    <Box key={`mk-c-${id}`} flexGrow={1} height={CARD} flexDirection="row" alignItems="center" paddingX={1.6} borderStyle="round" borderColor={look.card} backgroundColor={look.card}>
      <Box flexDirection="column" flexGrow={1} flexShrink={1}>
        {txt(title, true)}
        {dim(summary)}
      </Box>
      {pill(id, '›')}
    </Box>
  )
  return { Box, Text, vsp, hsp, pill, line, fill, fixed, dim, txt, header, row, listRow, card }
}

// Tabs by id: tabs.tsx draws the labels; `ids` lets it post the id.
function tabs(ui: any, id: string, list: readonly string[], active: string, tn: Tone, look: Look, cell?: number) {
  const { Client, Button } = ui
  const labels = list.map(tabLabel)
  return Client && !S.isTabsFailed ? (
    <Client key={`sp-tabs-${id}`} module="./tabs.tsx" props={{ id, tabs: labels, ids: [...list], active, text: tn.text, dim: tn.dim, fill: look.fill, cell: cell ?? 12.5 }} />
  ) : (
    list.map(c => <Button key={`mn-tab-${id}-${c}`} variant={c === active ? 'primary' : 'secondary'} label={tabLabel(c)} onPress={() => undefined} />)
  )
}

// Rows separated by a fixed gap (4 px inside lists, 8 px between blocks).
function stack(k: any, key: string, items: any[], gap: number) {
  const out: any[] = []
  items.filter(Boolean).forEach((it, i) => {
    if (i > 0) out.push(k.vsp(`${key}-${i}`, gap))
    out.push(it)
  })
  return out
}

// The drawer, under the band row: home or the note view.
export function drawerBody($: any, ui: any, tn: Tone, look: Look) {
  const k = kit($, ui, tn, look)
  const { Box, Text } = k
  const { Input } = ui
  if (S.menuView === 'note') {
    const notes = S.notes ?? []
    const now = Date.now()
    const meta = S.flash?.id === 'notes' ? <Text color={look.ok}>{S.flash.label}</Text> : k.dim(t('native.note.kept', { n: notes.length }))
    return (
      <Box key="sp-drawer" flexDirection="column">
        {k.vsp('n-top', BLOCK)}
        <Box key="mn-note" flexDirection="row" alignItems="flex-start">
          <Box width={NOTE_W} minWidth={NOTE_W} flexShrink={0}>
            {Input ? <Input key="mn-note-input" placeholder={t('native.note.placeholder')} submitLabel={t('native.note.keep')} rows={3} autoFocus onSubmit={(v: string) => void keepNote($, v).catch(() => undefined)} /> : k.dim(t('native.note.typeCommand'))}
          </Box>
          {k.hsp('n-gap')}
          {k.pill('back', t('native.done'))}
        </Box>
        {k.vsp('n-mid', BLOCK)}
        {k.line('n-meta', [meta])}
        {stack(k, 'n-kept', notes.slice(0, 2).map(n => k.line(`k-${n.line}`, [k.fixed(`${n.line}-w`, COL_WHEN, k.dim(n.stamp ? when(Date.parse(n.stamp.replace(' ', 'T')), now) : '')), k.fill(`${n.line}-t`, k.txt(n.text)), k.pill(`remove:${n.line}`, t('drawer.remove'))])), ROW_GAP)}
        {k.vsp('n-end', BLOCK)}
      </Box>
    )
  }
  const s = S.opts
  const settingsSummary = t('native.card.settingsSummary', { mode: s.bankMode === 'remind' ? t('native.card.remind') : t('native.card.auto'), pct: exactPercent(Number(s.autoBankAt)), warm: warmWord(s.keepWarm) })
  return (
    <Box key="sp-drawer" flexDirection="column">
      {k.vsp('d-top', BLOCK)}
      {k.line('acts', [k.pill('save', t('action.saveNow'), true), k.pill('note', t('drawer.act.note')), k.pill('hop', s.continueBy === 'compact' ? t('native.act.compact') : t('native.act.clear')), k.pill('newsession', t('drawer.act.newsession'))])}
      {k.vsp('d-mid', BLOCK)}
      <Box key="mn-doors" flexDirection="row">
        {k.card('saves', t('drawer.saves'), S.saves ? t('native.card.savesSummaryN', { n: S.saves.count }) : t('native.card.savesSummary'))}
        {k.hsp('doors')}
        {k.card('settings', t('drawer.settings'), settingsSummary)}
      </Box>
      {k.vsp('d-end', BLOCK)}
    </Box>
  )
}

// A section view: it replaces the band's row while open.
export function sectionBody($: any, ui: any, tn: Tone, look: Look) {
  const k = kit($, ui, tn, look)
  const { Box } = k
  const { Select } = ui
  const view = S.menuView ?? ''
  const now = Date.now()
  // Notes is a section in the drawn menu; the native fallback keeps its drawer form.
  if (view === 'note') return drawerBody($, ui, tn, look)
  if (view === 'saves' || view === 'all') {
    const sv = S.saves
    const isAll = view === 'all'
    const list = sv?.rows ?? []
    const scopeId = sv?.scope === 'all' ? 'all' : 'project'
    const head = isAll
      ? k.header(t('native.back.saves'), t('drawer.allSaves'), sv ? t('native.savesMeta', { n: sv.count, size: size(sv.bytes) }) : '', <Box key="scope">{tabs(ui, 'scope', SCOPES, scopeId, tn, look, 15)}</Box>)
      : k.header(t('native.back'), t('drawer.saves'), t('drawer.saves.metaProject'), k.pill('all', t('drawer.allSaves')))
    const empty = list.length === 0 ? k.line('empty', [k.dim(isAll && sv?.scope === 'all' ? t('native.saves.noneIndexed') : t('native.saves.none'))]) : null
    const foot = isAll
      ? k.line('pager', [sv && sv.page > 0 ? k.pill('newer', t('native.newer')) : null, sv && sv.page < sv.pages - 1 ? k.pill('older', t('native.older')) : null, k.fill('pg', k.dim(sv ? t('drawer.saves.pages', { from: count(sv.page * 5 + 1), to: count(sv.page * 5 + list.length), total: count(sv.count), page: count(sv.page + 1), pages: count(sv.pages) }) : ''))])
      : k.line('sfoot', [k.fill('sf', k.dim(sv ? t('native.saves.inProject', { n: sv.count, size: size(sv.bytes) }) : '')), k.pill('folder', t('drawer.openFolder'))])
    return (
      <Box key="sp-section" flexDirection="column">
        {k.vsp('s-top', BLOCK)}
        {head}
        {k.vsp('s-h', BLOCK)}
        {empty}
        {stack(k, 's-list', list.map(r => k.listRow(r, isAll && sv?.scope === 'all', now)), ROW_GAP)}
        {k.vsp('s-f', BLOCK)}
        {foot}
        {k.vsp('s-end', BLOCK)}
      </Box>
    )
  }
  const name = view.slice(6).replace(/:armed$/, '')
  const isArmed = view.endsWith(':armed')
  const fields = SECTION_FIELDS[name] ?? []
  const info = sectionInfo(name)
  const control = (f: Field) =>
    Select ? (
      <Select key={`mn-sel-${f.field}`} options={f.options.map(([value, lab]) => ({ value, label: lab }))} value={String((S.opts as any)[f.field])} onSelect={(v: string) => void applySetting($, f, v).catch(() => undefined)} />
    ) : (
      k.txt(f.options.find(o => o[0] === String((S.opts as any)[f.field]))?.[1] ?? '')
    )
  const armed = (
    <Box key="arm" flexDirection="row">
      {k.pill('uninstall', t('settings.about.unAgain'), true)}
      {k.hsp('arm')}
      {k.pill('cancel', t('native.cancel'))}
    </Box>
  )
  const about =
    name === 'about'
      ? [
          k.row('version', t('native.about.version'), k.txt('1.0.0'), ''),
          k.row('updates', t('settings.about.updates'), k.pill('updates', t('settings.about.checkUpdates')), t('native.about.noRelease')),
          k.row('runlog', t('settings.about.runLog'), k.pill('runlog', t('settings.runLog.open')), t('native.about.logHint')),
          k.row('uninstall', t('settings.about.uninstall'), isArmed ? armed : k.pill('uninstall', t('settings.about.uninstall')), isArmed ? t('native.about.opensManager') : t('native.about.asksTwice')),
        ]
      : []
  const rowsOut = [
    ...info.map(([label, value, hint], i) => k.row(`i-${name}-${i}`, label, k.txt(value), hint)),
    ...fields.map(f => k.row(f.field, f.label, control(f), f.hint, S.applied === f.field ? t('native.applied') : null)),
    ...about,
  ]
  return (
    <Box key="sp-section" flexDirection="column">
      {k.vsp('g-top', BLOCK)}
      {k.header(t('native.back'), t('drawer.settings'), t('native.settings.meta'))}
      {k.vsp('g-h', BLOCK)}
      <Box key="mn-tabs" height={ROW} flexDirection="row" alignItems="center">
        {tabs(ui, 'settings', SETUP_CARDS, name, tn, look)}
      </Box>
      {k.vsp('g-t', BLOCK)}
      {stack(k, 'g-rows', rowsOut, ROW_GAP)}
      {k.vsp('g-end', BLOCK)}
    </Box>
  )
}

// ---- The drawn Menu: one picture per view with a transparent click layer
// over it. ----

export const MENU_VERSION = '1.0.0'

function menuData(width: number, scheme: 'dark' | 'light', stateTag: string, stateKey: string): MenuData {
  const o = S.opts as any
  const u = isUndoShown() ? S.undo : null
  return {
    view: S.menuView ?? '',
    opts: { bankMode: o.bankMode, autoBankAt: o.autoBankAt, saveModel: o.saveModel, keepWarm: o.keepWarm, compactModel: o.compactModel, motion: o.motion, continueBy: o.continueBy, hopContinue: o.hopContinue },
    flash: isFlashShown() ? S.flash : null,
    applied: S.applied,
    saves: S.saves,
    notes: S.notes,
    notesPage: S.notesPage,
    width,
    scheme,
    stateTag,
    stateKey,
    version: MENU_VERSION,
    now: Date.now(),
    isNoteWriting: S.isNoteWriting,
    // Made when drawn, so a language switch shows the Undo in the new language.
    undo: u ? { kind: u.kind, label: undoWords(u, snapshot().pick), at: u.at } : null,
    isPaused: S.isPaused,
    armSecs: Math.round(HOP_ARM_MS / 1000),
    cache: cacheOfModel(),
    conflicts: settle.list.length,
    settle: S.menuView === 'settle' ? { list: settle.list, index: settle.index, pick: settle.pick, flash: settle.flash ? tr(settle.flash) : null, isLoaded: settle.isLoaded } : null,
    exportView: S.menuView === 'export' ? exportViewOf() : null,
  }
}

function exportViewOf(): ExportView {
  const b = currentExport()
  const c = exporting.choice
  const f = exporting.flash
  if (!b) return { on: { ...c.on }, isHiding: c.isHiding, summary: '', title: '', preview: [], hidden: [], foot: '', flash: null, isEmpty: true, which: null }
  const lines = b.text.split(String.fromCharCode(10))
  const title = /^#\s+(.+)$/.exec(lines[0] ?? '')?.[1] ?? ''
  // The preview only: the copied or written text keeps its English heading.
  const nowLabel = `${t('drawer.export.now')} `
  const preview = lines.slice(title ? 1 : 0).filter(l => l.trim() !== '').map(l => l.replace(/^>\s*\*\*Now:\*\*\s*/, () => nowLabel).replace(/^- \[[RDLQ]\d+\]\s*/, '- '))
  const pages = t('drawer.export.pagesN', { n: b.pages })
  return {
    on: { ...c.on },
    isHiding: c.isHiding,
    summary: exportSummary(b, c),
    title,
    preview,
    hidden: b.hidden,
    foot: c.isHiding && b.privateHidden > 0 ? t('drawer.pair', { a: pages, b: t('drawer.export.privateN', { n: b.privateHidden }) }) : pages,
    flash: exportFlash(f),
    isEmpty: false,
    which: exportWhich(),
  }
}

// The export's confirmation from its id (export.ts keeps the id, never words).
function exportFlash(f: string | null) {
  if (f === 'copied') return flashOf('export-copy', ref('flash.copied'), 'done')
  if (f === 'copyFailed') return flashOf('export-copy', ref('flash.couldNotCopy'), 'refused')
  if (f === 'filled') return flashOf('export-file', ref('flash.inPrompt'), 'info')
  if (f === 'fillFailed') return flashOf('export-file', ref('flash.noPrompt'), 'refused')
  if (f === 'saved') return flashOf('export-file', ref('flash.saved'), 'done')
  return null
}

export function cacheOfModel(): MenuCache | null {
  const c = getModel()?.cache
  return c ? { temp: c.temp, left: c.left, ttl: c.ttl, isWarming: c.isWarming, coolsAt: c.coolsAt, isForkable: c.isForkable, lastReplyAt: c.lastReplyAt, isShortChat: S.isShortChat === true } : null
}

// The band's inner width in px. Measured on desktop: the card is 6 px wider
// than its cells, and its 1 px border and 8 px padding each side leave
// columns x 7.5 - 12 inside.
export function menuWidthPx(bodyColumns: number) {
  // The drawer picture fills this width exactly (no extra inset), so its
  // right inset equals the left: the band's own padding.
  return Math.max(60, Math.floor(bodyColumns)) * CELL - 12
}

// Kept so a redraw that changes nothing shown (a hover, a tick) hands the app
// the same source and its one-shot motion plays once. A real change draws a
// new picture with the old data as `prev`.
type Drawn = { key: string; data: MenuData; svg: string; regions: Region[]; vis: Record<string, VisBox>; h: number }
let lastDrawn: Drawn | null = null
let lastTracedCols = -1

function drawnKey(d: MenuData) {
  return JSON.stringify({ ...d, now: Math.floor(d.now / 60_000), lang: langKey() })
}

// The open band's border and padding in px.
export const BAND_CHROME_PX = 24
const CAP_SLACK_PX = 20
// The compact drawer when the open band would pass the visible cap
// (maxRows, half the window rows).
export function pickCompact(maxRows: number | null, headerPx: number, drawerPx: number) {
  const totalPx = BAND_CHROME_PX + headerPx + drawerPx
  const capPx = maxRows === null ? Infinity : maxRows * 20 + BAND_CHROME_PX - CAP_SLACK_PX
  return { isCompact: totalPx > capPx, totalPx, capPx }
}
let lastCompactTrace = ''

// Null when there is no scene or no Svg/Client: the caller draws native rows.
export function drawnMenu(ui: any, bandCols: number, scheme: 'dark' | 'light', stateTag: string, stateKey = '', logo?: string, fit: { maxRows: number | null; headerPx: number } ={ maxRows: null, headerPx: 40 }) {
  const { Box, Svg, Client } = ui
  if (!Svg || !Client || S.isTabsFailed) return null
  const width = menuWidthPx(bandCols)
  // Diagnostic log line.
  if (bandCols !== lastTracedCols) {
    lastTracedCols = bandCols
    noteCompact('menu', `drawer cols ${bandCols} width ${width}`)
  }
  const base = { ...menuData(width, scheme, stateTag, stateKey), logo }
  let data: MenuData = base
  if (base.view === 'home') {
    // The full drawer's height is fixed (DRAWER_H): no scene is built to decide.
    const pick = pickCompact(fit.maxRows, fit.headerPx, sceneRows(DRAWER_H) * 20)
    if (pick.isCompact) data = { ...base, isCompact: true }
    const drawnPx = pick.isCompact ? BAND_CHROME_PX + fit.headerPx + sceneRows(DRAWER_H_COMPACT) * 20 : pick.totalPx
    const trace = `drawer ${pick.isCompact ? 'compact' : 'full'} maxRows ${fit.maxRows ?? '?'} total ${drawnPx}px (full ${pick.totalPx}px) cap ${pick.capPx}px`
    if (trace !== lastCompactTrace) {
      lastCompactTrace = trace
      noteCompact('menu', trace)
    }
  }
  const key = drawnKey(data)
  if (lastDrawn === null || lastDrawn.key !== key) {
    const prev = lastDrawn?.data ?? null
    const sc = menuScene(data, prev)
    if (!sc) return null
    // As tall as its box, or the picture is letterboxed under its hover layer.
    sc.h = sceneRows(sc.h) * 20
    lastDrawn = { key, data, svg: sc.svg(), regions: sc.regions, vis: sc.vis, h: sc.h }
  }
  const dr = lastDrawn
  const wCells = width / CELL
  const hRows = sceneRows(dr.h)
  const isHome = S.menuView === 'home'
  const cols = Math.round(width / CELL)
  // No drawn tooltip: the hovered control's tip shows in the band's text line.
  // Hover and focus marks are drawn into the drawer's own picture.
  const source = withMarks(dr.svg, marksParts(width, hRows * 20, palette(scheme), dr.vis, { hover: S.menuHover, focus: S.menuFocus, regions: dr.regions }))
  dr.svg = stillOf(dr.svg)
  return (
    <Box key={isHome ? 'sp-drawer' : 'sp-section'} position="relative" width={wCells} height={hRows}>
      <Box key="mp" position="absolute" top={0} left={0}>
        <Svg source={source} alt="savepoint menu" width={width} height={hRows * 20} />
      </Box>
      <Box key="mh-all" position="absolute" top={0} left={0}>
        <Client key="menu-hit-all" module="./svg-hit.tsx" width={cols} height={hRows} props={{ id: 'menu-all', regions: clickRegions(dr.regions, dr.vis), cellPx: CELL, rowPx: 20, cols, rows: hRows }} />
      </Box>
    </Box>
  )
}


export async function undoLast($: any) {
  const u = S.undo
  if (!u) return stateChanged($)
  if (u.kind === 'setting' && u.field && u.old !== undefined) {
    // paneSeg knows the language too (its options come from the loaded
    // files), so the drawer's Undo puts a language back like the dock's.
    const g = paneSeg(u.field)
    // applySetting clears the offer only when the restore is stored; a failed
    // write keeps it, so Undo can be pressed again.
    if (g) return applySetting($, { field: u.field, label: g.label, hint: g.hint, options: g.options, isNumber: g.isNumber }, u.old, true)
  }
  S.undo = null
  if (u.kind === 'note' && u.note) {
    await restoreNote($, u.note, u.index ?? 0).catch(() => undefined)
    S.notes = await listNotes($).catch(() => [])
  }
  return stateChanged($)
}

export async function menuMessage($: any, data: any) {
  if (S.menuView === null) return
  if (typeof data?.press === 'string') {
    const id: string = data.press
    if (id === 'note-write') {
      const r: any = await $.prompt.fill({ text: '/save-note ' }).catch((e: any) => ({ isFilled: false, reason: String(e?.message ?? e) }))
      noteCompact('menu', `note write -> ${r?.isFilled === false ? `not filled: ${String(r?.reason ?? '').slice(0, 100)}` : 'prompt filled'}`)
      S.isNoteWriting = r?.isFilled !== false
      if (!S.isNoteWriting) setFlash('notes', ref('flash.typeNote'), 'info', Date.now())
      return stateChanged($)
    }
    if (id.startsWith('soon:')) return
    if (id === 'toggle-paused') return togglePaused($)
    if (id === 'hide-band') return toggleBand($)
    if (id.startsWith('toggle:')) {
      const field = id.slice(7)
      const g = segOf(field)
      if (!g) return
      const isOn = String((S.opts as any)[field]) === g.options[0]![0]
      S.flash = null
      S.applied = null
      return applySetting($, { field, label: g.label, hint: g.hint, options: g.options, isNumber: g.isNumber }, isOn ? g.options[1]![0] : g.options[0]![0])
    }
    if (id.startsWith('set:')) {
      const [, field, value] = id.split(':')
      const g = field ? segOf(field) : undefined
      if (!g || value === undefined) return
      S.flash = null
      S.applied = null
      return applySetting($, { field: field!, label: g.label, hint: g.hint, options: g.options, isNumber: g.isNumber }, value)
    }
    if (id === 'settings') {
      // The host may leave the pane undrawn; say so instead of a silent click.
      if (!(await openPane($))) await $.ui.toast(t('native.toast.noPane')).catch(() => undefined)
      return
    }
    return menuPress($, id)
  }
  if ('hover' in (data ?? {})) {
    const h2 = typeof data.hover === 'string' ? data.hover : null
    if (h2 === S.menuHover) return
    S.menuHover = h2
    // The one shared hover: its tip shows in the band text, expires after TIP_MS.
    S.bandHover = h2
    S.bandHoverAt = Date.now()
    return stateChanged($)
  }
  if ('focus' in (data ?? {})) {
    S.menuFocus = typeof data.focus === 'string' ? data.focus : null
    return stateChanged($)
  }
}
