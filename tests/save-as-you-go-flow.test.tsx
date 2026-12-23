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

import { DEFAULT_OPTIONS, readOptions } from '../hooks/core'
import { sectionBody } from '../hooks/menu'
import { paneOpts } from '../hooks/pane'
import { S } from '../hooks/shared'
import { ROOT, click, engine, fresh, svgByAlt } from './fixtures/engine-host'

const TOGGLE = 'toggle:saveAhead'

async function openSettings($: any, on: any, seen: any) {
  const clock = engine(on, seen)
  on('ui.open', () => ({ value: { isOpen: true } }) as any)
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.settle()
  await $.command.run({ command: 'savepoint', args: 'settings' })
  await clock.settle()
  const pane = await $.ui.mount({ plugin: 'savepoint', component: 'Pane', requestId: 'savepoint-settings', surface: 'desktop', props: { title: 'savepoint', isFocused: true, bodyColumns: 90 } })
  const regions = async () => (await pane.find({ key: 'pane-hit-all' }))?.props?.props?.regions ?? []
  const press = async (id: string) => {
    const r = (await regions()).find((x: any) => x.id === id)
    expect(r).toBeDefined()
    await click(pane, Math.floor((r.x + r.w / 2) / 7.5), Math.floor((r.y + r.h / 2) / 20), 'pane-hit-all')
    await clock.settle()
  }
  return { clock, pane, press, has: async (id: string) => (await regions()).some((x: any) => x.id === id), page: () => svgByAlt(pane, 'savepoint settings') }
}

test('settings from 1.1.0 read as on and keep every other value', () => {
  const old = { bankMode: 'auto-compact', autoBankAt: 60, keepWarm: '3h' }
  expect(readOptions(old)).toEqual({ ...DEFAULT_OPTIONS, ...old, saveAhead: 'on' } as any)
  expect(readOptions({ saveAhead: 'maybe' }).saveAhead).toBe('on')
  expect(paneOpts(readOptions({ saveAhead: 'off' })).saveAhead).toBe('off')
  expect(paneOpts({}).saveAhead).toBe('on')
})

test('the switch in the pane: on by default, off is stored beside the old settings, Undo puts it back', async ($, on) => {
  const seen = { ...fresh(), store: { onboarded: true, settings: { bankMode: 'auto', autoBankAt: 60 } } as Record<string, unknown> }
  const s = await openSettings($ as any, on, seen)
  const kept = () => (seen as any).kept.get('settings')
  expect(await s.page()).toContain('Save as you go')
  await s.press(TOGGLE)
  expect(kept()).toEqual({ bankMode: 'auto', autoBankAt: 60, saveAhead: 'off' })
  expect(await s.page()).toContain('Save as you go: Off')
  await s.press('undo')
  expect(kept().saveAhead).toBe('on')
  await s.pane.unmount()
})

test('the switch shows only where savepoint saves on its own', async ($, on) => {
  const seen = { ...fresh(), store: { onboarded: true, settings: { bankMode: 'auto' } } as Record<string, unknown> }
  const s = await openSettings($ as any, on, seen)
  for (const [mode, isShown] of [['remind', false], ['auto-compact', true], ['off', false], ['auto', true]] as const) {
    await s.press(`set:bankMode:${mode}`)
    expect([mode, await s.has(TOGGLE)]).toEqual([mode, isShown])
    expect((await s.page()).includes('Save as you go')).toBe(isShown)
  }
  await s.pane.unmount()
})

const UI = { Box: 'Box', Text: 'Text', Button: 'Button', Select: 'Select' }
const TONE = { dim: '#888', text: '#fff', edge: '#333' }
const LOOK = { accent: '#55f', fill: '#222', card: '#222', ok: '#0a0', warn: '#a00' }

function flat(node: any, out: any[] = []) {
  if (Array.isArray(node)) node.forEach(n => flat(n, out))
  else if (node && typeof node === 'object') {
    out.push(node)
    flat(node.props?.children ?? node.children, out)
  }
  return out
}

test('the native menu has the same switch under Save point, in the same modes, and it stores the pick', async () => {
  const was = { ...S.opts }
  const stored: any[] = []
  const quiet: any = new Proxy({}, { get: () => async () => undefined })
  const state = new Map<string, unknown>()
  const $: any = new Proxy({ state: { get: async (r: any) => ({ value: state.get(r.key), version: 0 }), set: async (r: any, v: unknown) => (state.set(r.key, v), { isSet: true, version: 1 }) }, store: { get: async () => ({ bankMode: 'auto' }), set: async (_k: string, v: unknown) => void stored.push(v) } } as any, { get: (o, k) => (k in o ? o[k as string] : quiet) })
  try {
    S.menuView = 'setup:saving'
    for (const [bankMode, isShown] of [['remind', false], ['off', false], ['auto-compact', true], ['auto', true]] as const) {
      S.opts = readOptions({ bankMode })
      const fields = flat(sectionBody($, UI, TONE, LOOK)).filter(n => n.type === 'Select')
      const keys = fields.map(n => String(n.key ?? n.props?.key))
      expect([bankMode, keys]).toEqual([bankMode, ['mn-sel-bankMode', 'mn-sel-autoBankAt', ...(isShown ? ['mn-sel-saveAhead'] : []), 'mn-sel-saveModel']])
      if (bankMode !== 'auto') continue
      expect(fields[2].props.value).toBe('on')
      const all = flat(sectionBody($, UI, TONE, LOOK))
      const title = all.findIndex(n => n.type === 'Text' && JSON.stringify(n).includes('Save as you go'))
      expect(all[title].props.wrap).toBe('wrap')
      expect(title < all.findIndex(n => n.type === 'Select' && n.props.value === 'on')).toBe(true)
      fields[2].onEvent({ value: 'off' })
      await new Promise(r => setTimeout(r, 0))
      expect(stored).toEqual([{ bankMode: 'auto', saveAhead: 'off' }])
      expect(S.opts.saveAhead).toBe('off')
    }
  } finally {
    S.opts = was
    S.menuView = null
    S.undo = null
    S.applied = null
  }
})

test("only the person's own messages count, and a clear starts the count again", async ($, on) => {
  const seen = fresh()
  const banks: any[] = []
  on('state.set', (_: any, e: any, next: any) => {
    if (JSON.stringify(e).includes('"bank"')) banks.push(e.value)
    return next(e)
  })
  const clock = engine(on, seen)
  on('classic.SessionStart', () => ({}))
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.settle()
  const say = async (text: string, origin?: any) => {
    await ($ as any).prompt.submit({ text, ...(origin ? { origin } : {}) })
    await clock.settle()
  }
  const count = () => (banks[banks.length - 1]?.asks ?? []).length
  await say('Plan the second chapter')
  expect(count()).toBe(1)
  await say('/compact')
  await say('[savepoint save] draft it')
  await say('Continue from my save: C:/x.md')
  await say('A task finished', { kind: 'task' })
  expect(count()).toBe(1)
  ;(seen as any).refuses = (e: any) => e.text.includes('blocked')
  await say('This one is blocked')
  expect(count()).toBe(1)
  await say('Now the third')
  expect(count()).toBe(2)
  await ($ as any).classic.SessionStart({ source: 'clear' })
  await clock.settle()
  expect(count()).toBe(0)
})
