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
import { activeBlock, assembleBody, checkSave, doneToAsk, entriesOf, fitSave, fullWords, guard, isActive, itemsOf, parseBody, RESTORE_MAX, restoreText, serializeRows, shortLine, withoutKnownItems, type Row } from '../hooks/ledger'
import { exporting } from '../hooks/export'
import { loadExport } from '../hooks/export-load'
import { CAPS } from '../hooks/protocol'
import { coldBank, draftContext } from '../hooks/save'
import { sentSave } from '../hooks/sent'
import { S } from '../hooks/shared'
import { recoverSave, saveContext, splitFrontmatter, stagedPathOf, stagedText } from '../hooks/vault'
import { draft, LEDGER, NL, PATH, row, rowsOf, save, savedFile, saveHost, seeded, shown } from './fixtures/save-host'

const long = (n: number, from = 1) => Array.from({ length: n }, (_, i) => row(`R${i + from}`, i % 7 === 3 ? `"stand ${i + from} faces the river" (2026-11-20)${NL}  and keeps "a clear path ${'to the gate '.repeat(12)}" all day` : `"guest rule ${i + from}: ${'please keep the garden gate shut '.repeat(9)}" (2026-11-20)`))
const shortLines = (text: string) => text.split(NL).filter(l => /^- \[R\d+\] .* …$/.test(l))
const NOTE = '> Rulings ending in … are shortened here and still hold. Their full words are in ledger/1a2b3c4d.jsonl; read them there before acting on one.'

test('a small save with nothing marked done is written and sent exactly as version 1.1.0 did', () => {
  const at = (id: string, text: string) => row(id, text, { date: '2026-11-20', updated: '2026-11-20T04:00:00+02:00' })
  const rows = [at('R1', '"letters stay under one page" (2026-11-18)'), at('R2', '"tea at three" (2026-11-19)'), at('R3', `"coperta rămâne albastră" (2026-11-20)${NL}  also on the paperback`), at('D1', '"the late ferry" (2026-11-18)'), at('L1', '2026-11-19: the printer needs a day per batch.'), at('Q1', '[decide] Which hall for the launch?')]
  const text = ['# The book launch', '> **Now:** chapter two is with the editor.', '', '## Intent', 'Finish the book by spring.', '', '## State', '- Done: chapter one.', '', '## Rulings', '- [new] "tea at four" (2026-11-24)', '- [R2] "tea at three" (2026-11-19) (superseded by [new])', '- [R1]', '', '## Learned', '- [L1] 2026-11-19: the printer needs two days per batch.', '', '## Where', '| place | what |', '|---|---|', '| desk | the proofs |'].join(NL)
  const g = guard({ draft: text, rows, metaIds: { R: 3, D: 1, L: 1, Q: 1 }, saveId: 'now', session: '1a2b3c4d', day: '2026-11-24', updated: '2026-11-24T04:10:00+02:00', by: 'person', personMessages: 40, prevRules: ['- Short words, because readers skim.'] })
  const body = assembleBody({ title: 'The book launch', id8: '1a2b3c4d', savedLocal: '2026-11-24 04:10', saveN: 4, facts: { folder: 'D:/work/book', messages: 40, tests: 'spelling passed at 04:00' }, mapName: 'book-savepoints-map', archiveCount: 1, guarded: g, notes: '- 2026-11-23 10:00: call the hall.' })
  const top = ['# The book launch', '`Session 1a2b3c4d · saved 2026-11-24 04:10 · save 4 · 40 messages · D:/work/book`', 'Session: [[session-1a2b3c4d]] · Map: [[book-savepoints-map]] · Timeline: [[session-1a2b3c4d#Timeline]] · Archive: 1', 'Reading: ids are stable; marks decide status; Dropped stays dropped; Archive is history.', '', '> **Now:** chapter two is with the editor.', '', '## Facts', '- Last check: spelling passed at 04:00', '', '## Intent', 'Finish the book by spring.', '', '## State', '- Done: chapter one.', '', '## Rulings', '- [R4] "tea at four" (2026-11-24)', '- [R1] "letters stay under one page" (2026-11-18)', '- [R3] "coperta rămâne albastră" (2026-11-20)', '  also on the paperback', '']
  const dropped = ['## Dropped', '- [D1] "the late ferry" (2026-11-18)', '']
  const end = ['## Rules', '- Short words, because readers skim.', '', '## Learned', '- [L1] 2026-11-19: the printer needs two days per batch.', '', '## Open questions', '- [Q1] [decide] Which hall for the launch?', '', '## Where', '| place | what |', '|---|---|', '| desk | the proofs |', '', '## Changed since last save', '- R2 superseded by R4', '- Rules carried forward from the previous save', '', '## Notes', '- 2026-11-23 10:00: call the hall.', '']
  expect(body).toBe([...top, ...dropped, ...end].join(NL))
  expect(fitSave(body, [...rows, ...g.newRows], CAPS.save_chars, '1a2b3c4d')).toBe(body)
  const sent = restoreText(body, [...rows, ...g.newRows], { now: Date.parse('2026-11-24T05:00:00+02:00') })
  expect(sent.slice(sent.indexOf('# The book launch'))).toBe([...top, ...end.slice(0, -1), '', '## Dropped (in full, from the ledger)', '- [D1] "the late ferry" (2026-11-18)', ''].join(NL))
})

test('a short line is an exact start of the first line of the ruling, whole characters only', () => {
  expect(shortLine('"tea at four"', 60)).toBe('"tea at four"')
  expect(shortLine(`"tea at four"${NL}  in the garden`, 60)).toBe('"tea at four" …')
  for (const text of [...long(20).map(r => r.text), `"${'話'.repeat(59)}😀${'話'.repeat(40)}"`, '„Coperta rămâne albastră, chiar și pentru ediția de buzunar pe care o tipărim la primăvară” (2026-11-20)']) {
    for (const width of [160, 100, 60]) {
      const s = shortLine(text, width)
      if (s === text) continue
      expect(s.endsWith(' …')).toBe(true)
      expect(text.startsWith(s.slice(0, -2))).toBe(true)
      expect(s.length).toBeLessThanOrEqual(width + 2)
      expect(/[\uD800-\uDBFF] …$/.test(s)).toBe(false)
    }
  }
})

test('a save shows short lines only when the finished file, Facts and Notes included, would pass 80,000 characters', async () => {
  const rows = long(225)
  const under = await save(seeded(rows, 'R225', []), draft('## Intent', 'A calm garden party.'))
  expect(under.text.length).toBeGreaterThan(70_000)
  expect(under.text.length).toBeLessThanOrEqual(80_000)
  expect(shortLines(under.text)).toEqual([])
  const room = 80_000 - under.text.length
  const facts = { touched: Array.from({ length: 8 }, (_, i) => `garden/plan-${i}.md`) }
  const f = seeded(rows, 'R225', [])
  const over = await save(f, draft('## Intent', 'A calm garden party.'), { facts, notes: `- ${'bring chairs '.repeat(Math.ceil(room / 13))}` })
  expect(over.ok).toBe(true)
  expect(over.text.length).toBeLessThanOrEqual(80_000)
  const cut = shortLines(over.text)
  expect(cut.length).toBeGreaterThan(0)
  expect(cut.length).toBeLessThan(10)
  expect(cut.map(l => /^- \[(R\d+)\]/.exec(l)![1]).sort()).toEqual(Array.from({ length: cut.length }, (_, i) => `R${i + 1}`).sort())
  expect(over.text.split(NL).filter(l => l === NOTE).length).toBe(1)
  expect(over.text).toContain(`## Rulings${NL}${NOTE}${NL}- [R225]`)
  expect(over.text).toContain('garden/plan-7.md')
  expect(rowsOf(f).length).toBe(225)
})

const plain = (rows: readonly Row[]) => savedFile(`R${rows.length}`, shown(rows))

test('rulings with a scope or an overlap, or named in another section, stay whole', () => {
  const rows = [...long(40), row('Q1', 'does R2 still hold for the evening?')]
  rows[0] = { ...rows[0]!, scope: 'the spring party only' }
  rows[2] = { ...rows[2]!, mark: 'overlaps R5' }
  const body = shown(rows).map(l => l.startsWith('- [R1] ') ? `${l} (scope: the spring party only)` : l.startsWith('- [R3] ') ? `${l} (overlaps [R5])` : l).join(NL)
  const out = fitSave(body, rows, 5_000, '1a2b3c4d')
  expect(shortLines(out).map(l => /R\d+/.exec(l)![0]).length).toBe(36)
  for (const id of ['R1', 'R2', 'R3', 'R5']) expect(out).toContain(`- [${id}] ${rows[Number(id.slice(1)) - 1]!.text}`)
  expect(checkSave(out, rows, { R: 40, D: 0, L: 0, Q: 1 })).toEqual([])
})

test('a save with short lines reads back as the same rulings: nothing is minted, closed or reworded', () => {
  const rows = long(60)
  const out = fitSave(shown(rows).join(NL), rows, 5_000, '1a2b3c4d')
  expect(shortLines(out).length).toBe(60)
  const g = guard({ draft: out, rows, metaIds: { R: 60, D: 0, L: 0, Q: 0 }, saveId: 'n', session: 'x', day: 'd', updated: 'u', by: 'person', personMessages: 40 })
  expect(g.newRows).toEqual([])
  expect(g.sections[0]!.lines).toEqual(rows.map(r => `- [${r.id}] ${r.text}`))
  expect(fullWords(out, rows)).toBe(shown(rows).join(NL))
})

test('a ruling that ends a line with an ellipsis of its own is never taken for a short line', () => {
  const rows = [row('R1', `"wait at the gate …${NL}  then walk in" (2026-11-20)`), row('R2', '"and then …')]
  const body = shown(rows).join(NL)
  expect(fullWords(body, rows)).toBe(body)
  expect(withoutKnownItems(body, rows).trim()).toBe('')
})

test('a line typed between a ruling and its nested lines keeps the ruling in the draft prompt', () => {
  const rows = [row('R1', `"walk in slowly" (2026-11-20)${NL}  - by the river gate`)]
  for (const typed of ['> ask the neighbours', '| ask | the neighbours |']) {
    const body = ['## Rulings', '- [R1] "walk in slowly" (2026-11-20)', typed, '  - by the river gate'].join(NL)
    expect(withoutKnownItems(body, rows)).toBe(body)
  }
})

test('continuing sends the full words of every short line, and drops the line that explains them', () => {
  const rows = long(100)
  const text = `${plain([]).trimEnd()}${NL}${fitSave(shown(rows).join(NL), rows, 5_000, '1a2b3c4d')}`
  const sent = restoreText(text, rows)
  for (const r of rows) expect(sent).toContain(`- [${r.id}] ${r.text}`)
  expect(shortLines(sent)).toEqual([])
  expect(sent).not.toContain('are shortened here')
})

test('over the limit Dropped goes to one line first, then the oldest rulings; every item keeps a line and nothing is cut', () => {
  const dropped = Array.from({ length: 200 }, (_, i) => row(`D${i + 1}`, `"idea ${i + 1} ${'was too loud '.repeat(12)}" (2026-11-20)`))
  const rows = [...long(300), ...dropped, row('Q1', 'which hall?')]
  const sent = restoreText(savedFile('R300 D200 Q1', [...shown(rows), '## Where', '| the very last line | here |']), rows)
  expect(sent.length).toBeLessThanOrEqual(RESTORE_MAX)
  expect(sent).toContain('## Dropped (one line each; the ledger holds them in full)')
  expect(sent).toContain('| the very last line | here |')
  expect(sent).toContain(NOTE)
  for (const r of rows) expect(sent).toContain(`- [${r.id}] `)
  const cut = shortLines(sent).map(l => Number(/R(\d+)/.exec(l)![1]))
  expect(cut.length).toBeGreaterThan(0)
  expect(Math.max(...cut)).toBe(cut.length)
  const some = restoreText(savedFile('R250 D200', shown([...long(250), ...dropped])), [...long(250), ...dropped])
  expect(some.length).toBeLessThanOrEqual(RESTORE_MAX)
  expect(shortLines(some)).toEqual([])
})

test('text too long to shorten is sent whole with a warning at its top, never cut', () => {
  const sent = restoreText(savedFile('', ['## State', `- Done: ${'a long day. '.repeat(10_000)}`, '', '## Where', 'the very last line']), [])
  expect(sent.length).toBeGreaterThan(RESTORE_MAX)
  expect(sent.split(NL)[1]).toContain('its end may not reach you')
  expect(sent).toContain('the very last line')
})

test('a closed ruling an active scope still names is sent with its words', () => {
  const rows = [row('R1', '"no cars in the old town" (2026-11-20)', { scope: 'holds except where [R2] overlaps; [R2] wins there' }), row('R2', '"one van may bring the stage" (2026-11-21)'), row('R2', '"one van may bring the stage" (2026-11-21)', { status: 'done' })]
  const sent = restoreText(savedFile('R2', ['## Rulings', `- [R1] ${rows[0]!.text} (scope: ${rows[0]!.scope})`]), rows)
  expect(sent).toContain(['## Closed rulings a scope above still names', '- [R2] "one van may bring the stage" (2026-11-21) (done; named by R1)'].join(NL))
})

test('when the ledger cannot be read, the restore warns that rulings ending in an ellipsis are missing words', async () => {
  const rows = long(100)
  const text = `${plain([]).trimEnd()}${NL}${fitSave(shown(rows).join(NL), rows, 5_000, '1a2b3c4d')}`
  const f = saveHost({ [PATH]: text })
  const sent = await sentSave(f.$, PATH, text, 'named')
  expect(sent.isLedgerUnread).toBe(true)
  expect(sent.text).toContain('rulings ending in … are missing the rest of their words')
  expect(sent.text).toContain(NOTE)
})

test('the size measured is the text that is sent: notes and the lead line count, the file size does not', async () => {
  const rows = long(290)
  const text = plain(rows)
  expect(text.length).toBeGreaterThan(90_000)
  const f = seeded(rows, 'R290', shown(rows))
  const sent = await sentSave(f.$, PATH, text, 'hop')
  expect(sent.isTooLong).toBe(false)
  expect(sent.text.length).toBeLessThanOrEqual(RESTORE_MAX)
  const notes = PATH.replace(/\.md$/, '.notes.md')
  f.files[notes] = `- 2026-11-23 10:00: ${'call the hall '.repeat(3_000)}the last word of the note`
  const noted = await sentSave(f.$, PATH, text, 'hop')
  expect(noted.isTooLong).toBe(false)
  expect(noted.text.length).toBeLessThanOrEqual(RESTORE_MAX)
  expect(noted.text).toContain('the last word of the note')
  for (const r of rows) expect(noted.text).toContain(`- [${r.id}] `)
  f.files[notes] = `- 2026-11-23 10:00: ${'call the hall '.repeat(9_000)}`
  expect((await sentSave(f.$, PATH, text, 'hop')).isTooLong).toBe(true)
})

test('Share puts the full words of short rulings and dropped stubs back from the ledger', async () => {
  const dropped = Array.from({ length: 34 }, (_, i) => row(`D${i + 1}`, `"idea ${i + 1} ${'was too loud '.repeat(12)}" (2026-11-20)`))
  const rows = [...long(280), ...dropped]
  const f = seeded(rows, 'R280 D34', [])
  const r = await save(f, draft('## Intent', 'A calm garden party.'))
  expect(shortLines(r.text).length).toBeGreaterThan(0)
  await loadExport(f.$, PATH)
  for (const x of rows) expect(exporting.text).toContain(`- [${x.id}] ${x.text}`)
  expect(exporting.text).not.toContain('are shortened here')
  exporting.text = null
})

test('the draft prompt holds each item once and keeps every line added or edited by hand', async () => {
  const rows = [...long(6), row('R7', '"doors open at six" (2026-11-20)'), row('D1', '"the late ferry" (2026-11-20)'), row('L1', 'the printer needs a day'), row('Q1', 'which hall?')]
  const body = [
    '## Intent', 'A calm garden party.', '', '## Rulings', NOTE, 'A plain line typed here.',
    ...rows.slice(0, 5).map(r => `- [${r.id}] ${r.text}`), `- [R6] ${shortLine(rows[5]!.text, 60)}`, '- [R7] "doors open at seven" (2026-11-20)', '- "the band stops at ten", added by hand', '',
    '## Dropped', '- [D1] "the late ferry" (2026-11-20)', '', '## Learned', '- [L1] the printer needs a day', '  and a spare cartridge', '', '## Open questions', '- [Q1]', '', '## Where', '- [R1] is on the notice board', '| desk | the map |', '',
  ]
  const f = seeded(rows, 'R7 D1 L1 Q1', body)
  const ctx = await saveContext(f.$, PATH, f.files[PATH]!)
  expect(ctx.promptPrev).toContain(['## Intent', 'A calm garden party.', '', '## Rulings', 'A plain line typed here.', '- [R7] "doors open at seven" (2026-11-20)', '- "the band stops at ten", added by hand', '', '## Learned', '- [L1] the printer needs a day', '  and a spare cartridge', '', '## Where', '- [R1] is on the notice board', '| desk | the map |'].join(NL))
  expect(ctx.promptPrev).not.toContain('## Dropped')
  const prompt = draftContext(ctx, [])
  for (const r of rows) expect(prompt.split(`] ${r.text}`).length - 1).toBe(r.id === 'L1' ? 2 : 1)
  expect(prompt).toContain('added or edited in the file by hand')
})

test('items a save shows as they are in the ledger never look edited, whatever their marks and nested lines', () => {
  const rows = [...long(8), row('R9', '"no car" (2026-11-20) (done).', { scope: 'the old town', mark: 'kept' }), row('R10', '"a van" (2026-11-20)', { mark: 'overlaps R9' }), ...Array.from({ length: 34 }, (_, i) => row(`D${i + 1}`, `"idea ${i + 1}, ${'too loud '.repeat(10)}"`))]
  const g = guard({ draft: '# T', rows, metaIds: { R: 0, D: 0, L: 0, Q: 0 }, saveId: 'n', session: 'x', day: 'd', updated: 'u', by: 'person', personMessages: 40 })
  const text = g.sections.flatMap(s => [`## ${s.head}`, ...s.lines, '']).join(NL)
  expect(withoutKnownItems(text, rows).trim()).toBe('')
  expect(parseBody(text).sections.flatMap(s => entriesOf(s.lines)).length).toBe(rows.length)
  expect(activeBlock(rows).split(NL).filter(l => /^- \[/.test(l)).length).toBe(rows.length)
})

const MODEL_BODY = ['# The garden party', '', '## Intent', 'A calm garden party.', '', '## State', `- Done: ${'the invitations. '.repeat(20)}`, '', '## Rulings', '- [R1]', ''].join(NL)
function modelHost(usage: Record<string, number>) {
  const f = seeded([row('R1', '"yes, post the invitations" (2026-11-20) (done).')], 'R1')
  const asked: string[] = []
  const state = new Map<string, unknown>()
  const $ = Object.assign(f.$, {
    state: { get: async (r: any) => ({ value: state.get(r.key), version: 0 }), set: async (r: any, v: unknown) => (state.set(r.key, v), { isSet: true, version: 1 }) },
    session: { messages: async () => [{ role: 'user', text: 'post them' }, { role: 'assistant', text: 'posted' }], id: async () => '1a2b3c4d-0', root: async () => 'D:/work/book' },
    process: { run: async () => ({ code: 1, stdout: '', stderr: '' }) },
    ui: { toast: () => undefined, status: async () => undefined, invalidate: async () => undefined },
    model: { complete: async (e: any) => (asked.push(String(e.prompt)), { isAnswered: true, text: MODEL_BODY, usage }) },
  })
  return { f, $, asked }
}

test('a reply that used every output token is a failed draft and changes nothing', async () => {
  const was = S.opts.saveModel
  try {
    S.opts.saveModel = 'sonnet'
    const h = modelHost({ output_tokens: CAPS.draft_tokens })
    const before = { ...h.f.files }
    expect(await coldBank(h.$, PATH, Date.now())).toBe(false)
    expect(h.f.files).toEqual(before)
    const ok = modelHost({ output_tokens: CAPS.draft_tokens - 1 })
    expect(await coldBank(ok.$, PATH, Date.now())).toBe(true)
  } finally {
    S.opts.saveModel = was
  }
})

test('Sonnet is asked about rulings that say done and its answer is kept; Haiku is not asked', async () => {
  const was = S.opts.saveModel
  try {
    S.opts.saveModel = 'sonnet'
    const h = modelHost({ output_tokens: 900 })
    expect(await coldBank(h.$, PATH, Date.now())).toBe(true)
    expect(h.asked[0]).toContain('Answer each on its own line under ## Rulings: R1')
    expect(itemsOf(rowsOf(h.f)).get('R1')).toMatchObject({ status: 'active', mark: 'kept' })
    expect(doneToAsk(rowsOf(h.f))).toEqual([])
    S.opts.saveModel = 'haiku'
    const k = modelHost({ output_tokens: 900 })
    expect(await coldBank(k.$, PATH, Date.now())).toBe(true)
    expect(k.asked[0]).not.toContain('Answer each on its own line')
    expect(itemsOf(rowsOf(k.f)).get('R1')).toMatchObject({ status: 'active', mark: undefined })
  } finally {
    S.opts.saveModel = was
  }
})

test('continuing after a crash puts the ledger back from its staged copy, so short lines get their full words', async () => {
  const rows = long(300)
  const f = seeded(rows, 'R300', [])
  const r = await save(f, draft('## Intent', 'A calm garden party.'))
  expect(shortLines(r.text).length).toBeGreaterThan(0)
  const whole = f.files[LEDGER]!
  f.files[stagedPathOf(LEDGER)] = stagedText(whole)
  f.files[LEDGER] = ''
  await recoverSave(f.$, PATH)
  expect(f.files[LEDGER]).toBe(whole)
  expect(serializeRows([...itemsOf(rowsOf(f)).values()].filter(i => isActive(i.status)).map(i => i.first))).toBe(serializeRows(rows))
  expect(splitFrontmatter(f.files[PATH]!).body).toBe(splitFrontmatter(r.text).body)
})
