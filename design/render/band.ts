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

// Composes the band as SVG, the way hooks/band.tsx lays it out, into design/boards/.
// usage: node --import ./design/render/reg.mjs design/render/band.ts
//
// band.tsx is JSX on the desktop's native layout, so it cannot run here. Its
// pure helpers come from hooks/band-pure.ts, the words, tones, art, icons and
// usage row from the real modules. Boards use a fixed clock (NOW).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { DEFAULT_OPTIONS } from '../../plugin/hooks/core.ts'
import { classify, compose, framed, rimSvg } from '../../plugin/hooks/art.ts'
import { COPY, copyIdOf, isReadyVerdict, view, type CopyId, type Snapshot } from '../../plugin/hooks/state.ts'
import { auraStemOf, auraTextPx, bandButtons, bandStrip, bandTextOf, bandWordsOf, narrowWords, stripCols } from '../../plugin/hooks/band-pure.ts'
import { CELL, ROW_PX, esc, fit, palette, shadowDefs, textW } from '../../plugin/hooks/svg-kit.ts'
import { tone, type StateKey } from '../../plugin/hooks/theme.ts'
import { USAGE_ROW_H, usageScene } from '../../plugin/hooks/usage.ts'
import { bandBase, bandRows } from '../../plugin/tests/fixtures/samples.ts'

type Sch = 'dark' | 'light'
const ROOT = new URL('../../', import.meta.url)
const OUT = new URL('../boards/', import.meta.url)
mkdirSync(OUT, { recursive: true })
const SURF: Record<Sch, string> = { dark: '#1c1d21', light: '#fcfcfd' }
const FONT = `'Segoe UI', 'Segoe UI Variable', system-ui, sans-serif`
const TXT = 12.5 // band.tsx measures every line at 12.5
const AURA_H = 64
const CHROME = 24 // BAND_CHROME_PX: border and vertical padding of the open band
const PAD_X = 8 // paddingX={1}: 1 px border + 8 px padding each side (menuWidthPx)
const NOW = new Date(2026, 10, 24, 16, 0).getTime()
const RESETS = new Date(2026, 10, 24, 16, 40).getTime()


// Sample snapshots, shared with the width harness (plugin/tests/fixtures/samples.ts):
// the guide's numbers, one per COPY row.
const BASE: Snapshot = bandBase(NOW)
const ROWS = bandRows(NOW)

const fileCache = new Map<string, string | null>()
function artFile(name: string): string | null {
  if (!fileCache.has(name)) {
    let t: string | null = null
    try { t = readFileSync(new URL(`plugin/art/final/${name}.svg`, ROOT), 'utf8') } catch { t = null }
    fileCache.set(name, t && t.trimStart().startsWith('<svg') ? classify(t) : null)
  }
  return fileCache.get(name) ?? null
}

// Ids inside each embedded picture get a prefix, so many pictures share one file.
let uid = 0
function scoped(svg: string, x: number, y: number) {
  const p = `b${uid++}-`
  const body = svg.replace(/^<\?xml[^>]*>/, '')
    .replace(/\bid="([^"]+)"/g, `id="${p}$1"`)
    .replace(/url\(#([^)]+)\)/g, `url(#${p}$1)`)
    .replace(/href="#([^"]+)"/g, `href="#${p}$1"`)
  return body.replace(/^(\s*<svg)\b/, `$1 x="${x}" y="${y}"`)
}

const missing = new Set<string>()
type Band = { w: number; h: number; body: string; id: string; lines: number; short: boolean }

function band(id: string, state: StateKey, snap: Snapshot, sch: Sch, W: number, usage: 80 | 95 | null = null): Band {
  const bodyCols = (W - 6) / CELL // menuWidthPx: inner = cols x 7.5 - 12, outer = inner + 18
  const inner = W - 2 - 2 * PAD_X
  const t = tone(state, sch)
  const p = palette(sch)
  const v0 = view(state, snap)
  const words = bandWordsOf(state, v0, snap, DEFAULT_OPTIONS, false)
  const cache = words.cache
  const isQuiet = v0.action?.id === 'open-save' || v0.action?.id === 'keep-warm'
  const btns = bandButtons(v0.action, isQuiet, false, false)
  const colCols = stripCols(btns.length)
  const textCols = Math.max(24, bodyCols - colCols - 9)
  const { v, verdict } = narrowWords(state, v0, words.verdict0, words.verdict, textCols, DEFAULT_OPTIONS.bandDetail)
  const lines = bandTextOf({ state, v, cacheFact: cache.fact, isRuler: false, verdict, pick: null, isPaused: false, bandDetail: DEFAULT_OPTIONS.bandDetail, hoverTip: '', textCols, bodyCols, longRun: null, keptFact: null }).restLines
  const bandRows = Math.max(2, 1 + lines.length)
  const rowH = bandRows * ROW_PX
  const uH = usage ? USAGE_ROW_H : 0
  const H = rowH + uH + CHROME
  const parts: string[] = []
  // Frame: round border in the state edge over the state background.
  parts.push(`<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="8" fill="${t.bg}" stroke="${t.edge}"/>`)
  // Aura: full band height, right edge stops at the button column less the bleed.
  const actionCols = colCols
  const bleed = Math.max(0, actionCols - 2)
  const cols = Math.max(40, bodyCols)
  const auraW = Math.max(200, Math.floor(((cols - actionCols + bleed) * CELL) / 10) * 10)
  const textPx = auraTextPx(v.word, v.sentence, lines)
  const isInRow = usage !== null
  const auraH = isInRow ? rowH : AURA_H + (bandRows - 2) * ROW_PX
  const fade = Math.max(200, Math.min(auraW - 60, Math.ceil((textPx + 220) / 40) * 40))
  const rim = rimSvg(cache.isRim ? cache.temp : null, auraW, auraH, sch, false)
  const stem = auraStemOf(state, snap)
  const art = artFile(`${stem}-still-${sch}`)
  if (!art) missing.add(`${stem}-still-${sch}`)
  const boxRight = W - 1 - PAD_X - (actionCols + 1 - bleed) * CELL
  const auraX = Math.round(boxRight - auraW)
  const auraY = isInRow ? 12 : 1
  if (art || rim) parts.push(`<g clip-path="url(#clip)">${scoped(compose(null, art ?? '', auraW, auraH, false, sch, 0, fade, rim), auraX, auraY)}</g>`)
  // Main row: text column, gap of one cell, the button column.
  const x0 = 1 + PAD_X
  const textW0 = inner - colCols * CELL - CELL
  const nText = 1 + lines.length
  const ty = 12 + (rowH - nText * ROW_PX) / 2
  const base = (r: number) => ty + r * ROW_PX + ROW_PX / 2 + TXT * 0.35
  const icon = artFile(`icon-${state}-${sch}`)
  if (!icon) missing.add(`icon-${state}-${sch}`)
  if (icon) parts.push(scoped(framed(icon, sch, false).replace(/<svg\b([^>]*)>/, (m, a) => `<svg${a.replace(/\s(width|height)="[^"]*"/g, '')} width="16" height="16">`), x0, ty + 2))
  const wordX = x0 + 16 + CELL
  const wordW = textW(v.word, TXT, true)
  const sentX = wordX + wordW + CELL
  const txt = (x: number, r: number, s: string, color: string, bold = false) =>
    `<text x="${x.toFixed(1)}" y="${base(r).toFixed(1)}" font-size="${TXT}" font-family="${FONT}"${bold ? ' font-weight="600"' : ''} fill="${color}">${esc(s)}</text>`
  parts.push(txt(wordX, 0, v.word, t.hue, true))
  parts.push(txt(sentX, 0, fit(v.sentence, x0 + textW0 - sentX, TXT), t.text))
  lines.forEach((ln, i) => {
    const color = ln.kind === 'verdict' && !isReadyVerdict(verdict) ? t.text : t.dim
    parts.push(txt(x0 + 3 * CELL, i + 1, fit(ln.text, textW0 - 3 * CELL, TXT), color))
  })
  // Buttons: the strip, colCols cells wide, at the right of the row.
  parts.push(scoped(bandStrip(btns, colCols * CELL, rowH, sch, null).svg, Number((W - 1 - PAD_X - colCols * CELL).toFixed(1)), 12))
  // Usage row under the main row, at the band's inner width.
  if (usage) {
    const ur = usageScene(inner, sch, usage, false, true, RESETS, NOW)
    parts.push(scoped(ur.svg, x0, 12 + rowH))
  }
  const defs = `${shadowDefs(p)}<defs><clipPath id="clip"><rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="7.5"/></clipPath></defs>`
  return { w: W, h: H, id, lines: lines.length, short: v.sentence === v0.sentenceShort && v0.sentence !== v0.sentenceShort, body: `${defs}${parts.join('')}` }
}

function svgDoc(w: number, h: number, sch: Sch, body: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><style>:root,svg{color-scheme:${sch}}</style><rect width="100%" height="100%" fill="${SURF[sch]}"/>${body}</svg>\n`
}
const wrap = (b: Band) => `<svg x="0" y="0" width="${b.w}" height="${b.h}" viewBox="0 0 ${b.w} ${b.h}">${b.body}</svg>`

const done: string[] = []
const report: string[] = []
const failed: string[] = []
for (const sch of ['dark', 'light'] as Sch[]) {
  const sheet: string[] = []
  let y = 16
  const entries: [string, StateKey, Snapshot, 80 | 95 | null][] = []
  for (const id of Object.keys(COPY) as CopyId[]) {
    const r = ROWS[id]
    if (!r) { failed.push(`${id}: no sample snapshot`); continue }
    const snap = { ...BASE, ...r[1] }
    const got = copyIdOf(r[0], snap)
    if (got !== id) { failed.push(`${id}: snapshot picks ${got}`); continue }
    entries.push([id, r[0], snap, null])
  }
  entries.push(['usage-80', 'unsaved', BASE, 80], ['usage-95', 'unsaved', BASE, 95])
  for (const [id, state, snap, usage] of entries) {
    const row: Band[] = []
    for (const W of [820, 575]) {
      try {
        const b = band(id, state, snap, sch, W, usage)
        // Ids are scoped per picture, but the frame's own defs repeat: nest each board.
        writeFileSync(new URL(`band-${id}-${sch}-${W}.svg`, OUT), svgDoc(W + 32, b.h + 32, sch, `<g transform="translate(16 16)">${wrap(b)}</g>`))
        done.push(`band-${id}-${sch}-${W}`)
        if (sch === 'dark') report.push(`${id} ${W}: ${b.lines + 1} lines${b.short ? ', short forms' : ''}`)
        row.push(b)
      } catch (e: any) { failed.push(`${id} ${sch} ${W}: ${e?.message ?? e}`) }
    }
    const h = Math.max(...row.map(b => b.h))
    const p = palette(sch)
    sheet.push(`<text x="16" y="${y + 12}" font-size="12" font-family="${FONT}" font-weight="600" fill="${p.t2}">${esc(id)}</text>`)
    let x = 16
    for (const b of row) { sheet.push(`<svg x="${x}" y="${y + 20}" width="${b.w}" height="${b.h}" viewBox="0 0 ${b.w} ${b.h}">${b.body.replace(/\bid="(sh|clip)"/g, `id="$1-${uid}"`).replace(/url\(#(sh|clip)\)/g, `url(#$1-${uid++})`)}</svg>`); x += b.w + 24 }
    y += 20 + h + 20
  }
  writeFileSync(new URL(`band-sheet-${sch}.svg`, OUT), svgDoc(820 + 575 + 24 + 32, y, sch, sheet.join('')))
  done.push(`band-sheet-${sch}`)
}
// Keep warm holding between pings: under Unsaved (the warm rim and the fact)
// and as Warming. Drawn after the sheets, so the boards above keep their ids.
const KEPT: [string, StateKey, Snapshot][] = [
  ['unsaved-kept-warm', 'unsaved', { ...BASE, edits: 3, uncommitted: 0, keptWarm: '3h' }],
  ['warming-between-pings', 'warming', { ...BASE, edits: 0, agentEdits: 0, cacheLeft: 30 * 60_000, keptWarm: '3h' }],
]
// Working (Shimmer C, one art for every count; band-working and
// band-working-finished come from the samples): the cooling fact, and the
// work as a fact under Unsaved and Save due (Unsaved wins).
const calmW: Partial<Snapshot> = { edits: 0, agentEdits: 0, uncommitted: 0, restoredFile: 'save.md' }
KEPT.push(
  ['working-cooling', 'working', { ...BASE, ...calmW, background: { n: 2, finished: 0 }, cacheLeft: 4 * 60_000 }],
  ['unsaved-with-work', 'unsaved', { ...BASE, edits: 3, uncommitted: 0, background: { n: 2, finished: 0 } }],
  ['save-due-with-work', 'save-due', { ...BASE, ctx: 80, background: { n: 2, finished: 0 } }],
)
for (const sch of ['dark', 'light'] as Sch[]) {
  for (const [id, state, snap] of KEPT) {
    for (const W of [820, 575]) {
      try {
        const b = band(id, state, snap, sch, W)
        writeFileSync(new URL(`band-${id}-${sch}-${W}.svg`, OUT), svgDoc(W + 32, b.h + 32, sch, `<g transform="translate(16 16)">${wrap(b)}</g>`))
        done.push(`band-${id}-${sch}-${W}`)
        if (sch === 'dark') report.push(`${id} ${W}: ${b.lines + 1} lines${b.short ? ', short forms' : ''}`)
      } catch (e: any) { failed.push(`${id} ${sch} ${W}: ${e?.message ?? e}`) }
    }
  }
}
console.log(`rendered ${done.length}`)
for (const r of report) console.log(' ', r)
if (missing.size) console.log('missing art:', [...missing].join(', '))
if (failed.length) { console.log('failed:'); for (const f of failed) console.log(' ', f) }
