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

import { loadLocales, LOCALES_DIR, percent, resetI18nForTest, setLanguage, t } from '../hooks/i18n/index'
import { age } from '../hooks/state'
import { resetWords } from '../hooks/usage'
import { bareDay } from '../hooks/views'
import { alignRows } from '../hooks/save'
import { ringCaption, RING_CAPTION_W } from '../hooks/pane-scenes'
import { textW } from '../hooks/svg-kit'

// Fixes from the French, German and Romanian reviews: formatters, the held
// compaction reply and the /can-compact columns.

const ROOT = 'C:/plug/savepoint'
const DIR = `${ROOT}/${LOCALES_DIR}`

const file = (tag: string, intl: string, m: Record<string, unknown>) => JSON.stringify({ tag, endonym: tag, aliases: [], intl, messages: m })
const AGE = (one: string) => ({ plural: 'n', one, other: one })
const FILES: Record<string, string> = {
  'fr.json': file('fr', 'fr-FR', { 'lang.auto': 'Auto', 'band.age.minutes': AGE('il y a {n} min'), 'cmd.compact.held': 'La dernière modification, faite {age}, n’est pas enregistrée.' }),
  'de.json': file('de', 'de-DE', { 'lang.auto': 'Auto' }),
  'fr-CA.json': file('fr-CA', 'fr-CA', { 'lang.auto': 'Auto', 'usage.resets.today': 'Remise à zéro à {time}.' }),
}

function host() {
  const store = new Map<string, unknown>()
  const state = new Map<string, unknown>()
  return {
    plugin: { root: ROOT },
    fs: {
      list: async (p: string) => {
        if (p !== DIR) throw new Error('ENOENT')
        return Object.keys(FILES).map(name => ({ name, kind: 'file', size: 1, mtimeMs: 0, isLink: false }))
      },
      read: async (p: string) => {
        const name = p.slice(DIR.length + 1)
        if (name in FILES) return FILES[name]
        throw new Error('ENOENT')
      },
    },
    store: { get: async (k: string) => store.get(k), keys: async () => [...store.keys()], delete: async (k: string) => void store.delete(k), set: async (k: string, v: unknown) => void store.set(k, v) },
    settings: { read: async () => undefined },
    state: { get: async (r: any) => ({ value: state.get(r.key), version: 0 }), set: async (r: any, v: unknown) => (state.set(r.key, v), { isSet: true, version: 1 }) },
  }
}

test('percent: English as before, French with a narrow no-break space, German as Intl gives', async () => {
  resetI18nForTest()
  expect(percent(75)).toBe('75%')
  const $ = host()
  await loadLocales($)
  await setLanguage($, 'fr')
  expect(percent(75)).toBe('75\u202f%')
  await setLanguage($, 'de')
  expect(percent(75)).toBe('75\u00a0%')
  resetI18nForTest()
})

test('a short day inside a sentence loses its own trailing period', async () => {
  resetI18nForTest()
  expect(bareDay('2026-11-26')).toBe('26 Nov')
  const $ = host()
  await loadLocales($)
  await setLanguage($, 'de')
  expect(bareDay('2026-11-26').endsWith('.')).toBe(false)
  expect(bareDay('2026-11-26')).toContain('26.')
  await setLanguage($, 'fr')
  expect(bareDay('2026-11-26').endsWith('.')).toBe(false)
  resetI18nForTest()
})

test('the held compaction reply says the age the way the band does', async () => {
  resetI18nForTest()
  expect(t('cmd.compact.held', { age: age(12 * 60_000) })).toBe('Held once: the last change, 12m ago, is not saved. /save first, or /compact again within 2 minutes to go anyway.')
  const $ = host()
  await loadLocales($)
  await setLanguage($, 'fr')
  expect(t('cmd.compact.held', { age: age(12 * 60_000) })).toBe('La dernière modification, faite il y a 12 min, n’est pas enregistrée.')
  resetI18nForTest()
})

test('the reset time uses the language hour and minute; English keeps its 24-hour clock', async () => {
  resetI18nForTest()
  const at = new Date(2026, 10, 26, 16, 40).getTime()
  expect(resetWords(at, at)).toBe('Resets at 16:40.')
  const $ = host()
  await loadLocales($)
  await setLanguage($, 'fr-CA')
  expect(resetWords(at, at).replace(/\s/gu, ' ')).toBe('Remise à zéro à 16 h 40.')
  resetI18nForTest()
})

test('/can-compact columns are as wide as the longest mark and label', () => {
  // English widths are unchanged: marks to 3, labels to 8.
  expect(alignRows([['ok', 'save', 'a'], ['--', 're-prime', 'b']])).toEqual(['ok   save     a', '--   re-prime b'])
  const rows = alignRows([['oui', 'sauvegarde', 'a'], ['non', 'tour', 'b'], ['--', 'contexte', 'c']])
  expect(rows).toEqual(['oui  sauvegarde a', 'non  tour       b', '--   contexte   c'])
})

test('a ring caption with no short form steps down in size before it is dropped', () => {
  expect(ringCaption(['min left'])).toEqual({ text: 'min left', size: 10.5 })
  const wide = ['minutes rest']
  const c = ringCaption(wide)
  if (c) expect(textW(c.text, c.size)).toBeLessThanOrEqual(RING_CAPTION_W)
  // Something that fits at 8 but not at 9 now shows at 8 or 7.5 instead of nothing.
  const probe = 'Restminuten'
  if (textW(probe, 9) > RING_CAPTION_W && textW(probe, 7.5) <= RING_CAPTION_W) expect(ringCaption([probe])?.size).toBeLessThan(9)
})
