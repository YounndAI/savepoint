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

import { schemeFor } from '../hooks/theme'
import { resetSchemeReports, schemeReport } from '../hooks/svg-hit'
import { noteAppScheme, schemeNow } from '../hooks/model'
import { getAppScheme, S, setAppScheme, setTheme } from '../hooks/shared'

// Appearance Match follows the desktop app's light or dark mode, read by a
// Client's matchMedia; the /config row is the fallback. Dark and Light
// ignore both.

test('Match draws the reported app scheme over the /config row', () => {
  expect(schemeFor('auto', 'dark', 'light')).toBe('light')
  expect(schemeFor('auto', 'light', 'dark')).toBe('dark')
  expect(schemeFor('auto', null, 'light')).toBe('light')
})

test('no app report: Match falls back to the row, then dark', () => {
  expect(schemeFor('auto', 'light', null)).toBe('light')
  expect(schemeFor('auto', 'auto', null)).toBe('dark')
  expect(schemeFor('auto', null)).toBe('dark')
})

test('Dark and Light ignore the app scheme and the row', () => {
  expect(schemeFor('dark', 'light', 'light')).toBe('dark')
  expect(schemeFor('light', 'dark', 'dark')).toBe('light')
})

test('a click layer posts only when its reading changes', () => {
  resetSchemeReports()
  expect(schemeReport('band-btns', true)).toEqual({ id: 'app-scheme', dark: true })
  expect(schemeReport('band-btns', true)).toBe(null)
  expect(schemeReport('band-btns', null)).toBe(null)
  expect(schemeReport('band-btns', false)).toEqual({ id: 'app-scheme', dark: false })
  expect(schemeReport('band-btns', false)).toBe(null)
  // Another layer reports for itself.
  expect(schemeReport('pane-all', false)).toEqual({ id: 'app-scheme', dark: false })
  resetSchemeReports()
})

// A $ with only $.state, enough for the theme atoms.
function fakeState() {
  const m = new Map<string, { value: unknown; version: number }>()
  const k = (r: any) => `${r?.plugin}/${r?.key}`
  return {
    state: {
      get: async (r: any) => m.get(k(r)) ?? { value: undefined, version: 0 },
      set: async (r: any, value: unknown) => {
        const v = (m.get(k(r))?.version ?? 0) + 1
        m.set(k(r), { value, version: v })
        return { isSet: true, version: v }
      },
    },
  }
}

test('the hooks store the app scheme and report a change only once', async () => {
  const $ = fakeState()
  S.opts = { ...S.opts, appearance: 'auto' }
  await setAppScheme($, null)
  await setTheme($, 'dark')
  expect(await schemeNow($)).toBe('dark')
  expect(await noteAppScheme($, false)).toBe(true)
  expect(await getAppScheme($)).toBe('light')
  expect(await schemeNow($)).toBe('light')
  expect(await noteAppScheme($, false)).toBe(false)
  expect(await noteAppScheme($, 'dark')).toBe(false)
  expect(await noteAppScheme($, true)).toBe(true)
  expect(await schemeNow($)).toBe('dark')
  S.opts = { ...S.opts, appearance: 'light' }
  expect(await schemeNow($)).toBe('light')
  S.opts = { ...S.opts, appearance: 'auto' }
  await setAppScheme($, null)
})
