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

import { narrowOf, stripCols } from '../hooks/band'
import { CELL, textW } from '../hooks/svg-kit'
import { COPY, copyIdOf, copyText, derive, FAIL_KEYS, failKeyOf, type CopyId, type Snapshot, view } from '../hooks/state'
import { STATE_KEYS } from '../hooks/theme'

// The wording table in state.ts COPY: every row complete, short forms that
// fit, no fact twice, no price words, cache or file names, and every
// failure reason the code sets mapped to its own line.

const M = 60_000
const AT = Date.UTC(2026, 10, 24, 15, 0)
// Distinct sample numbers, so a repeated fact is a repeated number.
const sample: Snapshot = { ctx: 78, ctxTokens: 480_000, cacheLeft: 7 * M, cacheTtl: 60 * M, isWarming: false, edits: 12, agentEdits: 4, uncommitted: 3, unchecked: 0, savedAt: AT - 14 * M, step: 'checking', stepIndex: 2, stepCount: 5, isCold: false, isSaveQueued: false, isModelSave: false, heldEdits: 12, paused: { share: 82 }, failed: null, restoredAt: AT - 1000, restoredFile: 'x.md', carriedFrom: null, sourceSavedAt: AT - 2 * 60 * M, warmPausedUntil: AT + 100 * M, suggest: false, savePoint: 75, at: AT }
const ids = Object.keys(COPY) as CopyId[]

test('every row has a word, line 1 and its short form; every state reaches a row', () => {
  expect(ids.length).toBeGreaterThanOrEqual(40)
  for (const id of ids) {
    const r = copyText(id, sample)
    expect(r.word.length).toBeGreaterThan(0)
    expect(r.line1.length).toBeGreaterThan(0)
    expect(r.short.length).toBeGreaterThan(0)
  }
  for (const k of STATE_KEYS) expect(COPY[copyIdOf(k, sample)]).toBeDefined()
})

test('short forms: line 1 at most 40 with the word, line 2 at most 30, and both fit the band at 575 px', () => {
  const bodyCols = 575 / CELL
  const textCols = Math.floor(bodyCols - stripCols(2) - 9)
  const room = textCols * CELL * 0.94
  const bad: string[] = []
  for (const id of ids) {
    const r = copyText(id, sample)
    if (`${r.word} ${r.short}`.length > 40) bad.push(`${id} line 1: ${r.word} ${r.short}`)
    if (r.factsShort.length > 30) bad.push(`${id} line 2: ${r.factsShort}`)
    if (textW(r.short, 12.5) > room - 31 - textW(r.word, 12.5, true)) bad.push(`${id} line 1 width`)
    if (textW(r.factsShort, 12.5) > room) bad.push(`${id} line 2 width`)
  }
  expect(bad).toEqual([])
  // The band picks the short forms when the full line 1 does not fit.
  const v = view('unsaved', sample)
  const n = narrowOf(v, textCols)
  expect(textW(v.sentence, 12.5) > room - 31 - textW(v.word, 12.5, true) ? n.sentence : v.sentence).toBe(n.sentence)
  expect(narrowOf(v, 40).sentence).toBe(v.sentenceShort)
  expect(narrowOf(v, 40).detail).toBe(v.detailShort)
  expect(narrowOf(v, 200).sentence).toBe(v.sentence)
})

test('no fact twice: line 1 and line 2 share no number and no fact phrase, across samples', () => {
  const nums = (t: string) => new Set(t.match(/\d+\+?(?:%|k|m|h)?/g) ?? [])
  const phrases = (t: string) => new Set((t.match(/(?:saved|saves at|save point|not committed|unsaved|going in|re-reads) ?[\w%]*/g) ?? []).map(x => x.trim()))
  const bad: string[] = []
  const samples: Snapshot[] = [sample, { ...sample, ctx: 75, savePoint: 75 }, { ...sample, savedAt: null, ctx: 90 }, { ...sample, edits: 1, agentEdits: 0, uncommitted: 2, ctx: 33 }]
  for (const smp of samples) for (const id of ids) {
    const r = copyText(id, smp)
    for (const [a, b] of [[r.line1, r.facts], [r.short, r.factsShort]] as const) {
      const one = phrases(a)
      for (const x of phrases(b ?? '')) if (one.has(x)) bad.push(`${id}: "${x}" in "${a}" and "${b}"`)
    }
    for (const [a, b] of [[r.line1, r.facts], [r.short, r.factsShort], [r.line1, r.line3 && r.line3 !== 'verdict' ? r.line3 : '']] as const) {
      const one = nums(a)
      for (const x of nums(b ?? '')) if (one.has(x)) bad.push(`${id}: ${x} in "${a}" and "${b}"`)
    }
    // The share is stated once on line 1.
    if (/(\d+)% full, past your \1%/.test(r.line1)) bad.push(`${id}: share twice in "${r.line1}"`)
  }
  expect(bad).toEqual([])
})

test('no price words, no cache, no file names, no edits in any row', () => {
  const bad: string[] = []
  for (const id of ids) {
    const r = copyText(id, sample)
    for (const t of [r.word, r.line1, r.short, r.facts, r.factsShort, r.line3 ?? '']) if (/cheap|price|cost|\$|cache|\.md\b|\.tail|\bedits?\b|of compact|turn\b/i.test(t)) bad.push(`${id}: ${t}`)
  }
  expect(bad).toEqual([])
})

test('every failure reason save.ts and refresh.ts set maps to its own line, whole', () => {
  // save.ts and refresh.ts pass only failure ids to setFailed (typed: FailKey).
  const keys = Object.keys(FAIL_KEYS) as (keyof typeof FAIL_KEYS)[]
  expect(keys.length).toBe(10)
  for (const k of keys) expect(failKeyOf(FAIL_KEYS[k])).toBe(k)
  for (const k of keys) expect(COPY[`failed-${k}`]).toBeDefined()
  // A failure's English words are not an id: nothing is read from text.
  expect(failKeyOf('Compaction was skipped.')).toBe('unknown')
  // Distinct lines, never cut at 60 characters.
  const lines = keys.map(r => view('failed', { ...sample, step: null, failed: { reason: r } }).sentence)
  expect(new Set(lines).size).toBe(lines.length)
  expect(lines.some(l => l.length > 60)).toBe(true)
  expect(view('failed', { ...sample, step: null, failed: { reason: 'compact-skipped' } }).word).toBe('Compact failed')
  expect(view('failed', { ...sample, step: null, failed: { reason: 'something new' } }).sentence).toBe('The save could not be confirmed; a retry is safe.')
})

test('needs code: source save age, chat growth, keep warm pause', () => {
  const quiet: Snapshot = { ...sample, step: null, stepIndex: null, stepCount: null, heldEdits: null, paused: null, edits: 0, agentEdits: 0, uncommitted: 0 }
  expect(view('restored', quiet).sentence).toBe('Back where you left off, from your save of 2h ago.')
  expect(view('restored', { ...quiet, sourceSavedAt: null }).sentence).toBe('Back where you left off, from your save.')
  expect(view('saved', { ...quiet, savedAt: null, carriedFrom: 'x.md' }).sentence).toBe('Continuing from your save of 2h ago.')
  // Chat growth past the save point with no file changes is Save due.
  const grown = { ...quiet, restoredAt: null, chatGrew: true }
  expect(derive(grown)).toBe('save-due')
  expect(copyIdOf('save-due', grown)).toBe('save-due-chat')
  expect(view('save-due', grown).detail).toBe('saved 14m ago · saves once idle')
  expect(derive({ ...grown, ctx: 50 })).toBe('saved')
  expect(derive({ ...grown, chatGrew: false })).not.toBe('save-due')
  // The keep-warm pause end on Asleep and Cooling line 2.
  const hhmm = (ms: number) => `${String(new Date(ms).getHours()).padStart(2, '0')}:${String(new Date(ms).getMinutes()).padStart(2, '0')}`
  expect(view('asleep', quiet).detail.startsWith(`keep warm off until ${hhmm(AT + 100 * M)}`)).toBe(true)
  expect(view('cooling', quiet).detail.startsWith('keep warm off until')).toBe(true)
  expect(view('asleep', { ...quiet, warmPausedUntil: AT - M }).detail).toBe('saved 14m ago · Chat 78% full')
})
