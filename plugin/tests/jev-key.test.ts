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
import { setJevOptionKey, forgetJevKey, jevKey, jevKeySource, askJev, jevUrlOf, JEV_URL, jevBody, jevFailure, parseJevPick, testJudge, hasOldJevEnv, noteOldJevEnv, openJevConfigure, JEV_ENV_NOTED_KEY } from '../hooks/effort'
import { DEFAULT_OPTIONS, readOptions } from '../hooks/core'
import { jevKeyButtons, judgeWhoList, jevKeyLine, jevKeyState, paneScene, type PaneData } from '../hooks/pane-scenes'
import { messageBlock, redactKeys } from '../hooks/transcript'
import { S } from '../hooks/shared'

// The Jev key comes only from the plugin's jevKey option (secure storage).
// savepoint never reads, writes or removes ~/.config/jev/.env; it only checks
// that the file exists, for a one-time note.

// The real path: the Judge page scene, as the dock draws it.
const card = (extra: Partial<PaneData>, width = 560) => paneScene({
  opts: { ...DEFAULT_OPTIONS, judge: 'jev', effortMode: 'auto' }, width, scheme: 'dark', version: '0.1.0', now: Date.UTC(2026, 10, 24, 12), applied: null, flash: null, undo: null, isArmed: false, isPaused: false,
  saveFolder: 'D:/w/.claude/savepoints', saves: [], savesCount: 0, savesPerPage: 5, tab: 'Judge', session: null, lastSaveMs: null, lastSaveName: null,
  live: { ctx: 10, cacheLeft: null, cacheTtl: null, warmToday: 0, warmHours: Array.from({ length: 12 }, () => 0), judge: null }, cache: null, ...extra,
} as any)

// A host that records every file call: the .env file must never be opened.
function fileSpy(present: string[]) {
  const reads: string[] = []
  const writes: string[] = []
  const runs: string[][] = []
  const toasts: string[] = []
  const fetches: any[] = []
  let reply: any = null
  const store: Record<string, unknown> = {}
  const $: any = {
    env: { get: async (n: string) => (n === 'USERPROFILE' ? 'C:/u' : n === 'TYPESAFE_API_KEY' ? 'ts_env_ignored' : undefined) },
    fs: {
      read: async (p: string) => (reads.push(p), 'TYPESAFE_API_KEY=ts_from_file'),
      write: async (p: string) => void writes.push(p),
      delete: async (p: string) => void writes.push('delete ' + p),
      remove: async (p: string) => void writes.push('remove ' + p),
      exists: async (p: string) => present.includes(p.replace(/\\/g, '/')),
    },
    process: { run: async (argv: string[]) => (runs.push(argv), { exitCode: 0 }) },
    store: { get: async (k: string) => store[k], set: async (k: string, v: unknown) => void (store[k] = v) },
    state: { get: async () => ({ value: undefined, version: 0 }), set: async () => ({ isSet: true, version: 1 }) },
    session: { root: async () => 'D:/work/proj', id: async () => 'abcd1234ffff', messages: async () => [] },
    ui: { toast: (t: string) => void toasts.push(t) },
    clock: { sleep: (_ms: number) => new Promise(() => undefined) },
    http: { fetch: async (url: string, init: any) => (fetches.push({ url, init }), reply) },
  }
  return { $, reads, writes, runs, toasts, store, fetches, setReply: (r: any) => (reply = r) }
}

test('Jev key: only the jevKey option; never a file or the environment', async () => {
  const was = S.opts
  S.opts = { ...S.opts, judge: 'jev' }
  const w = fileSpy(['C:/u/.config/jev/.env'])
  setJevOptionKey('ts_option')
  forgetJevKey()
  expect(await jevKey(w.$)).toBe('ts_option')
  expect(jevKeySource()).toBe('option')
  setJevOptionKey('')
  forgetJevKey()
  expect(await jevKey(w.$)).toBe(undefined)
  expect(jevKeySource()).toBe(null)
  expect(w.reads).toEqual([])
  forgetJevKey()
  S.opts = was
})

test('the old ~/.config/jev/.env is never read, written or removed; only its existence is checked, once', async () => {
  const w = fileSpy(['C:/u/.config/jev/.env'])
  expect(await hasOldJevEnv(w.$)).toBe(true)
  expect(await noteOldJevEnv(w.$)).toBe(true)
  expect(w.toasts.length).toBe(1)
  expect(w.toasts[0]).toContain('no longer reads ~/.config/jev/.env')
  expect(w.toasts[0]).not.toContain('ts_from_file')
  expect(w.store[JEV_ENV_NOTED_KEY]).toBe(true)
  // One time only.
  expect(await noteOldJevEnv(w.$)).toBe(false)
  expect(w.toasts.length).toBe(1)
  expect(w.reads).toEqual([])
  expect(w.writes).toEqual([])
  expect(w.runs).toEqual([])
  // No file, no note.
  const none = fileSpy([])
  expect(await noteOldJevEnv(none.$)).toBe(false)
  expect(none.toasts).toEqual([])
  expect(none.store[JEV_ENV_NOTED_KEY]).toBe(undefined)
})

test('Open setting runs /plugin configure savepoint@savepoint, else fills it in the prompt box', async () => {
  const runs: any[] = []
  const fills: any[] = []
  const ok: any = { command: { run: async (a: any) => void runs.push(a) }, prompt: { fill: async (a: any) => (fills.push(a), { isFilled: true }) } }
  expect(await openJevConfigure(ok)).toBe('ran')
  expect(runs).toEqual([{ command: 'plugin', args: 'configure savepoint@savepoint' }])
  const refused: any = { command: { run: async () => Promise.reject(new Error('unknown command')) }, prompt: { fill: async (a: any) => (fills.push(a), { isFilled: true }) } }
  expect(await openJevConfigure(refused)).toBe('filled')
  expect(fills[0]).toEqual({ text: '/plugin configure savepoint@savepoint', mode: 'replace' })
  const neither: any = { command: { run: async () => Promise.reject(new Error('x')) }, prompt: { fill: async () => ({ isFilled: false }) } }
  expect(await openJevConfigure(neither)).toBe('none')
})

test('Jev key: a typed key never reaches a save or the last-messages text', () => {
  expect(redactKeys('/savepoint jev-key ts_secret_123')).toBe('/savepoint jev-key [key not kept]')
  expect(redactKeys('/savepoint jev-key clear')).toBe('/savepoint jev-key clear')
  expect(messageBlock({ role: 'user', text: 'run /savepoint jev-key ts_secret_123 now' })).not.toContain('ts_secret_123')
})

test('Jev key card: Key set or No key, one line, one Open setting button', () => {
  expect(jevKeyState('option')).toBe('Key set')
  expect(jevKeyState(null)).toBe('No key')
  expect(jevKeyLine('option')).toBe('Kept in secure storage.')
  expect(jevKeyLine(null)).toBe('')
  expect(judgeWhoList()[1]![2]).toContain('TypeSafe')
  expect(jevKeyButtons(null).map(b => [b.id, b.label, b.kind])).toEqual([['jev-key:configure', 'Open setting', 'primary']])
  expect(jevKeyButtons('option').map(b => [b.id, b.label])).toEqual([['jev-key:configure', 'Open setting']])
})

test('Jev key card: one button, the get link only while empty, no file path drawn', () => {
  for (const width of [410, 560, 960]) {
    for (const from of ['option', null] as const) {
      const sc = card({ jevKeyFrom: from }, width)
      expect(sc.regions.filter(q => q.id === 'jev-key:configure').length).toBe(1)
      expect(sc.regions.some(q => q.id === 'jev-key:set' || q.id === 'jev-key:remove' || q.id === 'jev-key:cancel')).toBe(false)
      expect(sc.svg()).not.toContain('.config/jev')
    }
  }
  const set = card({ jevKeyFrom: 'option' })
  expect(set.svg()).toContain('Key set')
  expect(set.regions.some(r => r.id === 'jev-key:get')).toBe(false)
  const empty = card({ jevKeyFrom: null })
  expect(empty.svg()).toContain('No key')
  expect(empty.regions.filter(r => r.id === 'jev-key:get').length).toBe(1)
})

test('JEV_URL only on a typesafe https host', () => {
  expect(jevUrlOf('http://api.typesafe.ai/v1/systemone')).toBe(JEV_URL)
  expect(jevUrlOf('https://evil.example/collect')).toBe(JEV_URL)
  expect(jevUrlOf('https://staging.typesafe.ai/v1/systemone')).toBe('https://staging.typesafe.ai/v1/systemone')
})

test('a key Jev refuses is read again on the next ask', async () => {
  const $ = { env: { get: async () => '' }, fs: { read: async () => '' }, http: { fetch: async () => ({ ok: false, status: 401, text: '' }) }, clock: { sleep: () => new Promise(() => undefined) } }
  const was = S.opts.judge
  S.opts.judge = 'jev'
  setJevOptionKey('k1')
  forgetJevKey()
  try {
    expect(await jevKey($)).toBe('k1')
    setJevOptionKey('k2')
    await askJev($, 'k1', 'hello')
    expect(await jevKey($)).toBe('k2')
  } finally {
    S.opts.judge = was
    setJevOptionKey('')
    forgetJevKey()
  }
})

test('Jev judge: request body, answers, failures, the option key, no file read', async () => {
  const b = jevBody('fix the bug')
  expect(b.model).toBe('jev-latest')
  expect(Object.keys(b.questions)).toEqual(['effort', 'simple'])
  expect(parseJevPick(JSON.stringify({ answers: { effort: { choice: 'high', confidence: 0.8 }, simple: { choice: 'no' } } }))).toEqual({ effort: 'high', isSimple: false })
  expect(parseJevPick(JSON.stringify({ result: { answers: { effort: { choice: 'max' }, simple: { choice: 'yes' } } } }))).toEqual({ effort: 'high', isSimple: true })
  expect(parseJevPick(JSON.stringify({ answers: { effort: { choice: 'low', confidence: 0.3 } } }))).toBe('unsure')
  expect(parseJevPick('not json')).toBe(null)
  expect(jevFailure(402)).toBe('Jev refused the request: check your TypeSafe account (402)')
  expect(jevFailure('no-key')).not.toContain('.env')
  expect(readOptions({ judge: 'jev' }).judge).toBe('jev')
  expect(readOptions({ judge: 'x' }).judge).toBe('haiku')
  const was = S.opts
  S.opts = { ...S.opts, judge: 'jev' }
  setJevOptionKey('ts_test')
  forgetJevKey()
  const h = fileSpy(['C:/u/.config/jev/.env'])
  h.setReply({ ok: true, status: 200, text: JSON.stringify({ answers: { effort: { choice: 'low', confidence: 0.9 }, simple: { choice: 'yes' } } }) })
  const r = await testJudge(h.$)
  expect(r.isOk).toBe(true)
  expect(h.fetches[0].init.headers.authorization).toBe('Bearer ts_test')
  h.setReply({ ok: false, status: 401, text: '' })
  expect((await testJudge(h.$)).text).toContain('rejected the key (401)')
  expect(h.fetches.every((f: any) => f.url === JEV_URL)).toBe(true)
  expect(h.reads).toEqual([])
  expect(h.writes).toEqual([])
  setJevOptionKey('')
  forgetJevKey()
  S.opts = was
})
