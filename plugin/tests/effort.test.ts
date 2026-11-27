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
import { readOptions } from '../hooks/core'
import { isCacheSafe, judgeOutcome, judgePrompt, parsePick, ROUTE_MAX_CTX, stepPlan, JUDGE_LABELS, pickOfLabel, prefilterPick, logStep, runLogCounts, startJudge, resetEffort, tallyRow, jevBody, type RunCounts } from '../hooks/effort'
import { diag, JUDGE_TALLY_V, loadDiag, resetJudge } from '../hooks/diag'
import { S } from '../hooks/shared'

const ON = { effortMode: 'auto', routeMode: 'haiku' }

const EFFORT_ONLY = { effortMode: 'auto', routeMode: 'off' }

const step = (over: Partial<{ index: number; model: string; effort: unknown; messageCount: number }> = {}) => ({ index: 0, model: 'claude-opus-5-5', effort: 'high', messageCount: 40, ...over })

test('the judge answer is read tolerantly; no level means no pick', () => {
  expect(parsePick('effort: low; simple: true')).toEqual({ effort: 'low', isSimple: true })
  expect(parsePick('Effort: HIGH; simple: false')).toEqual({ effort: 'high', isSimple: false })
  expect(parsePick('medium')).toEqual({ effort: 'medium', isSimple: false })
  expect(parsePick('I cannot tell')).toBe(null)
  expect(judgePrompt('fix the typo')).toContain('<message>')
})

test('recognised secrets never reach the judge: Haiku prompt and Jev body', () => {
  const msg = 'deploy with API_TOKEN=abc123secretvalue and sk-ABCDEFGHIJKLMNOPQRSTUV please'
  const p = judgePrompt(msg)
  expect(p.includes('abc123secretvalue')).toBe(false)
  expect(p.includes('sk-ABCDEFGHIJKLMNOPQRSTUV')).toBe(false)
  expect(p).toContain('[key not kept]')
  const j = JSON.stringify(jevBody(msg))
  expect(j.includes('abc123secretvalue')).toBe(false)
  expect(j.includes('sk-ABCDEFGHIJKLMNOPQRSTUV')).toBe(false)
})

test('effort changes only on Opus and Sonnet, and only where the step carries one', () => {
  expect(isCacheSafe('claude-opus-5-5')).toBe(true)
  expect(isCacheSafe('claude-sonnet-5-5')).toBe(true)
  expect(isCacheSafe('claude-haiku-5-5')).toBe(false)
  expect(isCacheSafe('claude-fable-5-2')).toBe(false)
  // Only the measured versions.
  expect(isCacheSafe('claude-opus-4-1')).toBe(false)
  const pick = { effort: 'low' as const, isSimple: false }
  expect(stepPlan(step(), pick, EFFORT_ONLY, false, false).effort).toBe('low')
  expect(stepPlan(step({ model: 'claude-fable-5-2' }), pick, EFFORT_ONLY, false, false).effort).toBe(undefined)
  expect(stepPlan(step({ effort: undefined }), pick, EFFORT_ONLY, false, false).effort).toBe(undefined)
  expect(stepPlan(step(), pick, { effortMode: 'off', routeMode: 'off' }, false, false).effort).toBe(undefined)
  expect(stepPlan(step(), null, EFFORT_ONLY, false, false)).toEqual({ isRouted: false })
})

test('a simple message goes to Haiku only while the chat is under the limit, warm cache or cold; the turn keeps it', () => {
  const simple = { effort: 'low' as const, isSimple: true }
  // Size unknown mid-chat: not routed, warm or cold.
  expect(stepPlan(step(), simple, ON, false, false).model).toBe(undefined)
  expect(stepPlan(step(), simple, ON, true, false).model).toBe(undefined)
  // A fresh session already reads about 115k tokens: still early, so routed.
  expect(ROUTE_MAX_CTX).toBe(150_000)
  expect(stepPlan(step({ messageCount: 2 }), simple, ON, false, false, 115_000).model).toBe('haiku')
  expect(stepPlan(step(), simple, ON, false, false, ROUTE_MAX_CTX).model).toBe('haiku')
  expect(stepPlan(step(), simple, ON, false, false, ROUTE_MAX_CTX + 1).model).toBe(undefined)
  // A warm Haiku cache never lifts the 150k limit.
  expect(stepPlan(step(), simple, ON, true, false, ROUTE_MAX_CTX).model).toBe('haiku')
  expect(stepPlan(step(), simple, ON, true, false, ROUTE_MAX_CTX + 1).model).toBe(undefined)
  expect(stepPlan(step(), simple, ON, true, false, 220_000).model).toBe(undefined)
  // The first message of a fresh chat, before the meter has a size: routed, warm or cold.
  expect(stepPlan(step({ messageCount: 1 }), simple, ON, false, false, null).model).toBe('haiku')
  expect(stepPlan(step({ messageCount: 1 }), simple, ON, false, false, 0).model).toBe('haiku')
  expect(stepPlan(step({ messageCount: 3 }), simple, ON, true, false, 0).model).toBe(undefined)
  // Route turned off between tool steps: back on the chat's model.
  expect(stepPlan(step({ index: 2 }), simple, { effortMode: 'auto', routeMode: 'off' }, false, true).model).toBe(undefined)
  expect(stepPlan(step(), { effort: 'low', isSimple: false }, ON, true, false, 1_000).model).toBe(undefined)
  // Tool steps keep the turn's decision, both ways.
  expect(stepPlan(step({ index: 3 }), simple, ON, false, true).model).toBe('haiku')
  expect(stepPlan(step({ index: 3 }), simple, ON, true, false, 1_000).model).toBe(undefined)
  // A chat already on Haiku is not routed.
  expect(stepPlan(step({ model: 'claude-haiku-5-5' }), simple, ON, true, false, 1_000).model).toBe(undefined)
})

test('J: both settings are off by default and read only known values', () => {
  expect(readOptions({}).effortMode).toBe('off')
  expect(readOptions({}).routeMode).toBe('off')
  expect(readOptions({ effortMode: 'auto', routeMode: 'haiku' }).routeMode).toBe('haiku')
  expect(readOptions({ effortMode: 'max', routeMode: 'gpt' }).effortMode).toBe('off')
})

test('slash commands and very short messages are low with no model call; longer text goes to the judge', () => {
  expect(prefilterPick('/clear')).toEqual({ effort: 'low', isSimple: false })
  expect(prefilterPick('yes, go')).toEqual({ effort: 'low', isSimple: false })
  expect(prefilterPick('  ok  ')).toEqual({ effort: 'low', isSimple: false })
  expect(prefilterPick('')).toBe(null)
  expect(prefilterPick('redesign the drawer so the cards line up')).toBe(null)
  expect(prefilterPick('a\nb')).toBe(null)
})

test('classify labels map to picks; anything else is no pick', () => {
  expect([...JUDGE_LABELS]).toEqual(['low', 'medium', 'high'])
  expect(pickOfLabel('medium')).toEqual({ effort: 'medium', isSimple: false })
  expect(pickOfLabel(' HIGH ')).toEqual({ effort: 'high', isSimple: false })
  expect(pickOfLabel(undefined)).toBe(null)
  expect(pickOfLabel('maybe')).toBe(null)
})

test('judge tally: a step adds only its route; the effort sent is no pick; paused steps are no route', () => {
  resetJudge()
  diag.turns = []
  S.isPaused = true
  logStep({ turnId: 'p', index: 0 }, { effort: 'low', model: 'haiku' }, {})
  expect(diag.judge).toEqual({ turns: 0, low: 0, medium: 0, high: 0, routed: 0 })
  expect(runLogCounts(diag.turns).routed).toBe(0)
  S.isPaused = false
  // Effort per message off: the step sends no effort; still nothing counted as a pick.
  for (let i = 0; i < 100; i++) logStep({ turnId: `t${i}`, index: 0, effort: 'medium' }, {}, {})
  logStep({ turnId: 'r', index: 0 }, { model: 'haiku' }, {})
  logStep({ turnId: 'r', index: 1 }, { model: 'haiku' }, {})
  expect(diag.turns.length).toBe(80)
  expect(diag.judge).toEqual({ turns: 0, low: 0, medium: 0, high: 0, routed: 1 })
  expect(runLogCounts(diag.turns)).toEqual({ turns: 0, low: 0, medium: 0, high: 0, routed: 1 })
  resetJudge()
  diag.turns = []
})

test('judge picks are counted from the judge rows: code, Jev, the Haiku fallback; tests and handed-on nones are not', () => {
  const log = [
    { kind: 'judge', ms: 0, model: 'code', pick: 'low' },
    { kind: 'step', turn: 'a', index: 0, model: 'claude-opus-5-5', effort: '', routed: false },
    { kind: 'judge', ms: 210, model: 'jev', tokens: 40, pick: 'low simple' },
    { kind: 'step', turn: 'b', index: 0, model: 'claude-haiku-4-5', effort: '', routed: true },
    { kind: 'step', turn: 'b', index: 1, model: 'claude-haiku-4-5', effort: '', routed: true },
    { kind: 'judge', ms: 6000, model: 'jev', tokens: 0, pick: 'none', why: 'Jev was slow' },
    { kind: 'judge', ms: 900, model: 'haiku', in: 300, out: 12, pick: 'high' },
    { kind: 'step', turn: 'c', index: 0, model: 'claude-opus-5-5', effort: 'medium', routed: false },
    { kind: 'judge', ms: 700, model: 'haiku-classify', pick: 'none' },
    { kind: 'judge', ms: 800, model: 'haiku', pick: 'none' },
    { kind: 'step', turn: 'd', index: 0, model: 'claude-opus-5-5', effort: 'medium', routed: false },
    { kind: 'judge', test: true, ms: 300, model: 'jev', pick: 'medium' },
    { kind: 'judge', test: true, ms: 300, model: 'haiku', pick: 'none' },
    { kind: 'step', turn: 'e', index: 0, paused: true, effort: 'low', routed: true },
  ]
  // Four messages judged (a, b, c, d); d got no pick; the effort sent (medium) is never a pick.
  expect(runLogCounts(log)).toEqual({ turns: 4, low: 2, medium: 0, high: 1, routed: 1 })
})

test('one judge row read: what it decided, or nothing when Haiku follows it', () => {
  expect(judgeOutcome({ kind: 'judge', model: 'code', pick: 'medium' })).toEqual({ level: 'medium' })
  expect(judgeOutcome({ kind: 'judge', model: 'jev', pick: 'low simple' })).toEqual({ level: 'low' })
  expect(judgeOutcome({ kind: 'judge', model: 'jev', pick: 'none' })).toBe(null)
  expect(judgeOutcome({ kind: 'judge', model: 'haiku-classify', pick: 'none' })).toBe(null)
  expect(judgeOutcome({ kind: 'judge', model: 'haiku', pick: 'none' })).toEqual({ level: null })
  expect(judgeOutcome({ kind: 'judge', test: true, model: 'haiku', pick: 'high' })).toBe(null)
  expect(judgeOutcome({ kind: 'step', index: 0, effort: 'high' })).toBe(null)
})

// A judge whose Haiku answer the test releases.
function heldJudge() {
  const held: ((v: any) => void)[] = []
  const $: any = { model: { complete: () => new Promise(done => held.push(done)), classify: () => Promise.resolve(undefined) }, clock: { sleep: () => new Promise(() => {}) } }
  return { $, release: (pick: string) => held.shift()!({ text: `effort: ${pick}; simple: false`, usage: {} }) }
}
const tick = () => new Promise(r => setTimeout(r, 0))

test('a judge answer still in flight after /clear counts in no chat', async () => {
  const before = { ...S.opts }
  Object.assign(S.opts, { effortMode: 'auto', routeMode: 'haiku', judge: 'haiku' })
  S.isPaused = false
  resetJudge()
  diag.turns = []
  const h = heldJudge()
  startJudge(h.$, 'please redesign the drawer so the cards line up')
  // /clear: the register handler resets the pick, the log and the tally.
  resetEffort()
  diag.turns = []
  resetJudge()
  h.release('high')
  await tick()
  expect(diag.judge).toEqual({ turns: 0, low: 0, medium: 0, high: 0, routed: 0 })
  expect(diag.turns.length).toBe(0)
  // A judge started after the clear still counts.
  startJudge(h.$, 'please redesign the drawer so the cards line up')
  h.release('medium')
  await tick()
  expect(diag.judge.turns).toBe(1)
  expect(diag.judge.medium).toBe(1)
  Object.assign(S.opts, before)
  resetJudge()
  diag.turns = []
})

test('a judge answer that lands while paused is logged as paused and not counted', async () => {
  const before = { ...S.opts }
  Object.assign(S.opts, { effortMode: 'auto', routeMode: 'haiku', judge: 'haiku' })
  S.isPaused = false
  resetEffort()
  resetJudge()
  diag.turns = []
  const h = heldJudge()
  startJudge(h.$, 'please redesign the drawer so the cards line up')
  S.isPaused = true
  h.release('low')
  await tick()
  S.isPaused = false
  expect(diag.judge.turns).toBe(0)
  expect(diag.turns.at(-1)?.paused).toBe(true)
  expect(runLogCounts(diag.turns)).toEqual(diag.judge)
  Object.assign(S.opts, before)
  resetJudge()
  diag.turns = []
})

test('the live tally and a count of the kept run log use one rule (Opus m2)', () => {
  const rows = [
    { kind: 'judge', model: 'code', pick: 'low' },
    { kind: 'judge', model: 'haiku', pick: 'none' },
    { kind: 'judge', model: 'jev', pick: 'none' },
    { kind: 'judge', model: 'haiku', pick: 'high', paused: true },
    { kind: 'step', index: 0, routed: true },
    { kind: 'step', index: 1, routed: true },
  ]
  const live: RunCounts = { turns: 0, low: 0, medium: 0, high: 0, routed: 0 }
  for (const r of rows) tallyRow(live, r)
  expect(live).toEqual(runLogCounts(rows))
  expect(live).toEqual({ turns: 2, low: 1, medium: 0, high: 0, routed: 1 })
})

test('an old run log file adds its tally only when it is the judge-pick tally (Opus m4)', async () => {
  const file = (body: unknown) => ({ fs: { exists: () => Promise.resolve(true), read: () => Promise.resolve(JSON.stringify(body)) } })
  resetJudge()
  diag.turns = []
  // Written before the tally counted picks: effort sent under the same key.
  await loadDiag(file({ turns: [], judge: { turns: 0, low: 0, medium: 16, high: 0, routed: 0 } }), 'old-tally.json')
  expect(diag.judge.medium).toBe(0)
  await loadDiag(file({ turns: [], judgeV: JUDGE_TALLY_V, judge: { turns: 3, low: 1, medium: 2, high: 0, routed: 1 } }), 'new-tally.json')
  expect(diag.judge).toEqual({ turns: 3, low: 1, medium: 2, high: 0, routed: 1 })
  resetJudge()
  diag.turns = []
})
