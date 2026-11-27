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
import { bandBankText, countText } from '../hooks/core'
import { bankPrompt } from '../hooks/save'
import { DRAFT_SPEC } from '../hooks/protocol'
import { bandLines, bandVerdict, compactVerdict, derive, verdictText, view, type Snapshot } from '../hooks/state'
import { backgroundList, checkLine } from '../hooks/edits'

const base: Snapshot = { ctx: 20, cacheLeft: null, isWarming: false, edits: 0, agentEdits: 0, uncommitted: 0, savedAt: null, step: null, stepIndex: null, stepCount: null, isCold: false, heldEdits: null, paused: null, failed: null, restoredAt: null, restoredFile: null, suggest: false, savePoint: 75, at: 1_000_000 }

test('prompts use no role word for the person; the fallback writes the draft, never the save', () => {
  expect(/Handler/.test(DRAFT_SPEC)).toBe(false)
  expect(/Handler/.test(bankPrompt('C:/x/.claude/reprimers/a.md', 'why'))).toBe(false)
  expect(bankPrompt('C:/x/a.md', 'why').includes('C:/x/a.draft.md')).toBe(true)
  expect(DRAFT_SPEC.includes('Do not write frontmatter, the session line, Facts, Notes')).toBe(true)
})

test('edit counts: split, 99+, wording', () => {
  expect(countText(99)).toBe('99')
  expect(countText(100)).toBe('99+')
  // Wording ruling: the counts read "changes" and sit on line 1 (state.ts COPY).
  const sb = { ...base, savedAt: 0 }
  expect(view('unsaved', { ...sb, edits: 3, agentEdits: 37 }).sentence).toBe('40 changes since your save 16m ago, 37 by agents.')
  expect(view('unsaved', { ...sb, edits: 1, agentEdits: 2 }).sentence).toBe('3 changes since your save 16m ago, 2 by agents.')
  expect(view('unsaved', { ...sb, edits: 60, agentEdits: 50 }).sentence).toBe('99+ changes since your save 16m ago, 50 by agents.')
  expect(view('unsaved', { ...sb, edits: 3 }).sentence).toBe('3 changes since your save 16m ago.')
  expect(view('unsaved', { ...sb, edits: 120, agentEdits: 100 }).sentence).toBe('99+ changes since your save 16m ago, 99+ by agents.')
  const onlyAgents = { ...sb, edits: 0, agentEdits: 5 }
  expect(derive(onlyAgents)).toBe('unsaved')
  expect(view('unsaved', onlyAgents).detail).toBe('Chat 20% full')
  expect(view('unsaved', onlyAgents).sentence).toBe('Agents made 5 changes since your save 16m ago.')
  expect(view('held', { ...base, edits: 2, agentEdits: 4, heldEdits: 2 }).sentence).toBe('Compaction waits until 6 changes are saved.')
  expect(verdictText(compactVerdict(onlyAgents, false))).toBe('Before compacting: agent work not saved')
  expect(compactVerdict(onlyAgents, false)).toEqual({ kind: 'blocked', blockers: [{ id: 'agent-unsaved' }] })
  expect(bandVerdict('unsaved', compactVerdict(onlyAgents, false), view('unsaved', onlyAgents).detail)).toBe(null)
  expect(derive({ ...base, edits: 0, agentEdits: 0, savedAt: 1 })).not.toBe('unsaved')
})

// The old "agents part drops first" rule read an 'agents' id from English
// text; no band row makes that fact, and text is never read, so the rule is
// gone. What stays: plain facts pack whole, and none is dropped for its words.
test('plain facts pack whole parts; none is dropped for what it says', () => {
  const m = (s: string) => s.length * 7
  const wide = bandLines('3 edits · 37 by agents · 2 not committed', null, 1000, m, 3)
  expect(wide[0]!.text).toBe('3 edits · 37 by agents · 2 not committed')
  const narrow = bandLines('3 edits · 37 by agents · 2 not committed', 'Before compacting: x', 200, m, 2)
  // One facts row next to the verdict: the parts stay in order, the tail is cut at the end.
  expect(narrow.map(l => l.kind)).toEqual(['detail', 'verdict'])
  expect(narrow[0]!.text.startsWith('3 edits · 37 by agents')).toBe(true)
  expect(narrow[0]!.text.endsWith('…')).toBe(true)
  expect(narrow.every(l => m(l.text) <= 200)).toBe(true)
})

test('band short text', () => {
  const b: any = { lastEditAt: 5, lastBankAt: null, bankPendingAt: null, edits: [1, 2, 3], agentEdits: Array.from({ length: 100 }, (_, i) => i) }
  expect(bandBankText(b, 10)).toBe('99+ changes · 99+ by agents since save')
  const c: any = { ...b, edits: [1], agentEdits: [2, 3] }
  expect(bandBankText(c, 10)).toBe('3 changes · 2 by agents since save')
})

test('a check line keeps category, program, outcome and time only; background labels drop secrets', () => {
  const at = new Date(2026, 10, 24, 4, 5).getTime()
  const line = checkLine('API_KEY=sk-live-abc123 npm test -- --token=ghp_0123456789abcdefghij', true, at)!
  expect(line).toBe('test (npm) passed at 04:05')
  expect(line).not.toContain('sk-live')
  expect(checkLine('npx tsc --noEmit', true, at, 2)).toBe('typecheck (tsc) failed at 04:05')
  const bg = backgroundList([{ type: 'shell', status: 'running', command: 'curl -H "Authorization: Bearer xyz"', description: 'deploy with TOKEN=abc to https://x.example/hook ghp_0123456789abcdefghijkl' }])
  expect(bg).toEqual(['shell: deploy with to'])
  expect(backgroundList([{ type: 'shell', status: 'running', command: 'secret-cmd --password hunter2' }])).toEqual(['shell'])
})
