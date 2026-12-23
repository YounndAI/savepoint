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

import type { BankState, CacheState, MeterState } from '../types'

export type Options = {
  bankMode: 'off' | 'remind' | 'auto' | 'auto-compact'
  autoBankAt: number
  reprimePath: string
  keepWarm: 'off' | '1h' | '3h' | '8h' | '24h' | '2d' | '3d' | '1w' | 'inf'
  motion: 'on' | 'off'
  saveModel: 'sonnet' | 'haiku'
  compactModel: 'same' | 'sonnet' | 'haiku'
  hopContinue: 'auto' | 'wait'
  continueBy: 'clear' | 'compact'
  bandDetail: 'always' | 'needed' | 'hidden'
  bandVerdict: 'always' | 'needed' | 'hidden'
  bandUncommitted: 'needed' | 'hidden'
  bandArt: 'on' | 'off'
  appearance: 'auto' | 'dark' | 'light'
  savesPerPage: number
  effortMode: 'off' | 'auto'
  judge: 'haiku' | 'jev'
  routeMode: 'off' | 'haiku'
  language: string
  usagePrompt: 'on' | 'off'
  saveAhead: 'on' | 'off'
}

const LANGUAGE_TAG = /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{1,8}){0,3}$/

export function readLanguage(v: unknown) {
  return v === 'auto' || (typeof v === 'string' && LANGUAGE_TAG.test(v)) ? v : 'auto'
}

export const DEFAULT_OPTIONS: Options = { bankMode: 'auto', autoBankAt: 75, reprimePath: 'auto', keepWarm: 'off', motion: 'on', saveModel: 'sonnet', compactModel: 'same', hopContinue: 'auto', continueBy: 'clear', bandDetail: 'always', bandVerdict: 'needed', bandUncommitted: 'needed', bandArt: 'on', appearance: 'auto', savesPerPage: 5, effortMode: 'off', routeMode: 'off', judge: 'haiku', language: 'auto', usagePrompt: 'on', saveAhead: 'on' }

export const CACHE_MIN_TOKENS = 50_000
export const TICK_MS = 15_000
export const HOLD_WINDOW_MS = 2 * 60 * 1000
export const BANK_PENDING_MS = 10 * 60 * 1000
export const AUTO_BANK_COOLDOWN_MS = 10 * 60 * 1000
export const AUTO_IDLE_MS = 90 * 1000
export const FIVE_MIN = 5 * 60 * 1000
export const ONE_HOUR = 60 * 60 * 1000
export const BANK_MARK = '[savepoint save]'
export const SCRATCH = /[\\/](scratchpad|Temp[\\/]claude)[\\/]/i
export const EDIT_TOOLS = new Set(['Edit', 'Write', 'NotebookEdit', 'MultiEdit'])
export const GIT_TIMEOUT_MS = 5_000
export const GIT_ENV = { GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' }
export const NOT_REPO_TTL_MS = 10 * 60 * 1000
export const REPO_CHECK_MS = 30_000
export const CAN_COMPACT_WAIT_MS = 4_000

export function readOptions(raw: any): Options {
  const pick = <T extends string>(v: unknown, all: readonly T[], d: T): T => (all.includes(v as T) ? (v as T) : d)
  const at = Number(raw?.autoBankAt)
  const per = Number(raw?.savesPerPage)
  return {
    bankMode: pick(raw?.bankMode, ['off', 'remind', 'auto', 'auto-compact'] as const, 'auto'),
    autoBankAt: Number.isFinite(at) && at >= 30 && at <= 100 ? at : 75,
    reprimePath: typeof raw?.reprimePath === 'string' && raw.reprimePath.trim() !== '' ? raw.reprimePath.trim() : 'auto',
    keepWarm: pick(raw?.keepWarm, ['off', '1h', '3h', '8h', '24h', '2d', '3d', '1w', 'inf'] as const, 'off'),
    motion: pick(raw?.motion, ['on', 'off'] as const, 'on'),
    saveModel: pick(raw?.saveModel, ['sonnet', 'haiku'] as const, 'sonnet'),
    compactModel: pick(raw?.compactModel, ['same', 'sonnet', 'haiku'] as const, 'same'),
    hopContinue: pick(raw?.hopContinue, ['auto', 'wait'] as const, 'auto'),
    continueBy: pick(raw?.continueBy, ['clear', 'compact'] as const, 'clear'),
    bandDetail: pick(raw?.bandDetail, ['always', 'needed', 'hidden'] as const, 'always'),
    bandVerdict: pick(raw?.bandVerdict, ['always', 'needed', 'hidden'] as const, 'needed'),
    bandUncommitted: pick(raw?.bandUncommitted, ['needed', 'hidden'] as const, 'needed'),
    savesPerPage: per === 10 || per === 20 || per === 50 ? per : 5,
    bandArt: pick(raw?.bandArt, ['on', 'off'] as const, 'on'),
    appearance: pick(raw?.appearance, ['auto', 'dark', 'light'] as const, 'auto'),
    effortMode: pick(raw?.effortMode, ['off', 'auto'] as const, 'off'),
    routeMode: pick(raw?.routeMode, ['off', 'haiku'] as const, 'off'),
    judge: pick(raw?.judge, ['haiku', 'jev'] as const, 'haiku'),
    language: readLanguage(raw?.language),
    usagePrompt: pick(raw?.usagePrompt, ['on', 'off'] as const, 'on'),
    saveAhead: pick(raw?.saveAhead, ['on', 'off'] as const, 'on'),
  }
}

export function fmtAge(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000))
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m`
  return `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`
}

export function fmtTokens(n: number) {
  return n >= 1000 ? `${Math.round(n / 1000)}k` : `${n}`
}

export function baseName(path: string) {
  return path.split(/[\\/]/).pop() ?? path
}

export function parentDir(path: string) {
  const i = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'))
  if (i <= 0) return null
  const dir = path.slice(0, i)
  return /^[A-Za-z]:$/.test(dir) ? `${dir}/` : dir
}

export function normPath(x: string) {
  return x.replace(/\\/g, '/').toLowerCase()
}

export function ctxShare(meter: MeterState | null) {
  if (!meter) return null
  if (meter.compactAt) return Math.round((meter.ctxTokens / meter.compactAt) * 100)
  return null
}

export type CacheClock = CacheState & { seededAt?: number | null }
export function isSeededClock(cache: CacheClock) {
  return cache.lastMainAt !== null && cache.seededAt != null && cache.seededAt === cache.lastMainAt && !cache.ttlFromEngine
}

export function cacheLeft(cache: CacheClock, at: number) {
  if (cache.lastMainAt === null) return null
  if (isSeededClock(cache)) return 0
  return (cache.ttlMs ?? ONE_HOUR) - (at - cache.lastMainAt)
}

export function isMostRead(read: number, write: number, ctxTokens: number) {
  return read > (ctxTokens > 0 ? ctxTokens : read + write) / 2
}

export function resetClock(cache: CacheState, at: number): CacheState {
  return { ...cache, lastMainAt: null, firstRead: 0, firstWrite: 0, resetAt: at }
}

export function cacheShownLeft(cache: CacheClock, at: number) {
  if (cache.lastMainAt === null) return null
  if (isSeededClock(cache)) {
    const left = ONE_HOUR - (at - cache.lastMainAt)
    return left <= 0 ? left : null
  }
  return (cache.ttlMs ?? ONE_HOUR) - (at - cache.lastMainAt)
}

export function saveFolder(setting: string, root: string, home: string) {
  const r = root.replace(/[\\/]+$/, '')
  const h = home.replace(/[\\/]+$/, '')
  if (setting === 'auto' || setting.trim() === '') {
    const isGlobal = r === '' || (h !== '' && (normPath(r) === normPath(h) || normPath(r).startsWith(`${normPath(h)}/.claude/spares/`)))
    return `${isGlobal ? h : r}/.claude/savepoints`
  }
  const isAbs = /^([A-Za-z]:[\\/]|[\\/])/.test(setting)
  return (isAbs || r === '' ? setting : `${r}/${setting}`).replace(/[\\/]+$/, '')
}

const OWN_FILE = /^(?:\d{4}-\d{2}-\d{2}-[0-9a-f]{8}(?:\.(?:notes|tail|draft))?\.md|session-[0-9a-f]{8}\.md|[^/]*savepoints-map\.md|history\/[0-9a-f]{8}\/[^/]+\.md|ledger\/[^/]+\.jsonl|\.staging\/.+)$/
function isOwnFile(path: string, folder: string | null) {
  const dir = folder === null ? '' : `${normPath(folder).replace(/\/+$/, '')}/`
  return dir !== '' && normPath(path).startsWith(dir) && OWN_FILE.test(normPath(path).slice(dir.length))
}

export function isBankFile(path: string, myReprime: string | null, reprimePath: string) {
  if (myReprime !== null && (normPath(path) === normPath(myReprime) || isOwnFile(path, parentDir(myReprime)))) return true
  return /[\\/]\.claude[\\/]savepoints[\\/]/i.test(path) || (/\.md$/i.test(reprimePath) && baseName(path).toLowerCase() === baseName(reprimePath).toLowerCase())
}

export function isAutoMode(bankMode: string) {
  return bankMode === 'auto' || bankMode === 'auto-compact'
}

export const EDITS_MAX = 99
export function countText(n: number) {
  return n > EDITS_MAX ? `${EDITS_MAX}+` : String(n)
}

export function isBanked(bank: BankState) {
  if (bank.lastEditAt === null) return true
  return bank.lastBankAt !== null && bank.lastBankAt >= bank.lastEditAt
}

export const CTX_GROWTH_MIN = 15_000

export function needsSave(bank: BankState, ctxTokens: number) {
  if (!isBanked(bank)) return true
  if (bank.lastBankAt === null || bank.bankedCtx === undefined) return true
  if (bank.bankedCtx === null) return false
  return ctxTokens - bank.bankedCtx >= CTX_GROWTH_MIN
}

export function isBankPending(bank: BankState, at: number) {
  return bank.bankPendingAt !== null && at - bank.bankPendingAt < BANK_PENDING_MS
}

export type BankStatus = 'pending' | 'none' | 'saved' | 'unsaved'
export function bankStatus(bank: BankState, at: number): BankStatus {
  if (isBankPending(bank, at)) return 'pending'
  if (bank.lastEditAt === null) return 'none'
  if (isBanked(bank)) return 'saved'
  return 'unsaved'
}

export function bandBankText(bank: BankState, at: number) {
  if (isBankPending(bank, at)) return 'saving…'
  if (!isBanked(bank)) {
    const n = (bank.edits ?? []).length
    const a = (bank.agentEdits ?? []).length
    const t = n + a
    const own = n > 0 ? `${countText(t)} change${t === 1 ? '' : 's'}` : ''
    const agents = a > 0 ? (n > 0 ? `${countText(a)} by agents` : `${countText(a)} change${a === 1 ? '' : 's'} by agents`) : ''
    return own || agents ? `${[own, agents].filter(Boolean).join(' · ')} since save` : 'changes since save'
  }
  if (bank.lastBankAt !== null) return `saved ${fmtAge(at - bank.lastBankAt)} ago`
  return 'no changes yet'
}

export function isWinPath(p: string) {
  return /^[A-Za-z]:[\\/]/.test(p) || /^\\\\[^\\/]/.test(p)
}

export function winPath(p: string) {
  return isWinPath(p) ? p.replace(/\//g, '\\') : p
}

export function nativePath(p: string) {
  return /^\\[^\\]/.test(p) ? p.replace(/\\/g, '/') : p
}

export function cleanText(t: string) {
  return t.replace(/\r/g, '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
}

export function stampLocal(ms: number) {
  const d = new Date(ms)
  const two = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`
}

export function hm(ms: number) {
  const d = new Date(ms)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export function ttlOf(value: unknown) {
  return value === '1h' ? ONE_HOUR : value === '5m' ? FIVE_MIN : null
}

export function fileBody(r: any) {
  let body = r?.isAnswered === true ? String(r.text ?? '').replace(/^```(?:markdown|md)?\n/, '').replace(/\n```\s*$/, '').trim() : ''
  const h1 = body.search(/^# /m)
  body = h1 >= 0 ? body.slice(h1) : ''
  return body
}

let isRedrawDue = false
export function redrawLater() {
  isRedrawDue = true
}
export function takeRedrawDue() {
  const was = isRedrawDue
  isRedrawDue = false
  return was
}
