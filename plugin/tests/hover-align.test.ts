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

import { DEFAULT_OPTIONS } from '../hooks/core'
import { buildChecks, doctorDoneText, runChecksPressed, doctorBusy } from '../hooks/doctor'
import { dockMenuData } from '../hooks/menu'
import { dockViewDraw, dockViewNow, isListedSave, openDockView, paneMessage, pressedNow, PRESS_MS } from '../hooks/pane'
import { exporting, exportWhich, saveLabel } from '../hooks/export'
import { S } from '../hooks/shared'
import { jevFallback, jevKeyState, PAD, PANE_TABS, paneScene, STRIP_H, tipFor } from '../hooks/pane-scenes'
import { SETUP_STEPS, setupScene, type SetupData } from '../hooks/onboard-scenes'
import SvgHit from '../hooks/svg-hit'
import { CELL, overlaySvg, palette } from '../hooks/svg-kit'
import { paneData } from './fixtures/pane-data'

// The hover box, tooltip and click region sit exactly on the control the
// picture draws, at dock body widths 587, 652 and 971 px.

const DOCK_PX = [587, 652, 971]
// paneBody: cols from the body's cells, picture width from cols.
const colsOf = (px: number) => Math.max(40, Math.floor(px / CELL) - 1)
const widthOf = (px: number) => colsOf(px) * CELL - 4


const checks = buildChecks({
  isPaused: false, folder: 'D:/w/.claude/savepoints', folderExists: true, folderLink: null,
  runLog: { path: 'C:/Users/t/.claude/savepoint/diag/abcd1234.json', state: 'ok' }, leftovers: [],
  installedVersion: '0.1.0', runningVersion: '0.1.0', stored: {},
  opts: { keepWarm: 'off', effortMode: 'off', routeMode: 'off', saveModel: 'sonnet', compactModel: 'same', appearance: 'auto', language: 'auto' },
  appScheme: 'dark',
} as any)

type Sc = { h: number; w: number; regions: { id: string; x: number; y: number; w: number; h: number }[]; vis: Record<string, { x: number; y: number; w: number; h: number }>; svg: () => string }

function pages(px: number): [string, Sc][] {
  const w = widthOf(px)
  const out: [string, Sc][] = PANE_TABS.map(t => [t, paneScene(paneData(w, t)) as any])
  out.push(['History saves', paneScene(paneData(w, 'History', { historyView: 'saves' } as any)) as any])
  out.push(['Doctor', paneScene(paneData(w, 'About', { aboutView: 'doctor', doctor: { at: 0, checks } } as any)) as any])
  for (let step = 0; step <= SETUP_STEPS; step++) {
    const sd = { ...paneData(w, 'Saving'), step, fileName: '2026-11-24-abcd1234.md', folderWhere: 'project', sessionFolder: null } as SetupData
    out.push([`Setup ${step}`, setupScene(sd) as any])
  }
  return out
}

// The picture's own size: the Svg box is rows * 20 high; a shorter viewBox
// is centred in it and every control drifts under its hover box.
function boxOf(svg: string) {
  const m = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg)
  return m ? { w: Number(m[1]), h: Number(m[2]) } : null
}

function expectAligned(name: string, sc: Sc, boxRows: number) {
  const vb = boxOf(sc.svg())
  expect(`${name}: picture ${vb?.h}`).toBe(`${name}: picture ${boxRows * 20}`)
  // One region per id: a second one takes the first's hover box (the strip's
  // Saving tab lit the page's Saving settings button).
  const dup = sc.regions.map(r => r.id).filter((id, i, a) => a.indexOf(id) !== i)
  expect(`${name} duplicates ${dup.join(',')}`).toBe(`${name} duplicates `)
  for (const r of sc.regions) {
    const v = sc.vis[r.id]
    if (!v) continue
    // The hover box (drawn by the overlay at the same scale) lies inside the
    // click region, and both share a vertical centre within 1 px.
    const isIn = v.x >= r.x - 0.5 && v.y >= r.y - 0.5 && v.x + v.w <= r.x + r.w + 0.5 && v.y + v.h <= r.y + r.h + 0.5
    expect(`${name} ${r.id} inside ${isIn}`).toBe(`${name} ${r.id} inside true`)
    // A slider stop's hover is the ring on the track; its region also takes
    // the stop's label below, so only the inside rule applies.
    if (r.id.startsWith('set:autoBankAt:')) continue
    const dy = Math.abs(v.y + v.h / 2 - (r.y + r.h / 2))
    expect(`${name} ${r.id} centre ${dy <= 1}`).toBe(`${name} ${r.id} centre true`)
  }
}

test('every page and setup step: the picture fills its box, hover boxes sit on their regions', () => {
  for (const px of DOCK_PX) for (const [name, sc] of pages(px)) expectAligned(`${px} ${name}`, sc, Math.ceil(sc.h / 20))
})

test('Export and Settle in the dock: no letterbox, so the hover sits on the control (the 10 px drift)', () => {
  for (const px of DOCK_PX) {
    for (const view of ['settle', 'export'] as const) {
      const { sc, rows } = dockViewDraw(view, colsOf(px), 'dark')
      expect(sc.h).toBe(rows * 20)
      expectAligned(`${px} ${view}`, sc as any, rows)
    }
    const { sc } = dockViewDraw('settle', colsOf(px), 'dark')
    // Show an example: the hover box is the drawn pill, centred in its region.
    const r = sc.regions.find(x => x.id === 'settle-example')!
    const v = sc.vis['settle-example']!
    expect([v.x, v.w, v.y + v.h / 2]).toEqual([r.x, r.w, r.y + r.h / 2])
  }
})

test('narrow strip: the tab hover box frames icon and label with even space', () => {
  for (const px of [587, 652]) {
    const sc = paneScene(paneData(widthOf(px), 'Saving')) as any as Sc
    const svg = sc.svg()
    const v = sc.vis['tab:Continue']!
    // The label's baseline and the icon's top inside the box.
    const lab = [...svg.matchAll(/<text x="([\d.]+)" y="([\d.]+)"[^>]*>Continue<\/text>/g)][0]!
    const baseline = Number(lab[2])
    const top = sc.regions.find(r => r.id === 'tab:Continue')!.y - 5
    const above = top + 10 - v.y
    const below = v.y + v.h - (baseline + 2)
    expect(above >= 4 && below >= 2 && Math.abs(above - below) <= 3).toBe(true)
  }
})

test('the overlay draws hover and pressed boxes at the vis rect, on a picture the same size', () => {
  const sc = paneScene(paneData(widthOf(587), 'Saving')) as any as Sc
  const v = sc.vis['tab:History']!
  const o = overlaySvg(sc.w ?? widthOf(587), sc.h, palette('dark'), sc.vis as any, 'tab:History', null, undefined, undefined, 'tab:History')
  expect(boxOf(o)!.h).toBe(boxOf(sc.svg())!.h)
  expect(o.split(`x="${v.x}" y="${v.y}" width="${v.w}" height="${v.h}"`).length - 1).toBe(2)
})

// A $ for the dock's message path: state atoms, a store, a toast list, and
// null for everything else.
function fakeHost() {
  const m = new Map<string, { value: unknown; version: number }>()
  const k = (r: any) => `${r?.plugin}/${r?.key}`
  const toasts: string[] = []
  const anyNull: any = new Proxy(function () {}, { get: () => anyNull, apply: () => Promise.resolve(null) })
  const $: any = new Proxy(
    {
      state: {
        get: async (r: any) => m.get(k(r)) ?? { value: undefined, version: 0 },
        set: async (r: any, value: unknown) => {
          const v = (m.get(k(r))?.version ?? 0) + 1
          m.set(k(r), { value, version: v })
          return { isSet: true, version: v }
        },
      },
      store: { get: async () => null, set: async () => undefined, delete: async () => undefined },
      ui: { toast: async (t: string) => void toasts.push(t), resolve: () => ({}) },
      clock: { sleep: async () => undefined },
      fs: { exists: async () => false, read: async () => null, list: async () => [], stat: async () => null, write: async () => undefined },
      env: { get: async () => '' },
    },
    { get: (t: any, p) => (p in t ? t[p] : anyNull) },
  )
  return { $, toasts }
}

test('Settle "Show an example" works on press through the click layer at 587 px', async () => {
  const { $ } = fakeHost()
  // The pressed state clears after PRESS_MS; here the clock never fires.
  $.clock.sleep = () => new Promise(() => undefined)
  await openDockView($, 'settle').catch(() => undefined)
  const cols = colsOf(587)
  const { sc, rows, innerCols } = dockViewDraw('settle', cols, 'dark')
  // The click layer, with a surface that records what it posts.
  const posts: any[] = []
  let pointer: ((ev: any) => void) | null = null
  const surface: any = { state: undefined, elements: { Box: () => null }, onPointer: (fn: any) => (pointer = fn), onKey: () => undefined, post: (m: any) => posts.push(m), setState: () => undefined }
  SvgHit({ id: 'pane-all', regions: sc.regions, cellPx: CELL, rowPx: 20, cols: innerCols, rows } as any, surface)
  const r = sc.regions.find(x => x.id === 'settle-example')!
  pointer!({ type: 'down', x: Math.floor((r.x + r.w / 2) / CELL), y: Math.floor((r.y + r.h / 2) / 20) })
  expect(posts.filter(p => p.press)).toEqual([{ id: 'pane-all', press: 'settle-example' }])
  await paneMessage($, posts.find(p => p.press))
  const md = dockMenuData('settle', innerCols * CELL - 4, 'dark')
  expect(md.settle?.isExample).toBe(true)
  expect(dockViewDraw('settle', cols, 'dark').sc.svg()).toContain('Example')
  // The press drew a pressed state.
  expect(pressedNow()).toBe('settle-example')
  expect(pressedNow(Date.now() + PRESS_MS + 1)).toBe(null)
  await paneMessage($, { id: 'pane-all', press: 'back' })
})

test('Doctor Run checks: Checking… while it runs, then a toast with the count and time', async () => {
  const { $, toasts } = fakeHost()
  const at = Date.UTC(2026, 10, 24, 12, 5)
  expect(doctorDoneText({ at, checks })).toMatch(/^Checks done: \d+ of \d+ healthy · \d\d:\d\d$/)
  const busy = paneScene(paneData(widthOf(652), 'About', { aboutView: 'doctor', doctor: { at, checks }, doctorBusy: true } as any)).svg()
  expect(busy).toContain('Checking…')
  let seen = false
  $.clock.sleep = async () => {
    seen = doctorBusy()
  }
  const run = await runChecksPressed($, '0.1.0', 'D:/w/.claude/savepoints')
  expect(seen).toBe(true)
  expect(doctorBusy()).toBe(false)
  expect(run).not.toBe(null)
  expect(toasts.some(t => t.startsWith('Checks done: '))).toBe(true)
})

test('Jev key tile: Key set or No key, never any part of the key', () => {
  expect(jevKeyState('option')).toBe('Key set')
  expect(jevKeyState(null)).toBe('No key')
  expect(jevFallback()).toContain('Haiku decides')
  expect(jevFallback()).not.toContain('/plugin')
  const svg = paneScene(paneData(widthOf(652), 'Judge', { jevKeyFrom: 'option', opts: { ...DEFAULT_OPTIONS, judge: 'jev', effortMode: 'auto' } as any } as any)).svg()
  expect(svg).toContain('Key set')
  expect(svg).not.toContain('••••')
})

test('setup: Language step names Language once; Done has no tile alone on a row', () => {
  for (const px of DOCK_PX) {
    const w = widthOf(px)
    const sd = (step: number) => ({ ...paneData(w, 'Saving'), step, fileName: 'x.md', folderWhere: 'project', sessionFolder: null }) as SetupData
    const lang = setupScene(sd(0)).svg()
    expect((lang.match(/>Language<\/text>/g) ?? []).length).toBe(2) // the stepper label and the hero
    const done = setupScene(sd(SETUP_STEPS))
    const tiles = done.regions.filter(r => r.id.startsWith('ob-edit:'))
    const rowsY = new Map<number, number[]>()
    for (const t of tiles) rowsY.set(t.y, [...(rowsY.get(t.y) ?? []), t.w])
    const full = w - 32
    for (const [, ws] of rowsY) expect(ws.length === 2 || Math.abs(ws[0]! - full) <= 1).toBe(true)
  }
})

test('History: Share or settle sits under the switch; Saving at 971 px gives Save point the full row', () => {
  for (const px of DOCK_PX) {
    const sc = paneScene(paneData(widthOf(px), 'History', { historyView: 'saves' } as any))
    const share = sc.regions.find(r => r.id === 'dock:export')!
    const sw = sc.regions.filter(r => r.id.startsWith('history:'))
    const others = sc.regions.filter(r => !r.id.startsWith('history:') && !r.id.startsWith('tab:') && !r.id.startsWith('dock:') && r.y > Math.max(...sw.map(x => x.y)))
    expect(others.every(r => r.y > share.y)).toBe(true)
    expect(share.y + share.h).toBeLessThan(sc.h - 20)
  }
  const sc = paneScene(paneData(widthOf(971), 'Saving'))
  const slider = sc.regions.filter(r => r.id.startsWith('set:autoBankAt:'))
  const when = sc.regions.filter(r => r.id.startsWith('set:bankMode:'))
  expect(Math.min(...slider.map(r => r.y))).toBeGreaterThan(Math.max(...when.map(r => r.y + r.h)))
})

test('narrow strip: every tab hover box, focus ring included, lies inside the strip tile with even margins (520-760 px)', () => {
  for (let px = 520; px <= 760; px += 4) {
    const w = widthOf(px)
    for (const tab of PANE_TABS) {
      const sc = paneScene(paneData(w, tab)) as any as Sc
      const tabs = PANE_TABS.map(n => sc.vis[`tab:${n}`]).filter(Boolean) as any[]
      // The strip tile: x PAD to w - PAD, STRIP_H tall from its top.
      const tileTop = sc.regions.find(r => r.id === `tab:${PANE_TABS[0]}`)!.y - 22
      const L = PAD
      const R = w - PAD
      const B = tileTop + STRIP_H
      for (const v of tabs) {
        // The focus ring draws 2 px outside the hover box.
        const isIn = v.x - 2 >= L + 1 && v.x + v.w + 2 <= R - 1 && v.y - 2 >= tileTop + 1 && v.y + v.h + 2 <= B - 1
        expect(`${px} ${tab} ${v.x},${v.w} inside ${isIn}`).toBe(`${px} ${tab} ${v.x},${v.w} inside true`)
      }
      const first = tabs[0]!
      const last = tabs[tabs.length - 1]!
      const left = first.x - L
      const right = R - (last.x + last.w)
      const bottom = B - (last.y + last.h)
      expect(`${px} margins ${Math.abs(left - right) <= 1 && Math.abs(bottom - left) <= 1}`).toBe(`${px} margins true`)
    }
  }
})

test('History > Saves: Share on a row opens the dock Export view for that save, named in the header', async () => {
  const { $ } = fakeHost()
  $.clock.sleep = () => new Promise(() => undefined)
  $.ui.open = async () => ({ isOpen: true })
  const old = 'D:/w/.claude/savepoints/2026-11-20-aaaa1111.md'
  const latest = 'D:/w/.claude/savepoints/2026-11-23-bbbb2222.md'
  const body = (title: string, at: string) => `---\ntitle: "${title}"\ncreated: ${at}\nmodified: ${at}\n---\n# ${title}\n> **Now:** next step\n\n## Intent\n- the goal\n`
  const files: Record<string, string> = { [old]: body('Trip to Lisbon', '2026-11-20T09:15:00Z'), [latest]: body('Newest work', '2026-11-23T12:50:00Z') }
  $.fs.read = async (p: string) => files[p.replace(/\\/g, '/')] ?? null
  $.fs.exists = async (p: string) => p.replace(/\\/g, '/') in files
  // The saves list the row comes from.
  const row = { path: old, name: '2026-11-20-aaaa1111.md', title: 'Trip to Lisbon', bytes: 400, mtime: Date.UTC(2026, 10, 20, 9, 15), tags: [] }
  ;(S as any).paneSaves = { ...(S as any).paneSaves, rows: [row], saves: [row], folder: 'D:/w/.claude/savepoints', folders: { session: 'D:/w/.claude/savepoints' } }
  const sc = paneScene(paneData(widthOf(652), 'History', { historyView: 'saves', saves: [row], savesCount: 1 } as any)) as any as Sc
  const r = sc.regions.find(x => x.id === `share:${old}`)
  expect(r).toBeDefined()
  expect(tipFor(`share:${old}`)).toBe('Share a copy of this save')
  // Through the click layer.
  const posts: any[] = []
  let pointer: ((ev: any) => void) | null = null
  const surface: any = { state: undefined, elements: { Box: () => null }, onPointer: (fn: any) => (pointer = fn), onKey: () => undefined, post: (m: any) => posts.push(m), setState: () => undefined }
  const cols = colsOf(652)
  SvgHit({ id: 'pane-all', regions: sc.regions, cellPx: CELL, rowPx: 20, cols, rows: Math.ceil(sc.h / 20) } as any, surface)
  pointer!({ type: 'down', x: Math.floor((r!.x + r!.w / 2) / CELL), y: Math.floor((r!.y + r!.h / 2) / 20) })
  const press = posts.find(p => p.press)
  expect(press).toEqual({ id: 'pane-all', press: `share:${old}` })
  expect(isListedSave(old)).toBe(true)
  await paneMessage($, press)
  expect(dockViewNow()).toBe('export')
  expect(exporting.savePath).toBe(old)
  const md = dockMenuData('export', (cols - 4) * CELL - 4, 'dark')
  expect(md.exportView?.which).toBe('Trip to Lisbon (2026-11-20 09:15)')
  expect(md.exportView?.title).toBe('Trip to Lisbon')
  expect(dockViewDraw('export', cols, 'dark').sc.svg()).toContain('Sharing Trip to Lisbon (2026-11-20 09:15)')
  await paneMessage($, { id: 'pane-all', press: 'back' })
  // The latest save: no label.
  exporting.latestPath = old
  expect(exportWhich()).toBe(null)
})

test('saveLabel: title and time from the save, else the file name', () => {
  expect(saveLabel('---\nmodified: 2026-11-23T23:30:36Z\n---\n# Plan\n', 'x/a.md')).toBe('Plan (2026-11-23 23:30)')
  expect(saveLabel('# Plan\n', 'D:\\s\\b.md')).toBe('Plan')
  expect(saveLabel('no heading', 'D:\\s\\b.md')).toBe('b')
})

// The active tab's pill and the hover box are one rect: hovering the active
// tab draws no second box, and an inactive tab's hover sits where its pill
// would be. Strip at 520-760 px, rail at 1000 px.
function pillOf(svg: string, v: { x: number; y: number; w: number; h: number; r: number }) {
  return svg.includes(`<rect x="${v.x}" y="${v.y}" width="${v.w}" height="${v.h}" rx="${v.r}" fill=`)
}

test('every tab: the hover rect equals the active-pill rect (strip 520-760 px, rail 1000 px)', () => {
  const widths = [...Array.from({ length: 61 }, (_, i) => 520 + i * 4), 1000]
  for (const px of widths) {
    const w = widthOf(px)
    // One scene per tab at this width, reused as the "other" side below.
    const scenes = new Map(PANE_TABS.map(t => [t, paneScene(paneData(w, t)) as any as Sc & { vis: Record<string, any> }]))
    for (const tab of PANE_TABS) {
      const sc = scenes.get(tab)!
      const v = sc.vis[`tab:${tab}`]
      // A narrow strip leaves the brand tabs out (About leads to them).
      if (!v) { expect(tab === 'Lyt' || tab === 'YounndAI').toBe(true); continue }
      expect(`${px} ${tab} pill ${pillOf(sc.svg(), v)}`).toBe(`${px} ${tab} pill true`)
      // Every other tab's hover rect is the rect its own pill takes when active.
      for (const other of PANE_TABS) {
        if (other === tab) continue
        const vo = scenes.get(other)!.vis[`tab:${other}`]
        if (!vo) continue
        expect(`${px} ${other} hover ${JSON.stringify(sc.vis[`tab:${other}`])}`).toBe(`${px} ${other} hover ${JSON.stringify(vo)}`)
      }
    }
  }
})
