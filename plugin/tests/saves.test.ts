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
import { scopeFolders, sessionOfName } from '../hooks/saves'
import { filterSaves, pageList, perDay, savesListView, SAVES_QUERY, sortSaves, tagCounts, type SaveItem } from '../hooks/views'

const at = (s: string) => new Date(s).getTime()

const NOW = at('2026-11-23T14:00')

const save = (i: number, day: string, tags: string[], session: string, bytes = 1000 * i, title = `Save number ${i}`): SaveItem => ({ path: `D:/w/.claude/savepoints/${day}-${session}-${i}.md`, title, mtimeMs: at(`${day}T1${i % 10}:00`), bytes, project: 'demo', tags, session })

const ROWS: SaveItem[] = [
  save(1, '2026-11-23', ['band', 'saves-tab', 'savepoint'], '3ddd5926', 5000, 'band art squeezed'),
  save(2, '2026-11-23', ['temp-mem', 'band'], '58852124', 4000, 'Clear and continue: 456DEF'),
  save(3, '2026-11-22', ['band', 'svg-ui'], '926a41e3', 3000, 'Drawn menu verified'),
  save(4, '2026-11-10', ['cache'], 'c6f27250', 9000, 'Aardvark first'),
  ...Array.from({ length: 20 }, (_, k) => save(10 + k, `2026-11-${String(1 + (k % 9)).padStart(2, '0')}`, k % 3 === 0 ? ['handoff', 'safe-review', 'long-tag-name-here', 'demo'] : ['handoff'], '4b2e18aa', 1200)),
]

test('saves helpers: sort by newest, oldest, size and title', () => {
  expect(sortSaves(ROWS, 'newest')[0]!.title).toBe('Clear and continue: 456DEF')
  expect(sortSaves(ROWS, 'oldest')[0]!.mtimeMs).toBe(Math.min(...ROWS.map(r => r.mtimeMs)))
  expect(sortSaves(ROWS, 'largest')[0]!.title).toBe('Aardvark first')
  expect(sortSaves(ROWS, 'az')[0]!.title).toBe('Aardvark first')
})

test('saves helpers: filters by day, every tag, and find words; quiet tags are not counted', () => {
  expect(filterSaves(ROWS, { day: '2026-11-23', tags: [], find: null }).length).toBe(2)
  expect(filterSaves(ROWS, { day: null, tags: ['band', 'temp-mem'], find: null }).map(r => r.session)).toEqual(['58852124'])
  expect(filterSaves(ROWS, { day: null, tags: [], find: 'BAND art' }).length).toBe(1)
  expect(filterSaves(ROWS, { day: null, tags: [], find: '926a41e3' }).length).toBe(1)
  const counts = tagCounts(ROWS)
  expect(counts[0]).toEqual(['handoff', 20])
  expect(counts.some(([t]) => t === 'savepoint' || t === 'demo')).toBe(false)
  expect(counts.find(([t]) => t === 'band')).toEqual(['band', 3])
})

test('saves helpers: saves per day end today; page numbers keep the ends and the neighbours', () => {
  const days = perDay(ROWS, NOW, 28)
  expect(days.length).toBe(28)
  expect(days[27]).toEqual({ day: '2026-11-23', n: 2 })
  expect(days.find(d => d.day === '2026-11-22')!.n).toBe(1)
  expect(perDay(ROWS, NOW, 14).length).toBe(14)
  expect(pageList(0, 3)).toEqual([0, 1, 2])
  expect(pageList(0, 10)).toEqual([0, 1, 2, 3, '…', 9])
  expect(pageList(5, 10)).toEqual([0, '…', 4, 5, 6, '…', 9])
  expect(pageList(9, 10)).toEqual([0, '…', 6, 7, 8, 9])
  expect(pageList(5, 10, 5)).toEqual([0, '…', 5, '…', 9])
})

test('saves helpers: the list view pages the matches, groups by day, clamps the page', () => {
  const lv = savesListView(ROWS, { ...SAVES_QUERY, page: 1 }, 10)
  expect(lv.pages).toBe(3)
  expect(lv.from).toBe(10)
  expect(lv.shown.length).toBe(10)
  expect(lv.isByDay).toBe(true)
  const day = savesListView(ROWS, { ...SAVES_QUERY, day: '2026-11-23', page: 4 }, 10)
  expect(day.page).toBe(0)
  expect(day.isFiltered).toBe(true)
  expect(day.days.get('2026-11-23')).toEqual({ n: 2, bytes: 9000, sessions: ['58852124', '3ddd5926'] })
  expect(savesListView(ROWS, { ...SAVES_QUERY, sort: 'largest' }, 5).isByDay).toBe(false)
  // Tag counts follow the other filters (day, find), not the tags themselves.
  expect(savesListView(ROWS, { ...SAVES_QUERY, tags: ['band'] }, 5).tags.find(([t]) => t === 'handoff')).toEqual(['handoff', 20])
  expect(savesListView(ROWS, { ...SAVES_QUERY, find: 'band art' }, 5).tags.find(([t]) => t === 'handoff')).toBeUndefined()
})

test('saves: scopes and their folders; a save names its session', () => {
  expect(scopeFolders('D:/w/.claude/savepoints', 'D:/w/.claude/savepoints', 'C:/Users/t/.claude/savepoints')).toEqual({ session: 'D:/w/.claude/savepoints', project: 'D:/w/.claude/savepoints', global: 'C:/Users/t/.claude/savepoints' })
  expect(scopeFolders('E:/own', 'D:/w/.claude/savepoints', 'C:/Users/t/.claude/savepoints').custom).toBe('E:/own')
  expect(scopeFolders('C:/Users/t/.claude/savepoints', null, 'C:/Users/t/.claude/savepoints').project).toBeUndefined()
  expect(sessionOfName('2026-11-23-3ddd5926.md')).toBe('3ddd5926')
  expect(sessionOfName('2026-11-23-3ddd5926.notes.md')).toBe('')
})
