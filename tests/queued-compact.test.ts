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
import { register } from '../hooks/register'
import { compactOrSlash } from '../hooks/save'
import { getBank, S, setMeter } from '../hooks/shared'
import { MIN, HOUR, times, withIdle, type IdleHost } from './fixtures/idle-host'

type Fire = (name: string, e: any, base?: any) => Promise<any>

async function atSavePoint(act: (fire: Fire, h: IdleHost) => Promise<unknown>, then: (h: IdleHost, fire: Fire, seen: { ran: number; compacted: number; skips: string[]; act: typeof act }) => Promise<void>) {
  await withIdle({ bankMode: 'auto-compact' }, async h => {
    const hooks = new Map<string, any>()
    const on: any = (name: string, a: any, b: any) => {
      if (typeof a === 'function') hooks.set(name, a)
      else void b
      return { catch: () => undefined }
    }
    const opts = S.opts
    register(on, {} as any)
    S.opts = opts
    const seen = { ran: 0, compacted: 0, skips: [] as string[], act }
    const fire: Fire = async (name, e, base = {}) => {
      const r = await hooks.get(name)(h.$, e, async () => base)
      await S.queue
      return r
    }
    const compact = async () => {
      const r = await fire('session.compact', { trigger: 'manual' }, { messages: [], tokensAfter: 20_000 })
      if (r.skip === undefined) seen.compacted++
      else seen.skips.push(r.skip)
      return r
    }
    h.$.session.compact = async () => { throw new Error('compact is not available in a headless (-p / SDK) session') }
    h.$.command = {
      run: async () => {
        seen.ran++
        await seen.act(fire, h)
        await compact()
      },
    }
    await h.cache({ ttlMs: HOUR, ttlFromEngine: true, lastMainAt: h.at() })
    await h.bank({ lastBankAt: h.at() - 40 * MIN, bankedCtx: 100_000, edits: times(3, h.at() - 20 * MIN), lastEditAt: h.at() - 19 * MIN })
    h.seen.usage = { context: { tokens: 640_000, percent: 60 } }
    await setMeter(h.$, m => ({ ...m!, ctxTokens: 640_000 }))
    await h.run(2 * MIN)
    await then(h, Object.assign(fire, { compact }), seen)
  })
}

const nothing = async () => undefined
const says = async (fire: Fire, text: string) => {
  await fire('turn.start', { turnId: 't1', text })
  await fire('turn.complete', { turnId: 't1', durationMs: 1000 })
}

test('the /compact savepoint queues after an automatic save runs while the person is away', async () => {
  for (const text of ['/compact Keep the latest decisions', '<command-name>/compact</command-name>']) {
    await atSavePoint(fire => fire('turn.start', { turnId: 'c1', text }), async (h, _fire, seen) => {
      expect([h.saves(), seen.ran, seen.compacted, seen.skips]).toEqual([1, 1, 1, []])
      expect((await getBank(h.$)).isCompactLeft).toBe(false)
    })
  }
})

test('the queued /compact is skipped when the person came back, and the next pause does it', async () => {
  const ways: [string, (fire: Fire) => Promise<unknown>][] = [
    ['a turn runs', fire => fire('turn.start', { turnId: 't1', text: 'one more thing' })],
    ['a turn came and went', fire => says(fire, 'one more thing')],
    ['a message was sent', fire => fire('prompt.submit', { text: '/review the plan' })],
    ['typing began', fire => fire('prompt.edit', { text: 'w' })],
  ]
  for (const [name, act] of ways) {
    await atSavePoint(act, async (h, fire, seen) => {
      expect([name, h.saves(), seen.ran, seen.compacted]).toEqual([name, 1, 1, 0])
      expect(seen.skips).toEqual(['Your save is kept, but compaction was skipped.'])
      expect((await getBank(h.$)).isCompactLeft).toBe(true)
      seen.act = nothing
      await h.pass(12 * MIN)
      await says(fire, 'thanks')
      await h.run(2 * MIN)
      expect([name, seen.ran, seen.compacted]).toEqual([name, 2, 1])
      expect((await getBank(h.$)).isCompactLeft).toBe(false)
    })
  }
})

test('the queued /compact is skipped when the save is gone by then', async () => {
  await atSavePoint(async (_fire, h) => {
    for (const p of [...h.files.keys()]) if (/\/savepoints\/\d[^/]+\.md$/.test(p)) h.files.delete(p)
  }, async (h, _fire, seen) => {
    expect([seen.ran, seen.compacted, seen.skips.length]).toEqual([1, 0, 1])
    expect(seen.skips[0]).not.toContain('is kept')
    expect((await getBank(h.$)).isCompactLeft).toBe(true)
  })
})

test("the person's own compaction is never skipped for having typed", async () => {
  await atSavePoint(nothing, async (_h, fire, seen) => {
    expect(seen.compacted).toBe(1)
    await fire('prompt.edit', { text: '/compact' })
    const r = await (fire as any).compact()
    expect([r.skip, seen.compacted]).toEqual([undefined, 2])
  })
  await withIdle({}, async h => {
    expect(S.queuedCompactAt).toBeNull()
    h.$.session.compact = async () => { throw new Error('a turn is running') }
    let mark: unknown = 'none'
    h.$.command = { run: async () => void (mark = S.queuedCompactAt) }
    await compactOrSlash(h.$, undefined)
    expect(mark).toBeNull()
  })
})
