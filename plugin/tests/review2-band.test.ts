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

import { expect, test } from 'claude-code/testing'

import { bandWordsOf, drawerFacts, narrowOf, narrowWords } from '../hooks/band-pure'
import { DEFAULT_OPTIONS } from '../hooks/core'
import { copyIdOf, derive, type Snapshot, view, verdictText } from '../hooks/state'
import { usageScene } from '../hooks/usage'

// Cold review 2: Saving Off, first chats with no edits, narrow blockers,
// the usage row at the minimum width, and the drawer's own facts.

const M = 60_000
const AT = new Date(2026, 10, 24, 16, 0).getTime()
const base: Snapshot = { ctx: 40, ctxTokens: 300_000, cacheLeft: 40 * M, cacheTtl: 60 * M, isWarming: false, edits: 0, agentEdits: 0, uncommitted: 0, savedAt: null, step: null, stepIndex: null, stepCount: null, isCold: false, heldEdits: null, paused: null, failed: null, restoredAt: null, restoredFile: null, suggest: false, savePoint: 75, at: AT }

test('Saving Off: no Save due and no save point facts', () => {
  const off = { ...base, isSaveOff: true, isAutoSave: false }
  expect(derive({ ...off, ctx: 80, edits: 3 })).toBe('unsaved')
  expect(derive({ ...off, ctx: 80, chatGrew: true })).toBe('saved')
  for (const s of [{ ...off, edits: 3 }, off, { ...off, ctx: null }]) {
    const v = view(derive(s), s)
    expect(`${v.detail} ${v.detailShort}`).not.toMatch(/saves? at|save point/)
  }
  expect(view('saved', off).sentence).not.toContain('saving starts')
  // Remind me still nudges.
  expect(derive({ ...base, isAutoSave: false, ctx: 80, edits: 3 })).toBe('save-due')
})

test('a first chat with no edits reaches Save due at the save point', () => {
  // model.ts sets chatGrew from core.ts needsSave, true with no save yet.
  const s = { ...base, ctx: 80, chatGrew: true }
  expect(derive(s)).toBe('save-due')
  expect(copyIdOf('save-due', s)).toBe('save-due-chat')
  expect(view('save-due', s).sentence).toBe('80% full, and nothing is saved yet.')
})

test('Save due states the share once; line 2 holds facts only', () => {
  const at = view('save-due', { ...base, ctx: 75, edits: 2, savedAt: AT - M })
  expect(at.sentence).toBe('At your 75% save point.')
  expect(view('save-due', { ...base, ctx: 80, edits: 2, savedAt: AT - M }).sentence).toBe('80% full, past your 75% save point.')
  expect(view('saving', { ...base, step: 'saving', stepIndex: 1, stepCount: 2, edits: 2 }).detail).not.toContain('keep working')
  for (const reason of ['The save turn did not start.', 'Compaction was skipped.', 'something else']) {
    const v = view('failed', { ...base, failed: { reason }, savedAt: AT - M, edits: 2 })
    expect(`${v.detail} ${v.detailShort}`).not.toMatch(/retry/i)
  }
})

test('narrow: a blocker the short facts drop comes back in the verdict', () => {
  const opts = { ...DEFAULT_OPTIONS, bandVerdict: 'always' }
  // Unsaved first-save row: its short facts drop the count, so the verdict names it.
  const f = { ...base, ctx: 80, edits: 4, uncommitted: 3, isSaveOff: true }
  const fv = view(derive(f), f)
  const fw = bandWordsOf(derive(f), fv, f, opts, false)
  const fn = narrowWords(derive(f), fv, fw.verdict0, fw.verdict, 30, opts.bandDetail)
  expect(fn.v.detail).toBe(narrowOf(fv, 30).detail)
  expect(fn.v.detail).not.toContain('not committed')
  expect(verdictText(fn.verdict) ?? '').toContain('not committed')
  // The wide verdict had deduped it against the full facts.
  expect(verdictText(fw.verdict) ?? '').not.toContain('not committed')
})

test('usage row at 438 px keeps every control and the reset time', () => {
  const resets = new Date(2026, 10, 24, 16, 40).getTime()
  for (const sch of ['dark', 'light'] as const) {
    const r = usageScene(438, sch, 80, false, true, resets, AT)
    expect(r.isRest).toBe(true)
    expect(r.svg).toContain('Resets at 16:40.')
  }
  // Wide enough: Pause stays.
  expect(usageScene(900, 'dark', 80, false, true, resets, AT).vis['usage-pause']).toBeDefined()
  // A fixed clock gives the same words on any day.
  expect(usageScene(900, 'dark', 80, false, true, resets, AT).svg).toBe(usageScene(900, 'dark', 80, false, true, resets, AT).svg)
})

test('drawer open: the band drops the save point and the save age, by fact id', () => {
  const text = (s: Snapshot) => drawerFacts(view(derive(s), s).facts).map(f => f.text)
  // Restored: share and next save at.
  expect(text({ ...base, ctx: 50, restoredAt: AT - 1000, restoredFile: 'save.md', savedAt: AT })).toEqual(['Chat 50% full'])
  // Ready: share and saves at.
  expect(text({ ...base, ctx: 50 })).toEqual(['Chat 50% full'])
  // Unsaved first: files, share, saves at.
  expect(text({ ...base, ctx: 50, edits: 2, uncommitted: 3 })).toEqual(['3 files not committed', 'Chat 50% full'])
  // Suggest fresh: the save age goes, the share stays.
  expect(text({ ...base, ctx: 50, suggest: true, savedAt: AT - 30_000 })).toEqual(['Chat 50% full'])
  // A failure's "last good save" is not the save age the drawer owns.
  expect(text({ ...base, savedAt: AT - 5 * M, failed: { reason: 'could-not-finish' } })).toEqual(['last good save 5m ago'])
})
