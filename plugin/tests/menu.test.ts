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

import { agentsUnknown, busyAgents, isAgentRefusal, isSaveFilePath, isMyClearTicket, isMyNewTicket, isSameSave, newSessionPrompt, newSessionUrl, savePathOf, type Ticket } from '../hooks/hop'
import { isListedSave } from '../hooks/pane'
import { HOP_ARM_MS, isFlashShown } from '../hooks/model'
import { S } from '../hooks/shared'
import { isLocalFolder, isSavePath } from '../hooks/open'
import { expect, test } from 'claude-code/testing'

import { SECTION_FIELDS } from '../hooks/menu'
import { tabAt } from '../hooks/tabs'
import { notesForSave, parseNotes, rulingKey, rulingsOf, serializeNotes, upsertIndex } from '../hooks/save'
import { linkedSessions, reviewPrompt, rowOf } from '../hooks/session-view'
import { archiveKey, buildFrontmatter, fmTags, mapNameOf, localTime, mapText, parseInlineMap, sessionNoteText, splitFrontmatter, tagSlug, takeTagsLine } from '../hooks/vault'
import { pageOf, tagsOf } from '../hooks/saves'
import { readOptions } from '../hooks/core'

test('a press lands on the tab under it (fixed cells)', () => {
  const tabs = ['Saving', 'Look']
  expect(tabAt(tabs, 0, 12)).toBe('Saving')
  expect(tabAt(tabs, 11, 12)).toBe('Saving')
  expect(tabAt(tabs, 12, 12)).toBe('Look')
  expect(tabAt(tabs, 23, 12)).toBe('Look')
  expect(tabAt(tabs, 24, 12)).toBe(null)
  expect(tabAt(tabs, 14, 14)).toBe('Look')
})

test('notes: marked blocks keep several lines; old one-line notes still read', () => {
  const NL = String.fromCharCode(10)
  const file = ['<!-- savepoint:note id=b2 at=2026-11-22 10:00 -->', 'second', 'with a second line', '<!-- /savepoint:note -->', '', '- 2026-11-21 09:00: first note: with a colon', ''].join(NL)
  const n = parseNotes(file)
  expect(n.map(x => x.text)).toEqual(['second' + NL + 'with a second line', 'first note: with a colon'])
  expect(n[0]?.id).toBe('b2')
  expect(n[1]?.stamp).toBe('2026-11-21 09:00')
  // Written back, both become marked blocks and read the same.
  const again = parseNotes(serializeNotes(n))
  expect(again.map(x => x.text)).toEqual(n.map(x => x.text))
  expect(serializeNotes(n)).toContain('<!-- /savepoint:note -->')
  expect(notesForSave(file)).toContain('- 2026-11-22 10:00: second' + NL + '  with a second line')
})

test('save index: newest first, one row per path', () => {
  const a = { path: 'a.md', project: 'p', title: 'A', at: 1, bytes: 1 }
  const b = { path: 'b.md', project: 'p', title: 'B', at: 2, bytes: 1 }
  const rows = upsertIndex(upsertIndex(upsertIndex([], a), b), { ...a, at: 3 })
  expect(rows.map(r => r.path)).toEqual(['a.md', 'b.md'])
})

test('paging five at a time, clamped', () => {
  expect(pageOf(12, 0)).toEqual({ page: 0, pages: 3, from: 0, to: 5 })
  expect(pageOf(12, 2)).toEqual({ page: 2, pages: 3, from: 10, to: 12 })
  expect(pageOf(12, 9).page).toBe(2)
  expect(pageOf(0, 0)).toEqual({ page: 0, pages: 1, from: 0, to: 0 })
})

test('every menu setting is an option savepoint reads back unchanged', () => {
  for (const fields of Object.values(SECTION_FIELDS)) {
    for (const f of fields) {
      for (const [value] of f.options) {
        const typed = f.isNumber ? Number(value) : value
        expect((readOptions({ [f.field]: typed }) as any)[f.field]).toBe(typed)
      }
    }
  }
})


test('Open takes only a local Markdown file, never a URL or a network share', () => {
  const win = (p: string) => p.replace(/\//g, String.fromCharCode(92))
  expect(isSavePath('D:/work/project/.claude/savepoints/2026-11-22-x.md')).toBe(true)
  expect(isSavePath(win('D:/work/project/.claude/savepoints/2026-11-22-x.md'))).toBe(true)
  expect(isSavePath(win('//server/share/savepoints/x.md'))).toBe(false)
  expect(isSavePath('//server/savepoints/x.md')).toBe(false)
  expect(isSavePath('https://example.com/savepoints/x.md')).toBe(false)
  expect(isSavePath('file:///C:/savepoints/x.md')).toBe(false)
  expect(isSavePath('D:/work/project/.claude/savepoints/x.exe')).toBe(false)
  expect(isSavePath('C:/work/demo/session-archive/2026-11-22-x.md')).toBe(true) // a custom save folder
})

test('New chat is armed exactly while "Press again" is drawn; other confirmations still last 5 s', () => {
  const at = (ago: number, id: string) => {
    S.flash = { id, label: 'x', at: Date.now() - ago, kind: 'info' }
    return isFlashShown()
  }
  expect(at(10_000, 'hop')).toBe(true) // drawn, so a second press runs the hop
  expect(at(HOP_ARM_MS + 1_000, 'hop')).toBe(false) // gone, so a press only re-arms
  expect(at(10_000, 'copy')).toBe(false)
  expect(at(2_000, 'copy')).toBe(true)
  S.flash = null
})

test('Open trusts only saves listed on screen, in any save folder', () => {
  const row = (path: string) => ({ path, name: 'x.md', title: 'x', mtimeMs: 0, bytes: 1, project: 'p' })
  S.paneSaves = { rows: [row('C:/work/demo/session-archive/2026-11-22-a.md')], count: 1, folder: 'C:/work/demo/session-archive', page: 0, pages: 1, latestMs: null, rev: 1 }
  expect(isListedSave('C:/work/demo/session-archive/2026-11-22-a.md')).toBe(true)
  expect(isListedSave('C:/work/demo/session-archive/other.md')).toBe(false)
  S.paneSaves = null
})

test('Open refuses scheme paths without slashes, dot-dot segments, and folders that are not local', () => {
  expect(isSavePath('file:C:/work/savepoints/x.md')).toBe(false)
  expect(isSavePath('https:example.com/savepoints/x.md')).toBe(false)
  expect(isSavePath('C:/work/../elsewhere/savepoints/x.md')).toBe(false)
  expect(isSavePath('C:/work/.claude/savepoints/2026-11-22-x.md')).toBe(true)
  expect(isLocalFolder('C:/work/.claude/savepoints')).toBe(true)
  expect(isLocalFolder('//server/share')).toBe(false)
  expect(isLocalFolder('https://example.com')).toBe(false)
  expect(isLocalFolder('')).toBe(false)
})

test('a continue ticket is taken only by the chat or new session it was meant for', () => {
  const now = 1_000_000
  const clear: Ticket = { path: 'C:/p/.claude/savepoints/x.md', armedAt: now, root: 'C:/p', mode: 'clear', nonce: 'n1', from: 's1' }
  expect(isMyClearTicket(clear, 'n1')).toBe(true)
  expect(isMyClearTicket(clear, 'n2')).toBe(false) // another chat's /clear in the same project
  expect(isMyClearTicket(clear, null)).toBe(false)
  const fresh: Ticket = { ...clear, mode: 'new' }
  expect(isMyNewTicket(fresh, 's2', 0, 'C:/p', now + 30_000)).toBe(true)
  expect(isMyNewTicket(fresh, 's1', 0, 'C:/p', now + 30_000)).toBe(false) // the chat that asked
  expect(isMyNewTicket(fresh, 's2', 3, 'C:/p', now + 30_000)).toBe(false) // a session already under way
  expect(isMyNewTicket(fresh, 's2', 0, 'C:/other', now + 30_000)).toBe(false)
  expect(isMyNewTicket(fresh, 's2', 0, 'C:/p', now + 601_000)).toBe(false) // too late (10 min)
  expect(isMyNewTicket(clear, 's2', 0, 'C:/p', now)).toBe(false)
})

test('the new-session link is the documented claude://code/new form, values encoded', () => {
  expect(newSessionUrl('C:/Projects/demo')).toBe('claude://code/new?folder=C%3A%2FProjects%2Fdemo')
  expect(newSessionUrl('C:/Projects/demo', 'Continue from my save.')).toBe('claude://code/new?folder=C%3A%2FProjects%2Fdemo&q=Continue%20from%20my%20save.')
})

test('a handoff carries only the save that was checked', () => {
  const t: Ticket = { path: 'C:/p/.claude/savepoints/x.md', armedAt: 0, root: 'C:/p', mode: 'clear', nonce: 'n', from: 's', mtimeMs: 50_000 }
  expect(isSameSave(t, { size: 900, mtimeMs: 52_000 })).toBe(true)
  expect(isSameSave(t, { size: 900, mtimeMs: 90_000 })).toBe(false) // replaced after the check
  expect(isSameSave(t, { size: 0, mtimeMs: 50_000 })).toBe(false) // emptied
  expect(isSameSave(t, null)).toBe(false) // removed
})

test('Open folder refuses ".." segments too; a malformed ticket time never counts as fresh', () => {
  expect(isLocalFolder('C:/work/../outside')).toBe(false)
  expect(isLocalFolder('C:/work/a"b')).toBe(false) // a quote would split the Explorer argument
  const t: Ticket = { path: 'C:/p/.claude/savepoints/x.md', armedAt: Number('soon'), root: 'C:/p', mode: 'new', nonce: 'n', from: 's1' }
  expect(isMyNewTicket(t, 's2', 0, 'C:/p', 1_000)).toBe(false)
})

test('the New session link fills in a first message that names the save', () => {
  const p = newSessionPrompt('D:/work/project/.claude/savepoints/2026-11-23-abcd.md')
  expect(p.startsWith('Continue from my save: ')).toBe(true)
  expect(p).toContain('2026-11-23-abcd.md')
})

test('a New session ticket is taken only by the first message the link filled in', () => {
  const path = 'D:/work/project/.claude/savepoints/2026-11-23-abcd.md'
  expect(savePathOf(newSessionPrompt(path))).toBe(newSessionPrompt(path).slice('Continue from my save: '.length))
  expect(savePathOf('fix the login bug')).toBe(null) // a session opened by hand
  expect(savePathOf('Continue from my save.')).toBe(null) // the Clear and continue line, not a New session one
})

test('agents that a clear could cut off: running, pending, waiting, and idle teammates', () => {
  const b = busyAgents([
    { status: 'running', kind: 'local_agent' },
    { status: 'pending', kind: 'local_agent' },
    { status: 'waiting', kind: 'local_agent' },
    { status: 'idle', kind: 'in_process_teammate' },
    { status: 'idle', kind: 'local_agent' },
    { status: 'completed', kind: 'local_agent' },
    { status: 'killed', kind: 'in_process_teammate' },
  ])
  expect(b.length).toBe(4)
})

test('the path a restore message names is its first line only', () => {
  const path = 'D:/work/project/.claude/savepoints/2026-11-23-abcd.md'
  expect(savePathOf(`Continue from my save: ${path}\nand then fix the tests`)).toBe(path)
  expect(savePathOf('Continue from my save: ')).toBe(null)
  // A full stop, or quotes and backticks around a pasted path, are not part of it.
  expect(savePathOf(`Continue from my save: ${path}.`)).toBe(path)
  expect(savePathOf(`Continue from my save: \`${path}\``)).toBe(path)
  expect(savePathOf(`Continue from my save: "${path}".`)).toBe(path)
})

test('a restore takes only a file in a savepoint saves folder', () => {
  const root = 'C:/work/app'
  expect(isSaveFilePath('C:/work/app/.claude/savepoints/2026-11-23-abcd.md', null, 'auto', root)).toBe(true)
  expect(isSaveFilePath('C:/other/.claude/savepoints/2026-11-23-abcd.md', null, 'auto', root)).toBe(true)
  expect(isSaveFilePath('C:/work/app/README.md', null, 'auto', root)).toBe(false)
  expect(isSaveFilePath('C:/work/app/notes/handoff.md', null, 'auto', root)).toBe(false)
  expect(isSaveFilePath('C:/work/app/.claude/savepoints/x.txt', null, 'auto', root)).toBe(false)
  expect(isSaveFilePath('C:/work/app/.claude/savepoints/../secret.md', null, 'auto', root)).toBe(false)
  // This session's own save, wherever it lives.
  expect(isSaveFilePath('C:/elsewhere/mine.md', 'C:/elsewhere/mine.md', 'auto', root)).toBe(true)
  // A custom folder: files directly in it.
  expect(isSaveFilePath('C:/work/app/saves/a.md', null, 'saves', root)).toBe(true)
  expect(isSaveFilePath('C:/work/app/saves/deep/a.md', null, 'saves', root)).toBe(false)
  // A fixed file: that file only.
  expect(isSaveFilePath('C:/work/app/docs/state.md', null, 'docs/state.md', root)).toBe(true)
  expect(isSaveFilePath('C:/other/docs/state.md', null, 'docs/state.md', root)).toBe(false)
})

test('an agents refusal is told apart from a missing save', () => {
  expect(isAgentRefusal(agentsUnknown())).toBe(true)
  expect(isAgentRefusal({ why: '1 agent is still running or waiting (x). Clearing could stop it', isAgents: true })).toBe(true)
  expect(isAgentRefusal({ why: 'Save first: there are edits since the last save.', isAgents: false })).toBe(false)
})

test('tags: a save\'s Tags line, most important first, at most 8', () => {
  const NL = String.fromCharCode(10)
  expect(tagsOf(['# T', '`Session x`', 'Tags: savepoint mod · safe review · `desktop` · #rulings'].join(NL))).toEqual(['savepoint mod', 'safe review', 'desktop', 'rulings'])
  expect(tagsOf('**Tags:** a, b, c')).toEqual(['a', 'b', 'c'])
  expect(tagsOf('# no tags here')).toEqual([])
  expect(tagsOf('Tags: 1 · 2 · 3 · 4 · 5 · 6 · 7 · 8 · 9').length).toBe(8)
})

test('restore paths: sidecars are never saves; a session folder counts', () => {
  const root = 'C:/work/app'
  expect(isSaveFilePath('C:/work/app/.claude/savepoints/2026-11-23-abcd.notes.md', null, 'auto', root)).toBe(false)
  expect(isSaveFilePath('C:/work/app/.claude/savepoints/2026-11-23-abcd.tail.md', null, 'auto', root)).toBe(false)
  expect(isSaveFilePath('E:/research/saves/2026-11-23-abcd.md', null, 'auto', root, ['E:/research/saves'])).toBe(true)
  expect(isSaveFilePath('E:/research/saves/deep/x.md', null, 'auto', root, ['E:/research/saves'])).toBe(false)
})

test('agents: an unreadable row or an unknown status counts as busy', () => {
  expect(busyAgents([null, { status: 'mystery' }, { status: 'completed' }, { kind: 'local_agent', status: 'idle' }]).length).toBe(2)
})

test('restore paths: a quote is a wrapper only when closed', () => {
  expect(savePathOf("Continue from my save: 'odd/name.md")).toBe("'odd/name.md")
  expect(savePathOf('Continue from my save: <D:/a/b.md>.')).toBe('D:/a/b.md')
})

test('frontmatter: Lyt order with purpose and topic, hyphenated tags, foreign meta kept', () => {
  const NL = String.fromCharCode(10)
  const fm = buildFrontmatter({ title: 'savepoint: "Exports"', created: '2026-11-23T10:00:00Z', modified: '2026-11-23T11:00:00Z', tags: ['code sequence', 'temp-mem'].map(tagSlug), purpose: 'Keep a running list.', topic: 'savepoint session', meta: [['map', '"[[session-abcd1234]]"'], ['session', '"abcd1234"'], ['carried-from', ''], ['owner', '"alex"']] })
  const keys = fm.split(NL).filter(l => /^[a-z-]+:/.test(l)).map(l => l.split(':')[0])
  expect(keys).toEqual(['title', 'created', 'modified', 'tags', 'purpose', 'topic', 'mesh-visibility', 'weight', 'meta'])
  expect(fm).toContain('tags: ["code-sequence", "temp-mem"]')
  expect(fm).toContain('meta: {map: "[[session-abcd1234]]", session: "abcd1234", owner: "alex"}')
  const { yaml, body } = splitFrontmatter(`${fm}# T${NL}x`)
  expect(fmTags(yaml)).toEqual(['code-sequence', 'temp-mem'])
  expect(body.startsWith('# T')).toBe(true)
  expect(parseInlineMap('{a: "x, y", b: "[[z]]", c: 3}')).toEqual([['a', '"x, y"'], ['b', '"[[z]]"'], ['c', '3']])
  const t = takeTagsLine(['# T', '`Session x`', 'Tags: a · b', '> **Now:** y'].join(NL))
  expect(t.tags).toEqual(['a', 'b'])
  expect(t.body).not.toContain('Tags:')
  expect(mapNameOf('D:/work/project/.claude/savepoints')).toBe('project-savepoints-map')
})

test('session note: one timeline newest first, hops, archive; the map keeps its created date', () => {
  const note = sessionNoteText({ id8: 'abcd1234', title: 'Exports', created: '2026-11-22T09:00:00Z', purpose: 'p', about: 'Saves as notes.', now: 'Build exports.', save: '2026-11-21-abcd1234.md', mapName: 'x-savepoints-map', timeline: [{ at: 1, text: '2026-11-22 10:15 · snapshot before a compaction' }, { at: 2, text: '2026-11-23 09:00 · snapshot before a clear' }], cameFrom: ['- [[2026-11-20-ffff0000]] · clear and continue · 2026-11-21 08:00'], continuedIn: ['- [[session-eeee1111]] · new session · 2026-11-23 10:00'], archive: ['- "a" (archived 2026-11-23, from Rulings)'], tags: [] })
  expect(note).toContain('meta: {map: "[[x-savepoints-map]]", session: "abcd1234", save: "[[2026-11-21-abcd1234]]"}')
  expect(note).toContain('Up: [[x-savepoints-map]]')
  expect(note.indexOf('before a clear')).toBeLessThan(note.indexOf('before a compaction'))
  expect(note).toContain('## Archive')
  expect(note).toContain('[[session-eeee1111]] · new session')
  const map = mapText([{ name: 'session-abcd1234.md', title: 'Session abcd1234: Exports', modified: '2026-11-23T10:00:00Z' }], 'D:\\x\\.claude\\savepoints', '2026-11-01T00:00:00Z')
  expect(map).toContain('created: 2026-11-01T00:00:00Z')
  expect(map).toContain('Saves in `D:\\x\\.claude\\savepoints`.')
  expect(map).toContain('title: "Savepoints: x"')
  expect(map).toContain(`| [[session-abcd1234]] | Exports | active | ${localTime(Date.parse('2026-11-23T10:00:00Z'))} | - |`)
})

test('Session tab: timeline rows from the note, linked sessions, and the review prompt keeps the rules', () => {
  const NL = String.fromCharCode(10)
  const r = rowOf('- 2026-11-23 11:49 · snapshot before a compaction: [[history/926a41e3/2026-11-23-114937|open]] · Now then: add 456DEF', 'D:/s', '926a41e3', true)!
  expect(r.when).toBe('2026-11-23 11:49')
  expect(r.path).toBe('D:/s/history/926a41e3/2026-11-23-114937.md')
  expect(r.text).toBe('snapshot before a compaction · Now then: add 456DEF')
  expect(rowOf('- none yet', 'D:/s', 'x', true)).toBe(null)
  const body = ['## Came from', '- [[2026-11-21-ffff0000]] (session [[session-ffff0000]]) · clear and continue · 2026-11-21 08:00', '## Continued in', '- [[session-eeee1111]] · new session · 2026-11-23 10:00'].join(NL)
  expect(linkedSessions(body, 'Came from')).toEqual(['ffff0000'])
  expect(linkedSessions(body, 'Continued in')).toEqual(['eeee1111'])
  const p = reviewPrompt({ id8: 'abcd1234', savePath: 'D:/s/2026-11-23-abcd1234.md', notePath: 'D:/s/session-abcd1234.md', folder: 'D:/s' })
  expect(p).toContain('D:/s/session-abcd1234.md')
  expect(p).toContain('Dropped stays dropped')
  expect(p).toContain('ask before editing it')
})

test('archive keys use the whole text', () => {
  expect(rulingKey('- "Yes, both" (2026-11-23)')).toBe(rulingKey('- "yes,  both"'))
  expect(rulingsOf(['## Rulings', '- "a"', '## Where'].join(String.fromCharCode(10)))).toEqual(['- "a"'])
  expect(archiveKey('- "Yes" (2026-11-21) first (archived 2026-11-23, from Rulings)')).not.toBe(archiveKey('- "Yes" (2026-11-22) second'))
  expect(archiveKey('- "x y" (archived 2026-11-23: left out of a save)')).toBe(archiveKey('- "x y"'))
})

test('a timeline row never opens a path outside the saves folder', () => {
  expect(rowOf('- 2026-11-23 11:49 · snapshot: [[history/../../secret|open]]', 'D:/s', 'x', true)!.path).toBe(null)
  expect(rowOf('- 2026-11-23 11:49 · snapshot: [[C:/Windows/win|open]]', 'D:/s', 'x', true)!.path).toBe(null)
  expect(rowOf('- 2026-11-23 11:49 · snapshot: [[history/abc/2026-11-23-114937|open]]', 'D:/s', 'x', true)!.path).toBe('D:/s/history/abc/2026-11-23-114937.md')
})
