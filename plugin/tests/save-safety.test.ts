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
import { exporting, resetExportConfirmForTest, writeExport } from '../hooks/export'
import { commitSave, LOCK_FILE, resetPendingForTest, saveWriteRefusal, snapshotIfNewDay, withFolderLock } from '../hooks/vault'
import { saveTail } from '../hooks/refresh'

const NL = String.fromCharCode(10)

function fakeFs(files: Record<string, string>, extra: { links?: string[]; real?: Record<string, string> } = {}) {
  const norm = (p: string) => p.replace(/\\/g, '/').replace(/\/+$/, '')
  const writes: string[] = []
  const $ = {
    fs: {
      read: async (p: string) => {
        if (!(norm(p) in files)) throw new Error('ENOENT')
        return files[norm(p)]
      },
      write: async (p: string, t: string) => {
        writes.push(norm(p))
        files[norm(p)] = t
      },
      exists: async (p: string) => norm(p) in files,
      list: async () => [],
      stat: async (p: string) => {
        const k = norm(p)
        if ((extra.links ?? []).includes(k)) return { isLink: true, kind: 'directory', mtimeMs: 1 }
        const real = extra.real?.[k]
        if (k in files) return { kind: 'file', mtimeMs: 1, ...(real ? { realPath: real } : {}) }
        if (Object.keys(files).some(f => f.startsWith(`${k}/`))) return { kind: 'directory', mtimeMs: 1 }
        return null
      },
    },
    store: { get: async () => undefined, set: async () => undefined, delete: async () => undefined },
    ui: { toast: () => undefined },
  }
  return { $, files, writes }
}

const SAVE = ['# T', '', '## State', '- Done: x', ''].join(NL)

test('/save-export asks before replacing an existing file, then replaces on a repeat within 20 s', async () => {
  const f = fakeFs({ 'C:/out/trip.md': 'mine', 'D:/s/2026-11-23-1a2b3c4d.md': SAVE })
  exporting.text = SAVE
  exporting.savePath = 'D:/s/2026-11-23-1a2b3c4d.md'
  exporting.names = []
  resetExportConfirmForTest()
  expect((await writeExport(f.$, 'C:/out/trip.md', 1000)).text).toContain('already exists')
  expect(f.files['C:/out/trip.md']).toBe('mine')
  expect((await writeExport(f.$, 'C:/out/trip.md', 1000 + 21_000)).text).toContain('already exists')
  expect(f.files['C:/out/trip.md']).toBe('mine')
  expect((await writeExport(f.$, 'C:/out/trip.md', 1000 + 25_000)).text).toContain('Replaced')
  expect(f.files['C:/out/trip.md']).not.toBe('mine')
  // A new file is written at once.
  expect((await writeExport(f.$, 'C:/out/new.md', 2000)).text).toContain('Saved the export to')
})

test('the save itself is found by its real path, not its spelling', async () => {
  const f = fakeFs({ 'D:/s/2026-11-23-1a2b3c4d.md': SAVE, 'E:/alias/s.md': '# T' }, { real: { 'E:/alias/s.md': 'D:/s/2026-11-23-1a2b3c4d.md' } })
  exporting.text = SAVE
  exporting.savePath = 'D:/s/2026-11-23-1a2b3c4d.md'
  resetExportConfirmForTest()
  expect((await writeExport(f.$, 'E:/alias/s.md', 1000)).text).toContain('That is the save itself')
  expect((await writeExport(f.$, 'E:/alias/s.md', 2000)).text).toContain('That is the save itself')
  expect(f.files['E:/alias/s.md']).toBe('# T')
})

test('a link at .staging refuses the save before recovery or any write', async () => {
  const P = 'D:/w/.claude/savepoints/2026-11-23-1a2b3c4d.md'
  const f = fakeFs({ [P]: '# T', 'D:/w/.claude/savepoints/.staging/2026-11-23-1a2b3c4d.md': 'leftover' }, { links: ['D:/w/.claude/savepoints/.staging'] })
  expect(await saveWriteRefusal(f.$, P)).toContain('is a link')
  resetPendingForTest()
  const r = await commitSave(f.$, P, SAVE, '# T', [], { at: 1, saveId: 's1', facts: {}, notes: '' })
  expect(r.ok).toBe(false)
  expect(f.writes).toEqual([])
})

test('two windows with their own lock owners take turns through the folder lock', async () => {
  const f = fakeFs({})
  const order: string[] = []
  const run = (who: string) =>
    withFolderLock(
      f.$,
      'D:/s',
      async () => {
        order.push(`${who} in`)
        await new Promise(r => setTimeout(r, 60))
        order.push(`${who} out`)
      },
      who,
    )
  await Promise.all([run('A'), run('B')])
  expect(order.length).toBe(4)
  expect(order[0]![0]).toBe(order[1]![0])
  expect(order[1]!.endsWith('out')).toBe(true)
  expect(f.files[`D:/s/${LOCK_FILE}`]).toBe('')
})

test('a stale lock from a closed window is taken', async () => {
  const f = fakeFs({ [`D:/s/${LOCK_FILE}`]: JSON.stringify({ owner: 'gone', at: Date.now() - 60_000 }) })
  let ran = false
  await withFolderLock(f.$, 'D:/s', async () => void (ran = true), 'me')
  expect(ran).toBe(true)
})

test('snapshots and the last-messages file are never written through a linked folder', async () => {
  const save = 'D:/s/2026-11-23-1a2b3c4d.md'
  const f = fakeFs({ [save]: SAVE }, { links: ['D:/s/history'] })
  // An unmarked save always takes a snapshot before a rewrite: refused here.
  expect(await snapshotIfNewDay(f.$, save)).toBe(false)
  expect(f.writes.some(w => w.startsWith('D:/s/history'))).toBe(false)
  const g = fakeFs({ [save]: SAVE }, { links: ['D:/s'] })
  const $ = { ...g.$, session: { messages: async () => [{ role: 'user', text: 'hello' }] } }
  let err = ''
  await saveTail($, save).catch((e: any) => void (err = String(e?.message ?? e)))
  expect(err).toContain('is a link')
  expect(g.writes.length).toBe(0)
})
