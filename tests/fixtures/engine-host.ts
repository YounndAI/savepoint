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
import { palette } from '../../hooks/svg-kit'

export const ROOT = 'C:/work/demo'

export const SID = 'abcdef12-0000-0000-0000-000000000000'

export function engine(on: any, seen: { submits: any[]; writes: Map<string, string>; forks: any[]; toasts: string[]; messages?: any[] }) {
  const clock = mock.clock(on, { now: Date.UTC(2026, 10, 20, 9, 0) })
  if ((seen as any).store) {
    const kept: Map<string, unknown> = new Map(Object.entries((seen as any).store))
    ;(seen as any).kept = kept
    on('store.get', (_: any, e: any) => ({ value: kept.get(e.key) }))
    const refuse = (k: string) => {
      const f: string[] | undefined = (seen as any).failSet
      const i = f ? f.indexOf(k) : -1
      return i >= 0 ? (f!.splice(i, 1), true) : false
    }
    on('store.set', (_: any, e: any) => {
      if (refuse(e.key) || ((seen as any).failWarm && e.key === 'settings' && e.value?.keepWarm === 'off')) return { deny: 'store refused' } as any
      kept.set(e.key, e.value)
      return { value: undefined }
    })
    on('store.delete', (_: any, e: any) => (kept.delete(e.key), { value: undefined }))
  } else mock.store(on)
  on('session.start', (_: any, e: any) => ({ cwd: e.cwd }))
  on('turn.step', async function* (_: any, e: any) {
    return { turnId: e.turnId, index: e.index, answer: 'ok', toolUses: [], usage: { input_tokens: 10, output_tokens: 5, cache_read_input_tokens: 8000, cache_creation_input_tokens: 0 }, stopReason: 'end_turn' }
  })
  on('command.run', () => ({ text: '' }))
  on('session.id', () => ({ value: SID }))
  on('session.root', () => ({ value: ROOT }))
  on('session.messages', () => ({ value: seen.messages ?? [] }))
  on('agent.list', () => ({ value: (seen as any).agents ?? [] }) as any)
  on('session.usage', () => ({ value: (seen as any).usage?.() ?? { context: { tokens: 1000, percent: 1 } } }))
  on('command.register', (_: any, e: any) => ({ value: { command: e.name } }))
  on('config.list', () => ({ value: (seen as any).configList?.() ?? [] }))
  on('ui.toast', (_: any, e: any) => {
    seen.toasts.push(String(e.text ?? e))
    return { value: undefined }
  })
  on('ui.close', () => ({ value: undefined }))
  on('ui.status', () => ({ value: undefined }))
  const locales = (): Record<string, string> => (seen as any).locales ?? {}
  on('fs.list', (_: any, e: any) => ({ value: /hooks[\\/]i18n[\\/]locales$/.test(String(e.path)) ? Object.keys(locales()).map(name => ({ name, kind: 'file', size: 0, mtimeMs: 0, isLink: false })) : [] }))
  on('fs.exists', (_: any, e: any) => ({ value: seen.writes.has(e.path) }))
  on('fs.read', (_: any, e: any) => {
    const lf = /hooks[\\/]i18n[\\/]locales[\\/]([\w-]+\.json)$/.exec(String(e.path))
    if (lf && locales()[lf[1]!] !== undefined) return { value: locales()[lf[1]!] }
    const whole = (seen as any).art && /[\\/]art[\\/]final[\\/]/.test(String(e.path)) ? (seen as any).art : (seen as any).logo && String(e.path).includes('assets/brand') ? (seen as any).logo : seen.writes.get(e.path) ?? null
    const off = Number(e.offset ?? e.options?.offset)
    if (typeof whole === 'string' && Number.isFinite(off) && off > 0) return { value: whole.slice(off) }
    return { value: whole }
  })
  on('fs.stat', (_: any, e: any) => ({ value: seen.writes.has(e.path) ? { mtimeMs: Date.now(), size: seen.writes.get(e.path)!.length } : null }))
  on('fs.write', (_: any, e: any) => {
    seen.writes.set(e.path, e.text)
    return { value: undefined }
  })
  on('env.get', (_: any, e: any) => ({ value: e.name === 'USERPROFILE' ? 'C:/Users/test' : null }))
  on('process.run', () => ({ value: { code: 1, stdout: '', stderr: 'not a repo' } }))
  on('prompt.fill', (_: any, e: any) => {
    ;(seen as any).fills = [...((seen as any).fills ?? []), e.text]
    return { isFilled: true }
  })
  on('prompt.submit', (_: any, e: any) => {
    if ((seen as any).refuses?.(e)) return { drop: 'refused' } as any
    seen.submits.push(e)
    return { text: e.text }
  })
  on('model.fork', async (_: any, e: any) => {
    seen.forks.push(e)
    await (seen as any).onFork?.(e)
    return { value: { isAnswered: true, text: (seen as any).forkText ?? `# Demo session\n\n${'line of state\n'.repeat(40)}`, usage: { cache_read_input_tokens: (seen as any).forkRead ?? 9000, cache_creation_input_tokens: 0 } } }
  })
  return clock
}

export function engineWith(on: any, seen: any, own: Record<string, (_: any, e: any, base: () => any) => any>) {
  const left = new Set(Object.keys(own))
  const clock = engine((name: string, hook: any) => {
    left.delete(name)
    const mine = own[name]
    on(name, mine ? (_: any, e: any) => mine(_, e, () => hook(_, e)) : hook)
  }, seen)
  for (const name of left) on(name, (_: any, e: any) => own[name]!(_, e, () => undefined))
  return clock
}

export const fresh = () => ({ submits: [] as any[], writes: new Map<string, string>(), forks: [] as any[], toasts: [] as string[], messages: undefined as any[] | undefined })

export const BAND = {
  plugin: 'savepoint',
  component: 'AbovePrompt',
  props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 12, bodyColumns: 100, scroll: { offset: 0, bodyRows: 11 } },
} as const

export const click = async (ui: any, x: number, y: number, inKey: string = 'menu-hit-all') => {
  await ui.pointer({ type: 'down', x, y, button: 'left', ...(inKey ? { in: inKey } : {}) })
  await ui.pointer({ type: 'up', x, y, button: 'left', ...(inKey ? { in: inKey } : {}) }).catch(() => undefined)
}

export const svgByAlt = async (ui: any, alt: string) => String((await ui.findAll({ type: 'Svg' })).find((x: any) => x?.props?.alt === alt)?.props?.source ?? '')

export const pic = (ui: any) => svgByAlt(ui, 'savepoint menu')

export const over = pic

export const tipLine = async (ui: any, text: RegExp | string) => {
  const accs = [palette('dark').acc, palette('light').acc]
  const all = await ui.findAll({ type: 'Text', text })
  return all.find((x: any) => accs.includes(x?.props?.color))
}

export const BAND_WIDE = { ...BAND, props: { ...BAND.props, bodyColumns: 100 } }

export const pressIn = async (ui: any, layerKey: string, id: string, clock: any) => {
  const layer = await ui.find({ key: layerKey })
  const r = (layer?.props?.props?.regions ?? []).find((x: any) => x.id === id)
  expect(r).toBeDefined()
  await click(ui, Math.floor((r.x + r.w / 2) / 7.5), Math.floor((r.y + r.h / 2) / 20), layerKey)
  await clock.settle()
}
