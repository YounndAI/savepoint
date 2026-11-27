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

import { resetI18nForTest, t } from '../hooks/i18n/index'
import { jevFailure, jevFailureText } from '../hooks/effort'
import Tabs from '../hooks/tabs'

// Slice 2d integration: tabs post ids, two English wording changes
// and the 402 text without money words.

function fakeSurface() {
  const posted: any[] = []
  let press: ((ev: any) => void) | null = null
  const el = (type: string) => (props: any) => ({ type, props })
  const surface: any = {
    state: undefined,
    elements: { Box: el('Box'), Text: el('Text') },
    onPointer: (fn: any) => { press = fn },
    setState: (s: any) => { surface.state = s },
    post: (m: any) => posted.push(m),
  }
  return { surface, posted, press: (x: number) => press!({ type: 'down', x, y: 0 }) }
}

test('a pressed tab posts its id, never its shown label', () => {
  const f = fakeSurface()
  Tabs({ id: 'settings', tabs: ['Salvare', 'Aspect'], ids: ['saving', 'look'], active: 'saving', text: '#fff', dim: '#888', fill: '#333', cell: 10 }, f.surface)
  f.press(15)
  expect(f.posted).toEqual([{ id: 'settings', tab: 'look' }])
  // The active tab posts nothing.
  f.press(5)
  expect(f.posted.length).toBe(1)
})

test('wording: re-reads, and the 402 text names the account, not credits', () => {
  resetI18nForTest()
  expect(t('cmd.modelSwitch', { tokens: '480k' })).toBe('Model switch: the next turn re-reads ~480k tokens')
  expect(t('cmd.resumedCold', { tokens: '480k' })).toBe('Resumed cold: the first turn re-reads ~480k tokens')
  expect(jevFailureText(402)).toBe('Jev refused the request: check your TypeSafe account (402). Haiku decides meanwhile.')
  expect(jevFailure(402)).toBe('Jev refused the request: check your TypeSafe account (402)')
  expect(jevFailure(402)).not.toContain('credit')
})
