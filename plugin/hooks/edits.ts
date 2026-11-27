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

// Edits, cache steps, the context meter, and the uncommitted count of the
// repos this session edited (read-only git; never commits or pushes).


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
  normPath,
  NOT_REPO_TTL_MS,
  ONE_HOUR,
  parentDir,
  REPO_CHECK_MS,
  SCRATCH,
} from './core'
import type { CacheState } from '../types'
import { getMeter, getRepos, S, setBank, setCache, setMeter, setRepos } from './shared'
import { stateChanged } from './model'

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
  if (S.autoPausedUntilBelow) {
    const share = ctxShare(await getMeter($)) ?? 0
    if (share < S.opts.autoBankAt) S.autoPausedUntilBelow = false
  }
  await stateChanged($)
}

// Pure: two model names are the same model when one contains the other (an
// alias such as "opus" against its resolved id, a dated snapshot against its
// family). Erring towards "same" keeps the chat's clock moving: a false match
// only delays a save, a missed match would freeze the countdown.
export function isSameModel(a: string, b: string) {
  const x = a.toLowerCase().trim()
  const y = b.toLowerCase().trim()
  return x === y || x.includes(y) || y.includes(x)
}

const BY_MODEL_MAX = 8

export type StepFacts = { isMain: boolean; isFirst: boolean; read: number; write: number; ctx: number; servedAt: number; model: string; chatModel: string }

// Pure: the cache record after one model step. Each model
// keeps its own last-served time; the chat's clock (lastMainAt, the cache
// countdown and keep-warm) moves only for the chat's own model, so a request
// routed to another model never makes this chat's cache look warm.
export function cacheAfterStep(c: CacheState, f: StepFacts): CacheState {
  if (!f.isMain) return f.isFirst ? { ...c, lastSpawnWrite: f.write } : c
  // Newest few models only: the map never grows past BY_MODEL_MAX.
  const byModel = f.model ? Object.fromEntries(Object.entries({ ...(c.byModel ?? {}), [f.model]: f.servedAt }).sort((a, b) => b[1] - a[1]).slice(0, BY_MODEL_MAX)) : c.byModel
  const isChatModel = !f.model || !f.chatModel || isSameModel(f.model, f.chatModel)
  if (!isChatModel) return { ...c, byModel }
  // lastReplyAt: Claude's own replies only; a keep-warm ping moves lastMainAt, never this.
  if (!f.isFirst) return { ...c, byModel, lastMainAt: f.servedAt, lastReplyAt: f.servedAt } as CacheState
  const gap = c.lastMainAt === null ? null : f.servedAt - c.lastMainAt
  let ttl = c.ttlMs
  // An engine-reported TTL always wins over this inference.
  if (!c.ttlFromEngine && gap !== null && f.ctx >= CACHE_MIN_TOKENS && gap > FIVE_MIN && gap < ONE_HOUR && f.read > f.ctx / 2) ttl = ONE_HOUR
  return { ...c, byModel, lastMainAt: f.servedAt, lastReplyAt: f.servedAt, firstRead: f.read, firstWrite: f.write, lastGapMs: gap, ttlMs: ttl } as CacheState
}

export async function recordStep($: any, isMain: boolean, isFirst: boolean, u: any, servedAt: number, model = '') {
  const meter = await getMeter($)
  const chatModel = isMain && model ? String(await $.session.model().catch(() => '')) : ''
  const facts: StepFacts = { isMain, isFirst, read: Number(u?.cache_read_input_tokens ?? 0), write: Number(u?.cache_creation_input_tokens ?? 0), ctx: meter?.ctxTokens ?? 0, servedAt, model, chatModel }
  await setCache($, c => cacheAfterStep(c, facts))
  if (isMain) await stateChanged($)
}

// isAgent: the edit ran in a background agent's loop (tool.call carries an
// agentId), counted apart from the chat's own edits. Both are unsaved work.
export async function recordEdit($: any, path: string, at: number, isAgent = false) {
  // The turn fallback's draft is not the save: code guards and promotes it,
  // and that write (not the draft) clears the counts.
  if (/\.draft\.md$/i.test(path)) return
  const isBank = isBankFile(path, S.myReprime, S.opts.reprimePath)
  if (!isBank && SCRATCH.test(path)) return
  if (isBank) S.heldAtMem = null
  const isOwn = S.myReprime !== null && normPath(path) === normPath(S.myReprime)
  // No toast here: the save path shows the one save toast.
  await setBank($, b =>
    isBank
      ? { ...b, lastBankAt: at, lastBankPath: path, heldAt: null, banks: [...(b.banks ?? []), at].slice(-8), edits: [], agentEdits: [], ...(isOwn ? { lastReprimeAt: at, lastReprimePath: path } : {}) }
      : isAgent
        ? { ...b, lastEditAt: at, lastEditPath: path, agentEdits: [...(b.agentEdits ?? []), at].slice(-(EDITS_MAX + 1)) }
        : { ...b, lastEditAt: at, lastEditPath: path, edits: [...(b.edits ?? []), at].slice(-(EDITS_MAX + 1)) },
  )
  await stateChanged($)
  if (!isBank) await noteEditedRepo($, path)
}

// Read-only git: argv only, no shell, optional locks off, short timeout.
async function git($: any, args: string[]) {
  return $.process.run(['git', ...args], { env: GIT_ENV, timeoutMs: GIT_TIMEOUT_MS })
}

const rootOf = new Map<string, { root: string | null; at: number }>() // directory -> repo root (null: not a repo)

async function repoRoot($: any, path: string): Promise<string | null> {
  const key = normPath(parentDir(path) ?? path)
  const hit = rootOf.get(key)
  // "Not a repo" expires, so a git init or clone later in the session is seen.
  if (hit && (hit.root !== null || Date.now() - hit.at < NOT_REPO_TTL_MS)) return hit.root
  if (rootOf.size > 500) rootOf.clear()
  // Through junctions: the file's real folder decides the repo.
  const st = await $.fs.stat(path, { resolve: true }).catch(() => null)
  const dir = st?.kind === 'file' ? parentDir(st.realPath ?? path) : parentDir(path)
  let root: string | null = null
  if (dir) {
    const r: any = await git($, ['-C', dir, 'rev-parse', '--show-toplevel']).catch(() => null)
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

// Uncommitted files across the edited repos, cached for REPO_CHECK_MS.
export async function refreshUncommitted($: any, isForce = false) {
  const repos = await getRepos($)
  const roots = rootsOf(repos)
  if (roots.length === 0) return
  if (!isForce && repos.checkedAt !== null && Date.now() - repos.checkedAt < REPO_CHECK_MS) return
  let dirty = 0
  let unchecked = 0
  for (const root of roots) {
    const r: any = await git($, ['-C', root, 'status', '--porcelain']).catch(() => null)
    // A repo whose check failed is unknown, never clean: the verdict must not
    // say "Ready to compact" on a failed git status.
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

// State kept by an older shape has no roots list.
export function rootsOf(r: { roots?: unknown }): string[] {
  return Array.isArray(r?.roots) ? (r.roots as unknown[]).filter((x): x is string => typeof x === 'string') : []
}

// Pure: a Facts line for a test, build, lint or type-check command, or null.
// Only the check's category, the program's name, pass or fail and the time:
// never the arguments, environment assignments or anything else on the line,
// which can hold secrets.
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
  // The exit code, when the call reports one, is the truth; else the error flag.
  const passed = typeof exitCode === 'number' ? exitCode === 0 : isOk
  return `${cat}${prog ? ` (${prog})` : ''} ${passed ? 'passed' : 'failed'} at ${hm(at)}`
}

// Pure: a short label with nothing that could be a secret: no key=value, no
// long token, no URL, no path.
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

// Pure: the in-flight background work a Stop event lists: type and a
// sanitized description, never the command.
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
