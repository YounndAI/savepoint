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

// Doctor's pure part: the checks from gathered input, their counts and the
// run-log line. No host calls, so the width harness can build real rows.
import { DEFAULT_OPTIONS, readOptions } from './core'
import { languageReport, ref, t, tr, type MessageRef } from './i18n/index'

export type CheckStatus = 'needs' | 'note' | 'ok' | 'skip'
export type CheckFix = { readonly label: string; readonly what: string; files: string[] }
export type DoctorCheck = { id: string; readonly title: string; detail: string; status: CheckStatus; fix?: CheckFix }

// Row titles and fixes are kept as message refs and worded when read, so a
// language switch repaints a finished run. Detail lines stay English
// (diagnostics). `what` is a ref, or a function for the settings fix, which
// lists setting ids and values.
function row(id: string, title: MessageRef, detail: string, status: CheckStatus, fix?: { label: MessageRef; what: MessageRef | (() => string); files: string[] }): DoctorCheck {
  const c = Object.defineProperty({ id, detail, status } as any, 'title', { get: () => tr(title), enumerable: true })
  if (fix) {
    const what = fix.what
    c.fix = Object.defineProperties({ files: fix.files } as any, {
      label: { get: () => tr(fix.label), enumerable: true },
      what: { get: () => (typeof what === 'function' ? what() : tr(what)), enumerable: true },
    })
  }
  return c as DoctorCheck
}
export type DoctorRun = { checks: DoctorCheck[]; at: number }

export type DoctorInput = {
  isPaused: boolean
  folder: string | null
  folderExists: boolean | null
  folderLink: string | null
  runLog: { path: string; state: 'ok' | 'missing' | 'bad' } | null
  leftovers: string[] | null // installed hooks files the release does not ship; null: not checked
  hooksDir?: string | null // the folder the leftover check listed
  installedVersion: string | null
  runningVersion: string
  stored: Record<string, unknown> | null // the mod's stored settings; null: none or unreadable
  opts: { keepWarm: string; effortMode: string; routeMode: string; saveModel: string; compactModel: string; appearance: string; language: string }
  appScheme: 'dark' | 'light' | null
  lang?: LangReport | null // languageReport() from hooks/i18n; null: not read
}

type LangReport = ReturnType<typeof languageReport>

const LANG_SOURCE: Record<string, string> = { pick: 'your pick', claude: "Claude Code's language setting", default: 'the default', missing: "Auto (Claude Code's language setting, else English), because no file is loaded for your pick" }

// Pure: the language row. Its text stays English (diagnostics), whatever
// language savepoint shows.
export function languageCheck(r: LangReport | null): DoctorCheck {
  if (r === null) return row('language', ref('doctor.lang.title'), 'Not checked: the language files have not loaded yet.', 'skip')
  const bad = r.files.filter(f => f.problems.length > 0)
  const loaded = r.files.filter(f => f.tag !== null && !f.problems.some(p => p.drop && p.key === null)).length
  const shows = `Shows ${r.tag}, from ${LANG_SOURCE[r.source] ?? r.source}.`
  // Keys a drawn view asked for and the shown language lacked, per language.
  const missed = Object.entries(r.missing ?? {}).filter(([, keys]) => keys.length > 0)
  const missText = missed.length === 0 ? '' : ` Missing while drawing, shown in English: ${missed.map(([tag, keys]) => `${tag} ${keys.length} key${keys.length === 1 ? '' : 's'}`).join(', ')}.`
  if (r.source === 'missing') return row('language', ref('doctor.lang.noFile', { pick: r.pick }), `${shows} Add hooks/i18n/locales/${r.pick}.json, or pick another language in Look.`, 'note')
  if (bad.length > 0) {
    const words = bad.slice(0, 3).map(f => {
      const p = f.problems[0]!
      // The report keeps the first problems and counts the rest in more.
      const n = f.problems.length + (f.more ?? 0)
      return `${f.name}: ${n} problem${n === 1 ? '' : 's'}, first ${p.key ? `${p.key}: ` : ''}${p.reason}`
    })
    const more = bad.length > 3 ? `; ${bad.length - 3} more files` : ''
    return row('language', ref('doctor.lang.problems', { n: bad.length }), `${shows} ${words.join('; ')}${more}. Missing or broken keys show in English.${missText}`, 'note')
  }
  const files = loaded === 0 ? 'No language files besides English.' : `${loaded} language file${loaded === 1 ? '' : 's'} loaded besides English.`
  if (missed.length > 0) return row('language', ref('doctor.lang.someEnglish'), `${shows} ${files}${missText}`, 'note')
  return row('language', ref('doctor.lang.title'), `${shows} ${files}`, 'ok')
}

const ORDER: Record<CheckStatus, number> = { needs: 0, note: 1, ok: 2, skip: 3 }
const RESETTABLE = Object.keys(DEFAULT_OPTIONS).filter(k => k !== 'reprimePath')

// Pure: stored values the reader would not accept, with what they become.
export function badSettings(stored: Record<string, unknown> | null): { key: string; old: string; now: string }[] {
  if (!stored) return []
  const read = readOptions(stored) as Record<string, unknown>
  return RESETTABLE.filter(k => k in stored && String(stored[k]) !== String(read[k])).map(k => ({ key: k, old: String(stored[k]), now: String(read[k]) }))
}

// Pure: a hooks file a release never ships (probe and backup leftovers).
export function isLeftover(name: string) {
  return /probe/i.test(name) || /\.(bak|orig|tmp|old)$/i.test(name) || /~$/.test(name)
}

// Folders under hooks/ that hold code, scanned like hooks/ itself.
export const LEFTOVER_SUBDIRS = ['i18n', 'i18n/en']

// Pure: leftover paths from one folder listing. The host may list names
// only (strings) or entries with a name; an entry that says it is not a
// file is skipped.
export function leftoversIn(dir: string, list: unknown[]): string[] {
  const out: string[] = []
  for (const e of list) {
    const name = typeof e === 'string' ? e : e && typeof e === 'object' && typeof (e as any).name === 'string' ? (e as any).name as string : null
    if (name === null) continue
    const kind = typeof e === 'object' && e !== null ? (e as any).kind : undefined
    if (kind !== undefined && kind !== 'file') continue
    if (isLeftover(name)) out.push(`${dir}/${name}`)
  }
  return out
}

// Pure: every check from what was read, needs-you first.
export function buildChecks(i: DoctorInput): DoctorCheck[] {
  const out: DoctorCheck[] = []
  out.push(i.isPaused
    ? row('saving', ref('doctor.saving.paused'), 'Saves happen only when you press Save. Fix turns it back on.', 'needs', { label: ref('doctor.saving.fix'), what: ref('doctor.saving.fixWhat'), files: [] })
    : row('saving', ref('doctor.saving.on'), 'savepoint saves at the save point you set in Saving.', 'ok'))
  if (i.folder === null || i.folderExists === null) out.push(row('folder', ref('doctor.folder.title'), 'Not checked: the folder in use is not known yet.', 'skip'))
  else if (i.folderLink) out.push(row('folder', ref('doctor.folder.link'), `${i.folderLink} is a link, so saves land somewhere else. Pick a plain folder in Saving.`, 'needs'))
  else if (!i.folderExists) out.push(row('folder', ref('doctor.folder.notMade'), `${i.folder} is made at the first save.`, 'note'))
  else out.push(row('folder', ref('doctor.folder.ok'), i.folder, 'ok'))
  if (i.runLog === null) out.push(row('runlog', ref('doctor.runlog.title'), 'Not checked: no home folder to read it from.', 'skip'))
  else if (i.runLog.state === 'bad') out.push(row('runlog', ref('doctor.runlog.bad'), 'savepoint will not write over it, so the log has stopped. Fix moves it to the bin and a new one starts.', 'needs', { label: ref('doctor.runlog.fix'), what: ref('doctor.fix.moveWhat', { n: 1 }), files: [i.runLog.path] }))
  else out.push(row('runlog', i.runLog.state === 'ok' ? ref('doctor.runlog.ok') : ref('doctor.runlog.later'), i.runLog.path, 'ok'))
  if (i.leftovers === null) out.push(row('leftovers', ref('doctor.left.title'), 'Not checked: the installed copy was not found in ~/.claude/mods/savepoint.', 'skip'))
  else if (i.leftovers.length > 0) {
    const n = i.leftovers.length
    out.push(row('leftovers', ref('doctor.left.some', { n }), 'They are not part of this release and can load as code. Fix moves them to the bin.', 'needs', { label: ref('doctor.left.fix', { n }), what: ref('doctor.fix.moveWhat', { n }), files: i.leftovers }))
  } else out.push(row('leftovers', ref('doctor.left.none'), i.hooksDir ? `Checked ${i.hooksDir}: only release files.` : 'The installed hooks folder holds only release files.', 'ok'))
  if (i.installedVersion === null) out.push(row('version', ref('doctor.version.title'), `Running ${i.runningVersion}. Not compared: no installed plugin.json found.`, 'skip'))
  else if (i.installedVersion !== i.runningVersion) out.push(row('version', ref('doctor.version.restart'), `Running ${i.runningVersion}, installed ${i.installedVersion}. Restart Claude Code to load it.`, 'needs'))
  else out.push(row('version', ref('doctor.version.ok'), `savepoint ${i.runningVersion}`, 'ok'))
  const bad = badSettings(i.stored)
  if (bad.length > 0) out.push(row('settings', ref('doctor.settings.bad', { n: bad.length }), 'savepoint uses the default instead. Fix stores the default.', 'needs', { label: ref('doctor.settings.fix'), what: () => bad.map(b => t('doctor.settings.fixLine', { key: b.key, old: b.old, now: b.now })).join('; '), files: [] }))
  else out.push(row('settings', ref('doctor.settings.ok'), 'Every stored value is one savepoint knows.', 'ok'))
  const spend = [i.opts.keepWarm !== 'off' ? 'keep warm' : '', i.opts.effortMode !== 'off' ? 'effort per message' : '', i.opts.routeMode !== 'off' ? 'model routing' : ''].filter(Boolean)
  out.push(spend.length > 0
    ? row('spending', ref('doctor.spend.some'), `On: ${spend.join(', ')}. Each request is a row in the Run log; Requests and Judge turn them off.`, 'note')
    : row('spending', ref('doctor.spend.none'), 'Keep warm, effort per message and model routing are off.', 'ok'))
  // appearance is 'dark' or 'light' here: readOptions keeps only known values.
  if (i.opts.appearance !== 'auto') out.push(row('theme', i.opts.appearance === 'light' ? ref('doctor.theme.light') : ref('doctor.theme.dark'), 'Match Claude Code in Look follows the app instead.', 'ok'))
  else if (i.appScheme === null) out.push(row('theme', ref('doctor.theme.title'), 'Not checked: the app has not reported its Appearance yet. Open the menu once.', 'skip'))
  else out.push(row('theme', ref('doctor.theme.follows'), `The app reports ${i.appScheme}.`, 'ok'))
  out.push(languageCheck(i.lang ?? null))
  return out.map((c, n) => [c, n] as const).sort((a, b) => ORDER[a[0].status] - ORDER[b[0].status] || a[1] - b[1]).map(x => x[0])
}

export function doctorCounts(checks: readonly DoctorCheck[]) {
  const run = checks.filter(c => c.status !== 'skip')
  return { healthy: run.filter(c => c.status !== 'needs').length, total: run.length, needs: checks.filter(c => c.status === 'needs').length, skipped: checks.length - run.length }
}

// Pure: one run-log row for a Doctor run (no paths, no values).
export function doctorLogLine(run: DoctorRun) {
  const c = doctorCounts(run.checks)
  const left = run.checks.find(x => x.id === 'leftovers')
  const n = left?.fix ? left.fix.files.length : left?.status === 'skip' ? 'not checked' : 0
  const needs = run.checks.filter(x => x.status === 'needs').map(x => x.id)
  return `run ${c.needs}/${run.checks.length} need you; leftovers ${n}${needs.length ? `; ${needs.join(',')}` : ''}`
}
