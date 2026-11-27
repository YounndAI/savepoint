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

import { loadLocales, resetI18nForTest, setLanguage } from '../hooks/i18n/index'
import { drawerScene, firstFit, noteScene, savesScene, type MenuData } from '../hooks/menu-scenes'
import { textW } from '../hooks/svg-kit'

// Drawer width round (2026-11-25): buttons sized from their label, short
// forms where a tile has fixed room, and a cut instead of a run into the
// switch or icon beside it. English keeps its sizes.

const LONG = {
  tag: 'xx', endonym: 'Long', aliases: ['long'], messages: {
    'drawer.open': 'Ouvrir maintenant',
    'drawer.remove': 'Supprimer la note',
    'drawer.scope.all': { full: 'Tous les projets du monde entier', short: 'Tous' },
    'drawer.scope.project': { full: 'Seulement ce projet ici même', short: 'Ce projet' },
    'drawer.auto': { full: 'Automatisches Speichern ganz lang', short: 'Auto' },
    'drawer.auto.save': { full: 'Speichert jedes Mal bei {pct}', short: 'Bei {pct}' },
    'drawer.kept.upTo.3h': { full: 'Bis zu drei Stunden warm gehalten, immer', short: 'Warm 3 Std.' },
    'drawer.paused': { full: 'Automatische Sicherung pausiert jetzt', short: 'Pausiertpausiertpausiert' },
  },
}
const IN_LOCALES = /hooks[\\/]i18n[\\/]locales$/
function host(): any {
  const kept = new Map<string, unknown>()
  return {
    plugin: { root: 'C:/plugin' },
    fs: {
      list: async (p: string) => (IN_LOCALES.test(p) ? [{ name: 'xx.json', kind: 'file' }] : []),
      read: async (p: string) => (/xx\.json$/.test(p) ? JSON.stringify(LONG) : null),
    },
    store: { get: async (k: string) => kept.get(k), set: async (k: string, v: unknown) => void kept.set(k, v), delete: async (k: string) => void kept.delete(k), keys: async () => [...kept.keys()] },
    settings: { read: async () => ({}) },
    clock: { after: () => ({ cancel() {} }) },
  }
}
async function inLong() {
  resetI18nForTest()
  const $ = host()
  await loadLocales($)
  expect(await setLanguage($, 'xx')).toBe(true)
}

const NOW = new Date(2026, 10, 24, 18, 50).getTime()
const rows = [{ path: 'a.md', title: 'Launch plan', mtimeMs: NOW - 4 * 60_000, bytes: 40000, project: 'example' }]
const base = (width: number, extra: Partial<MenuData> = {}): MenuData => ({
  view: 'home', opts: { bankMode: 'auto', autoBankAt: 75, saveModel: 'sonnet', keepWarm: '3h', compactModel: 'same', motion: 'off' },
  flash: null, applied: null, saves: { rows, count: 1, bytes: 40000, page: 0, pages: 1, scope: 'project' },
  notes: [{ stamp: '2026-11-24 18:40', text: 'Ask about the cover', line: 'n1' }],
  width, scheme: 'dark', stateTag: 'Ready', version: '1.0.0', now: NOW, ...extra,
})
const regionW = (s: any, id: string) => s.regions.find((r: any) => r.id === id)?.w
const texts = (svg: string) => [...svg.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/g)].map(m => m[1]!)

test('firstFit returns the first wording that fits, else the last one whole', () => {
  expect(firstFit(['a long line of words', 'short'], textW('short', 11.5) + 1)).toBe('short')
  expect(firstFit(['a long line of words', 'still too long'], 10)).toBe('still too long')
})

test('Open and Remove keep their English widths and grow to a longer label', async () => {
  resetI18nForTest()
  expect(regionW(savesScene(base(760, { view: 'saves' }), null), 'open:a.md')).toBe(72)
  expect(regionW(noteScene(base(760, { view: 'note' }), null), 'remove:n1')).toBe(86)
  await inLong()
  const ow = regionW(savesScene(base(760, { view: 'saves' }), null), 'open:a.md')
  const rw = regionW(noteScene(base(760, { view: 'note' }), null), 'remove:n1')
  expect(ow).toBe(Math.ceil(30 + textW('Ouvrir maintenant', 12) + 12))
  expect(rw).toBe(Math.ceil(30 + textW('Supprimer la note', 12) + 12))
  resetI18nForTest()
})

test('the scope switch takes the short form when the full one does not fit its half', async () => {
  await inLong()
  const shown = texts(savesScene(base(760, { view: 'all', saves: { rows, count: 12, bytes: 1, page: 0, pages: 3, scope: 'project' } }), null).svg())
  expect(shown).toContain('Tous')
  expect(shown).toContain('Ce projet')
  expect(shown.some(s => s.startsWith('Tous les projets'))).toBe(false)
  resetI18nForTest()
})

test('the Automatic saving tile takes short forms, and cuts what still does not fit, in both layouts', async () => {
  await inLong()
  for (const w of [560, 900]) {
    const shown = texts(drawerScene(base(w), null).svg())
    expect(shown).toContain('Auto')
    expect(shown.some(s => s.startsWith('Automatisches'))).toBe(false)
  }
  // The narrow tile's line beside the switch: the short form.
  expect(texts(drawerScene(base(560), null).svg()).some(s => s.startsWith('Bei '))).toBe(true)
  // The paused title's short form is still too long: cut, never past the switch.
  const paused = texts(drawerScene(base(900, { isPaused: true }), null).svg()).find(s => s.startsWith('Pausiert'))
  expect(paused?.endsWith('\u2026')).toBe(true)
  resetI18nForTest()
})

test('the wide Settings tile takes the keep-warm short form', async () => {
  await inLong()
  const shown = texts(drawerScene(base(900, { cache: null }), null).svg())
  expect(shown).toContain('Warm 3 Std.')
  resetI18nForTest()
})

test('English drawer lines are unchanged by the width round', () => {
  resetI18nForTest()
  const narrow = texts(drawerScene(base(560), null).svg())
  expect(narrow).toContain('Automatic saving')
  expect(narrow).toContain('Saves at 75%')
  const wide = texts(drawerScene(base(900, { cache: null }), null).svg())
  expect(wide).toContain('Kept warm up to 3 h')
  expect(wide).toContain('SAVES')
})

test('notes view: Open notes file shows only once a note exists', () => {
  resetI18nForTest()
  const has = (s: any) => s.regions.some((r: any) => r.id === 'notesfile')
  const empty = noteScene(base(760, { view: 'note', notes: [] }), null)
  expect(has(empty)).toBe(false)
  expect(texts(empty.svg())).not.toContain('Open notes file')
  expect(has(noteScene(base(760, { view: 'note', notes: null as any }), null))).toBe(false)
  expect(has(noteScene(base(560, { view: 'note', notes: [] }), null))).toBe(false)
  const one = noteScene(base(760, { view: 'note' }), null)
  expect(has(one)).toBe(true)
  expect(texts(one.svg())).toContain('Open notes file')
})
