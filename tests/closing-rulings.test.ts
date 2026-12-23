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
import { closedLately, doneToAsk, guard, itemsOf, marksOf, newMarks, restoreText, serializeRows, type Row } from '../hooks/ledger'
import { recordAnswer } from '../hooks/menu'
import { bringBack } from '../hooks/pane'
import { crashAt, resetPendingForTest, ARCHIVE_PENDING_KEY } from '../hooks/vault'
import { droppedItemOf } from '../hooks/views'
import { AT, draft, LEDGER, NL, PATH, row, rowsOf, save, seeded, shown } from './fixtures/save-host'

const guarded = (rows: Row[], text: string, asked?: string[]) => guard({ draft: text, rows, metaIds: { R: 0, D: 0, L: 0, Q: 0 }, saveId: 'now', session: '1a2b3c4d', day: '2026-11-24', updated: '2026-11-24T04:10:00+02:00', by: 'person', personMessages: null, asked })
const statusOf = (rows: readonly Row[], id: string) => itemsOf(rows).get(id)?.status

test('a done mark is read with one full stop, comma or semicolon after it, and with a bare commit, PR or date', () => {
  for (const t of ['"send it" (done)', '"send it" (done).', '"send it" (done),', '"send it" (done);', '「送ってください」 (done)。', '"send it" (done, 4f0d9a2).', '"send it" (done in `4f0d9a2`)', '"send it" (done, PR #12)', '"send it" (done, #12 and #14)', '"send it" (done 2026-11-20)', '"send it" (done on 2026-11-20).']) expect([t, marksOf(t).done]).toEqual([t, true])
  expect(marksOf('"red cover" (superseded by [R5]).').superseded).toBe('R5')
  expect(marksOf('"red cover" (done). (scope: the paperback only).')).toEqual({ done: true, scope: 'the paperback only' })
})

test('a done note that says anything else leaves the ruling open', () => {
  for (const t of ['"send it" (done, not sent yet)', '"send it" (done in 2027)', '"send it" (done, 3 and 4)', '"send it" (done except the last page)', '"send it" (done: keep it current)', '"send it" (done, falta firmarla)', '"send it" (done, defaced)', '"send it" (done, 5551234)', '"send it" (done)..', 'write "(done)"', '"mark it (done) when posted"']) expect([t, marksOf(t).done]).toEqual([t, undefined])
})

test('a mark counts as new only when removing it leaves the ledger words, or when it stands alone', () => {
  expect(newMarks('"send it" (done).', '"send it" (done).').marks).toEqual({})
  expect(newMarks('"send it" (done). (done)', '"send it" (done).').marks).toEqual({ done: true })
  expect(newMarks('"send it" (done). (scope: spring)', '"send it" (done).').marks).toEqual({ scope: 'spring' })
  expect(newMarks('(done)', '"send it"').marks).toEqual({ done: true })
  expect(newMarks('"send it" (done)', '"send it"')).toEqual({ marks: { done: true }, isRefused: false })
  expect(newMarks('"send it now" (done)', '"send it"')).toEqual({ marks: {}, isRefused: true })
  expect(newMarks('"send it" (done)', '"send it" (done).').marks).toEqual({})
  expect(newMarks('wait, then go … (done)', 'wait, then go … (done).').marks).toEqual({})
})

test('the id and the mark alone close a ruling, and the Archive keeps its first words', async () => {
  const f = seeded([row('R1', '"yes, send the letter to the editor" (2026-11-20)'), row('R2', '"letters stay under one page" (2026-11-20)')], 'R2')
  const r = await save(f, draft('## Rulings', '- [R1] (done)'))
  expect(r.ok).toBe(true)
  expect(r.text).not.toContain('- [R1]')
  expect(r.text).toContain('- [R2] "letters stay under one page" (2026-11-20)')
  expect(statusOf(rowsOf(f), 'R1')).toBe('done')
  expect(JSON.stringify(f.store[ARCHIVE_PENDING_KEY])).toContain('- [R1] \\"yes, send the letter to the editor\\" (2026-11-20) (done)')
})

test('a draft that stops before Rulings closes nothing', () => {
  const rows = Array.from({ length: 60 }, (_, i) => row(`R${i + 1}`, `"request ${i + 1}" (2026-11-20) (done).`))
  const g = guarded(rows, draft('## Intent', 'Finish the book.'), doneToAsk(rows))
  expect(g.newRows).toEqual([])
  expect(g.archived).toEqual([])
  expect(g.sections.find(s => s.head === 'Rulings')!.lines.length).toBe(60)
})

const manyDone = () => [...Array.from({ length: 100 }, (_, i) => row(`R${i + 1}`, i % 2 ? `"yes, print batch ${i + 1}" (2026-11-20) (done).` : `"yes, post notice ${i + 1}" (2026-11-20) (done, 4f0d9a${i % 10}).`)), row('D1', '"the ferry" (2026-11-20)')]

test('Bring back sends the whole file through the guard and closes no ruling that already says done', async () => {
  resetPendingForTest()
  const f = seeded(manyDone(), 'R100 D1')
  expect(await bringBack(f.$, PATH, droppedItemOf('- [D1]')!)).toBe(null)
  const items = itemsOf(rowsOf(f))
  expect([...items.values()].filter(i => i.status === 'done')).toEqual([])
  expect(items.get('D1')!.status).toBe('lifted')
  expect(items.size).toBe(102)
  expect(items.get('R101')!.text).toContain('"the ferry"')
})

test('Settle sends the whole file through the guard and closes no ruling that already says done', async () => {
  resetPendingForTest()
  const rows = [...manyDone(), row('R101', '"no car" (2026-11-20)'), row('R102', '"hire a car for the coast" (2026-11-21)', { mark: 'overlaps R101' }), row('Q1', '[conflict] R102 and R101 overlap; R102 holds on the overlap until you decide. Waiting on: the person.', { key: 'overlap:R102:R101' })]
  const body = shown(rows).map(l => (l.startsWith('- [R102]') ? `${l} (overlaps [R101])` : l))
  const f = seeded(rows, 'R102 D1 Q1', body)
  expect(await recordAnswer(f.$, PATH, 'Q1', 'newer wins on this point')).toEqual({ outcome: 'recorded' })
  const items = itemsOf(rowsOf(f))
  expect([...items.values()].filter(i => i.status === 'done')).toEqual([])
  expect(items.get('Q1')!.status).toBe('answered')
  expect(items.get('R101')!.scope).toContain('[R102] wins there')
  expect(items.size).toBe(104)
})

test('only open rulings that say done are asked about: oldest first, 80 at most, never one with a mark or one another item names', () => {
  const rows = [...manyDone(), row('R101', '"guests get a paper map" (2026-11-20) (done, not printed).'), row('R102', '"no cars" (2026-11-20)', { scope: 'holds except where [R4] overlaps; [R4] wins there' }), row('R103', '"blue cover" (2026-11-20) (done).', { mark: 'overlaps R6' })]
  const ids = doneToAsk(rows)
  expect(ids.length).toBe(80)
  expect(ids.slice(0, 5)).toEqual(['R1', 'R2', 'R3', 'R5', 'R7'])
  expect(doneToAsk(rows.slice(-3))).toEqual(['R101'])
  expect(doneToAsk([row('R1', '"letters stay under one page" (2026-11-20)')])).toEqual([])
})

test('the id alone keeps an asked ruling for good; a done mark closes one; no answer changes nothing', async () => {
  const f = seeded([row('R1', '"the hall is booked until noon" (2026-11-20) (done).'), row('R2', '"yes, order the chairs" (2026-11-20) (done).'), row('R3', '"yes, print the menu" (2026-11-20) (done).')], 'R3')
  const asked = doneToAsk(rowsOf(f))
  expect(asked).toEqual(['R1', 'R2', 'R3'])
  const r = await save(f, draft('## Rulings', '- [R1]', '- [R2] (done)'), { asked })
  expect(r.ok).toBe(true)
  const items = itemsOf(rowsOf(f))
  expect(items.get('R1')).toMatchObject({ status: 'active', mark: 'kept' })
  expect(items.get('R2')!.status).toBe('done')
  expect(items.get('R3')).toMatchObject({ status: 'active', mark: undefined })
  expect(doneToAsk(rowsOf(f))).toEqual(['R3'])
  expect(r.text.split(NL).filter(l => /^- \[R\d+\]/.test(l))).toEqual(['- [R3] "yes, print the menu" (2026-11-20) (done).', '- [R1] "the hall is booked until noon" (2026-11-20) (done).'])
})

test('an id-only line that was not asked about, or that the draft also marks, stores no answer', () => {
  const rows = [row('R1', '"yes, order the chairs" (2026-11-20) (done).')]
  expect(guarded(rows, draft('## Rulings', '- [R1]')).newRows).toEqual([])
  expect(guarded(rows, draft('## Rulings', '- [R1]', '- [R1] (done)'), ['R1']).newRows).toEqual([])
})

test('a kept answer never overwrites an overlap mark', () => {
  const rows = [row('R1', '"no car" (2026-11-20)'), row('R2', '"hire a car for the coast" (2026-11-21) (done).', { mark: 'overlaps R1' })]
  expect(guarded(rows, draft('## Rulings', '- [R2]'), ['R2']).newRows).toEqual([])
})

test('done is refused on a ruling a scope, an overlap or an open overlap question names, and the log says what names it', () => {
  const byScope = guarded([row('R1', '"no cars" (2026-11-20)', { scope: 'holds except where [R2] overlaps; [R2] wins there' }), row('R2', '"a car on the coast day" (2026-11-21)')], draft('## Rulings', '- [R2] (done)'))
  expect(byScope.archived).toEqual([])
  expect(byScope.log).toContain('(done) on R2 not applied: R1 still names it')
  const byMark = guarded([row('R1', '"no cars" (2026-11-20)'), row('R2', '"a car on the coast day" (2026-11-21)', { mark: 'overlaps R1' })], draft('## Rulings', '- [R1] (done)'))
  expect(byMark.archived).toEqual([])
  const byQuestion = guarded([row('R1', '"no cars" (2026-11-20)'), row('R2', '"a car on the coast day" (2026-11-21)'), row('Q1', '[conflict] overlap', { key: 'overlap:R2:R1' })], draft('## Rulings', '- [R1] (done)', '- [R2] (done)'))
  expect(byQuestion.archived).toEqual([])
  const settled = guarded([row('R1', '"no cars" (2026-11-20)'), row('Q1', '[conflict] overlap', { key: 'overlap:R2:R1', status: 'answered' })], draft('## Rulings', '- [R1] (done)'))
  expect(settled.changed).toEqual(['R1 done'])
})

test('(reinstated) with no id reopens a done ruling with its first words, and nothing else', async () => {
  const f = seeded([row('R1', '"doors open at six" (2026-11-20) (done).'), row('R2', '"red cover" (2026-11-20)'), row('R3', '"blue cover" (2026-11-21)')], 'R3')
  await save(f, draft('## Rulings', '- [R1] (done)', '- [R2] (superseded by [R3])'))
  const again = await save(f, draft('## Rulings', '- [R1] (reinstated)', '- [R2] (reinstated)', '- [R3] (reinstated)'), { at: AT + 60_000 })
  expect(statusOf(rowsOf(f), 'R1')).toBe('reinstated')
  expect(statusOf(rowsOf(f), 'R2')).toBe('superseded')
  expect(statusOf(rowsOf(f), 'R3')).toBe('active')
  expect(again.text).toContain('- [R1] "doors open at six" (2026-11-20) (done).')
  expect(again.text).toContain('- R1 reinstated')
  expect(doneToAsk(rowsOf(f))).toEqual([])
  const whole = await save(f, again.text, { at: AT + 120_000 })
  expect(whole.ok).toBe(true)
  expect(statusOf(rowsOf(f), 'R1')).toBe('reinstated')
})

test('(superseded by [new]) points to the nearest new ruling above it', () => {
  const rows = [row('R1', '"tea at three" (2026-11-20)'), row('R2', '"red cover" (2026-11-20)')]
  const g = guarded(rows, draft('## Rulings', '- [new] "tea at four" (2026-11-24)', '- [R1] (superseded by [new])', '- [new] "blue cover" (2026-11-24)', '- [R2] (superseded by [new])'))
  expect(g.changed).toEqual(['R1 superseded by R3', 'R2 superseded by R4'])
  const below = guarded(rows, draft('## Rulings', '- [R1] (superseded by [new])', '- [new] "tea at four" (2026-11-24)'))
  expect(below.changed).toEqual(['R1 superseded by R3'])
})

test('a new ruling with the words of a finished one gets its own id and stays open', () => {
  const same = '"yes, go ahead"'
  const says = guarded([row('R1', `${same} (done).`)], draft('## Rulings', `- [new] ${same}`))
  expect(says.newRows.map(r => [r.id, r.status])).toEqual([['R2', 'active']])
  const closing = guarded([row('R1', same)], draft('## Rulings', `- [new] ${same}`, '- [R1] (done)'))
  expect(closing.newRows.map(r => [r.id, r.status])).toEqual([['R2', 'active'], ['R1', 'done']])
})

test('the second pass of one save closes nothing twice, mints nothing twice and can take a closing back', async () => {
  const f = seeded([row('R1', '"yes, print the menu" (2026-11-20)')], 'R1')
  const first = draft('## Rulings', '- [new] "the menu has no nuts" (2026-11-24)', '- [R1] (done)')
  await save(f, first)
  const n = rowsOf(f).length
  await save(f, first)
  expect(rowsOf(f).length).toBe(n)
  const back = await save(f, draft('## Rulings', '- [R1] (reinstated)'))
  expect(statusOf(rowsOf(f), 'R1')).toBe('reinstated')
  expect(back.text).toContain('- R1 reinstated')
  expect(back.text).not.toContain('- R1 done')
})

test('closed rulings are listed for 24 hours: newest first, 100 characters each, 60 lines at most', () => {
  const now = Date.parse('2026-11-25T04:00:00+02:00')
  const long = `"${'keep the garden gate shut '.repeat(10)}"`
  const rows = [row('R1', long), row('R1', long, { status: 'done', updated: '2026-11-24T05:00:00+02:00' }), row('R2', '"yes, send it"'), row('R2', '"yes, send it"', { status: 'done', updated: '2026-11-24T03:00:00+02:00' }), row('R3', '"yes, order it"'), row('R3', '"yes, order it"', { status: 'done', updated: '2026-11-25T01:00:00+02:00' }), row('R4', '"doors at six"'), row('R4', '"doors at six"', { status: 'done', updated: '2026-11-25T01:00:00+02:00' }), row('R4', '"doors at six"', { status: 'reinstated', updated: '2026-11-25T02:00:00+02:00' })]
  expect(closedLately(rows, now)).toEqual(['- [R3] "yes, order it"', `- [R1] ${long.slice(0, 100)}…`])
  const many = Array.from({ length: 80 }, (_, i) => row(`R${i + 1}`, `"errand ${i + 1}"`)).flatMap(r => [r, { ...r, status: 'done' as const, location: 'archive' as const, updated: '2026-11-25T01:00:00+02:00' }])
  const lines = closedLately(many, now)
  expect(lines.length).toBe(60)
  expect(lines[59]).toContain('21 more, in the Archive: R21')
  expect(restoreText('# T', rows, { now })).toContain(['## Closed in the last 24 hours', 'These rulings were carried out and left the save. If one still holds, say so; "- [R12] (reinstated)" in the next save brings it back.', '- [R3] "yes, order it"'].join(NL))
  expect(restoreText('# T', rows, { now: now + 100 * 3_600_000 })).not.toContain('## Closed in')
})

test('an open ruling left out of the draft is still checked against the dropped items', () => {
  const g = guarded([row('R1', 'the late ferry'), row('Q1', 'which hall?')], draft('## Dropped', '- [new] the late ferry'))
  expect(g.newRows.map(r => r.text)).toContain('[conflict] "the late ferry" may bring back D1. Waiting on: the person.')
})

test('a crash after the ledger or the Archive loses no closed or kept ruling', async () => {
  for (const step of ['ledger', 'archive', `staged:${PATH.split('/').pop()}`, `target:${PATH.split('/').pop()}`]) {
    const f = seeded([row('R1', '"yes, order the chairs" (2026-11-20) (done).'), row('R2', '"the hall is booked until noon" (2026-11-20) (done).')], 'R2')
    crashAt.step = step
    const r = await save(f, draft('## Rulings', '- [R1] (done)', '- [R2]'), { asked: ['R1', 'R2'] }).catch(e => String(e))
    crashAt.step = null
    expect(String(r)).toContain('crash after')
    const next = await save(f, draft('## Rulings', '- [new] "tea at four" (2026-11-24)'), { at: AT + 60_000 })
    expect(next.ok).toBe(true)
    const items = itemsOf(rowsOf(f))
    expect([step, items.get('R1')!.status, items.get('R2')!.status, items.get('R2')!.mark]).toEqual([step, 'done', 'active', 'kept'])
    expect(JSON.stringify(f.store[ARCHIVE_PENDING_KEY])).toContain('[R1]')
    expect(next.text).toContain('- [R2] "the hall is booked until noon" (2026-11-20) (done).')
  }
})

test('rulings in another language close and stay by the same marks', async () => {
  const f = seeded([row('R1', '„Da, trimite scrisoarea” (2026-11-20) (done).'), row('R2', '„Coperta rămâne albastră” (2026-11-20)')], 'R2')
  const before = f.files[LEDGER]
  const r = await save(f, draft('## Rulings', '- [R1] (done)'), { asked: doneToAsk(rowsOf(f)) })
  expect(r.text).toContain('- [R2] „Coperta rămâne albastră” (2026-11-20)')
  expect(r.text).not.toContain('- [R1]')
  expect(f.files[LEDGER]!.startsWith(before!)).toBe(true)
  expect(serializeRows(rowsOf(f).slice(0, 1))).toContain('trimite scrisoarea')
})
