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
import { keyOf } from '../hooks/hop'
import { itemsOf, parseLedger, rulesOf, serializeRows, shortLine } from '../hooks/ledger'
import { parseNotes } from '../hooks/save'
import { getBank, setBank, setCache } from '../hooks/shared'
import { splitFrontmatter } from '../hooks/vault'
import { BAND, click, ROOT, SID, engineWith } from './fixtures/engine-host'
import { row } from './fixtures/save-host'

const NL = String.fromCharCode(10)
const FOLDER = `${ROOT}/.claude/savepoints`
const FROM = `${FOLDER}/2026-11-19-1a2b3c4d.md`
const ME = SID.slice(0, 8)
const MOVED = `${FOLDER}/2026-11-19-${ME}.md`
const OTHER = 'C:/work/other/saves'
const LONG = `"Every invoice goes out on the first working day of the month, ${'with the order number on it, '.repeat(8)}and never by post" (2026-11-18)`
const SHORT = shortLine(LONG, 60)
const ROWS = [row('R1', LONG), row('R2', '"No discounts over ten percent" (2026-11-19)'), row('D1', '"The printed catalogue" (2026-11-18)'), row('Q1', '[decide] Which hall for the launch?')]
const RULES = ['- Ask before sending anything, because clients see it at once.', '- Keep prices out of email, because they change monthly.']
const OLD = [
  '---', 'title: "The launch"', 'created: 2026-11-18T10:00:00+02:00', 'modified: 2026-11-19T18:00:00+02:00', 'tags: ["launch"]', 'purpose: "p"', 'topic: "savepoint session"',
  'meta: {map: "[[demo-savepoints-map]]", session: "1a2b3c4d", session_note: "[[session-1a2b3c4d]]", lineage: "1a2b3c4d", ids: "R2 D1 Q1"}', 'format: 2', 'save: 7', '---',
  '# The launch', '`Session 1a2b3c4d · saved 2026-11-19 18:00 · save 7 · 40 messages`', '> **Now:** the invitations are printed.', '',
  '## Intent', 'Launch the book in spring.', '',
  '## State', 'Done:', '- The invitations are printed.', '- The caterer is booked for 80 guests.', '',
  '## Next', '1. Send the invitations.', '2. Waiting on the owner: the hall [Q1].', '',
  '## Rulings', '> Rulings ending in … are shortened here and still hold. Their full words are in ledger/1a2b3c4d.jsonl; read them there before acting on one.', '- [R2] "No discounts over ten percent" (2026-11-19)', `- [R1] ${SHORT}`, '',
  '## Dropped', '- [D1] "The printed catalogue" (2026-11-18)', '',
  '## Rules', ...RULES, '',
  '## Open questions', '- [Q1] [decide] Which hall for the launch?', '',
  '## Where', '| place | what |', '|---|---|', '| the blue folder | signed contracts |', '',
  '## Notes', '- 2026-11-19 10:00: call the printer before noon', '',
].join(NL)
const OLD_NOTES = `<!-- savepoint:note id=n1 at=2026-11-19 10:00 -->${NL}call the printer before noon${NL}<!-- /savepoint:note -->${NL}`
const DRAFT = ['# The launch, week two', '> **Now:** the invitations are out.', '', '## Intent', 'Launch the book in spring.', '', '## State', 'Done:', '- The invitations went out today.', '- The printer confirmed the last batch, and the boxes are in the hall.', '', '## Rulings', '- [new] "Start at seven" (2026-11-20)', ''].join(NL)

type Way = 'clear' | 'new' | 'named' | 'moved' | 'resumed' | 'none'
type Route = 'warm' | 'sonnet' | 'haiku' | 'tool' | 'file'

const LONG_CHAT = [{ role: 'user', text: 'the invitations '.repeat(3_000), uuid: 'u1' }, { role: 'assistant', text: 'done', uuid: 'u2' }]

async function start($: any, on0: any, way: Way, route: Route, change: (s: any) => void = () => undefined) {
  const from = way === 'moved' ? MOVED : FROM
  const seen: any = {
    submits: [], forks: [], toasts: [], drafts: [] as string[],
    writes: new Map<string, string>([[from, OLD], [from.replace('.md', '.notes.md'), OLD_NOTES], [`${FOLDER}/ledger/1a2b3c4d.jsonl`, serializeRows(ROWS)]]),
    messages: LONG_CHAT,
    forkText: DRAFT, forkRead: 90_000,
    store: { onboarded: true, settings: { saveModel: route === 'haiku' ? 'haiku' : 'sonnet', saveAhead: 'off' } },
    usage: () => ({ context: { tokens: 100_000, percent: 10 } }),
    reads: 0,
    isLocked: (_: number) => false,
    later: new Set<string>(),
    id: way === 'clear' ? '1a2b3c4d-0000-0000-0000-000000000000' : SID,
  }
  change(seen)
  const own: Record<string, any> = {}
  const on = (name: string, hook: any) => void (own[name] = hook)
  const kept = new Map<string, unknown>()
  const state: any = { state: { get: async (a: any) => ({ value: kept.get(a.key), version: 0 }), set: async (a: any, v: unknown) => (kept.set(a.key, v), { isSet: true, version: 0 }) } }
  on('state.get', (_: any, e: any) => ({ value: { value: kept.get(e.key), version: 0 } }) as any)
  on('state.set', (_: any, e: any) => (kept.set(e.key, e.value), { value: { isSet: true, version: 0 } }) as any)
  on('session.id', () => ({ value: seen.id }))
  on('ui.open', () => ({ value: { isOpen: true } }))
  on('prompt.read', () => ({ value: { text: '' } }) as any)
  const norm = (p: unknown) => String(p).replace(/\\/g, '/')
  on('fs.stat', (_: any, e: any) => ({ value: seen.writes.has(norm(e.path)) ? { kind: 'file', mtimeMs: Date.now() + (seen.later.has(norm(e.path)) ? 1_000 : 0), size: 1 } : null }))
  on('fs.exists', (_: any, e: any) => ({ value: seen.writes.has(norm(e.path)) }))
  on('fs.write', (_: any, e: any) => (seen.writes.set(norm(e.path), e.text), { value: undefined }))
  on('fs.list', (_: any, e: any) => {
    const dir = `${norm(e.path)}/`
    return { value: [...seen.writes.keys()].filter((p: string) => p.startsWith(dir) && !p.slice(dir.length).includes('/')).map((p: string) => ({ name: p.slice(dir.length), kind: 'file', size: 1, mtimeMs: Date.now(), isLink: false })) }
  })
  on('fs.read', (_: any, e: any) => {
    const p = norm(e.path)
    if (p === FROM && seen.isLocked(++seen.reads)) return { deny: 'locked' } as any
    return seen.writes.has(p) ? { value: seen.writes.get(p) } : ({ deny: 'ENOENT' } as any)
  })
  on('prompt.context', (_: any, e: any) => ({ blocks: e.blocks ?? [] }))
  on('session.turns', () => ({ value: 0 }))
  on('classic.SessionStart', () => ({}))
  on('model.complete', (_: any, e: any) => (seen.drafts.push(String(e.prompt)), { value: { isAnswered: true, text: DRAFT, usage: {} } }) as any)
  on('model.fork', (_: any, e: any, next: any) => {
    seen.drafts.push(String(e.prompt))
    return route === 'tool' || route === 'file' ? ({ value: { isAnswered: false, text: '', reason: 'api-error' } } as any) : next(e)
  })
  on('tool.register', (_: any, e: any) => (route === 'file' ? { deny: 'not here' } : { value: { tool: `mcp__savepoint__${e.name}` } }) as any)
  on('turn.start', (_: any, e: any) => ({ turnId: e.turnId }) as any)
  on('turn.complete', (_: any, e: any) => ({ text: e.answer ?? '' }) as any)
  const clock = engineWith(on0, seen, own)
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.settle()
  const ticket = { path: FROM, armedAt: Date.now(), root: ROOT, mode: 'new', nonce: 'n0', from: 'another-chat', text: OLD }
  if (way === 'clear') {
    await $.command.run({ command: 'savepoint', args: '' })
    await clock.settle()
    const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
    for (let press = 0; press < 2; press++) {
      await click(ui, 10, 5)
      await clock.settle()
    }
    await ui.unmount()
    seen.id = SID
    await $.classic.SessionStart({ source: 'clear' })
  } else if (way === 'new') {
    seen.kept.set(keyOf('new'), ticket)
    await $.prompt.submit({ text: `Continue from my save: ${FROM}` })
  } else if (way === 'named' || way === 'resumed') {
    await $.prompt.submit({ text: `Continue from my save: ${FROM}` })
  }
  await clock.settle()
  return { seen, clock, from, state }
}

const ownPath = (seen: any, folder = FOLDER): string => [...seen.writes.keys()].find((p: string) => p.startsWith(`${folder}/`) && !p.slice(folder.length + 1).includes('/') && p.endsWith(`-${SID.slice(0, 8)}.md`))

async function saveNow($: any, seen: any, clock: any, route: Route) {
  await $.command.run({ command: 'save', args: '' })
  await clock.settle()
  if (route !== 'tool' && route !== 'file') return
  const ask = String(seen.submits[seen.submits.length - 1].text)
  seen.drafts.push(ask)
  await $.turn.start({ turnId: 'save-turn', text: ask })
  await clock.settle()
  if (route === 'tool') await $.tool.call({ tool: 'mcp__savepoint__save_draft', body: DRAFT })
  else {
    const draft = /save draft into (\S+\.draft\.md)/.exec(ask)![1]!
    seen.writes.set(draft, DRAFT)
    seen.later.add(draft)
  }
  await clock.settle()
  await $.turn.complete({ turnId: 'save-turn', durationMs: 1000, answer: 'banked.' })
  await clock.settle()
}

function checkRequest(prompt: string) {
  for (const x of ['This chat continues from the save below', '- The caterer is booked for 80 guests.', '1. Send the invitations.', '| the blue folder | signed contracts |', RULES[0]!, 'call the printer before noon', `- [R1] ${LONG}`, '- [R2] "No discounts', '- [Q1] [decide] Which hall']) expect(prompt).toContain(x)
  expect(prompt).not.toContain('There is no save yet')
  expect(prompt).not.toContain(SHORT)
}

function checkSaved(seen: any, folder = FOLDER) {
  const path = ownPath(seen, folder)
  const { yaml, body } = splitFrontmatter(seen.writes.get(path))
  expect(rulesOf(body)).toEqual(RULES)
  expect(body).toContain(`- [R1] ${LONG}`)
  expect(body).toContain('- [R3] "Start at seven" (2026-11-20)')
  expect(body).toContain('- [Q1] [decide] Which hall for the launch?')
  expect(body).toContain('- [D1] "The printed catalogue" (2026-11-18)')
  expect(body).toContain('call the printer before noon')
  expect(parseNotes(seen.writes.get(path.replace('.md', '.notes.md')) ?? '').map(n => n.text)).toEqual(['call the printer before noon'])
  expect(yaml).toContain('title: "The launch, week two"')
  expect(yaml).toContain('save: 1')
  expect(yaml).toContain(`session: "${ME}"`)
  expect(yaml).not.toContain('created: 2026-11-18')
  const items = [...itemsOf(parseLedger(seen.writes.get(`${folder}/ledger/1a2b3c4d.jsonl`))).values()]
  expect(items.map(i => i.id).sort()).toEqual(['D1', 'Q1', 'R1', 'R2', 'R3'])
  return path
}

const RUNS: [Way, Route][] = [
  ['clear', 'warm'], ['clear', 'sonnet'], ['clear', 'haiku'], ['clear', 'tool'], ['clear', 'file'],
  ['new', 'warm'], ['new', 'sonnet'], ['named', 'warm'], ['named', 'sonnet'], ['named', 'tool'],
  ['moved', 'warm'], ['moved', 'sonnet'], ['moved', 'file'], ['resumed', 'warm'], ['resumed', 'sonnet'],
]
for (const [way, route] of RUNS) {
  test(`the first save of a continued chat builds on the save it continues from (${way}, ${route})`, async ($: any, on) => {
    const { seen, clock, from, state } = await start($, on, way, route)
    let folder = FOLDER
    if (way === 'moved') {
      folder = OTHER
      await $.command.run({ command: 'savepoint', args: `folder ${OTHER}` })
      await clock.settle()
    }
    if (way === 'resumed') await setBank(state, b => ({ ...b, carriedFrom: null }))
    if (route !== 'sonnet' && route !== 'haiku') await setCache(state, c => ({ ...c, ttlMs: 3_600_000, ttlFromEngine: true, lastMainAt: Date.now(), resetAt: 0 }))
    await saveNow($, seen, clock, route)
    expect([way, route, seen.forks.length > 0]).toEqual([way, route, route === 'warm'])
    checkRequest(seen.drafts[seen.drafts.length - 1])
    checkSaved(seen, folder)
    expect(seen.writes.get(from)).toBe(OLD)
    expect(seen.writes.get(from.replace('.md', '.notes.md'))).toBe(OLD_NOTES)
  })
}

for (const route of ['warm', 'sonnet', 'tool', 'file'] as const) {
  test(`later saves of a continued chat build on its own file (${route})`, async ($: any, on) => {
    const { seen, clock, state } = await start($, on, 'named', route)
    if (route !== 'sonnet') await setCache(state, c => ({ ...c, ttlMs: 3_600_000, ttlFromEngine: true, lastMainAt: Date.now(), resetAt: 0 }))
    await saveNow($, seen, clock, route)
    const path = checkSaved(seen)
    seen.writes.set(path, seen.writes.get(path).replace(/^modified: .*$/m, 'modified: 2026-11-20T09:00:00+02:00'))
    const n = seen.drafts.length
    await saveNow($, seen, clock, route)
    expect(seen.drafts.length).toBeGreaterThan(n)
    const second = seen.drafts[seen.drafts.length - 1]
    expect(second).toContain('The current save, to update')
    expect(second).toContain('- The invitations went out today.')
    expect(second).not.toContain('The caterer is booked')
    expect(seen.writes.get(path)).toContain('save: 2')
    expect(rulesOf(splitFrontmatter(seen.writes.get(path)).body)).toEqual(RULES)
  })
}

test('a save folder chosen after continuing still gets the ledger of the save it continues from', async ($: any, on) => {
  const { seen, clock } = await start($, on, 'named', 'sonnet')
  await $.command.run({ command: 'savepoint', args: `folder ${OTHER}` })
  await clock.settle()
  await saveNow($, seen, clock, 'sonnet')
  checkSaved(seen, OTHER)
  expect(seen.writes.get(FROM)).toBe(OLD)
})

for (const [name, isGone] of [['one read fails', false], ['every read fails', true]] as const) {
  test(`a save that cannot be read is tried once more, then this chat is saved without it (${name})`, async ($: any, on) => {
    const { seen, clock } = await start($, on, 'named', 'sonnet')
    seen.isLocked = (n: number) => isGone || n % 2 === 1
    await saveNow($, seen, clock, 'sonnet')
    const text: string = seen.writes.get(ownPath(seen))
    expect(seen.drafts[seen.drafts.length - 1].includes('There is no save yet')).toBe(isGone)
    expect(text.includes(RULES[0]!)).toBe(!isGone)
    expect(text).toContain('"Start at seven"')
    await clock.advance(15_000)
    await clock.settle()
    expect([...seen.writes.values()].some((t: string) => t.includes('the save this chat continues from could not be read'))).toBe(isGone)
    expect(seen.writes.get(FROM)).toBe(OLD)
  })
}

for (const isBig of [true, false]) {
  test(`notes that grew after the chat landed: ${isBig ? 'too long says so, not Restored' : 'a text that fits says Restored'}`, async ($: any, on) => {
    const { seen, clock, state } = await start($, on, 'clear', 'sonnet', s => void (s.store.settings.hopContinue = 'wait'))
    seen.toasts.length = 0
    seen.writes.set(FROM.replace('.md', '.notes.md'), `<!-- savepoint:note id=n1 at=2026-11-19 10:00 -->${NL}${'a long note '.repeat(isBig ? 11_000 : 10)}${NL}<!-- /savepoint:note -->${NL}`)
    const r = await $.prompt.context({ blocks: [] })
    await clock.settle()
    expect((r.blocks ?? []).filter((b: any) => b.name === 'savepoint save').length).toBe(1)
    expect([seen.toasts.some((x: string) => x.includes('Restored from')), seen.toasts.some((x: string) => x.includes('too large to carry whole'))]).toEqual([!isBig, isBig])
    expect((await getBank(state)).reprimedAt === null).toBe(isBig)
  })
}

test('notes written in this chat before its first save stay beside the carried ones', async ($: any, on) => {
  const { seen, clock } = await start($, on, 'named', 'sonnet')
  await $.command.run({ command: 'save-note', args: 'bring the banner', origin: { kind: 'composer' } })
  await clock.settle()
  await saveNow($, seen, clock, 'sonnet')
  expect(parseNotes(seen.writes.get(ownPath(seen).replace('.md', '.notes.md'))).map(n => n.text)).toEqual(['bring the banner', 'call the printer before noon'])
})

test('a new chat with nothing to continue from is told there is no save yet', async ($: any, on) => {
  const { seen, clock } = await start($, on, 'none', 'sonnet')
  await saveNow($, seen, clock, 'sonnet')
  expect(seen.drafts[0]).toContain('There is no save yet')
  expect(seen.writes.get(ownPath(seen))).not.toContain(RULES[0]!)
})
