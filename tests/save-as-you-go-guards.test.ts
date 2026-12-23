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
import { aheadDue, hasNewWork, isJustAwake } from '../hooks/ahead'
import { diag } from '../hooks/diag'
import { clockFromEngine, recordEdit, recordStep, refreshMeter } from '../hooks/edits'
import { togglePaused } from '../hooks/footer'
import { currentMark, isStaleSave, stampSave, verifiedSave } from '../hooks/handoff'
import { hopCheck } from '../hooks/hop'
import { refreshSession } from '../hooks/refresh'
import { tick } from '../hooks/register'
import { checkAfterCompact, compactOrSlash, maybeAutoBank, submitBank } from '../hooks/save'
import { getBank, getCache, S, setBank, setMeter, updateNow } from '../hooks/shared'
import { derive, keptWarmWords, view } from '../hooks/state'
import { snapshot } from '../hooks/model'
import { keptWarmOf, maybeKeepWarm, warmNow } from '../hooks/warm'
import type { BankState, CacheState } from '../types'
import { HOUR, MIN, times, withIdle, type IdleHost } from './fixtures/idle-host'

const FIVE = 5 * MIN
const HEADLESS = 'compact is not available in a headless (-p / SDK) session'

const warm = (h: IdleHost, left = HOUR) => h.cache({ ttlMs: HOUR, ttlFromEngine: true, lastMainAt: h.at() - HOUR + left })
const due = async (h: IdleHost, over: Partial<BankState> = {}) => {
  await warm(h)
  await h.bank({ lastBankAt: h.at() - 40 * MIN, bankedCtx: 100_000, edits: times(10, h.at() - 20 * MIN), lastEditAt: h.at() - 19 * MIN, ...over })
}
const size = (h: IdleHost, n: number) => setMeter(h.$, m => ({ ...m!, ctxTokens: n }))
const say = (h: IdleHost, n: number) => setBank(h.$, b => ({ ...b, asks: [...(b.asks ?? []), ...times(n, h.at() - n - 1)] }))
const turn = async (h: IdleHost, ctx: number, asks = 0) => {
  await say(h, asks)
  await size(h, ctx)
  await h.turnEnds()
}
const settled = async () => {
  for (let i = 0; i < 400; i++) await Promise.resolve()
}

test('Save + compact still compacts at the save point after early saves', async () => {
  await withIdle({ bankMode: 'auto-compact' }, async h => {
    await warm(h)
    await h.bank({ lastBankAt: h.at() - MIN, bankedCtx: 602_000 })
    for (let round = 1; round <= 6; round++) {
      await turn(h, 602_000 + round * 6_000, 3)
      await h.run(58 * MIN, 30_000)
    }
    expect(h.seen.compacts).toBeGreaterThanOrEqual(2)
  })
  await withIdle({ bankMode: 'auto-compact' }, async h => {
    await due(h)
    await size(h, 590_000)
    await h.run(2 * MIN)
    expect([h.saves(), h.seen.compacts]).toEqual([1, 0])
    await h.pass(10 * MIN)
    await turn(h, 604_000)
    await h.run(3 * MIN)
    expect([h.saves(), h.seen.compacts]).toEqual([1, 1])
    expect((await getBank(h.$)).isCompactLeft).toBe(false)
    await h.run(40 * MIN, 30_000)
    expect(h.seen.compacts).toBe(1)
  })
})

test('a save at the save point whose compaction was held back is compacted at the next pause', async () => {
  await withIdle({ bankMode: 'auto-compact' }, async h => {
    await due(h)
    await size(h, 640_000)
    h.seen.onFork = async () => updateNow(h.$, n => ({ ...n, idleSince: h.at() + 1 }))
    await h.run(2 * MIN)
    expect([h.saves(), h.seen.compacts]).toEqual([1, 0])
    await h.run(9 * HOUR, 30_000)
    expect([h.saves(), h.seen.compacts]).toEqual([1, 1])
  })
})

test('with only Save for me, a save that did not compact starts nothing later', async () => {
  await withIdle({}, async h => {
    await due(h)
    await size(h, 640_000)
    await h.run(2 * MIN)
    await h.pass(10 * MIN)
    await turn(h, 641_000)
    await h.run(20 * MIN)
    expect([h.saves(), h.seen.compacts]).toEqual([1, 0])
  })
})

test('an automatic compaction refused as busy is not queued; one the app cannot start directly runs while the person is away', async () => {
  for (const [why, isBack, ran] of [['a turn is running', false, 0], [HEADLESS, false, 1], [HEADLESS, true, 0]] as const) {
    await withIdle({ bankMode: 'auto-compact' }, async h => {
      const slash: string[] = []
      h.$.command = { run: async (e: any) => void slash.push(e.command) }
      h.$.session.compact = async () => {
        if (isBack) S.turnSince = h.at()
        throw new Error(why)
      }
      await due(h)
      await size(h, 640_000)
      await h.run(2 * MIN)
      expect([why, isBack, slash.length]).toEqual([why, isBack, ran])
      expect(h.seen.toasts.some(x => x.includes('run /compact'))).toBe(false)
      expect((await getBank(h.$)).isCompactLeft).toBe(true)
      await compactOrSlash(h.$, undefined)
      expect(slash.length).toBe(ran + 1)
    })
  }
})

test('the person who comes back during the last look at the prompt box stops the compaction', async () => {
  await withIdle({ bankMode: 'auto-compact' }, async h => {
    await due(h)
    await size(h, 640_000)
    h.seen.onFork = async () => {
      h.$.prompt.read = async () => {
        S.turnSince = h.at()
        return { text: '' }
      }
    }
    await h.run(2 * MIN)
    expect([h.saves(), h.seen.compacts]).toEqual([1, 0])
  })
})

test('two failed early saves in a row stop them and show the failure once; a press or a good save starts them again', async () => {
  for (const isFolder of [false, true]) {
    await withIdle({}, async h => {
      const good = h.seen.reply
      const write = h.$.fs.write
      if (isFolder) h.$.fs.write = async () => { throw new Error('read-only') }
      else h.seen.reply = { isAnswered: false, text: '', reason: 'api-error' }
      await due(h)
      const pauses = async (n: number) => {
        for (let i = 0; i < n; i++) {
          await h.pass(12 * MIN)
          await h.turnEnds()
          await h.run(2 * MIN)
        }
      }
      await pauses(1)
      expect(S.failed).toBeNull()
      await pauses(1)
      expect(S.failed?.reason).toBe('not-finished')
      expect(derive(await snapshot(h.$))).toBe('failed')
      S.failed = null
      await pauses(6)
      expect(h.saves()).toBe(isFolder ? 0 : 2)
      expect(S.failed).toBeNull()
      h.seen.reply = good
      h.$.fs.write = write
      await submitBank(h.$, 'Save requested.', true)
      await h.tick()
      expect(S.aheadFails).toBe(0)
      const n = h.saves()
      await h.bank({ lastBankAt: h.at() - 40 * MIN, edits: times(10, h.at() - 20 * MIN), lastEditAt: h.at() - 19 * MIN })
      await pauses(1)
      expect(h.saves()).toBe(n + 1)
    })
  }
})

test('Save pressed during an early save is kept: it runs after it, or only compacts when nothing changed', async () => {
  for (const [bankMode, isNew, saves, compacts] of [['auto-compact', false, 1, 1], ['auto-compact', true, 2, 1], ['auto', false, 1, 0], ['auto', true, 2, 0]] as const) {
    await withIdle({ bankMode }, async h => {
      await due(h)
      let isPressed = false
      h.seen.onFork = async () => {
        if (isPressed) return
        isPressed = true
        await h.wait(3)
        if (isNew) await say(h, 1).then(() => setBank(h.$, b => ({ ...b, asks: [h.at()] })))
        await submitBank(h.$, 'Save requested.', true)
      }
      await h.run(2 * MIN)
      expect([bankMode, isNew, h.saves(), h.seen.compacts]).toEqual([bankMode, isNew, saves, compacts])
      expect(S.heldSave).toBeNull()
    })
  }
})

test('typing or a new turn at the last moment stops an automatic save', async () => {
  for (const back of [() => void (S.lastTypedAt = Date.now()), () => void (S.turnSince = Date.now())]) {
    for (const where of ['clock', 'box'] as const) {
      await withIdle({}, async h => {
        await due(h)
        await h.pass(2 * MIN)
        if (where === 'clock') h.$.session.usage = async () => (back(), h.seen.usage)
        else h.$.prompt.read = async () => (back(), { text: '' })
        await maybeAutoBank(h.$)
        await settled()
        expect([where, h.saves()]).toEqual([where, 0])
      })
    }
  }
})

test('one request at a time: a save, Refresh and a ping never overlap', async () => {
  const once = async (settings: Record<string, unknown>, start: (h: IdleHost) => Promise<unknown>) =>
    withIdle(settings, async h => {
      let open = 0
      let most = 0
      h.seen.onFork = async () => {
        most = Math.max(most, ++open)
        await h.wait(3)
        open--
      }
      await due(h)
      await h.pass(2 * MIN)
      await start(h)
      await h.tick()
      expect(most).toBe(1)
    })
  await once({}, h => Promise.all([refreshSession(h.$), maybeAutoBank(h.$)]))
  await once({}, h => Promise.all([maybeAutoBank(h.$), warmNow(h.$)]))
  await once({}, h => Promise.all([warmNow(h.$), refreshSession(h.$), submitBank(h.$, 'Save requested.', true)]))
})

test('a save and a ping due on the same tick: only the save goes out', async () => {
  await withIdle({ keepWarm: '8h' }, async h => {
    await due(h, { edits: times(1, h.at() - 3 * HOUR), lastEditAt: h.at() - 3 * HOUR, lastBankAt: h.at() - 4 * HOUR })
    await updateNow(h.$, n => ({ ...n, idleSince: h.at() - 5 * MIN }))
    await warm(h, 5 * MIN)
    await h.tick()
    expect([h.saves(), h.pings()]).toEqual([1, 0])
  })
})

test('the pause switch in the drawer stops automatic saves, not keep warm', async () => {
  await withIdle({ keepWarm: '8h' }, async h => {
    await due(h)
    await togglePaused(h.$)
    expect(S.isPaused).toBe(true)
    await h.run(56 * MIN)
    expect([h.saves(), h.pings()]).toEqual([0, 1])
    await togglePaused(h.$)
    await h.tick()
    expect([h.saves(), h.pings()]).toEqual([1, 1])
  })
})

test('no save starts while a ping runs', async () => {
  await withIdle({ keepWarm: '8h' }, async h => {
    await due(h, { edits: times(10, h.at() - 26 * MIN), lastEditAt: h.at() - 25 * MIN, lastBankAt: h.at() - 26 * MIN + 10_000 })
    await h.cache({ ttlMs: FIVE })
    let open: () => void = () => undefined
    h.seen.onFork = () => new Promise<void>(done => (open = done))
    for (let i = 0; i < 24; i++) {
      await h.pass(15_000)
      tick(h.$)
      await S.queue
      await settled()
    }
    expect([h.pings(), h.saves(), S.isWarming]).toEqual([1, 0, true])
    h.seen.onFork = null
    open()
    await settled()
    await h.tick()
    expect([h.pings(), h.saves()]).toEqual([1, 1])
  })
})

test('a ping that never answers stops holding saves back', async () => {
  await withIdle({ keepWarm: '8h' }, async h => {
    await warm(h, 5 * MIN)
    let open: () => void = () => undefined
    h.seen.onFork = () => new Promise<void>(done => (open = done))
    void warmNow(h.$)
    await settled()
    h.seen.onFork = null
    await submitBank(h.$, 'Save requested.', true)
    expect([h.saves(), S.heldSave]).toEqual([0, 'Save requested.'])
    S.chatJobAt -= 4 * MIN
    S.heldSave = null
    await submitBank(h.$, 'Save requested.', true)
    while (S.isForking) await h.wait(0)
    expect(h.saves()).toBe(1)
    open()
    await settled()
    expect(S.chatJob).toBeNull()
  })
})

test('Save pressed during a ping waits for it and then runs', async () => {
  await withIdle({ keepWarm: '8h' }, async h => {
    await warm(h, 5 * MIN)
    h.seen.onFork = async () => {
      h.seen.onFork = null
      await submitBank(h.$, 'Save requested.', true)
      expect(h.seen.toasts).toEqual([])
    }
    await h.tick()
    expect([h.pings(), h.saves()]).toEqual([1, 1])
  })
})

test('a compaction holds back early saves and saves at the save point', async () => {
  for (const ctx of [100_000, 640_000]) {
    await withIdle({}, async h => {
      await due(h)
      await size(h, ctx)
      S.isCompacting = true
      S.compactingSince = h.at()
      await h.run(3 * MIN)
      S.isCompacting = false
      expect(h.saves()).toBe(0)
      await h.tick()
      expect(h.saves()).toBe(1)
    })
  }
})

test('a chat cleared or switched while its save is written keeps the file and is not marked as saved', async () => {
  for (const isClear of [true, false]) {
    for (const isLong of [true, false]) {
      await withIdle({ bankMode: 'auto-compact' }, async h => {
        h.seen.isLong = isLong
        await due(h)
        await size(h, 640_000)
        h.seen.onFork = async () => {
          if (isClear) S.chatGen += 1
          else h.$.session.id = async () => '99999999-0000-0000-0000-000000000000'
          await h.bank({ lastBankAt: null, lastReprimePath: null, bankPendingAt: null, bankedCtx: null, edits: [], asks: [], lastEditAt: null })
        }
        await h.run(2 * MIN)
        expect([...h.files.entries()].some(([p, t]) => p.endsWith('abcdef12.md') && t.includes('Ship the demo'))).toBe(true)
        expect(await getBank(h.$)).toMatchObject({ lastBankAt: null, lastReprimePath: null })
        expect([h.seen.compacts, h.seen.submits.length]).toEqual([0, 0])
      })
    }
  }
})

test('a clear during the check step of Refresh does not mark the new chat as saved', async () => {
  await withIdle({}, async h => {
    const list = h.$.session.messages
    h.$.session.messages = async (x: any) => list(x)
    await h.cache({ ttlMs: HOUR, ttlFromEngine: true, lastMainAt: h.at() })
    let n = 0
    h.seen.onFork = async () => {
      if (++n !== 2) return
      S.chatGen += 1
      await h.bank({ lastReprimePath: null, lastReprimeHash: null, savedTurns: null, savedLast: null, savedAnchor: null })
    }
    await refreshSession(h.$)
    const b = await getBank(h.$)
    expect([n, b.lastReprimePath ?? null, b.savedTurns ?? null]).toEqual([2, null, null])
  })
})

test('a chat cleared before the request goes out is not sent', async () => {
  await withIdle({}, async h => {
    await due(h)
    const read = h.$.session.messages
    h.$.session.messages = async (a: any) => {
      if (a?.last === 1) S.chatGen += 1
      return read(a)
    }
    await h.run(2 * MIN)
    expect(h.saves()).toBe(0)
  })
})

test('the clock is read again right before the chat is sent: too little left, or a sleep, and the lighter model writes', async () => {
  for (const jump of [3 * MIN, 5 * HOUR]) {
    await withIdle({}, async h => {
      await due(h, { edits: times(1, h.at() - 1), lastEditAt: h.at() - 1, lastBankAt: h.at() - 3 * HOUR })
      await h.pass(2 * MIN)
      await warm(h, 2 * MIN + 15_000)
      const read = h.$.session.messages
      let isMoved = false
      h.$.session.messages = async (a: any) => {
        if (a?.last === 1 && !isMoved) {
          isMoved = true
          await h.pass(jump)
        }
        return read(a)
      }
      await h.tick()
      expect(h.seen.forks).toEqual([])
      expect(h.seen.models).toEqual(['sonnet'])
    })
  }
  await withIdle({}, async h => {
    S.tickAt = h.at() - 2 * MIN
    expect(isJustAwake(h.at())).toBe(true)
  })
})

test('Refresh stops before it re-reads a chat that cooled meanwhile', async () => {
  await withIdle({}, async h => {
    await due(h)
    await warm(h, 2 * MIN + 15_000)
    const read = h.$.session.messages
    h.$.session.messages = async (a: any) => {
      if (a?.last === 1) await h.pass(MIN)
      return read(a)
    }
    await refreshSession(h.$)
    expect([h.seen.forks.length, h.seen.models.length, h.seen.compacts]).toEqual([0, 0, 0])
    expect([S.chatJob, S.refreshStep, (await getBank(h.$)).bankPendingAt]).toEqual([null, null, null])
  })
})

test('a request that read only a small part of the chat does not restart the cache clock', async () => {
  for (const [read, isKept] of [[1_500, false], [60_000, true]] as const) {
    await withIdle({}, async h => {
      await due(h)
      await warm(h, 30 * MIN)
      h.seen.cacheRead = read
      await submitBank(h.$, 'Save requested.', true)
      await h.tick()
      const left = HOUR - (h.at() - (await getCache(h.$)).lastMainAt!)
      expect(left > 45 * MIN).toBe(isKept)
    })
    await withIdle({}, async h => {
      await warm(h, 5 * MIN)
      h.seen.cacheRead = read
      await warmNow(h.$)
      expect((await getCache(h.$)).lastMainAt !== null).toBe(isKept)
    })
  }
})

test('when Claude Code says the cache is cold, only a later request that read most of the chat keeps it warm', async () => {
  const T = Date.UTC(2026, 10, 24, 9, 0)
  const base: CacheState = { lastMainAt: T, ttlMs: FIVE, firstRead: 0, firstWrite: 0, lastSpawnWrite: null, lastGapMs: null, ttlFromEngine: true }
  const cold = { isWarm: false, ttl: '5m', expiresAt: T }
  expect(clockFromEngine(base, cold, T + MIN).lastMainAt).toBe(T - FIVE)
  expect(clockFromEngine({ ...base, readAt: T }, cold, T + MIN).lastMainAt).toBe(T)
  expect(clockFromEngine({ ...base, readAt: T - FIVE }, cold, T + MIN).lastMainAt).toBe(T - FIVE)
  expect(clockFromEngine({ ...base, readAt: T, resetAt: T + 1 }, { isWarm: false, ttl: '5m' }, T + MIN).lastMainAt).toBeNull()
  await withIdle({}, async h => {
    const step = (read: number) => recordStep(h.$, true, true, { cache_read_input_tokens: read, ephemeral_1h_input_tokens: 9 }, h.at(), 'claude-opus-5-5')
    await step(1_500)
    expect((await getCache(h.$)).readAt).toBeUndefined()
    await step(90_000)
    expect((await getCache(h.$)).readAt).toBe((await getCache(h.$)).lastMainAt!)
  })
})

test('keep warm on a 5 minute cache stops after about 45 minutes, whatever the setting, and says so once in the log', async () => {
  for (const keepWarm of ['1h', '8h', 'inf']) {
    await withIdle({ keepWarm, bankMode: 'off' }, async h => {
      await h.cache({ ttlMs: FIVE, ttlFromEngine: true, lastMainAt: h.at() })
      diag.compacts = []
      await h.run(3 * HOUR)
      expect(h.pings()).toBeGreaterThanOrEqual(11)
      expect(h.pings()).toBeLessThanOrEqual(12)
      expect(diag.compacts.filter((r: any) => JSON.stringify(r).includes('stopped after 45 idle minutes')).length).toBe(1)
      const n = h.pings()
      await h.turnEnds()
      await h.run(4 * MIN)
      expect(h.pings()).toBe(n + 1)
    })
  }
  await withIdle({ keepWarm: '3h', bankMode: 'off' }, async h => {
    await warm(h)
    await h.run(5 * HOUR)
    expect(h.pings()).toBe(3)
  })
})

test('where the length is shown, a 5 minute cache shows the real end', () => {
  expect(keptWarmWords('8h', FIVE)).toBe('Kept warm up to 45m')
  expect(keptWarmWords('off', FIVE)).toBe('Keep warm off')
  expect(keptWarmWords('8h', HOUR)).toBe('Kept warm up to 8 h')
  expect(keptWarmWords('8h', null)).toBe('Kept warm up to 8 h')
  const idle = (ms: number) => ({ turnStartedAt: null, idleSince: 10 * HOUR - ms })
  expect(keptWarmOf('8h', idle(44 * MIN), MIN, 10 * HOUR, FIVE)).toBe('8h')
  expect(keptWarmOf('8h', idle(46 * MIN), MIN, 10 * HOUR, FIVE)).toBeNull()
  expect(keptWarmOf('8h', idle(46 * MIN), MIN, 10 * HOUR, HOUR)).toBe('8h')
})

test('a save another model writes lets the ping through; a save that reads the chat does not', async () => {
  for (const [isLong, pings] of [[false, 1], [true, 0]] as const) {
    await withIdle({ keepWarm: '8h' }, async h => {
      h.seen.isLong = isLong
      await due(h)
      await warm(h, 5 * MIN)
      let seen = -1
      h.seen.onFork = async () => {
        if (seen !== -1) return
        seen = 0
        await maybeKeepWarm(h.$)
        seen = h.pings()
      }
      await submitBank(h.$, 'Save requested.', true)
      while (S.isForking) await h.wait(0)
      expect([isLong, seen]).toEqual([isLong, pings])
    })
  }
})

test('after a compaction the size Claude Code reports is the new baseline; with none, the first real size is', async () => {
  await withIdle({}, async h => {
    await h.bank({ lastBankAt: h.at() - 3 * HOUR, bankedCtx: 100_000, isCompactLeft: true })
    h.seen.usage = { context: {} }
    await checkAfterCompact(h.$, 25_000)
    expect(await getBank(h.$)).toMatchObject({ bankedCtx: 25_000, isCompactLeft: false })
    h.seen.usage = { context: { tokens: 43_000, percent: 4 } }
    await refreshMeter(h.$, false)
    expect(hasNewWork(await getBank(h.$), 43_000)).toBe(true)
  })
  for (const size of [undefined, 0]) {
    await withIdle({}, async h => {
      await h.bank({ lastBankAt: h.at() - 3 * HOUR, bankedCtx: 100_000 })
      h.seen.usage = { context: {} }
      await checkAfterCompact(h.$, size)
      expect((await getBank(h.$)).bankedCtx).toBeNull()
      await say(h, 1)
      h.seen.usage = { context: { tokens: 45_000, percent: 4 } }
      await refreshMeter(h.$, false)
      const b = await getBank(h.$)
      expect(b.bankedCtx).toBe(45_000)
      expect(hasNewWork(b, 45_000)).toBe(false)
    })
  }
})

test("a save made before the size is known does not let one thanks start another", async () => {
  await withIdle({}, async h => {
    await due(h, { asks: times(10, h.at() - 20 * MIN) })
    await size(h, 0)
    await h.run(2 * MIN)
    expect(h.saves()).toBe(1)
    expect((await getBank(h.$)).bankedCtx).toBeNull()
    await say(h, 1)
    h.seen.usage = { context: { tokens: 45_000, percent: 4 } }
    await refreshMeter(h.$, false)
    await h.turnEnds()
    await h.run(3 * HOUR, 30_000)
    expect(h.saves()).toBe(1)
  })
})

test('messages the transcript had to leave out stay unsaved', async () => {
  const long = (i: number) => ({ role: 'user', text: `${i} ${'pasted text '.repeat(3_700)}` })
  const plan = { role: 'user', text: 'We go with the blue cover.' }
  for (const isSavedBefore of [false, true]) {
    await withIdle({}, async h => {
      const msgs = [plan, ...[1, 2, 3, 4, 5, 6].map(long)]
      h.$.session.messages = async (a: any) => (a?.last === 1 ? [{ ...msgs[6], uuid: 'row-7' }] : a?.after ? [] : msgs)
      const asks = times(7, h.at() - 30 * MIN)
      await h.bank({ lastBankAt: h.at() - 40 * MIN, asks, ...(isSavedBefore ? { ...pick(await currentMark(h.$)) } : {}) })
      if (isSavedBefore) msgs.push(long(7))
      await submitBank(h.$, 'Save requested.', true)
      await h.tick()
      expect(h.seen.models).toEqual(['sonnet'])
      const b = await getBank(h.$)
      expect(b.asks).toEqual(isSavedBefore ? [] : [asks[0], asks[1]])
      expect(b.savedTurns).toBe(isSavedBefore ? 8 : 7)
      expect(await isStaleSave(h.$, b)).toBe(false)
    })
  }
})

const pasted = (i: number) => ({ role: 'user', text: `${i} ${'x'.repeat(70_000)}` })
const longCold = async (h: IdleHost) => {
  const msgs = [1, 2, 3, 4, 5, 6].map(pasted)
  h.$.session.messages = async (a: any) => (a?.last === 1 ? [msgs[msgs.length - 1]] : a?.after ? [] : msgs)
  h.$.agent = { list: async () => [] }
  await h.cache({ lastMainAt: null })
  const asks = times(6, h.at() - 4 * HOUR)
  await h.bank({ asks, workSince: asks[0] })
  return { msgs, asks }
}
const press = async (h: IdleHost) => {
  await submitBank(h.$, 'Save requested.', true)
  await h.tick()
}

test('after a cold save of a very long chat, a press lets Continue through; an automatic save does not', async () => {
  await withIdle({}, async h => {
    await longCold(h)
    await press(h)
    expect(h.seen.models).toEqual(['sonnet'])
    expect(await hopCheck(h.$)).toBeNull()
  })
  await withIdle({}, async h => {
    await longCold(h)
    await h.run(2 * MIN)
    expect(h.seen.models).toEqual(['sonnet'])
    expect((await verifiedSave(h.$)).reason).toBe('saveFirst')
    await press(h)
    expect(h.seen.models.length).toBe(2)
    expect(await hopCheck(h.$)).toBeNull()
    expect((await getBank(h.$)).asks!.length).toBe(3)
  })
})

test('two partial saves in a row keep counting the messages no save has read, until one reads them', async () => {
  for (const isPress of [true, false]) {
    await withIdle({}, async h => {
      const { msgs } = await longCold(h)
      const save = async () => {
        if (isPress) return press(h)
        await h.pass(20 * MIN)
        await h.turnEnds()
        await h.cache({ lastMainAt: null })
        await h.bank({ lastBankAt: h.at() - 3 * HOUR })
        await h.run(2 * MIN)
      }
      const left = async () => (await getBank(h.$)).asks!.length
      if (isPress) await press(h)
      else await h.run(2 * MIN)
      expect([isPress, h.seen.models.length, await left()]).toEqual([isPress, 1, 3])
      await save()
      expect([isPress, h.seen.models.length, await left()]).toEqual([isPress, 2, 3])
      msgs.push({ role: 'user', text: 'and a short one' })
      await say(h, 1)
      await save()
      expect([isPress, h.seen.models.length, await left()]).toEqual([isPress, 3, 3])
      expect((await getBank(h.$)).workSince).not.toBeNull()
      await warm(h)
      await press(h)
      expect([isPress, h.seen.forks.length, await left(), (await getBank(h.$)).workSince]).toEqual([isPress, 1, 0, null])
      await h.cache({ lastMainAt: null })
      await press(h)
      expect([isPress, await left()]).toEqual([isPress, 0])
    })
  }
})

test('Save + compact never compacts later on a save that is gone or was changed: it saves first', async () => {
  for (const [what, isAnswered, saves, compacts] of [['kept', true, 1, 1], ['gone', true, 2, 1], ['changed', true, 2, 1], ['gone', false, 2, 0]] as const) {
    await withIdle({ bankMode: 'auto-compact' }, async h => {
      await due(h)
      await size(h, 590_000)
      await h.run(2 * MIN)
      expect([h.saves(), h.seen.compacts]).toEqual([1, 0])
      const file = [...h.files.keys()].find(p => /\/savepoints\/\d[^/]+\.md$/.test(p))!
      if (what === 'gone') h.files.delete(file)
      if (what === 'changed') h.files.set(file, `${h.files.get(file)}\n- a line typed in an editor\n`)
      if (!isAnswered) h.seen.reply = { isAnswered: false, text: '' }
      h.$.session.compact = async () => {
        expect(h.files.get(file)).toContain('Ship the demo')
        h.seen.compacts++
        return {}
      }
      await h.pass(10 * MIN)
      await turn(h, 604_000)
      await h.run(3 * MIN)
      expect([what, isAnswered, h.saves(), h.seen.compacts]).toEqual([what, isAnswered, saves, compacts])
    })
  }
})

test('a press during an early save another model writes is kept through the pings and told once', async () => {
  await withIdle({ keepWarm: '8h' }, async h => {
    h.seen.isLong = false
    await due(h)
    let open: () => void = () => undefined
    h.seen.onFork = () => new Promise<void>(done => (open = done))
    await h.pass(2 * MIN)
    tick(h.$)
    await S.queue
    await settled()
    expect(h.seen.models.length).toBe(1)
    await submitBank(h.$, 'Save requested.', true)
    await h.bank({ asks: [h.at() + 1] })
    for (let i = 0; i < 4; i++) {
      tick(h.$)
      await S.queue
      await settled()
    }
    expect(h.seen.toasts.filter(x => x.includes('already running')).length).toBe(1)
    expect([h.seen.models.length, S.heldSave]).toEqual([1, 'Save requested.'])
    h.seen.onFork = null
    open()
    await h.tick()
    expect([h.seen.models.length, S.heldSave]).toEqual([2, null])
  })
})

test('a stamp that lands after the chat was cleared or switched writes nothing', async () => {
  for (const isClear of [true, false]) {
    await withIdle({}, async h => {
      const path = 'C:/work/demo/.claude/savepoints/2026-11-24-abcdef12.md'
      h.files.set(path, '# Demo')
      const stat = h.$.fs.stat
      h.$.fs.stat = async (p: string) => {
        if (isClear) S.chatGen += 1
        else h.$.session.id = async () => '99999999-0000-0000-0000-000000000000'
        return stat(p)
      }
      await stampSave(h.$, path)
      const b = await getBank(h.$)
      expect([isClear, b.lastReprimePath ?? null, b.savedTurns ?? null]).toEqual([isClear, null, null])
      h.$.fs.stat = stat
      await stampSave(h.$, path)
      expect((await getBank(h.$)).lastReprimePath).toBe(path)
    })
  }
})

test("savepoint's own files in a save folder the person chose are no project work; other notes there are", async () => {
  await withIdle({ reprimePath: 'C:/notes/saves' }, async h => {
    S.myReprime = 'C:/notes/saves/2026-11-24-abcdef12.md'
    const edited = async (p: string) => {
      await h.bank({ edits: [], lastEditAt: null })
      await recordEdit(h.$, p, h.at())
      return (await getBank(h.$)).edits!.length
    }
    for (const p of ['2026-11-20-1a2b3c4d.md', '2026-11-20-1a2b3c4d.notes.md', 'session-1a2b3c4d.md', 'saves-savepoints-map.md', 'history/1a2b3c4d/2026-11-20-101500.md', 'ledger/1a2b3c4d.jsonl', 'ledger/1a2b3c4d.part-1.jsonl', '.staging/2026-11-20-1a2b3c4d.md']) expect([p, await edited(`C:/notes/saves/${p}`)]).toEqual([p, 0])
    expect(await edited('C:\\notes\\saves\\history\\1a2b3c4d\\2026-11-20-101500.md')).toBe(0)
    for (const p of ['saves/ideas.md', 'saves/2026-11-20-meeting.md', 'saves/history/rome.md', 'saves/session-plan.md', '2026-11-20-1a2b3c4d.md']) expect([p, await edited(`C:/notes/${p}`)]).toEqual([p, 1])
  })
})
const pick = (m: any) => ({ savedTurns: m.n, savedLast: m.last, savedAnchor: m.anchor })

test('a burst of over 100 changes does not move the time of the first unsaved work', async () => {
  await withIdle({}, async h => {
    const t0 = h.at() - 48 * MIN
    await recordEdit(h.$, 'C:/work/demo/a.md', t0)
    for (let i = 0; i < 105; i++) await recordEdit(h.$, 'C:/work/demo/a.md', t0 + 45 * MIN + i)
    const b = await getBank(h.$)
    expect(b.edits!.length).toBe(100)
    expect(aheadDue(b, await getCache(h.$), 100_000, h.at())).toBe('count')
    await submitBank(h.$, 'Save requested.', true)
    await h.tick()
    expect((await getBank(h.$)).workSince).toBeNull()
  })
})

test('the stored setting is read again just before an early save', async () => {
  for (const [kept, n] of [[{ saveAhead: 'off' }, 0], [{ bankMode: 'remind' }, 0], [{ bankMode: 'off' }, 0], [{ bankMode: 'auto', saveAhead: 'on' }, 1], [null, 1]] as const) {
    await withIdle({}, async h => {
      await due(h)
      h.store.set('settings', kept)
      await h.run(2 * MIN)
      expect([kept, h.saves()]).toEqual([kept, n])
    })
  }
  await withIdle({}, async h => {
    await due(h)
    h.$.store.get = async () => { throw new Error('locked') }
    await h.run(2 * MIN)
    expect(h.saves()).toBe(0)
  })
})

test('with Save as you go on, the band names no save point as the next save', async () => {
  await withIdle({}, async h => {
    await h.bank({ edits: times(2, h.at() - 5), lastEditAt: h.at() - 1 })
    const facts = async () => {
      const s = await snapshot(h.$)
      return [view('unsaved', s), view('restored', s), view('saved', { ...s, edits: 0, savedAt: null })].map(v => `${v.detail} ${v.detailShort}`).join(' | ')
    }
    expect(await facts()).not.toContain('75%')
    S.opts = { ...S.opts, saveAhead: 'off' }
    expect(await facts()).toContain('next save at 75%')
    expect(await facts()).toContain('saves at 75%')
    S.opts = { ...S.opts, saveAhead: 'on', bankMode: 'remind' }
    expect(await facts()).toContain('saves at 75%')
  })
})
