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
import { itemsOf } from '../hooks/ledger'
import { recordAnswer, settleFlash, settleReply } from '../hooks/menu'
import { saveState, stampSave } from '../hooks/handoff'
import { getBank, S } from '../hooks/shared'
import { answerFor, openConflicts, parseSettleArgs, type ChoiceId } from '../hooks/settle'
import { AT, draft, PATH, row, rowsOf, save, seeded, shown } from './fixtures/save-host'

const LESS = '"Deploy when x < 5" (2026-11-20)'
const MORE = '"Deploy when x > 5" (2026-11-20)'
const WORDS = 'Deploy when x is 5, on Mondays'

async function twoAlike(kind: 'R' | 'D') {
  const f = seeded([row(`${kind}1`, LESS)], `${kind}1`)
  await save(f, draft(kind === 'R' ? '## Rulings' : '## Dropped', `- [new] ${MORE}`))
  const open = openConflicts(rowsOf(f))
  expect(open.map(c => [c.qid, c.newer?.id, c.older?.id])).toEqual([['Q1', `${kind}2`, `${kind}1`]])
  return f
}
const items = (f: any) => Object.fromEntries([...itemsOf(rowsOf(f)).values()].map(i => [i.id, [i.status, i.scope ?? i.target ?? '', i.text]]))
const answer = async (f: any, choice: ChoiceId) => {
  const r = await recordAnswer(f.$, PATH, 'Q1', answerFor(choice, WORDS))
  expect(settleFlash(r, 'Q1').key).toBe('drawer.settle.flash.recorded')
  expect(openConflicts(rowsOf(f))).toEqual([])
  return items(f)
}

test('an answer about two rulings that read alike changes the rulings, like an overlap', async () => {
  const wins = (x: string) => `holds except where [${x}] overlaps; [${x}] wins there`
  const want: Record<ChoiceId, any> = {
    newer: { R1: ['active', wins('R2'), LESS], R2: ['active', '', MORE] },
    older: { R1: ['active', '', LESS], R2: ['active', wins('R1'), MORE] },
    split: { R1: ['active', '', LESS], R2: ['active', WORDS, MORE] },
    reword: { R1: ['superseded', 'R3', LESS], R2: ['superseded', 'R3', MORE], R3: ['active', '', WORDS] },
  }
  for (const choice of ['newer', 'older', 'split', 'reword'] as const) {
    const got = await answer(await twoAlike('R'), choice)
    expect([choice, { ...got, Q1: undefined }]).toEqual([choice, { ...want[choice], Q1: undefined }])
    expect(got.Q1![0]).toBe('answered')
  }
})

test('an answer about two dropped items that read alike closes the other one, keeps both, or puts one new item in place', async () => {
  const want: Record<ChoiceId, any> = {
    newer: { D1: ['merged', 'D2', LESS], D2: ['active', '', MORE] },
    older: { D1: ['active', '', LESS], D2: ['merged', 'D1', MORE] },
    split: { D1: ['active', '', LESS], D2: ['active', '', MORE] },
    reword: { D1: ['merged', 'D3', LESS], D2: ['merged', 'D3', MORE], D3: ['active', '', WORDS] },
  }
  for (const choice of ['newer', 'older', 'split', 'reword'] as const) {
    const f = await twoAlike('D')
    const got = await answer(f, choice)
    expect([choice, { ...got, Q1: undefined }]).toEqual([choice, { ...want[choice], Q1: undefined }])
    for (const [id, [status]] of Object.entries(got) as any) if (id[0] === 'D') expect([choice, id, f.files[PATH]!.includes(`- [${id}] `)]).toEqual([choice, id, status === 'active'])
    const gone = Object.entries(got).filter(([, v]: any) => v[0] === 'merged').map(([id]) => id)
    const note = Object.entries(f.files).find(([p]) => p.endsWith('/session-1a2b3c4d.md'))![1]
    for (const id of gone) expect(note).toContain(`[${id}] ${got[id]![2]} (merged into ${got[id]![1]})`)
  }
})

test('an overlap mark with a third ruling survives an answer about a look-alike', async () => {
  const f = seeded([row('R1', LESS), row('R2', MORE), row('R3', '"No deploys in May"'), row('R2', MORE, { mark: 'overlaps R3' }), row('Q1', '[conflict] R2 and R1 read alike', { key: 'drift:R2:R1' }), row('Q2', '[conflict] R2 and R3 overlap', { key: 'overlap:R2:R3' })], 'R3 Q2')
  await recordAnswer(f.$, PATH, 'Q1', answerFor('older'))
  expect(f.files[PATH]).toContain(`- [R2] ${MORE} (overlaps [R3]) (scope: holds except where [R1] overlaps; [R1] wins there)`)
})

test('the card says recorded only when the answer was applied', async () => {
  const refused = async (f: any, qid: string, ans: string) => {
    const before = items(f)
    const r = await recordAnswer(f.$, PATH, qid, ans)
    expect([ans, r.outcome]).toEqual([ans, 'refused'])
    expect(items(f)).toEqual(before)
  }
  await refused(await twoAlike('R'), 'Q9', answerFor('newer'))
  await refused(await twoAlike('R'), 'Q1', 'both hold')
  const f = await twoAlike('R')
  await answer(f, 'newer')
  await refused(f, 'Q1', answerFor('older'))
  const done = await twoAlike('R')
  await save(done, draft('## Rulings', '- [R2] (done)'), { at: AT + 60_000 })
  await refused(done, 'Q1', answerFor('split', WORDS))
  const lifted = seeded([row('R1', '"The ferry is fine now"'), row('D1', LESS), row('D2', MORE), row('D2', MORE, { status: 'lifted', target: 'R1' }), row('Q1', '[conflict] D2 and D1 read alike', { key: 'drift:D2:D1' })], 'R1 D2 Q1')
  await refused(lifted, 'Q1', answerFor('newer'))
  const both = await twoAlike('R')
  await save(both, draft('## Rulings', '- [R1] (done)', '- [R2] (done)'), { at: AT + 60_000 })
  expect((await recordAnswer(both.$, PATH, 'Q1', answerFor('newer'))).outcome).toBe('recorded')
})

test('after an answer that was not applied, the save still counts as the one savepoint wrote', async () => {
  const f = await twoAlike('R')
  const state = new Map<string, unknown>()
  f.$.state = { get: async (r: any) => ({ value: state.get(r.key), version: 0 }), set: async (r: any, v: unknown) => (state.set(r.key, v), { isSet: true, version: 1 }) }
  f.$.session = { id: async () => '1a2b3c4d', messages: async () => [], root: async () => '' }
  f.$.fs.stat = async (p: string) => (p in f.files ? { kind: 'file', mtimeMs: 1, size: f.files[p]!.length } : null)
  await stampSave(f.$, PATH)
  await recordAnswer(f.$, PATH, 'Q9', answerFor('newer'))
  expect(await saveState(f.$, await getBank(f.$), PATH)).toBe('ok')
})

test('an answer that keeps a ruling which is already closed is refused, and the open ruling stays whole', async () => {
  for (const kind of ['drift', 'overlap']) {
    for (const [closed, open, choice] of [['R2', 'R1', 'newer'], ['R1', 'R2', 'older']] as const) {
      const rows = [row('R1', LESS), row('R2', MORE), row('Q1', '[conflict] R2 and R1 read alike', { key: `${kind}:R2:R1` })].map(r => (r.id === closed ? { ...r, status: 'done' as const, location: 'archive' as const } : r))
      const f = seeded(rows, 'R2 Q1')
      expect([kind, choice, (await recordAnswer(f.$, PATH, 'Q1', answerFor(choice))).outcome]).toEqual([kind, choice, 'refused'])
      expect(items(f)[open]!.slice(0, 2)).toEqual(['active', ''])
      expect(items(f).Q1![0]).toBe('active')
      expect((await recordAnswer(f.$, PATH, 'Q1', answerFor(choice === 'newer' ? 'older' : 'newer'))).outcome).toBe('recorded')
      expect(items(f)[open]!.slice(0, 2)).toEqual(['active', ''])
    }
  }
})

test('an answer given while a save is being written keeps the State and Rules of that save', async () => {
  const pair = [row('R1', LESS), row('R2', MORE), row('Q1', '[conflict] R2 and R1 clash', { key: 'overlap:R2:R1' })]
  const rule = '- Ask before sending anything, because clients see it at once.'
  const f = seeded(pair, 'R2 Q1', [...shown(pair), '## Rules', rule, '', '## State', '- The first batch is printed.', ''])
  const next = draft('## State', '- The second batch is printed too.', '', '## Rules', rule, '- Never call clients on Sunday, because they complained.')
  const [saved, answered] = await Promise.all([save(f, next, { at: AT + 60_000 }), recordAnswer(f.$, PATH, 'Q1', answerFor('newer'))])
  expect([saved.ok, answered.outcome]).toEqual([true, 'recorded'])
  expect(f.files[PATH]).toContain('Never call clients on Sunday')
  expect(f.files[PATH]).toContain('The second batch is printed too.')
  expect(items(f).Q1![0]).toBe('answered')
})

test('a choice that needs words asks for them when they are missing', async () => {
  for (const a of ['Q1 both hold', 'Q1 new wording', 'Q1 both hold, split scope:']) expect(parseSettleArgs(a)).toMatchObject({ code: 'needWords' })
  expect(parseSettleArgs('Q1 both hold, split scope: only in May')).toEqual({ qid: 'Q1', answer: 'both hold, split scope: only in May' })
  const f = await twoAlike('R')
  const was = S.myReprime
  S.myReprime = PATH
  try {
    expect(await settleReply(f.$, 'Q1 new wording')).toMatchObject({ isRecorded: false, code: 'needWords' })
  } finally {
    S.myReprime = was
  }
})

test('a lesson or question that differs only in end punctuation, quote marks, spacing or case keeps its id', async () => {
  const rows = [row('Q1', '[decide] Which hall?'), row('Q2', '[decide] Which printer?'), row('Q3', '[decide] Is "blue" fine?'), ...[1, 2, 3, 4, 5].map(n => row(`L${n}`, `2026-11-2${n}: lesson number ${n}.`)), row('Q4', 'Does margin -5% hold'), row('L6', 'x < 5 broke the build')]
  const f = seeded(rows.filter(r => r.id !== 'L6'), 'L5 Q4')
  const r = await save(f, draft('## Learned', '- [new] 2026-11-25:  Lesson number 5', '## Open questions', '- [new] [decide] Which  printer', '- [new] [decide] is “blue” fine.', '- [new] Does margin +5% hold', '- [new] [decide] Which hall (answered: the small one)'))
  const got = items(f)
  expect(Object.keys(got).sort()).toEqual(['L1', 'L2', 'L3', 'L4', 'L5', 'Q1', 'Q2', 'Q3', 'Q4', 'Q5'])
  expect(Object.entries(got).filter(([, v]: any) => v[0] !== 'active').map(([id]) => id)).toEqual(['Q1'])
  expect(got.Q5![2]).toBe('Does margin +5% hold')
  expect(got.Q2![2]).toBe('[decide] Which printer?')
  expect(r.text).not.toContain('over the cap')
  const g = seeded([row('L1', 'x < 5 broke the build')], 'L1')
  await save(g, draft('## Learned', '- [new] x > 5 broke the build'))
  expect(Object.keys(items(g))).toEqual(['L1', 'L2'])
})
