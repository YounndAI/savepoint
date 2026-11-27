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
import { diag, JUDGE_TALLY_V, loadDiag, noteTurn, writeDiag } from '../hooks/diag'

import { ROOT, engine, fresh } from './fixtures/engine-host'
import { PANE_ROOT, PANE_DIAG, paneEngine, paneFresh, panePressIn, mountPane } from './fixtures/pane-host'

function host(files: Record<string, string> = {}, env: Record<string, string> = {}) {
  const m = new Map<string, { value: unknown; version: number }>()
  const k = (r: any) => `${r?.plugin}/${r?.key}`
  const store: Record<string, unknown> = {}
  const norm = (p: string) => p.replace(/\\/g, '/')
  const dirs = new Set<string>()
  const fetches: any[] = []
  let reply: any = null
  const $: any = {
    state: {
      get: async (r: any) => m.get(k(r)) ?? { value: undefined, version: 0 },
      set: async (r: any, value: unknown) => {
        const v = (m.get(k(r))?.version ?? 0) + 1
        m.set(k(r), { value, version: v })
        return { isSet: true, version: v }
      },
    },
    store: {
      get: async (key: string) => store[key],
      set: async (key: string, v: unknown) => {
        store[key] = v
      },
      delete: async (key: string) => {
        delete store[key]
      },
    },
    fs: {
      read: async (p: string) => {
        if (!(norm(p) in files)) throw new Error('ENOENT')
        return files[norm(p)]
      },
      write: async (p: string, t: string) => {
        files[norm(p)] = t
      },
      exists: async (p: string) => norm(p) in files || dirs.has(norm(p)),
      stat: async (p: string) => (dirs.has(norm(p)) ? { kind: 'directory', isLink: false, mtimeMs: 1, size: 0 } : norm(p) in files ? { kind: 'file', isLink: false, mtimeMs: 1, size: 1 } : null),
      list: async () => [],
    },
    env: { get: async (n: string) => env[n] },
    session: { root: async () => 'D:/work/proj', id: async () => 'abcd1234ffff', messages: async () => [] },
    process: { run: async () => ({ code: 1, stdout: '' }) },
    ui: { toast: () => undefined },
    clock: { sleep: (_ms: number) => new Promise(() => undefined) },
    http: {
      fetch: async (url: string, init: any) => {
        fetches.push({ url, init })
        return reply
      },
    },
  }
  return { $, files, store, dirs, fetches, setReply: (r: any) => (reply = r) }
}

async function warm($: any) {
  const s = $.turn.step({ turnId: 't1', index: 0, model: 'claude-opus-5-5', effort: 'medium' })
  for await (const _ of s) void _
}

const DIAG = 'C:/Users/test/.claude/savepoint/diag/abcdef12.json'

const DIAG_W = DIAG.replace(/\//g, '\\')

test('the run log survives a restart: the kept file is merged and loaded, never overwritten', async () => {
  const dp = 'C:/u/.claude/savepoint/diag/abcd1234.json'
  const kept = { turns: [{ at: '2026-11-23T10:00:00Z', kind: 'step', model: 'opus' }], warm: [], compacts: [], judgeV: JUDGE_TALLY_V, judge: { turns: 4, low: 2, medium: 1, high: 1, routed: 0 } }
  const h = host({ [dp]: JSON.stringify(kept) }, { USERPROFILE: 'C:/u' })
  diag.turns = []
  noteTurn({ kind: 'step', model: 'sonnet' })
  expect(await loadDiag(h.$, dp)).toBe(true)
  expect(diag.turns.length).toBe(2)
  expect(diag.turns[0]).toEqual(kept.turns[0])
  expect(diag.judge.turns).toBeGreaterThan(3)
  await writeDiag(h.$)
  const after = JSON.parse(h.files[dp]!)
  expect(after.turns.length).toBe(2)
  expect(after.judgeV).toBe(JUDGE_TALLY_V)
  // A file that cannot be parsed is never overwritten.
  const bad = 'C:/u/.claude/savepoint/diag/bad00000.json'
  const h2 = host({ [bad]: '{broken' })
  expect(await loadDiag(h2.$, bad)).toBe(false)
  expect(h2.files[bad]).toBe('{broken')
})

test('a restart merges the kept run log before the first diag write', async ($, on) => {
  const seen = fresh()
  seen.writes.set(DIAG_W, JSON.stringify({ turns: [{ at: 'x', kept: 'old-turn' }], warm: [{ at: 'y', ok: true, read: 1, write: 0, note: 'old-warm' }], compacts: [] }))
  const clock = engine(on, seen)
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.advance(60_000)
  await clock.settle()
  const text = String(seen.writes.get(DIAG_W))
  expect(text).toContain('"perf"')
  expect(text).toContain('old-turn')
  expect(text).toContain('old-warm')
})

test('a run log that cannot be read is never overwritten', async ($, on) => {
  const seen = fresh()
  seen.writes.set(DIAG_W, '{not json')
  const clock = engine(on, seen)
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.advance(60_000)
  await clock.settle()
  expect(seen.writes.get(DIAG_W)).toBe('{not json')
})

test('every pane press reaches the run log on disk', async ($, on) => {
  const seen = paneFresh()
  const clock = paneEngine(on, seen)
  await $.session.start({ cwd: PANE_ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.settle()
  await ($ as any).command.run({ command: 'savepoint', args: 'settings' })
  await clock.settle()
  const pane = await mountPane($)
  await panePressIn(pane, 'tab:Look', clock)
  expect(String(seen.writes.get(PANE_DIAG) ?? '')).toContain('press tab:Look')
  await pane.unmount()
})
