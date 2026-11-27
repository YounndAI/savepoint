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
import { derive, view, type Snapshot } from '../hooks/state'
import { auraStemOf, bandTextOf } from '../hooks/band-pure'
import { backgroundOf, emptyTrack, FINISHED_MS, onPoll, onStop, onSubagent, POLL_FRESH_MS, runningTasks, workingCount } from '../hooks/working'
import { EN, PENDING_KEYS } from '../hooks/i18n/en'
import { bandBase } from './fixtures/samples'

// The Working state: background tasks still running
// after Claude's turn. Its count sources, its place in the priority order,
// its words and its art variant.
const AT = Date.UTC(2026, 10, 27, 9, 0)
const base = (over: Partial<Snapshot> = {}): Snapshot => ({ ...bandBase(AT), edits: 0, agentEdits: 0, uncommitted: 0, restoredFile: 'save.md', ...over })
const bg = (n: number, finished = 0) => ({ background: { n, finished } })
const shell = (id: string, status = 'running') => ({ id, type: 'shell', status })
const agent = (id: string, status = 'running') => ({ id, type: 'subagent', status })

test('a main Stop sets the count from its running background tasks', () => {
  const w = onStop(emptyTrack(), [shell('a'), agent('b'), shell('c', 'completed')], AT)
  expect(workingCount(w, AT)).toBe(2)
  expect(backgroundOf(w, AT)).toEqual({ n: 2, finished: 0 })
})

test('a Stop that lists none clears the count', () => {
  const w = onStop(onStop(emptyTrack(), [shell('a')], AT), [], AT + 1000)
  expect(backgroundOf(w, AT + 1000)).toBe(null)
  expect(onStop(emptyTrack(), 'not a list', AT)).toEqual(emptyTrack())
})

test('a task leaving the list while others run is "one finished" for a while', () => {
  const w0 = onStop(emptyTrack(), [shell('a'), shell('b'), shell('c')], AT)
  const w1 = onStop(w0, [shell('a'), shell('b')], AT + 5000)
  expect(backgroundOf(w1, AT + 5000)).toEqual({ n: 2, finished: 1 })
  expect(backgroundOf(w1, AT + 5000 + FINISHED_MS)).toEqual({ n: 2, finished: 0 })
})

test('tasks that end inside the hold window add up; a later end starts the count again', () => {
  const w0 = onStop(emptyTrack(), [shell('a'), shell('b'), shell('c'), shell('d')], AT)
  const w1 = onStop(w0, [shell('a'), shell('b'), shell('c')], AT + 1000)
  const w2 = onStop(w1, [shell('a')], AT + 2000)
  expect(backgroundOf(w2, AT + 2000)).toEqual({ n: 1, finished: 3 })
  expect(view('working', base({ background: backgroundOf(w2, AT + 2000) })).sentence).toBe('1 still running, 3 ended.')
  const w3 = onStop(w2, [shell('a'), shell('e')], AT + 3000)
  const w4 = onStop(w3, [shell('a')], AT + 3000 + FINISHED_MS)
  expect(backgroundOf(w4, AT + 3000 + FINISHED_MS)).toEqual({ n: 1, finished: 1 })
})

test('SubagentStart and SubagentStop move the subagent part between Stops', () => {
  const w0 = onStop(emptyTrack(), [shell('a'), agent('b'), agent('c')], AT)
  const w1 = onSubagent(w0, false, AT + 1000)
  expect(backgroundOf(w1, AT + 1000)).toEqual({ n: 2, finished: 1 })
  const w2 = onSubagent(w1, true, AT + 2000)
  expect(workingCount(w2, AT + 2000)).toBe(3)
  // A subagent starting with nothing in the background is foreground work.
  expect(onSubagent(emptyTrack(), true, AT)).toEqual(emptyTrack())
})

test('a fresh agent list replaces the subagent count; a stale or failed one does not', () => {
  const w0 = onStop(emptyTrack(), [shell('a'), agent('b'), agent('c')], AT)
  const w1 = onPoll(w0, 0, AT + 1000)
  expect(workingCount(w1, AT + 1000)).toBe(1)
  expect(backgroundOf(w1, AT + 1000)?.finished).toBe(2) // both subagents ended
  expect(workingCount(w1, AT + 1000 + POLL_FRESH_MS + 1)).toBe(3)
  expect(onPoll(w0, null, AT + 1000)).toBe(w0)
})

test('Working sits below the save states and above the cache states', () => {
  expect(derive(base(bg(2)))).toBe('working')
  // Unsaved and Save due win.
  expect(derive(base({ ...bg(2), edits: 3 }))).toBe('unsaved')
  expect(derive(base({ ...bg(2), edits: 3, ctx: 80 }))).toBe('save-due')
  expect(derive(base({ ...bg(2), failed: { reason: 'no-start' } }))).toBe('failed')
  expect(derive(base({ ...bg(2), step: 'saving' }))).toBe('saving')
  expect(derive(base({ ...bg(2), heldEdits: 2 }))).toBe('held')
  // Above Warming, Cooling, Asleep and Saved.
  expect(derive(base({ ...bg(2), isWarming: true }))).toBe('working')
  expect(derive(base({ ...bg(2), keptWarm: '3h' }))).toBe('working')
  expect(derive(base({ ...bg(2), cacheLeft: 4 * 60_000 }))).toBe('working')
  expect(derive(base({ ...bg(2), cacheLeft: 0, ctx: 60 }))).toBe('working')
  // No Fresh start offer while work runs.
  expect(derive(base({ ...bg(1), suggest: true }))).toBe('working')
  expect(derive(base({ ...bg(0) }))).toBe('saved')
})

test('Working words: plural lines, the narrow form and one finished', () => {
  expect(view('working', base(bg(1))).sentence).toBe('1 background task still running.')
  expect(view('working', base(bg(3))).sentence).toBe('3 background tasks still running.')
  expect(view('working', base(bg(3))).sentenceShort).toBe('3 tasks running.')
  expect(view('working', base(bg(1))).sentenceShort).toBe('1 task running.')
  expect(view('working', base(bg(2, 1))).sentence).toBe('2 still running, 1 ended.')
  expect(view('working', base(bg(1, 1))).sentence).toBe('1 still running, 1 ended.')
  expect(view('working', base(bg(2))).word).toBe('Working')
})

test('Working keeps Saved\'s Open save and never offers Compact or Save now', () => {
  expect(view('working', base(bg(2))).action?.id).toBe('open-save')
  expect(view('working', base({ ...bg(2), restoredFile: null })).action).toBe(null)
  expect(view('working', base({ ...bg(2), cacheLeft: 0, ctx: 60 })).action?.id ?? null).not.toBe('compact')
})

test('Working line 2: live facts only, never the keep-warm span or the re-read size', () => {
  const v = view('working', base({ ...bg(2), cacheLeft: 4 * 60_000 }))
  expect(v.detail).toBe('Chat 50% full · cools in 4m')
  const warm = view('working', base({ ...bg(2), keptWarm: '3h', cacheLeft: 4 * 60_000 }))
  expect(warm.detail).toBe('Chat 50% full')
  for (const s of [v, warm, view('working', base({ ...bg(2), cacheLeft: 0, ctx: 60 }))]) {
    expect(`${s.sentence} ${s.detail}`).not.toMatch(/re-read|Kept warm|480k/)
  }
})

test('no band state shows "Kept warm up to" on line 2', () => {
  const lines = (state: any, s: Snapshot) => bandTextOf({ state, v: view(state, s), cacheFact: null, isRuler: false, verdict: null, pick: null, isPaused: false, bandDetail: 'needed', hoverTip: '', textCols: 120, bodyCols: 130, longRun: null, keptFact: null }).restLines.map(l => l.text).join(' ')
  for (const [state, s] of [['unsaved', base({ edits: 3, keptWarm: '3h' })], ['warming', base({ keptWarm: '3h' })], ['working', base({ ...bg(2), keptWarm: '3h' })]] as const) {
    expect(lines(state, s)).not.toMatch(/Kept warm/)
  }
})

test('Unsaved and Save due carry the work as a fact, dropped first when narrow', () => {
  const u = view('unsaved', base({ ...bg(2), edits: 3 }))
  expect(u.facts.some(f => f.id === 'tasks' && f.text === '2 tasks running')).toBe(true)
  expect(u.factsShort.some(f => f.id === 'tasks')).toBe(false)
  expect(view('save-due', base({ ...bg(1), edits: 3, ctx: 80 })).facts.some(f => f.text === '1 task running')).toBe(true)
  expect(view('unsaved', base({ edits: 3 })).facts.some(f => f.id === 'tasks')).toBe(false)
})

test('one Working art for every count', () => {
  for (const n of [1, 2, 3, 5, 7]) expect(auraStemOf('working', base(bg(n)))).toBe('working')
  expect(auraStemOf('working', base({ background: { n: 3, finished: 1 } }))).toBe('working')
  expect(auraStemOf('saved', base())).toBe('saved')
})

test('every pending key is a real English key', () => {
  for (const k of PENDING_KEYS) expect(Object.hasOwn(EN, k)).toBe(true)
})

test('watchers (monitors) never count as work', () => {
  const list = [{ id: 'a', type: 'monitor', status: 'running' }, { id: 'b', type: 'shell', status: 'running' }, { id: 'c', type: 'Monitor' }]
  expect(runningTasks(list).map(t => t.id)).toEqual(['b'])
})
