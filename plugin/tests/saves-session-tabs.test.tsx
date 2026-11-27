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
import { paneScene, tipFor } from '../hooks/pane-scenes'
import { scopeFolders } from '../hooks/saves'
import { SAVES_QUERY, SESSION_QUERY, type SaveItem, type SessionInfo, type TimeEvent } from '../hooks/views'

const at = (s: string) => new Date(s).getTime()

const NOW = at('2026-11-23T14:00')

const save = (i: number, day: string, tags: string[], session: string, bytes = 1000 * i, title = `Save number ${i}`): SaveItem => ({ path: `D:/w/.claude/savepoints/${day}-${session}-${i}.md`, title, mtimeMs: at(`${day}T1${i % 10}:00`), bytes, project: 'demo', tags, session })

const ROWS: SaveItem[] = [
  save(1, '2026-11-23', ['band', 'saves-tab', 'savepoint'], '3ddd5926', 5000, 'band art squeezed'),
  save(2, '2026-11-23', ['temp-mem', 'band'], '58852124', 4000, 'Clear and continue: 456DEF'),
  save(3, '2026-11-22', ['band', 'svg-ui'], '926a41e3', 3000, 'Drawn menu verified'),
  save(4, '2026-11-10', ['cache'], 'c6f27250', 9000, 'Aardvark first'),
  ...Array.from({ length: 20 }, (_, k) => save(10 + k, `2026-11-${String(1 + (k % 9)).padStart(2, '0')}`, k % 3 === 0 ? ['handoff', 'safe-review', 'long-tag-name-here', 'demo'] : ['handoff'], '4b2e18aa', 1200)),
]

const INFOS: SessionInfo[] = [
  { id8: '4b2e18aa', title: 'status-bar band rulings', start: at('2026-11-14T09:00'), end: at('2026-11-16T18:00'), kind: 'first', began: 'first', snaps: 8, isHere: false, lane: 4 },
  { id8: '3ddd5926', title: 'band, Saves and Session tabs', start: at('2026-11-23T13:40'), end: NOW, kind: 'here', began: 'clear', snaps: 2, isHere: true, lane: 0 },
  { id8: 'c6f27250', title: 'status-bar becomes savepoint', start: at('2026-11-17T09:00'), end: at('2026-11-20T18:00'), kind: 'new', began: 'new', snaps: 11, isHere: false, lane: 3 },
  { id8: '58852124', title: 'Extend temp-mem', start: at('2026-11-23T11:51'), end: at('2026-11-23T13:38'), kind: 'clear', began: 'clear', snaps: 5, isHere: false, lane: 1 },
]

const EVENTS: TimeEvent[] = [
  { at: at('2026-11-23T13:52'), kind: 'snap', session: '3ddd5926', reason: 'a compaction', text: 'three designers briefed', path: 'D:/w/h/a.md' },
  { at: at('2026-11-23T13:40'), kind: 'hop', session: '3ddd5926', reason: '', text: '', path: null, from: '58852124', to: '3ddd5926', hop: 'clear' },
  { at: at('2026-11-23T12:20'), kind: 'snap', session: '58852124', reason: 'a compaction', text: '456DEF added', path: 'D:/w/h/b.md' },
  { at: at('2026-11-22T18:22'), kind: 'snap', session: 'c6f27250', reason: 'a new day', text: '', path: null },
]

const opts = { bankMode: 'auto', autoBankAt: 75, saveModel: 'sonnet', keepWarm: '8h', compactModel: 'same', motion: 'on' }

const paneData = (width: number, tab: string, extra: Record<string, unknown> = {}) => ({ opts, width, scheme: 'dark' as const, version: '0.1.0', now: NOW, applied: null, flash: null, undo: null, isArmed: false, isPaused: false, saveFolder: 'D:/w/.claude/savepoints', saves: ROWS, savesCount: ROWS.length, savesPerPage: 10, tab, savesScope: 'project', scopeFolders: { session: 'D:/w/.claude/savepoints', project: 'D:/w/.claude/savepoints', global: 'C:/Users/t/.claude/savepoints', custom: 'E:/own' }, scopeCounts: { session: 5, project: ROWS.length, global: 2, custom: 0, all: 40 }, ...extra })

function checkScene(label: string, width: number, s: ReturnType<typeof paneScene>) {
  expect(s.h % 20).toBe(0)
  const rs = s.regions
  for (const r of rs) {
    if (r.x < -4 || r.x + r.w > width + 4) throw new Error(`${label} ${width}: ${r.id} leaves the pane (${r.x}, ${r.w})`)
    const rows = []
    for (let c = 10; c < s.h; c += 20) if (c >= r.y && c < r.y + r.h) rows.push(c)
    let cols = 0
    for (let c = 3.75; c < width; c += 7.5) if (c >= r.x && c < r.x + r.w) cols++
    if (rows.length === 0 || cols === 0) throw new Error(`${label} ${width}: ${r.id} gets no pointer cell`)
  }
  for (let i = 0; i < rs.length; i++)
    for (let j = i + 1; j < rs.length; j++) {
      const a = rs[i]!, b = rs[j]!
      if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) throw new Error(`${label} ${width}: ${a.id} overlaps ${b.id}`)
    }
  const svg = s.svg()
  expect(svg.includes(String.fromCharCode(8212))).toBe(false)
}

const SESSION = {
  id8: '3ddd5926', title: 'savepoint band, Saves and Session tabs', now: 'three design takes on band, Saves and Session; pick one, then build round M2.', hasSave: true, hasNote: true, sessions: 4,
  infos: INFOS, events: [...EVENTS, ...Array.from({ length: 14 }, (_, k): TimeEvent => ({ at: at('2026-11-21T10:00') - k * 3_600_000, kind: 'snap', session: 'c6f27250', reason: k % 2 ? 'a compaction' : 'a clear', text: `step ${k} of the drawn menu`, path: `D:/w/h/c${k}.md` }))],
  archive: [{ day: '2026-11-23', kind: 'done' as const, text: 'Facts line made width aware (three parts)', session: '3ddd5926' }, { day: '2026-11-23', kind: 'superseded' as const, text: 'File name as a Button in the band; reverted to text because it split the line and did not open', session: '3ddd5926' }, { day: '2026-11-22', kind: 'question' as const, text: 'Three-line rows on narrow panes?', session: '58852124' }],
  dropped: [{ day: '2026-11-21', text: '"Sparkline of cost in the band" (2026-11-21)', line: '- x' }],
}

const ROOT = 'C:/work/demo'

const SID = 'abcdef12-0000-0000-0000-000000000000'

const DIR = `${ROOT}/.claude/savepoints`

const NL = String.fromCharCode(10)

const fm = (title: string, tags: string[], created: string) => ['---', `title: "${title}"`, `created: ${created}`, `modified: ${created}`, `tags: [${tags.map(t => `"${t}"`).join(', ')}]`, '---', ''].join(NL)

function fixture() {
  const files = new Map<string, { text: string; mtimeMs: number }>()
  const put = (name: string, text: string, when: string) => files.set(`${DIR}/${name}`, { text, mtimeMs: at(when) })
  put('2026-11-20-abcdef12.md', `${fm('Band and saves', ['band', 'saves-tab'], '2026-11-19T10:05:00Z')}# Band and saves${NL}${NL}> **Now:** build M2${NL}${NL}## Dropped${NL}- "Sparkline of cost in the band" (2026-11-19)${NL}`, '2026-11-20T08:00')
  put('2026-11-18-11112222.md', `${fm('Cache and band', ['band', 'cache'], '2026-11-18T09:00:00Z')}# Cache and band${NL}`, '2026-11-18T12:00')
  put('2026-11-15-33334444.md', `${fm('Older cache work', ['cache'], '2026-11-15T09:00:00Z')}# Older cache work${NL}`, '2026-11-15T12:00')
  put('session-abcdef12.md', `${fm('Session abcdef12: Band and saves', [], '2026-11-19T10:05:00Z')}# Session abcdef12: Band and saves${NL}${NL}## Timeline${NL}- 2026-11-20 07:00 · snapshot before a compaction: [[history/abcdef12/2026-11-20-070000|open]] · Now then: halfway${NL}${NL}## Came from${NL}- [[2026-11-18-11112222]] (session [[session-11112222]]) · clear and continue · 2026-11-19 10:00${NL}${NL}## Continued in${NL}- none yet${NL}${NL}## Archive${NL}- "use tabs" (superseded by "use the pane", 2026-11-19) (archived 2026-11-19, from Rulings)${NL}`, '2026-11-20T08:00')
  put('session-11112222.md', `${fm('Session 11112222: Cache and band', [], '2026-11-18T09:00:00Z')}# Session 11112222: Cache and band${NL}${NL}## Timeline${NL}- 2026-11-18 11:00 · snapshot before a clear: [[history/11112222/2026-11-18-110000|open]]${NL}${NL}## Came from${NL}- none${NL}${NL}## Continued in${NL}- [[session-abcdef12]] · clear and continue · 2026-11-19 10:00${NL}`, '2026-11-19T10:00')
  return files
}

function engine(on: any, files: Map<string, { text: string; mtimeMs: number }>, seen: { fills: string[]; copies: string[] }) {
  const clock = mock.clock(on, { now: at('2026-11-20T09:00') })
  mock.store(on)
  const n = (p: string) => String(p).split(String.fromCharCode(92)).join('/')
  on('session.start', (_: any, e: any) => ({ cwd: e.cwd }))
  on('command.run', () => ({ text: '' }))
  on('session.id', () => ({ value: SID }))
  on('session.root', () => ({ value: ROOT }))
  on('session.messages', () => ({ value: [] }))
  on('agent.list', () => ({ value: [] }) as any)
  on('session.usage', () => ({ value: { context: { tokens: 1000, percent: 1 } } }))
  on('command.register', (_: any, e: any) => ({ value: { command: e.name } }))
  on('config.list', () => ({ value: [] }))
  on('ui.toast', () => ({ value: undefined }))
  on('ui.open', () => ({ value: { isOpen: true } }) as any)
  on('ui.close', () => ({ value: undefined }))
  on('ui.status', () => ({ value: undefined }))
  on('ui.copy', (_: any, e: any) => (seen.copies.push(String(e.text)), { value: { isCopied: true } }) as any)
  on('fs.list', (_: any, e: any) => {
    const dir = n(e.path).replace(/\/+$/, '')
    const out = [...files].filter(([p]) => p.startsWith(`${dir}/`) && !p.slice(dir.length + 1).includes('/')).map(([p, f]) => ({ name: p.slice(dir.length + 1), kind: 'file', mtimeMs: f.mtimeMs, size: f.text.length }))
    return { value: out }
  })
  on('fs.exists', (_: any, e: any) => ({ value: files.has(n(e.path)) || [...files.keys()].some(p => p.startsWith(`${n(e.path)}/`)) }))
  on('fs.read', (_: any, e: any) => ({ value: files.get(n(e.path))?.text ?? null }))
  on('fs.stat', (_: any, e: any) => ({ value: files.has(n(e.path)) ? { mtimeMs: files.get(n(e.path))!.mtimeMs, size: files.get(n(e.path))!.text.length } : null }))
  on('fs.write', (_: any, e: any) => (files.set(n(e.path), { text: e.text, mtimeMs: Date.now() }), { value: undefined }))
  on('env.get', (_: any, e: any) => ({ value: e.name === 'USERPROFILE' ? 'C:/Users/test' : null }))
  on('process.run', () => ({ value: { code: 1, stdout: '', stderr: 'not a repo' } }))
  on('prompt.fill', (_: any, e: any) => (seen.fills.push(String(e.text)), { isFilled: true }))
  on('prompt.submit', (_: any, e: any) => ({ text: e.text }))
  return clock
}

async function openTab($: any, on: any, tab: string) {
  const files = fixture()
  const seen = { fills: [] as string[], copies: [] as string[] }
  const clock = engine(on, files, seen)
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.settle()
  await $.command.run({ command: 'savepoint', args: 'settings' })
  await clock.settle()
  const pane = await $.ui.mount({ plugin: 'savepoint', component: 'Pane', requestId: 'savepoint-settings', surface: 'desktop', props: { title: 'savepoint', isFocused: true, bodyColumns: 100 } })
  const press = async (id: string) => {
    const layer = await pane.find({ key: 'pane-hit-all' })
    const r = (layer?.props?.props?.regions ?? []).find((x: any) => x.id === id)
    if (!r) throw new Error(`no region ${id}: ${(layer?.props?.props?.regions ?? []).map((x: any) => x.id).join(' ')}`)
    const x = Math.floor((r.x + r.w / 2) / 7.5)
    const y = Math.floor((r.y + r.h / 2) / 20)
    await pane.pointer({ type: 'down', x, y, button: 'left', in: 'pane-hit-all' })
    await pane.pointer({ type: 'up', x, y, button: 'left', in: 'pane-hit-all' }).catch(() => undefined)
    await clock.settle()
  }
  const page = async () => String((await pane.findAll({ type: 'Svg' })).find((x: any) => x?.props?.alt === 'savepoint settings')?.props?.source ?? '')
  // Saves and Session are the two views of History.
  if (tab === 'Saves' || tab === 'Session') {
    await press('tab:History')
    await press(tab === 'Saves' ? 'history:saves' : 'history:session')
  } else await press(`tab:${tab}`)
  return { pane, press, page, seen, clock }
}

test('Saves tab: fits and keeps every target apart at 340, 520 and 760 px, plain and with filters, paged, armed, in All', () => {
  const cases: [string, Record<string, unknown>][] = [
    ['plain', {}],
    ['filters', { savesQuery: { ...SAVES_QUERY, day: '2026-11-23', tags: ['band'], find: 'band art squeezed and more words', tagStart: 0 } }],
    ['page 2', { savesQuery: { ...SAVES_QUERY, page: 1, sort: 'largest' } }],
    ['tags paged', { savesQuery: { ...SAVES_QUERY, tagStart: 2 } }],
    ['armed', { deleteArmed: ROWS[0]!.path, flash: { id: `copy:${ROWS[1]!.path}`, label: 'Copied', kind: 'done' as const } }],
    ['all', { savesScope: 'all' }],
    ['session folder', { savesScope: 'session', sessionFolder: 'D:/w/.claude/savepoints' }],
    ['empty', { saves: [], savesQuery: { ...SAVES_QUERY, find: 'nothing' } }],
  ]
  for (const width of [340, 520, 760])
    for (const [label, extra] of cases) {
      const s = paneScene(paneData(width, 'Saves', extra) as any)
      checkScene(`Saves ${label}`, width, s)
    }
  const s = paneScene(paneData(760, 'Saves', { savesQuery: { ...SAVES_QUERY, day: '2026-11-23' } }) as any)
  const ids = s.regions.map(r => r.id)
  for (const id of ['saves-scope:all', 'saves-day:2026-11-22', 'saves-day-x', 'saves-sort:largest', 'saves-find', 'saves-clear', 'set:savesPerPage:20', `open:${ROWS[0]!.path}`]) expect(ids).toContain(id)
  expect(s.svg()).toContain('2 of 24 match')
  // The chart keeps bars at least 28 px apart: 21 days at 760 px, 14 on a narrow pane.
  expect(paneScene(paneData(760, 'Saves') as any).svg()).toContain('SAVES PER DAY · LAST 21 DAYS')
  expect(paneScene(paneData(380, 'Saves') as any).svg()).toContain('SAVES PER DAY · LAST 14 DAYS')
  // Armed Delete says Confirm in words, in the same slot.
  const idle = paneScene(paneData(760, 'Saves') as any).regions.find(r => r.id === `del:${ROWS[1]!.path}`)!
  const armedScene = paneScene(paneData(760, 'Saves', { deleteArmed: ROWS[1]!.path }) as any)
  const armed = armedScene.regions.find(r => r.id === `del:${ROWS[1]!.path}`)!
  expect(armedScene.svg()).toContain('>Confirm<')
  expect(armed.x + armed.w).toBe(idle.x + idle.w)
  const open = armedScene.regions.find(r => r.id === `open:${ROWS[1]!.path}`)!
  expect(open.x).toBe(paneScene(paneData(760, 'Saves') as any).regions.find(r => r.id === `open:${ROWS[1]!.path}`)!.x)
})

test('Session tab: fits and keeps every target apart at 340, 520 and 760 px in every view', () => {
  const cases: [string, Record<string, unknown>][] = [
    ['timeline', {}],
    ['hops', { sessQuery: { ...SESSION_QUERY, tl: 'hops' } }],
    ['picked', { sessQuery: { ...SESSION_QUERY, pick: 'c6f27250', page: 1 } }],
    ['archive', { sessQuery: { ...SESSION_QUERY, sub: 'archive' } }],
    ['archive done', { sessQuery: { ...SESSION_QUERY, sub: 'archive', arc: 'done', pick: '3ddd5926' } }],
    ['dropped', { sessQuery: { ...SESSION_QUERY, sub: 'dropped' } }],
    ['oldest', { sessQuery: { ...SESSION_QUERY, order: 'oldest' }, flash: { id: 'sess-copyid:58852124', label: 'Copied', kind: 'done' as const } }],
    ['continues', { session: { ...SESSION, continues: '58852124', hasNote: false } }],
  ]
  for (const width of [340, 520, 760])
    for (const [label, extra] of cases) checkScene(`Session ${label}`, width, paneScene(paneData(width, 'Session', { session: SESSION, ...extra }) as any))
  const t = paneScene(paneData(760, 'Session', { session: SESSION }) as any)
  const svg = t.svg()
  expect(svg).toContain('58852124 to 3ddd5926')
  // The sub-views are count tiles: Timeline with its 18 events.
  expect(svg).toContain('>TIMELINE<')
  expect(svg).toContain('>18<')
  expect(svg).toContain('clear and continue')
  // The whole snapshot row opens it, not only the icon.
  const row = t.regions.find(r => r.id === 'sess-row:D:/w/h/a.md')!
  expect(row.w).toBeGreaterThan(600)
  const d = paneScene(paneData(520, 'Session', { session: SESSION, sessQuery: { ...SESSION_QUERY, sub: 'dropped' } }) as any)
  expect(d.regions.map(r => r.id)).toContain('sess-bring:0')
  expect(tipFor('sess-copyid:58852124', null, { id: 'sess-copyid:58852124', label: 'Copied', kind: 'done' as const })).toBe('Copied 58852124')
})

test('Saves clicks: scope, sort, a day bar, a tag chip, Find and its chip, per page, Clear filters', async ($, on) => {
  const { pane, press, page, seen, clock } = await openTab($, on, 'Saves')
  expect(await page()).toContain('Older cache work')
  expect(await page()).toContain('This project 3')
  await press('saves-scope:session') // this session and the one it came from
  expect(await page()).toContain('Cache and band')
  expect(await page()).not.toContain('Older cache work')
  await press('saves-scope:project')
  await press('saves-sort:oldest')
  const p1 = await page()
  expect(p1.indexOf('Older cache work')).toBeLessThan(p1.indexOf('Band and saves'))
  await press('saves-day:2026-11-18')
  expect(await page()).toContain('day 18 Nov')
  expect(await page()).not.toContain('Older cache work')
  await press('saves-day-x')
  await press('saves-tag:cache')
  expect(await page()).toContain('2 of 3 match')
  await press('saves-tag:cache') // pressed again: off
  expect(await page()).not.toContain('match')
  await press('saves-find')
  expect(seen.fills).toContain('/savepoint find ')
  await ($ as any).command.run({ command: 'savepoint', args: 'find band' })
  await clock.settle()
  expect(await page()).toContain('find &quot;band&quot;')
  await press('saves-find-x')
  expect(await page()).not.toContain('find &quot;band&quot;')
  await press('saves-tag:band')
  await press('saves-clear')
  expect(await page()).not.toContain('match')
  await press('set:savesPerPage:50')
  expect(await page()).toContain('Per page: 50')
  await pane.unmount()
})

test('Session clicks: a session row filters, sub-views switch, Copy all ids, Bring back asks twice and never fills the prompt', async ($, on) => {
  const { pane, press, page, seen } = await openTab($, on, 'Session')
  expect(await page()).toContain('11112222')
  expect(await page()).toContain('this session')
  await press('sess-pick:11112222')
  expect(await page()).toContain('session 11112222')
  await press('sess-unpick')
  await press('sess-tl:hops')
  expect(await page()).toContain('11112222 to abcdef12')
  await press('sess-copyall')
  expect(seen.copies.some(c => c.includes('abcdef12 ') && c.includes('11112222 '))).toBe(true)
  await press('sess-sub:archive')
  expect(await page()).toContain('use tabs')
  await press('sess-sub:dropped')
  expect(await page()).toContain('Sparkline of cost')
  // Bring back runs in code: the first press only arms; nothing reaches the prompt box.
  await press('sess-bring:0')
  expect(await page()).toContain('Press again to bring back')
  await press('sess-bring:0')
  expect(seen.fills.some(f => f.includes('Sparkline'))).toBe(false)
  await press('sess-copyid:11112222')
  expect(seen.copies).toContain('11112222')
  await pane.unmount()
})

test('header switch: its word pauses; the notice says Save still works; Turn on resumes', async ($, on) => {
  const { pane, press, page } = await openTab($, on, 'Saving')
  expect(await page()).toContain('>Automatic saving<')
  await press('toggle-paused-word')
  expect(await page()).toContain('Paused · Save now and keep warm still work.')
  await press('toggle-paused-on')
  expect(await page()).toContain('>Automatic saving<')
  expect(await page()).not.toContain('keep warm still work.')
  await pane.unmount()
})
