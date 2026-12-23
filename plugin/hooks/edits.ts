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



import {
  baseName,
  CACHE_MIN_TOKENS,
  ctxShare,
  EDITS_MAX,
  FIVE_MIN,
  GIT_ENV,
  GIT_TIMEOUT_MS,
  hm,
  isBankFile,
  isMostRead,
  isSeededClock,
  normPath,
  NOT_REPO_TTL_MS,
  ONE_HOUR,
  parentDir,
  REPO_CHECK_MS,
  SCRATCH,
  ttlOf,
} from './core'
import type { CacheState } from '../types'
import { getMeter, getRepos, S, setBank, setCache, setMeter, setRepos } from './shared'
import { stateChanged } from './model'
import { stampSave } from './handoff'

export async function refreshMeter($: any, withThreshold: boolean) {
  const usage = await $.session.usage(withThreshold ? { breakdown: 'summary' } : undefined).catch(() => undefined)
  if (!usage) return
  const breakdown = usage.context?.breakdown
  const threshold = breakdown?.autoCompactThreshold
  await setMeter($, prev => ({
    ctxTokens: typeof usage.context?.tokens === 'number' ? usage.context.tokens : 0,
    ctxPct: typeof usage.context?.tokens === 'number' ? usage.context?.percent ?? null : null,
    compactAt: !breakdown ? prev?.compactAt ?? null : breakdown.isAutoCompactEnabled === false ? null : typeof threshold === 'number' ? threshold : null,
    at: Date.now(),
  }))
  const tokens = usage.context?.tokens
  if (typeof tokens === 'number' && tokens > 0) await setBank($, b => ((typeof b.bankedCtx === 'number' && tokens < b.bankedCtx) || (b.bankedCtx === null && b.lastBankAt !== null) ? { ...b, bankedCtx: tokens } : b))
  if (usage.promptCache) await noteClock($, usage.promptCache)
  if (S.autoPausedUntilBelow) {
    const share = ctxShare(await getMeter($)) ?? 0
    if (share < S.opts.autoBankAt) S.autoPausedUntilBelow = false
  }
  await stateChanged($)
}

export function isSameModel(a: string, b: string) {
  const x = a.toLowerCase().trim()
  const y = b.toLowerCase().trim()
  return x === y || x.includes(y) || y.includes(x)
}

const BY_MODEL_MAX = 8

export type StepFacts = { isMain: boolean; isFirst: boolean; read: number; write: number; ctx: number; servedAt: number; model: string; chatModel: string; ttl?: number | null }

function isChatStep(f: StepFacts) {
  return f.isMain && (!f.model || !f.chatModel || isSameModel(f.model, f.chatModel))
}

export function ttlOfUsage(u: any): number | null {
  if (Number(u?.ephemeral_5m_input_tokens) > 0) return FIVE_MIN
  return Number(u?.ephemeral_1h_input_tokens) > 0 ? ONE_HOUR : null
}

export function cacheAfterStep(c: CacheState, f: StepFacts): CacheState {
  if (!f.isMain) return f.isFirst ? { ...c, lastSpawnWrite: f.write } : c
  const byModel = f.model ? Object.fromEntries(Object.entries({ ...(c.byModel ?? {}), [f.model]: f.servedAt }).sort((a, b) => b[1] - a[1]).slice(0, BY_MODEL_MAX)) : c.byModel
  if (!isChatStep(f)) return { ...c, byModel }
  const told: Partial<CacheState> = { ...(f.ttl ? { ttlMs: f.ttl, ttlFromEngine: true } : {}), ...(isMostRead(f.read, f.write, f.ctx) ? { readAt: f.servedAt } : {}) }
  if (!f.isFirst) return { ...c, byModel, lastMainAt: f.servedAt, lastReplyAt: f.servedAt, ...told } as CacheState
  const gap = c.lastMainAt === null ? null : f.servedAt - c.lastMainAt
  let ttl = c.ttlMs
  if (!c.ttlFromEngine && gap !== null && f.ctx >= CACHE_MIN_TOKENS && gap > FIVE_MIN && gap < ONE_HOUR && f.read > f.ctx / 2) ttl = ONE_HOUR
  return { ...c, byModel, lastMainAt: f.servedAt, lastReplyAt: f.servedAt, firstRead: f.read, firstWrite: f.write, lastGapMs: gap, ttlMs: ttl, ...told } as CacheState
}

export function clockFromEngine(c: CacheState, told: any, at: number): CacheState {
  const ttl = ttlOf(told?.ttl)
  if (ttl === null) return c
  const next = { ...c, ttlMs: ttl, ttlFromEngine: true }
  const resetAt = c.resetAt ?? 0
  const end = typeof told.expiresAt === 'number' && Number.isFinite(told.expiresAt) ? told.expiresAt : null
  const start = end === null ? null : Math.min(end - ttl, at)
  if (told.isWarm === false) {
    const isReadSince = (c.readAt ?? 0) > Math.max(start ?? (c as { lastReplyAt?: number }).lastReplyAt ?? 0, resetAt)
    if (!isReadSince && (start === null || start > resetAt)) next.lastMainAt = end !== null && end <= at ? start : null
  } else if (start !== null && start > resetAt && (start > (c.lastMainAt ?? 0) || isSeededClock(c))) next.lastMainAt = start
  return next.ttlMs === c.ttlMs && c.ttlFromEngine && next.lastMainAt === c.lastMainAt ? c : next
}

export async function noteClock($: any, told?: any) {
  if (S.opts.routeMode !== 'off') return
  const read = told ?? (await Promise.resolve().then(() => $.session.usage()).catch(() => null))?.promptCache
  if (!read || typeof read !== 'object') return
  const at = Date.now()
  await setCache($, c => clockFromEngine(c, read, at))
}

export async function recordStep($: any, isMain: boolean, isFirst: boolean, u: any, servedAt: number, model = '') {
  const meter = await getMeter($)
  const chatModel = isMain && model ? String(await $.session.model().catch(() => '')) : ''
  const facts: StepFacts = { isMain, isFirst, read: Number(u?.cache_read_input_tokens ?? 0), write: Number(u?.cache_creation_input_tokens ?? 0), ctx: meter?.ctxTokens ?? 0, servedAt, model, chatModel, ttl: ttlOfUsage(u) }
  await setCache($, c => cacheAfterStep(c, facts))
  if (isChatStep(facts)) await noteClock($)
  if (isMain) await stateChanged($)
}

export async function recordEdit($: any, path: string, at: number, isAgent = false) {
  if (/\.draft\.md$/i.test(path)) return
  const isBank = isBankFile(path, S.myReprime, S.opts.reprimePath)
  const isOwn = S.myReprime !== null && normPath(path) === normPath(S.myReprime)
  if (isBank ? !isOwn : SCRATCH.test(path)) return
  if (isBank) S.heldAtMem = null
  await setBank($, b =>
    isBank
      ? { ...b, lastBankAt: at, lastBankPath: path, heldAt: null, banks: [...(b.banks ?? []), at].slice(-8), edits: [], agentEdits: [], asks: [], workSince: null, lastReprimeAt: at, lastReprimePath: path }
      : isAgent
        ? { ...b, lastEditAt: at, lastEditPath: path, workSince: b.workSince ?? at, agentEdits: [...(b.agentEdits ?? []), at].slice(-(EDITS_MAX + 1)) }
        : { ...b, lastEditAt: at, lastEditPath: path, workSince: b.workSince ?? at, edits: [...(b.edits ?? []), at].slice(-(EDITS_MAX + 1)) },
  )
  if (isOwn) await stampSave($, path, { turns: 'keep' }).catch(() => undefined)
  await stateChanged($)
  if (!isBank) await noteEditedRepo($, path)
}

const GIT_RUN = { env: GIT_ENV, timeoutMs: GIT_TIMEOUT_MS }

const rootOf = new Map<string, { root: string | null; at: number }>()

async function repoRoot($: any, path: string): Promise<string | null> {
  const key = normPath(parentDir(path) ?? path)
  const hit = rootOf.get(key)
  if (hit && (hit.root !== null || Date.now() - hit.at < NOT_REPO_TTL_MS)) return hit.root
  if (rootOf.size > 500) rootOf.clear()
  const st = await $.fs.stat(path, { resolve: true }).catch(() => null)
  const dir = st?.kind === 'file' ? parentDir(st.realPath ?? path) : parentDir(path)
  let root: string | null = null
  if (dir) {
    const r: any = await $.process.run(['git', '-C', dir, 'rev-parse', '--show-toplevel'], GIT_RUN).catch(() => null)
    if (r?.exitCode === 0) root = String(r.stdout ?? '').trim().replace(/\\/g, '/') || null
  }
  rootOf.set(key, { root, at: Date.now() })
  return root
}

async function noteEditedRepo($: any, path: string) {
  const root = await repoRoot($, path)
  if (root === null) return
  const repos = await getRepos($)
  if (rootsOf(repos).some(x => normPath(x) === normPath(root))) return
  await setRepos($, r => ({ ...r, roots: [...rootsOf(r), root].slice(-24) }))
  await refreshUncommitted($, true)
}

export async function refreshUncommitted($: any, isForce = false) {
  const repos = await getRepos($)
  const roots = rootsOf(repos)
  if (roots.length === 0) return
  if (!isForce && repos.checkedAt !== null && Date.now() - repos.checkedAt < REPO_CHECK_MS) return
  let dirty = 0
  let unchecked = 0
  for (const root of roots) {
    const r: any = await $.process.run(['git', '-C', root, 'status', '--porcelain'], GIT_RUN).catch(() => null)
    if (r?.exitCode !== 0) {
      unchecked += 1
      continue
    }
    dirty += String(r.stdout ?? '').split('\n').filter(l => l.trim() !== '').length
  }
  const prev = Number(repos.dirty) || 0
  const prevUnchecked = Number(repos.unchecked) || 0
  await setRepos($, r => ({ ...r, dirty, unchecked, checkedAt: Date.now() }))
  if (dirty !== prev || unchecked !== prevUnchecked) await stateChanged($)
}

export function rootsOf(r: { roots?: unknown }): string[] {
  return Array.isArray(r?.roots) ? (r.roots as unknown[]).filter((x): x is string => typeof x === 'string') : []
}

const CHECK_CATS: [string, RegExp][] = [
  ['typecheck', /\b(tsc|typecheck|mypy|pyright)\b/i],
  ['lint', /\b(lint|eslint|ruff|clippy|biome)\b/i],
  ['test', /\b(test|tests|pytest|vitest|jest|mocha)\b/i],
  ['build', /\b(build)\b/i],
  ['check', /\b(validate|check)\b/i],
]
export function checkLine(command: string, isOk: boolean, at: number, exitCode?: number | null) {
  const cmd = command.trim().split(/\r?\n/)[0]!.replace(/\s+/g, ' ')
  if (cmd === '') return null
  const cat = CHECK_CATS.find(([, re]) => re.test(cmd))?.[0]
  if (!cat) return null
  const tokens = cmd.split(' ').filter(t => !/^[A-Za-z_][A-Za-z0-9_]*=/.test(t) && !/^(sudo|env|time|npx|bunx|exec)$/.test(t))
  const prog = (tokens[0] ?? '').replace(/^["']|["']$/g, '').split(/[\\/]/).pop()!.replace(/\.(exe|cmd|bat|ps1)$/i, '').replace(/[^A-Za-z0-9._-]/g, '').slice(0, 24)
  const passed = typeof exitCode === 'number' ? exitCode === 0 : isOk
  return `${cat}${prog ? ` (${prog})` : ''} ${passed ? 'passed' : 'failed'} at ${hm(at)}`
}

export function safeLabel(text: string) {
  const words = text
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(w => !/[=:@]/.test(w) && !/[\\/]/.test(w) && !/^[A-Za-z0-9_+\-]{20,}$/.test(w) && !/\d{6,}/.test(w))
    .join(' ')
    .replace(/[`"']/g, '')
  return words.length > 40 ? `${words.slice(0, 39)}…` : words
}

export function backgroundList(tasks: unknown): string[] {
  if (!Array.isArray(tasks)) return []
  return tasks
    .filter((t: any) => t && String(t.status ?? 'running').toLowerCase() !== 'completed')
    .map((t: any) => {
      const kind = String(t.type ?? 'task').replace(/[^A-Za-z_-]/g, '').slice(0, 16) || 'task'
      const what = safeLabel(String(t.description ?? ''))
      return what ? `${kind}: ${what}` : kind
    })
    .slice(0, 6)
}
