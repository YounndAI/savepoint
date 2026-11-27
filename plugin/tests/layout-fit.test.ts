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
import { loadLocales, resetI18nForTest, setLanguage, t } from '../hooks/i18n/index'
import { drawerScene, warmWord, type MenuData } from '../hooks/menu-scenes'
import { levelWord } from '../hooks/effort'
import { usageScene } from '../hooks/usage'
import { ringCaption, RING_CAPTION_W } from '../hooks/pane-scenes'
import { textW } from '../hooks/svg-kit'
import { pseudoLocale } from './fixtures/l10n-fit'

// Layout and shown words in a translated view: no English ids inside the
// translated text, and no caption or control lost to a longer language.

const RO = {
  tag: 'ro', endonym: 'Rom\u00e2n\u0103', aliases: ['romanian'], messages: {
    'native.card.settingsSummary': '{mode} la {pct} \u00b7 la cald: {warm}',
    'native.card.warm.off': 'oprit',
    'native.card.warm.inf': 'mereu',
    'native.card.warm.24h': '1 zi',
    'msg.judge.haikuWorks': 'Haiku func\u021bioneaz\u0103: a ales \u201e{effort}\u201d.',
    'msg.judge.level.high': 'ridicat',
    'drawer.saves': 'Salv\u0103ri',
    'drawer.all': 'Toate',
    'drawer.all.count': { plural: 'n', one: 'Toate {n}', few: 'Toate {n}', other: 'Toate {n}' },
    'usage.head.near': 'Aproape de limit\u0103.',
    'usage.resets.today': { full: 'Se reseteaz\u0103 la {time}.', short: 'Resetare {time}' },
    'usage.action.save': 'Salva\u021bi acum',
    'usage.action.pause': 'Opri\u021bi \u021binerea la cald',
    'settings.clock.minLeft': { plural: 'n', one: 'min r\u0103mas', few: 'min r\u0103mase', other: 'de min r\u0103mase' },
  },
}
const IN_LOCALES = /hooks[\\/]i18n[\\/]locales$/

function host(files: Record<string, unknown>): any {
  const kept = new Map<string, unknown>()
  return {
    plugin: { root: 'C:/plugin' },
    fs: {
      list: async (p: string) => (IN_LOCALES.test(p) ? Object.keys(files).map(name => ({ name, kind: 'file' })) : []),
      read: async (p: string) => {
        const name = Object.keys(files).find(n => p.endsWith(n))
        return name ? JSON.stringify(files[name]) : null
      },
    },
    store: { get: async (k: string) => kept.get(k), set: async (k: string, v: unknown) => void kept.set(k, v), delete: async (k: string) => void kept.delete(k), keys: async () => [...kept.keys()] },
    settings: { read: async () => ({}) },
    clock: { after: () => ({ cancel() {} }) },
  }
}

async function shown(tag: 'ro' | 'en-XA') {
  resetI18nForTest()
  const $ = host({ 'ro.json': RO, 'en-XA.json': pseudoLocale('en-XA') })
  await loadLocales($)
  expect(await setLanguage($, tag)).toBe(true)
}

const NOW = new Date(2026, 10, 24, 18, 50).getTime()
const RESETS = NOW + 40 * 60_000
const rows = [0, 1].map(i => ({ path: `C:/s/${i}.md`, title: `Save ${i}`, mtimeMs: NOW - i * 3_600_000, bytes: 100, project: 'p' }))
const drawer = (width: number): MenuData => ({
  view: 'home', opts: { bankMode: 'auto', autoBankAt: 75, saveModel: 'sonnet', keepWarm: '24h', compactModel: 'same', motion: 'off' },
  flash: null, applied: null, saves: { rows, count: 2, bytes: 200, page: 0, pages: 1, scope: 'project' }, notes: null,
  width, scheme: 'dark', stateTag: 'Ready', version: '1.0.0', now: NOW,
})
// The usage row at the band's inner width for a 575 px band (band.ts: W - 2 - 2 x 8).
const USAGE_W = 575 - 2 - 16

test('English keeps the stored keep-warm and effort words as before', () => {
  resetI18nForTest()
  for (const v of ['off', '1h', '3h', '8h', '24h', '2d', '3d', '1w', 'inf']) expect(warmWord(v)).toBe(v)
  for (const l of ['low', 'medium', 'high'] as const) expect(levelWord(l)).toBe(l)
})

test('Romanian summary and judge result carry Romanian words, not English ids', async () => {
  await shown('ro')
  const sum = t('native.card.settingsSummary', { mode: 'auto', pct: '75 %', warm: warmWord('inf') })
  expect(sum).toContain('la cald: mereu')
  expect(sum).not.toContain('inf')
  expect(t('native.card.settingsSummary', { mode: 'auto', pct: '75 %', warm: warmWord('off') })).toContain('oprit')
  expect(t('msg.judge.haikuWorks', { effort: levelWord('high') })).toContain('\u201eridicat\u201d')
  resetI18nForTest()
})

test('the wide drawer saves caption is never cut: All gives up its count first', async () => {
  resetI18nForTest()
  const en = drawerScene(drawer(900), null).svg()
  expect(en).toContain('>All 2<')
  expect(en).toContain('>SAVES<')
  for (const tag of ['ro', 'en-XA'] as const) {
    await shown(tag)
    const svg = drawerScene(drawer(900), null).svg()
    expect(svg).toContain(`>${t('drawer.saves').toUpperCase()}<`)
  }
  resetI18nForTest()
})

test('the usage row keeps every control in Romanian and a long language; Romanian keeps the reset time too', async () => {
  resetI18nForTest()
  const en = usageScene(USAGE_W, 'dark', 80, false, true, RESETS, NOW)
  expect(en.regions.map(r => r.id)).toContain('usage-pause')
  expect(en.isRest).toBe(true)
  for (const tag of ['ro', 'en-XA'] as const) {
    await shown(tag)
    for (const w of [USAGE_W, 480]) {
      const ids = usageScene(w, 'dark', 80, false, true, RESETS, NOW).regions.map(x => x.id)
      for (const id of ['usage-save', 'usage-pause', 'usage-close']) expect(ids).toContain(id)
    }
    if (tag === 'ro') {
      const r = usageScene(USAGE_W, 'dark', 80, false, true, RESETS, NOW)
      expect(r.isRest).toBe(true)
      expect(r.svg).toContain('Resetare')
    }
  }
  resetI18nForTest()
})

test('the ring caption stays inside the ring in any language, else the number stands alone', async () => {
  resetI18nForTest()
  expect(ringCaption([t('settings.clock.minLeft', { n: 58 })])).toEqual({ text: 'min left', size: 10.5 })
  expect(ringCaption([t('settings.clock.noReply')])).toEqual({ text: 'no reply', size: 10.5 })
  for (const tag of ['ro', 'en-XA'] as const) {
    await shown(tag)
    for (const n of [1, 3, 58]) {
      const c = ringCaption([t('settings.clock.minLeft', { n })])
      if (c) expect(textW(c.text, c.size)).toBeLessThanOrEqual(RING_CAPTION_W)
    }
  }
  expect(ringCaption(['de min r\u0103mase'])).toBe(null)
  resetI18nForTest()
})
