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
  // When each model last served a main-chat request; lastMainAt follows
  // the chat's own model only.
  byModel?: Record<string, number>
}

export type NowState = {
  turnStartedAt: number | null
  idleSince: number | null
  lastTurnMs: number | null
  waitingSince: number | null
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
  restoredSaveAt?: number | null // when the save put back at reprimedAt was itself written
  file?: string | null
  lastReprimeAt?: number | null
  lastReprimePath?: string | null
  carriedFrom?: string | null // the save this chat continued from after a session hop
  banks?: number[]
  edits?: number[] // the chat's own edit times since the last save (up to EDITS_MAX)
  agentEdits?: number[] // edit times by background agents since the last save
  bankedCtx?: number | null // context tokens when the last save was taken
}

export type ReposState = {
  roots: string[]
  dirty: number
  unchecked?: number // edited repos whose git status failed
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
      // The shown language, kept across a module reload (hooks/i18n): its tag,
      // name, plural locale and messages, or no file when they are too large.
      language: { tag: string; pick: string; source: string; file: { tag: string; endonym: string; intl?: string; messages: Record<string, unknown> } | null } | null
    }
  }
}
