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
import { bandButtons, bandStrip } from '../hooks/band'
import { bandHoverNow, isCompactingNow, COMPACTING_MAX_MS, TIP_MS } from '../hooks/model'
import { rulingsOf } from '../hooks/save'
import { reviewPrompt } from '../hooks/session-view'
import { S } from '../hooks/shared'
import { view, type Snapshot } from '../hooks/state'
import { archiveItems, ARCHIVE_PENDING_KEY, resetPendingForTest, snapOrder, snapshot, updateSessionNote } from '../hooks/vault'

const NL = String.fromCharCode(10)

// An in-memory $ with a file system and a store; failing paths throw on read or write.
function fake(files: Record<string, string> = {}) {
  const store: Record<string, unknown> = {}
  const readFails = new Set<string>()
  const writeFails = new Set<string>()
  const norm = (p: string) => p.replace(/\\/g, '/')
  const $ = {
    fs: {
      read: async (p: string) => {
        const k = norm(p)
        if (readFails.has(k)) throw new Error('EBUSY')
        if (!(k in files)) throw new Error('ENOENT')
        return files[k]
      },
      write: async (p: string, t: string) => {
        const k = norm(p)
        if (writeFails.has(k)) throw new Error('EACCES')
        files[k] = t
      },
      exists: async (p: string) => norm(p) in files,
      list: async (d: string) => {
        const k = `${norm(d)}/`
        return Object.keys(files).filter(f => f.startsWith(k) && !f.slice(k.length).includes('/')).map(f => ({ name: f.slice(k.length), mtimeMs: 1 }))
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
  return { $, files, store, readFails, writeFails }
}

const SAVE = 'D:/s/2026-11-23-abcd1234.md'
const NOTE = 'D:/s/session-abcd1234.md'

function snap(over: Partial<Snapshot> = {}): Snapshot {
  return { ctx: 10, cacheLeft: null, isWarming: false, edits: 0, uncommitted: 0, unchecked: 0, savedAt: null, step: null, stepIndex: null, stepCount: null, isCold: false, isModelSave: false, heldEdits: null, paused: null, failed: null, restoredAt: null, restoredFile: null, carriedFrom: null, suggest: false, savePoint: 70, at: 1_000_000, ...over }
}

test('a note that exists but cannot be read is never rebuilt from nothing', async () => {
  resetPendingForTest()
  const note = ['---', 'title: x', '---', '# Session abcd1234: T', '## Archive', '- "old ruling" (archived 2026-11-20)', ''].join(NL)
  const f = fake({ [SAVE]: '# T' + NL + '## Intent' + NL + '- x', [NOTE]: note })
  f.readFails.add(NOTE)
  await updateSessionNote(f.$, SAVE)
  expect(f.files[NOTE]).toBe(note)
})

test('queued archive items survive a failed note write and a restart, and a delete keeps them', async () => {
  resetPendingForTest()
  const f = fake({ [SAVE]: '# T' })
  f.writeFails.add(NOTE)
  await archiveItems(f.$, NOTE, ['- "gone ruling" (archived 2026-11-23, from Rulings)'])
  await updateSessionNote(f.$, SAVE)
  expect(f.files[NOTE]).toBe(undefined)
  expect(JSON.stringify(f.store[ARCHIVE_PENDING_KEY])).toContain('gone ruling')
  // A restart: memory is empty, the store still has the items.
  resetPendingForTest()
  f.writeFails.clear()
  await updateSessionNote(f.$, SAVE)
  expect(f.files[NOTE]).toContain('gone ruling')
  expect(JSON.stringify(f.store[ARCHIVE_PENDING_KEY] ?? {})).not.toContain('gone ruling')
})

test('two saves queue archive items at once and neither is lost', async () => {
  resetPendingForTest()
  const f = fake({ [SAVE]: '# T' })
  await Promise.all([archiveItems(f.$, NOTE, ['- "one"']), archiveItems(f.$, NOTE, ['- "two"'])])
  await updateSessionNote(f.$, SAVE)
  expect(f.files[NOTE]).toContain('- "one"')
  expect(f.files[NOTE]).toContain('- "two"')
})

test('a failed snapshot says so; an unchanged one is null; names sort in time order', async () => {
  resetPendingForTest()
  const f = fake({ [SAVE]: '# T' + NL + 'body' })
  f.writeFails.add('D:/s/history/abcd1234/' + 'x')
  const ok = await snapshot(f.$, SAVE, 'a test')
  expect(typeof ok).toBe('string')
  expect(await snapshot(f.$, SAVE, 'a test')).toBe(null)
  f.readFails.add(SAVE)
  expect(await snapshot(f.$, SAVE, 'a test')).toBe(false)
  expect(['a-2.md', 'a.md', 'a-10.md'].sort(snapOrder)).toEqual(['a.md', 'a-2.md', 'a-10.md'])
})

test('Compacting stops showing after its deadline if the hook never settles', () => {
  S.isCompacting = true
  S.compactingSince = 1_000
  expect(isCompactingNow(1_000 + 1_000)).toBe(true)
  expect(isCompactingNow(1_000 + COMPACTING_MAX_MS + 1)).toBe(false)
  S.isCompacting = false
})

test('a save waiting behind the current turn says it waits', () => {
  const v = view('saving', snap({ step: 'saving', isCold: true, isSaveQueued: true }))
  expect(v.sentence).toBe('Starts when Claude finishes this reply.')
  expect(v.detail).toBe('')
  expect(view('saving', snap({ step: 'saving', isCold: true })).detail).not.toContain('cache cold')
})

test('band click targets are the drawn buttons; Fresh start says it copies', () => {
  const btns = bandButtons({ id: 'save', label: 'Save' }, false, false, false)
  const s = bandStrip(btns, 90, 80, 'dark', 'menu')
  for (const r of s.regions) {
    expect(r.h).toBe(28)
    expect(r.y).toBe(26)
  }
  expect(bandButtons({ id: 'fresh-start', label: 'Fresh start' }, false, false, false)[0]!.tip).toContain('Copy')
})

test('Review names the history of the session the note belongs to', () => {
  const p = reviewPrompt({ id8: 'newnew12', savePath: SAVE, notePath: NOTE, folder: 'D:/s' })
  expect(p).toContain('history/abcd1234/')
  expect(p).not.toContain('history/newnew12/')
})

test('a band tooltip drops after TIP_MS even with no leave event (desktop sends none)', () => {
  S.bandHover = 'menu'
  S.bandHoverAt = 10_000
  expect(bandHoverNow(10_000 + 1_000)).toBe('menu')
  expect(bandHoverNow(10_000 + TIP_MS)).toBe(null)
  S.bandHover = null
})

test('real snapshot names sort in time order, a twin right after its stamp', () => {
  const names = ['2026-11-23-110000.md', '2026-11-23-090000-2.md', '2026-11-23-090000.md']
  expect([...names].sort(snapOrder)).toEqual(['2026-11-23-090000.md', '2026-11-23-090000-2.md', '2026-11-23-110000.md'])
})
