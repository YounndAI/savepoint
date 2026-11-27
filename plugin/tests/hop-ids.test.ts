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
import { hopOf } from '../hooks/session-view'
import { HOP_DISK, hopDisk, hopId, hopLabel, kindLabel, type HopId } from '../hooks/views'
import { linkHop } from '../hooks/vault'

// Session kinds and hops are ids in code; session notes on disk keep the
// English words they always had, read and written at the file boundary.

test('hop ids write the old English words and read them back', () => {
  expect(hopDisk('clear')).toBe('clear and continue')
  expect(hopDisk('new')).toBe('new session')
  expect(hopDisk('restore')).toBe('restore by wording')
  expect(hopDisk(null)).toBe('')
  for (const id of Object.keys(HOP_DISK) as HopId[]) expect(hopId(hopDisk(id))).toBe(id)
  expect(hopId('Clear and continue')).toBe('clear')
  expect(hopId('something else')).toBe(null)
  expect(hopLabel('clear')).toBe('Clear and continue')
  expect(hopLabel('clear and continue')).toBe('Clear and continue')
  expect(hopLabel('restore')).toBe('Restore by wording')
  expect(hopLabel('a handmade word')).toBe('A handmade word')
  expect(kindLabel('here', false)).toBe('this session')
})

test('a session note line with the English words reads as the id', () => {
  const h = hopOf('- [[session-ffff0000]] · new session · 2026-11-21 08:00', 'abcd1234', 'Came from')!
  expect(h.hop).toBe('new')
  const old = hopOf('- [[session-ffff0000]] · restore by wording · 2026-11-21 08:00', 'abcd1234', 'Came from')!
  expect(old.hop).toBe('restore')
})

test('linkHop writes the English words into the session note', async () => {
  const files: Record<string, string> = {
    'D:/s/2026-11-21-ffff0000.md': '# T\n',
    'D:/s/session-ffff0000.md': '# Session\n\n## Continued in\n- none yet\n',
  }
  const $: any = {
    fs: {
      read: async (p: string) => (p in files ? files[p] : null),
      write: async (p: string, s: string) => { files[p] = s },
      exists: async (p: string) => p in files,
    },
  }
  await linkHop($, 'D:/s/2026-11-21-ffff0000.md', 'abcd1234', hopDisk('clear'))
  expect(files['D:/s/session-ffff0000.md']).toContain('[[session-abcd1234]] · clear and continue · ')
  const line = files['D:/s/session-ffff0000.md']!.split('\n').find(l => l.includes('abcd1234'))!
  expect(hopOf(line, 'ffff0000', 'Continued in')!.hop).toBe('clear')
})
