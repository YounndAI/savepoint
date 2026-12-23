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
import { aheadDue, hasNewWork } from '../hooks/ahead'
import { cacheAfterStep, clockFromEngine, noteClock, recordEdit, recordStep, refreshMeter, ttlOfUsage } from '../hooks/edits'
import { needsSave, resetClock } from '../hooks/core'
import { getBank, getCache, S, setBank, setMeter, updateNow } from '../hooks/shared'
import { matchBankTurn, promptBank, reprimeTarget, saveDraftTool, setDraftToolReady, settleBank, submitBank } from '../hooks/save'
import { maybeKeepWarm, warmNow } from '../hooks/warm'
import type { BankState, CacheState } from '../types'
import { HOUR, MIN, times, withIdle } from './fixtures/idle-host'

const T = Date.UTC(2026, 10, 24, 9, 0)
const FIVE = 5 * MIN
const bank = (over: Partial<BankState> = {}): BankState => ({ lastBankAt: T, lastBankPath: null, lastEditAt: null, lastEditPath: null, heldAt: null, heldForEditAt: null, bankPendingAt: null, lastAutoBankAt: null, reprimedAt: null, bankedCtx: 100_000, ...over })
const cache = (over: Partial<CacheState> = {}): CacheState => ({ lastMainAt: null, ttlMs: null, firstRead: 0, firstWrite: 0, lastSpawnWrite: null, lastGapMs: null, ttlFromEngine: false, ...over })
const edited = (n: number, at = T + 1) => ({ edits: times(n, at), lastEditAt: at + n })
const due = (b: BankState, at: number, c = cache(), ctx = 100_000) => aheadDue(b, c, ctx, at)

test('by count: 10 edits and messages together, and half an hour since the last save', () => {
  expect(due(bank(edited(9)), T + 40 * MIN)).toBeNull()
  expect(due(bank(edited(10)), T + 29 * MIN)).toBeNull()
  expect(due(bank(edited(10)), T + 30 * MIN)).toBe('count')
  expect(due(bank({ ...edited(4), agentEdits: times(3, T + 2), asks: times(3, T + 3) }), T + 30 * MIN)).toBe('count')
  expect(due(bank({ asks: times(10, T + 3) }), T + 30 * MIN)).toBe('count')
})

test('by time: two hours with new work; one or two messages alone are never new work', () => {
  expect(due(bank(edited(1)), T + 2 * HOUR - 1)).toBeNull()
  expect(due(bank(edited(1)), T + 2 * HOUR)).toBe('time')
  expect(due(bank({ asks: times(2, T + 1) }), T + 9 * HOUR)).toBeNull()
  expect(due(bank({ asks: times(3, T + 1) }), T + 2 * HOUR)).toBe('time')
  expect(due(bank(), T + 2 * HOUR, cache(), 114_999)).toBeNull()
  expect(due(bank(), T + 2 * HOUR, cache(), 115_000)).toBe('time')
  expect(due(bank(edited(1, T - 9)), T + 2 * HOUR)).toBeNull()
})

test('before cold: 8 to 2 minutes left, only on a cache known to last an hour', () => {
  const at = T + 60 * MIN
  const left = (ms: number, over: Partial<CacheState> = {}) => cache({ ttlMs: HOUR, ttlFromEngine: true, lastMainAt: at + ms - HOUR, ...over })
  const b = bank(edited(1))
  expect(due(b, at, left(8 * MIN + 1000))).toBeNull()
  expect(due(b, at, left(8 * MIN - 1000))).toBe('cool')
  expect(due(b, at, left(2 * MIN))).toBe('cool')
  expect(due(b, at, left(2 * MIN - 1000))).toBeNull()
  expect(due(b, at, left(5 * MIN, { ttlMs: null, ttlFromEngine: false }))).toBeNull()
  expect(due(b, at, cache({ ttlMs: FIVE, ttlFromEngine: true, lastMainAt: at - MIN }))).toBeNull()
  const seeded: any = { ...left(5 * MIN), ttlFromEngine: false, seededAt: at + 5 * MIN - HOUR }
  expect(due(b, at, seeded)).toBeNull()
  expect(due(bank({ asks: [T + 1] }), at, left(5 * MIN))).toBeNull()
})

test('a chat with no save counts from its first unsaved work, and an empty one is never due', () => {
  const none = bank({ lastBankAt: null, bankedCtx: null })
  expect(needsSave(none, 400_000)).toBe(true)
  expect(hasNewWork(none, 400_000)).toBe(false)
  expect(due(none, T + 99 * HOUR, cache(), 400_000)).toBeNull()
  const writer = { ...none, asks: times(10, T) }
  expect(due(writer, T + 29 * MIN)).toBeNull()
  expect(due(writer, T + 30 * MIN)).toBe('count')
})

test('the cache lifetime comes from the token field above zero, the shorter if both are', () => {
  expect(ttlOfUsage({ ephemeral_1h_input_tokens: 900, ephemeral_5m_input_tokens: 0 })).toBe(HOUR)
  expect(ttlOfUsage({ ephemeral_1h_input_tokens: 0, ephemeral_5m_input_tokens: 900 })).toBe(FIVE)
  expect(ttlOfUsage({ ephemeral_1h_input_tokens: 900, ephemeral_5m_input_tokens: 900 })).toBe(FIVE)
  expect(ttlOfUsage({ ephemeral_1h_input_tokens: 0, ephemeral_5m_input_tokens: 0 })).toBeNull()
  expect(ttlOfUsage({})).toBeNull()
  const step = { isMain: true, isFirst: false, read: 0, write: 900, ctx: 100_000, servedAt: T, model: 'claude-opus-5-5', chatModel: 'claude-opus-5-5', ttl: FIVE }
  expect(cacheAfterStep(cache(), step)).toMatchObject({ ttlMs: FIVE, ttlFromEngine: true, lastMainAt: T })
  expect(cacheAfterStep(cache(), { ...step, isFirst: true })).toMatchObject({ ttlMs: FIVE, ttlFromEngine: true })
  expect(cacheAfterStep(cache({ ttlMs: HOUR, ttlFromEngine: true }), { ...step, ttl: null })).toMatchObject({ ttlMs: HOUR, ttlFromEngine: true })
  expect(cacheAfterStep(cache(), { ...step, model: 'claude-haiku-5-5' }).ttlMs).toBeNull()
  expect(cacheAfterStep(cache(), { ...step, isMain: false }).ttlMs).toBeNull()
})

test("Claude Code's own cache clock wins, but never brings back a cache from before a compaction", () => {
  const told = { isWarm: true, ttl: '1h', expiresAt: T + HOUR }
  expect(clockFromEngine(cache(), told, T + MIN)).toMatchObject({ ttlMs: HOUR, ttlFromEngine: true, lastMainAt: T })
  const after = resetClock(cache({ lastMainAt: T, ttlMs: HOUR, ttlFromEngine: true }), T + 5 * MIN)
  expect(clockFromEngine(after, told, T + 6 * MIN).lastMainAt).toBeNull()
  expect(clockFromEngine(after, { ...told, expiresAt: T + 7 * MIN + HOUR }, T + 8 * MIN).lastMainAt).toBe(T + 7 * MIN)
  expect(clockFromEngine(cache({ lastMainAt: T }), { isWarm: false, ttl: '5m' }, T + MIN)).toMatchObject({ ttlMs: FIVE, lastMainAt: null })
  expect(clockFromEngine(cache(), { isWarm: false, ttl: '1h', expiresAt: T }, T + MIN).lastMainAt).toBe(T - HOUR)
  const same = cache({ lastMainAt: T, ttlMs: HOUR, ttlFromEngine: true })
  expect(clockFromEngine(same, told, T + MIN)).toBe(same)
  expect(clockFromEngine(same, { ttl: 'soon' }, T)).toBe(same)
})

test("an older clock from Claude Code never moves ours back, so one ping or save is not repeated", async () => {
  const ours = cache({ lastMainAt: T + 50 * MIN, ttlMs: HOUR, ttlFromEngine: true })
  expect(clockFromEngine(ours, { isWarm: true, ttl: '1h', expiresAt: T + HOUR }, T + 51 * MIN)).toBe(ours)
  const seeded: any = { ...cache({ lastMainAt: T + MIN }), seededAt: T + MIN }
  expect(clockFromEngine(seeded, { isWarm: true, ttl: '1h', expiresAt: T + HOUR }, T + 2 * MIN).lastMainAt).toBe(T)
  for (const read of [90_000, 0]) {
    await withIdle({ keepWarm: '8h' }, async h => {
      await h.cache({ ttlMs: HOUR, ttlFromEngine: true, lastMainAt: h.at() - 55 * MIN })
      h.seen.cacheRead = read
      const stale = { isWarm: true, ttl: '1h', expiresAt: h.at() + 5 * MIN }
      for (let i = 0; i < 8; i++) {
        await h.tick()
        await noteClock(h.$, stale)
      }
      expect(h.pings()).toBe(1)
    })
  }
})

test('a step reads the clock from Claude Code when it is there, and copes when it is not', async () => {
  await withIdle({}, async h => {
    const u = { cache_read_input_tokens: 5, ephemeral_1h_input_tokens: 9, ephemeral_5m_input_tokens: 0 }
    const at = h.at()
    await recordStep(h.$, true, false, u, at, 'claude-opus-5-5')
    expect(await getCache(h.$)).toMatchObject({ ttlMs: HOUR, lastMainAt: at })
    h.seen.usage = { ...h.seen.usage, promptCache: { isWarm: true, ttl: '5m', expiresAt: at + FIVE - 1000 } }
    await recordStep(h.$, true, false, u, at - 9000, 'claude-opus-5-5')
    expect(await getCache(h.$)).toMatchObject({ ttlMs: FIVE, lastMainAt: at - 1000 })
    h.$.session.usage = () => {
      throw new Error('gone')
    }
    await recordStep(h.$, true, false, u, at, 'claude-opus-5-5')
    expect(await getCache(h.$)).toMatchObject({ ttlMs: HOUR, lastMainAt: at })
  })
})

test('while messages may go to another model, the shared clock is not used', async () => {
  await withIdle({ routeMode: 'haiku' }, async h => {
    const at = h.at() - 1000
    h.seen.usage = { ...h.seen.usage, promptCache: { isWarm: true, ttl: '5m', expiresAt: h.at() + FIVE } }
    await recordStep(h.$, true, false, { ephemeral_1h_input_tokens: 9 }, at, 'claude-opus-5-5')
    expect(await getCache(h.$)).toMatchObject({ ttlMs: HOUR, lastMainAt: at })
  })
})

const busy = async (h: any, over: Partial<BankState> = {}) => {
  await h.cache({ ttlMs: HOUR, ttlFromEngine: true, lastMainAt: h.at() })
  await h.bank({ lastBankAt: h.at() - 40 * MIN, bankedCtx: 100_000, edits: times(10, h.at() - 20 * MIN), lastEditAt: h.at() - 19 * MIN, ...over })
}

test('10 changes and a pause: one save beside the chat, one toast, no turn, no compaction', async () => {
  await withIdle({}, async h => {
    await busy(h)
    await h.run(75_000)
    expect(h.saves()).toBe(0)
    await h.run(30_000)
    expect(h.seen.forks.length).toBe(1)
    expect(h.seen.models).toEqual([])
    expect(h.seen.submits).toEqual([])
    expect(h.seen.toasts.length).toBe(1)
    expect(h.seen.toasts[0]).toContain('Saved at')
    expect((await getBank(h.$)).edits).toEqual([])
    await h.run(30 * MIN)
    expect(h.saves()).toBe(1)
  })
})

test('off, Remind me and Off never save early; Save + compact does, and does not compact', async () => {
  for (const [settings, n] of [[{ saveAhead: 'off' }, 0], [{ bankMode: 'remind' }, 0], [{ bankMode: 'off' }, 0], [{ bankMode: 'auto-compact' }, 1]] as const) {
    for (const isLong of [true, false]) {
      await withIdle(settings, async h => {
        h.seen.isLong = isLong
        await busy(h)
        await h.run(3 * MIN)
        expect(h.saves()).toBe(n)
        expect(h.seen.models.length).toBe(isLong ? 0 : n)
        expect(h.seen.compacts).toBe(0)
      })
    }
  }
})

test('the save point is checked first and still compacts, unless the person came back meanwhile', async () => {
  for (const isBack of [false, true]) {
    for (const isLong of [true, false]) {
      await withIdle({ bankMode: 'auto-compact' }, async h => {
        h.seen.isLong = isLong
        await busy(h, { edits: times(1, h.at() - 1), lastEditAt: h.at() - 1 })
        await setMeter(h.$, m => ({ ...m!, ctxTokens: 640_000 }))
        if (isBack) h.seen.onFork = async () => void (S.lastTypedAt = h.at() + 1)
        await h.run(2 * MIN)
        expect(h.saves()).toBe(1)
        expect(h.seen.compacts).toBe(isBack ? 0 : 1)
      })
    }
  }
})

test('a save the person asked for in Save + compact still compacts', async () => {
  await withIdle({ bankMode: 'auto-compact' }, async h => {
    await busy(h)
    h.seen.onFork = async () => void (S.lastTypedAt = h.at() + 1)
    await submitBank(h.$, 'Save requested.', true)
    await h.run(15_000)
    expect(h.seen.compacts).toBe(1)
  })
})

test('every guard holds an early save back', async () => {
  const guards: [string, (h: any) => Promise<unknown> | void][] = [
    ['a running turn', h => updateNow(h.$, n => ({ ...n, turnStartedAt: h.at(), idleSince: null }))],
    ['typing', h => void (S.lastTypedAt = h.at() + 3 * MIN)],
    ['text in the prompt box', h => void (h.seen.box = 'wait')],
    ['paused after a compaction', () => void (S.autoPausedUntilBelow = true)],
    ['the 10 minute gap', h => h.bank({ lastAutoBankAt: h.at() - 5 * MIN })],
    ['another save', () => void (S.refreshStep = 'checking')],
  ]
  for (const [name, set] of guards) {
    await withIdle({}, async h => {
      await busy(h)
      await set(h)
      await h.run(3 * MIN)
      expect([name, h.saves()]).toEqual([name, 0])
    })
  }
})

test('a failed early save takes no turn, says nothing, and waits for the next pause', async () => {
  for (const isLong of [true, false]) {
    await withIdle({}, async h => {
      h.seen.isLong = isLong
      h.seen.reply = { isAnswered: false, text: '', reason: 'api-error' }
      await busy(h)
      await h.run(40 * MIN, 30_000)
      expect(h.saves()).toBe(1)
      expect(h.seen.submits).toEqual([])
      expect(h.seen.toasts).toEqual([])
      expect(S.failed).toBeNull()
      const b = await getBank(h.$)
      expect(b.bankPendingAt).toBeNull()
      expect(b.edits!.length).toBe(10)
      await h.turnEnds()
      await h.run(3 * MIN)
      expect(h.saves()).toBe(2)
    })
  }
})

test('a folder that refuses writes is found out before any request, and the early save stays quiet', async () => {
  await withIdle({}, async h => {
    await busy(h)
    h.$.fs.write = async () => {
      throw new Error('disk full')
    }
    await h.run(20 * MIN, 30_000)
    expect(h.saves()).toBe(0)
    expect(S.aheadFails).toBe(1)
    expect(h.seen.toasts).toEqual([])
    expect(S.failed).toBeNull()
    expect((await getBank(h.$)).edits!.length).toBe(10)
  })
})

test('an idle night saves once', async () => {
  await withIdle({}, async h => {
    await busy(h, { edits: times(1, h.at() - 1), lastEditAt: h.at() - 1, lastBankAt: h.at() - MIN })
    await h.run(12 * HOUR, 30_000)
    expect(h.saves()).toBe(1)
    expect(h.seen.forks.length).toBe(1)
  })
})

test('an unknown lifetime: past 3 minutes the lighter model writes, and the chat is never re-read', async () => {
  await withIdle({}, async h => {
    await busy(h, { lastBankAt: h.at() - 20 * MIN })
    await h.cache({ ttlMs: null, ttlFromEngine: false })
    await h.run(15 * MIN)
    expect(h.seen.models).toEqual(['sonnet'])
    expect(h.seen.forks).toEqual([])
  })
  await withIdle({}, async h => {
    await busy(h)
    await h.cache({ ttlMs: null, ttlFromEngine: false })
    await h.run(2 * MIN)
    expect(h.seen.forks.length).toBe(1)
  })
})

test('a 5 minute cache: no save before cold, and a late one goes to the lighter model', async () => {
  await withIdle({}, async h => {
    await busy(h, { edits: times(1, h.at() - 1), lastEditAt: h.at() - 1, lastBankAt: h.at() - 110 * MIN })
    await h.cache({ ttlMs: FIVE })
    await h.run(9 * MIN)
    expect(h.saves()).toBe(0)
    await h.run(2 * MIN)
    expect(h.seen.models).toEqual(['sonnet'])
    expect(h.seen.forks).toEqual([])
  })
})

test('after sleep it waits 90 seconds, then the lighter model writes', async () => {
  await withIdle({}, async h => {
    await busy(h, { edits: times(1, h.at() - 1), lastEditAt: h.at() - 1, lastBankAt: h.at() - MIN })
    await h.run(3 * MIN)
    await h.pass(5 * HOUR)
    await h.tick()
    await h.run(75_000)
    expect(h.saves()).toBe(0)
    await h.run(30_000)
    expect(h.seen.models).toEqual(['sonnet'])
    expect(h.seen.forks).toEqual([])
  })
})

test('with no compaction point the early rules still run', async () => {
  await withIdle({}, async h => {
    await busy(h)
    await setMeter(h.$, m => ({ ...m!, compactAt: null }))
    await h.run(2 * MIN)
    expect(h.saves()).toBe(1)
  })
})

test('a save that read the cache restarts its clock from the start of the request; one that did not leaves it', async () => {
  for (const read of [90_000, 0]) {
    await withIdle({}, async h => {
      await busy(h)
      h.seen.cacheRead = read
      let sentBy = 0
      h.seen.onFork = async () => {
        sentBy = h.at()
        await h.wait(30)
      }
      await h.run(90_000)
      expect(h.seen.forks.length).toBe(1)
      const idle = sentBy - (await getCache(h.$)).lastMainAt!
      expect(read > 0 ? idle >= 0 && idle < 1000 : idle >= 90_000 && idle < 92_000).toBe(true)
    })
  }
})

test('keep warm on: the save before cold replaces the ping, and nothing pings while a save runs', async () => {
  await withIdle({ keepWarm: '8h' }, async h => {
    await busy(h, { edits: times(1, h.at() - 1), lastEditAt: h.at() - 1, lastBankAt: h.at() - MIN })
    await h.run(100 * MIN)
    expect(h.saves()).toBe(1)
    expect(h.pings()).toBe(0)
    await h.run(10 * MIN)
    expect(h.pings()).toBe(1)
    await h.cache({ lastMainAt: h.at() - 56 * MIN })
    S.isForking = true
    await maybeKeepWarm(h.$)
    await warmNow(h.$)
    S.isForking = false
    expect(h.pings()).toBe(1)
  })
})

test('work done while a save is written stays unsaved: edits, agent edits and messages', async () => {
  for (const isLong of [true, false]) {
    await withIdle({}, async h => {
      h.seen.isLong = isLong
      await busy(h, { asks: times(4, h.at() - 5 * MIN) })
      let late = 0
      h.seen.onFork = async () => {
        await h.wait(5)
        late = h.at()
        await recordEdit(h.$, 'C:/work/demo/a.md', late, true)
        await setBank(h.$, b => ({ ...b, asks: [...(b.asks ?? []), late] }))
      }
      await h.run(90_000)
      expect(h.saves()).toBe(1)
      const b = await getBank(h.$)
      expect([b.edits, b.agentEdits, b.asks]).toEqual([[], [late], [late]])
      expect(b.lastBankAt! < b.lastEditAt!).toBe(true)
    })
  }
})

test('a save written as a turn keeps work done during that turn, and compacts only while the person is away', async () => {
  for (const isBack of [true, false]) await withIdle({ bankMode: 'auto-compact' }, async h => {
    await busy(h, { asks: times(4, h.at() - 5 * MIN) })
    setDraftToolReady(true)
    await h.run(15_000)
    await promptBank(h.$, 'C:/work/demo/.claude/savepoints/2026-11-24-abcdef12.md', 'Auto-save.', false, h.at())
    await matchBankTurn(h.$, 't1', h.seen.submits[0]!)
    await h.wait(5)
    const late = h.at()
    await recordEdit(h.$, 'C:/work/demo/a.md', late, true)
    await setBank(h.$, b => ({ ...b, asks: [...(b.asks ?? []), late] }))
    await h.wait(5)
    expect(JSON.stringify(await saveDraftTool(h.$, `${h.seen.reply.text}\n`, 't1'))).toContain('Saved')
    const b = await getBank(h.$)
    expect([b.edits, b.agentEdits, b.asks]).toEqual([[], [late], [late]])
    expect(b.lastBankAt! < b.lastEditAt!).toBe(true)
    await h.turnEnds()
    if (isBack) S.lastTypedAt = h.at()
    await settleBank(h.$, 't1', false)
    expect(h.seen.compacts).toBe(isBack ? 0 : 1)
  })
})

test("an edit to this chat's save clears its counted work; another save or a History copy changes nothing", async () => {
  await withIdle({}, async h => {
    await busy(h, { asks: times(4, h.at() - 5 * MIN) })
    const own = await reprimeTarget(h.$)
    const before = await getBank(h.$)
    S.heldAtMem = 7
    for (const other of ['2026-11-20-99999999.md', 'history/abcdef12/2026-11-23-0900.md']) await recordEdit(h.$, `C:/work/demo/.claude/savepoints/${other}`, h.at())
    expect(await getBank(h.$)).toEqual(before)
    expect(S.heldAtMem).toBe(7)
    await recordEdit(h.$, own, h.at())
    expect(await getBank(h.$)).toMatchObject({ edits: [], agentEdits: [], asks: [], workSince: null })
    expect(S.heldAtMem).toBeNull()
  })
})

test('after a compaction the recorded size drops, so new talk counts as new work', async () => {
  await withIdle({}, async h => {
    await h.bank({ lastBankAt: h.at(), bankedCtx: 600_000 })
    h.seen.usage = { context: { tokens: 0, percent: 0 } }
    await refreshMeter(h.$, false)
    expect((await getBank(h.$)).bankedCtx).toBe(600_000)
    h.seen.usage = { context: { tokens: 40_000, percent: 4 } }
    await refreshMeter(h.$, false)
    expect((await getBank(h.$)).bankedCtx).toBe(40_000)
    h.seen.usage = { context: { tokens: 55_000, percent: 5 } }
    await refreshMeter(h.$, false)
    const b = await getBank(h.$)
    expect(b.bankedCtx).toBe(40_000)
    expect(hasNewWork(b, 54_999)).toBe(false)
    expect(hasNewWork(b, 55_000)).toBe(true)
  })
})
