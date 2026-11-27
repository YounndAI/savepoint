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

// Keep warm: while idle, a few minutes before the cache lapses, one fork of
// the main thread's last request (served from the cache) restarts its TTL.
// Off by default; each ping re-reads the whole cached context.


import { cacheLeft, ONE_HOUR } from './core'
import { noteFork } from './diag'
import { t } from './i18n/index'
import { getCache, getNow, S, setCache } from './shared'
import { stateChanged } from './model'
import { coolLeadMs } from './state'
import { isCacheSafe } from './effort'

const WARM_HOURS: Record<string, number> = { off: 0, '1h': 1, '3h': 3, '8h': 8, '24h': 24, '2d': 48, '3d': 72, '1w': 168, inf: Number.POSITIVE_INFINITY }
export function warmWords(v: string) {
  return v === 'off' ? 'off' : v === 'inf' ? 'indefinitely' : `up to ${v}`
}

export const warmStats = { pings: 0, readTokens: 0 }

// Paused from the usage prompt: no automatic pings until the window resets.
// Kept in $.store with the window's reset time, so a reload still honours it.
export const WARM_PAUSE_KEY = 'savepoint:warm-pause'
let pausedUntil = 0
let isPauseLoaded = false
export function pauseWarmUntil(at: number) {
  pausedUntil = Math.max(pausedUntil, at)
}
export async function pauseWarm($: any, at: number) {
  await loadWarmPause($)
  pauseWarmUntil(at)
  await $.store.set(WARM_PAUSE_KEY, { until: pausedUntil }).catch(() => undefined)
}
export async function loadWarmPause($: any) {
  if (isPauseLoaded) return
  isPauseLoaded = true
  const raw: any = await Promise.resolve().then(() => $.store.get(WARM_PAUSE_KEY)).catch(() => null)
  const until = Number(raw?.until)
  if (Number.isFinite(until) && until > Date.now()) pauseWarmUntil(until)
}
// Tests: forget the in-memory pause, as a reload does.
export function resetWarmPause() {
  pausedUntil = 0
  isPauseLoaded = false
}
// The pause end for the band, or null when keep warm is not paused.
export function warmPausedUntil(now = Date.now()) {
  return now < pausedUntil ? pausedUntil : null
}
export function isWarmPaused(now = Date.now()) {
  return now < pausedUntil
}

// Keep warm holds the chat, between pings as well as during one: on, not
// paused, idle under its hours, the cache still warm, no turn running. The
// option value ('3h') when it holds, else null (model.ts Snapshot.keptWarm).
export function keptWarmOf(keepWarm: string, now: { turnStartedAt: number | null; waitingSince: number | null; idleSince: number | null } | null, left: number | null, at = Date.now()): string | null {
  const hours = WARM_HOURS[keepWarm] ?? 0
  if (hours === 0 || isWarmPaused(at)) return null
  if (!now || now.turnStartedAt !== null || now.waitingSince !== null || now.idleSince === null) return null
  if (at - now.idleSince > hours * ONE_HOUR) return null
  return left !== null && left > 0 ? keepWarm : null
}

// A keep-warm check is reading state; only ping() sets S.isWarming.
let isChecking = false

export async function maybeKeepWarm($: any) {
  const hours = WARM_HOURS[S.opts.keepWarm] ?? 0
  if (hours === 0 || S.isWarming || isChecking) return
  // Claimed before the first await, so a second caller in the gap stops at
  // the check above. The claim is private: S.isWarming means a ping is in
  // flight, and the band reads it on every tick.
  isChecking = true
  try {
    await loadWarmPause($)
    if (S.isWarming || isWarmPaused()) return
    const [cache, now] = await Promise.all([getCache($), getNow($)])
    const at = Date.now()
    if (now.turnStartedAt !== null || now.waitingSince !== null || now.idleSince === null) return
    if (at - now.idleSince > hours * ONE_HOUR) return
    if (at - S.lastTypedAt < 30_000) return
    const left = cacheLeft(cache, at)
    if (left === null || left <= 0) return
    if (left > coolLeadMs(cache.ttlMs)) return
    await ping($)
  } finally {
    isChecking = false
  }
}

// The band's Keep warm: one ping now, whatever the setting, while the cache
// is still warm and Claude is not working.
export async function warmNow($: any) {
  if (S.isWarming || isChecking) return
  isChecking = true // before the first await
  try {
    const [cache, now] = await Promise.all([getCache($), getNow($)])
    const left = cacheLeft(cache, Date.now())
    if (now.turnStartedAt !== null || now.waitingSince !== null) {
      $.ui.toast(t('msg.warm.waits'))
      return
    }
    if (left === null || left <= 0) {
      $.ui.toast(t('msg.warm.cooled'))
      return
    }
    if (await ping($)) $.ui.toast(t('msg.warm.kept'))
  } finally {
    isChecking = false
  }
}

// The ping needs no thinking, so it asks for low effort, but only on models
// measured to take effort per message: elsewhere a level other than the
// session's writes the whole chat to the cache again, the cost keep-warm
// exists to avoid. ModelForkRequest has no output cap to set.
export const WARM_EFFORT = 'low' as const
export function warmForkRequest(model: string) {
  const prompt = 'Automatic keep-warm check from savepoint. Status quo: do nothing, change nothing, just wait. Reply with the single word: ok'
  return isCacheSafe(model) ? { prompt, effort: WARM_EFFORT } : { prompt }
}

// S.isWarming is true only while the request runs.
async function ping($: any): Promise<boolean> {
  S.isWarming = true
  await stateChanged($).catch(() => undefined)
  const sentAt = Date.now()
  try {
    const r = await $.model.fork(warmForkRequest(String(await Promise.resolve().then(() => $.session.model()).catch(() => ''))))
    const u: any = r?.usage ?? {}
    const readTok = Number(u.cache_read_input_tokens ?? 0)
    const writeTok = Number(u.cache_creation_input_tokens ?? 0)
    noteFork({ kind: 'warm', ok: r?.isAnswered === true, read: readTok, write: writeTok, note: r?.isAnswered ? '' : String(r?.reason ?? '') })
    if (readTok > 0) {
      warmStats.pings++
      warmStats.readTokens += readTok
      await setCache($, c => ({ ...c, lastMainAt: sentAt }))
      return true
    } else if (r?.isAnswered === true) {
      $.ui.toast(t('msg.warm.lapsed'))
      await setCache($, c => ({ ...c, lastMainAt: null }))
    }
  } catch (err: any) {
    noteFork({ kind: 'warm', ok: false, read: 0, write: 0, note: String(err?.message ?? err).slice(0, 120) })
    $.ui.toast(t('msg.warm.failed'))
  } finally {
    S.isWarming = false
    await stateChanged($)
  }
  return false
}
