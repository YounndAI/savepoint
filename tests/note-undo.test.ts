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
import { undoLast } from '../hooks/menu'
import { addNote, listNotes, removeNote } from '../hooks/save'
import { S } from '../hooks/shared'
import { PATH, saveHost } from './fixtures/save-host'

test('a note that cannot be put back keeps its Undo and says so; the next try brings it back', async () => {
  const before = { path: S.myReprime, root: S.sessionRoot, undo: S.undo, notes: S.notes }
  const f = saveHost()
  const said: string[] = []
  const state = new Map<string, unknown>()
  Object.assign(f.$, {
    session: { root: async () => 'D:/work/book' },
    state: {
      get: async (r: any) => ({ value: state.get(r.key), version: 0 }),
      set: async (r: any, v: unknown) => (state.set(r.key, v), { isSet: true, version: 1 }),
    },
    ui: { toast: async (text: string) => void said.push(text) },
  })
  S.sessionRoot = 'D:/work/book'
  S.myReprime = PATH
  try {
    await addNote(f.$, 'Call the hall before noon.')
    const [note] = await listNotes(f.$)
    const gone = (await removeNote(f.$, note!.id))!
    S.undo = { kind: 'note', label: 'Removed', at: Date.now(), note: gone.note, index: gone.at, first: 'Call the hall before noon.' }
    const write = f.$.fs.write
    f.$.fs.write = async () => {
      throw new Error('disk full')
    }
    await undoLast(f.$)
    expect(S.undo?.note?.text).toBe('Call the hall before noon.')
    expect(said.join()).toContain('Call the hall before noon.')
    expect(await listNotes(f.$)).toEqual([])
    f.$.fs.write = write
    await undoLast(f.$)
    expect(S.undo).toBe(null)
    expect((await listNotes(f.$)).map(n => n.text)).toEqual(['Call the hall before noon.'])
  } finally {
    S.myReprime = before.path
    S.sessionRoot = before.root
    S.undo = before.undo
    S.notes = before.notes
  }
})
