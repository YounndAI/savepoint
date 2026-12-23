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
import { diag } from '../hooks/diag'
import { buildExport, exporting, startChoice } from '../hooks/export'
import { loadExport } from '../hooks/export-load'
import { newSessionLand, newSessionPrompt } from '../hooks/hop'
import { answerWords, askDoneBlock, closedLately, doneToAsk, fitSave, foldRows, fullWords, guard, itemsOf, restoreText, serializeRows, shortLine, withoutKnownItems, type Row } from '../hooks/ledger'
import { recordAnswer } from '../hooks/menu'
import { bringBack } from '../hooks/pane'
import { CAPS, DRAFT_SPEC } from '../hooks/protocol'
import { saveTail } from '../hooks/refresh'
import { prevSave } from '../hooks/save'
import { sentSave } from '../hooks/sent'
import { answerFor, CHOICES, parseSettleArgs } from '../hooks/settle'
import { ARCHIVE_PENDING_KEY, commitSave, crashAt, resetPendingForTest, saveContext } from '../hooks/vault'
import { droppedItemOf } from '../hooks/views'
import { AT, draft, FOLDER, LEDGER, NL, PATH, row, rowsOf, save, savedFile, saveHost, seeded, shown } from './fixtures/save-host'

const guarded = (rows: Row[], text: string, asked?: string[]) => guard({ draft: text, rows, metaIds: { R: 0, D: 0, L: 0, Q: 0 }, saveId: 'now', session: '1a2b3c4d', day: '2026-11-24', updated: '2026-11-24T04:10:00+02:00', by: 'person', personMessages: null, asked })
const texts = (rows: readonly Row[], kind = 'R') => [...itemsOf(rows).values()].filter(i => i.kind === kind && (i.status === 'active' || i.status === 'reinstated')).map(i => i.text)
const long = (n: number) => Array.from({ length: n }, (_, i) => row(`R${i + 1}`, `"guest rule ${i + 1}: ${'please keep the garden gate shut '.repeat(9)}" (2026-11-20)`))
const lastLog = (how: string) => diag.compacts.filter(c => c.how === how).map(c => c.result).join(NL)
const NOTE_HEAD = '> Rulings ending in … are shortened here'

test('a new item keeps every mark its kind does not use as part of its words', () => {
  const kept = ['"never discount" (2026-11-24) (scope: the yearly plan only).', '"send the letter" (answered: by post).', '"doors at six" (reinstated)', '"tea at four" (passed over)', '"ship the poster" (2026-11-24) (done, PR #12).', '"ship the flyer" (done, 4f0d9a2)']
  for (const t of kept) expect([t, texts(guarded([], draft('## Rulings', `- [new] ${t}`)).newRows)]).toEqual([t, [t]])
  expect(texts(guarded([], draft('## Dropped', '- [new] "the late ferry" (done)')).newRows, 'D')).toEqual(['"the late ferry" (done)'])
  const mixed = guarded([row('R1', '"red cover"')], draft('## Rulings', '- [new] "blue cover" (scope: the paperback) (overlaps [R1])'))
  expect(itemsOf(mixed.newRows).get('R2')).toMatchObject({ text: '"blue cover" (scope: the paperback)', mark: 'overlaps R1' })
})

test('a plain done mark on a new ruling still closes it, and two new rulings that differ only in their scope are both kept', () => {
  const g = guarded([], draft('## Rulings', '- [new] "yes, send it" (done)'))
  expect(itemsOf(g.newRows).get('R1')).toMatchObject({ text: '"yes, send it"', status: 'done' })
  const two = guarded([], draft('## Rulings', '- [new] "never discount" (scope: the yearly plan)', '- [new] "never discount" (scope: the school plan)'))
  expect(texts(two.newRows)).toEqual(['"never discount" (scope: the yearly plan)', '"never discount" (scope: the school plan)'])
})

test('a saved ruling with a scope in its words reads back unchanged and can still be closed', async () => {
  const f = seeded([], '', [])
  f.files[PATH] = ''
  f.files[LEDGER] = ''
  const r = await save(f, draft('## Rulings', '- [new] "never discount" (scope: the yearly plan only).'))
  const again = await save(f, r.text, { at: AT + 60_000 })
  expect(rowsOf(f).length).toBe(1)
  expect(again.text).toContain('- [R1] "never discount" (scope: the yearly plan only).')
  await save(f, draft('## Rulings', '- [R1] (done)'), { at: AT + 120_000 })
  expect(itemsOf(rowsOf(f)).get('R1')!.status).toBe('done')
})

function damaged(isShort: boolean) {
  const rows = long(6)
  const f = seeded(rows, 'R6')
  if (isShort) f.files[PATH] = savedFile('R6', fitSave(shown(rows).join(NL), rows, 900, '1a2b3c4d').split(NL))
  f.files[LEDGER] = f.files[LEDGER]!.replace('{"id":"R1"', '{"id":"R1')
  return { f, rows }
}

test('a short line whose ledger row is damaged is never made a ruling of its own, and its line and note stay', async () => {
  const { f, rows } = damaged(true)
  const line = f.files[PATH]!.split(NL).find(l => l.startsWith('- [R1] '))!
  expect(line.endsWith(' …')).toBe(true)
  for (const text of [f.files[PATH]!, draft('## Rulings', '- [new] "tea at four"'), draft('## Rulings', '- [R1]', `- [new] ${line.slice(7)}`)]) {
    const h = saveHost({ ...f.files })
    const r = await save(h, text)
    expect(r.ok).toBe(true)
    expect(r.text.split(NL).filter(l => l.startsWith('- [R1]'))).toEqual([line])
    expect(r.text).toContain(NOTE_HEAD)
    expect(rowsOf(h).some(x => x.text.endsWith(' …'))).toBe(false)
    expect(r.fin!.log.join(NL)).toContain('R1')
    for (const x of rows.slice(1)) expect(r.text).toContain(`- [${x.id}] ${x.text}`)
  }
})

test('writing out a cut ruling in full gives it a new id and retires the cut line', async () => {
  const { f, rows } = damaged(true)
  const r = await save(f, draft('## Rulings', `- [R1] ${rows[0]!.text}`))
  expect(r.text).not.toContain('- [R1]')
  expect(texts(rowsOf(f))).toContain(rows[0]!.text)
  expect(r.text).not.toContain(NOTE_HEAD)
})

test('a ruling or dropped item with no readable ledger row is carried over when the draft leaves it out', async () => {
  const { f, rows } = damaged(false)
  const r = await save(f, draft('## Rulings', '- [new] "tea at four"'))
  expect(r.ok).toBe(true)
  expect(r.text).toContain(`- [R1] ${rows[0]!.text}`)
  expect(itemsOf(rowsOf(f)).has('R7')).toBe(true)
  const twice = await save(f, draft('## Intent', 'A calm party.'), { at: AT + 60_000 })
  expect(twice.text).toContain(`- [R1] ${rows[0]!.text}`)
  const whole = await save(f, twice.text, { at: AT + 120_000 })
  expect(whole.text.split(rows[0]!.text).length - 1).toBe(1)
  expect(texts(rowsOf(f))).toContain(rows[0]!.text)
  const drops = [row('D1', '"the late ferry"'), row('D2', '"the bus"')]
  const d = seeded(drops, 'D2')
  d.files[LEDGER] = d.files[LEDGER]!.replace('{"id":"D1"', '{"id":"D1')
  expect(restoreText(d.files[PATH]!, rowsOf(d))).toContain('- [D1] "the late ferry"')
  expect((await save(d, draft('## Intent', 'A calm party.'))).text).toContain('- [D1] "the late ferry"')
})

test('Continue and Share say so when a short line cannot be completed, even when the rest of the ledger reads', async () => {
  const { f } = damaged(true)
  const sent = await sentSave(f.$, PATH, f.files[PATH]!, 'named')
  expect(sent.isLedgerUnread).toBe(false)
  expect(sent.text).toContain('Warning: the ledger has no full words for R1')
  expect(sent.text).toContain(NOTE_HEAD)
  await loadExport(f.$, PATH)
  expect(exporting.text).toContain('> Rulings ending in … are shortened in this copy.')
  expect(exporting.text).not.toContain('ledger/1a2b3c4d.jsonl')
  exporting.text = null
})

test('Share with no readable ledger says its rulings are shortened, points to no file, and logs it', async () => {
  const { f } = damaged(true)
  delete f.files[LEDGER]
  await loadExport(f.$, PATH)
  const copy = buildExport(exporting.text!, startChoice()).text
  expect(copy).toContain('> Rulings ending in … are shortened in this copy.')
  expect(copy).not.toContain('.jsonl')
  expect(lastLog('share')).toContain('shortened')
  exporting.text = null
})

test('a line older than its ledger never looks edited by hand: a crash after the ledger write', async () => {
  const rows = [row('R1', '"red cover" (2026-11-20)'), row('R2', '"tea at three"'), row('L1', 'the printer needs a day'), row('Q1', 'which hall?')]
  const f = seeded(rows, 'R2 L1 Q1')
  crashAt.step = 'ledger'
  await save(f, draft('## Rulings', '- [new] "blue cover"', '- [R1] (superseded by [new])', '- [R2] (done)', '## Learned', '- [L1] the printer needs two days', '## Open questions', '- [Q1] (answered: the small one)')).catch(() => undefined)
  crashAt.step = null
  const ctx = await saveContext(f.$, PATH, f.files[PATH]!)
  for (const id of ['R1', 'R2', 'L1', 'Q1']) expect(prevSave(ctx).split('(Its unchanged')[0]).not.toContain(`[${id}]`)
  expect(ctx.active).toContain('"blue cover"')
})

test('a line older than its ledger never looks edited by hand: two chats on one ledger', async () => {
  const rows = [row('R1', '"no car"'), row('R2', '"a car on the coast"', { mark: 'overlaps R1' }), row('R3', '"red cover"'), row('Q1', '[conflict] overlap', { key: 'overlap:R2:R1' })]
  const f = seeded(rows, 'R3 Q1', ['## Rulings', '- [R1] "no car"', '- [R2] "a car on the coast" (overlaps [R1])', '- [R3] "red cover"', '- [R3x] odd', '', '## Open questions', '- [Q1] [conflict] overlap'])
  const other = `${FOLDER}/2026-11-24-9f9f9f9f.md`
  f.files[other] = f.files[PATH]!
  resetPendingForTest()
  await commitSave(f.$, other, draft('## Rulings', '- [new] "blue cover"', '- [R3] (superseded by [new])', '## Open questions', '- [Q1] (answered: newer wins)'), f.files[other]!, [], { at: AT, saveId: 'b', facts: {}, notes: '' })
  const left = withoutKnownItems(f.files[PATH]!, rowsOf(f))
  expect(left).not.toContain('- [R1]')
  expect(left).not.toContain('- [R2]')
  expect(left).not.toContain('- [R3] ')
  expect(left).not.toContain('- [Q1]')
  expect(withoutKnownItems(['## Rulings', '- [R3] "red cover, matt"'].join(NL), rowsOf(f))).toContain('red cover, matt')
})

test('the first Continue after a crash carries what the ledger has and the file lacks', async () => {
  const f = seeded([row('R1', '"doors open at six"'), row('R1', '"doors open at six"', { status: 'done' }), row('R2', '"red cover"')], 'R2', ['## Rulings', '- [R2] "red cover"', '', '## Where', 'the desk'])
  crashAt.step = 'ledger'
  await save(f, draft('## Rulings', '- [new] "blue cover, never red"', '- [R2] (superseded by [new])', '- [R1] (reinstated)', '## Open questions', '- [new] which hall?')).catch(() => undefined)
  crashAt.step = null
  const sent = (await sentSave(f.$, PATH, f.files[PATH]!, 'named')).text
  expect(sent).toContain(['## Also active in the ledger, not in this save yet', '- [R3] "blue cover, never red"', '- [R1] "doors open at six"', '- [Q1] which hall?'].join(NL))
  expect(sent).not.toContain('"red cover"')
})

test('Continue takes scope and overlap marks from the ledger, for whole and for short lines', () => {
  const wins = 'holds except where [R3] overlaps; [R3] wins there'
  const rows = long(3)
  const now = [...rows, { ...rows[0]!, scope: wins }, { ...rows[1]!, mark: 'overlaps R3' }, { ...rows[2]!, mark: 'overlaps R1' }, { ...rows[2]!, mark: undefined }]
  const body = ['## Rulings', `- [R1] ${shortLine(rows[0]!.text, 100)}`, `- [R2] ${rows[1]!.text}`, `- [R3] ${rows[2]!.text} (overlaps [R1])`]
  const sent = restoreText(savedFile('R3', body), now)
  expect(sent).toContain(`- [R1] ${rows[0]!.text} (scope: ${wins})`)
  expect(sent).toContain(`- [R2] ${rows[1]!.text} (overlaps [R3])`)
  expect(sent).toContain(`- [R3] ${rows[2]!.text}${NL}`)
})

test('rulings only the ledger holds can be shortened too, so they never make a save too long to carry', () => {
  const rows = long(420)
  const sent = restoreText(savedFile('R420', ['## Intent', 'A calm party.']), rows)
  expect(sent.length).toBeLessThanOrEqual(CAPS.restore_chars)
  for (const r of rows) expect(sent).toContain(`- [${r.id}] `)
  expect(sent).toContain(NOTE_HEAD)
})

test('an answer or a scope with round brackets inside is read whole, and a question never becomes its own answer', () => {
  const q = [row('Q1', 'which attachment?')]
  const answers = ['"The small hall (upstairs)", 2026-11-24', 'the small one (the red one (upstairs))', 'smile :)', 'a) tea b) coffee', 'by post (or by hand']
  for (const a of answers) {
    for (const line of [`- [Q1] (answered: ${a})`, `- [Q1] which attachment? (answered: ${a}).`]) {
      const it = itemsOf([...q, ...guarded(q, draft('## Open questions', line)).newRows]).get('Q1')!
      expect([line, it.text, it.status, it.mark]).toEqual([line, 'which attachment?', 'answered', `answered: ${a}`])
    }
  }
  for (const line of ['- [Q1] (answered: the small one) as agreed', '- [Q1] (passed over) for now', '- [Q1] which attachment? (answered: a) and then b']) {
    const g = guarded(q, draft('## Open questions', line))
    expect([line, itemsOf([...q, ...g.newRows]).get('Q1')!.text]).toEqual([line, 'which attachment?'])
    expect(g.log.join(NL)).toContain('Q1')
  }
  const scoped = [row('R1', '"no car"', { scope: 'the old town (north side)' })]
  expect(guarded(scoped, draft('## Rulings', '- [R1] "no car" (scope: the old town (north side)) (done)')).changed).toEqual(['R1 done'])
})

test('a question that already holds only an answer is not closed by saving the file again', () => {
  const rows = [row('Q1', '(answered: "the small hall (upstairs)")')]
  expect(guarded(rows, draft('## Open questions', '- [Q1] (answered: "the small hall (upstairs)")')).newRows).toEqual([])
})

test('Rules that shrink in a draft with nothing after them are logged, never refused', () => {
  const run = (...after: string[]) => guard({ draft: draft('## Rules', '- Short words.', ...after), rows: [], metaIds: { R: 0, D: 0, L: 0, Q: 0 }, saveId: 'n', session: 's', day: 'd', updated: 'u', by: 'person', personMessages: 40, prevRules: ['- Short words.', '- Ask first.'] })
  expect(run().log.join(NL)).toContain('the reply may have been cut')
  expect(run().sections.find(s => s.head === 'Rules')!.lines).toEqual(['- Short words.'])
  expect(run('', '## Where', 'the desk').log).toEqual([])
})

test('a draft may use 20,000 output tokens', () => {
  expect(CAPS.draft_tokens).toBe(20_000)
})

test('words typed after a short line stay, and the full words come back before them', () => {
  const rows = [...long(3), row('R4', `"walk in slowly"${NL}  by the river gate`)]
  const s = (n: number) => shortLine(rows[n]!.text, 60)
  const body = ['## Rulings', `${NOTE_HEAD} and still hold.`, `- [R1] ${s(0)} (done)`, `- [R2] ${s(1)} but not on Fridays`, `- [R3] ${s(2)}`, `- [R4] ${s(3)}, please`].join(NL)
  expect(fullWords(body, rows)).toBe(['## Rulings', `- [R1] ${rows[0]!.text} (done)`, `- [R2] ${rows[1]!.text} but not on Fridays`, `- [R3] ${rows[2]!.text}`, `- [R4] ${rows[3]!.text}, please`].join(NL))
  const reworded = body.replace('"guest rule 2: please', '"guest rule 2: kindly')
  expect(fullWords(reworded, rows)).toContain(NOTE_HEAD)
})

test('a hand edit that ends in an ellipsis is a hand edit, not a short line', () => {
  const rows = [row('R1', '"keep visitor logs for a year"')]
  const body = ['## Rulings', '- [R1] "keep visitor logs …'].join(NL)
  expect(withoutKnownItems(body, rows)).toBe(body)
  expect(fullWords(body, rows)).toBe(body)
  expect(guarded(rows, draft('## Rulings', '- [R1] "keep visitor logs … (done)')).changed).toEqual([])
  const big = long(1)
  expect(guarded(big, draft('## Rulings', `- [R1] ${shortLine(big[0]!.text, 100)} (done)`)).changed).toEqual(['R1 done'])
})

test('done is refused on a ruling the same draft overlaps, in either order', () => {
  const lines = ['- [R1] (done)', '- [new] "the lighting van may stop" (overlaps [R1])']
  for (const l of [lines, [...lines].reverse()]) {
    const g = guarded([row('R1', '"no cars in the square"')], draft('## Rulings', ...l))
    expect(itemsOf([row('R1', '"no cars in the square"'), ...g.newRows]).get('R1')!.status).toBe('active')
    expect(g.log).toContain('(done) on R1 not applied: R2 still names it')
    expect(g.newRows.some(r => r.key === 'overlap:R2:R1')).toBe(true)
  }
})

test('notes are sent once, and measured once', async () => {
  const rows = [row('R1', '"tea at four"')]
  const note = `- 2026-11-23 10:00: ${'call the hall '.repeat(4_000)}`
  const f = seeded(rows, 'R1', [...shown(rows), '## Notes', note, ''])
  f.files[PATH.replace(/\.md$/, '.notes.md')] = note
  for (const kind of ['named', 'hop', 'compact', 'reprime'] as const) {
    const sent = await sentSave(f.$, PATH, f.files[PATH]!, kind)
    expect([kind, sent.isTooLong, sent.text.split('2026-11-23 10:00').length - 1]).toEqual([kind, false, 1])
    expect(sent.text).toContain("Notes are the person's own words")
  }
  delete f.files[PATH.replace(/\.md$/, '.notes.md')]
  expect((await sentSave(f.$, PATH, f.files[PATH]!, 'named')).text).toContain('call the hall')
})

test('the last messages keep the newest whole under one total limit and say what was left out', async () => {
  const f = saveHost({ [PATH]: 'x' })
  const msgs = Array.from({ length: 10 }, (_, i) => ({ role: 'user', text: `message ${i + 1} ${'words '.repeat(5_000)}end ${i + 1}.` }))
  Object.assign(f.$, { session: { messages: async () => msgs } })
  const tail = f.files[(await saveTail(f.$, PATH))!]!
  expect(tail.length).toBeLessThan(CAPS.restore_chars - 500)
  expect(tail).toContain('# Last 3 messages')
  expect(tail).toContain('[7 older messages left out')
  for (const n of [8, 9, 10]) expect(tail).toContain(msgs[n - 1]!.text)
  expect(tail).not.toContain('message 7 ')
  Object.assign(f.$, { session: { messages: async () => [{ role: 'user', text: 'short' }, { role: 'user', text: `start ${'words '.repeat(40_000)}` }] } })
  const one = f.files[(await saveTail(f.$, PATH))!]!
  expect(one.length).toBeLessThan(CAPS.restore_chars - 500)
  expect(one).toContain('start words')
  expect(one).toContain('more characters not kept]')
})

test('a new session checks the size again when it lands: a note added since is counted, and nothing is attached', async () => {
  const rows = [row('R1', '"tea at four"')]
  const f = seeded(rows, 'R1')
  const said: string[] = []
  const state = new Map<string, unknown>()
  Object.assign(f.$, {
    state: { get: async (r: any) => ({ value: state.get(r.key), version: 0 }), set: async (r: any, v: unknown) => (state.set(r.key, v), { isSet: true, version: 1 }) },
    session: { id: async () => '9f9f9f9f-0', root: async () => 'D:/work/book', turns: async () => 0, messages: async () => [] },
    ui: { toast: (t: string) => void said.push(t), status: async () => undefined, invalidate: async () => undefined },
  })
  const arm = () => (f.store['hop-new'] = { path: PATH, armedAt: Date.now(), root: 'D:/work/book', mode: 'new', nonce: 'n', from: 'other', text: f.files[PATH] })
  arm()
  f.files[PATH.replace(/\.md$/, '.notes.md')] = `- 2026-11-23 10:00: ${'call the hall '.repeat(9_000)}`
  expect(await newSessionLand(f.$, newSessionPrompt(PATH))).toBe('declined')
  expect(said.join(NL)).toContain('too large to carry whole')
})

test('a still-holds answer survives a settled overlap and a ledger fold', () => {
  const rows = [row('R1', '"the hall is booked" (done).'), row('R1', '"the hall is booked" (done).', { mark: 'kept' }), row('R2', '"a tent outside"', { mark: 'overlaps R1' }), row('Q1', '[conflict] overlap', { key: 'overlap:R2:R1' })]
  const g = guarded(rows, draft('## Open questions', '- [Q1] (answered: newer wins)'))
  const all = [...rows, ...g.newRows]
  expect(itemsOf(all).get('R1')!.scope).toContain('[R2] wins there')
  expect(doneToAsk(all)).toEqual([])
  expect(doneToAsk(foldRows(all))).toEqual([])
  const flat = [row('R1', '"x" (done).'), row('R1', '"x" (done).', { mark: 'kept' }), row('R1', '"x" (done).', { updated: 'later' })]
  expect(doneToAsk(foldRows(flat))).toEqual([])
})

test('a key near the cut of a closed line is hidden before the line is cut', () => {
  const text = `"${'use the test key '.repeat(5)} sk-A1b2A1b2A1b2A1b2A1b2A1b2"`
  const lines = closedLately([row('R1', text), row('R1', text, { status: 'done', updated: '2026-11-24T04:00:00+02:00' })], Date.parse('2026-11-24T05:00:00+02:00'))
  expect(lines.length).toBe(1)
  expect(lines[0]).not.toContain('sk-')
})

test('the Archive keeps the note of a done mark, also when the first save crashed', async () => {
  const f = seeded([row('R1', '"merge it"'), row('R2', '"ship it" (done).')], 'R2')
  crashAt.step = 'ledger'
  await save(f, draft('## Rulings', '- [R1] (done, PR #24).', '- [R2] (done, 4f0d9a2)')).catch(() => undefined)
  crashAt.step = null
  await save(f, draft('## Intent', 'A calm party.'), { at: AT + 60_000 })
  expect(JSON.stringify(f.store[ARCHIVE_PENDING_KEY])).toContain('- [R1] \\"merge it\\" (done, PR #24) (archived')
  const g = guarded([row('R1', '"merge it"'), row('R2', '"ship it" (done).'), row('R3', '"go"')], draft('## Rulings', '- [R1] (done, PR #24)', '- [R2] (done, 4f0d9a2)', '- [R3] (done)'))
  expect(g.archived).toEqual(['- [R1] "merge it" (done, PR #24) (archived 2026-11-24)', '- [R2] "ship it" (done). (done, 4f0d9a2) (archived 2026-11-24)', '- [R3] "go" (done) (archived 2026-11-24)'])
})

test('an answer that was not used, and a done mark not at the end of its line, are logged once', () => {
  const rows = [row('R1', '"book the hall" (done).'), row('R2', '"order chairs" (done).'), row('R3', '"tea at four"')]
  const g = guarded(rows, draft('## Rulings', '- [R1] (still holds)', '- [R2] keep', '- [R3] (done) sent on Tuesday'), ['R1', 'R2'])
  expect(g.newRows).toEqual([])
  expect(g.log).toContain('answer not used: R1 R2')
  expect(g.log).toContain('(done) on R3 not read: it is not at the end of its line')
  expect(guarded(rows, draft('## Rulings', '- [R1]', '- [R2] (done)'), ['R1', 'R2']).log).toEqual(['restored from the ledger: R3 R1'])
})

test('the request says what done means here, asks for bullets only and for answers without brackets', () => {
  expect(askDoneBlock(['R1'])).toContain('"- [R12]" alone when it still holds. Here "done" often means only "built". A line that says how something must look, read, behave or be arranged, that rules something out, or that started something still running, still holds: keep it. Close requests, approvals, commits, runs and pauses that are over. One you do not answer stays open.')
  expect(DRAFT_SPEC).toContain('(answered: <answer>, with no round brackets inside)')
  expect(DRAFT_SPEC).toContain('only bullets, no closing remark')
})

test('a ruling that holds a code fence is never shortened', () => {
  const rows = [row('R1', `\`\`\`yaml${NL}  ${'gate: shut, '.repeat(30)}always${NL}  \`\`\``), ...long(3).map(r => ({ ...r, id: `R${Number(r.id.slice(1)) + 1}` })), row('D1', '"the ferry"')]
  const out = fitSave(shown(rows).join(NL), rows, 300, '1a2b3c4d')
  expect(out).toContain(`- [R1] ${rows[0]!.text}`)
  expect(out).toContain(' …')
})

test('in a second pass, (superseded by [new]) above its ruling finds the one the first pass made', async () => {
  const f = seeded([row('R1', '"tea at three"')], 'R1')
  await save(f, draft('## Rulings', '- [new] "tea at four"'))
  await save(f, draft('## Rulings', '- [R1] (superseded by [new])', '- [new] "tea at four"'))
  expect(itemsOf(rowsOf(f)).get('R1')).toMatchObject({ status: 'superseded', target: 'R2' })
})

test('new wording and a split keep every word of the answer', () => {
  expect(answerWords('new wording: Send "draft" only after approval (EU only)')).toBe('Send "draft" only after approval (EU only)')
  expect(answerWords('new wording: "Saves stay local unless shared".')).toBe('Saves stay local unless shared')
  expect(answerWords('"new wording: walk everywhere"')).toBe('walk everywhere')
  expect(answerWords('new wording "walk everywhere"')).toBe('walk everywhere')
  expect(answerWords('new wording: "No car" and "no bus"')).toBe('"No car" and "no bus"')
  expect(answerWords('both hold, split scope: "car" days are Fridays (spring)')).toBe('"car" days are Fridays (spring)')
})

test('Settle with new wording stores the whole wording, brackets and all', async () => {
  for (const [words, want] of [['Send "draft" only after approval (EU only)', ''], ['a) tea b) coffee', ''], [`one rule${NL}for all (both)`, 'one rule for all (both)']] as const) {
    const rows = [row('R1', '"no car"'), row('R2', '"a car on the coast"', { mark: 'overlaps R1' }), row('Q1', `[conflict] R2 and R1 overlap${NL}  asked twice`, { key: 'overlap:R2:R1' })]
    const f = seeded(rows, 'R2 Q1')
    resetPendingForTest()
    expect(await recordAnswer(f.$, PATH, 'Q1', answerFor('reword', words))).toEqual({ outcome: 'recorded' })
    const items = itemsOf(rowsOf(f))
    expect(items.get('R3')!.text).toBe(want || words)
    expect(items.get('R1')).toMatchObject({ status: 'superseded', target: 'R3' })
    expect(items.get('R2')).toMatchObject({ status: 'superseded', target: 'R3' })
  }
})

test('a split scope with brackets is stored, shown and read back without a new item', async () => {
  for (const words of ['cars only on Sundays (spring)', 'only :) on Sundays']) {
    const rows = [row('R1', '"no car"'), row('R2', '"a car on the coast"', { mark: 'overlaps R1' }), row('Q1', '[conflict] R2 and R1 overlap', { key: 'overlap:R2:R1' })]
    const f = seeded(rows, 'R2 Q1')
    resetPendingForTest()
    await recordAnswer(f.$, PATH, 'Q1', answerFor('split', words))
    const n = rowsOf(f).length
    expect(itemsOf(rowsOf(f)).get('R2')!.scope).toContain('on Sundays')
    const r = await save(f, f.files[PATH]!, { at: AT + 60_000 })
    expect(rowsOf(f).length).toBe(n)
    expect(r.fin!.log.join(NL)).not.toContain('not applied')
  }
})

test('Bring back lifts a dropped item of several lines, and says so only when it was lifted', async () => {
  resetPendingForTest()
  const rows = [row('R1', '"keep"'), row('D1', `"use the ferry"${NL}  only on weekdays`), row('D2', '"the bus"')]
  const f = seeded(rows, 'R1 D2')
  expect(await bringBack(f.$, PATH, droppedItemOf('- [D1] "use the ferry"')!)).toBe(null)
  const items = itemsOf(rowsOf(f))
  expect(items.get('D1')).toMatchObject({ status: 'lifted', target: 'R2' })
  expect(items.get('R2')!.text).toBe('"use the ferry" only on weekdays (brought back from D1)')
  expect([...items.keys()].filter(k => k[0] !== 'R')).toEqual(['D1', 'D2'])
  const g = seeded(rows, 'R1 D2')
  g.files[LEDGER] = g.files[LEDGER]!.replace('{"id":"D1"', '{"id":"D1')
  const before = { ...g.files }
  expect(await bringBack(g.$, PATH, droppedItemOf('- [D1] "use the ferry"')!)).toBe('missing')
  expect(g.files).toEqual(before)
})

test('rulings that differ only by a sign or a symbol are both kept, and the person is asked once', async () => {
  const f = seeded([row('R1', '"margin +5%"')], 'R1')
  const text = draft('## Rulings', '- [new] "margin -5%"', '- [new] "warn if pH < 5"', '- [new] "warn if pH > 5"', '- [new] "WARN if  pH > 5"')
  await save(f, text)
  expect(texts(rowsOf(f))).toEqual(['"margin +5%"', '"margin -5%"', '"warn if pH < 5"', '"warn if pH > 5"'])
  expect(texts(rowsOf(f), 'Q').length).toBe(2)
  const n = rowsOf(f).length
  const again = await save(f, f.files[PATH]!, { at: AT + 60_000 })
  expect(again.ok).toBe(true)
  expect(rowsOf(f).length).toBe(n)
  await save(f, text)
  expect(texts(rowsOf(f)).length).toBe(4)
})

test('a replaced ruling that differs only by a sign asks nothing', () => {
  const rows = [row('R1', '"margin +5%"')]
  const g = guarded(rows, draft('## Rulings', '- [new] "margin -5%"', '- [R1] (superseded by [new])'))
  expect(g.changed).toEqual(['R1 superseded by R2'])
  expect(texts(g.newRows, 'Q')).toEqual([])
})

test('a sign changed by hand on a known ruling is kept as a new ruling, not dropped', () => {
  const g = guarded([row('R1', '"margin +5%"')], draft('## Rulings', '- [R1] "margin -5%"'))
  expect(texts(g.newRows)).toEqual(['"margin -5%"'])
  const limited = guarded([row('R1', '"never discount"')], draft('## Rulings', '- [R1] "never discount books" (scope: the yearly plan)'))
  expect(texts(limited.newRows)).toEqual(['"never discount books" (scope: the yearly plan)'])
})

test('a localized settle choice keeps the first letter of the words after it', () => {
  const c = CHOICES.find(x => x.id === 'reword')!
  const was = Object.getOwnPropertyDescriptor(c, 'label')!
  Object.defineProperty(c, 'label', { value: 'Formulare nouă', configurable: true })
  try {
    for (const typed of ['First come, first served', ': First come, first served', '：First come, first served']) expect(parseSettleArgs(`Q3 Formulare nouă ${typed}`)).toEqual({ qid: 'Q3', answer: 'new wording: First come, first served' })
  } finally {
    Object.defineProperty(c, 'label', was)
  }
})

test('the ledger text a save writes is what a later save reads', () => {
  const rows = [row('R1', '"tea at four" (scope: spring (late))')]
  expect(guarded(rows, draft('## Rulings', '- [R1] "tea at four" (scope: spring (late))')).newRows).toEqual([])
  expect(serializeRows(rows)).toContain('spring (late)')
})
