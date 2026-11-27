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
import { bandTextOf, fadeW, headerFit, pickCacheLines, tipLines } from '../hooks/band'
import { auraTextPx } from '../hooks/band-pure'
import { flashKind, flashMsOf, SAVING_MS, setFlash } from '../hooks/model'
import { S } from '../hooks/shared'
import { ref } from '../hooks/i18n/index'
import { cacheLeft, cacheShownLeft, isSeededClock, ONE_HOUR } from '../hooks/core'
import { cacheViewOf } from '../hooks/model'
import { derive, SAVE_FORK_MIN_MS, type Snapshot, view, type Verdict } from '../hooks/state'
import type { StateKey } from '../hooks/theme'
import { CACHE_HUE } from '../hooks/art'
import { contrast } from '../hooks/theme'
import { ringSvg } from '../hooks/menu-scenes'
import { titleOf } from '../hooks/saves'

const M = 60_000

const AT = Date.UTC(2026, 10, 23, 9, 0)

const clock = (o: any) => ({ lastMainAt: null, ttlMs: null, firstRead: 0, firstWrite: 0, lastSpawnWrite: null, lastGapMs: null, ttlFromEngine: false, ...o })

// A seeded clock is unconfirmed until a real reply or the engine's TTL.
test('seeded cache clock: cold for saving and keep warm, unknown on the band until 1 h has passed', () => {
  const seeded = clock({ lastMainAt: AT - 20 * M, seededAt: AT - 20 * M })
  expect(isSeededClock(seeded)).toBe(true)
  // Acting on it: cold, so a save never takes the cache path and keep warm never pings.
  expect(cacheLeft(seeded, AT)).toBe(0)
  expect((cacheLeft(seeded, AT) ?? 0) < SAVE_FORK_MIN_MS).toBe(true)
  // Showing it: unknown (no TTL invented), so no "cache 40m left".
  expect(cacheShownLeft(seeded, AT)).toBe(null)
  const s = { ctx: 40, cacheLeft: cacheShownLeft(seeded, AT), cacheTtl: null, isWarming: false, edits: 0, uncommitted: 0, savedAt: AT - 6 * M, step: null, stepIndex: null, stepCount: null, isCold: false, heldEdits: null, paused: null, failed: null, restoredAt: null, restoredFile: null, suggest: false, savePoint: 70, at: AT } as Snapshot
  const cv = cacheViewOf(derive(s), s)
  expect(cv.temp).toBe(null)
  expect(cv.fact).toBe(null)
  expect(cv.isForkable).toBe(false)
  // Past even a 1 h TTL: cold everywhere.
  const old = clock({ lastMainAt: AT - 70 * M, seededAt: AT - 70 * M })
  expect(cacheShownLeft(old, AT)! <= 0).toBe(true)
  expect(cacheViewOf('saved', { ...s, cacheLeft: cacheShownLeft(old, AT) }).temp).toBe('cold')
  // Confirmed by a real reply (the clock moved) or by the engine's TTL.
  const replied = { ...seeded, lastMainAt: AT - 1 * M }
  expect(isSeededClock(replied)).toBe(false)
  expect(cacheLeft(replied, AT)).toBe(ONE_HOUR - M)
  const told = { ...seeded, ttlMs: 5 * M, ttlFromEngine: true }
  expect(cacheLeft(told, AT)).toBe(5 * M - 20 * M)
  expect(cacheShownLeft(told, AT)).toBe(5 * M - 20 * M)
})

// A hover never changes the band's rows.
test('a hover tip longer than the resting lines is cut to their rows', () => {
  const s = { ctx: 40, cacheLeft: 41 * M, cacheTtl: 60 * M, isWarming: false, edits: 0, uncommitted: 0, savedAt: AT - 6 * M, step: null, stepIndex: null, stepCount: null, isCold: false, heldEdits: null, paused: null, failed: null, restoredAt: null, restoredFile: null, suggest: false, savePoint: 70, at: AT } as Snapshot
  const state = derive(s)
  const v = view(state, s)
  const args = { state, v, cacheFact: null, isRuler: false, verdict: null, pick: null, isPaused: false, bandDetail: 'needed', textCols: 24, bodyCols: 40, longRun: null }
  const rest = bandTextOf({ ...args, hoverTip: '' })
  const tip = 'Copy a prompt for a fresh chat with a much longer name that wraps over several lines of the band'
  const hov = bandTextOf({ ...args, hoverTip: tip })
  expect(hov.restLines).toEqual(rest.restLines)
  expect(hov.lines.length).toBeLessThanOrEqual(Math.max(1, rest.restLines.length))
  expect(hov.lines.length).toBeGreaterThan(0)
})

test('saving words: cold vs short model save; no in progress filler', () => {
  const M = 60_000
  const AT = Date.UTC(2026, 10, 23, 12)
  const base: Snapshot = { ctx: 40, cacheLeft: 0, cacheTtl: 60 * M, isWarming: false, edits: 0, uncommitted: 0, unchecked: 0, savedAt: null, step: 'saving', stepIndex: null, stepCount: null, isCold: false, isSaveQueued: false, isModelSave: true, heldEdits: null, paused: null, failed: null, restoredAt: null, restoredFile: null, carriedFrom: null, suggest: false, savePoint: 70, at: AT } as any
  const cold = view('saving', { ...base, modelSaveWhy: 'cold' })
  const short = view('saving', { ...base, modelSaveWhy: 'short', cacheLeft: 30 * M })
  expect(cold.sentence).not.toContain('Short chat')
  expect(cold.sentence).toContain('went quiet')
  expect(short.sentence).toContain('Short chat')
  expect(cold.detail).not.toContain('in progress')
  expect(short.detail).toBe('')
})

test('warming: no cache countdown past half the TTL; shown in the last half', () => {
  const M = 60_000
  const s: Snapshot = { ctx: 45, cacheLeft: 50 * M, cacheTtl: 60 * M, isWarming: true, edits: 0, uncommitted: 0, unchecked: 0, savedAt: null, step: null, stepIndex: null, stepCount: null, isCold: false, isSaveQueued: false, isModelSave: false, heldEdits: null, paused: null, failed: null, restoredAt: null, restoredFile: null, carriedFrom: null, suggest: false, savePoint: 70, at: 0 } as any
  expect(view('warming', s).sentence).not.toContain('another')
  expect(view('warming', { ...s, cacheLeft: 20 * M }).sentence).toContain('for another 20m')
})

test('cools at: the shown minutes added to the current minute', () => {
  const M = 60_000
  const at = Date.UTC(2026, 10, 23, 12, 0, 0)
  const s: Snapshot = { ctx: 45, cacheLeft: 61_000, cacheTtl: 60 * M, isWarming: false, edits: 0, uncommitted: 0, unchecked: 0, savedAt: null, step: null, stepIndex: null, stepCount: null, isCold: false, isSaveQueued: false, isModelSave: false, heldEdits: null, paused: null, failed: null, restoredAt: null, restoredFile: null, carriedFrom: null, suggest: false, savePoint: 70, at } as any
  const c = cacheViewOf('cooling', s)
  expect(c.left).toBe(2 * M)
  expect(c.coolsAt).toBe(at + 2 * M)
})

test('save titles are not cut at 80 characters', () => {
  const long = `# ${'Band and saves and the cache clock and the drawer layout '.repeat(3).trim()}`
  expect(titleOf(long, 'x').length).toBeGreaterThan(120)
})

test('pickCacheLines: same counts but another line changed keeps the lines without the fact', () => {
  const L = (...t: string[]) => t.map(text => ({ text }))
  const without = L('12 edits · effort high', 'session history line')
  expect(pickCacheLines(without, L('12 edits · effort high · cache 21m left', 'session history line'))[0]!.text).toContain('cache')
  expect(pickCacheLines(without, L('12 edits · cache 21m left · effort…', 'session history line'))).toBe(without)
  expect(pickCacheLines(without, L('12 edits · effort high · cache 21m', 'left · session…'))).toBe(without)
  // Equal cut counts, but a later line lost more of its text: keep the lines without the fact.
  const cut = L('12 edits', 'session history and more…')
  expect(pickCacheLines(cut, L('12 edits · cache 21m left', 'session history…'))).toBe(cut)
  expect(fadeW('cache 10m left')).toBe(fadeW('cache 9m left'))
})

test('cold ring: the track is frost, not the neutral track', () => {
  const svg = ringSvg(10, 10, 8, 2, { temp: 'cold', left: 0, ttl: 3_600_000, isWarming: false, coolsAt: null, isForkable: false }, '#7cc4ff', '#333333')
  expect(svg).toContain('stroke="#7cc4ff"')
  expect(svg).not.toContain('stroke="#333333"')
})

test('hover: the verdict stays and shows the blocker the facts line had covered', () => {
  const M = 60_000
  const s: Snapshot = { ctx: 80, cacheLeft: 20 * M, cacheTtl: 60 * M, isWarming: false, edits: 12, uncommitted: 3, unchecked: 0, savedAt: null, step: null, stepIndex: null, stepCount: null, isCold: false, isSaveQueued: false, isModelSave: false, heldEdits: null, paused: null, failed: null, restoredAt: null, restoredFile: null, carriedFrom: null, suggest: false, savePoint: 70, at: 0 } as any
  const state = derive(s)
  const v = view(state, s)
  const full = { kind: 'blocked', blockers: [{ id: 'unsaved' }, { id: 'uncommitted', n: 3 }] } as const satisfies Verdict
  const deduped = { kind: 'blocked', blockers: [{ id: 'uncommitted', n: 3 }] } as const satisfies Verdict
  const args = { state, v, cacheFact: null, isRuler: false, verdict: deduped, verdictFull: full, pick: null, isPaused: false, bandDetail: 'always', textCols: 70, bodyCols: 90, longRun: null }
  const rest = bandTextOf({ ...args, hoverTip: '' })
  const hov = bandTextOf({ ...args, hoverTip: 'Copy a prompt for a fresh chat with a much longer name that wraps over several lines of the band and more' })
  expect(hov.lines.length).toBeLessThanOrEqual(rest.restLines.length)
  const vline = hov.lines.find(l => l.kind === 'verdict')
  expect(vline).toBeTruthy()
  expect(vline!.text).toContain('work not saved')
})

test('headerFit: one facts row when the compact drawer still passes the cap', () => {
  const L = (...t: string[]) => t.map(text => ({ text, kind: 'detail' as const }))
  const t = { lines: L('a', 'b'), restLines: L('a', 'b') }
  expect(headerFit(t, 8).restLines.length).toBe(1)
  expect(headerFit(t, 30)).toBe(t)
  expect(headerFit(t, null)).toBe(t)
})

test('light ember and frost text contrast', () => {
  for (const c of [CACHE_HUE.ember.light, CACHE_HUE.frost.light]) for (const bg of ['#f6f6f9', '#ffffff']) expect(contrast(c, bg)).toBeGreaterThanOrEqual(4.5)
})

test('band state lines never say "cache"', () => {
  const M = 60_000
  const base: Snapshot = { ctx: 40, cacheLeft: 20 * M, cacheTtl: 60 * M, isWarming: false, edits: 0, agentEdits: 0, uncommitted: 0, unchecked: 0, savedAt: null, step: null, stepIndex: null, stepCount: null, isCold: false, isSaveQueued: false, isModelSave: false, heldEdits: null, paused: null, failed: null, restoredAt: null, restoredFile: null, carriedFrom: null, suggest: false, savePoint: 70, at: 10_000_000 } as any
  const cases: Partial<Snapshot>[] = [
    { step: 'saving' },
    { step: 'saving', isCold: true },
    { step: 'saving', isModelSave: true },
    { step: 'saving', isModelSave: true, modelSaveWhy: 'short' } as any,
    { isWarming: true },
    { isWarming: true, cacheLeft: 4 * M },
    { cacheLeft: 4 * M },
    { cacheLeft: 0, ctx: 72 },
  ]
  for (const c of cases) {
    const snap = { ...base, ...c } as Snapshot
    const v = view(derive(snap), snap)
    expect(v.sentence.toLowerCase()).not.toContain('cache')
    if ((v.state as StateKey) === 'warming') expect(v.detail.toLowerCase()).not.toContain('cache')
  }
})

test('hover tips wrap without spaces: a long tip in a language written without them uses line 2', () => {
  const tip = '保存'.repeat(40)
  const [a, b] = tipLines(tip, 'Ready', 60)
  expect(b).not.toBe(null)
  expect(a.length).toBeGreaterThan(0)
  expect(tip.startsWith(a)).toBe(true)
  // English is wrapped between words, as before.
  expect(tipLines('Save now', 'Ready', 120)).toEqual(['Save now', null])
})

test('the aura fade measures text width, a minute count as two digits', () => {
  expect(fadeW('cache 10m left')).toBe(fadeW('cache 9m left'))
  // An emoji measures as one wide character, not two UTF-16 units.
  expect(fadeW('😀')).toBe(fadeW('日'))
  // CJK and Devanagari fade by width: two ideographs are wider than two Latin letters.
  expect(fadeW('日本')).toBeGreaterThan(fadeW('ab'))
  expect(fadeW('कि')).toBeLessThan(fadeW('कक'))
  expect(auraTextPx('保存', '済み', [])).toBeGreaterThan(auraTextPx('Sa', 'ok', []))
  expect(auraTextPx('Saved', 'All kept.', [{ text: 'saved 9m ago' }])).toBe(auraTextPx('Saved', 'All kept.', [{ text: 'saved 10m ago' }]))
})

test('a confirmation is decided by its kind, never by its words', () => {
  const pending = setFlash('save', ref('flash.copied'), 'pending', Date.now())
  expect(flashKind(pending)).toBe('pending')
  expect(flashMsOf('save', 'pending')).toBe(SAVING_MS)
  expect(flashMsOf('save', 'done')).not.toBe(SAVING_MS)
  expect(flashKind({ id: 'x', label: 'Press again to confirm' })).toBe('info')
  setFlash('hop', ref('drawer.armed'), 'armed')
  expect(flashKind(S.flash)).toBe('armed')
  S.flash = null
})
