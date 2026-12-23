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

import { lastWithText, messageBlock, transcriptText } from '../hooks/transcript'

const long = 'x'.repeat(5_000)

test('the person\'s messages stay whole; long replies are cut and marked', () => {
  expect(messageBlock({ role: 'user', text: long })).toBe(`## You\n\n${long}`)
  const reply = messageBlock({ role: 'assistant', text: long }, 4_000)
  expect(reply).toContain('[... 1000 more characters not kept]')
  expect(reply.length).toBeLessThan(4_100)
})

test('tool calls show as one line; empty messages drop out', () => {
  expect(messageBlock({ role: 'assistant', text: '', toolUses: [{ name: 'Read' }, { name: 'Edit' }] })).toBe('## Claude\n\n(tools: Read, Edit)')
  expect(messageBlock({ role: 'user', text: '  ' })).toBe('')
})

test('newest first when over budget, oldest dropped with a count, order kept', () => {
  const msgs = [
    { role: 'user', text: 'first' },
    { role: 'assistant', text: 'a'.repeat(300) },
    { role: 'user', text: 'second' },
    { role: 'assistant', text: 'done' },
  ]
  const out = transcriptText(msgs, 60)
  expect(out.startsWith('[2 older messages not included]')).toBe(true)
  expect(out.indexOf('second')).toBeLessThan(out.indexOf('done'))
  expect(out).not.toContain('first')
  expect(transcriptText(msgs)).toContain('first')
})

test('lastWithText keeps only messages with text, newest n', () => {
  const msgs = [{ role: 'user', text: 'a' }, { role: 'assistant', text: '' }, { role: 'user', text: 'b' }, { role: 'assistant', text: 'c' }]
  expect(lastWithText(msgs, 2).map(m => m.text)).toEqual(['b', 'c'])
})
