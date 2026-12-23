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
import { foldRows, itemsOf, parseLedger, serializeRows, type Row } from '../hooks/ledger'
import { baseFor, baseOf, basePathOf, baseText, LEDGER_LIMITS, ledgerPartOf, stagedPathOf, stagedText, writeFinished, recoverStaged } from '../hooks/vault'
import { isStaleSave, markOf } from '../hooks/handoff'

const base = (id: string, extra: Partial<Row> = {}): Row => ({
  id,
  kind: id[0] as Row['kind'],
  text: `text of ${id}`,
  date: '2026-12-01',
  status: 'active',
  location: 'save',
  by: 'person',
  session: 'abcd1234',
  updated: '2026-12-01T10:00:00',
  hash: 'h',
  ...extra,
})

function history(): Row[] {
  const rows: Row[] = []
  for (let i = 1; i <= 40; i++) {
    rows.push(base(`R${i}`))
    if (i % 3 === 0) rows.push(base(`R${i}`, { status: 'done', updated: `2026-12-02T0${i % 9}:00:00` }))
    if (i % 5 === 0) rows.push(base(`R${i}`, { status: 'superseded', target: `R${i + 1}`, updated: '2026-12-02T11:00:00' }))
    if (i % 7 === 0) rows.push(base(`R${i}`, { location: 'archive', mark: 'archived', updated: '2026-12-02T12:00:00' }))
  }
  rows.push(base('Q1', { text: 'first question' }), base('Q1', { status: 'answered', key: 'q1-a', text: 'answered: yes' }), base('Q1', { key: 'q1-b', scope: 'split' }))
  rows.push(base('L1', { text: 'lesson' }), base('L1', { text: 'lesson, sharper' }))
  rows.push(base('D1'), base('D1', { status: 'lifted', target: 'R2' }), base('D1', { status: 'reinstated' }))
  return rows
}

const state = (rows: readonly Row[]) => JSON.stringify([...itemsOf(rows).values()].map(it => ({ ...it, first: JSON.stringify(it.first) })))
const flags = (rows: readonly Row[]) => [...new Set(rows.map(r => r.key).filter(Boolean))].sort()

test('a folded ledger replays to the same items, first rows and answer keys as its whole history', () => {
  const rows = history()
  const folded = foldRows(rows)
  expect(folded.length).toBeLessThan(rows.length)
  expect(state(folded)).toBe(state(rows))
  expect(flags(folded)).toEqual(flags(rows))
  expect(state(foldRows(folded))).toBe(state(rows))
  expect(parseLedger(serializeRows(folded)).length).toBe(folded.length)
})

function fakeFs(files: Record<string, string>) {
  const $ = {
    fs: {
      read: async (p: string) => {
        if (!(p in files)) throw new Error('ENOENT')
        return files[p]
      },
      write: async (p: string, t: string) => {
        files[p] = t
      },
      exists: async (p: string) => p in files,
      stat: async (p: string) => (p in files ? { kind: 'file', mtimeMs: 1, size: files[p]!.length } : null),
      list: async (dir: string) => Object.keys(files).filter(p => p.startsWith(`${dir}/`) && !p.slice(dir.length + 1).includes('/')).map(p => ({ name: p.slice(dir.length + 1), kind: 'file' })),
    },
    store: { get: async () => undefined, set: async () => undefined },
  }
  return $
}

function churn(): Row[] {
  const rows = history()
  for (let k = 0; k < 4; k++) for (let i = 1; i <= 40; i++) rows.push(base(`R${i}`, { status: k % 2 === 0 ? 'done' : 'active', updated: `2026-12-0${3 + k}T10:00:00` }))
  return rows
}

test('a ledger past the fold size keeps its history in a part file and folds the live file', async () => {
  const ledgerPath = 'D:/s/ledger/abcd1234.jsonl'
  const had = serializeRows(churn())
  const files: Record<string, string> = { [ledgerPath]: had }
  const $ = fakeFs(files)
  const keep = LEDGER_LIMITS.fold
  LEDGER_LIMITS.fold = had.length
  try {
    const fin: any = { text: '# save', id8: 'abcd1234', rows: [base('R41')], archived: [], ledgerPath, notePath: 'D:/s/session-abcd1234.md', checks: [], log: [], minted: ['R41'] }
    expect(await writeFinished($, 'D:/s/2026-12-03-abcd1234.md', fin, '')).toBe(true)
  } finally {
    LEDGER_LIMITS.fold = keep
  }
  expect(files[ledgerPartOf(ledgerPath, 1)]).toBe(`${had}${serializeRows([base('R41')])}`)
  const live = parseLedger(files[ledgerPath]!)
  expect(files[ledgerPath]!.length).toBeLessThan(had.length)
  expect(state(live)).toBe(state([...churn(), base('R41')]))
})

test('a staged copy records the save as it was, so a save changed later is kept at any time gap', async () => {
  const path = 'D:/s/a.md'
  const staged = stagedPathOf(path)
  const files: Record<string, string> = { [path]: '# edited by hand', [staged]: stagedText('# next'), [basePathOf(staged)]: baseText({ hash: '00000000', len: 3 }, '# next') }
  const $ = fakeFs(files)
  expect(await recoverStaged($, path)).toBe(false)
  expect(files[path]).toBe('# edited by hand')
})

test('a staged copy whose save never got written is put back, whatever the file times', async () => {
  const path = 'D:/s/a.md'
  const staged = stagedPathOf(path)
  const files: Record<string, string> = { [path]: '# before' }
  files[staged] = stagedText('# after')
  files[basePathOf(staged)] = baseText(baseOf('# before') as any, '# after')
  const $ = fakeFs(files)
  expect(await recoverStaged($, path)).toBe(true)
  expect(files[path]).toBe('# after')
  expect(files[basePathOf(staged)]).toBe('')
})

test('the staged copy keeps the trailer older versions read; the fingerprint sits beside it', () => {
  expect(/<!-- savepoint-staged [0-9a-f]{8} \d+ -->\s*$/.test(stagedText('# a'))).toBe(true)
  expect(baseFor(baseText('new', '# a'), '# a')).toBe('new')
  expect(baseFor(baseText('new', '# a'), '# b')).toBeNull()
})

test('a ledger that folding would barely shrink is appended, not folded again', async () => {
  const ledgerPath = 'D:/s/ledger/abcd1234.jsonl'
  const had = serializeRows(foldRows(history()))
  const files: Record<string, string> = { [ledgerPath]: had }
  const $ = fakeFs(files)
  const keep = LEDGER_LIMITS.fold
  LEDGER_LIMITS.fold = had.length
  try {
    const fin: any = { text: '# save', id8: 'abcd1234', rows: [base('R41')], archived: [], ledgerPath, notePath: 'D:/s/session-abcd1234.md', checks: [], log: [], minted: ['R41'] }
    expect(await writeFinished($, 'D:/s/2026-12-03-abcd1234.md', fin, '')).toBe(true)
  } finally {
    LEDGER_LIMITS.fold = keep
  }
  expect(files[ledgerPartOf(ledgerPath, 1)]).toBeUndefined()
  expect(files[ledgerPath]!.startsWith(had)).toBe(true)
})

function hostWith(rows: any[], after: (anchor: string) => any) {
  return {
    session: {
      messages: async (a?: any) => (a?.after !== undefined ? after(a.after) : a?.last !== undefined ? rows.slice(-a.last) : rows.map(r => ({ ...r, uuid: undefined }))),
    },
  }
}

test('the save-first check reads the rows after the saved row id', async () => {
  const rows = [{ role: 'user', text: 'plan it', uuid: 'u1' }, { role: 'assistant', text: 'ok', uuid: 'u2' }]
  const bank: any = { savedTurns: 1, savedLast: null, savedAnchor: 'u2' }
  expect(await isStaleSave(hostWith(rows, () => []), bank)).toBe(false)
  expect(await isStaleSave(hostWith(rows, () => [{ role: 'user', text: 'plan it', uuid: 'u3' }]), bank)).toBe(true)
  expect(await isStaleSave(hostWith(rows, () => [{ role: 'assistant', text: 'more', uuid: 'u3' }]), bank)).toBe(false)
  expect(await isStaleSave(hostWith(rows, () => ({ deny: 'compacted' })), bank)).toBe(true)
})

test('a host that ignores the row id falls back to the message count', async () => {
  const rows = [{ role: 'user', text: 'plan it', uuid: 'u1' }, { role: 'assistant', text: 'ok', uuid: 'u2' }]
  const mark = await markOf(hostWith(rows, () => rows), rows)
  expect(mark?.anchor).toBe('u2')
  const bank: any = { savedTurns: mark!.n, savedLast: mark!.last, savedAnchor: mark!.anchor }
  expect(await isStaleSave(hostWith(rows, () => rows), bank)).toBe(false)
  const more = [...rows, { role: 'user', text: 'and drop the export', uuid: 'u3' }]
  expect(await isStaleSave(hostWith(more, () => more), bank)).toBe(true)
})
