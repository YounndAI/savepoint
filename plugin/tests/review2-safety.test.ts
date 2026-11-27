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
import { isBankFile } from '../hooks/core'
import { draftContext } from '../hooks/save'
import { redactKeys } from '../hooks/transcript'
import { LOCK_FILE, snapshotIfNewDay, withFolderLock } from '../hooks/vault'

function fakeFs(files: Record<string, string>, links: string[] = []) {
  const norm = (p: string) => p.replace(/\\/g, '/').replace(/\/+$/, '')
  return {
    files,
    $: {
      fs: {
        read: async (p: string) => {
          if (!(norm(p) in files)) throw new Error('ENOENT')
          return files[norm(p)]
        },
        write: async (p: string, t: string) => {
          if (links.includes(norm(p))) throw new Error('wrote through a link')
          files[norm(p)] = t
        },
        exists: async (p: string) => norm(p) in files,
        list: async () => [],
        stat: async (p: string) => (links.includes(norm(p)) ? { isLink: true, kind: 'file', mtimeMs: 1 } : norm(p) in files ? { kind: 'file', mtimeMs: Date.now() } : null),
      },
      session: { root: async () => 'D:/p', id: async () => 'abcdef12' },
      store: { get: async () => undefined, set: async () => undefined },
    },
  }
}

test('redactKeys hides env-style secrets, sk- keys and Bearer tokens', () => {
  const t = redactKeys('TYPESAFE_API_KEY=fixture_only\nDB_PASSWORD: "hunter 2"\napi_key = abc123\nkey sk-abcdefghijklmnopqrstuv\nAuthorization: Bearer abc.def.ghi123')
  expect(t.includes('fixture_only')).toBe(false)
  expect(t.includes('hunter 2')).toBe(false)
  expect(t.includes('abc123')).toBe(false)
  expect(t.includes('sk-abcdefghijklmnopqrstuv')).toBe(false)
  expect(t.includes('abc.def.ghi123')).toBe(false)
  expect(t.includes('TYPESAFE_API_KEY=[key not kept]')).toBe(true)
})

test('redactKeys leaves ordinary prose alone', () => {
  const prose = 'The key point: keep it short. Tokens spent = 480k. monkey business.'
  expect(redactKeys(prose)).toBe(prose)
  expect(redactKeys('/savepoint jev-key clear')).toBe('/savepoint jev-key clear')
})

test('draftContext redacts secrets in the previous save', () => {
  const out = draftContext({ promptPrev: 'note: GITHUB_TOKEN=ghp_secretvalue', active: '' } as any, [])
  expect(out.includes('ghp_secretvalue')).toBe(false)
})

test('only the savepoints folder and the configured save count as saving', () => {
  expect(isBankFile('D:/p/handoff.md', null, '')).toBe(false)
  expect(isBankFile('D:/p/state.md', null, '')).toBe(false)
  expect(isBankFile('D:/p/notes/my-re-prime.md', null, '')).toBe(false)
  expect(isBankFile('D:/p/.claude/savepoints/2026-11-25-abcdef12.md', null, '')).toBe(true)
  expect(isBankFile('D:/p/x/mine.md', null, 'mine.md')).toBe(true)
})

test('an unmarked save is snapshotted before a same-day rewrite', async () => {
  const today = new Date().toISOString()
  const path = 'D:/p/.claude/savepoints/2026-11-25-abcdef12.md'
  const { $, files } = fakeFs({ [path]: `---\nmodified: ${today}\n---\n# Old\n\n## Rulings\n- "keep it"\n` })
  expect(await snapshotIfNewDay($, path)).toBe(true)
  expect(Object.keys(files).some(f => f.includes('/history/'))).toBe(true)
})

test('the folder lock refuses a lock file that is a link', async () => {
  const { $ } = fakeFs({}, [`D:/f/${LOCK_FILE}`])
  let ran = false
  const r = await withFolderLock($, 'D:/f', async () => { ran = true }).then(() => 'ok', () => 'refused')
  expect(r).toBe('refused')
  expect(ran).toBe(false)
})
