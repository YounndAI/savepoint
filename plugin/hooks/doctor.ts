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

import { DEFAULT_OPTIONS } from './core'
import { diagPath, noteCompact, writeDiag } from './diag'
import { badSettings, buildChecks, doctorCounts, doctorLogLine, LEFTOVER_SUBDIRS, leftoversIn, type DoctorCheck, type DoctorInput, type DoctorRun } from './doctor-checks'
import { linkInChain } from './folders'
import { ledgerDamage } from './ledger'
import { togglePaused } from './footer'
import { trashPath } from './open'
import { clock, languageReport, t } from './i18n/index'
import { SETTINGS_KEY, S, bumpTick, getAppScheme } from './shared'

export { badSettings, buildChecks, doctorCounts, doctorLogLine, isLeftover, languageCheck, LEFTOVER_SUBDIRS, leftoversIn } from './doctor-checks'
export type { CheckFix, CheckStatus, DoctorCheck, DoctorInput, DoctorRun } from './doctor-checks'

let last: DoctorRun | null = null
let armed: string | null = null
let busy = false

export const doctorRun = () => last
export const doctorArmed = () => armed

async function homeOf($: any) {
  return String((await $.env.get('USERPROFILE').catch(() => null)) || (await $.env.get('HOME').catch(() => null)) || '').replace(/[\\/]+$/, '')
}

export async function gatherDoctor($: any, runningVersion: string, folder: string | null): Promise<DoctorInput> {
  const home = await homeOf($)
  const dp = await diagPath($).catch(() => null)
  let runLog: DoctorInput['runLog'] = null
  if (dp) {
    const has = await $.fs.exists(dp).catch(() => false)
    if (!has) runLog = { path: dp, state: 'missing' }
    else {
      const txt = await $.fs.read(dp).catch(() => null)
      let ok = false
      try {
        ok = typeof txt === 'string' && JSON.parse(txt) !== null
      } catch {
        ok = false
      }
      runLog = { path: dp, state: ok ? 'ok' : 'bad' }
    }
  }
  let leftovers: string[] | null = null
  let hooksDir: string | null = null
  let installedVersion: string | null = null
  if (home) {
    const root = `${home}/.claude/mods/savepoint`
    const list: unknown = await $.fs.list(`${root}/hooks`).catch(() => null)
    if (Array.isArray(list)) {
      hooksDir = `${root}/hooks`
      leftovers = leftoversIn(`${root}/hooks`, list)
      for (const sub of LEFTOVER_SUBDIRS) {
        const dir = `${root}/hooks/${sub}`
        const more: unknown = await $.fs.list(dir).catch(() => null)
        if (Array.isArray(more)) leftovers.push(...leftoversIn(dir, more))
      }
    }
    const pj = await $.fs.read(`${root}/.claude-plugin/plugin.json`).catch(() => null)
    try {
      const v = typeof pj === 'string' ? JSON.parse(pj)?.version : null
      installedVersion = typeof v === 'string' ? v : null
    } catch {
      installedVersion = null
    }
  }
  const folderExists = folder ? await $.fs.exists(folder).catch(() => null) : null
  const folderLink = folder ? await linkInChain($, folder).catch(() => null) : null
  const ledgerDamage = folder && folderExists ? await damagedLedgers($, folder).catch(() => null) : null
  const stored: any = await $.store.get(SETTINGS_KEY).catch(() => null)
  const o = S.opts as any
  return {
    isPaused: S.isPaused,
    folder,
    folderExists,
    folderLink,
    runLog,
    leftovers,
    hooksDir,
    installedVersion,
    runningVersion,
    stored: stored && typeof stored === 'object' ? stored : null,
    opts: { keepWarm: o.keepWarm, effortMode: o.effortMode ?? 'off', routeMode: o.routeMode ?? 'off', saveModel: o.saveModel, compactModel: o.compactModel, appearance: o.appearance ?? 'auto', language: o.language ?? 'auto' },
    appScheme: await getAppScheme($).catch(() => null),
    lang: languageReport(),
    ledgerDamage,
  }
}

const LEDGER_SCAN_MAX = 50

async function damagedLedgers($: any, folder: string) {
  const list: unknown = await $.fs.list(`${folder}/ledger`).catch(() => null)
  if (!Array.isArray(list)) return null
  const out: { file: string; lines: number[] }[] = []
  const names = list
    .map(e => (typeof e === 'string' ? e : typeof (e as any)?.name === 'string' ? String((e as any).name) : ''))
    .filter(n => /^[A-Za-z0-9][A-Za-z0-9-]*\.jsonl$/.test(n))
  for (const name of names.slice(0, LEDGER_SCAN_MAX)) {
    const text = await $.fs.read(`${folder}/ledger/${name}`).catch(() => null)
    if (typeof text !== 'string') continue
    const lines = ledgerDamage(text)
    if (lines.length > 0) out.push({ file: `ledger/${name}`, lines })
  }
  return out
}

export async function runDoctor($: any, runningVersion: string, folder: string | null) {
  if (busy) {
    noteCompact('doctor', 'run skipped: a run is in progress')
    return last
  }
  busy = true
  try {
    last = { checks: buildChecks(await gatherDoctor($, runningVersion, folder)), at: Date.now() }
    armed = null
  } catch (err: any) {
    noteCompact('doctor', `run failed: ${String(err?.message ?? err).slice(0, 120)}`)
    throw err
  } finally {
    busy = false
  }
  noteCompact('doctor', doctorLogLine(last))
  void writeDiag($).catch(() => undefined)
  await bumpTick($)
  return last
}

export const DOCTOR_BUSY_MS = 600
let shownBusy = false
export const doctorBusy = () => shownBusy

export function doctorDoneText(run: DoctorRun) {
  const c = doctorCounts(run.checks)
  return t('doctor.done', { healthy: c.healthy, total: c.total, at: clock(run.at) })
}

export async function runChecksPressed($: any, runningVersion: string, folder: string | null) {
  if (busy || shownBusy) return last
  shownBusy = true
  const t0 = Date.now()
  await bumpTick($)
  let run: DoctorRun | null = null
  try {
    run = await runDoctor($, runningVersion, folder)
  } finally {
    const left = DOCTOR_BUSY_MS - (Date.now() - t0)
    if (left > 0) await $.clock.sleep(left).catch(() => undefined)
    shownBusy = false
    await bumpTick($)
  }
  if (run) await Promise.resolve().then(() => $.ui.toast(doctorDoneText(run!))).catch(() => undefined)
  return run
}

export async function doctorPress($: any, id: string, runningVersion: string, folder: string | null) {
  if (id === 'doc-run') return runChecksPressed($, runningVersion, folder)
  if (id === 'doc-no') {
    armed = null
    return bumpTick($)
  }
  const c = last?.checks.find(x => x.id === id.slice(id.indexOf(':') + 1))
  if (!c?.fix) return
  if (id.startsWith('doc-fix:')) {
    armed = armed === c.id ? null : c.id
    return bumpTick($)
  }
  if (!id.startsWith('doc-yes:') || armed !== c.id) return
  armed = null
  const said = await applyFix($, c)
  await $.ui.toast(said).catch(() => undefined)
  return runDoctor($, runningVersion, folder)
}

async function applyFix($: any, c: DoctorCheck): Promise<string> {
  if (c.id === 'saving') {
    if (S.isPaused) await togglePaused($)
    return t('doctor.fixed.saving')
  }
  if (c.id === 'settings') {
    const kept: any = await $.store.get(SETTINGS_KEY).catch(() => null)
    if (!kept || typeof kept !== 'object') return t('doctor.fixed.noRead')
    const bad = badSettings(kept)
    const next = { ...kept }
    for (const b of bad) {
      next[b.key] = (DEFAULT_OPTIONS as any)[b.key]
      ;(S.opts as any)[b.key] = (DEFAULT_OPTIONS as any)[b.key]
    }
    const ok = await $.store.set(SETTINGS_KEY, next).then(() => true).catch(() => false)
    return ok ? t('doctor.fixed.stored', { keys: bad.map(b => b.key).join(', ') }) : t('doctor.fixed.noStore')
  }
  const moved: string[] = []
  const kept: string[] = []
  for (const p of c.fix?.files ?? []) {
    const r = await trashPath($, p).catch(() => false)
    ;(r === true ? moved : kept).push(p)
  }
  if (kept.length === 0) return t('doctor.fixed.trashed', { n: moved.length })
  return moved.length === 1 ? t('doctor.fixed.partly.oneMoved', { moved: moved.length, kept: kept.length }) : t('doctor.fixed.partly.manyMoved', { moved: moved.length, kept: kept.length })
}
