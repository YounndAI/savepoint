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
import { backgroundList, checkLine, recordEdit } from '../hooks/edits'
import { bulletsOf, lineageLines, mapText, sessionNoteText, cutNow } from '../hooks/vault'
import { linkedSessions } from '../hooks/session-view'
import { getBank, S, setBank } from '../hooks/shared'
import { checkFolder, folderPathProblems, readProjectFolder, setProjectFolder } from '../hooks/folders'
import { isSaveFilePath } from '../hooks/hop'
import { isLocalFolder } from '../hooks/open'

const NL = String.fromCharCode(10)

function host(files: Record<string, string> = {}, env: Record<string, string> = {}) {
  const m = new Map<string, { value: unknown; version: number }>()
  const k = (r: any) => `${r?.plugin}/${r?.key}`
  const store: Record<string, unknown> = {}
  const norm = (p: string) => p.replace(/\\/g, '/')
  const dirs = new Set<string>()
  const fetches: any[] = []
  let reply: any = null
  const $: any = {
    state: {
      get: async (r: any) => m.get(k(r)) ?? { value: undefined, version: 0 },
      set: async (r: any, value: unknown) => {
        const v = (m.get(k(r))?.version ?? 0) + 1
        m.set(k(r), { value, version: v })
        return { isSet: true, version: v }
      },
    },
    store: {
      get: async (key: string) => store[key],
      set: async (key: string, v: unknown) => {
        store[key] = v
      },
      delete: async (key: string) => {
        delete store[key]
      },
    },
    fs: {
      read: async (p: string) => {
        if (!(norm(p) in files)) throw new Error('ENOENT')
        return files[norm(p)]
      },
      write: async (p: string, t: string) => {
        files[norm(p)] = t
      },
      exists: async (p: string) => norm(p) in files || dirs.has(norm(p)),
      stat: async (p: string) => (dirs.has(norm(p)) ? { kind: 'directory', isLink: false, mtimeMs: 1, size: 0 } : norm(p) in files ? { kind: 'file', isLink: false, mtimeMs: 1, size: 1 } : null),
      list: async () => [],
    },
    env: { get: async (n: string) => env[n] },
    session: { root: async () => 'D:/work/proj', id: async () => 'abcd1234ffff', messages: async () => [] },
    process: { run: async () => ({ code: 1, stdout: '' }) },
    ui: { toast: () => undefined },
    clock: { sleep: (_ms: number) => new Promise(() => undefined) },
    http: {
      fetch: async (url: string, init: any) => {
        fetches.push({ url, init })
        return reply
      },
    },
  }
  return { $, files, store, dirs, fetches, setReply: (r: any) => (reply = r) }
}

test('session note v2: Lineage section written; readers take Lineage and the old headings', () => {
  const note = sessionNoteText({ id8: 'abcd1234', title: 'T', created: '2026-11-22T09:00:00Z', purpose: 'p', about: 'x', now: 'n', save: '2026-11-21-abcd1234.md', mapName: 'proj-savepoints-map', timeline: [{ at: 1, text: '2026-11-22 10:15 · snapshot before a compaction: [[history/abcd1234/a|open]]' }], cameFrom: [], continuedIn: ['- [[session-eeee1111]] · new session · 2026-11-23 10:00'], archive: [], tags: [], lineage: 'abcd1234' })
  expect(note).toContain(['## Lineage', '- Came from: none', '- Continued in: [[session-eeee1111]] · new session · 2026-11-23 10:00'].join(NL))
  expect(note).not.toContain('## Came from')
  expect(note).toContain('Up: [[proj-savepoints-map]] · Status: active · Saves: 2')
  expect(note.indexOf('## Lineage')).toBeLessThan(note.indexOf('## Timeline'))
  const body = note.slice(note.indexOf('# Session'))
  expect(bulletsOf(body, 'Continued in')).toEqual(['- [[session-eeee1111]] · new session · 2026-11-23 10:00'])
  expect(bulletsOf(body, 'Came from')).toEqual([])
  expect(linkedSessions(body, 'Continued in')).toEqual(['eeee1111'])
  const old = ['## Came from', '- [[session-ffff0000]] · clear and continue · 2026-11-21 08:00', '## Continued in', '- none yet'].join(NL)
  expect(linkedSessions(old, 'Came from')).toEqual(['ffff0000'])
  expect(lineageLines('Came from', [])).toEqual(['- Came from: none'])
})

test('map v2: a table with status, local time and Now cut on a word', () => {
  const map = mapText([{ name: 'session-aaaa1111.md', title: 'Session aaaa1111: A | B', modified: '2026-11-24T01:20:39+02:00', status: 'ended', now: 'an Opus designer is drafting save format v2 into the scratchpad folder right now' }], 'C:\\work\\project\\.claude\\savepoints')
  expect(map).toContain('title: "Savepoints: project"')
  expect(map).toContain('| Session | Title | Status | Last saved | Now |')
  expect(map).toContain('| [[session-aaaa1111]] | A / B | ended |')
  expect(cutNow('an Opus designer is drafting save format v2 into the scratchpad folder right now').length).toBeLessThan(62)
  expect(cutNow('short')).toBe('short')
})

test('Facts: test and build commands give a last-check line; background work is listed', () => {
  expect(checkLine('claude plugin test .', true, new Date(2026, 10, 24, 4, 5).getTime())).toBe('test (claude) passed at 04:05')
  expect(checkLine('node tsc --noEmit -p .', false, new Date(2026, 10, 24, 4, 5).getTime())).toContain('failed')
  expect(checkLine('ls -la', true, 0)).toBe(null)
  expect(backgroundList([{ id: 'a', type: 'subagent', status: 'running', description: 'format designer' }, { id: 'b', type: 'shell', status: 'completed', command: 'x' }])).toEqual(['subagent: format designer'])
  expect(backgroundList(undefined)).toEqual([])
})

test('the turn fallback draft is not an edit and does not clear the counts', async () => {
  const { $ } = host()
  S.myReprime = 'D:/work/proj/.claude/savepoints/2026-11-24-abcd1234.md'
  await setBank($, b => ({ ...b, edits: [1, 2], agentEdits: [3], lastEditAt: 3, lastBankAt: null }))
  await recordEdit($, 'D:/work/proj/.claude/savepoints/2026-11-24-abcd1234.draft.md', 10)
  const b = await getBank($)
  expect(b.edits).toEqual([1, 2])
  expect(b.agentEdits).toEqual([3])
  expect(b.lastBankAt).toBe(null)
})

test('a save clears both edit counts, own and agent', async () => {
  const { $ } = host()
  S.myReprime = 'D:/work/proj/.claude/savepoints/2026-11-24-abcd1234.md'
  await setBank($, b => ({ ...b, edits: [], agentEdits: [], lastEditAt: null, lastBankAt: null }))
  await recordEdit($, 'D:/work/proj/src/a.ts', 1)
  await recordEdit($, 'D:/work/proj/src/b.ts', 2, true)
  let b = await getBank($)
  expect(b.edits?.length).toBe(1)
  expect(b.agentEdits?.length).toBe(1)
  await recordEdit($, S.myReprime, 5)
  b = await getBank($)
  expect(b.edits).toEqual([])
  expect(b.agentEdits).toEqual([])
  expect(b.lastBankAt).toBe(5)
  S.myReprime = null
})

test('This project folder: checked, stored per project, used for saves and restores', async () => {
  const h = host()
  S.sessionRoot = 'D:/work/proj'
  S.projectFolder = undefined
  expect(folderPathProblems('notes')).toContain('Not a full path: start with a drive or a slash, such as D:\\work\\saves.')
  expect(folderPathProblems('\\\\server\\share').length).toBeGreaterThan(0)
  expect((await checkFolder(h.$, 'Q:/nowhere/at/all')).isOk).toBe(false)
  const bad = await setProjectFolder(h.$, 'Q:/nowhere/at/all')
  expect(bad.why).toContain('did not pass')
  expect(await readProjectFolder(h.$)).toBe(null)
  h.dirs.add('D:/vault')
  const ok = await setProjectFolder(h.$, 'D:/vault/saves')
  expect(ok.why).toBe(null)
  expect(ok.check?.lines).toContain('Pass: the folder does not exist yet; the first save creates it.')
  S.projectFolder = undefined
  expect(await readProjectFolder(h.$)).toBe('D:/vault/saves')
  expect(isSaveFilePath('D:/vault/saves/2026-11-24-abcd1234.md', null, 'auto', 'D:/work/proj', ['D:/vault/saves'])).toBe(true)
  await setProjectFolder(h.$, null)
  expect(await readProjectFolder(h.$)).toBe(null)
  S.sessionRoot = null
  S.projectFolder = undefined
})

test('shared saves: one person after another through a shared folder', () => {
  // A save in a shared folder this session was set to restores; the same file is refused otherwise.
  const shared = 'D:/Sync/team/saves'
  const save = `${shared}/2026-11-24-abcd1234.md`
  expect(isSaveFilePath(save, null, 'auto', 'D:/work/proj', [shared])).toBe(true)
  expect(isSaveFilePath(save, null, 'auto', 'D:/work/proj', [])).toBe(false)
  // The settings folder set to the shared folder also counts.
  expect(isSaveFilePath(save, null, shared, 'D:/work/proj', [])).toBe(true)
  // Session notes and maps in the shared folder are never restored as saves.
  expect(isSaveFilePath(`${shared}/session-abcd1234.md`, null, shared, '', [shared])).toBe(false)
  // Network paths are refused.
  expect(isLocalFolder('\\\\server\\share\\saves')).toBe(false)
  expect(isLocalFolder('//server/share/saves')).toBe(false)
})
