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

// Band sample snapshots, shared by the boards (design/render/band.ts) and the
// width harness (plugin/tests/fixtures/l10n-fit.ts), so both draw the same states.
// Pure data: every snapshot is built from the clock passed in.
//
// bandRows: one snapshot per wording row of hooks/state.ts COPY, the set the
// band sheet draws. bandVariants: more snapshots for the harness, each
// reaching text the rows never show (a blocker, a fact, an age form, a menu
// state). A row with no sample is reported by both.

import type { Options } from '../../hooks/core'
import { FAIL_KEYS, type Snapshot } from '../../hooks/state'
import type { StateKey } from '../../hooks/theme'

// The guide's numbers: 480k, Chat 50% full, 16 changes, 3 files not
// committed, saved 14m ago, save point 75%.
export function bandBase(now: number): Snapshot {
  return {
    ctx: 50, ctxTokens: 480_000, cacheLeft: 40 * 60_000, cacheTtl: 3_600_000, isWarming: false, edits: 16, agentEdits: 0, uncommitted: 3,
    savedAt: now - 14 * 60_000, step: null, stepIndex: null, stepCount: null, isCold: false, heldEdits: null, paused: null, failed: null,
    restoredAt: null, restoredFile: null, suggest: false, savePoint: 75, at: now,
  }
}

const calm = { edits: 0, agentEdits: 0 }
const step = (s: Snapshot['step'], i: number) => ({ step: s, stepIndex: i, stepCount: 5 })

// Row id to [state, snapshot changes from bandBase].
export function bandRows(now: number): Record<string, [StateKey, Partial<Snapshot>]> {
  const rows: Record<string, [StateKey, Partial<Snapshot>]> = {
    ready: ['saved', { ...calm, savedAt: null }],
    'ready-no-size': ['saved', { ...calm, savedAt: null, ctx: null, ctxTokens: null }],
    'ready-restored': ['saved', { ...calm, savedAt: null, carriedFrom: 'prev', sourceSavedAt: now - 14 * 60_000 }],
    restored: ['restored', { ...calm, restoredAt: now - 2000, restoredFile: 'save.md', sourceSavedAt: now - 14 * 60_000 }],
    saved: ['saved', calm],
    unsaved: ['unsaved', {}],
    'unsaved-agents': ['unsaved', { edits: 0, agentEdits: 16 }],
    'unsaved-both': ['unsaved', { edits: 16, agentEdits: 4 }],
    'unsaved-first': ['unsaved', { savedAt: null }],
    'save-due': ['save-due', { ctx: 80 }],
    'save-due-remind': ['save-due', { ctx: 80, isAutoSave: false }],
    'save-due-chat': ['save-due', { ctx: 80, ...calm, chatGrew: true }],
    saving: ['saving', step('saving', 2)],
    'saving-quiet': ['saving', { ...step('saving', 2), isModelSave: true, modelSaveWhy: 'cold' }],
    'saving-short': ['saving', { ...step('saving', 2), isModelSave: true, modelSaveWhy: 'short' }],
    'saving-here': ['saving', { ...step('saving', 2), isCold: true }],
    'saving-queued': ['saving', { ...step('saving', 2), isSaveQueued: true }],
    checking: ['checking', step('checking', 3)],
    'compacting-tail': ['compacting', step('tail', 4)],
    compacting: ['compacting', step('compacting', 4)],
    'compacting-no-size': ['compacting', { ...step('compacting', 4), ctxTokens: null }],
    'handing-off': ['handing-off', step('clearing', 5)],
    'suggest-fresh': ['suggest-fresh', { ...calm, suggest: true }],
    held: ['held', { heldEdits: 16 }],
    paused: ['paused', { paused: { share: 80 } }],
    working: ['working', { ...calm, background: { n: 2, finished: 0 } }],
    'working-finished': ['working', { ...calm, background: { n: 2, finished: 1 } }],
    warming: ['warming', { ...calm, isWarming: true }],
    cooling: ['cooling', { ...calm, cacheLeft: 4 * 60_000 }],
    'cooling-no-size': ['cooling', { ...calm, cacheLeft: 4 * 60_000, ctxTokens: null }],
    asleep: ['asleep', { ...calm, cacheLeft: 0 }],
    'asleep-no-size': ['asleep', { ...calm, cacheLeft: 0, ctxTokens: null }],
  }
  for (const [k, reason] of Object.entries(FAIL_KEYS)) rows[`failed-${k}`] = ['failed', { failed: { reason } }]
  rows['failed-unknown'] = ['failed', { failed: { reason: 'something else' } }]
  return rows
}

// A variant: the row it must pick (row), its state and snapshot changes,
// and what else the band takes from outside the snapshot.
export type BandVariant = {
  id: string
  row: string
  state: StateKey
  snap: Partial<Snapshot>
  opts?: Partial<Options>
  isWorking?: boolean // a turn is running (adds the working blocker)
  isPaused?: boolean // automatic saves paused (the facts line prefix)
  pick?: { isRouted?: boolean; effort?: string | null } // the last prompt's model pick
  isMenuOpen?: boolean // the drawer is open (more icon buttons)
  isQueued?: boolean // the action waits for the turn
}

export function bandVariants(now: number): BandVariant[] {
  const past = { ctx: 80 } // past the save point: the verdict is due
  return [
    // Line 3: each blocker and the ready verdict.
    { id: 'verdict-ready', row: 'saved', state: 'saved', snap: { ...calm, ...past, uncommitted: 0 } },
    { id: 'verdict-working', row: 'saved', state: 'saved', snap: { ...calm, ...past }, isWorking: true },
    { id: 'verdict-agents', row: 'asleep', state: 'asleep', snap: { ...past, edits: 0, agentEdits: 4, cacheLeft: 0 }, isWorking: true },
    { id: 'verdict-hidden-count', row: 'unsaved', state: 'unsaved', snap: past, opts: { bandUncommitted: 'hidden' } },
    { id: 'verdict-unchecked', row: 'saved', state: 'saved', snap: { ...calm, ...past, unchecked: 2 } },
    { id: 'verdict-always', row: 'saved', state: 'saved', snap: { ...calm, uncommitted: 0 }, opts: { bandVerdict: 'always' } },
    // Line 2: the cache in its last half, cold, keep warm paused, the pick, the paused prefix.
    { id: 'cache-slow-in', row: 'saved', state: 'saved', snap: { ...calm, cacheLeft: 20 * 60_000 } },
    { id: 'cache-cold', row: 'saved', state: 'saved', snap: { ...calm, ctx: 20, cacheLeft: 0 } },
    { id: 'warm-off', row: 'cooling', state: 'cooling', snap: { ...calm, cacheLeft: 4 * 60_000, warmPausedUntil: now + 40 * 60_000 } },
    { id: 'pick-effort', row: 'saved', state: 'saved', snap: calm, pick: { effort: 'high' } },
    { id: 'paused-prefix', row: 'unsaved', state: 'unsaved', snap: {}, isPaused: true },
    // Ages: just now, hours, days.
    { id: 'age-now', row: 'saved', state: 'saved', snap: { ...calm, savedAt: now - 10_000 } },
    { id: 'age-hours', row: 'saved', state: 'saved', snap: { ...calm, savedAt: now - 3 * 3_600_000 } },
    { id: 'age-days', row: 'saved', state: 'saved', snap: { ...calm, savedAt: now - 2 * 86_400_000 } },
    // The same ages in the rows that word them their own way.
    ...([['now', 10_000], ['hours', 3 * 3_600_000], ['days', 2 * 86_400_000]] as const).flatMap(([name, ago]): BandVariant[] => [
      { id: `restored-age-${name}`, row: 'restored', state: 'restored', snap: { ...calm, restoredAt: now - 2000, restoredFile: 'save.md', sourceSavedAt: now - ago } },
      { id: `ready-restored-age-${name}`, row: 'ready-restored', state: 'saved', snap: { ...calm, savedAt: null, carriedFrom: 'prev', sourceSavedAt: now - ago } },
      { id: `last-good-age-${name}`, row: 'failed-could-not-finish', state: 'failed', snap: { failed: { reason: 'could-not-finish' }, savedAt: now - ago } },
      { id: `saved-fact-age-${name}`, row: 'cooling', state: 'cooling', snap: { ...calm, cacheLeft: 4 * 60_000, savedAt: now - ago } },
      // The age alone, inside the Unsaved lines (state.ts age()).
      { id: `unsaved-age-${name}`, row: 'unsaved', state: 'unsaved', snap: { savedAt: now - ago } },
    ]),
    { id: 'pick-effort-low', row: 'saved', state: 'saved', snap: calm, pick: { effort: 'low' } },
    { id: 'pick-effort-medium', row: 'saved', state: 'saved', snap: calm, pick: { effort: 'medium' } },
    // Line 1 forms the rows never pick.
    { id: 'warming-time', row: 'warming', state: 'warming', snap: { ...calm, isWarming: true, cacheLeft: 20 * 60_000 } },
    // Keep warm holding between pings: the kept-warm fact under Unsaved and Warming.
    { id: 'kept-warm-unsaved', row: 'unsaved', state: 'unsaved', snap: { edits: 3, uncommitted: 0, keptWarm: '3h' } },
    { id: 'kept-warm-between', row: 'warming', state: 'warming', snap: { ...calm, cacheLeft: 30 * 60_000, keptWarm: '3h' } },
    // Working: the live cooling fact; the work as a fact under Unsaved.
    { id: 'working-cooling', row: 'working', state: 'working', snap: { ...calm, background: { n: 2, finished: 0 }, cacheLeft: 4 * 60_000 } },
    { id: 'unsaved-with-work', row: 'unsaved', state: 'unsaved', snap: { edits: 3, uncommitted: 0, background: { n: 2, finished: 0 } } },
    { id: 'ready-off', row: 'ready', state: 'saved', snap: { ...calm, savedAt: null, isSaveOff: true } },
    { id: 'ready-restored-no-age', row: 'ready-restored', state: 'saved', snap: { ...calm, savedAt: null, carriedFrom: 'prev' } },
    { id: 'restored-no-age', row: 'restored', state: 'restored', snap: { ...calm, restoredAt: now - 2000, restoredFile: 'save.md' } },
    { id: 'save-due-at', row: 'save-due', state: 'save-due', snap: { ctx: 75 } },
    { id: 'save-due-remind-at', row: 'save-due-remind', state: 'save-due', snap: { ctx: 75, isAutoSave: false } },
    { id: 'save-due-chat-first', row: 'save-due-chat', state: 'save-due', snap: { ...calm, ctx: 80, chatGrew: true, savedAt: null } },
    { id: 'suggest-fresh-no-size', row: 'suggest-fresh', state: 'suggest-fresh', snap: { ...calm, suggest: true, ctxTokens: null } },
    // Buttons: the drawer open, a queued action.
    { id: 'menu-open', row: 'unsaved', state: 'unsaved', snap: {}, isMenuOpen: true },
    { id: 'queued', row: 'unsaved', state: 'unsaved', snap: {}, isQueued: true },
  ]
}
