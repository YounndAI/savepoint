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

import { takeRedrawDue } from '../hooks/core'
import { loadLocales, resetI18nForTest, snapshot } from '../hooks/i18n/index'
import { applySetting, undoLast } from '../hooks/menu'
import { flashKind } from '../hooks/model'
import { S } from '../hooks/shared'
import { PANE_ROOT, PANE_SID, paneFresh, panePressIn, mountPane } from './fixtures/pane-host'

// A language press answers at once; the switch lands later, after the
// press's hook has returned. On the desktop a redraw through that hook's $
// paints nothing, so the landing also asks the 1 s session clock to redraw.
// Two quick presses each keep their own Switching flash and Undo.

const FILES: Record<string, string> = {
  'ro.json': JSON.stringify({ tag: 'ro', endonym: 'Rom\u00e2n\u0103', aliases: ['romanian'], messages: { 'lang.auto': 'Auto' } }),
  'fr.json': JSON.stringify({ tag: 'fr', endonym: 'Fran\u00e7ais', aliases: ['french'], messages: { 'lang.auto': 'Auto' } }),
}
const IN_LOCALES = /hooks[\\/]i18n[\\/]locales$/

// The pane host's engine with two language files, a store whose writes of
// the language slots wait until the test lets them land, and a count of the
// band's redraws (writes of the tick value).
function engine(on: any, seen: any) {
  const clock = mock.clock(on, { now: Date.UTC(2026, 10, 24, 9, 0) })
  const kept = new Map<string, unknown>()
  seen.held = [] as (() => void)[]
  seen.ticks = 0
  on('store.get', (_: any, e: any) => ({ value: kept.get(e.key) }))
  on('store.keys', () => ({ value: [...kept.keys()] }))
  on('store.set', (_: any, e: any) => {
    if (!seen.isHolding || !String(e.key).startsWith('language@')) return (kept.set(e.key, e.value), { value: undefined })
    return new Promise(done => seen.held.push(() => (kept.set(e.key, e.value), done({ value: undefined }))))
  })
  on('store.delete', (_: any, e: any) => (kept.delete(e.key), { value: undefined }))
  on('state.set', (_: any, e: any, next: any) => {
    if (e?.key === 'tick') seen.ticks++
    return next(e)
  })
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
  on('fs.list', (_: any, e: any) => ({ value: IN_LOCALES.test(String(e.path)) ? Object.keys(FILES).map(name => ({ name, kind: 'file' })) : [] }))
  on('fs.exists', (_: any, e: any) => ({ value: seen.writes.has(String(e.path).replace(/\\/g, '/')) }))
  on('fs.read', (_: any, e: any) => {
    const p = String(e.path).replace(/\\/g, '/')
    const m = /hooks\/i18n\/locales\/([a-z]+\.json)$/.exec(p)
    return { value: m ? (FILES[m[1]!] ?? null) : (seen.writes.get(p) ?? null) }
  })
  on('fs.stat', () => ({ value: null }))
  on('fs.write', (_: any, e: any) => (seen.writes.set(String(e.path).replace(/\\/g, '/'), e.text), { value: undefined }))
  on('env.get', (_: any, e: any) => ({ value: e.name === 'USERPROFILE' ? 'C:/Users/test' : null }))
  on('process.run', () => ({ value: { code: 1, stdout: '', stderr: 'not a repo' } }))
  on('prompt.fill', () => ({ isFilled: true }))
  return clock
}

// The selected cell is the one drawn bold.
const chosen = (svg: string) => [...svg.matchAll(/font-size="12" font-weight="600" fill="[^"]+" text-anchor="start">([^<]+)</g)].map(m => m[1])
const page = async (pane: any) => String((await pane.findAll({ type: 'Svg' })).find((x: any) => x?.props?.alt === 'savepoint settings')?.props?.source ?? '')

test('a switch that lands after its press returned is redrawn on the next 1 s beat of the session clock', async ($, on) => {
  const seen: any = { ...paneFresh(), isHolding: false }
  const clock = engine(on, seen)
  await $.session.start({ cwd: PANE_ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.settle()
  await ($ as any).command.run({ command: 'savepoint', args: 'settings' })
  await clock.settle()
  const pane = await mountPane($)
  await panePressIn(pane, 'tab:Look', clock)
  seen.isHolding = true
  await panePressIn(pane, 'set:language:ro', clock)
  // The press has returned; the write still waits while the press's own
  // redraws (its pressed look) settle and the clock goes quiet.
  expect(seen.held.length).toBe(1)
  expect(chosen(await page(pane))).toContain('Auto')
  await clock.advance(2_000)
  await clock.settle()
  const quiet = seen.ticks
  await clock.advance(1_000)
  await clock.settle()
  expect(seen.ticks).toBe(quiet)
  seen.held.shift()()
  await clock.settle()
  expect(chosen(await page(pane))).toContain('Rom\u00e2n\u0103')
  // The landing's own redraw went through the press's $; the session clock
  // redraws once more on its next beat, though the model has not moved since.
  const landed = seen.ticks
  await clock.advance(1_000)
  await clock.settle()
  expect(seen.ticks).toBe(landed + 1)
  // Taken once: the next beat redraws nothing.
  await clock.advance(1_000)
  await clock.settle()
  expect(seen.ticks).toBe(landed + 1)
  await pane.unmount()
})

// ---- the press itself, with a host whose language writes wait ----------

const DIR = '/r/hooks/i18n/locales'
function host() {
  const store = new Map<string, unknown>()
  const state = new Map<string, unknown>()
  const held: (() => void)[] = []
  const toasts: string[] = []
  const $ = {
    plugin: { root: '/r' },
    fs: {
      list: async (p: string) => (p === DIR ? Object.keys(FILES).map(name => ({ name, kind: 'file', size: 1, isLink: false })) : []),
      read: async (p: string) => FILES[p.slice(DIR.length + 1)] ?? null,
    },
    settings: { read: async () => undefined },
    store: {
      get: async (k: string) => store.get(k),
      keys: async () => [...store.keys()],
      delete: async (k: string) => void store.delete(k),
      set: (k: string, v: unknown) => (k.startsWith('language@') ? new Promise<void>(done => held.push(() => (store.set(k, v), done()))) : Promise.resolve(void store.set(k, v))),
    },
    state: {
      get: async (r: any) => ({ value: state.get(r.key), version: 0 }),
      set: async (r: any, v: unknown) => (state.set(r.key, v), { isSet: true, version: 1 }),
    },
    ui: { toast: async (text: string) => void toasts.push(text) },
  }
  return { $, held, toasts }
}
const flush = async () => {
  for (let i = 0; i < 20; i++) await new Promise(r => setTimeout(r, 0))
}
// Lets the oldest waiting language write land.
async function landNext(h: ReturnType<typeof host>) {
  await flush()
  expect(h.held.length).toBeGreaterThan(0)
  h.held.shift()!()
  await flush()
}
const LANG = { field: 'language', label: 'Language', hint: '', options: [['auto', 'Auto'], ['en', 'English'], ['ro', 'Română'], ['fr', 'Français']] as [string, string][] }

async function start() {
  resetI18nForTest()
  S.flash = null
  S.undo = null
  takeRedrawDue()
  const h = host()
  await loadLocales(h.$ as any)
  return h
}

test('a switch that lands asks the session clock for a redraw', async () => {
  const h = await start()
  await applySetting(h.$, LANG, 'ro')
  expect(takeRedrawDue()).toBe(false)
  await landNext(h)
  expect(snapshot().pick).toBe('ro')
  expect(takeRedrawDue()).toBe(true)
  expect(takeRedrawDue()).toBe(false)
  resetI18nForTest()
})

test("two quick presses: the first landing keeps the second press's Switching flash, and its Undo goes back to the first pick", async () => {
  const h = await start()
  await applySetting(h.$, LANG, 'ro')
  const first = S.flash
  await applySetting(h.$, LANG, 'fr')
  const second = S.flash
  expect(second).not.toBe(first)
  expect(flashKind(second)).toBe('pending')
  await landNext(h)
  expect(snapshot().pick).toBe('ro')
  // Still the second press's flash: its switch has not landed yet.
  expect(S.flash).toBe(second)
  expect(S.undo?.old).toBe('auto')
  await landNext(h)
  expect(snapshot().pick).toBe('fr')
  expect(S.flash).toBe(null)
  // Undo goes back to the language shown just before French: Romanian.
  expect(S.undo?.field).toBe('language')
  expect(S.undo?.old).toBe('ro')
  await undoLast(h.$)
  await landNext(h)
  expect(snapshot().pick).toBe('ro')
  expect(h.toasts).toEqual([])
  resetI18nForTest()
})

test('a press back to the shown language while another switch waits is not lost', async () => {
  const h = await start()
  await applySetting(h.$, LANG, 'ro')
  await applySetting(h.$, LANG, 'auto')
  await landNext(h)
  await landNext(h)
  expect(snapshot().pick).toBe('auto')
  expect(S.undo?.old).toBe('ro')
  resetI18nForTest()
})

test('a second press of the language still switching is answered, not swallowed; that switch answers both', async () => {
  const h = await start()
  await applySetting(h.$, LANG, 'ro')
  const first = S.flash
  S.flash = null
  await applySetting(h.$, LANG, 'ro')
  // The press shows the Switching flash again.
  expect(flashKind(S.flash)).toBe('pending')
  expect(S.flash).not.toBe(first)
  await landNext(h)
  expect(snapshot().pick).toBe('ro')
  // One switch landed, and its outcome cleared the shown flash.
  expect(S.flash).toBe(null)
  expect(h.held.length).toBe(0)
  resetI18nForTest()
})
