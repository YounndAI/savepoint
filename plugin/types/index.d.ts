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

export type MeterState = {
  ctxTokens: number
  ctxPct: number | null
  compactAt: number | null
  at: number
}

export type CacheState = {
  lastMainAt: number | null
  ttlMs: number | null
  firstRead: number
  firstWrite: number
  lastSpawnWrite: number | null
  lastGapMs: number | null
  ttlFromEngine: boolean
  byModel?: Record<string, number>
  resetAt?: number
  readAt?: number
}

export type NowState = {
  turnStartedAt: number | null
  idleSince: number | null
  lastTurnMs: number | null
}

export type BankState = {
  lastBankAt: number | null
  lastBankPath: string | null
  lastEditAt: number | null
  lastEditPath: string | null
  heldAt: number | null
  heldForEditAt: number | null
  bankPendingAt: number | null
  lastAutoBankAt: number | null
  reprimedAt: number | null
  restoredSaveAt?: number | null
  file?: string | null
  lastReprimeAt?: number | null
  lastReprimePath?: string | null
  lastReprimeHash?: string | null
  savedTurns?: number | null
  savedLast?: string | null
  savedAnchor?: string | null
  readTurns?: number | null
  readLast?: string | null
  carriedFrom?: string | null
  banks?: number[]
  edits?: number[]
  agentEdits?: number[]
  asks?: number[]
  workSince?: number | null
  bankedCtx?: number | null
  isCompactLeft?: boolean
}

export type ReposState = {
  roots: string[]
  dirty: number
  unchecked?: number
  checkedAt: number | null
}

declare module 'claude-code' {
  interface PluginState {
    'savepoint': {
      meter: MeterState | null
      cache: CacheState
      now: NowState
      bank: BankState
      tick: number
      repos: ReposState
      theme: string | null
      appScheme: 'dark' | 'light' | null
      language: { tag: string; pick: string; source: string; file: { tag: string; endonym: string; intl?: string; messages: Record<string, unknown> } | null } | null
    }
  }
}
