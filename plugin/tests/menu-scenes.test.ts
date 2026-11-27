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

import { drawerTip, menuScene, wrapTo, type MenuData } from '../hooks/menu-scenes'
import { PANE_TABS, paneScene } from '../hooks/pane-scenes'
import { regionAt, regionsIn, textW, fit } from '../hooks/svg-kit'
import { stepFocus } from '../hooks/svg-hit'

const base = (view: string, width = 720): MenuData => ({
  view,
  opts: { bankMode: 'auto', autoBankAt: 75, saveModel: 'sonnet', keepWarm: '8h', compactModel: 'same', motion: 'on' },
  flash: null,
  applied: null,
  saves: { rows: [1, 2, 3, 4, 5].map(i => ({ path: `C:/p/.claude/savepoints/2026-11-2${i}-x.md`, title: `A long save title number ${i} that should be cut before the size column`, mtimeMs: Date.UTC(2026, 10, 22) - i * 3_600_000, bytes: 4000 * i, project: 'work-project' })), count: 38, bytes: 412_000, page: 0, pages: 8, scope: 'all' },
  notes: [{ stamp: '2026-11-22 10:00', text: 'A long kept note '.repeat(12), line: '- 2026-11-22 10:00: x' }],
  width,
  scheme: 'dark',
  stateTag: 'Ready · 12% of compact',
  version: '0.1.0',
  now: Date.UTC(2026, 10, 22, 12),
})

const VIEWS = ['home', 'note', 'saves', 'all']

test('every view fits its picture, in whole rows, on narrow and wide bands; the drawer is 160 px', () => {
  for (const width of [386, 480, 600, 701, 720, 900]) {
    for (const v of VIEWS) {
      const s = menuScene(base(v, width))!
      expect(s.h % 20).toBe(0)
      if (v === 'home') expect(s.h).toBe(160)
      for (const r of s.regions) {
        expect(r.x).toBeGreaterThanOrEqual(0)
        expect(r.x + r.w).toBeLessThanOrEqual(width + 0.5)
        expect(r.y + r.h).toBeLessThanOrEqual(s.h)
      }
      expect(s.svg().startsWith('<svg')).toBe(true)
    }
  }
})

test('no two hit regions overlap (a click has one meaning)', () => {
  for (const v of VIEWS) {
    const rs = menuScene(base(v))!.regions
    for (let i = 0; i < rs.length; i++)
      for (let j = i + 1; j < rs.length; j++) {
        const a = rs[i]!, b = rs[j]!
        const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
        if (overlap) throw new Error(`${v}: ${a.id} overlaps ${b.id}`)
      }
  }
})

test('every row of controls is reachable by a pointer row centre', () => {
  for (const v of VIEWS) {
    const s = menuScene(base(v))!
    for (const r of s.regions) {
      const centres = Array.from({ length: s.h / 20 }, (_, i) => i * 20 + 10).filter(c => c >= r.y && c < r.y + r.h)
      if (centres.length === 0) throw new Error(`${v}: ${r.id} gets no pointer row`)
    }
  }
})

test('settings live in the pane: its regions name the field and value; a click maps to them', () => {
  const s = paneScene(paneBase(760, 'Cost'))
  const ids = s.regions.map(r => r.id)
  expect(ids).toContain('set:keepWarm:off')
  expect(ids).toContain('set:keepWarm:inf')
  expect(ids).toContain('tab:About')
  const r = s.regions.find(x => x.id === 'set:keepWarm:3h')!
  expect(regionAt(s.regions, r.x + r.w / 2, r.y + r.h / 2)).toBe('set:keepWarm:3h')
  // A stale setup: view (the old band settings) draws the drawer, never a dead page.
  expect(menuScene(base('setup:Saving'))!.regions.map(x => x.id)).toContain('settings')
})

test('regions shift into a layer and focus steps in reading order', () => {
  const rs = [{ id: 'a', x: 0, y: 0, w: 10, h: 10 }, { id: 'b', x: 20, y: 0, w: 10, h: 10 }, { id: 'c', x: 0, y: 40, w: 10, h: 10 }]
  expect(regionsIn(rs, 0, 30, 100, 30)).toEqual([{ id: 'c', x: 0, y: 10, w: 10, h: 10 }])
  expect(stepFocus(rs, null, 1)).toBe('a')
  expect(stepFocus(rs, 'b', 1)).toBe('c')
  expect(stepFocus(rs, 'a', -1)).toBe('c')
})

test('text is cut with an ellipsis to its width', () => {
  const s = fit('A long save title that will not fit', 80)
  expect(s.endsWith('…')).toBe(true)
  expect(textW(s)).toBeLessThanOrEqual(80)
  expect(fit('short', 80)).toBe('short')
})

test('settings pane: regions fit and never overlap, narrow and wide', () => {
  for (const width of [340, 520, 760]) {
    const s = paneScene({ opts: { bankMode: 'auto', autoBankAt: 75, saveModel: 'sonnet', keepWarm: '8h', compactModel: 'same', motion: 'on' }, width, scheme: 'dark', version: '0.1.0', now: 0, applied: 'keepWarm', flash: null, undo: { label: 'Keep warm while idle: 8 h' }, isArmed: true, isPaused: false, saveFolder: 'D:/work-project/.claude/savepoints', saves: [1, 2, 3].map(i => ({ path: `p${i}`, title: `Save ${i}`, mtimeMs: 0, bytes: 2000, project: 'x' })), savesCount: 3 })
    expect(s.h % 20).toBe(0)
    for (const r of s.regions) {
      expect(r.x).toBeGreaterThanOrEqual(-4)
      expect(r.x + r.w).toBeLessThanOrEqual(width + 4)
    }
    const rs = s.regions
    for (let i = 0; i < rs.length; i++)
      for (let j = i + 1; j < rs.length; j++) {
        const a = rs[i]!, b = rs[j]!
        if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) throw new Error(`${width}: ${a.id} overlaps ${b.id}`)
      }
    expect(rs.map(r => r.id)).toContain('toggle-paused')
  }
})

const paneBase = (width: number, tab: string, extra: Record<string, unknown> = {}) => ({ opts: { bankMode: 'auto', autoBankAt: 75, saveModel: 'sonnet', keepWarm: '8h', compactModel: 'same', motion: 'on' }, width, scheme: 'dark' as const, version: '0.1.0', now: 0, applied: null, flash: null, undo: { label: 'Keep warm while idle: 8 h' }, isArmed: tab === 'About', isPaused: false, saveFolder: 'D:/x/.claude/savepoints', saves: [1, 2, 3].map(i => ({ path: `p${i}`, title: `Save ${i}`, mtimeMs: new Date(2026, 10, 22, 17, 37).getTime() + i, bytes: 2000, project: 'x', tags: ['savepoint mod', 'a very long tag that must be cut', 'review', 'hidden fourth'] })), savesCount: 3, savesPerPage: 5, folders: [{ id: 'session', label: 'This session', path: 'D:/work/a/very/long/folder/path/for/this/session/saves', isUsed: true, isSettings: false }, { id: 'project', label: 'This project', path: 'D:/x/.claude/savepoints', isUsed: false, isSettings: true }, { id: 'global', label: 'Global', path: 'C:/Users/test/.claude/savepoints', isUsed: false, isSettings: false }], tab, ...extra })

test('settings pane: every tab mounts; regions fit and never overlap at 340, 520 and 760 px', () => {
  for (const tab of PANE_TABS)
    for (const width of [340, 520, 760]) {
      const s = paneScene(paneBase(width, tab))
      expect(s.h % 20).toBe(0)
      const rs = s.regions
      for (const r of rs) {
        expect(r.x).toBeGreaterThanOrEqual(-4)
        expect(r.x + r.w).toBeLessThanOrEqual(width + 4)
      }
      for (let i = 0; i < rs.length; i++)
        for (let j = i + 1; j < rs.length; j++) {
          const a = rs[i]!, b = rs[j]!
          if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) throw new Error(`${tab} ${width}: ${a.id} overlaps ${b.id}`)
        }
      const ids = rs.map(r => r.id)
      expect(ids).toContain('toggle-paused')
      for (const t of PANE_TABS) if (!(t === "Lyt" || t === "YounndAI") || ids.includes("tab:Lyt")) expect(ids).toContain(`tab:${t}`)
    }
})

test('settings pane: the tab picks the page; Coming soon sits in its own section', () => {
  const cost = paneScene(paneBase(760, 'Cost'))
  const judge = paneScene(paneBase(760, 'Judge'))
  expect(judge.svg()).toContain('Effort per message')
  // Its two settings are live controls, not Coming soon.
  expect(judge.svg()).not.toContain('COMING SOON')
  expect(judge.regions.map(r => r.id)).toContain('set:effortMode:auto')
  expect(judge.regions.map(r => r.id)).toContain('set:routeMode:haiku')
  expect(cost.svg()).not.toContain('Effort per message')
  expect(paneScene(paneBase(760, 'Continue')).svg()).toContain('COMING SOON')
  expect(cost.regions.map(r => r.id)).toContain('set:keepWarm:inf')
  const saving = paneScene(paneBase(760, 'Saving'))
  expect(saving.svg()).not.toContain('Effort per message')
  expect(saving.regions.map(r => r.id)).toContain('set:bankMode:auto')
  expect(paneScene(paneBase(760, 'Saves')).regions.map(r => r.id)).toContain('open:p1')
  expect(paneScene(paneBase(760, 'About')).regions.map(r => r.id)).toContain('uninstall')
  expect(paneScene(paneBase(760, 'nonsense')).regions.map(r => r.id)).toContain('set:bankMode:auto')
})

test('arming New chat moves no target: every action keeps its place at every width', () => {
  for (const width of [446, 506, 513.5, 551, 581, 716, 900]) {
    const idle = menuScene({ ...base('home'), width })!.regions
    const armed = menuScene({ ...base('home'), width, flash: { id: 'hop', label: 'Press again to confirm', kind: 'armed' } })!.regions
    for (const id of ['save', 'note', 'hop', 'newsession']) {
      const a = idle.find(r => r.id === id)!
      const b = armed.find(r => r.id === id)!
      expect([b.x, b.w]).toEqual([a.x, a.w])
      expect(a.x + a.w).toBeLessThanOrEqual(width)
    }
  }
})

test('settings pane Saves (M2): the folder row with Copy, Open and Use here; rows keep Open, Copy, Continue and Delete; tags cut to 18 characters', () => {
  const s = paneScene(paneBase(760, 'Saves', { savesScope: 'global', scopeFolders: { session: 'D:/x/.claude/savepoints', project: 'D:/x/.claude/savepoints', global: 'C:/Users/test/.claude/savepoints' }, scopeCounts: { session: 1, project: 3, global: 0, all: 3 } }))
  const ids = s.regions.map(r => r.id)
  for (const id of ['copy:C:/Users/test/.claude/savepoints', 'folder:C:/Users/test/.claude/savepoints', 'use:C:/Users/test/.claude/savepoints', 'open:p1', 'copy:p1', 'cont:p1', 'set:savesPerPage:50', 'del:p1', 'saves-scope:session', 'saves-scope:all', 'saves-sort:az', 'saves-find']) expect(ids).toContain(id)
  const svg = s.svg()
  expect(svg).toContain('savepoint mod')
  expect(svg).toContain('a very long tag t…')
  // The fourth tag shows only in the Tags filter row, not on the save's row.
  expect(svg.split('hidden fourth').length - 1).toBe(1)
  // The folder in use says so and offers no "Use here"; a session folder offers Reset.
  const own = paneScene(paneBase(760, 'Saves', { savesScope: 'session', sessionFolder: 'D:/x/.claude/savepoints', scopeFolders: { session: 'D:/x/.claude/savepoints' } }))
  expect(own.svg()).toContain('In use')
  expect(own.regions.map(r => r.id)).toContain('reset-folder')
  expect(own.regions.map(r => r.id).some(id => id.startsWith('use:'))).toBe(false)
})

test('settings pane Session (M2): header, the session list, and a timeline across linked sessions fit at 340, 520 and 760 px', () => {
  const at = (d: string) => new Date(d).getTime()
  const session = { id8: 'abcd1234', title: 'Sidebar: the Session tab and a review', now: 'The Session tab is built; next, a desktop test of the timeline and Review this session.', hasSave: true, hasNote: true, sessions: 2,
    infos: [
      { id8: 'abcd1234', title: 'Sidebar', start: at('2026-11-23T09:00'), end: at('2026-11-23T12:10'), kind: 'here' as const, began: 'clear' as const, snaps: 1, isHere: true, lane: 0 },
      { id8: 'ffff0000', title: 'Exports', start: at('2026-11-21T08:00'), end: at('2026-11-23T09:00'), kind: 'first' as const, began: 'first' as const, snaps: 1, isHere: false, lane: 1 },
    ],
    events: [
      { at: at('2026-11-23T12:10'), kind: 'snap' as const, session: 'abcd1234', reason: 'a clear', text: 'building M', path: 'D:/x/.claude/savepoints/history/abcd1234/2026-11-23-121000.md' },
      { at: at('2026-11-23T09:00'), kind: 'hop' as const, session: 'abcd1234', reason: '', text: '', path: null, from: 'ffff0000', to: 'abcd1234', hop: 'clear' },
      { at: at('2026-11-22T18:00'), kind: 'snap' as const, session: 'ffff0000', reason: 'a compaction', text: '', path: 'D:/x/.claude/savepoints/history/ffff0000/2026-11-22-180000.md' },
    ],
    archive: [], dropped: [] }
  for (const width of [340, 520, 760]) {
    const sc = paneScene(paneBase(width, 'Session', { session }))
    const rs = sc.regions
    for (const r of rs) expect(r.x + r.w).toBeLessThanOrEqual(width + 4)
    for (let i = 0; i < rs.length; i++)
      for (let j = i + 1; j < rs.length; j++) {
        const a = rs[i]!, b = rs[j]!
        if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) throw new Error(`Session ${width}: ${a.id} overlaps ${b.id}`)
      }
    const ids = rs.map(r => r.id)
    for (const id of ['sess-review', 'sess-open-save', 'sess-open-note', 'sess-copy', 'sess-copy-id', 'sess-copyall', 'sess-pick:ffff0000', 'sess-copyid:ffff0000', 'sess-hopcopy:ffff0000:abcd1234', 'sess-sub:archive', 'sess-tl:hops', 'sess-row:D:/x/.claude/savepoints/history/ffff0000/2026-11-22-180000.md']) expect(ids).toContain(id)
    expect(sc.svg()).toContain('ffff0000')
  }
  // No save yet: one plain line, no actions.
  const empty = paneScene(paneBase(520, 'Session', { session: null }))
  expect(empty.svg()).toContain('No save yet in this session')
  expect(empty.regions.map(r => r.id).some(id => id.startsWith('sess-'))).toBe(false)
})

// ---- Drawer (bento layout) ----

const words = (svg: string) => Array.from(svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)).map(m => m[1]!)
const LONG_TITLE = 'A much longer save title that keeps going: the drawer redesign to the approved bento shape, every state and both widths'
const listOf = (scope: 'project' | 'all', title = LONG_TITLE) => ({ rows: [1, 2, 3, 4, 5].map(i => ({ path: `C:/p/.claude/savepoints/s${i}.md`, title: i === 1 ? title : `Save ${i}`, mtimeMs: Date.UTC(2026, 10, 22) - i * 3_600_000, bytes: 4000 * i, project: 'work-project' })), count: 23, bytes: 1_200_000, page: 0, pages: 5, scope })

test('drawer: bento at 701 px (three columns), tiles at 386 px; both keep every target', () => {
  for (const width of [386, 701]) {
    const s = menuScene({ ...base('home', width), saves: listOf('project', 'Band icons and review') })!
    const ids = s.regions.map(r => r.id)
    for (const id of ['save', 'note', 'hop', 'newsession', 'settings', 'toggle-paused']) expect(ids).toContain(id)
    // No credit row; Hide band and GitHub live in the band row.
    for (const id of ['hide-band', 'github', 'madeby']) expect(ids).not.toContain(id)
    // Wide: the newest saves open from the drawer and All goes to the full list; narrow: a Saves tile.
    if (width === 701) {
      expect(ids).toContain('all')
      expect(ids).toContain('open:C:/p/.claude/savepoints/s1.md')
      expect(s.svg()).not.toContain('Writes the save file') // the row's description is its hover tip
    } else expect(ids).toContain('saves')
    expect(words(s.svg()).some(t => t.endsWith('…'))).toBe(false)
  }
})

test('drawer: the Settings summary and the Automatic saving switch say what is on, and Paused when off', () => {
  const on = menuScene({ ...base('home', 701), opts: { ...base('home').opts, bankMode: 'auto', autoBankAt: 75, keepWarm: 'off' } })!.svg()
  expect(on).not.toContain('Save at 75%') // said once, on the Automatic saving card
  expect(on).toContain('Keep warm off')
  expect(menuScene({ ...base('home', 701), opts: { ...base('home').opts, keepWarm: '24h' } })!.svg()).toContain('Kept warm up to 1 day')
  expect(on).toContain('Saves at 75%')
  const off = menuScene({ ...base('home', 701), isPaused: true })!.svg()
  expect(off).not.toContain('Paused · Save now still works')
  expect(off).toContain('>Paused<')
  expect(off).toContain('>Save now still works<')
  const narrow = menuScene({ ...base('home', 386), isPaused: true })!.svg()
  expect(narrow).toContain('>Paused<')
  expect(narrow).not.toContain('Saves at')
})

test('drawer: press twice shows its 20 s window; busy and saved confirm in place, failures are never green', () => {
  const armed = menuScene({ ...base('home', 701), armSecs: 20, flash: { id: 'hop', label: 'Press again to confirm', kind: 'armed' } })!.svg()
  expect(armed).toContain('Press again to confirm')
  expect(armed).toContain('within 20 s')
  const narrow = menuScene({ ...base('home', 386), armSecs: 20, flash: { id: 'hop', label: 'Press again to confirm', kind: 'armed' } })!.svg()
  expect(narrow).toContain('>Press again<')
  expect(narrow).toContain('within 20 s')
  expect(menuScene({ ...base('home', 701), flash: { id: 'save', label: 'Saving…', kind: 'pending' } })!.svg()).toContain('stroke-dasharray') // the spinner
  const green = 'rgba(74,222,128,0.14)'
  expect(menuScene({ ...base('home', 701), flash: { id: 'save', label: 'Saved', kind: 'done' } })!.svg()).toContain(green)
  expect(menuScene({ ...base('home', 701), flash: { id: 'hop', label: 'Save first', kind: 'refused' } })!.svg()).not.toContain(green)
  // A long continue label keeps the wide layout: "Compact and continue" takes its short form.
  const compact = menuScene({ ...base('home', 701), opts: { ...base('home').opts, continueBy: 'compact' } })!
  expect(compact.regions.map(r => r.id)).toContain('all')
})

test('save lists: under 560 px a row takes two lines and the title is never cut; wide rows are one line', () => {
  for (const view of ['saves', 'all'] as const) {
    const narrow = menuScene({ ...base(view, 386), saves: listOf('all') })!
    const svg = narrow.svg()
    expect(words(svg).some(t => t.endsWith('…'))).toBe(false)
    // Every word of the long title is drawn.
    for (const w of LONG_TITLE.split(' ')) expect(svg).toContain(w)
    const opens = narrow.regions.filter(r => r.id.startsWith('open:'))
    expect(opens.length).toBe(5)
    // Rows are at least two lines (44 px) apart.
    for (let i = 1; i < opens.length; i++) expect(opens[i]!.y - opens[i - 1]!.y).toBeGreaterThanOrEqual(44)
    const wide = menuScene({ ...base(view, 701), saves: listOf('project', 'Short title') })!
    const wo = wide.regions.filter(r => r.id.startsWith('open:'))
    expect(wo[1]!.y - wo[0]!.y).toBe(30)
  }
})

test('All saves: This project and All projects at 735 and 420; All projects adds the project', () => {
  for (const width of [386, 701]) {
    for (const scope of ['project', 'all'] as const) {
      const s = menuScene({ ...base('all', width), saves: listOf(scope, 'Short title') })!
      const ids = s.regions.map(r => r.id)
      expect(ids).toContain('scope:project')
      expect(ids).toContain('scope:all')
      expect(ids).toContain('older')
      expect(ids).toContain('folder')
      const svg = s.svg()
      expect(svg).toContain('This project')
      expect(svg).toContain('All projects')
      expect(svg.includes('work-project')).toBe(scope === 'all')
      // The scope switch sits under the title at 420, beside it at 735.
      const seg = s.regions.find(r => r.id === 'scope:project')!
      expect(seg.y > 20).toBe(width < 560)
    }
  }
})

test('Notes at 420: the meta line wraps under the title, notes wrap under their time; no fixed text is cut', () => {
  const s = menuScene({ ...base('note', 386), notes: [{ stamp: '2026-11-22 10:00', text: 'Keep the band minimal: easier to use, never harder.', line: '- a' }] })!
  const svg = s.svg()
  expect(words(svg).some(t => t.endsWith('…'))).toBe(false)
  expect(svg).toContain('1 kept · every save keeps them word for word')
  expect(s.regions.map(r => r.id)).toContain('note-write')
  expect(s.regions.map(r => r.id)).toContain('remove:- a')
})

test('drawer tooltips name each control and fit the picture', () => {
  for (const id of ['save', 'note', 'hop', 'newsession', 'all', 'saves', 'settings', 'toggle-paused', 'hide-band', 'github', 'madeby', 'open:x', 'remove:x', 'back']) {
    for (const maxW of [380, 700]) {
      const t = drawerTip(id, { continueBy: 'compact', hopContinue: 'wait' }, maxW)
      expect(t).not.toBe('')
      expect(textW(t, 11.5) + 16).toBeLessThanOrEqual(maxW)
    }
  }
  expect(drawerTip('toggle-paused', { isPaused: true }, 700)).toContain('back on')
})

// Narrow notes put the text under the time (by y), and a note cut at its
// line cap ends in an ellipsis even when the next line would fit.
test('Notes at 386: the note text sits below its time; a capped note shows its cut', () => {
  const svg = menuScene({ ...base('note', 386), notes: [{ stamp: '2026-11-22 10:00', text: 'Keep the band minimal: easier to use, never harder.', line: '- a' }] })!.svg()
  const rows = [...svg.matchAll(/<text\b[^>]*\by="([\d.]+)"[^>]*>([^<]*)<\/text>/g)].map(m => ({ y: Number(m[1]), text: m[2]! }))
  const yOf = (re: RegExp) => rows.find(r => re.test(r.text))?.y ?? NaN
  const stampY = yOf(/ ago$/)
  const textY = yOf(/^Keep the band/)
  expect(Number.isFinite(stampY) && Number.isFinite(textY)).toBe(true)
  expect(textY).toBeGreaterThan(stampY)
  const long = Array.from({ length: 12 }, (_, i) => `word${i}`).join(' ')
  const lines = wrapTo(long, 60, 12, false, 2)
  expect(lines.length).toBe(2)
  expect(lines[1]!.endsWith('…')).toBe(true)
})
