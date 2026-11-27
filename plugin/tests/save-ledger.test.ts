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
import { checkFolder, gitRootOf, linkInChain } from '../hooks/folders'
import { resumePrompt } from '../hooks/handoff'
import { isSaveFilePath, savePathOf } from '../hooks/hop'
import { hashOf, itemKey, itemsOf, ledgerPathOf, marksOf, parseLedger, restoreText, RESTORE_MAX, serializeRows, stripMarks, type Row } from '../hooks/ledger'
import { S } from '../hooks/shared'
import { commitSave, crashAt, ledgerRowsFor, recoverStaged, resetPendingForTest, stagedBody, stagedPathOf, stagedText, ARCHIVE_PENDING_KEY } from '../hooks/vault'


const NL = String.fromCharCode(10)

const FOLDER = 'D:/work/demo/.claude/savepoints'

const PATH = `${FOLDER}/2026-11-23-1a2b3c4d.md`

const LEDGER = `${FOLDER}/ledger/1a2b3c4d.jsonl`

const AT = Date.parse('2026-11-24T04:10:00+02:00')

function fake(files: Record<string, string> = {}, links: string[] = []) {
  const store: Record<string, unknown> = {}
  const norm = (p: string) => p.replace(/\\/g, '/')
  const hooks: { onRead?: (p: string) => void; onWrite?: (p: string, t: string) => string } = {}
  const $ = {
    fs: {
      read: async (p: string) => {
        const k = norm(p)
        hooks.onRead?.(k)
        if (!(k in files)) throw new Error('ENOENT')
        return files[k]
      },
      write: async (p: string, t: string) => {
        const k = norm(p)
        files[k] = hooks.onWrite ? hooks.onWrite(k, t) : t
      },
      exists: async (p: string) => norm(p) in files || Object.keys(files).some(f => f.startsWith(`${norm(p)}/`)),
      list: async (d: string) => {
        const k = `${norm(d)}/`
        return Object.keys(files).filter(f => f.startsWith(k) && !f.slice(k.length).includes('/')).map(f => ({ name: f.slice(k.length), kind: 'file', mtimeMs: 1 }))
      },
      stat: async (p: string) => {
        const k = norm(p).replace(/\/+$/, '')
        if (links.includes(k)) return { isLink: true, kind: 'directory', mtimeMs: 1 }
        if (k in files) return { kind: 'file', mtimeMs: 1 }
        if (Object.keys(files).some(f => f.startsWith(`${k}/`))) return { kind: 'directory', mtimeMs: 1 }
        return null
      },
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
  return { $, files, store, hooks }
}

function row(id: string, text: string, status: Row['status'] = 'active', extra: Partial<Row> = {}): Row {
  return { id, kind: id[0] as Row['kind'], text, date: '2026-11-24', status, location: status === 'active' ? 'save' : 'archive', by: 'person', session: '1a2b3c4d', updated: '2026-11-24T04:00:00+02:00', hash: hashOf(itemKey(text)), save: 'seed', ...extra }
}

function v2Text(ids: string, body: string[] = []) {
  return ['---', 'title: "T"', 'created: 2026-11-23T14:50:13+02:00', 'modified: 2026-11-24T03:00:00+02:00', 'tags: ["a"]', 'purpose: "p"', 'topic: "savepoint session"', `meta: {map: "[[demo-savepoints-map]]", session: "1a2b3c4d", session_note: "[[session-1a2b3c4d]]", lineage: "1a2b3c4d", ids: "${ids}"}`, 'format: 2', 'save: 3', '---', '# T', ...body, ''].join(NL)
}

const v2 = (rows: Row[], ids = '') => ({ [PATH]: v2Text(ids), [LEDGER]: serializeRows(rows) })

const doc = (...l: string[]) => ['# T', '> **Now:** n.', '', ...l].join(NL)

const rowsOf = (f: ReturnType<typeof fake>, p = LEDGER) => parseLedger(f.files[p] ?? '')

async function save(f: ReturnType<typeof fake>, draft: string, at = AT, path = PATH, earlier: string[] = []) {
  resetPendingForTest()
  return commitSave(f.$, path, draft, f.files[path] ?? '', earlier, { at, saveId: `s${at}`, facts: {}, notes: '' })
}

test('a crash after the target write leaves a whole staged copy; a torn target is put back from it by the next save', async () => {
  const f = fake(v2([row('R1', '"keep it" (2026-11-24)')], 'R1'))
  crashAt.step = `target:${PATH.split('/').pop()}`
  const r = await save(f, doc('## Rulings', '- [R1]', '- [new] "a second ruling" (2026-11-24)')).catch(e => String(e))
  crashAt.step = null
  expect(String(r)).toContain('crash after target')
  const staged = stagedBody(f.files[stagedPathOf(PATH)] ?? '')
  expect(staged).not.toBe(null)
  // The disk tore the target mid-write.
  f.files[PATH] = staged!.slice(0, 40)
  expect(await recoverStaged(f.$, PATH)).toBe(true)
  expect(f.files[PATH]).toBe(staged!)
  expect(f.files[stagedPathOf(PATH)]).toBe('')
})

test('a torn staged copy never replaces the file; the ledger is appended, never rewritten from memory', async () => {
  const f = fake(v2([row('R1', '"keep it" (2026-11-24)')], 'R1'))
  f.files[stagedPathOf(PATH)] = stagedText('new text').slice(0, 5)
  const before = f.files[PATH]
  expect(await recoverStaged(f.$, PATH)).toBe(false)
  expect(f.files[PATH]).toBe(before)
  // Another window appended a row after this save read the ledger: it stays.
  let reads = 0
  f.hooks.onRead = p => {
    if (p === LEDGER && ++reads === 2) f.files[LEDGER] += serializeRows([row('L1', 'another window learned this', 'active', { save: 'other' })])
  }
  const r = await save(f, doc('## Rulings', '- [R1]', '- [new] "second" (2026-11-24)'))
  expect(r.ok).toBe(true)
  const ids = rowsOf(f).map(x => x.id)
  expect(ids).toContain('L1')
  expect(ids).toContain('R2')
})

test('a failed first save writes no empty living file', async () => {
  const f = fake({})
  f.hooks.onWrite = (p, t) => (p === PATH ? t.slice(0, 10) : t)
  const r = await save(f, doc('## Rulings', '- [new] "first" (2026-11-24)')).catch(() => null)
  expect(r === null || r.ok === false).toBe(true)
  expect(f.files[PATH] === undefined || f.files[PATH] !== '').toBe(true)
  // The staged copy holds the whole save for the next attempt.
  expect(stagedBody(f.files[stagedPathOf(PATH)] ?? '')).toContain('"first"')
})

test('a folder move copies the lineage ledger and never reuses an id', async () => {
  const old = fake(v2([row('R1', '"one" (2026-11-24)'), row('R2', '"two" (2026-11-24)')], 'R2'))
  const NEW = 'D:/work/other/saves'
  const NEWPATH = `${NEW}/2026-11-23-1a2b3c4d.md`
  S.folderMovedFrom = PATH
  try {
    const r = await save(old, doc('## Rulings', '- [new] "three" (2026-11-24)'), AT, NEWPATH, [old.files[PATH]!])
    expect(r.ok).toBe(true)
    const rows = rowsOf(old, `${NEW}/ledger/1a2b3c4d.jsonl`)
    expect(rows.map(x => x.id)).toEqual(['R1', 'R2', 'R3'])
    expect(r.text).toContain('- [R3] "three"')
    expect(r.text).toContain('- [R1] "one"')
  } finally {
    S.folderMovedFrom = null
  }
})

test('a v2 save with ids and no ledger refuses the save instead of starting fresh', async () => {
  const f = fake({ [PATH]: v2Text('R4', ['## Rulings', '- [R4] "kept"']) })
  const r = await save(f, doc('## Rulings', '- [new] "fresh" (2026-11-24)')).catch(e => String(e))
  expect(String(r)).toContain('ledger of this save is missing')
  expect(f.files[LEDGER]).toBeUndefined()
})

test('two saves at once get distinct ids for distinct texts', async () => {
  const f = fake(v2([row('R1', '"one" (2026-11-24)')], 'R1'))
  resetPendingForTest()
  const [a, b] = await Promise.all([
    commitSave(f.$, PATH, doc('## Rulings', '- [R1]', '- [new] "from window A" (2026-11-24)'), f.files[PATH]!, [], { at: AT, saveId: 'sA', facts: {}, notes: '' }),
    commitSave(f.$, PATH, doc('## Rulings', '- [R1]', '- [new] "from window B" (2026-11-24)'), f.files[PATH]!, [], { at: AT + 1000, saveId: 'sB', facts: {}, notes: '' }),
  ])
  expect(a.ok && b.ok).toBe(true)
  const st = itemsOf(rowsOf(f))
  const idA = [...st.values()].find(i => i.text.includes('window A'))!.id
  const idB = [...st.values()].find(i => i.text.includes('window B'))!.id
  expect(idA).not.toBe(idB)
  // One first row per id.
  const firsts = new Map<string, string>()
  for (const r of rowsOf(f)) if (!firsts.has(r.id)) firsts.set(r.id, r.text)
  expect(new Set(firsts.keys()).size).toBe(firsts.size)
})

test('an id another writer took between draft and write is minted again', async () => {
  const f = fake(v2([row('R1', '"one" (2026-11-24)')], 'R1'))
  let reads = 0
  f.hooks.onRead = p => {
    if (p === LEDGER && ++reads === 2) f.files[LEDGER] += serializeRows([row('R2', '"the other window took R2"', 'active', { save: 'other' })])
  }
  const r = await save(f, doc('## Rulings', '- [R1]', '- [new] "mine" (2026-11-24)'))
  expect(r.ok).toBe(true)
  const st = itemsOf(rowsOf(f))
  expect(st.get('R2')!.text).toContain('other window')
  expect([...st.values()].find(i => i.text.includes('"mine"'))!.id).toBe('R3')
})

test('a lineage that is not an id or a safe slug never becomes a path', async () => {
  expect(() => ledgerPathOf(FOLDER, '../../evil')).toThrow()
  expect(() => ledgerPathOf(FOLDER, 'a/b')).toThrow()
  expect(ledgerPathOf(FOLDER, '1a2b3c4d')).toBe(LEDGER)
  const f = fake({ [PATH]: v2Text('').replace('lineage: "1a2b3c4d"', 'lineage: "../../x"') })
  const r = await save(f, doc('## Rulings', '- [new] "a" (2026-11-24)')).catch(e => String(e))
  expect(String(r)).toContain('lineage id not valid')
  expect(Object.keys(f.files).some(k => k.includes('/x.jsonl'))).toBe(false)
})

test('a known ruling with a new quote opens a question instead of aborting the save', async () => {
  const f = fake(v2([row('R1', '"walk everywhere" (2026-11-24)')], 'R1'))
  const r = await save(f, doc('## Rulings', '- [R1] "walk everywhere" and "take the tram on rainy days" (2026-11-24)'))
  expect(r.ok).toBe(true)
  expect(r.text).toContain('[conflict] R2 and R1 read alike but quote differently')
  expect(r.text).toContain('- [R1] "walk everywhere" (2026-11-24)')
})

test('a ruling that quotes "(done)" stays active; ruling text keeps "](" as written', async () => {
  expect(marksOf('"mark it (done) when shipped" (2026-11-24)').done).toBe(undefined)
  expect(marksOf('"ship it" (2026-11-24) (done)').done).toBe(true)
  expect(stripMarks('"say (done) here" (2026-11-24)')).toBe('"say (done) here" (2026-11-24)')
  const f = fake(v2([], ''))
  const r = await save(f, doc('## Rulings', '- [new] "mark it (done) when shipped" (2026-11-24)', '- [new] "see [the guide](docs/guide.md)" (2026-11-24)'))
  expect(r.ok).toBe(true)
  expect(r.text).toContain('- [R1] "mark it (done) when shipped" (2026-11-24)')
  expect(r.text).toContain('[the guide](docs/guide.md)')
  expect(itemsOf(rowsOf(f)).get('R1')!.status).toBe('active')
})

test('"newer wins" keeps the older active with a scope; split scope beats a "newer" word; the scope survives later rows', async () => {
  const rows = [row('R1', '"No car" (2026-11-24)'), row('R3', '"Hire a car for Sintra" (2026-11-24)')]
  const f = fake(v2(rows, 'R3'))
  await save(f, doc('## Rulings', '- [R3] "Hire a car for Sintra" (2026-11-24) (overlaps [R1])', '- [R1]'))
  const sp = await save(f, doc('## Open questions', '- [Q1] [conflict] R3 and R1 overlap (answered: both hold, split scope: the newer car rule only on the Sintra day)'), AT + 60_000)
  expect(sp.text).toContain('- [R3] "Hire a car for Sintra" (2026-11-24) (scope: the newer car rule only on the Sintra day)')
  expect(sp.text).toContain('- [R1] "No car" (2026-11-24)')
  expect(sp.text).not.toContain('(overlaps [R1])')
  // A later save with a status-neutral row keeps the scope.
  const later = await save(f, doc('## Rulings', '- [R3]', '- [R1]'), AT + 120_000)
  expect(later.text).toContain('(scope: the newer car rule only on the Sintra day)')
})

test('an item the ledger archived that the note lacks is queued to the Archive on the next save', async () => {
  const f = fake(v2([row('R1', '"one" (2026-11-24)'), row('L6', 'an old lesson'), row('L6', 'an old lesson', 'archived-cap')], 'R1 L6'))
  const r = await save(f, doc('## Rulings', '- [R1]'))
  expect(r.ok).toBe(true)
  const pending = JSON.stringify(f.store[ARCHIVE_PENDING_KEY] ?? {})
  expect(pending).toContain('[L6] an old lesson')
})

test('the restore leaves out items the ledger closed, sends Dropped once, and stays under the host limit', () => {
  const text = v2Text('R2 D1', ['## Rulings', '- [R1] "old"', '- [R2] "current"', '', '## Dropped', '- [D1] the ferry'])
  const rows = [row('R1', '"old"'), row('R1', '"old"', 'done'), row('R2', '"current"'), row('D1', 'the ferry')]
  const sent = restoreText(text, rows)
  expect(sent).not.toContain('[R1]')
  expect(sent).toContain('- [R2] "current"')
  expect(sent.split('- [D1] ').length - 1).toBe(1)
  const big = Array.from({ length: 400 }, (_, i) => row(`D${i + 1}`, `dropped ${i} ${'x'.repeat(400)}`))
  const huge = restoreText(v2Text('D400', ['## Dropped', '- [D1] x']), big)
  expect(huge.length).toBeLessThanOrEqual(RESTORE_MAX)
  expect(huge).toContain('[D400]')
})

test('an unreadable ledger is said in the restore, not sent as empty', async () => {
  const f = fake({ [PATH]: v2Text('R1', ['## Rulings', '- [R1] "x"']) })
  const t = f.files[PATH]!
  const r = await ledgerRowsFor(f.$, PATH, t).catch(() => null)
  expect(r).toBe(null)
  expect(restoreText(t, [], { isLedgerUnread: true })).toContain('the ledger of this save could not be read')
})

test('the copied handoff line takes the named restore; drafts and staged copies are never restored', () => {
  const p = 'D:/a/.claude/savepoints/2026-11-24-1a2b3c4d.md'
  expect(savePathOf(resumePrompt(p))?.replace(/\\/g, '/')).toBe(p)
  expect(isSaveFilePath('D:/a/.claude/savepoints/2026-11-24-1a2b3c4d.draft.md', null, '', 'D:/a')).toBe(false)
  expect(isSaveFilePath('D:/a/.claude/savepoints/2026-11-24-1a2b3c4d.md', null, '', 'D:/a')).toBe(true)
})

test('a link anywhere above the folder fails the check and refuses each write; a repo folder is warned about', async () => {
  const f = fake({ 'D:/proj/.git/HEAD': 'x', 'D:/proj/saves/keep.md': 'k' }, ['D:/proj'])
  expect(await linkInChain(f.$, 'D:/proj/saves/sub')).toBe('D:/proj')
  const check = await checkFolder(f.$, 'D:/proj/saves')
  expect(check.isOk).toBe(false)
  expect(check.lines.join(NL)).toContain('is a link')
  expect(await gitRootOf(f.$, 'D:/proj/saves')).toBe('D:/proj')
  const g = fake(v2([], ''), ['D:/work'])
  const r = await save(g, doc('## Rulings', '- [new] "a" (2026-11-24)'))
  expect(r.ok).toBe(false)
  const h = fake({ 'D:/repo/.git/HEAD': 'x', 'D:/repo/saves/a.md': 'a' })
  expect((await checkFolder(h.$, 'D:/repo/saves')).lines.join(NL)).toContain('inside the git repo')
})

test('staging: staged copies go to <save folder>/.staging, a ledger keeps its ledger/ part', () => {
  expect(stagedPathOf(PATH)).toBe(`${FOLDER}/.staging/2026-11-23-1a2b3c4d.md`)
  expect(stagedPathOf(LEDGER)).toBe(`${FOLDER}/.staging/ledger/1a2b3c4d.jsonl`)
  expect(stagedPathOf(`${FOLDER}/2026-11-23-1a2b3c4d.notes.md`)).toBe(`${FOLDER}/.staging/2026-11-23-1a2b3c4d.notes.md`)
})

test('staging: a save writes no .tmp beside the save or the ledger', async () => {
  const f = fake(v2([row('R1', '"keep it" (2026-11-24)')], 'R1'))
  const r = await save(f, doc('## Rulings', '- [R1]', '- [new] "second" (2026-11-24)'))
  expect(r.ok).toBe(true)
  expect(Object.keys(f.files).filter(k => k.endsWith('.tmp'))).toEqual([])
  expect(f.files[stagedPathOf(PATH)]).toBe('')
  expect(f.files[stagedPathOf(LEDGER)]).toBe('')
})

test('staging: a whole copy left in the old <file>.tmp is still put back; .staging wins when both are whole', async () => {
  const f = fake(v2([row('R1', '"keep it" (2026-11-24)')], 'R1'))
  f.files[`${PATH}.tmp`] = stagedText('old place')
  expect(await recoverStaged(f.$, PATH)).toBe(true)
  expect(f.files[PATH]).toBe('old place')
  expect(f.files[`${PATH}.tmp`]).toBe('')
  f.files[`${PATH}.tmp`] = stagedText('older')
  f.files[stagedPathOf(PATH)] = stagedText('newer')
  await recoverStaged(f.$, PATH)
  expect(f.files[PATH]).toBe('newer')
})

test('staging: a path inside .staging is never a save to restore', () => {
  expect(isSaveFilePath('D:/a/.claude/savepoints/.staging/2026-11-24-1a2b3c4d.md', null, '', 'D:/a')).toBe(false)
})
