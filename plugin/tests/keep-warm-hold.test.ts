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

import { bandTextOf } from '../hooks/band'
import { cacheViewOf, drawerFacts, narrowWords } from '../hooks/band-pure'
import { bandWordsOf } from '../hooks/model'
import { derive, type Snapshot, view } from '../hooks/state'
import { keptWarmOf, pauseWarmUntil, resetWarmPause } from '../hooks/warm'

// Keep warm holds the chat between pings, not only while a ping runs:
// the band says Warming (unless something more urgent wins), the warm rim
// shows under any word, and line 2 says "Kept warm up to 3 h".

const M = 60_000
const H = 60 * M
const AT = Date.UTC(2026, 10, 26, 9, 0)
const idle2h = { turnStartedAt: null, waitingSince: null, idleSince: AT - 2 * H }

const base: Snapshot = { ctx: 40, ctxTokens: 300_000, cacheLeft: 30 * M, cacheTtl: H, isWarming: false, edits: 0, agentEdits: 0, uncommitted: 0, savedAt: AT - 14 * M, step: null, stepIndex: null, stepCount: null, isCold: false, heldEdits: null, paused: null, failed: null, restoredAt: null, restoredFile: null, suggest: false, savePoint: 75, at: AT }
const held = (o: Partial<Snapshot> = {}): Snapshot => ({ ...base, keptWarm: keptWarmOf('3h', idle2h, base.cacheLeft, AT), ...o })

function lines(s: Snapshot, cols = 100, isDrawerOpen = false) {
  const state = derive(s)
  const v0 = view(state, s)
  const opts = { bandVerdict: 'needed', bandDetail: 'always', bandUncommitted: 'needed' }
  const { verdict0, verdict: vw, cache } = bandWordsOf(state, v0, s, opts, false)
  const textCols = Math.max(24, cols - 4 - 9)
  // As band.tsx: the narrow forms first; the span only on the full form, drawer closed.
  const nw = narrowWords(state, v0, verdict0, vw, textCols, 'always')
  const verdict = nw.verdict
  const v = isDrawerOpen ? { ...nw.v, facts: drawerFacts(nw.v.facts) } : nw.v
  const keptFact = !isDrawerOpen && nw.v === v0 ? cache.kept ?? null : null
  const out = bandTextOf({ state, v, cacheFact: cache.fact, isRuler: false, verdict, pick: null, isPaused: false, bandDetail: 'always', hoverTip: '', textCols, bodyCols: cols, longRun: null, keptFact }).restLines
  return { state, cache, facts: out.filter(l => l.kind === 'detail').map(l => l.text).join(' | ') }
}

test('keep warm holds between pings: Warming, not Saved', () => {
  resetWarmPause()
  const s = held()
  expect(s.keptWarm).toBe('3h')
  expect(s.isWarming).toBe(false)
  expect(derive(s)).toBe('warming')
  const r = lines(s)
  expect(r.cache.isWarming).toBe(true)
  expect(r.cache.temp).toBe('warm')
  expect(r.facts).toContain('Kept warm up to 3 h')
})

test('unsaved wins the word, but the warm rim and the fact stay', () => {
  resetWarmPause()
  const s = held({ edits: 3 })
  expect(derive(s)).toBe('unsaved')
  const r = lines(s)
  expect(r.cache.temp).toBe('warm')
  expect(r.cache.isRim).toBe(true)
  expect(r.cache.fact).toBe(null)
  expect(r.facts).toContain('Kept warm up to 3 h')
})

test('no hold: keep warm off, paused, or idle past its hours gives Saved', () => {
  resetWarmPause()
  expect(keptWarmOf('off', idle2h, 30 * M, AT)).toBe(null)
  expect(derive({ ...base, keptWarm: keptWarmOf('off', idle2h, 30 * M, AT) })).toBe('saved')
  expect(keptWarmOf('1h', idle2h, 30 * M, AT)).toBe(null)
  expect(derive({ ...base, keptWarm: keptWarmOf('1h', idle2h, 30 * M, AT) })).toBe('saved')
  pauseWarmUntil(AT + H)
  expect(keptWarmOf('3h', idle2h, 30 * M, AT)).toBe(null)
  expect(derive({ ...base, keptWarm: keptWarmOf('3h', idle2h, 30 * M, AT) })).toBe('saved')
  resetWarmPause()
  // A turn running, or the cache already cold: no hold either.
  expect(keptWarmOf('3h', { ...idle2h, turnStartedAt: AT - M }, 30 * M, AT)).toBe(null)
  expect(keptWarmOf('3h', idle2h, 0, AT)).toBe(null)
  expect(lines({ ...base, keptWarm: null }).facts).not.toContain('Kept warm')
})

test('the drawer open hides the kept-warm fact (the drawer says it)', () => {
  resetWarmPause()
  expect(lines(held({ edits: 3 }), 100, true).facts).not.toContain('Kept warm')
})

test('a narrow band drops the kept-warm fact first', () => {
  resetWarmPause()
  const wide = lines(held({ uncommitted: 3, edits: 3 }), 100)
  expect(wide.facts).toContain('Kept warm up to 3 h')
  // At 40 columns the line has no room: the share and files stay, the span goes.
  const narrow = lines(held({ uncommitted: 3, edits: 3 }), 40)
  expect(narrow.facts).not.toContain('Kept warm')
  expect(narrow.facts.length).toBeGreaterThan(0)
})

test('cacheViewOf: a ping alone still reads warm, with no span fact', () => {
  const c = cacheViewOf('warming', { ...base, isWarming: true })
  expect(c.isWarming).toBe(true)
  expect(c.kept).toBe(null)
})
