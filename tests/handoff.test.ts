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

import { saveFolder } from '../hooks/core'
import { rankHandoffSkills, resumePrompt, SKILL_CAP } from '../hooks/handoff'
import { pickSaves, titleOf } from '../hooks/saves'

test('handoff skills: handoff names first, built-ins and savepoint left out', () => {
  const list = [
    { name: 'compact', source: 'builtin' },
    { name: 'save', source: 'plugin', plugin: 'savepoint' },
    { name: 'deploy', description: 'ship it', source: 'user' },
    { name: 'my-checkpoint', description: 'save state', source: 'user' },
    { name: 'team-handoff', description: 'hand the arc over', source: 'user' },
    { name: 'notes', description: 'write a re-primer', source: 'plugin', plugin: 'x' },
  ]
  expect(rankHandoffSkills(list).map(c => c.name)).toEqual(['team-handoff', 'my-checkpoint', 'notes'])
})

test('handoff skills are capped', () => {
  const many = Array.from({ length: 40 }, (_, i) => ({ name: `handoff-${String(i).padStart(2, '0')}`, source: 'user' }))
  expect(rankHandoffSkills(many).length).toBe(SKILL_CAP)
})

test('the resume prompt names the save with Windows separators', () => {
  expect(resumePrompt('D:/a/.claude/reprimers/x.md')).toBe('Continue from my save: D:\\a\\.claude\\reprimers\\x.md')
})

test('save folder: project when inside one, global otherwise, custom kept', () => {
  const home = 'C:/Users/a/'
  expect(saveFolder('auto', 'D:/work/app', home)).toBe('D:/work/app/.claude/savepoints')
  expect(saveFolder('auto', 'C:/Users/A', home)).toBe('C:/Users/a/.claude/savepoints')
  expect(saveFolder('auto', '', home)).toBe('C:/Users/a/.claude/savepoints')
  expect(saveFolder('auto', 'C:/Users/a/.claude/spares/spare-x', home)).toBe('C:/Users/a/.claude/savepoints')
  expect(saveFolder('notes/saves', 'D:/work/app', home)).toBe('D:/work/app/notes/saves')
  expect(saveFolder('E:/vault/saves/', 'D:/work/app', home)).toBe('E:/vault/saves')
})

test('saves list: only saves, newest first; title from the heading', () => {
  const list = [
    { kind: 'file', name: '2026-11-20-aaaa1111.md', mtimeMs: 1 },
    { kind: 'file', name: '2026-11-21-bbbb2222.md', mtimeMs: 3 },
    { kind: 'file', name: '2026-11-21-bbbb2222.notes.md', mtimeMs: 4 },
    { kind: 'file', name: '2026-11-21-bbbb2222.tail.md', mtimeMs: 5 },
    { kind: 'file', name: '.gitignore', mtimeMs: 6 },
    { kind: 'dir', name: 'archive', mtimeMs: 7 },
  ]
  expect(pickSaves(list).map(x => x.name)).toEqual(['2026-11-21-bbbb2222.md', '2026-11-20-aaaa1111.md'])
  expect(titleOf('# Band art round six\n`Session x`', 'f.md')).toBe('Band art round six')
  expect(titleOf('no heading', 'f.md')).toBe('f.md')
})
