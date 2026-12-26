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
import { fitSave, itemsOf, parseLedger, serializeRows } from '../hooks/ledger'
import { BAND, click, engine, fresh, pic, ROOT, SID } from './fixtures/engine-host'
import { NL, row } from './fixtures/save-host'

const ID8 = SID.slice(0, 8)
const DIR = `${ROOT}/.claude/savepoints`.split('/').join(String.fromCharCode(92))
const SEP = String.fromCharCode(92)
const two = (n: number) => String(n).padStart(2, '0')
const today = new Date()
const FILE = `${DIR}${SEP}${today.getFullYear()}-${two(today.getMonth() + 1)}-${two(today.getDate())}-${ID8}.md`
const LEDGER = `${DIR}${SEP}ledger${SEP}${ID8}.jsonl`
const rules = Array.from({ length: 345 }, (_, i) => row(`R${i + 1}`, `"guest rule ${i + 1}: ${'keep the garden gate shut '.repeat(9)}" (2026-11-18)`))
const isWhole = (text: string) => rules.every(r => text.includes(`- [${r.id}] ${r.text}`))
const shortCount = (text: string) => text.split(NL).filter(l => /^- \[R\d+\] .* …$/.test(l)).length

function file(body: readonly string[]) {
  return ['---', 'title: "T"', 'created: 2026-11-20T04:00:00+02:00', 'modified: 2026-11-20T08:00:00+02:00', 'tags: ["a"]', 'purpose: "p"', 'topic: "savepoint session"', `meta: {map: "[[demo-savepoints-map]]", session: "${ID8}", session_note: "[[session-${ID8}]]", lineage: "${ID8}", ids: "R345"}`, 'format: 2', 'save: 3', '---', '# The garden party', '', ...body, ''].join(NL)
}

async function start($: any, on: any, forkText?: string) {
  const seen = { ...fresh(), forkText }
  seen.writes.set(LEDGER, serializeRows(rules))
  seen.writes.set(FILE, file(['## Rulings', ...rules.map(r => `- [${r.id}] ${r.text}`)]))
  const clock = engine(on, seen)
  on('classic.SessionStart', () => ({}))
  on('ui.open', () => ({ value: { isOpen: true } }) as any)
  on('prompt.context', (_: any, e: any) => ({ blocks: e.blocks ?? [] }))
  const compacts: any[] = []
  on('session.compact', (_: any, e: any) => {
    compacts.push(e)
    return { messages: [{ role: 'user', text: 'summary', toolUses: [] }] }
  })
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true })
  const s = $.turn.step({ turnId: 't1', index: 0, model: 'claude-opus-5-5', effort: 'medium' })
  for await (const _ of s) void _
  await clock.settle()
  return { seen, clock, compacts }
}

async function saveNow($: any, clock: any) {
  await $.command.run({ command: 'save', args: '' })
  await clock.settle()
}

async function pressContinue($: any, clock: any) {
  await $.command.run({ command: 'savepoint', args: '' })
  await clock.settle()
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await click(ui, 10, 5)
  await clock.settle()
  await click(ui, 10, 5)
  await clock.settle()
  const shown = await pic(ui)
  await ui.unmount()
  return shown
}

const blockOf = async ($: any) => String((((await $.prompt.context({ blocks: [] })) as any)?.blocks ?? []).find((b: any) => b.name === 'savepoint save')?.text ?? '')

test('a save that 1.2.0 wrote with short lines gets its full words back, and Clear and continue carries every ruling whole', async ($, on) => {
  const { seen, clock } = await start($, on)
  seen.writes.set(FILE, fitSave(seen.writes.get(FILE)!, rules, 80_000, ID8))
  expect(shortCount(seen.writes.get(FILE)!)).toBeGreaterThan(0)
  await saveNow($, clock)
  const saved = seen.writes.get(FILE)!
  expect(shortCount(saved)).toBe(0)
  expect(isWhole(saved)).toBe(true)
  await pressContinue($, clock)
  await ($ as any).classic.SessionStart({ source: 'clear' })
  await clock.settle()
  const text = await blockOf($)
  expect(text).toContain('carried into this cleared or new session')
  expect(isWhole(text)).toBe(true)
  expect(shortCount(text)).toBe(0)
})

test('naming a save of more than 90,000 characters in a message carries it whole', async ($, on) => {
  const { seen, clock } = await start($, on)
  expect(seen.writes.get(FILE)!.length).toBeGreaterThan(90_000)
  await ($ as any).prompt.submit({ text: `Continue from my save: ${FILE}` })
  await clock.settle()
  const text = String((seen.submits[seen.submits.length - 1].context ?? [])[0] ?? '')
  expect(isWhole(text)).toBe(true)
  expect(text.length).toBeLessThanOrEqual(100_000)
  expect(seen.toasts.some(t => t.includes('too large'))).toBe(false)
})

const HUGE = `# The garden party${NL}${NL}## Next${NL}1. Tell them about ${'a long day. '.repeat(9_000)}${NL}`

test('a save whose text is still over the limit is refused by its sent size, and nothing is cleared or attached', async ($, on) => {
  const { seen, clock } = await start($, on)
  seen.writes.set(FILE, file([HUGE.slice(HUGE.indexOf('## Next')), '## Rulings', ...rules.map(r => `- [${r.id}] ${r.text}`)]))
  await ($ as any).prompt.submit({ text: `Continue from my save: ${FILE}` })
  await clock.settle()
  expect((seen.submits[seen.submits.length - 1].context ?? []).length).toBe(0)
  expect(seen.toasts.some(t => t.includes('is too large to attach whole'))).toBe(true)
})

test('Compact and continue, and Refresh, put every ruling back whole', async ($, on) => {
  const { seen, clock, compacts } = await start($, on)
  seen.messages = [{ role: 'user', text: 'plan the party', toolUses: [] }, { role: 'assistant', text: 'planned', toolUses: [] }]
  await ($ as any).command.run({ command: 'savepoint', args: 'refresh' })
  await clock.settle()
  expect(compacts.length).toBe(1)
  expect(shortCount(seen.writes.get(FILE)!)).toBe(0)
  expect(String(seen.forks[1].prompt).split('guest rule 7:').length - 1).toBe(1)
  const refreshed = await blockOf($)
  expect(refreshed).toContain('Re-primer written before the last compaction')
  expect(isWhole(refreshed)).toBe(true)
  await saveNow($, clock)
  await ($ as any).command.run({ command: 'savepoint', args: 'settings' })
  await clock.settle()
  const pane = await ($ as any).ui.mount({ plugin: 'savepoint', component: 'Pane', requestId: 'savepoint-settings', surface: 'desktop', props: { title: 'savepoint', isFocused: true, bodyColumns: 90 } })
  for (const id of ['tab:Continue', 'set:continueBy:compact']) {
    const layer = await pane.find({ key: 'pane-hit-all' })
    const r = (layer?.props?.props?.regions ?? []).find((x: any) => x.id === id)
    await click(pane, Math.floor((r.x + r.w / 2) / 7.5), Math.floor((r.y + r.h / 2) / 20), 'pane-hit-all')
    await clock.settle()
  }
  await pane.unmount()
  await pressContinue($, clock)
  expect(compacts.length).toBe(2)
  const compacted = await blockOf($)
  expect(compacted).toContain('put back after Compact and continue')
  expect(isWhole(compacted)).toBe(true)
})

test('/save-settle on a save full of finished rulings records the answer and closes none of them', async ($, on) => {
  const { seen, clock } = await start($, on)
  const done = Array.from({ length: 40 }, (_, i) => row(`R${i + 1}`, `"yes, post notice ${i + 1}" (2026-11-18) (done).`))
  const rows = [...done, row('R41', '"no car" (2026-11-18)'), row('R42', '"hire a car for the coast" (2026-11-19)', { mark: 'overlaps R41' }), row('Q1', '[conflict] R42 and R41 overlap. Waiting on: the person.', { key: 'overlap:R42:R41' })]
  seen.writes.set(LEDGER, serializeRows(rows))
  seen.writes.set(FILE, file(['## Rulings', ...rows.slice(0, 42).map(r => `- [${r.id}] ${r.text}${r.mark ? ' (overlaps [R41])' : ''}`), '', '## Open questions', `- [Q1] ${rows[42]!.text}`]))
  const r: any = await ($ as any).command.run({ command: 'save-settle', args: 'Q1 newer wins on this point' })
  await clock.settle()
  expect(String(r?.text)).toContain('Q1')
  const items = itemsOf(parseLedger(seen.writes.get(LEDGER)!))
  expect(items.get('Q1')!.status).toBe('answered')
  expect([...items.values()].filter(i => i.status === 'done')).toEqual([])
})

test('Clear and continue refuses a save whose sent text is over the limit, and says how long it is', async ($, on) => {
  const { seen, clock } = await start($, on, HUGE)
  await saveNow($, clock)
  expect(seen.writes.get(FILE)!).toContain('a long day.')
  await pressContinue($, clock)
  await ($ as any).classic.SessionStart({ source: 'clear' })
  await clock.settle()
  expect(seen.toasts.some(t => /too large to carry whole \(1\d\d,?\d{3} characters\)/.test(t))).toBe(true)
  expect(await blockOf($)).toBe('')
})

test('Refresh stops before it compacts when the text it would put back is over the limit', async ($, on) => {
  const { seen, clock, compacts } = await start($, on, HUGE)
  seen.messages = [{ role: 'user', text: 'plan the party', toolUses: [] }, { role: 'assistant', text: 'planned', toolUses: [] }]
  await ($ as any).command.run({ command: 'savepoint', args: 'refresh' })
  await clock.settle()
  expect(seen.forks.length).toBe(2)
  expect(compacts).toEqual([])
  expect(seen.toasts.some(t => /too large to carry whole \(1\d\d,?\d{3} characters\)/.test(t))).toBe(true)
  expect(await blockOf($)).toBe('')
})

test('Clear and continue checks the size again after the clear: a note added since is counted', async ($, on) => {
  const { seen, clock } = await start($, on)
  await saveNow($, clock)
  await pressContinue($, clock)
  seen.writes.set(FILE.replace(/\.md$/, '.notes.md'), `- 2026-11-20 10:00: ${'call the hall '.repeat(9_000)}`)
  await ($ as any).classic.SessionStart({ source: 'clear' })
  await clock.settle()
  expect(seen.toasts.some(t => /too large to carry whole \(1\d\d,?\d{3} characters\)/.test(t))).toBe(true)
  expect(await blockOf($)).toBe('')
})

test('after Claude compacts by itself, the save says that the summary wins on later work, and a note added since goes along', async ($, on) => {
  const { seen, clock, compacts } = await start($, on)
  await saveNow($, clock)
  await ($ as any).command.run({ command: 'save-note', args: 'Bring the long ladder.', origin: { kind: 'composer' } })
  await clock.settle()
  await ($ as any).session.compact({ trigger: 'auto', messages: [{ role: 'user', text: 'plan the party', toolUses: [] }] })
  await clock.settle()
  expect(compacts.length).toBe(1)
  const text = await blockOf($)
  expect(text).toContain('where the compaction summary tells of later work, the summary is newer and wins.')
  expect(text.split('Bring the long ladder.').length).toBe(2)
  expect(isWhole(text)).toBe(true)
  expect(seen.writes.get(FILE)!).not.toContain('Bring the long ladder.')
})
