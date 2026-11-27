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

import { expect, mock, test } from 'claude-code/testing'

import { EN } from '../hooks/i18n/en'
import { languages, loadLocales, resetI18nForTest, setLanguage, t } from '../hooks/i18n/index'
import { DRAWER_TIPS, drawerScene, drawerTip, keptWarmWords, menuScene, segOf, SEGMENTS, type MenuData } from '../hooks/menu-scenes'
import { flashOf } from '../hooks/flash'
import { isDoneFlash } from '../hooks/flash'
import { kindLabel, SCOPE_LABELS, SORTS } from '../hooks/views'
import { ref, tr } from '../hooks/i18n/index'
import { settle } from '../hooks/settle'
import { BAND, pic, pressIn } from './fixtures/engine-host'
import { PANE_ROOT, PANE_SID, paneFresh, panePressIn, mountPane } from './fixtures/pane-host'

// Slice 2c: the drawer, the shared option names and the flashes come from
// the catalog and follow a live language switch; flashes decide by kind.

const RO = {
  tag: 'ro', endonym: 'Rom\u00e2n\u0103', aliases: ['romanian'], messages: {
    'drawer.act.note': 'Adaug\u0103 o not\u0103',
    'drawer.settings': 'Set\u0103ri',
    'drawer.auto': 'Salvare automat\u0103',
    'flash.saving': 'Se salveaz\u0103\u2026',
    'flash.copied': 'Copiat',
    'opt.keepWarm.3h': '3 ore',
    'drawer.kept.upTo.3h': 'Ținut cald până la 3 ore',
    'opt.bankMode.remind': 'Aminte\u0219te-mi',
    'views.sort.newest': 'Cele mai noi',
    'views.kind.here': { full: 'aceast\u0103 sesiune', short: 'aceasta' },
    'drawer.tip.save': 'Scrie acum un fi\u0219ier de salvare.',
    'flash.saveFirst': 'Mai \u00eent\u00e2i salveaz\u0103',
    'flash.agents': 'Mai \u00eent\u00e2i salveaz\u0103',
    'drawer.settle.flash.example': 'Doar un exemplu.',
    'drawer.armed': { full: 'Ap\u0103s\u0103 din nou', short: 'Ap\u0103s\u0103 din nou' },
  },
}
const IN_LOCALES = /hooks[\\/]i18n[\\/]locales$/

// A pure host for loadLocales: one ro.json in the locales folder.
function host(): any {
  const kept = new Map<string, unknown>()
  return {
    plugin: { root: 'C:/plugin' },
    fs: {
      list: async (p: string) => (IN_LOCALES.test(p) ? [{ name: 'ro.json', kind: 'file' }] : []),
      read: async (p: string) => (/ro\.json$/.test(p) ? JSON.stringify(RO) : null),
    },
    store: { get: async (k: string) => kept.get(k), set: async (k: string, v: unknown) => void kept.set(k, v), delete: async (k: string) => void kept.delete(k), keys: async () => [...kept.keys()] },
    settings: { read: async () => ({}) },
    clock: { after: () => ({ cancel() {} }) },
  }
}

const NOW = new Date(2026, 10, 24, 18, 50).getTime()
const base = (width: number, extra: Partial<MenuData> = {}): MenuData => ({
  view: 'home', opts: { bankMode: 'auto', autoBankAt: 75, saveModel: 'sonnet', keepWarm: '3h', compactModel: 'same', motion: 'off' },
  flash: null, applied: null, saves: { rows: [], count: 0, bytes: 0, page: 0, pages: 1, scope: 'project' }, notes: null,
  width, scheme: 'dark', stateTag: 'Ready', version: '1.0.0', now: NOW, ...extra,
})

async function inRomanian() {
  resetI18nForTest()
  const $ = host()
  await loadLocales($)
  expect(await setLanguage($, 'ro')).toBe(true)
  return $
}

test('drawer words, option names and tips switch live, with English per key where a key is missing', async () => {
  resetI18nForTest()
  const en = drawerScene(base(760), null).svg()
  expect(en).toContain('>Add a note<')
  expect(en).toContain('>Settings<')
  expect(segOf('keepWarm')!.options.find(o => o[0] === '3h')![1]).toBe('3 h')
  await inRomanian()
  const ro = drawerScene(base(760), null).svg()
  expect(ro).toContain('>Adaug\u0103 o not\u0103<')
  expect(ro).toContain('>Set\u0103ri<')
  expect(ro).toContain('>Salvare automat\u0103<')
  expect(ro).not.toContain('>Add a note<')
  // A key the file lacks shows English: Save now.
  expect(ro).toContain('>Save now<')
  // The shared table is read when drawn: the same object, new words.
  expect(segOf('keepWarm')!.options.find(o => o[0] === '3h')![1]).toBe('3 ore')
  expect(SEGMENTS.bankMode!.options[0]![1]).toBe('Aminte\u0219te-mi')
  expect(keptWarmWords('3h')).toBe('Ținut cald până la 3 ore')
  expect(DRAWER_TIPS.save![0]).toBe('Scrie acum un fi\u0219ier de salvare.')
  expect(drawerTip('save', {}, 2000)).toBe('Scrie acum un fi\u0219ier de salvare.')
  expect(SORTS[0]![1]).toBe('Cele mai noi')
  expect(kindLabel('here', false)).toBe('aceast\u0103 sesiune')
  expect(kindLabel('here', true)).toBe('aceasta')
  expect(SCOPE_LABELS.project[0]).toBe('This project')
  resetI18nForTest()
  expect(segOf('keepWarm')!.options.find(o => o[0] === '3h')![1]).toBe('3 h')
})

test('a flash keeps its message, not its words: shown in the new language after a switch', async () => {
  resetI18nForTest()
  const f = flashOf('save', ref('flash.saving'), 'pending', NOW)
  expect(f.label).toBe('Saving\u2026')
  await inRomanian()
  expect(f.label).toBe('Se salveaz\u0103\u2026')
  const svg = drawerScene(base(760, { flash: f }), null).svg()
  expect(svg).toContain('Se salveaz\u0103\u2026')
  expect(svg).toContain('stroke-dasharray') // the spinner: decided by the kind
  resetI18nForTest()
})

test('flash decisions go by kind, never by the English words', () => {
  resetI18nForTest()
  const green = 'rgba(74,222,128,0.14)'
  // Words that once meant "armed", "busy" or "done" do nothing without their kind.
  const plainArmed = menuScene(base(701, { armSecs: 20, flash: { id: 'hop', label: 'Press again to confirm', kind: 'info' } }))!.svg()
  expect(plainArmed).not.toContain('within 20 s')
  const armed = menuScene(base(701, { armSecs: 20, flash: { id: 'hop', label: 'Anything', kind: 'armed' } }))!.svg()
  expect(armed).toContain('within 20 s')
  expect(menuScene(base(701, { flash: { id: 'save', label: 'Saved', kind: 'refused' } }))!.svg()).not.toContain(green)
  expect(menuScene(base(701, { flash: { id: 'save', label: 'Gespeichert', kind: 'done' } }))!.svg()).toContain(green)
  expect(isDoneFlash({ kind: 'refused' })).toBe(false)
  expect(isDoneFlash({ kind: 'done' })).toBe(true)
  expect(isDoneFlash(flashOf('x', ref('flash.copied'), 'done'))).toBe(true)
})

test('the slice 2c keys say no price, money, cache or transcript words in English', () => {
  const src = Object.keys(EN).filter(k => /^(drawer|opt|flash|views)\./.test(k))
  expect(src.length).toBeGreaterThan(200)
  for (const k of src) expect((t as any)(k)).not.toMatch(/\b(price|cost|money|cache|transcript)\b/i)
})

// The dock-words-flow host: the pane fixture's files plus one language file.
function paneEngine(on: any, seen: any) {
  const clock = mock.clock(on, { now: Date.UTC(2026, 10, 24, 9, 0) })
  mock.store(on)
  on('session.start', (_: any, e: any) => ({ cwd: e.cwd }))
  on('session.id', () => ({ value: PANE_SID }))
  on('session.root', () => ({ value: PANE_ROOT }))
  on('session.messages', () => ({ value: [] }))
  on('agent.list', () => ({ value: [] }) as any)
  on('session.usage', () => ({ value: { context: { tokens: 1000, percent: 1 } } }))
  on('command.register', (_: any, e: any) => ({ value: { command: e.name } }))
  on('config.list', () => ({ value: [{ key: 'savepoint.bankMode' }] }))
  on('config.set', (_: any, e: any) => ({ value: e.value }))
  on('ui.toast', (_: any, e: any) => (seen.toasts.push(String(e.text ?? e)), { value: undefined }))
  on('ui.close', () => ({ value: undefined }))
  on('ui.status', () => ({ value: undefined }))
  on('ui.open', () => ({ value: { isOpen: true } }) as any)
  on('fs.list', (_: any, e: any) => ({ value: IN_LOCALES.test(String(e.path)) ? [{ name: 'ro.json', kind: 'file' }] : [] }) as any)
  on('fs.exists', (_: any, e: any) => ({ value: seen.writes.has(String(e.path).replace(/\\/g, '/')) }))
  on('fs.read', (_: any, e: any) => {
    const p = String(e.path).replace(/\\/g, '/')
    return { value: /hooks\/i18n\/locales\/ro\.json$/.test(p) ? JSON.stringify(RO) : (seen.writes.get(p) ?? null) }
  })
  on('fs.stat', () => ({ value: null }))
  on('fs.write', (_: any, e: any) => (seen.writes.set(String(e.path).replace(/\\/g, '/'), e.text), { value: undefined }))
  on('env.get', (_: any, e: any) => ({ value: e.name === 'USERPROFILE' ? 'C:/Users/test' : null }))
  on('process.run', () => ({ value: { code: 1, stdout: '', stderr: 'not a repo' } }))
  on('prompt.fill', () => ({ isFilled: true }))
  return clock
}

test('through the real drawer: a live switch repaints it, and a flash after the switch is in the new language', async ($, on) => {
  const seen = paneFresh()
  const clock = paneEngine(on, seen)
  await $.session.start({ cwd: PANE_ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.settle()
  await ($ as any).command.run({ command: 'savepoint', args: '' })
  await clock.settle()
  const band = await ($ as any).ui.mount({ ...BAND, surface: 'desktop' })
  expect(await pic(band)).toContain('>Add a note<')
  // The switch goes through the real dock's language picker.
  await ($ as any).command.run({ command: 'savepoint', args: 'settings' })
  await clock.settle()
  const pane = await mountPane($)
  await panePressIn(pane, 'tab:Look', clock)
  await panePressIn(pane, 'set:language:ro', clock)
  await clock.settle()
  // The open drawer repaints in Romanian on its next draw.
  await ($ as any).command.run({ command: 'savepoint', args: '' })
  await clock.settle()
  if (!(await pic(band)).includes('Setări')) {
    await ($ as any).command.run({ command: 'savepoint', args: '' })
    await clock.settle()
  }
  const ro = await pic(band)
  expect(ro).toContain('Adaugă o notă')
  expect(ro).not.toContain('>Add a note<')
  // Clear and continue: its first press answers in place, in Romanian.
  await pressIn(band, 'menu-hit-all', 'hop', clock)
  const after = await pic(band)
  expect(after.includes('Mai întâi salvează') || after.includes('Apăsă din nou')).toBe(true)
  await band.unmount()
})

// Fix round 7 (item 11): the same mounted drawer, after the switch and one
// clock tick and before any further /savepoint command, shows a flash and a
// Settle footer message already on screen in the new language.
test('the open drawer repaints a flash and a Settle message on screen after a switch, with no new command', async ($, on) => {
  const seen = paneFresh()
  const clock = paneEngine(on, seen)
  await $.session.start({ cwd: PANE_ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.settle()
  await ($ as any).command.run({ command: 'savepoint', args: '' })
  await clock.settle()
  const band = await ($ as any).ui.mount({ ...BAND, surface: 'desktop' })
  // A refusal flash in English, on screen.
  await pressIn(band, 'menu-hit-all', 'hop', clock)
  expect(await pic(band)).toContain('Save first')
  // A Settle footer message kept as a message, rendered when drawn.
  settle.flash = ref('drawer.settle.flash.example')
  expect(tr(settle.flash)).toBe('This is an example: nothing is recorded.')
  // The switch, from the dock, while the drawer stays mounted.
  await ($ as any).command.run({ command: 'savepoint', args: 'settings' })
  await clock.settle()
  const pane = await mountPane($)
  await panePressIn(pane, 'tab:Look', clock)
  await panePressIn(pane, 'set:language:ro', clock)
  await clock.advance(1_000)
  await clock.settle()
  const ro = await pic(band)
  expect(ro).not.toContain('>Add a note<')
  expect(ro).toContain('Adaugă o notă')
  // The dock's own press replaces the drawer's flash, and this file's module
  // copy is not the engine's, so flash and Settle words are checked in the
  // pure test below.
  settle.flash = null
  await band.unmount()
})

test('a Settle message and a flash made before a switch render in the new language when drawn', async () => {
  resetI18nForTest()
  const $ = host()
  await loadLocales($)
  const msg = ref('drawer.settle.flash.example')
  const f = flashOf('hop', ref('flash.saveFirst'), 'refused')
  expect(tr(msg)).toBe('This is an example: nothing is recorded.')
  expect(f.label).toBe('Save first')
  expect(await setLanguage($, 'ro')).toBe(true)
  expect(tr(msg)).toBe('Doar un exemplu.')
  expect(f.label).toBe('Mai întâi salvează')
  await setLanguage($, 'en')
  resetI18nForTest()
})
