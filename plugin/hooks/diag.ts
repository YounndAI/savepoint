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

// Diagnostics: a per-user, per-session JSON file, and hook counters.

import { S } from './shared'

export const perf: Record<string, { n: number; ms: number; max: number }> = {}
const perfSince = Date.now()

export function rec(name: string, ms: number) {
  const p = perf[name] ?? (perf[name] = { n: 0, ms: 0, max: 0 })
  p.n++
  p.ms += ms
  if (ms > p.max) p.max = ms
}

export function perfText() {
  const mins = Math.max(1, (Date.now() - perfSince) / 60_000)
  const rows = Object.entries(perf)
    .sort((a, b) => b[1].n - a[1].n)
    .map(([k, p]) => `${k.padEnd(14)} ${String(p.n).padStart(6)} calls  ${(p.n / mins).toFixed(1).padStart(6)}/min  avg ${(p.ms / p.n).toFixed(1)} ms  max ${p.max} ms`)
  return [`savepoint perf over ${mins.toFixed(1)} min since load`, ...rows].join('\n')
}

export const diag: {
  warm: { at: string; kind?: 'warm'; ok: boolean; read: number; write: number; note: string }[]
  compacts: { at: string; how: string; result: string }[]
  // Language load problems and missing keys: their own ring, so they never
  // push save and compaction rows out of `compacts`.
  lang: { at: string; line: string }[]
  turns: Record<string, unknown>[] // run log: judge calls and main requests
  // Judge picks tally for the session: kept apart from the 80-row window.
  judge: { turns: number; low: number; medium: number; high: number; routed: number }
} = { warm: [], compacts: [], lang: [], turns: [], judge: { turns: 0, low: 0, medium: 0, high: 0, routed: 0 } }

// The tally's schema. A file written before the tally counted the judge's
// own picks holds effort-sent counts under the same key; only a file marked
// with this version adds to the tally on load.
export const JUDGE_TALLY_V = 2

export function resetJudge() {
  diag.judge = { turns: 0, low: 0, medium: 0, high: 0, routed: 0 }
}

let diagDir: string | null = null
let lastDiag = ''

// Per user: <home>/.claude/savepoint/diag, resolved once from the environment.
export async function diagPath($: any) {
  if (diagDir === null) {
    const home = String((await $.env.get('USERPROFILE').catch(() => null)) || (await $.env.get('HOME').catch(() => null)) || '').replace(/[\\/]+$/, '')
    diagDir = home ? `${home}/.claude/savepoint/diag` : ''
  }
  // Read the id each time: /clear changes it, and savepoint resets its copy.
  const id = String(await $.session.id().catch(() => '')).slice(0, 8) || S.sessionId8 || 'session'
  return diagDir ? `${diagDir}/${id}.json` : null
}

// The run log survives a restart: before the first write to a
// session's file, the file already there is read and its rows kept. A file
// that exists but cannot be read or parsed is never overwritten.
let loadedFor: string | null = null
let blockedFor: string | null = null

function mergeRows(old: any, key: 'turns' | 'warm' | 'compacts' | 'lang', cap: number) {
  const prev: unknown[] = Array.isArray(old?.[key]) ? old[key] : []
  // A row already in the file is not added twice (a second load in one module).
  const had = new Set(prev.map(x => JSON.stringify(x)))
  ;(diag as any)[key] = [...prev, ...(diag as any)[key].filter((x: unknown) => !had.has(JSON.stringify(x)))].slice(-cap)
}

export async function loadDiag($: any, dp: string) {
  if (loadedFor === dp) return true
  if (blockedFor === dp) return false
  const there = await $.fs.exists(dp).catch(() => null)
  if (there === null || there === undefined) return false // not known: try again next write
  if (there) {
    const text = await $.fs.read(dp).catch(() => null)
    let old: any = null
    try {
      old = typeof text === 'string' ? JSON.parse(text) : null
    } catch {
      old = null
    }
    if (old === null || typeof old !== 'object') {
      blockedFor = dp
      return false
    }
    mergeRows(old, 'turns', 80)
    mergeRows(old, 'warm', 20)
    mergeRows(old, 'compacts', 20)
    mergeRows(old, 'lang', 20)
    const j = old?.judge
    if (old?.judgeV === JUDGE_TALLY_V && j && typeof j === 'object') for (const k of ['turns', 'low', 'medium', 'high', 'routed'] as const) diag.judge[k] = Math.max(diag.judge[k], Number(j[k]) || 0)
  }
  loadedFor = dp
  return true
}

export async function writeDiag($: any) {
  const dp = await diagPath($)
  if (!dp) return
  if (!(await loadDiag($, dp))) return
  const body = JSON.stringify({ perf, ...diag, judgeV: JUDGE_TALLY_V }, null, 1)
  if (body === lastDiag) return
  lastDiag = body
  await $.fs.write(dp, JSON.stringify({ at: new Date().toISOString(), perf, ...diag, judgeV: JUDGE_TALLY_V }, null, 1)).catch(() => undefined)
}

export function noteCompact(how: string, result: string) {
  diag.compacts = [...diag.compacts, { at: new Date().toISOString(), how, result }].slice(-20)
}

// A language line, already short and without paths (hooks/i18n builds it, register passes it through safeReason).
export function noteLang(line: string) {
  diag.lang = [...diag.lang, { at: new Date().toISOString(), line }].slice(-20)
}

export function noteTurn(entry: Record<string, unknown>) {
  diag.turns = [...diag.turns, { at: new Date().toISOString(), ...entry }].slice(-80)
}

export function noteFork(entry: { kind?: 'warm'; ok: boolean; read: number; write: number; note: string }) {
  diag.warm = [...diag.warm, { at: new Date().toISOString(), ...entry }].slice(-20)
}

// Session start: bring the kept run log into memory before anything reads or writes it.
export async function primeDiag($: any) {
  loadedFor = null
  blockedFor = null
  lastDiag = ''
  const dp = await diagPath($)
  if (dp) await loadDiag($, dp)
}

// Pure: an error's message, short, with any TypeSafe key line and the given
// secret removed, so a key never reaches diag or a drawn line.
export function safeReason(err: unknown, secret?: string, max = 160) {
  let t = String((err as any)?.message ?? err ?? 'unknown').replace(/\s+/g, ' ').trim()
  t = t.replace(/(TYPESAFE_API_KEY[ \t]*=[ \t]*)\S*/gi, '$1[hidden]')
  const s = String(secret ?? '').trim()
  if (s !== '') t = t.split(s).join('[hidden]')
  return (t === '' ? 'unknown' : t).slice(0, max)
}

// Pure: the one line a view shows when its draw throws.
export function drawFailText(err: unknown) {
  return `savepoint couldn't draw this view (${safeReason(err, undefined, 80)})`
}

// A rejection handler for async presses: notes it in diag, never throws.
export function caught(where: string, secret?: () => string | undefined) {
  return (err: unknown) => void noteCompact(where, `press failed: ${safeReason(err, secret?.())}`)
}
