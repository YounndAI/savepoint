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
import { nativePath, winPath } from '../hooks/core'
import { isStaleMark, resumePrompt, textHash, turnMark } from '../hooks/handoff'
import { isSameSave, newSessionPrompt } from '../hooks/hop'
import { isSavePath } from '../hooks/open'
import { ledgerDamage, parseLedger } from '../hooks/ledger'
import { recoverStaged, saveWriteRefusal, stagedPathOf, stagedText } from '../hooks/vault'

const NL = String.fromCharCode(10)
const BS = String.fromCharCode(92)

test('macOS and Linux paths keep their slashes in every line savepoint writes', () => {
  expect(winPath('/srv/p/.claude/savepoints/2026-12-03-1a2b3c4d.md')).toBe('/srv/p/.claude/savepoints/2026-12-03-1a2b3c4d.md')
  expect(resumePrompt('/opt/s/.claude/savepoints/a.md')).toBe('Continue from my save: /opt/s/.claude/savepoints/a.md')
  expect(newSessionPrompt('/opt/s/.claude/savepoints/a.md').endsWith('/opt/s/.claude/savepoints/a.md')).toBe(true)
  expect(isSavePath(resumePrompt('/opt/s/.claude/savepoints/a.md').slice('Continue from my save: '.length))).toBe(true)
})

test('Windows paths still get backslashes, drive and network share alike', () => {
  expect(winPath('D:/agent-spaces/.claude/savepoints/a.md')).toBe(['D:', 'agent-spaces', '.claude', 'savepoints', 'a.md'].join(BS))
  expect(winPath(`${BS}${BS}server${BS}share/a.md`)).toBe(`${BS}${BS}server${BS}share${BS}a.md`)
  expect(winPath('//srv/a.md')).toBe('//srv/a.md')
})

test('a line copied by an older version, with a POSIX path in backslashes, reads as the POSIX path', () => {
  expect(nativePath(`${BS}srv${BS}p${BS}a.md`)).toBe('/srv/p/a.md')
  expect(nativePath('D:/x/a.md')).toBe('D:/x/a.md')
  expect(nativePath(`${BS}${BS}server${BS}a.md`)).toBe(`${BS}${BS}server${BS}a.md`)
})

test('a Windows ".." step is refused like a POSIX one', async () => {
  const $ = { fs: { stat: async () => null } }
  expect(await saveWriteRefusal($, `D:${BS}s${BS}..${BS}x${BS}a.md`)).not.toBeNull()
  expect(await saveWriteRefusal($, 'D:/s/../x/a.md')).not.toBeNull()
})

const row = (id: string, extra: Record<string, unknown> = {}) => JSON.stringify({ id, kind: id[0], text: 't', status: 'active', location: 'save', ...extra })

test('damaged ledger lines are named by line number; good lines pass', () => {
  const text = [row('R1'), '{"id":"R2","kind":"R"', row('D3', { status: 'gone' }), '', row('L4', { kind: 'R' }), row('Q5')].join(NL)
  expect(ledgerDamage(text)).toEqual([2, 3, 5])
  expect(ledgerDamage([row('R1'), row('D2')].join(NL))).toEqual([])
})

test('ids past 9999 are read back', () => {
  expect(parseLedger([row('R10000'), row('D123456')].join(NL)).map(r => r.id)).toEqual(['R10000', 'D123456'])
})

test('a ticket compares the save words, not the file time', () => {
  const tk: any = { path: 'D:/s/a.md', text: 'one', mtimeMs: 1 }
  expect(isSameSave(tk, { size: 3, mtimeMs: 1 }, 'two')).toBe(false)
  expect(isSameSave(tk, { size: 3, mtimeMs: 999_999 }, 'one')).toBe(true)
  expect(textHash('one')).not.toBe(textHash('two'))
})

function fakeFs(files: Record<string, string>, mtimes: Record<string, number>) {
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
      stat: async (p: string) => (p in files ? { kind: 'file', mtimeMs: mtimes[p] ?? 1, size: files[p]!.length } : null),
    },
  }
  return $
}

test('a leftover staged copy never replaces a save edited after it', async () => {
  const path = 'D:/s/a.md'
  const staged = stagedPathOf(path)
  const files: Record<string, string> = { [path]: '# newer, edited by hand', [staged]: stagedText('# older') }
  const $ = fakeFs(files, { [staged]: 100, [path]: 100_000 })
  expect(await recoverStaged($, path)).toBe(false)
  expect(files[path]).toBe('# newer, edited by hand')
  expect(files[staged]).toBe('')
})

test('a torn save is still put back from its staged copy', async () => {
  const path = 'D:/s/a.md'
  const staged = stagedPathOf(path)
  const files: Record<string, string> = { [path]: '# whole sa', [staged]: stagedText('# whole save') }
  const $ = fakeFs(files, { [staged]: 100, [path]: 200 })
  expect(await recoverStaged($, path)).toBe(true)
  expect(files[path]).toBe('# whole save')
})

test('a save older than its staged copy is put forward', async () => {
  const path = 'D:/s/a.md'
  const staged = stagedPathOf(path)
  const files: Record<string, string> = { [path]: '# previous save', [staged]: stagedText('# next save') }
  const $ = fakeFs(files, { [staged]: 300, [path]: 200 })
  expect(await recoverStaged($, path)).toBe(true)
  expect(files[path]).toBe('# next save')
})

test('a save written by hand a minute after its staged copy keeps its cut, even when the cut is a prefix', async () => {
  const path = 'D:/s/a.md'
  const staged = stagedPathOf(path)
  const files: Record<string, string> = { [path]: '# save', [staged]: stagedText(`# save${NL}${NL}## Notes`) }
  const $ = fakeFs(files, { [staged]: 100, [path]: 60_100 })
  expect(await recoverStaged($, path)).toBe(false)
  expect(files[path]).toBe('# save')
})

test('a save that cannot be read keeps its staged copy for later', async () => {
  const path = 'D:/s/a.md'
  const staged = stagedPathOf(path)
  const files: Record<string, string> = { [staged]: stagedText('# next') }
  const $: any = fakeFs(files, {})
  $.fs.exists = async () => true
  expect(await recoverStaged($, path)).toBe(false)
  expect(files[staged]).toBe(stagedText('# next'))
})

test('the freshness mark counts the person messages and notices a different last one', () => {
  const msgs = [
    { role: 'user', text: 'plan the launch' },
    { role: 'assistant', text: 'ok' },
    { role: 'user', text: '/compact' },
    { role: 'user', text: 'Continue from my save.' },
    { role: 'user', text: '/home/x/notes.md is the file' },
    { role: 'user', text: '   ' },
  ]
  const mark = turnMark(msgs)!
  expect(mark.n).toBe(2)
  const bank: any = { savedTurns: mark.n, savedLast: mark.last }
  expect(isStaleMark(bank, mark)).toBe(false)
  expect(isStaleMark(bank, turnMark([...msgs, { role: 'user', text: 'drop the export step' }]))).toBe(true)
  expect(isStaleMark(bank, turnMark([{ role: 'user', text: 'summary of the chat' }]))).toBe(true)
  expect(isStaleMark({} as any, mark)).toBe(false)
})
