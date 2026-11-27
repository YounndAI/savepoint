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
import { hopOf, isSessionId, linkedSessions } from '../hooks/session-view'
import { archiveItemOf, beganAs, droppedItemOf, liftDropped, idsText, kindLabel, longRunLine, orderSessions, timelineView, SESSION_QUERY, type SaveItem, type SessionInfo, type TimeEvent } from '../hooks/views'

const at = (s: string) => new Date(s).getTime()

const NOW = at('2026-11-23T14:00')

const save = (i: number, day: string, tags: string[], session: string, bytes = 1000 * i, title = `Save number ${i}`): SaveItem => ({ path: `D:/w/.claude/savepoints/${day}-${session}-${i}.md`, title, mtimeMs: at(`${day}T1${i % 10}:00`), bytes, project: 'demo', tags, session })

const INFOS: SessionInfo[] = [
  { id8: '4b2e18aa', title: 'status-bar band rulings', start: at('2026-11-14T09:00'), end: at('2026-11-16T18:00'), kind: 'first', began: 'first', snaps: 8, isHere: false, lane: 4 },
  { id8: '3ddd5926', title: 'band, Saves and Session tabs', start: at('2026-11-23T13:40'), end: NOW, kind: 'here', began: 'clear', snaps: 2, isHere: true, lane: 0 },
  { id8: 'c6f27250', title: 'status-bar becomes savepoint', start: at('2026-11-17T09:00'), end: at('2026-11-20T18:00'), kind: 'new', began: 'new', snaps: 11, isHere: false, lane: 3 },
  { id8: '58852124', title: 'Extend temp-mem', start: at('2026-11-23T11:51'), end: at('2026-11-23T13:38'), kind: 'clear', began: 'clear', snaps: 5, isHere: false, lane: 1 },
]

const EVENTS: TimeEvent[] = [
  { at: at('2026-11-23T13:52'), kind: 'snap', session: '3ddd5926', reason: 'a compaction', text: 'three designers briefed', path: 'D:/w/h/a.md' },
  { at: at('2026-11-23T13:40'), kind: 'hop', session: '3ddd5926', reason: '', text: '', path: null, from: '58852124', to: '3ddd5926', hop: 'clear' },
  { at: at('2026-11-23T12:20'), kind: 'snap', session: '58852124', reason: 'a compaction', text: '456DEF added', path: 'D:/w/h/b.md' },
  { at: at('2026-11-22T18:22'), kind: 'snap', session: 'c6f27250', reason: 'a new day', text: '', path: null },
]

test('session list: newest first or oldest first; kinds read as this session, clear, new, first', () => {
  expect(orderSessions(INFOS, 'newest').map(s => s.id8)).toEqual(['3ddd5926', '58852124', 'c6f27250', '4b2e18aa'])
  expect(orderSessions(INFOS, 'oldest').map(s => s.id8)).toEqual(['4b2e18aa', 'c6f27250', '58852124', '3ddd5926'])
  expect(beganAs('clear and continue')).toBe('clear')
  expect(beganAs('new session')).toBe('new')
  expect(beganAs('restore by wording')).toBe('restored')
  expect(beganAs(undefined)).toBe('first')
  expect(kindLabel('clear', true)).toBe('clear')
  expect(kindLabel('here', true)).toBe('this')
  expect(kindLabel('new', false)).toBe('new session')
  expect(idsText(orderSessions(INFOS, 'newest')).split(String.fromCharCode(10))[0]).toBe('3ddd5926 2026-11-23 band, Saves and Session tabs')
})

test('session timeline: snapshots, hops or both; one session; the band\'s long-run line needs a hop', () => {
  expect(timelineView(EVENTS, { ...SESSION_QUERY, tl: 'hops' }).matched.length).toBe(1)
  expect(timelineView(EVENTS, { ...SESSION_QUERY, tl: 'snaps' }).matched.length).toBe(3)
  // A picked session keeps its own snapshots and the hops in and out of it.
  expect(timelineView(EVENTS, { ...SESSION_QUERY, pick: '58852124' }).matched.length).toBe(2)
  expect(longRunLine('3ddd5926', INFOS, EVENTS, NOW)).toBe('session 3ddd5926 · day 10 of this work · 4 sessions, 1 hop · 7 saves')
  expect(longRunLine('3ddd5926', INFOS, EVENTS.filter(e => e.kind !== 'hop'), NOW)).toBe(null)
})

test('session notes: archive kinds, dropped items, hops; ids from note text are plain ids only', () => {
  expect(archiveItemOf('- "Commit, then build K" (done, 2026-11-23) (archived 2026-11-23, from Rulings)', 'x')).toEqual({ day: '2026-11-23', kind: 'done', text: '"Commit, then build K" (done, 2026-11-23)', session: 'x' })
  expect(archiveItemOf('- "Should it wrap?" (passed over twice) (archived 2026-11-22, from Unasked)', 'x')!.kind).toBe('question')
  expect(archiveItemOf('- "old" (archived 2026-11-22: left out of a save)', 'x')!.kind).toBe('superseded')
  expect(archiveItemOf('- none yet', 'x')).toBe(null)
  expect(droppedItemOf('- "the dark theme idea" (2026-11-21)')!.day).toBe('2026-11-21')
  expect(droppedItemOf('- "the old plan" (lifted by "bring it back", 2026-11-23)')).toBe(null)
  expect(liftDropped(['## Dropped', '- "the dark theme idea" (2026-11-21)'].join(String.fromCharCode(10)), droppedItemOf('- "the dark theme idea" (2026-11-21)')!, '"the dark theme idea" (2026-11-21)')).toContain('(lifted by [new])')
  const h = hopOf('- [[2026-11-21-ffff0000]] (session [[session-ffff0000]]) · clear and continue · 2026-11-21 08:00', 'abcd1234', 'Came from')!
  expect([h.from, h.to, h.hop]).toEqual(['ffff0000', 'abcd1234', 'clear'])
  expect(hopOf('- [[session-../../x]] · new session · 2026-11-21 08:00', 'abcd1234', 'Continued in')).toBe(null)
  expect(linkedSessions(['## Came from', '- [[session-../secret]]', '- [[session-C:/x]]', '- [[session-ffff0000]]'].join(String.fromCharCode(10)), 'Came from')).toEqual(['ffff0000'])
  expect(isSessionId('..')).toBe(false)
  expect(isSessionId('3ddd5926')).toBe(true)
})
