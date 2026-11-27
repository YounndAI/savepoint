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
import { exportScene, hiddenParts, settleScene, type MenuData } from '../hooks/menu-scenes'
import { EXAMPLE_CONFLICT, topicOf, settleToolArgs } from '../hooks/settle'
import { answerChoice } from '../hooks/ledger'

import { PANE_ROOT, PANE_DIAG, paneEngine, paneFresh, panePressIn, paneSvgByAlt, mountPane } from './fixtures/pane-host'

const WIDTHS = [520, 720, 1000]

const words = (svg: string) => [...svg.matchAll(/>([^<]+)<\/text>/g)].map(m => m[1]).join(' ')

function fits(s: { regions: { id: string; x: number; y: number; w: number; h: number }[]; svg: () => string }, width: number, where: string) {
  for (const r of s.regions) {
    if (r.x < -0.5 || r.x + r.w > width + 0.5) throw new Error(`${where}: ${r.id} outside ${width}`)
  }
}

const md = (width: number, extra: Partial<MenuData> = {}): MenuData => ({
  view: 'export', opts: { bankMode: 'auto', autoBankAt: 75, saveModel: 'sonnet', keepWarm: 'off', compactModel: 'same', motion: 'on' }, flash: null, applied: null, saves: null, notes: [], notesPage: 0,
  width, scheme: 'dark', stateTag: '', stateKey: '', version: '0.1.0', now: 0, isNoteWriting: false, undo: null, isDock: true, ...extra,
} as any)

test('Export preview: [hidden …] tokens are amber chips inside their line', () => {
  expect(hiddenParts('Saved in [hidden path] by [hidden name].')).toEqual([
    { text: 'Saved in', isHidden: false }, { text: 'hidden path', isHidden: true }, { text: 'by', isHidden: false }, { text: 'hidden name', isHidden: true }, { text: '.', isHidden: false },
  ])
  for (const w of WIDTHS.map(x => x - 30)) {
    const ev = { on: { intent: true }, isHiding: true, summary: 's', title: 'A save', preview: ['Work in [hidden path] today'], hidden: [], foot: 'About 1 page', flash: null, isEmpty: false } as any
    const s = exportScene(md(w, { exportView: ev }), null)
    const svg = s.svg()
    expect(words(svg)).toContain('hidden path')
    expect(words(svg)).not.toContain('[hidden path]')
    fits(s, w, `Export ${w}`)
  }
  // The dock header ends in the share tile when there is room.
  const wide = exportScene(md(970, { exportView: { on: {}, isHiding: false, summary: '', title: '', preview: [], hidden: [], foot: '', flash: null, isEmpty: true } as any }), null).svg()
  expect(wide).toContain('filter="url(#sh)"')
})

test('Settle in the dock: "Settle a conflict" with Show an example; the example names its topic and records nothing', () => {
  for (const w of WIDTHS.map(x => x - 30)) {
    const empty = settleScene(md(w, { view: 'settle', settle: { list: [], index: 0, pick: 'newer', flash: null, isLoaded: true } }), null)
    expect(words(empty.svg())).toContain('Settle a conflict')
    expect(empty.regions.map(r => r.id)).toContain('settle-example')
    fits(empty, w, `Settle empty ${w}`)
    const ex = settleScene(md(w, { view: 'settle', settle: { list: [EXAMPLE_CONFLICT], index: 0, pick: 'newer', flash: null, isLoaded: true, isExample: true } }), null)
    expect(words(ex.svg())).toContain('Example')
    fits(ex, w, `Settle example ${w}`)
  }
  expect(topicOf(EXAMPLE_CONFLICT)).toBe('Use a friendly tone in…')
})

test('the drawer Export and Settle, and History, open the dock views; Back returns; the example writes nothing', async ($, on) => {
  const seen = paneFresh()
  const clock = paneEngine(on, seen)
  await $.session.start({ cwd: PANE_ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.settle()
  await ($ as any).command.run({ command: 'savepoint', args: 'settings' })
  await clock.settle()
  const pane = await mountPane($)
  await panePressIn(pane, 'tab:History', clock)
  await panePressIn(pane, 'dock:settle', clock)
  expect(await paneSvgByAlt(pane, 'savepoint settle')).toContain('Settle a conflict')
  const before = seen.writes.size
  await panePressIn(pane, 'settle-example', clock)
  expect(words(await paneSvgByAlt(pane, 'savepoint settle'))).toContain('Example')
  await panePressIn(pane, 'settle-record', clock)
  expect(words(await paneSvgByAlt(pane, 'savepoint settle'))).toContain('nothing is recorded')
  expect([...seen.writes.keys()].filter(k => k !== PANE_DIAG).length).toBe([...seen.writes.keys()].slice(0, before).filter(k => k !== PANE_DIAG).length)
  await panePressIn(pane, 'back', clock)
  expect(await paneSvgByAlt(pane, 'savepoint settings')).toContain('Share this save')
  await panePressIn(pane, 'dock:export', clock)
  expect(await paneSvgByAlt(pane, 'savepoint export')).toContain('Share this save')
  await panePressIn(pane, 'back', clock)
  expect(await paneSvgByAlt(pane, 'savepoint export')).toBe('')
  await pane.unmount()
})

test('an answer whose new wording says "split" is new wording, not a split', () => {
  expect(answerChoice('new wording: split the budget by trip day')).toBe('reword')
  expect(answerChoice('both hold, split scope: newer wins in emails only')).toBe('split')
  expect(answerChoice('newer wins on this point')).toBe('newer')
  expect(answerChoice('older wins')).toBe('older')
  expect(answerChoice('not sure')).toBe(null)
})

test("the settle tool records only with the person's reply, and split or reword words come from it", () => {
  expect('why' in settleToolArgs({ qid: 'Q1', choice: 'newer' })).toBe(true)
  expect('why' in settleToolArgs({ qid: 'Q1', choice: 'reword', words: 'Walk everywhere', said: 'newer wins' })).toBe(true)
  expect(settleToolArgs({ qid: 'Q1', choice: 'reword', words: 'Walk everywhere', said: 'New wording: walk everywhere.' })).toEqual({ args: 'Q1 new wording: Walk everywhere' })
})
