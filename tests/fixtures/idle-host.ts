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

import { readOptions } from '../../hooks/core'
import { tick } from '../../hooks/register'
import { S, setBank, setCache, setMeter, updateNow } from '../../hooks/shared'
import { resetWarmPause } from '../../hooks/warm'
import type { BankState, CacheState } from '../../types'

export const MIN = 60_000
export const HOUR = 60 * MIN
export const SAVE = 'C:/work/demo/.claude/savepoints/2026-11-24-abcdef12.md'
const BODY = ['# Demo', '', '## Intent', '- Ship the demo.', '', '## State', `- Done: ${'the first part of the work. '.repeat(12)}`, '', '## Next', '- Write the tests.', ''].join('\n')

const BANK_TIMES = ['lastBankAt', 'lastEditAt', 'heldAt', 'bankPendingAt', 'lastAutoBankAt', 'lastReprimeAt', 'banks', 'edits', 'agentEdits', 'asks', 'workSince']
const CACHE_TIMES = ['lastMainAt', 'seededAt', 'lastReplyAt', 'resetAt', 'readAt']
const NOW_TIMES = ['turnStartedAt', 'idleSince']

const quiet: any = new Proxy({}, { get: () => async () => undefined })

const back = <T>(x: T, ms: number): T => (typeof x === 'number' ? ((x - ms) as T) : Array.isArray(x) ? (x.map(v => v - ms) as T) : x)
const shift = (o: any, keys: readonly string[], ms: number) => ({ ...o, ...Object.fromEntries(keys.filter(k => k in o).map(k => [k, back(o[k], ms)])) })

export async function passTime($: any, ms: number) {
  await setBank($, b => shift(b, BANK_TIMES, ms))
  await setCache($, c => shift(c, CACHE_TIMES, ms))
  await updateNow($, n => shift(n, NOW_TIMES, ms))
  if (S.lastTypedAt > 0) S.lastTypedAt -= ms
  if (S.tickAt > 0) S.tickAt -= ms
  if (S.wokeAt > 0) S.wokeAt -= ms
}

export async function idleHost(settings: Record<string, unknown> = {}) {
  const files = new Map<string, string>()
  const state = new Map<string, unknown>()
  const store = new Map<string, unknown>()
  const norm = (p: string) => String(p).replace(/\\/g, '/')
  const seen = {
    forks: [] as string[],
    models: [] as string[],
    submits: [] as string[],
    toasts: [] as string[],
    compacts: 0,
    usageCalls: 0,
    box: '' as string,
    usage: { context: { tokens: 100_000, percent: 10 } } as any,
    reply: { isAnswered: true, text: BODY } as any,
    cacheRead: 90_000,
    onFork: null as null | (() => Promise<void>),
    isLong: true,
  }
  const $: any = new Proxy(
    {
      state: { get: async (r: any) => ({ value: state.get(r.key), version: 0 }), set: async (r: any, v: unknown) => (state.set(r.key, v), { isSet: true, version: 1 }) },
      store: { get: async (k: string) => store.get(k), keys: async () => [...store.keys()], delete: async (k: string) => void store.delete(k), set: async (k: string, v: unknown) => void store.set(k, v) },
      fs: {
        read: async (p: string) => files.get(norm(p)) ?? null,
        write: async (p: string, t: string) => void files.set(norm(p), t),
        exists: async (p: string) => files.has(norm(p)),
        list: async () => [],
        stat: async (p: string) => (files.has(norm(p)) ? { kind: 'file', mtimeMs: Date.now(), size: files.get(norm(p))!.length } : null),
      },
      session: {
        messages: async () => [{ role: 'user', text: seen.isLong ? 'ship the demo '.repeat(4_000) : 'ship it' }, { role: 'assistant', text: 'done' }],
        id: async () => 'abcdef12-0000-0000-0000-000000000000',
        root: async () => 'C:/work/demo',
        model: async () => 'claude-opus-5-5',
        info: async () => ({ platform: 'windows' }),
        usage: async () => (seen.usageCalls++, seen.usage),
        compact: async () => (seen.compacts++, {}),
      },
      prompt: { read: async () => ({ text: seen.box }), submit: async (e: any) => (seen.submits.push(String(e.text)), { text: e.text }) },
      env: { get: async () => undefined },
      process: { run: async () => ({ code: 1, stdout: '', stderr: 'not a repo' }) },
      ui: { toast: (x: string) => void seen.toasts.push(String(x)), status: async () => undefined, invalidate: async () => undefined },
      model: {
        fork: async (e: any) => {
          seen.forks.push(String(e.prompt))
          await seen.onFork?.()
          return { ...seen.reply, usage: { cache_read_input_tokens: seen.cacheRead, cache_creation_input_tokens: 0 } }
        },
        complete: async (e: any) => {
          seen.models.push(String(e.model))
          await seen.onFork?.()
          return { ...seen.reply, usage: {} }
        },
      },
    } as any,
    { get: (o, k) => (k in o ? o[k as string] : quiet) },
  )
  S.opts = readOptions(settings)
  S.myReprime = null
  S.sessionRoot = null
  S.sessionId8 = null
  S.lastTypedAt = 0
  S.isForking = false
  S.isWarming = false
  S.isModelSave = false
  S.chatJob = null
  S.turnSince = null
  S.heldSave = null
  S.queuedCompactAt = null
  S.personAt = 0
  S.aheadFails = 0
  S.isPaused = false
  S.isCompacting = false
  S.failed = null
  S.refreshStep = null
  S.autoPausedUntilBelow = false
  S.tickAt = 0
  S.wokeAt = 0
  resetWarmPause()
  await setMeter($, () => ({ ctxTokens: 100_000, ctxPct: 10, compactAt: 800_000, at: Date.now() }))
  await updateNow($, n => ({ ...n, turnStartedAt: null, idleSince: Date.now() }))

  const quietDown = async () => {
    for (let i = 0; i < 400; i++) await Promise.resolve()
    while (S.isForking || S.isWarming || S.chatJob !== null) await new Promise(r => setTimeout(r, 0))
    for (let i = 0; i < 50; i++) await Promise.resolve()
  }
  const pass = (ms: number) => passTime($, ms)
  const h = {
    $, seen, files, store, pass,
    at: () => Date.now(),
    wait: (ms: number) => new Promise<void>(r => setTimeout(r, ms)),
    bank: (over: Partial<BankState>) => setBank($, b => ({ ...b, ...over })),
    cache: (over: Partial<CacheState>) => setCache($, c => ({ ...c, ...over })),
    turnEnds: async () => {
      await updateNow($, n => ({ ...n, turnStartedAt: null, idleSince: Date.now() }))
      await setCache($, c => ({ ...c, lastMainAt: Date.now() }))
    },
    tick: async () => {
      tick($)
      await S.queue
      await quietDown()
    },
    run: async (ms: number, step = 15_000) => {
      for (let left = ms; left > 0; left -= step) {
        await pass(step)
        await h.tick()
      }
    },
    saves: () => seen.forks.filter(x => x.includes('[savepoint save]')).length + seen.models.length,
    pings: () => seen.forks.filter(x => x.includes('keep-warm')).length,
    close: () => {
      S.opts = readOptions({})
      S.autoPausedUntilBelow = false
      S.lastTypedAt = 0
      S.refreshStep = null
      S.isPaused = false
      S.isCompacting = false
      S.turnSince = null
    },
  }
  return h
}

export type IdleHost = Awaited<ReturnType<typeof idleHost>>

export async function withIdle(settings: Record<string, unknown>, job: (h: IdleHost) => Promise<void>) {
  const h = await idleHost(settings)
  try {
    await job(h)
  } finally {
    h.close()
  }
}

export const times = (n: number, at: number) => Array.from({ length: n }, (_, i) => at + i)
