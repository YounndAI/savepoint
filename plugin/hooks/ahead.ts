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

import type { BankState } from '../types'
import { AUTO_IDLE_MS, cacheLeft, CTX_GROWTH_MIN, isBanked, isSeededClock, ONE_HOUR, type CacheClock } from './core'
import { S } from './shared'
import { SAVE_FORK_MIN_MS } from './state'

export const AHEAD_CHANGES = 10
export const AHEAD_ASKS_MIN = 3
export const AHEAD_GAP_MS = 30 * 60_000
export const AHEAD_MAX_MS = 2 * ONE_HOUR
export const AHEAD_COOL_MS = 8 * 60_000
export const AHEAD_UNKNOWN_MS = 3 * 60_000
export const WAKE_GAP_MS = 60_000
export const WAKE_WAIT_MS = AUTO_IDLE_MS
export const AHEAD_FAILS_MAX = 2

export type AheadWhy = 'count' | 'cool' | 'time'

function unsavedWork(bank: BankState) {
  const edits = isBanked(bank) ? [] : [...(bank.edits ?? []), ...(bank.agentEdits ?? [])]
  if (edits.length === 0 && !isBanked(bank) && bank.lastEditAt !== null) edits.push(bank.lastEditAt)
  return { edits, asks: bank.asks ?? [] }
}

export function hasNewWork(bank: BankState, ctxTokens: number) {
  const { edits, asks } = unsavedWork(bank)
  if (edits.length > 0 || asks.length >= AHEAD_ASKS_MIN) return true
  return bank.lastBankAt !== null && typeof bank.bankedCtx === 'number' && ctxTokens - bank.bankedCtx >= CTX_GROWTH_MIN
}

export function isLifetimeKnown(cache: CacheClock) {
  return cache.ttlMs !== null && !isSeededClock(cache)
}

export function isLikelyCold(cache: CacheClock, at: number) {
  return !isLifetimeKnown(cache) && (cache.lastMainAt === null || at - cache.lastMainAt > AHEAD_UNKNOWN_MS)
}

export function aheadDue(bank: BankState, cache: CacheClock, ctxTokens: number, at: number): AheadWhy | null {
  if (!hasNewWork(bank, ctxTokens)) return null
  const { edits, asks } = unsavedWork(bank)
  const from = bank.lastBankAt ?? Math.min(bank.workSince ?? Infinity, ...edits, ...asks)
  if (edits.length + asks.length >= AHEAD_CHANGES && at - from >= AHEAD_GAP_MS) return 'count'
  const left = isLifetimeKnown(cache) && cache.ttlMs === ONE_HOUR ? cacheLeft(cache, at) : null
  if (left !== null && left <= AHEAD_COOL_MS && left >= SAVE_FORK_MIN_MS) return 'cool'
  return at - from >= AHEAD_MAX_MS ? 'time' : null
}

export function noteTick(at: number) {
  if (S.tickAt > 0 && at - S.tickAt > WAKE_GAP_MS) S.wokeAt = at
  S.tickAt = at
}
export function isJustAwake(at: number) {
  return (S.wokeAt > 0 && at - S.wokeAt < WAKE_WAIT_MS) || (S.tickAt > 0 && at - S.tickAt > WAKE_GAP_MS)
}
