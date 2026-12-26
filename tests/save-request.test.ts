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
import { SHORT_WORK_MESSAGES } from '../hooks/protocol'
import { isPersonTurn } from '../hooks/handoff'
import { refreshSession } from '../hooks/refresh'
import { bankPrompt, bankToolPrompt, submitBank } from '../hooks/save'
import { S } from '../hooks/shared'
import { gatherFacts, localDay } from '../hooks/vault'
import { draft, save, saveHost } from './fixtures/save-host'
import { HOUR, withIdle } from './fixtures/idle-host'

test('every request for a save says what day it is for the person', async () => {
  const today = () => `Today is ${localDay(Date.now())}, the person's local day.`
  expect(bankPrompt('C:/x/a.md', 'why')).toContain(today())
  expect(bankToolPrompt('C:/x/a.md', 'why')).toContain(today())
  await withIdle({}, async h => {
    const sent: string[] = []
    const complete = h.$.model.complete
    h.$.model = { ...h.$.model, complete: async (e: any) => (sent.push(String(e.prompt)), complete(e)) }
    await submitBank(h.$, 'Save requested.', true)
    await h.tick()
    expect(sent.length).toBe(1)
    expect(sent[0]).toContain(today())
    await h.cache({ ttlMs: HOUR, ttlFromEngine: true, lastMainAt: h.at() })
    h.$.session.compact = async () => ({})
    await refreshSession(h.$)
    expect(h.seen.forks.length).toBe(2)
    expect(h.seen.forks[1]).toContain('Double-check')
    for (const p of h.seen.forks) expect(p).toContain(today())
    for (const p of [...sent, ...h.seen.forks]) expect(p).toContain('never write that a date is missing')
  })
})

test("savepoint's own commands and /compact are not work, in the form Claude Code stores them; other commands are", () => {
  const typed = (name: string, args = '') => ({ role: 'user', text: `<command-name>/${name}</command-name>\n<command-message>${name}</command-message>\n<command-args>${args}</command-args>` })
  for (const n of ['save', 'save-note', 'save-settle', 'save-export', 'can-compact', 'savepoint', 'savepoint-perf', 'compact']) expect([n, isPersonTurn(typed(n))]).toEqual([n, false])
  for (const n of ['save-the-date', 'research']) expect([n, isPersonTurn(typed(n, 'the hall prices'))]).toEqual([n, true])
})

test('the request keeps what is still open, lets finished work go, and never points to an earlier save', () => {
  const p = bankPrompt('C:/x/a.md', 'why')
  expect(p).toContain('Never point to an earlier save for the details.')
  expect(p).toContain('Keep, even when nothing changed: what is open, running, unchecked, blocked, owed or forbidden')
  expect(p).toContain('Remove finished work that nothing depends on')
  expect(p).not.toContain('Keep every part of State')
  expect(p).not.toContain('delete what is stale')
})

test("the message count leaves out slash commands and savepoint's own prompts, and the short-chat rule follows it", async () => {
  const count = async (n: number) => {
    const texts = [...Array.from({ length: n }, (_, i) => `message ${i}`), '/save', '/compact now', '[savepoint save] Save requested.', 'Continue from my save: C:/x.md', ' ']
    return (await gatherFacts({ session: { root: async () => '', messages: async () => texts.map(text => ({ role: 'user', text })) } })).messages!
  }
  const was = S.sessionRoot
  S.sessionRoot = null
  try {
    for (const n of [1, SHORT_WORK_MESSAGES - 1, SHORT_WORK_MESSAGES]) {
      const messages = await count(n)
      expect(messages).toBe(n)
      const f = saveHost()
      const r = await save(f, draft('## State', '- Done: x', '', '## Rules', '- Ask first, because clients see it.'), { facts: { messages } })
      expect(r.text).toContain(` · ${n} messages`)
      expect([n, r.text.includes('## Rules')]).toEqual([n, n >= SHORT_WORK_MESSAGES])
    }
  } finally {
    S.sessionRoot = was
  }
})
