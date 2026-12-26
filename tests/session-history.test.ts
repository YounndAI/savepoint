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
import { addKept, countKept, freeEntries, freshKept, KEPT_MAX, keptLine, leftOut, mergeKept, openLeft, putBack, shortenFree, sizeBlock } from '../hooks/kept'
import { checkSave, parseBody, RESTORE_MAX, restoreText, shareSave } from '../hooks/ledger'
import { draftContext } from '../hooks/save'
import { S } from '../hooks/shared'
import { commitSave, ledgerRowsFor, recoverSave, resetPendingForTest, saveContext, stagedText, updateSessionNote } from '../hooks/vault'
import { AT, draft, FOLDER, NL, PATH, row, rowsOf, save, savedFile, saveHost, seeded, shown } from './fixtures/save-host'

const sectionsOf = (body: string) => parseBody(body).sections
const HISTORY = `${FOLDER}/history/1a2b3c4d.md`
const RULES = ['## Rules', '- Never post before the editor agrees, because she signs the contract.', '- Print on both sides, because paper is short.', '']
const WHERE = ['## Where', '| place | what |', '|---|---|', '| desk | the proofs |', '| red folder | old covers from the first round |', '']
const STATE = ['## State', 'Done:', '- Chapter one went to the printer on Monday.', '- Chapter two is with the editor.', 'Not checked:', '- The page numbers of the index.', '']
const FIRST = [...STATE, ...RULES, ...WHERE]
const host = () => seeded([row('R1', '"tea at three" (2026-11-19)')], 'R1', [...shown([row('R1', '"tea at three" (2026-11-19)')]), ...FIRST])
const again = (...without: string[]) => draft(...FIRST.filter(l => !without.some(w => l.includes(w))))

test('a save that keeps every line writes no session history and says nothing about one', async () => {
  const f = host()
  const r = await save(f, again(), { facts: { messages: 40 } })
  expect(r.ok).toBe(true)
  expect(HISTORY in f.files).toBe(false)
  expect(r.text).not.toContain('Session history')
})

test('lines that leave State, Rules and Where are kept word for word, and the save says where', async () => {
  const f = host()
  const r = await save(f, again('Never post', 'red folder', 'Chapter one'), { facts: { messages: 40 } })
  expect(r.ok).toBe(true)
  const text = f.files[HISTORY]!
  const [useful, done] = [text.slice(0, text.indexOf('## Earlier states and steps')), text.slice(text.indexOf('## Earlier states and steps'))]
  expect(useful).toContain('- (2026-11-24) Never post before the editor agrees, because she signs the contract.')
  expect(useful).toContain('- (2026-11-24) red folder: old covers from the first round')
  expect(done).toContain('- (2026-11-24) Done: Chapter one went to the printer on Monday.')
  expect(countKept(text)).toEqual({ State: 1, Next: 0, Rules: 1, Where: 1 })
  expect(r.text).toContain('- Session history: [[history/1a2b3c4d]]')
  expect(r.text).toContain('1 rule, 1 place, 1 line of finished or earlier work.')
  expect(r.text).toContain('a rule there may still hold')
})

test('the save keeps naming the session history when a later save removes nothing', async () => {
  const f = host()
  await save(f, again('Never post'), { facts: { messages: 40 } })
  const before = f.files[HISTORY]
  const r = await save(f, again('Never post'), { at: Date.parse('2026-11-24T05:10:00+02:00'), facts: { messages: 41 } })
  expect(r.text).toContain('- Session history: [[history/1a2b3c4d]]')
  expect(f.files[HISTORY]).toBe(before)
})

test('a line that only moved or got new spacing is not kept; a reworded one is', () => {
  const before = sectionsOf(FIRST.join(NL))
  const moved = ['## State', '- The page numbers of the index.', 'Done:', '- Chapter two is with the editor.', '- Chapter one went to  the printer on Monday.', 'Not checked:', '- The page numbers of the index.', '', ...WHERE, ...RULES]
  expect(leftOut(before, sectionsOf(moved.join(NL)))).toEqual([])
  const reworded = moved.map(l => l.replace('is with the editor', 'is still with the editor'))
  expect(leftOut(before, sectionsOf(reworded.join(NL)))).toEqual([{ head: 'State', text: 'Done: Chapter two is with the editor.' }])
})

const gone = (before: string[], after: string[]) => leftOut(sectionsOf(before.join(NL)), sectionsOf(after.join(NL))).map(l => l.text)

test('a removed line is noticed however much the lines that stay look like it', () => {
  expect(gone(['## Rules', '- Do not push the api repo to main.', '- Do not push the web repo to main.'], ['## Rules', '- Do not push the web repo to main.'])).toEqual(['Do not push the api repo to main.'])
  expect(gone(['## Rules', '- Never deploy before Ana agrees.'], ['## Rules', '- Deploy before Ana agrees.'])).toEqual(['Never deploy before Ana agrees.'])
  expect(gone(['## Rules', '- Post it at the main station by the door. Never call Ana.'], ['## Rules', '- Post it at the main station by the door.'])).toEqual(['Post it at the main station by the door. Never call Ana.'])
  expect(gone(['## State', 'Not checked:', '- the index'], ['## State', 'Checked:', '- the index'])).toEqual(['Not checked: the index'])
  expect(gone(['## Rules', '- 不要在周五发布。'], ['## State', '- 周五不发布第二章，要在周一。'])).toEqual(['不要在周五发布。'])
  const two = ['api', 'mail'].map(x => ({ head: 'Rules' as const, text: `Do not restart the ${x} service on the live host while the nightly backup is running there.` }))
  expect(countKept(addKept('', two, 'T', '2026-11-24')).Rules).toBe(2)
})

test('headings written another way, tables without a header, headings inside a part and extra parts are all watched', () => {
  expect(gone(['## Where:', '- the red folder', '## state', '- the hall is not paid'], ['## Rules', '- x'])).toEqual(['the red folder', 'the hall is not paid'])
  expect(gone(['## Where', '| proofs | D:/proofs |', '|---|---|', '| covers | D:/covers |'], ['## Where', '| covers | D:/covers |'])).toContain('proofs: D:/proofs')
  expect(gone(['## State', 'Done:', '- chapter one', '', '### Blocked', '- the contract from Ana'], ['## State'])).toEqual(['Done: chapter one', 'Blocked: the contract from Ana'])
  expect(gone(['## Rules', 'Never run this:', '```', 'wipe --all', '```'], ['## State'])).toEqual([`Never run this:${NL}\`\`\`${NL}wipe --all${NL}\`\`\``])
  expect(gone(['## Contacts', '- Ana, the printer'], ['## State'])).toEqual(['Contacts: Ana, the printer'])
  expect(gone(['## Notes', '- mine', '## Facts', '- Branch: x'], ['## State'])).toEqual([])
})

test('lines put back into the save never look like items with ids and never open a code block', () => {
  const s = sectionsOf(['## Rules', '- Print on both sides.'].join(NL))
  putBack(s, [{ head: 'Rules', text: `Run this:${NL}\`\`\`${NL}print --all${NL}\`\`\`` }, { head: 'Next', text: '[Q1] ask Ana who signs' }])
  const text = s.flatMap(x => [`## ${x.head}`, ...x.lines]).join(NL)
  expect(parseBody(text).sections.map(x => x.head)).toEqual(['Rules', 'Next'])
  expect(text).toContain('- About [Q1] ask Ana who signs')
  expect(text).not.toMatch(/^- \[Q1\]/m)
  const again = sectionsOf(text)
  putBack(again, leftOut(sectionsOf(text), sectionsOf('## State')))
  expect(again.flatMap(x => x.lines).join(NL)).not.toMatch(/^- .*could not be written/m)
})

test('a long line cut down to a short one is kept whole', () => {
  const long = '- The printer closes on Friday at noon, takes cards only after ten copies, and asks for the cover as a separate file with three millimetres of bleed on every side.'
  const left = leftOut(sectionsOf(['## Rules', long].join(NL)), sectionsOf(['## Rules', '- The printer closes on Friday at noon.'].join(NL)))
  expect(left).toEqual([{ head: 'Rules', text: long.slice(2) }])
})

test('lines that differ only in a number are different lines, in the save and in the history', () => {
  const plan = (i: number) => `- Seating plan ${i} starts at the door and goes clockwise around table ${i + 2}.`
  const all = ['## Rules', ...Array.from({ length: 30 }, (_, i) => plan(i))]
  const left = leftOut(sectionsOf(all.join(NL)), sectionsOf(['## Rules', plan(0), '- Every seating plan starts at the door and goes clockwise around its table.'].join(NL)))
  expect(left.length).toBe(29)
  const text = addKept('', left, 'T', '2026-11-24')
  for (const l of all.slice(2)) expect(text).toContain(l.slice(2))
  expect(countKept(text).Rules).toBe(29)
})

test('one point that leaves a group is kept with the name of its group', () => {
  const group = ['## State', '- **Done:**', ...Array.from({ length: 12 }, (_, i) => `  - letter ${i} went to family number ${i}`), '  - the river gate was painted green']
  expect(gone(group, group.slice(0, -1))).toEqual(['Done: the river gate was painted green'])
})

test('nested lines, code blocks and Chinese or Japanese text are kept whole and counted once', () => {
  const lines = ['## Rules', '- Before printing:', '  - check the bleed', '  - check the spine', '', '- Run this:', '```', '## not a heading', 'print --all', '```', '- 封面保持蓝色，因为系列需要统一。', '- 表紙は青のままにする。']
  expect(freeEntries(sectionsOf(lines.join(NL))[0]!.lines)).toEqual(['Before printing: check the bleed', 'Before printing: check the spine', `Run this:${NL}\`\`\`${NL}## not a heading${NL}print --all${NL}\`\`\``, '封面保持蓝色，因为系列需要统一。', '表紙は青のままにする。'])
  const left = leftOut(sectionsOf(lines.join(NL)), sectionsOf(['## Rules', '- 封面保持蓝色，因为系列需要统一。'].join(NL)))
  const text = addKept('', left, 'The book', '2026-11-24')
  expect(countKept(text)).toEqual({ State: 0, Next: 0, Rules: 4, Where: 0 })
  expect(addKept(text, left, 'The book', '2026-11-25')).toBe(text)
  for (const l of ['check the spine', 'print --all', '表紙は青のままにする。']) expect(text).toContain(l)
})

test('what the person wrote into the session history stays, and a missing part is added back', () => {
  const mine = ['# My own title', '', '## Still useful', '### Rules', '- my own rule', '', 'A note of mine.', ''].join(NL)
  const text = addKept(mine, [{ head: 'Rules', text: 'Print on both sides.' }, { head: 'State', text: 'Chapter one is printed.' }], 'T', '2026-11-24')
  for (const l of mine.split(NL).filter(Boolean)) expect(text).toContain(l)
  expect(text).toContain('- (2026-11-24) Print on both sides.')
  expect(text.indexOf('Chapter one is printed.')).toBeGreaterThan(text.indexOf('### State'))
})

test('when the session history cannot be written, the lines stay in the save', async () => {
  const f = host()
  const write = f.$.fs.write
  f.$.fs.write = async (p: string, t: string) => {
    if (p.includes('/history/') || p.endsWith('.staging/1a2b3c4d.md')) throw new Error('disk full')
    return write(p, t)
  }
  const r = await save(f, again('Never post', 'red folder'), { facts: { messages: 40 } })
  expect(r.ok).toBe(true)
  expect(r.text).toContain('- Never post before the editor agrees, because she signs the contract.')
  expect(r.text).toContain('- red folder: old covers from the first round')
  expect(r.text).toContain('### Removed or reworded lines, not open unless said above. Kept here because the session history could not be written.')
  expect(r.text).not.toContain('- Session history: ')
})

test('a session history that cannot be read is never written over', async () => {
  const f = host()
  f.files[HISTORY] = 'mine'
  const read = f.$.fs.read
  f.$.fs.read = async (p: string) => {
    if (p === HISTORY) throw new Error('busy')
    return read(p)
  }
  const r = await save(f, again('Never post'), { facts: { messages: 40 } })
  expect(r.ok).toBe(true)
  expect(f.files[HISTORY]).toBe('mine')
  expect(r.text).toContain('- Never post before the editor agrees')
})

test('a very long session history moves whole to a file of its own; the newest useful lines stay in reach', async () => {
  const f = host()
  const old = addKept('', [{ head: 'Rules', text: 'Ask the hall first.' }, { head: 'State', text: `old work ${'x'.repeat(KEPT_MAX)}` }], 'T', '2026-11-20').replace('## Earlier states and steps', '## My own name for it')
  f.files[HISTORY] = old
  const r = await save(f, again('Never post'), { facts: { messages: 40 } })
  expect(r.ok).toBe(true)
  const now = f.files[HISTORY]!
  expect(now.length).toBeLessThan(3_000)
  for (const l of ['Ask the hall first.', 'Never post before the editor agrees', '> Older lines: [[1a2b3c4d.part-1]].']) expect(now).toContain(l)
  const part = f.files[`${FOLDER}/history/1a2b3c4d.part-1.md`]!
  for (const l of ['old work xxx', '## My own name for it', 'Never post before the editor agrees']) expect(part).toContain(l)
  expect(r.text).toContain('Older lines are in `history/1a2b3c4d.part-1.md`.')
  await save(f, again('Never post'), { at: Date.parse('2026-11-24T06:10:00+02:00'), facts: { messages: 41 } })
  expect(Object.keys(f.files).filter(p => p.includes('/history/1a2b3c4d.part-')).length).toBe(1)
  const useful = addKept('', Array.from({ length: 900 }, (_, i) => ({ head: 'Where' as const, text: `shelf ${i} ${'y'.repeat(700)}` })), 'T', '2026-11-20')
  const fresh = freshKept(useful, 'T', 'p')
  expect(fresh.length).toBeLessThan(250_000)
  expect(fresh).toContain('shelf 0 ')
})

test('a disk that cannot say which files exist never holds up a save', async () => {
  const f = host()
  f.files[HISTORY] = addKept('', [{ head: 'State', text: `old work ${'x'.repeat(KEPT_MAX)}` }], 'T', '2026-11-20')
  const exists = f.$.fs.exists
  f.$.fs.exists = async (p: string) => {
    if (p.includes('.part-')) throw new Error('EACCES')
    return exists(p)
  }
  const r = await save(f, again('Never post'), { facts: { messages: 40 } })
  expect(r.ok).toBe(true)
  expect(r.text).toContain('- Never post before the editor agrees')
})

test('one failed read keeps the save pointing at its session history', async () => {
  const f = host()
  await save(f, again('Never post'), { facts: { messages: 40 } })
  const read = f.$.fs.read
  f.$.fs.read = async (p: string) => {
    if (p === HISTORY) throw new Error('busy')
    return read(p)
  }
  const r = await save(f, again('Never post'), { at: Date.parse('2026-11-24T05:10:00+02:00'), facts: { messages: 41 } })
  expect(r.ok).toBe(true)
  expect(r.text).toContain('- Session history: [[history/1a2b3c4d]]')
})

test('a label with nothing under it, and a block between tildes, are kept too', () => {
  expect(gone(['## Rules', 'Approval required:', '', '### Never on Fridays', '## State', 'Done:'], ['## Next'])).toEqual(['Approval required:', 'Never on Fridays:'])
  expect(shortenFree(['## Rules', '~~~', `print ${'x '.repeat(300)}`, '~~~'].join(NL), 100).isCut).toBe(false)
})

test('the notice about shortened lines never makes a save too long to send, and a ruling named in a cut line stays whole', () => {
  const rows = [row('R1', `"Keep the west gate locked after dark. ${'r'.repeat(650)}"`), row('D1', 'd'.repeat(105))]
  const near = savedFile('D1', [...shown([rows[1]!]), '## Next', `- ${'x'.repeat(98_800)}`, '', '## Where', `| path | ${'x'.repeat(154)} |`])
  expect(restoreText(near, [rows[1]!]).length).toBeLessThanOrEqual(RESTORE_MAX)
  const named = restoreText(savedFile('R1', [...shown([rows[0]!]), '## Next', `- ${'x'.repeat(98_300)}`, '', '## Where', `| west | ${'w'.repeat(400)} | Read [R1] |`]), [rows[0]!])
  expect(named).toContain(rows[0]!.text)
})

test('a shared copy does not send anyone to a file they do not have; the session note does name it', async () => {
  const f = host()
  const r = await save(f, again('Never post'), { facts: { messages: 40 } })
  expect(r.text).toContain('Session history:')
  expect(shareSave(r.text, []).text).not.toContain('Session history:')
  await updateSessionNote(f.$, PATH)
  expect(f.files[`${FOLDER}/session-1a2b3c4d.md`]).toContain('What left the save: [[history/1a2b3c4d]]')
})

test('the writer sees the sizes only when a part is over its limit', async () => {
  expect(sizeBlock(FIRST.join(NL))).toBe('')
  const big = [...STATE, ...Array.from({ length: 90 }, (_, i) => `- Letter ${i} went out on the morning train with the signed proofs inside, and the station master wrote it down.`)]
  expect(sizeBlock(big.join(NL))).toMatch(/State \d{4,5} of 8000/)
  expect(sizeBlock(big.join(NL))).toContain('Shorten State now')
  const f = seeded([row('R1', '"tea at three" (2026-11-19)')], 'R1', [...big, '', ...RULES])
  const ctx = await saveContext(f.$, PATH, f.files[PATH]!)
  expect(draftContext(ctx, [])).toContain('This save is getting long.')
})

test('a save too long to send shortens Where, State and Rules first; decisions and Dropped stay whole', () => {
  const rows = [...Array.from({ length: 60 }, (_, i) => row(`R${i + 1}`, `"guest rule ${i + 1}: ${'please keep the garden gate shut '.repeat(9)}" (2026-11-20)`)), row('D1', `"the late ferry ${'and the early one '.repeat(8)}" (2026-11-18)`)]
  const free = (n: number, what: string) => Array.from({ length: n }, (_, i) => `- ${what} ${i}: ${'the long story of how it went, '.repeat(16)}`)
  const table = Array.from({ length: 80 }, (_, i) => `| shelf ${i} | ${'a box of papers from the attic, '.repeat(16)} |`)
  const text = savedFile('R60 D1', [...shown(rows), '## State', ...free(60, 'letter'), '', '## Next', '1. Call the hall about the ramp.', '', '## Rules', ...free(20, 'rule'), '', '## Where', '| place | what |', '|---|---|', ...table])
  expect(text.length).toBeGreaterThan(RESTORE_MAX)
  const sent = restoreText(text, rows)
  expect(sent.length).toBeLessThanOrEqual(RESTORE_MAX)
  for (const r of rows) expect(sent).toContain(`- [${r.id}] ${r.text}`)
  expect(sent).toContain('1. Call the hall about the ramp.')
  expect(sent).toContain('ending in … are shortened here so that everything fits')
  expect(sent).toMatch(/\| shelf 0 \| .* … \|/)
  expect(sent).toContain('shelf 79')
  expect(shortenFree(text, 0)).toEqual({ body: text, isCut: false })
})

const failing = (f: any) => {
  const write = f.$.fs.write
  f.$.fs.write = async (p: string, t: string) => {
    if (p.includes('/history/')) throw new Error('disk full')
    return write(p, t)
  }
  return () => {
    f.$.fs.write = write
  }
}
const later = (n: number) => ({ at: AT + n * 60_000, facts: { messages: 40 } })
const R1 = [row('R1', '"tea at three" (2026-11-19)')]
const own = (...body: string[]) => seeded(R1, 'R1', [...shown(R1), ...body])

test('a line is kept under the heading it stood under, and under no other', () => {
  const from = (...body: string[]) => gone(['## Rules', ...body], ['## Rules', '- x'])
  expect(from('Never do this:', '- call Ana at night', '', 'Always print on both sides.')).toEqual(['Never do this: call Ana at night', 'Always print on both sides.'])
  expect(from('Never run this:', '```', 'wipe', '```', '', '- Print on both sides.')).toEqual([`Never run this:${NL}\`\`\`${NL}wipe${NL}\`\`\``, 'Print on both sides.'])
  expect(from('Never run these:', '', '```', 'wipe', '```', '', '```', 'burn', '```')).toEqual(['wipe', 'burn'].map(x => `Never run these:${NL}\`\`\`${NL}${x}${NL}\`\`\``))
  expect(from('Never do this:', '', '- call Ana at night', '', '- ring the hall')).toEqual(['Never do this: call Ana at night', 'Never do this: ring the hall'])
  expect(from('### Never do this', 'On Fridays:', '- print', '', 'Or on a holiday.')).toEqual(['Never do this: On Fridays: print', 'Never do this: Or on a holiday.'])
  expect(from('Never do this', '- call Ana at night')).toEqual(['Never do this: call Ana at night'])
  expect(from('Never do this', '', '- call Ana at night', '', '- ring the hall')).toEqual(['Never do this: call Ana at night', 'Never do this: ring the hall'])
  expect(from('The printer is old.', '- call Ana at night', '', '- ring the hall')).toEqual(['The printer is old.', 'The printer is old. call Ana at night', 'The printer is old. ring the hall'])
  expect(from('The following is forbidden.', '', '- call Ana at night', '', 'Print on both sides.')).toEqual(['The following is forbidden.', 'The following is forbidden. call Ana at night', 'Print on both sides.'])
  expect(from('1. Never do this:', '- call Ana at night', '2. Always do this:', '- print on both sides')).toEqual(['Never do this: call Ana at night', 'Always do this: print on both sides'])
  for (const [a, b] of [['Never do any of this while the printer is running:', 'Always do this before you leave the print room:'], ['never:', 'always:'], ['Never', 'Always']]) expect(from(a!, '  - open the lid', b!, '  - switch off the lamp')[1]).toMatch(new RegExp(`^${b}:? switch off the lamp$`))
  expect(from('**Never**', '- post before the editor agrees, because she', 'signs the contract', '- call Ana at night')).toEqual([`Never: post before the editor agrees, because she${NL}signs the contract`, 'Never: call Ana at night'])
  expect(from('Never:', '- call Ana', '', '---', '', '- print on both sides')).toEqual(['Never: call Ana', 'print on both sides'])
  expect(from('- Never run this:', '', '```', 'wipe', '```')).toEqual([`Never run this:${NL}\`\`\`${NL}wipe${NL}\`\`\``])
  expect(from('Do', '- print on both sides', "Don't", '- call Ana at night')).toEqual(['Do: print on both sides', "Don't: call Ana at night"])
  expect(from('do:', '- print on both sides', "don't:", '- call Ana at night')).toEqual(['do: print on both sides', "don't: call Ana at night"])
  expect(from('### Never', '#### Printing', '- use the glue', '### Always', '- wear gloves')).toEqual(['Never: Printing: use the glue', 'Always: wear gloves'])
  expect(from('Never do any of this while the', 'printer is running:', '- open the lid')).toEqual(['Never do any of this while the printer is running: open the lid'])
  expect(from('**Never:**', '  - call Ana', '  - ring the hall')).toEqual(['Never: call Ana', 'Never: ring the hall'])
  expect(from('- a point', 'that goes on', 'Never:', '- call Ana')).toEqual([`a point${NL}that goes on`, 'Never: call Ana'])
  expect(from('| tool | never use it for |', '|---|---|', '| glue | the covers |')).toEqual(['tool: never use it for', 'glue: the covers (under "tool | never use it for")'])
})

test('a heading counts however long it is, with a time in it, and with a full-width colon', () => {
  const long = 'Not checked, because the printer was closed on Monday:'
  expect(gone(['## State', long, '- the index', '- the spine'], ['## State', long, '- the spine'])).toEqual([`${long} the index`])
  expect(gone(['## State', 'Not checked (as of 10:30):', '- the index'], ['## State', 'Checked (as of 10:45):', '- the index'])).toEqual(['Not checked (as of 10:30): the index'])
  expect(gone(['## State', 'Not checked (as of 10:30):', '- the index', '- the spine'], ['## State', 'Not checked (as of 10:45):', '- the index', '- the spine'])).toEqual(['Not checked (as of 10:30): the index', 'Not checked (as of 10:30): the spine'])
  expect(gone(['## State', '未检查：', '- 索引页码'], ['## State', '已检查：', '- 索引页码'])).toEqual(['未检查： 索引页码'])
  const story = `Never do any of this ${'while the old printer is still warm '.repeat(9)}and Ana is away:`
  const [whole, point] = gone(['## Rules', story, '- open the lid'], ['## Rules', '- x'])
  expect(whole).toBe(story)
  expect(point!.length).toBeLessThan(240)
  expect(point).toMatch(/^… .* and Ana is away: open the lid$/)
})

test('code and paths are compared letter by letter', () => {
  expect(gone(['## Rules', '- Use `src/two  spaces.txt` only.'], ['## Rules', '- Use `src/two spaces.txt` only.'])).toEqual(['Use `src/two  spaces.txt` only.'])
  expect(gone(['## Rules', '- Never touch `art/**`.'], ['## Rules', '- Never touch `art/`.'])).toEqual(['Never touch `art/**`.'])
  expect(gone(['## Rules', '- **Never** touch the  lid.'], ['## Rules', '- Never touch the lid.'])).toEqual([])
  const two = ['a  b', 'a b'].map(x => ({ head: 'Rules' as const, text: `Use \`${x}\` only.` }))
  expect(countKept(addKept('', two, 'T', '2026-11-24')).Rules).toBe(2)
})

test('a heading inside a block of code belongs to the block', () => {
  const block = ['~~~text', '## Facts', 'Do not call Ana.', '~~~']
  expect(gone(['## Rules', ...block], ['## State'])).toEqual([block.join(NL)])
  const data = ['## Where', '```', '~~~', `| data | ${'x '.repeat(200)}|`, '```'].join(NL)
  expect(shortenFree(data, 100)).toEqual({ body: data, isCut: false })
})

test('a block nobody closed does not swallow the parts after it', async () => {
  expect(sectionsOf(['## Rules', '- Run:', '```', 'wipe', '', '## Where', '- the hall'].join(NL)).map(x => x.head)).toEqual(['Rules', 'Where'])
  const f = own('## Rules', '- Keep.', '- Run:', '```', 'wipe', '')
  failing(f)
  const r = await save(f, draft('## Rules', '- Keep.', '', '## Where', '| hall | keys |'), { facts: { messages: 40 }, notes: 'mine' })
  expect(r.ok).toBe(true)
  expect(sectionsOf(r.text).map(x => x.head)).toEqual(['Rulings', 'Rules', 'Where', 'Notes'])
  expect((r.text.match(/^ *```/gm) ?? []).length).toBe(2)
})

test('an example that looks like a ruling never stops a save when the history cannot be written', async () => {
  const f = own('## Rules', 'Write rulings like this:', '```', '- [R1] example text', '## Rules', '```', '- Keep.', '')
  failing(f)
  const r = await save(f, draft('## Rules', '- Keep.'), { facts: { messages: 40 } })
  expect(r.ok).toBe(true)
  expect(r.text).toContain('  - [R1] example text')
})

test('lines that go back into the save again and again stay as they were', async () => {
  const f = own('## State', 'Done:', '- a one', 'Blocked:', '- waits for Ana', '', '## Rules', '- Never run this:', '```', 'wipe --all', '```', '- Print on both sides.', '- [R9] is quoted here', '- Keep.', '')
  const mend = failing(f)
  const short = draft('## State', 'Done:', '- b two', '', '## Rules', '- Keep.')
  const texts: string[] = []
  for (let i = 0; i < 4; i++) texts.push((await save(f, short, later(i))).text.replace(/^.*(?:saved|save:|modified).*$/gm, ''))
  expect(new Set(texts).size).toBe(1)
  mend()
  const r = await save(f, short, later(9))
  expect(r.ok).toBe(true)
  expect(r.text).not.toContain('could not be written')
  const text = f.files[HISTORY]!
  for (const l of ['- (2026-11-24) Done: a one', '- (2026-11-24) Blocked: waits for Ana', '- (2026-11-24) Print on both sides.', `- (2026-11-24) Never run this:${NL}  \`\`\`${NL}  wipe --all${NL}  \`\`\``]) expect(text).toContain(l)
  expect(text).not.toContain('Never run this: Print')
})

test('open points that vanish from a save are named in it; finished and reworded ones are not', async () => {
  const f = own('## State', 'Done:', '- Chapter one is printed.', 'Blocked:', '- The contract waits for Ana.', 'Not checked:', '- The page numbers of the index.', '', '## Next', '1. Call the hall about the ramp.', '2. Send the cover to the printer.', '')
  const r = await save(f, draft('## State', 'Checked:', '- The page numbers of the index are right.', '', '## Next', '1. Send the blue cover to the printer today.'), { facts: { messages: 40 } })
  expect(r.ok).toBe(true)
  const named = r.text.slice(r.text.indexOf('## Changed since last save'))
  expect(named).toContain(['- Open lines that left this save; put one back only if it is still open, missing above and not under Dropped:', '  - Blocked: The contract waits for Ana.', '  - Next: Call the hall about the ramp.', ''].join(NL))
  for (const l of ['Chapter one', 'page numbers', 'cover']) expect(named).not.toContain(l)
  expect(restoreText(f.files[PATH]!, R1)).toContain('Next: Call the hall about the ramp.')
  const again2 = await save(f, draft('## State', 'Checked:', '- The page numbers of the index are right.', '', '## Next', '1. Send the blue cover to the printer today.'), later(5))
  expect(again2.text).not.toContain('Open lines that left')
})

test('an open point never hides behind a line that was there before, or behind the shape of its label', () => {
  const named = (before: string[], after: string[]) => openLeft(leftOut(sectionsOf(before.join(NL)), sectionsOf(after.join(NL))), sectionsOf(before.join(NL)), sectionsOf(after.join(NL))) ?? ''
  const push = ['## Next', '1. Push the api repo to main.', '2. Push the web repo to main.']
  expect(named(push, [push[0]!, push[2]!])).toContain('Next: Push the api repo to main.')
  expect(named(push, ['## Next', '1. Push the api repo to main today.'])).toBe(['Open lines that left this save; put one back only if it is still open, missing above and not under Dropped:', '  - Next: Push the web repo to main.'].join(NL))
  expect(named(['## Next', '1. Send invoice 42 to Ana.'], ['## Next', '1. Send invoice 43 to Ana.'])).toContain('invoice 42')
  expect(named(['## State', '- The hall is booked for Friday.', '## Next', '1. Pay the hall.', '2. Send the invoice to Bob.'], ['## State', '- The hall is booked for Friday noon.', '## Next', '1. Send the invoice to Ana.']).split(NL).length).toBe(3)
  expect(named(push, ['## State', 'Done:', '- Pushed the api repo to main.', '- Pushed the web repo to main.'])).toBe('')
  for (const label of [['Blocked (on Ana):', '- The contract.'], ['- **Blocked:** The contract.'], ['### Printing', 'Not checked, since Monday:', '- The contract.'], ['### Running', '- The contract.'], ['Done: chapter one is printed.', 'Blocked: The contract.']]) expect(named(['## State', ...label], ['## State', 'Done:', '- the hall'])).toContain('The contract.')
  expect(named(['## State', 'Not checked (as of 10:30):', '- the index'], ['## State', 'Not checked (as of 10:45):', '- the index'])).toBe('')
  const many = Array.from({ length: 11 }, (_, i) => `${i + 1}. Step number ${i} about ${'abcdefghijk'[i]!.repeat(5)}.`)
  expect(named(['## Next', ...many], ['## Next', '1. Rest.'])).toContain('  - and 3 more, under "Earlier states and steps" in the session history')
})

test('a decision typed by hand, still without an id, is kept when the next save leaves it out', async () => {
  const f = seeded(R1, 'R1', ['## Rulings', '- [R1] "tea at three" (2026-11-19)', '- No calls to Ana at night.', '- Keep the hall.', '', '## Rules', '- Print.', ''])
  const r = await save(f, draft('## Rulings', '- [new] Keep the hall.', '', '## Rules', '- Print.'), later(1))
  expect(r.ok).toBe(true)
  expect(f.files[HISTORY]).toContain('- (2026-11-24) Rulings: No calls to Ana at night.')
  expect(f.files[HISTORY]).not.toContain('Keep the hall')
})

test('an open step is named even when the history cannot be written', async () => {
  const f = own('## Next', '1. Call the hall about the ramp.', '2. Send the cover.', '')
  failing(f)
  const r = await save(f, draft('## Next', '1. Send the cover.'), later(1))
  expect(r.text.slice(r.text.indexOf('## Changed'))).toContain('Next: Call the hall about the ramp.')
})

test('in random saves no line gets lost: every line is read, and every removed one is noticed', () => {
  let seed = 7
  const pick = (n: number) => (seed = (seed * 48271) % 2147483647) % n
  const word = () => ['print', 'call Ana', 'the hall', 'cover 12', 'never', '`a  b`', '**blue**', 'page | two', 'x: y', '不要', 'Friday.'][pick(11)]!
  let n = 0
  const line = () => `u${++n}q ${word()} ${word()}`
  const parts: (() => string[])[] = [
    () => [`- ${line()}`, `- ${line()}`],
    () => [`${line()}:`, '', `- ${line()}`],
    () => [`1. ${line()}:`, `- ${line()}`, `   - ${line()}`],
    () => [`- **${line()}:**`, `  - ${line()}`, `    ${line()}`, `  - ${line()}`],
    () => [line(), line()],
    () => ['', `### ${line()}`, `- ${line()}`],
    () => ['| place | what |', '|---|---|', `| ${`u${++n}q`} | |`, `| | u${++n}q |`],
    () => ['```', `## ${line()}`, '', `  ${line()}`, '```'],
    () => [`- ${line()}:`, '  ```yaml', `  ${line()}`, '  ```'],
    () => ['', '---', line()],
    () => [`Blocked: ${line()}`, `Done:`, `  - ${line()}`],
    () => [''],
  ]
  for (let i = 0; i < 1_500; i++) {
    const lines = Array.from({ length: 2 + pick(6) }, () => parts[pick(parts.length)]!()).flat()
    const read = freeEntries(lines).join(NL)
    for (const m of lines.join(NL).matchAll(/u\d+q/g)) if (!read.includes(m[0])) throw new Error(`not read: ${m[0]} in ${JSON.stringify(lines)}`)
    const all = [{ head: 'Rules', lines }]
    expect(leftOut(all, all)).toEqual([])
    const at = lines.findIndex((l, k) => k >= pick(lines.length) && /u\d+q/.test(l))
    if (at < 0) continue
    const gone1 = /u\d+q/.exec(lines[at]!)![0]
    const left = leftOut(all, [{ head: 'Rules', lines: lines.filter((_, k) => k !== at) }])
    if (!left.some(l => l.text.includes(gone1))) throw new Error(`not noticed: ${gone1} in ${JSON.stringify(lines)}`)
  }
})

test('a goal that leaves the save is kept too', () => {
  const left = leftOut(sectionsOf(['## Intent', 'A cookbook for the family.', '', 'Printed before Easter.'].join(NL)), sectionsOf(['## Intent', 'A cookbook for the family.'].join(NL)))
  expect(left).toEqual([{ head: 'Rules', text: 'Intent: Printed before Easter.' }])
})

test('a chat that moves back to an earlier folder brings the newer history along', async () => {
  const OTHER = 'D:/other/.claude/savepoints'
  const f = own('## Rules', '- Print.', '- Never call Ana.', '')
  f.files[HISTORY] = addKept('', [{ head: 'Rules', text: 'Always ask Ana first.' }], 'T', '2026-11-01')
  f.files[`${OTHER}/2026-11-23-1a2b3c4d.md`] = f.files[PATH]!
  const newer = addKept(f.files[HISTORY]!, [{ head: 'Rules', text: 'Never send drafts to the printer.' }], 'T', '2026-11-02')
  f.files[`${OTHER}/history/1a2b3c4d.md`] = newer.replace('## Still useful', '> Older lines: [[1a2b3c4d.part-2]].\n\n## Still useful')
  f.files[`${OTHER}/history/1a2b3c4d.part-2.md`] = 'part two'
  S.folderMovedFrom = `${OTHER}/2026-11-23-1a2b3c4d.md`
  resetPendingForTest()
  try {
    const r = await save(f, draft('## Rules', '- Print.'), later(0))
    expect(r.ok).toBe(true)
    const text = f.files[HISTORY]!
    for (const l of ['- (2026-11-01) Always ask Ana first.', '- (2026-11-02) Never send drafts to the printer.', '- (2026-11-24) Never call Ana.', '> Older lines: [[1a2b3c4d.part-2]].']) expect(text.split(l).length).toBe(2)
    expect(f.files[`${FOLDER}/history/1a2b3c4d.part-2.md`]).toBe('part two')
    expect(r.text).toContain('Older lines are in `history/1a2b3c4d.part-2.md` and the parts before it.')
    f.files[HISTORY] = text.replace(/^.*Never send drafts.*\n/m, '')
    const next = await commitSave(f.$, PATH, draft('## Rules', '- Print.'), '', [], { ...later(3), saveId: 's3', notes: '' })
    expect(next.ok).toBe(true)
    expect(f.files[HISTORY]).not.toContain('Never send drafts')
  } finally {
    S.folderMovedFrom = null
  }
  expect(mergeKept(newer, newer)).toBe(newer)
})

test('a session history that a crash filled with zero bytes keeps what can be read', async () => {
  const f = host()
  const text = addKept('', [{ head: 'Rules', text: 'Ask the hall first.' }], 'T', '2026-11-20')
  f.files[HISTORY] = `${text}${String.fromCharCode(0).repeat(400)}`
  await save(f, again('Never post'), { facts: { messages: 40 } })
  expect(f.files[HISTORY]).toContain('- (2026-11-20) Ask the hall first.')
  expect(f.files[HISTORY]).toContain('- (2026-11-24) Never post before')
  expect(f.files[HISTORY]).not.toContain(String.fromCharCode(0))
})

test('the save names the history however the person arranges it, and only code owns that line', async () => {
  const text = addKept('', [{ head: 'Rules', text: 'Print on both sides.' }], 'T', '2026-11-24')
  expect(keptLine('x', text.replace('- (2026', '* (2026'))).toContain('1 rule.')
  expect(keptLine('x', text.replace('### Rules', '### Printing rules'))).toContain('[[history/x]]')
  expect(keptLine('x', '')).toBe(undefined)
  const mine = savedFile('R1', [...shown(R1), '## Rules', '- Session history: Never delete the trail of the editor.', ''])
  expect(shareSave(mine, R1).text).toContain('Never delete the trail of the editor.')
  const page = savedFile('R1', ['## Facts', `- ${keptLine('x', text)!}`, '', ...shown(R1), '## Rules', '- Use this page:', '```', '## Facts', '', '## Weather', '```', ''])
  expect(shareSave(page, R1).text).not.toContain('Session history')
  expect(shareSave(page, R1).text.match(/^## Facts$/gm)!.length).toBe(1)
})

test('the next chat hears about the session history only when there is one', async () => {
  const f = host()
  expect(restoreText(f.files[PATH]!, R1)).not.toContain('session history')
  await save(f, again('Never post'), { facts: { messages: 40 } })
  expect(restoreText(f.files[PATH]!, R1)).toContain('- The session history named in Facts is different: search it whenever the work touches it.')
})

test('labels that differ only in a number or in brackets are different labels', () => {
  const server = ['## Rules', 'Server (live):', '- Never restart it by day.', '- Keep the logs.', 'Server (test):', '- Never restart it by day.']
  expect(gone(server, server.filter((_, i) => i !== 2))).toEqual(['Server (live): Never restart it by day.'])
  expect(gone(['## Rules', 'Week 1:', '- Ana signs', 'Week 2:', '- Bob signs'], ['## Rules', 'Week 1:', '- Bob signs', 'Week 2:', '- Ana signs'])).toEqual(['Week 1: Ana signs', 'Week 2: Bob signs'])
  const chapter = (n: number, ...l: string[]) => [`### Chapter ${n}`, 'Not checked:', ...l]
  expect(gone(['## State', ...chapter(1, '- the pages', '- the pictures'), ...chapter(2, '- the pages')], ['## State', ...chapter(1, '- the pictures'), ...chapter(2, '- the pages')])).toEqual(['Chapter 1: Not checked: the pages'])
  expect(gone(['## Rules', 'At most 3 copies of these:', '- the cover', '- the map'], ['## Rules', 'At most 5 copies of these:', '- the cover', '- the map'])).toEqual(['At most 3 copies of these: the cover', 'At most 3 copies of these: the map'])
  expect(gone(['## Rules', 'Server (live):', '- Never restart it by day.'], ['## Rules', 'Server (test):', '- Never restart it by day.'])).toEqual(['Server (live): Never restart it by day.'])
  expect(gone(['## Next', '1. Publish chapter 4:', '  - check the page numbers'], ['## Next', '1. Publish chapter 5:', '  - check the page numbers'])).toEqual(['Publish chapter 4: check the page numbers'])
})

test('a rule that becomes a step, and a label under a label, keep what they meant', () => {
  expect(gone(['## Rules', '- Print on both sides.'], ['## Next', '1. Print on both sides.'])).toEqual(['Print on both sides.'])
  const from = (...body: string[]) => gone(['## Rules', ...body], ['## Rules', '- x'])
  expect(from('Never do this:', 'Call Ana at night.', '- or at noon')).toEqual(['Never do this: Call Ana at night.', 'Never do this: Call Ana at night. or at noon'])
  expect(from('Never do this:', 'On Fridays:', '- print')).toEqual(['Never do this: On Fridays: print'])
  expect(from('Done:', 'Checked:', '- the index')).toEqual(['Checked: the index'])
  expect(from('- **Never:**', '  - call Ana', '', 'The hall is booked.', '  - the key is with Bob')).toEqual(['Never: call Ana', 'The hall is booked.', 'The hall is booked. the key is with Bob'])
  expect(from('### C#', '- use the old compiler')).toEqual(['C#: use the old compiler'])
})

test('a table row is compared cell by cell, empty cells and pipes in code included', () => {
  const table = (l: string) => ['## Rules', '| action | allowed | forbidden |', '|---|---|---|', l]
  expect(gone(table('| deploy on Friday | | x |'), table('| deploy on Friday | x | |'))).toEqual(['| deploy on Friday | | x | (under "action | allowed | forbidden")'])
  expect(gone(['## Where', '| a: b | c |'], ['## Where', '| a | b: c |'])).toEqual(['| a: b | c |'])
  expect(freeEntries(['| place | what |', '|---|---|', '| errors | `cat a.log | grep err` |'])).toEqual(['| errors | `cat a.log | grep err` |'])
})

test('code keeps its own indentation, in the history and back in the save', async () => {
  const yaml = (l: string) => ['## Rules', '- Use this:', '```yaml', 'live:', l, '```']
  expect(gone(yaml('  delete: no'), yaml('delete: no'))).toEqual([`Use this:${NL}\`\`\`yaml${NL}live:${NL}  delete: no${NL}\`\`\``])
  expect(gone(yaml('  delete: no'), ['## Rules', '1. Use this:', '   ```yaml', '   live:', '     delete: no', '   ```'])).toEqual([])
  const f = own('## Rules', '- Run this:', '```py', 'if x:', '    wipe()', 'keep()', '```', '- Print.', '')
  const mend = failing(f)
  await save(f, draft('## Rules', '- Print.'), later(1))
  mend()
  await save(f, draft('## Rules', '- Print.'), later(2))
  expect(f.files[HISTORY]).toContain(['- (2026-11-24) Run this:', '  ```py', '  if x:', '      wipe()', '  keep()', '  ```'].join(NL))
})

test('lines that go back into the save never fall under a heading that turns them around', async () => {
  const f = own('## Rules', '- Always print on both sides.', '', '### Never do this', '- call Ana at night', '')
  const mend = failing(f)
  const short = draft('## Rules', '### Never do this', '- call Ana at night')
  await save(f, short, later(1))
  mend()
  await save(f, short, later(2))
  expect(f.files[HISTORY]).toContain('- (2026-11-24) Always print on both sides.')
})

test('a page template with the headings of a save never stops a save that names its history', async () => {
  const page = ['## Rules', '- Write every city page like this:', '```', '# <city>', '## Facts', '- people, river', '```']
  const f = own(...page, '- Print on both sides.', '')
  expect((await save(f, draft(...page), later(1))).ok).toBe(true)
  const r = await save(f, draft(...page, '- Print on both sides.'), later(2))
  expect(r.ok).toBe(true)
  expect(r.text).toContain('- Session history: [[')
})

test('a line above the first heading is kept too', async () => {
  const f = own('## Rules', '- Print.', '')
  f.files[PATH] = f.files[PATH]!.replace('> **Now:** chapter two.', ['> **Now:** chapter two.', '', 'Never publish before Friday.'].join(NL))
  const r = await save(f, draft('## Rules', '- Print.'), later(1))
  expect(r.ok).toBe(true)
  expect(f.files[HISTORY]).toContain('- (2026-11-24) Above the first heading: Never publish before Friday.')
})

test('a chat that moves there, back and there again takes every new line along', async () => {
  const [A, B] = ['D:/a/.claude/savepoints', 'D:/b/.claude/savepoints']
  const at = (d: string) => `${d}/2026-11-23-1a2b3c4d.md`
  const f = own('## Rules', '- Print.', '- Rule one.', '')
  const start = f.files[PATH]!
  const ledger = f.files[`${FOLDER}/ledger/1a2b3c4d.jsonl`]!
  resetPendingForTest()
  let n = 0
  const move = async (from: string | null, to: string, ...rules: string[]) => {
    S.folderMovedFrom = from === null ? null : at(from)
    f.files[at(to)] ??= from === null ? start : f.files[at(from)]!
    f.files[`${to}/ledger/1a2b3c4d.jsonl`] ??= ledger
    n++
    return commitSave(f.$, at(to), draft('## Rules', '- Print.', ...rules), f.files[at(to)]!, [], { ...later(n), saveId: `m${n}`, notes: '' })
  }
  try {
    for (const [from, to, ...rules] of [[null, A, '- Rule two.'], [A, B, '- Rule three.'], [B, A, '- Rule four.'], [null, A], [A, B]] as [string | null, string, ...string[]][]) expect((await move(from, to, ...rules)).ok).toBe(true)
    for (const x of ['one', 'two', 'three', 'four']) expect(f.files[`${B}/history/1a2b3c4d.md`]!.split(`Rule ${x}.`).length).toBe(2)
  } finally {
    S.folderMovedFrom = null
  }
})

test('a history or a part that a crash cut short comes back from its staged copy', async () => {
  const f = host()
  const full = addKept('', [{ head: 'State', text: `old work ${'x'.repeat(KEPT_MAX)}` }], 'T', '2026-11-20')
  f.files[HISTORY] = full
  const write = f.$.fs.write
  const part = `${FOLDER}/history/1a2b3c4d.part-1.md`
  f.$.fs.write = async (p: string, t: string) => {
    if (p !== part) return write(p, t)
    f.files[p] = t.slice(0, 20)
    throw new Error('power')
  }
  await save(f, again('Never post'), later(1))
  f.$.fs.write = write
  await save(f, again('Never post', 'red folder'), later(2))
  expect(f.files[part]!.length).toBeGreaterThan(KEPT_MAX)
  const name = /Older lines: \[\[([^\]]+)\]\]/.exec(f.files[HISTORY]!)![1]!
  expect(f.files[`${FOLDER}/history/${name}.md`]!.length).toBeGreaterThan(KEPT_MAX)
  const good = f.files[HISTORY]!
  f.files[HISTORY] = good.slice(0, 30)
  f.files[`${FOLDER}/history/.staging/1a2b3c4d.md`] = stagedText(good)
  await recoverSave(f.$, PATH)
  expect(f.files[HISTORY]).toBe(good)
})

test('the pointer to the session history never makes a save too long to send', () => {
  const fact = `- ${keptLine('1a2b3c4d', addKept('', [{ head: 'Rules', text: 'x' }], 'T', '2026-11-24'))!}`
  const near = (n: number, ...facts: string[]) => savedFile('R1', [...(facts.length > 0 ? ['## Facts', ...facts, ''] : []), ...shown(R1), '## Next', `- ${'x'.repeat(n)}`])
  let n = 98_000
  while (restoreText(near(n + 50), R1).length <= RESTORE_MAX) n += 50
  const sent = restoreText(near(n, fact), R1)
  expect(sent.length).toBeLessThanOrEqual(RESTORE_MAX)
  expect(sent).toContain(R1[0]!.text)
  expect(sent).not.toContain('session history')
})

test('a huge or strange save neither stalls nor stops a save', async () => {
  expect(freeEntries(['one', ...Array.from({ length: 60_000 }, () => ''), 'two'])).toEqual(['one', 'two'])
  expect(freeEntries([`- ${'`'.repeat(20_000)} x`, `- ${'**a '.repeat(20_000)}`]).length).toBe(2)
  const f = own('## State', ...Array.from({ length: 140_000 }, () => '- x'), '')
  failing(f)
  expect((await save(f, draft('## State', '- Check.'), later(1))).ok).toBe(true)
  const g = host()
  g.files[HISTORY] = `# T${NL}> Older lines: [[1a2b3c4d.part-${'9'.repeat(309)}]].${NL}${NL}## Still useful${NL}### Rules${NL}- mine${NL}`
  expect((await save(g, again('Never post'), later(1))).ok).toBe(true)
  expect(g.files[HISTORY]).toContain('- mine')
})

const HOUSE = `House rules (2026-11-20):${NL}  - "print on both sides";${NL}  - "no calls at night".`
const PAPER = `[decide] Before the print:${NL}  - which paper;${NL}  - who signs.`
const POINTS = [row('R1', HOUSE), row('R2', '"letters stay under one page" (2026-11-20)'), row('R3', '"the hall is ours" (2026-11-20)'), row('Q1', PAPER), row('Q2', 'who signs?', { status: 'answered', mark: 'answered: Ana' })]
const STANDS = [...shown(POINTS.slice(0, 4)), '## State', 'Not checked:', '- print on both sides', '- the index', '', '## Rules', '- Ask Ana first.', '']
const pointed = (body = STANDS) => seeded(POINTS, 'R3 Q2', body)
const quiet = (...more: string[]) => draft('## State', 'Not checked:', '- print on both sides', '- the index', '', '## Rules', '- Ask Ana first.', '', ...more)

test('a decision or question with points under it never reaches the history: not while it stands, not when it is marked, closed or reworded', async () => {
  for (const more of [[], ['## Rulings', '- [R1] (overlaps [R3])'], ['## Rulings', '- [R1] (done)'], ['## Open questions', '- [Q1] [decide] Which paper, and who signs?'], ['## Open questions', '- [Q1] (answered: the thick one, and Ana)']]) {
    const f = pointed()
    const r = await save(f, quiet(...more), { facts: { messages: 40 } })
    expect(r.ok).toBe(true)
    expect(HISTORY in f.files).toBe(false)
    expect(r.text.includes('no calls at night')).toBe(!more.includes('- [R1] (done)'))
  }
})

test('what the person adds to a decision by hand, or changes in it, is kept when the next save leaves it out', async () => {
  const f = pointed(STANDS.flatMap(l => (l.startsWith('- [R1]') ? [l, '  - never on a Friday'] : [l.replace('under one page', 'under two pages')])))
  const r = await save(f, quiet(), { facts: { messages: 40 } })
  expect(r.ok).toBe(true)
  expect(countKept(f.files[HISTORY]!)).toEqual({ State: 0, Next: 0, Rules: 2, Where: 0 })
  expect(f.files[HISTORY]).toContain('- (2026-11-24) Rulings: [R1] House rules (2026-11-20): never on a Friday')
  expect(f.files[HISTORY]).toContain('- (2026-11-24) Rulings: [R2] "letters stay under two pages" (2026-11-20)')
})

test('an open point never hides behind a decision that was there before', async () => {
  const f = pointed()
  const r = await save(f, quiet().replace(`- print on both sides${NL}`, ''), { facts: { messages: 40 } })
  expect(r.text.slice(r.text.indexOf('## Changed'))).toContain('Not checked: print on both sides')
})

test('when the history cannot be written, no decision lands among the rules', async () => {
  const f = pointed()
  failing(f)
  const r = await save(f, quiet().replace('the index', 'the cover'), { facts: { messages: 40 } })
  expect(r.ok).toBe(true)
  expect(r.text).toContain('- Not checked: the index')
  expect(r.text).not.toMatch(/^- (?:Rulings|Open questions): /m)
})

test('a line that starts with an id outside the parts that own ids stops no save and reaches the next chat', async () => {
  const lines = ['- [Q1] waits for Ana.', '- [Q2] and [R3] are settled: Ana signs.', '  - she wants the thick paper', '- [R2](https://example.com/letters) has the template.']
  const f = pointed()
  const r = await save(f, quiet('## Next', ...lines), { facts: { messages: 40 } })
  expect(r.ok).toBe(true)
  const sent = restoreText(f.files[PATH]!, rowsOf(f))
  for (const l of lines) expect(sent).toContain(l)
  const twice = f.files[PATH]!.replace('- [R2] "', `- [R3] twice${NL}- [R2] "`)
  expect(checkSave(twice, rowsOf(f), { R: 3, D: 0, L: 0, Q: 2 })).toEqual(['check:id-unique R3'])
})

test('a heading inside a block of code hides nothing from the next chat', () => {
  const rows = [row('R1', '"tea at three" (2026-11-19)'), row('D1', 'the red cover')]
  const sent = restoreText(savedFile('R1 D1', [...shown(rows), '## Rules', '- Write it like this:', '```', '## Dropped', '- [D1] the red cover', '```', '- Ask Ana first.', '']), rows)
  expect(sent).toContain(['```', '## Dropped', '- [D1] the red cover', '```', '- Ask Ana first.'].join(NL))
})

test('the save names every older part of the history', () => {
  const older = (n: number) => keptLine('1a2b3c4d', addKept(`# T${NL}> Older lines: [[1a2b3c4d.part-${n}]].${NL}`, [{ head: 'Rules', text: 'Keep.' }], 'T', '2026-11-24'))!
  expect(older(1)).toContain('Older lines are in `history/1a2b3c4d.part-1.md`. ')
  expect(older(3)).toContain('Older lines are in `history/1a2b3c4d.part-3.md` and the parts before it. ')
})

const RULE = ['## Rules', '- Never print at night.', '']
async function inTurn(drafts: string[][], edit: (k: number, text: string) => string = (_, t) => t) {
  const f = saveHost()
  for (const [k, d] of drafts.entries()) {
    if (k > 0) f.files[PATH] = edit(k, f.files[PATH]!)
    const r = await save(f, draft(...d), later(k * 1440))
    expect(r.ok).toBe(true)
  }
  const rows = await ledgerRowsFor(f.$, PATH, f.files[PATH]!)
  return { text: f.files[PATH]!, history: f.files[HISTORY] ?? '', sent: restoreText(f.files[PATH]!, rows, { now: AT }) }
}

test('a block of code nobody closed stops no save and hides no part from the next chat', async () => {
  const state = await inTurn([
    [...RULE, '## Rulings', '- [new] Run it this way:', '  ```', '  wipe', '  ```', '- [new] "letters stay short"'],
    ['## State', 'The last output was:', '```', 'error in page 12', '', ...RULE],
    ['## State', 'The last output was:', '```', 'error in page 13', '', ...RULE],
  ])
  for (const x of ['error in page 13', 'letters stay short', 'Never print at night']) expect(state.sent).toContain(x)
  expect(state.history).toContain('error in page 12')
  expect(state.history).not.toContain('letters stay short')
  for (const block of [['```', 'wipe --all'], ['```yaml', '- name: build', '```']]) {
    const proofs = [...RULE, '## Where', '```', 'D:/proofs', '```']
    const r = await inTurn([[...RULE, '## Dropped', '- [new] Never do it like this:', ...block, '', '## Learned', '- [new] ink dries slowly'], proofs, proofs])
    for (const x of ['Never print at night', 'ink dries slowly', 'D:/proofs']) expect(r.sent).toContain(x)
  }
  const ruling = await inTurn([[...RULE, '## Rulings', '- [new] Deploy only like this:', '```', 'go', '- [new] "keep the blue"'], RULE, RULE, [...RULE, '## Rulings', '- [R1] (done)']])
  expect(ruling.history).toBe('')
})

test('a chat without decisions can go on when a step starts with an id', async () => {
  const r = await inTurn([['## Next', '- [Q4] waits for Ana.'], ['## Next', '- [Q4] waits for Ana.', '- call the hall'], ['## Next', '- call the hall', '', '## Rulings', '- [new] "blue"']])
  expect(r.text).toContain('- [R1] "blue"')
  expect(r.history).toContain('[Q4] waits for Ana.')
  expect(r.sent).not.toContain('could not be read')
})

test('a decision typed as [new] by hand is not kept twice when the save takes it over', async () => {
  const r = await inTurn([[...RULE, '## Rulings', '- [new] "tea"'], [...RULE, '## Rulings', '- [new] Print only on Friday.'], [...RULE, '## Rulings', '- [R2] (done)']], (k, t) => (k === 1 ? t.replace('- [R1]', `- [new] Print only on Friday.${NL}- [R1]`) : t))
  expect(r.history).toBe('')
  expect(r.text).not.toContain('Friday')
})

test('a history that moves to a part keeps the lines of this save within reach', async () => {
  const f = own('## State', 'Not checked:', '- the index', '', '## Rules', '- Keep.', '')
  f.files[HISTORY] = addKept('', Array.from({ length: 5_100 }, (_, i) => ({ head: 'State' as const, text: `step ${i} ${'was done and written down '.repeat(4)}` })), 'T', '2026-11-20')
  expect(f.files[HISTORY]!.length).toBeGreaterThan(KEPT_MAX)
  const r = await save(f, draft('## State', 'Done:', '- the cover', '', '## Rules', '- Keep.'), later(1))
  expect(r.text).toContain('Older lines are in `history/1a2b3c4d.part-1.md`')
  expect(f.files[HISTORY]).toContain('- (2026-11-24) Not checked: the index')
  expect(f.files[HISTORY]!.length).toBeLessThan(5_000)
})
