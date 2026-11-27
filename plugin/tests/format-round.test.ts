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

import { clock, loadLocales, LOCALES_DIR, percent, resetI18nForTest, setLanguage } from '../hooks/i18n/index'
import { keptWarmShort, keptWarmWords } from '../hooks/state'
import { tipFor } from '../hooks/pane-scenes'
import { settleScene, type MenuData } from '../hooks/menu-scenes'
import { EXAMPLE_CONFLICT } from '../hooks/settle'

const ROOT = 'C:/plug/savepoint'
const DIR = `${ROOT}/${LOCALES_DIR}`

const file = (tag: string, m: Record<string, unknown> = {}) => JSON.stringify({ tag, endonym: tag, aliases: [], messages: m })

function host(files: Record<string, string>) {
  const store = new Map<string, unknown>()
  return {
    plugin: { root: ROOT },
    fs: {
      list: async (p: string) => {
        if (p !== DIR) throw new Error('ENOENT')
        return Object.keys(files).map(name => ({ name, kind: 'file', size: 1, mtimeMs: 0, isLink: false }))
      },
      read: async (p: string) => {
        const name = p.slice(DIR.length + 1)
        if (name in files) return files[name]
        throw new Error('ENOENT')
      },
    },
    store: { get: async (k: string) => store.get(k), keys: async () => [...store.keys()], delete: async (k: string) => void store.delete(k), set: (k: string, v: unknown) => (store.set(k, v), Promise.resolve()) },
    settings: { read: () => Promise.resolve(undefined) },
    state: { get: async () => ({ value: undefined, version: 0 }), set: async () => ({ isSet: true, version: 1 }) },
  } as any
}

async function use(tag: string, m: Record<string, unknown> = {}) {
  resetI18nForTest()
  const $ = host({ [`${tag}.json`]: file(tag, m) })
  await loadLocales($)
  await setLanguage($, tag)
}

const words = (svg: string) => [...svg.matchAll(/>([^<]+)<\/text>/g)].map(x => x[1]).join(' ')

test('Spanish clock keeps a two-digit hour ("a las 01:05"); English and Korean unchanged', async () => {
  const oneAm = new Date(2026, 10, 27, 1, 5).getTime()
  resetI18nForTest()
  expect(clock(oneAm)).toBe('01:05')
  await use('es')
  expect(clock(oneAm)).toBe('01:05')
  await use('ko')
  expect(clock(oneAm)).toContain('1:05')
})

test('keep warm 2d/3d/1w: the span is the language\'s own short unit, English as before', async () => {
  resetI18nForTest()
  expect(keptWarmWords('2d')).toBe('Kept warm up to 2d')
  expect(keptWarmShort('1w')).toBe('Warm up to 1w')
  await use('fr', { 'drawer.kept.upTo.other': { full: "Gardée au chaud jusqu'à {span}", short: "Au chaud jusqu'à {span}" }, 'native.card.warm.2d': '2 j', 'native.card.warm.1w': '1 sem.' })
  expect(keptWarmWords('2d')).toBe("Gardée au chaud jusqu'à 2 j")
  expect(keptWarmShort('1w')).toBe("Au chaud jusqu'à 1 sem.")
})

test('French percent uses a narrow no-break space before %', async () => {
  await use('fr')
  expect(percent(50)).toBe('50\u202f%')
})

test('settings tip: a field label ending in a period loses it before the colon', () => {
  resetI18nForTest()
  const tip = tipFor('set:effortMode:auto')
  expect(tip).not.toContain('.:')
  expect(tip.startsWith('Off keeps your effort. Auto lets the judge pick per message: ')).toBe(true)
})

const md = (extra: Partial<MenuData> = {}): MenuData => ({
  view: 'settle', opts: { bankMode: 'auto', autoBankAt: 75, saveModel: 'sonnet', keepWarm: 'off', compactModel: 'same', motion: 'on' }, flash: null, applied: null, saves: null, notes: [], notesPage: 0,
  width: 690, scheme: 'dark', stateTag: '', stateKey: '', version: '0.1.0', now: 0, isNoteWriting: false, undo: null, isDock: true,
  settle: { list: [EXAMPLE_CONFLICT], index: 0, pick: 'newer', flash: null, isLoaded: true, isExample: true }, ...extra,
} as any)

test('Settle quotes use the language\'s quotation marks; English keeps straight quotes', async () => {
  resetI18nForTest()
  expect(words(settleScene(md(), null).svg())).toContain('&quot;')
  await use('fr')
  const fr = words(settleScene(md(), null).svg())
  expect(fr).toContain('\u00ab\u202f')
  expect(fr).not.toContain('&quot;')
  await use('ja')
  expect(words(settleScene(md(), null).svg())).toContain('\u300c')
})
