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

// Save format v2.1: one test or more per @CHECK rid of protocol.yon, through
// the real save path (commitSave: finalizeSave, guard, writeFinished) and the
// real restore builder (restoreText), against fixed fixtures.

import { expect, test } from 'claude-code/testing'
import { bankPrompt, draftPathOf } from '../hooks/save'
import { factsLines, guard, hashOf, itemKey, itemsOf, parseLedger, restoreText, rulesOf, serializeRows, type Row } from '../hooks/ledger'
import { diag } from '../hooks/diag'
import { commitSave, crashAt, isoLocal, localTime, mapText, resetPendingForTest, splitFrontmatter } from '../hooks/vault'

const NL = String.fromCharCode(10)
const FOLDER = 'C:/work/project/.claude/savepoints'
const PATH = `${FOLDER}/2026-11-23-a1b2c3d4.md`
const LEDGER = `${FOLDER}/ledger/a1b2c3d4.jsonl`
const NOTE = `${FOLDER}/session-a1b2c3d4.md`
const AT = Date.parse('2026-11-24T04:10:00+02:00')

function fake(files: Record<string, string> = {}) {
  const store: Record<string, unknown> = {}
  const norm = (p: string) => p.replace(/\\/g, '/')
  const writes: string[] = []
  const $ = {
    fs: {
      read: async (p: string) => {
        const k = norm(p)
        if (!(k in files)) throw new Error('ENOENT')
        return files[k]
      },
      write: async (p: string, t: string) => {
        writes.push(norm(p))
        files[norm(p)] = t
      },
      exists: async (p: string) => norm(p) in files,
      list: async (d: string) => {
        const k = `${norm(d)}/`
        return Object.keys(files).filter(f => f.startsWith(k) && !f.slice(k.length).includes('/')).map(f => ({ name: f.slice(k.length), kind: 'file', mtimeMs: 1 }))
      },
      stat: async (p: string) => (norm(p) in files ? { mtimeMs: 1 } : null),
    },
    store: {
      get: async (k: string) => store[k],
      set: async (k: string, v: unknown) => {
        store[k] = v
      },
      delete: async (k: string) => {
        delete store[k]
      },
    },
    ui: { toast: () => undefined },
  }
  return { $, files, store, writes }
}

function row(id: string, text: string, status: Row['status'] = 'active', extra: Partial<Row> = {}): Row {
  return { id, kind: id[0] as Row['kind'], text, date: '2026-11-24', status, location: status === 'active' ? 'save' : 'archive', by: 'person', session: 'a1b2c3d4', updated: '2026-11-24T04:00:00+02:00', hash: hashOf(itemKey(text)), save: 'seed', ...extra }
}

// A v2 save on disk with its ledger.
function v2(rows: Row[], ids = '', extraMeta = '') {
  const fm = ['---', 'title: "T"', 'created: 2026-11-23T14:50:13+02:00', 'modified: 2026-11-24T03:00:00+02:00', 'tags: ["a"]', 'purpose: "p"', 'topic: "savepoint session"', 'mesh-visibility: local', 'weight: 3', `meta: {map: "[[project-savepoints-map]]", session: "a1b2c3d4"${extraMeta}, session_note: "[[session-a1b2c3d4]]", lineage: "a1b2c3d4", ids: "${ids}"}`, 'format: 2', 'save: 3', '---', '# T', ''].join(NL)
  return { [PATH]: fm, [LEDGER]: serializeRows(rows) }
}

async function save(f: ReturnType<typeof fake>, draft: string, at = AT, saveId = `s${at}`) {
  resetPendingForTest()
  const prev = f.files[PATH] ?? ''
  return commitSave(f.$, PATH, draft, prev, [], { at, saveId, facts: {}, notes: '' })
}

const rowsOf = (f: ReturnType<typeof fake>) => parseLedger(f.files[LEDGER] ?? '')
const doc = (...l: string[]) => ['# T', '> **Now:** n.', '', ...l].join(NL)

test('check:id-format: ids render as "- [Q2] " and never "[Q2]("', async () => {
  const f = fake(v2([row('Q2', 'a question?')], 'Q2'))
  const r = await save(f, doc('## Open questions', '- [Q2](see notes)'))
  expect(r.ok).toBe(true)
  expect(r.text).toContain('- [Q2] (see notes)')
  expect(/\[[RDLQ]\d+\]\(/.test(r.text)).toBe(false)
})

test('check:id-unique: an id written twice is one bullet, and the repeat is logged', async () => {
  const f = fake(v2([row('R2', '"keep it" (2026-11-24)')], 'R2'))
  const r = await save(f, doc('## Rulings', '- [R2]', '- [R2]'))
  expect(r.text.split(NL).filter(l => l.startsWith('- [R2] ')).length).toBe(1)
  expect(r.fin!.log.some(l => l.includes('R2 repeated'))).toBe(true)
  const firsts = new Set<string>()
  for (const x of rowsOf(f)) firsts.add(x.id)
  expect(firsts.size).toBe(new Set(rowsOf(f).map(x => x.id)).size)
})

test('check:id-monotonic: counters take the max of ledger and frontmatter and never go back', async () => {
  const f = fake(v2([row('R20', '"twenty" (2026-11-24)')], 'R18'))
  const r = await save(f, doc('## Rulings', '- [new] "twenty-one" (2026-11-24)', '- [R20] "twenty" (2026-11-24) (done)'))
  expect(r.text).toContain('- [R21] "twenty-one" (2026-11-24)')
  expect(r.text).toContain('ids: "R21"')
  // R20 is archived; the next new ruling is still R22, never a freed number.
  const r2 = await save(f, doc('## Rulings', '- [R21]', '- [new] "twenty-two" (2026-11-24)'), AT + 60_000)
  expect(r2.text).toContain('- [R22] "twenty-two"')
})

test('check:id-no-plan-labels: D7, Phase N and [conflict] in prose are never ids', async () => {
  const f = fake(v2([row('R1', '"one" (2026-11-24)')], 'R1'))
  const before = f.files[LEDGER]
  const r = await save(f, doc('## Next', '1. Build D7 and Phase N; the [conflict] tag stays prose.', '## Rulings', '- [R1]'))
  expect(r.ok).toBe(true)
  expect(f.files[LEDGER]).toBe(before)
  expect(r.text).toContain('1. Build D7 and Phase N')
})

test('check:double-pass: the refresh second pass with the same save id mints nothing and writes the same save', async () => {
  const f = fake(v2([row('R4', '"old way" (2026-11-23)')], 'R4'))
  const draft = doc('## Rulings', '- [new] "new way" (2026-11-24)', '- [R4] "old way" (2026-11-23) (superseded by [new])', '## Dropped', '- [new] Porto as a second city ("too much", 2026-11-24).')
  const a = await save(f, draft)
  const rows1 = rowsOf(f).length
  const b = await save(f, draft)
  expect(b.ok).toBe(true)
  expect(rowsOf(f).length).toBe(rows1)
  expect(b.text).toBe(a.text)
  expect(a.text).toContain('- R4 superseded by R5')
})

test('check:omitted-restored: active items the draft left out come back word for word; v1 left-out Archive entries stay archived', async () => {
  const rows = [row('R5', '"five" (2026-11-24)'), row('D3', 'Porto ("no", 2026-11-24).'), row('Q2', '[decide] Insurance?'), row('R1', '"left out in v1" (2026-11-22)', 'superseded')]
  const f = fake(v2(rows, 'R5 D3 Q2'))
  const r = await save(f, doc('## State', '- Done: x'))
  expect(r.text).toContain('- [R5] "five" (2026-11-24)')
  expect(r.text).toContain('- [D3] Porto ("no", 2026-11-24).')
  expect(r.text).toContain('- [Q2] [decide] Insurance?')
  expect(r.text).not.toContain('left out in v1')
})

test('check:id-expand: an id-only bullet is written from the ledger and stays active, even where a mark was meant', async () => {
  const f = fake(v2([row('R4', '"four, in full" (2026-11-24)')], 'R4'))
  const r = await save(f, doc('## Rulings', '- [R4]'))
  expect(r.text).toContain('- [R4] "four, in full" (2026-11-24)')
  const it = itemsOf(rowsOf(f)).get('R4')!
  expect(it.status).toBe('active')
})

test('check:mark-valid: unknown, self, cyclic and wrong-kind targets are not applied, and each is logged', async () => {
  const rows = [row('R4', '"four"'), row('R5', '"five"'), row('R6', '"six"'), row('R7', '"seven"'), row('R7', '"seven"', 'superseded', { target: 'R6' }), row('D1', 'one dropped'), row('D2', 'two dropped')]
  // R6 superseded-by chain: R7 -> R6. Now R6 (superseded by [R7]) would be a cycle.
  const f = fake(v2(rows, 'R7 D2'))
  const r = await save(f, doc('## Rulings', '- [R4] "four" (superseded by [R99])', '- [R5] "five" (superseded by [R5])', '- [R6] "six" (superseded by [R7])', '## Dropped', '- [D1] one dropped (lifted by [D2])', '- [D2]'))
  expect(r.text).toContain('- [R4] "four"')
  expect(r.text).toContain('- [R5] "five"')
  expect(r.text).toContain('- [D1] one dropped')
  const st = itemsOf(rowsOf(f))
  expect(['R4', 'R5', 'D1'].every(id => st.get(id)!.status === 'active')).toBe(true)
  expect(r.fin!.log.filter(l => l.includes('not applied'))).toEqual(['(superseded by [R99]) on R4 not applied', '(superseded by [R5]) on R5 not applied', '(superseded by [R7]) on R6 not applied', '(lifted by [D2]) on D1 not applied'])
})

test('check:mark-logged: a supersede is one line in Changed since last save', async () => {
  const f = fake(v2([row('R4', '"four"'), row('R22', '"twenty-two"')], 'R22'))
  const r = await save(f, doc('## Rulings', '- [R22]', '- [R4] "four" (superseded by [R22])'))
  expect(r.text).toContain(`## Changed since last save${NL}- R4 superseded by R22`)
  expect(r.text).not.toContain('- [R4] ')
  expect(r.fin!.archived.some(a => a.startsWith('- [R4] "four" (superseded by [R22])'))).toBe(true)
})

test('check:revival-once: an answered revival flag never comes back for the same bullet', async () => {
  const bullet = 'Plan a second city stop in Porto'
  const rows = [row('D1', 'Plan a second city stop in Porto'), row('Q1', '[conflict] may bring back D1', 'answered', { key: `revive:D1:${hashOf(itemKey(bullet))}` })]
  const f = fake(v2(rows, 'D1 Q1'))
  const r = await save(f, doc('## Next', `1. ${bullet}`))
  expect(rowsOf(f).filter(x => x.kind === 'Q').length).toBe(1)
  expect(r.text).not.toContain('[conflict]')
  // Without the answer, the same bullet raises one flag and keeps the bullet.
  const g = fake(v2([row('D1', 'Plan a second city stop in Porto')], 'D1'))
  const r2 = await save(g, doc('## Next', `1. ${bullet}`))
  expect(r2.text).toContain(`1. ${bullet}`)
  expect(r2.text).toContain('[Q1] [conflict]')
})

test('check:dropped-restore: 34 active Dropped items, 30 in full and 4 stubs in the save, all 34 in full in the restore', async () => {
  const rows = Array.from({ length: 34 }, (_, i) => row(`D${i + 1}`, `Dropped item number ${i + 1} with a long enough reason to pass sixty characters easily (2026-11-24)`))
  const f = fake(v2(rows, 'D34'))
  const r = await save(f, doc('## State', '- Done: x'))
  const lines = r.text.split(NL).filter(l => /^- \[D\d+\] /.test(l))
  expect(lines.length).toBe(34)
  expect(lines.filter(l => l.endsWith('…')).length).toBe(4)
  expect(lines.find(l => l.startsWith('- [D1] '))!.endsWith('…')).toBe(true)
  const sent = restoreText(r.text, rowsOf(f))
  for (let i = 1; i <= 34; i++) expect(sent).toContain(`- [D${i}] Dropped item number ${i} with a long enough reason to pass sixty characters easily (2026-11-24)`)
})

test('check:fm-order: today\'s keys in today\'s order, foreign meta untouched, new keys after', async () => {
  const f = fake(v2([row('R1', '"one"')], 'R1', ', lyt-id: "abc-123"'))
  const r = await save(f, doc('## Rulings', '- [R1]'))
  const yaml = splitFrontmatter(r.text).yaml
  const keys = yaml.split(NL).map(l => l.split(':')[0])
  expect(keys).toEqual(['title', 'created', 'modified', 'tags', 'purpose', 'topic', 'mesh-visibility', 'weight', 'meta', 'format', 'save'])
  expect(yaml).toContain('meta: {map: "[[project-savepoints-map]]", session: "a1b2c3d4", lyt-id: "abc-123", session_note: "[[session-a1b2c3d4]]", lineage: "a1b2c3d4", ids: "R1"}')
})

test('check:fm-links: meta.map names the folder map and meta.session_note the session note', async () => {
  const f = fake(v2([], '', ', lyt-id: "abc-123"'))
  const r = await save(f, doc('## State', '- Done: x'))
  expect(r.text).toContain('map: "[[project-savepoints-map]]"')
  expect(r.text).toContain('session_note: "[[session-a1b2c3d4]]"')
  expect(r.text).toContain('lyt-id: "abc-123"')
})

test('check:fm-created: created is fixed at the first save; modified is local with an offset', async () => {
  const f = fake()
  const a = await save(f, doc('## State', '- Done: one'), AT)
  const created = /^created: (.+)$/m.exec(a.text)![1]
  expect(created).toBe(isoLocal(AT))
  expect(/[+-]\d{2}:\d{2}$/.test(created!)).toBe(true)
  await save(f, doc('## State', '- Done: two'), AT + 60_000)
  const c = await save(f, doc('## State', '- Done: three'), AT + 120_000)
  expect(/^created: (.+)$/m.exec(c.text)![1]).toBe(created)
  expect(/^modified: (.+)$/m.exec(c.text)![1]).toBe(isoLocal(AT + 120_000))
  expect(c.text).toContain('save: 3')
})

test('check:crash-order: a crash after each step leaves the living save readable and loses no ledger or Archive item', async () => {
  for (const step of ['ledger', 'archive', 'staged']) {
    const f = fake(v2([row('R1', '"one"'), row('R2', '"two"')], 'R2'))
    const before = f.files[PATH]!
    crashAt.step = step
    const draft = doc('## Rulings', '- [R1] "one" (done)', '- [R2]', '- [new] "three"')
    const r = await save(f, draft).catch(e => String(e))
    crashAt.step = null
    expect(typeof r === 'string' && r.includes(`crash after ${step}`)).toBe(true)
    // Readable: either the old save or (after the staged write) the full new one.
    expect(f.files[PATH] === before || f.files[PATH]!.includes('- [R3] "three"')).toBe(true)
    const st = itemsOf(rowsOf(f))
    expect(st.get('R3')?.text).toBe('"three"')
    expect(st.get('R1')?.status).toBe('done')
    if (step !== 'ledger') expect(JSON.stringify(f.store)).toContain('[R1] \\"one\\" (done)')
    // The retry mints nothing new and lands the save.
    const again = await save(f, draft, AT + 1000)
    expect(again.ok).toBe(true)
    expect(itemsOf(rowsOf(f)).size).toBe(3)
    expect(again.text).toContain('- [R3] "three"')
  }
})

test('check:fallback-staged: the turn fallback writes the draft path, never the living save', () => {
  const p = bankPrompt(PATH, 'why')
  expect(draftPathOf(PATH)).toBe(`${FOLDER}/2026-11-23-a1b2c3d4.draft.md`)
  expect(p).toContain(`into ${FOLDER}/2026-11-23-a1b2c3d4.draft.md`)
  expect(p).toContain(`Never write ${PATH} itself`)
})

test('short work: under 12 messages Rules and Learned without ids go, items with ids stay', () => {
  const rows = [row('L1', '2026-11-24: one targeted removal.'), row('Q1', '[decide] Keep a blank line before the rule note?')]
  const draft = ['# Short', '', '## Rules', '- Read, check, edit.', '', '## Learned', '- [L1]', '- 2026-11-24: a lesson with no id.', '', '## Open questions', '- [Q1]', ''].join(NL)
  const g = guard({ draft, rows, metaIds: { R: 0, D: 0, L: 1, Q: 1 }, saveId: 's1', session: 'caa2d2e4', day: '2026-11-24', updated: 'u', by: 'person', personMessages: 4 })
  const heads = g.sections.map(s => s.head)
  expect(heads.includes('Rules')).toBe(false)
  expect(heads.includes('Learned')).toBe(true)
  expect(heads.includes('Open questions')).toBe(true)
  expect(heads.includes('Rulings')).toBe(false)
})

test('check:facts-source: a field appears only when its source returned a value; no Facts with only time, folder and messages', async () => {
  expect(factsLines({ folder: 'D:\\notes', messages: 14 })).toEqual([])
  expect(factsLines({ folder: 'D:\\notes', commit: 'abc', uncommitted: ['a'] })).toEqual([])
  expect(factsLines({ branch: 'main', commit: '1b08097, 3 ahead' })).toEqual(['- Branch: `main`', '- Commit: `1b08097, 3 ahead`'])
  const f = fake()
  resetPendingForTest()
  const plain = await commitSave(f.$, PATH, doc('## State', '- Done: x'), '', [], { at: AT, facts: { folder: 'D:\\trips', messages: 14 }, notes: '' })
  expect(plain.text).not.toContain('## Facts')
  expect(plain.text).toContain('· 14 messages · D:\\trips`')
  const g = fake()
  resetPendingForTest()
  const repo = await commitSave(g.$, PATH, doc('## State', '- Done: x'), '', [], { at: AT, facts: { folder: 'C:\\repo', messages: 30, branch: 'main', commit: 'abc1234' }, notes: '' })
  expect(repo.text).toContain(`## Facts${NL}- Branch: \`main\``)
})

test('check:empty-out: empty or "none" sections are left out; an absent Next is fine', async () => {
  const f = fake()
  const r = await save(f, doc('## Intent', '- x', '## Dropped', 'none', '## Rulings', '', '## Rules', '- n/a'))
  expect(r.text).not.toContain('## Dropped')
  expect(r.text).not.toContain('## Rulings')
  expect(r.text).not.toContain('## Rules')
  expect(r.text).not.toContain('## Next')
  expect(r.text).toContain('## Intent')
})

test('check:echo-stripped: the model\'s Facts, Notes and session line are dropped; code writes one copy each', async () => {
  const f = fake()
  resetPendingForTest()
  const draft = ['# T', '`Session a1b2c3d4 · saved yesterday`', 'Reading: made up', '> **Now:** n.', '## Facts', '- Branch: invented', '## Intent', '- x', '## Notes', '- a note the model wrote'].join(NL)
  const r = await commitSave(f.$, PATH, draft, '', [], { at: AT, facts: { branch: 'main' }, notes: '- 2026-11-24 01:00: the real note' })
  const count = (s: string) => r.text.split(NL).filter(l => l === s).length
  expect(count('## Facts')).toBe(1)
  expect(count('## Notes')).toBe(1)
  expect(r.text).not.toContain('invented')
  expect(r.text).not.toContain('a note the model wrote')
  expect(r.text).toContain('- 2026-11-24 01:00: the real note')
  expect(r.text.split(NL).filter(l => l.startsWith('`Session ')).length).toBe(1)
  expect(r.text.split(NL).filter(l => l.startsWith('Reading: ')).length).toBe(1)
})

test('check:overlap-asked: an overlap opens one question; the restore shows both rulings, four options and a recommendation; the answer applies the marks', async () => {
  const rows = [row('R1', '"No car, we walk and take trams" (2026-11-24)'), row('R3', '"Hire a car for the Sintra day" (2026-11-24)')]
  const f = fake(v2(rows, 'R3'))
  const r = await save(f, doc('## Rulings', '- [R3] "Hire a car for the Sintra day" (2026-11-24) (overlaps [R1])', '- [R1]'))
  expect(r.text).toContain('- [R3] "Hire a car for the Sintra day" (2026-11-24) (overlaps [R1])')
  expect(r.text).toContain('- [Q1] [conflict] R3 and R1 overlap; R3 holds on the overlap until you decide.')
  const sent = restoreText(r.text, rowsOf(f))
  expect(sent).toContain('- Newer [R3] (2026-11-24, person): "Hire a car for the Sintra day" (2026-11-24)')
  expect(sent).toContain('- Older [R1] (2026-11-24, person): "No car, we walk and take trams" (2026-11-24)')
  expect(sent).toContain('1. newer wins on this point; 2. older wins; 3. both hold')
  expect(sent).toContain('Recommend one')
  // A later save that only keeps the ids does not open a second question.
  const again = await save(f, doc('## Rulings', '- [R3]', '- [R1]'), AT + 30_000)
  expect(again.text.split(NL).filter(l => l.includes('[conflict]')).length).toBe(1)
  const done = await save(f, doc('## Open questions', '- [Q1] [conflict] R3 and R1 overlap (answered: newer wins)'), AT + 60_000)
  expect(done.text).toContain('- Q1 answered: newer wins')
  // Newer wins on the overlapping point; the older holds elsewhere, with its scope.
  expect(done.text).toContain('- R3 wins over R1 on the overlap; R1 holds elsewhere')
  expect(done.text).toContain('- [R1] "No car, we walk and take trams" (2026-11-24) (scope: holds except where [R3] overlaps; [R3] wins there)')
  expect(done.text).not.toContain('(overlaps [R1])')
  expect(restoreText(done.text, rowsOf(f))).not.toContain('Overlap to ask about')
  // A passed-over question is not asked again.
  const g = fake(v2(rows, 'R3'))
  await save(g, doc('## Rulings', '- [R3] "Hire a car for the Sintra day" (2026-11-24) (overlaps [R1])', '- [R1]'))
  const pass = await save(g, doc('## Open questions', '- [Q1] [conflict] R3 and R1 overlap (passed over)'), AT + 60_000)
  expect(pass.text).not.toContain('[Q1]')
  expect(restoreText(pass.text, rowsOf(g))).not.toContain('Overlap to ask about')
})

test('overlap answers: split scope adds the split line to the newer ruling; new wording replaces both', async () => {
  const rows = [row('R1', '"No car, we walk and take trams" (2026-11-24)'), row('R3', '"Hire a car for the Sintra day" (2026-11-24)')]
  const f = fake(v2(rows, 'R3'))
  await save(f, doc('## Rulings', '- [R3] "Hire a car for the Sintra day" (2026-11-24) (overlaps [R1])', '- [R1]'))
  const split = await save(f, doc('## Open questions', '- [Q1] [conflict] R3 and R1 overlap (answered: both hold, split scope: car only on the Sintra day)'), AT + 60_000)
  expect(split.text).toContain('(scope: car only on the Sintra day)')
  expect(split.text).toContain('- [R1] ')
  const g = fake(v2(rows, 'R3'))
  await save(g, doc('## Rulings', '- [R3] "Hire a car for the Sintra day" (2026-11-24) (overlaps [R1])', '- [R1]'))
  const nw = await save(g, doc('## Open questions', '- [Q1] [conflict] R3 and R1 overlap (answered: new wording: we walk, with one hired car for Sintra)'), AT + 60_000)
  expect(nw.text).toContain('we walk, with one hired car for Sintra')
  expect(nw.text).toContain('- R1 superseded by R4')
  expect(nw.text).toContain('- R3 superseded by R4')
})

test('the map sorts by Date.parse, newest first, in local time, and names untitled rows', () => {
  const map = mapText(
    [
      { name: 'session-aaaa1111.md', title: 'Session aaaa1111: Older', modified: '2026-11-24T01:20:39+02:00' },
      { name: 'session-bbbb2222.md', title: 'Session bbbb2222: Newer', modified: '2026-11-23T23:59:00Z' },
      { name: 'session-cccc3333.md', title: 'Session cccc3333: ', modified: '2026-11-23T11:00:00Z' },
    ],
    FOLDER,
  )
  const at = (s: string) => map.indexOf(s)
  expect(at('[[session-bbbb2222]]')).toBeLessThan(at('[[session-aaaa1111]]'))
  expect(at('[[session-aaaa1111]]')).toBeLessThan(at('[[session-cccc3333]]'))
  expect(map).toContain(`| Newer | active | ${localTime(Date.parse('2026-11-23T23:59:00Z'))} |`)
  expect(map).toContain('| (untitled) |')
})

// Section-level restore in v2: a draft that drops whole sections. Learned
// items carry ids and come back from the ledger; Rules is free text the guard
// takes only from the draft, so a dropped Rules section is not restored.
test('v2: a draft that drops Learned gets its items back; a dropped Rules section is carried forward', () => {
  const rows = [row('R1', 'Ask before committing.'), row('L1', 'Probes must write results before any UI call.')]
  rows[1] = { ...rows[1]!, kind: 'L' }
  const draft = ['# Demo', '', '## Now', 'Working.', '', '## Rulings', '- [R1]', ''].join('\n')
  const prevRules = rulesOf(['# Demo', '', '## Rules', '- Mock first, because building without it drifted.', ''].join('\n'))
  const g = guard({ draft, rows, metaIds: { R: 1, D: 0, L: 1, Q: 0 }, saveId: 's2', session: 'caa2d2e4', day: '2026-11-24', updated: 'u', by: 'person', personMessages: 40, prevRules })
  expect(g.sections.find(s => s.head === 'Learned')!.lines.join('\n')).toContain('[L1] Probes must write results before any UI call.')
  expect(g.sections.find(s => s.head === 'Rules')!.lines).toEqual(['- Mock first, because building without it drifted.'])
  expect(g.log).toContain('Rules carried forward from the previous save')
  // A draft with its own Rules keeps them, even with fewer lines.
  const own = guard({ draft: `${draft}\n## Rules\n- Merged rule.\n`, rows, metaIds: { R: 1, D: 0, L: 1, Q: 0 }, saveId: 's3', session: 'caa2d2e4', day: '2026-11-24', updated: 'u', by: 'person', personMessages: 40, prevRules })
  expect(own.sections.find(s => s.head === 'Rules')!.lines).toEqual(['- Merged rule.'])
  // Short work keeps carried Rules.
  const short = guard({ draft, rows, metaIds: { R: 1, D: 0, L: 1, Q: 0 }, saveId: 's4', session: 'caa2d2e4', day: '2026-11-24', updated: 'u', by: 'person', personMessages: 3, prevRules: rulesOf('## Rules\n- Old rule.\n') })
  expect(short.sections.find(s => s.head === 'Rules')!.lines).toEqual(['- Old rule.'])
  const none = guard({ draft, rows, metaIds: { R: 1, D: 0, L: 1, Q: 0 }, saveId: 's5', session: 'caa2d2e4', day: '2026-11-24', updated: 'u', by: 'person', personMessages: 40 })
  expect(none.sections.map(s => s.head)).not.toContain('Rules')
})

test('v2: the restore log line names items brought back from the ledger', () => {
  const rows = [row('R1', 'Ask before committing.'), row('R2', 'Mock first.')]
  const draft = ['# Demo', '', '## Now', 'Working.', '', '## Rulings', '- [R1]', ''].join('\n')
  const g = guard({ draft, rows, metaIds: { R: 2, D: 0, L: 0, Q: 0 }, saveId: 's2', session: 'caa2d2e4', day: '2026-11-24', updated: 'u', by: 'person', personMessages: 40 })
  expect(g.log.some(l => l.startsWith('restored from the ledger:') && l.includes('R2'))).toBe(true)
})

test('v2 end to end: a draft without Rules writes the previous Rules word for word and says so', async () => {
  const f = fake(v2([row('R1', 'Ask before committing.')], 'R1'))
  f.files[PATH] += ['', '## Rules', '- Mock first, because building without it drifted.', '- One writer per file, because parallel writers collide.', ''].join(NL)
  const draft = ['# T', '', '## Now', 'Working.', '', '## Rulings', '- [R1]', ''].join(NL)
  diag.compacts = []
  const r = await save(f, draft)
  expect(r.ok).toBe(true)
  const written = f.files[PATH]!
  expect(written).toContain(['## Rules', '- Mock first, because building without it drifted.', '- One writer per file, because parallel writers collide.'].join(NL))
  expect(written).toContain(['## Changed since last save', '- Rules carried forward from the previous save'].join(NL))
  expect(diag.compacts.some(c => c.result.startsWith('save guard: Rules carried forward from the previous save'))).toBe(true)
})

test('a save without format: 2 is read as a plain v2 save: no migration, no snapshot, missing keys defaulted', async () => {
  const plain = ['---', 'title: "Old"', 'created: 2026-11-20T10:00:00+02:00', '---', '# Old', '', '## Modus operandi', '- Read, check, edit.', '', '## Rulings', '- "keep it short" (2026-11-20)', ''].join(NL)
  const f = fake({ [PATH]: plain })
  const r = await save(f, doc('## State', '- Done: x'))
  expect(r.ok).toBe(true)
  expect(f.files[PATH]).toBe(r.text)
  expect(r.text).toContain(`${NL}format: 2${NL}save: 1${NL}---`)
  expect(/^created: (.+)$/m.exec(r.text)![1]).toBe('2026-11-20T10:00:00+02:00')
  expect(Object.keys(f.files).some(k => /\/history\//.test(k))).toBe(false)
  expect(Object.keys(f.files).some(k => /\.notes\.md$/.test(k))).toBe(false)
  // Old headings are not aliases any more: nothing in them becomes an id.
  expect(rowsOf(f).length).toBe(0)
  expect(r.text).not.toContain('- [R1]')
})
