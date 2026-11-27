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

// The Lyt and YounndAI pages of the settings dock. Each brand's look stays
// inside its own panels (ground, edge, accent, spaced mono eyebrows, pills);
// the dock around them keeps savepoint's tokens. The marks and icons are the
// brands' own files in assets/brand/, read at runtime (pane data `brand`),
// never embedded here. Brand names, commands and URLs stay literal; every
// other word is a key.

import { t } from './i18n/index'
import { esc, nestSvg, textW } from './svg-kit'
import { around, FONT, MARK, MONO, tile, wrapText, type Frame, type Item, type PaneData, type Tile } from './pane-scenes'

// Every web page these pages open, by press id. Nothing else opens from them.
export const BRAND_LINKS: Record<string, string> = {
  'link:lyt-get': 'https://linkyourthink.com/#get-lyt',
  'link:lyt-how': 'https://linkyourthink.com/how-it-works',
  'link:lyt-uc-brief': 'https://linkyourthink.com/use-cases/brief-your-agent',
  'link:lyt-uc-decision': 'https://linkyourthink.com/use-cases/decision-log',
  'link:lyt-uc-research': 'https://linkyourthink.com/use-cases/revisit-research',
  'link:lyt-uc-adopt': 'https://linkyourthink.com/use-cases/adopt-existing-markdown',
  'link:lyt-uc-rebuild': 'https://linkyourthink.com/use-cases/rebuild-on-a-new-machine',
  'link:lyt-quickstart': 'https://linkyourthink.com/guides/quickstart',
  'link:lyt-use-cases': 'https://linkyourthink.com/use-cases',
  'link:lyt-github': 'https://github.com/YounndAI/lyt',
  'link:lyt-npm': 'https://www.npmjs.com/package/@younndai/lyt',
  'link:yon': 'https://github.com/YounndAI/yon',
  'link:sponsor': 'https://github.com/sponsors/YounndAI',
  'link:younndai': 'https://younndai.com',
  'link:yai-github': 'https://github.com/YounndAI',
}

const LYT_INSTALL = 'npm install -g @younndai/lyt'
const LYT_INIT = 'lyt init --auto --json'
// The text each Copy puts on the clipboard, in the shown language.
export function brandCopyText(id: string): string | null {
  if (id === 'brand-copy:lyt-install') return LYT_INSTALL
  if (id === 'brand-copy:lyt-cmd') return LYT_INIT
  if (id === 'brand-copy:lyt-prompt') return lytPrompt().join('\n\n')
  return null
}
const lytPrompt = () => [t('settings.lyt.ask1'), t('settings.lyt.ask2', { cmd: LYT_INIT }), t('settings.lyt.ask3')]

// The brand files the pages draw, by name; the loader adds -ondark or
// -onlight for the marked ones.
export const BRAND_FILES: { name: string; file: string; isSchemed: boolean }[] = [
  ...['lyt-icon', 'younndai-icon', 'younndai-logo-wide', 'yon-icon', 'savepoint-icon', 'allemaar-icon'].map(name => ({ name, file: name, isSchemed: true })),
  ...['bs-circle-1', 'bs-splash-1'].map(name => ({ name, file: `marks/${name}`, isSchemed: false })),
  ...['vault', 'mesh', 'pod', 'list', 'search', 'box', 'hard-drive'].map(n => ({ name: `yai-${n}`, file: `icons/yai-${n}`, isSchemed: false })),
]

type Sch = 'dark' | 'light'
const sch = (f: Frame): Sch => (f.d.scheme === 'dark' ? 'dark' : 'light')
const art = (f: Frame, name: string) => f.d.brand?.[name]

// Brand tokens (the brands' own design tokens): ground, edge, text, accent.
// Lyt green hue 147, YounndAI violet hue 285.
type BrandTok = { ground: string; surf: string; edge: string; ghost: string; text: string; dim: string; cap: string; field: string; acc: string; onAcc: string; ink: string }
function bt(f: Frame, brand: 'lyt' | 'younndai'): BrandTok {
  const lyt = brand === 'lyt'
  return sch(f) === 'dark'
    ? { ground: '#020304', surf: '#0b0d10', edge: lyt ? '#303336' : '#23272c', ghost: '#3a3f45', text: '#f6f9fb', dim: '#b4b9be', cap: '#9a9b9d', field: '#0b0e0f', acc: lyt ? '#3ca851' : '#8b76f0', onAcc: '#ffffff', ink: '#6f7479' }
    : { ground: '#f6f9fb', surf: '#f8f9fb', edge: lyt ? '#d3d8dc' : '#dde1e5', ghost: '#c4c9ce', text: '#141618', dim: '#535658', cap: '#707273', field: '#eff2f5', acc: lyt ? '#0b8932' : '#6650d6', onAcc: '#ffffff', ink: '#575c62' }
}

// A brand file nested at (x, y); nothing when the file was not found.
function mark(f: Frame, name: string, x: number, y: number, w: number, h: number, o: { fill?: string; color?: string; opacity?: number } = {}) {
  const s = nestSvg(art(f, name), x, y, w, h, o.fill)
  if (!s) return
  f.add(o.color || o.opacity !== undefined ? `<g${o.color ? ` color="${o.color}"` : ''}${o.opacity !== undefined ? ` opacity="${o.opacity}"` : ''}>${s}</g>` : s)
}

// Spaced mono eyebrow, as the brand sites draw it.
function eyebrow(f: Frame, x: number, y: number, s: string, fill: string, sz = 10, anchor: 'start' | 'middle' = 'start') {
  f.add(`<text x="${x}" y="${y}" text-anchor="${anchor}" font-family="${MONO}" font-size="${sz}" font-weight="500" fill="${fill}" letter-spacing="${(sz * 0.32).toFixed(1)}">${esc(s.toUpperCase())}</text>`)
}

let clipN = 0
// A brand panel: ground, edge, and an optional brush mark clipped inside.
function panel(f: Frame, brand: 'lyt' | 'younndai', x: number, y: number, w: number, h: number, brush?: { x: number; y: number; s: number; o: number }) {
  const b = bt(f, brand)
  f.s.cards.push({ x, y, w, h })
  f.rect(x, y, w, h, 12, brand === 'lyt' ? b.ground : b.surf)
  if (brush) {
    const id = `sp-bp${++clipN}`
    f.add(`<clipPath id="${id}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12"></rect></clipPath><g clip-path="url(#${id})">`)
    mark(f, 'bs-circle-1', brush.x, brush.y, brush.s, brush.s, { color: brand === 'lyt' ? b.acc : b.ink, opacity: brush.o })
    f.add('</g>')
  }
  f.rect(x, y, w, h, 12, 'none', b.edge)
  return b
}

// The site pill: solid accent with an arrow, or a quiet outline.
const pillW = (label: string, arrow: boolean) => Math.ceil(textW(label, 12, true) + 30 + (arrow ? 16 : 0))
function pill(f: Frame, b: BrandTok, id: string, x: number, y: number, label: string, solid: boolean, arrow: boolean) {
  const shown = f.d.flash?.id === id ? f.d.flash.label : label
  const w = pillW(shown, arrow)
  if (solid) f.rect(x, y, w, 28, 14, b.acc)
  else f.rect(x, y, w, 28, 14, 'none', b.edge)
  const c = solid ? b.onAcc : b.text
  f.add(`<text x="${x + 14}" y="${y + 18}" font-family="${FONT}" font-size="12" font-weight="600" fill="${c}">${esc(shown)}</text>`)
  if (arrow) f.add(`<path d="M${x + w - 24} ${y + 14}h8m-3-3.5 3.5 3.5-3.5 3.5" fill="none" stroke="${c}" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"></path>`)
  f.hit(id, x, y, w, 28, { x, y, w, h: 28, r: 14 })
  return w
}
const arrowUR = (x: number, y: number, c: string, s = 12) => `<path d="M${x} ${y + s}L${x + s} ${y}M${x + s * 0.3} ${y}H${x + s}V${y + s * 0.7}" fill="none" stroke="${c}" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"></path>`

// A sentence with one part in the accent: the slot marks where it goes, so
// the words keep the language's order. Wrapped as one run.
type Accent = 'lyt' | 'yai'
function accentParts(k: Accent): [string, string, string] {
  const [pre, post] = k === 'lyt' ? around(t('settings.lyt.head', { rest: MARK })) : around(t('settings.yai.head', { build: MARK }))
  return [pre, k === 'lyt' ? t('settings.lyt.headRest') : t('settings.yai.build'), post]
}
function accentLines(f: Frame, x: number, y: number, k: Accent, sz: number, lh: number, width: number, fill: string, acc: string) {
  const [pre, mid, post] = accentParts(k)
  const full = pre + mid + post
  const lines = wrapText(full, sz, width, true)
  const a0 = pre.length
  const a1 = a0 + mid.length
  let pos = 0
  lines.forEach((ln, i) => {
    const start = Math.max(pos, full.indexOf(ln, pos))
    pos = start + ln.length
    const seg = (from: number, to: number) => ln.slice(Math.max(0, from - start), Math.max(0, Math.min(ln.length, to - start)))
    f.add(`<text x="${x}" y="${y + i * lh}" font-family="${FONT}" font-size="${sz}" font-weight="650" fill="${fill}" xml:space="preserve">${esc(seg(0, a0))}<tspan fill="${acc}">${esc(seg(a0, a1))}</tspan>${esc(seg(a1, full.length))}</text>`)
  })
  return lines.length
}
const accentCount = (k: Accent, sz: number, width: number) => wrapText(accentParts(k).join(''), sz, width, true).length

// ---------------------------------------------------------------- Lyt

function lytHero(): Tile {
  const geo = (w: number) => {
    const tw = w >= 600 ? Math.min(460, w - 56) : w - 48
    return { tw, hn: accentCount('lyt', 20, tw), sl: wrapText(t('settings.lyt.body'), 12.5, tw) }
  }
  return tile([1, 2, 3], (_f, w) => { const g = geo(w); return 24 + 44 + 22 + 16 + g.hn * 26 + 6 + g.sl.length * 18 + 18 + 28 + 24 }, (f, x, y, w, h) => {
    const g = geo(w)
    const s = Math.min(h * 1.3, 320)
    const b = panel(f, 'lyt', x, y, w, h, { x: x + w - s * 0.8, y: y + (h - s) / 2, s, o: f.d.scheme === 'dark' ? 0.08 : 0.05 })
    mark(f, 'lyt-icon', x + 24, y + 24, 44, 44)
    let cy = y + 24 + 44 + 22
    eyebrow(f, x + 24, cy, 'Link Your Think™', b.acc)
    cy += 16
    accentLines(f, x + 24, cy + 20, 'lyt', 20, 26, g.tw, b.text, b.acc)
    cy += g.hn * 26 + 6
    g.sl.forEach((ln, i) => f.add(`<text x="${x + 24}" y="${cy + 14 + i * 18}" font-family="${FONT}" font-size="12.5" fill="${b.dim}">${esc(ln)}</text>`))
    cy += g.sl.length * 18 + 18
    const px = x + 24 + pill(f, b, 'link:lyt-get', x + 24, cy, t('settings.lyt.get'), true, true) + 8
    pill(f, b, 'link:lyt-how', px, cy, t('settings.lyt.how'), false, false)
  })
}

// Lyt copy control: accent border at 40 %, fill at 10 %, rounded-md.
const copyW = (label: string) => Math.ceil(textW(label, 12, false) + 40)
function copyBtn(f: Frame, b: BrandTok, id: string, xr: number, y: number, label: string) {
  const shown = f.d.flash?.id === id ? f.d.flash.label : label
  const cw = copyW(shown)
  const cx = xr - cw
  f.rect(cx, y, cw, 28, 6, b.acc, undefined, 1, 'fill-opacity="0.1"')
  f.rect(cx, y, cw, 28, 6, 'none', b.acc, 1, 'stroke-opacity="0.4"')
  f.icon('copy', cx + 10, y + 7, 14, b.text)
  f.add(`<text x="${cx + 30}" y="${y + 18}" font-family="${FONT}" font-size="12" font-weight="500" fill="${b.text}">${esc(shown)}</text>`)
  f.hit(id, cx, y, cw, 28, { x: cx, y, w: cw, h: 28, r: 6 })
  return cw
}

type Code = { t: string; dim?: boolean; acc?: boolean }
// A Lyt card: eyebrow, a mono block, an action at the top right, a foot line.
function codeCard(eb: string, code: Code[], act: { id: string; label: string; icon: string; isCopy?: boolean } | null, foot: string | null): Tile {
  const actW = (f: Frame) => (!act ? 0 : (act.isCopy ? copyW(f.d.flash?.id === act.id ? f.d.flash.label : act.label) : f.btnW(act.label, act.icon)) + 12)
  const geo = (f: Frame, w: number) => ({ fl: foot ? wrapText(foot, 11.5, w - 40) : [], boxH: 14 + code.length * 18 + 4, eb: capsLines(eb, w - 40 - actW(f)) })
  return tile([1, 2, 3], (f, w) => { const g = geo(f, w); return 20 + 12 + 14 + (g.eb.length - 1) * 16 + g.boxH + (g.fl.length ? 12 + g.fl.length * 16 : 0) + 18 }, (f, x, y, w, h) => {
    const g = geo(f, w)
    const b = panel(f, 'lyt', x, y, w, h)
    if (act?.isCopy) copyBtn(f, b, act.id, x + w - 20, y + 12, act.label)
    else if (act) f.button(act.id, x + w - 20 - f.btnW(act.label, act.icon), y + 12, act.label, 'normal', act.icon)
    g.eb.forEach((ln, i) => eyebrow(f, x + 20, y + 30 + i * 16, ln, b.cap))
    const by = y + 46 + (g.eb.length - 1) * 16
    f.rect(x + 20, by, w - 40, g.boxH, 8, b.field, b.edge)
    code.forEach((c, i) => {
      if (c.t.startsWith('$ ')) f.add(`<text x="${x + 34}" y="${by + 22 + i * 18}" font-family="${MONO}" font-size="11.5" fill="${b.text}"><tspan fill="${b.acc}">$</tspan> ${esc(c.t.slice(2))}</text>`)
      else f.text(x + 34, by + 22 + i * 18, c.t, 11.5, 400, c.acc ? b.acc : c.dim ? b.cap : b.text, 'start', w - 68, true)
    })
    g.fl.forEach((ln, i) => f.add(`<text x="${x + 20}" y="${by + g.boxH + 22 + i * 16}" font-family="${FONT}" font-size="11.5" fill="${b.dim}">${esc(ln)}</text>`))
  })
}
// An eyebrow in lines that fit its room: a long translation wraps, never
// cut and never under a button.
function capsLines(s: string, room: number, sz = 10) {
  const n = Math.max(4, Math.floor(room / (sz * 0.6 + sz * 0.32)))
  const out: string[] = []
  let cur = ''
  for (const w of s.split(' ')) {
    const next = cur ? `${cur} ${w}` : w
    if ([...next].length <= n || !cur) cur = next
    else {
      out.push(cur)
      cur = w
    }
  }
  if (cur) out.push(cur)
  return out
}

type Card = { icon: string; title: string; line: string; id?: string }
const LINE_H = 17
function cardGeo(cards: Card[], w: number, cols: number) {
  const gap = 12
  // A short last row stretches to the full width, so the grid has no hole.
  const cwOf = (i: number) => {
    const r = Math.floor(i / cols)
    const n = Math.min(cols, cards.length - r * cols)
    return (w - gap * (n - 1)) / n
  }
  const hs = cards.map((c, i) => 20 + 26 + 14 + wrapText(c.title, 14, cwOf(i) - 40, true).length * 19 + 4 + wrapText(c.line, 12, cwOf(i) - 40).length * LINE_H + 20)
  const rows: number[] = []
  hs.forEach((h, i) => {
    const r = Math.floor(i / cols)
    rows[r] = Math.max(rows[r] ?? 0, h)
  })
  return { gap, cwOf, rows, h: rows.reduce((a, r) => a + r, 0) + gap * (rows.length - 1) }
}
function cards(f: Frame, b: BrandTok, x: number, y: number, w: number, list: Card[], cols: number, topLine: boolean) {
  const g = cardGeo(list, w, cols)
  let ry = y
  g.rows.forEach((rh, r) => {
    let cx = x
    list.slice(r * cols, r * cols + cols).forEach((c, j) => {
      const cw = g.cwOf(r * cols + j)
      f.rect(cx, ry, cw, rh, topLine ? 12 : 16, b.ground, b.edge)
      if (topLine) f.add(`<rect x="${cx + 20}" y="${ry}" width="${Math.max(0, cw - 40)}" height="2" fill="${b.text}" opacity="0.2"></rect>`)
      mark(f, `yai-${c.icon}`, cx + 20, ry + 20, 26, 26, { fill: b.acc })
      if (c.id) {
        f.add(arrowUR(cx + cw - 30, ry + 22, b.cap))
        f.hit(c.id, cx, ry, cw, rh, { x: cx, y: ry, w: cw, h: rh, r: 12 })
      }
      let ty = ry + 20 + 26 + 14 + 14
      const tl = wrapText(c.title, 14, cw - 40, true)
      tl.forEach((ln, i) => f.add(`<text x="${cx + 20}" y="${ty + i * 19}" font-family="${FONT}" font-size="14" font-weight="650" fill="${b.text}">${esc(ln)}</text>`))
      ty += (tl.length - 1) * 19 + 4 + 17
      wrapText(c.line, 12, cw - 40).forEach((ln, i) => f.add(`<text x="${cx + 20}" y="${ty + i * LINE_H}" font-family="${FONT}" font-size="12" fill="${b.dim}">${esc(ln)}</text>`))
      cx += cw + g.gap
    })
    ry += rh + g.gap
  })
  return g.h
}
const introH = (title: string, w: number) => 38 + (wrapText(title, 17, w, true).length - 1) * 23 + 20
function intro(f: Frame, b: BrandTok, x: number, y: number, eb: string, title: string, w: number) {
  eyebrow(f, x, y + 10, eb, b.acc)
  wrapText(title, 17, w, true).forEach((ln, i) => f.add(`<text x="${x}" y="${y + 38 + i * 23}" font-family="${FONT}" font-size="17" font-weight="650" fill="${b.text}">${esc(ln)}</text>`))
  return introH(title, w)
}
const lytCols = (w: number) => (w >= 600 ? 3 : w >= 380 ? 2 : 1)
function lytSection(eb: string, title: string, list: () => Card[], topLine: boolean): Tile {
  return tile([1, 2, 3], (_f, w) => 24 + introH(title, w - 48) + cardGeo(list(), w - 48, lytCols(w)).h + 24, (f, x, y, w, h) => {
    const b = panel(f, 'lyt', x, y, w, h)
    const ih = intro(f, b, x + 24, y + 24, eb, title, w - 48)
    cards(f, b, x + 24, y + 24 + ih, w - 48, list(), lytCols(w), topLine)
  })
}

// Ask your agent: eyebrow and chip, the prompt box with Copy prompt, then the
// command underneath with its own Copy.
function lytAsk(): Tile {
  const geo = (w: number) => {
    const pl: string[] = []
    lytPrompt().forEach((p, i) => {
      if (i) pl.push('')
      pl.push(...wrapText(p, 12.5, w - 48 - 32))
    })
    return { pl, boxH: 16 + pl.length * 19 + 8 + 28 + 16 }
  }
  return tile([1, 2, 3], (_f, w) => { const g = geo(w); return 24 + 24 + 14 + g.boxH + 18 + 1 + 16 + 14 + 10 + 40 + 24 }, (f, x, y, w, h) => {
    const g = geo(w)
    const b = panel(f, 'lyt', x, y, w, h)
    const chip = t('settings.lyt.askChip')
    const chw = Math.ceil([...chip].length * (10.5 * 0.6 + 10.5 * 0.18) + 22)
    eyebrow(f, x + 24, y + 34, t('settings.lyt.askEyebrow'), b.acc)
    f.rect(x + w - 24 - chw, y + 20, chw, 20, 10, 'none', b.acc, 1, 'stroke-opacity="0.3"')
    f.add(`<text x="${x + w - 24 - chw + 11}" y="${y + 34}" font-family="${MONO}" font-size="10.5" letter-spacing="1.9" fill="${b.acc}" opacity="0.85">${esc(chip.toUpperCase())}</text>`)
    const by = y + 24 + 24 + 14
    f.rect(x + 24, by, w - 48, g.boxH, 10, b.acc, undefined, 1, 'fill-opacity="0.05"')
    f.rect(x + 24, by, w - 48, g.boxH, 10, 'none', b.acc, 1, 'stroke-opacity="0.3"')
    g.pl.forEach((ln, i) => {
      if (ln) f.add(`<text x="${x + 40}" y="${by + 28 + i * 19}" font-family="${FONT}" font-size="12.5" fill="${b.text}">${esc(ln)}</text>`)
    })
    const cy = by + 16 + g.pl.length * 19 + 8
    const cl = t('settings.lyt.copyPrompt')
    copyBtn(f, b, 'brand-copy:lyt-prompt', x + 40 + copyW(f.d.flash?.id === 'brand-copy:lyt-prompt' ? f.d.flash.label : cl), cy, cl)
    const uy = by + g.boxH + 18
    f.line(x + 24, uy + 0.5, x + w - 24, uy + 0.5, b.edge)
    f.add(`<text x="${x + 24}" y="${uy + 26}" font-family="${MONO}" font-size="10.5" letter-spacing="1.9" fill="${b.cap}">${esc(t('settings.lyt.under').toUpperCase())}</text>`)
    const ky = uy + 40
    f.rect(x + 24, ky, w - 48, 40, 8, b.field, b.edge)
    f.add(`<text x="${x + 40}" y="${ky + 24.5}" font-family="${MONO}" font-size="12" fill="${b.text}"><tspan fill="${b.acc}" fill-opacity="0.7">$</tspan>  ${esc(LYT_INIT)}</text>`)
    copyBtn(f, b, 'brand-copy:lyt-cmd', x + w - 30, ky + 6, t('settings.lyt.copy'))
  })
}

// Link chips: border, mono label, arrow up-right.
function lytLinks(): Tile {
  const links = () => [
    { id: 'link:lyt-quickstart', label: t('settings.lyt.quickstart') },
    { id: 'link:lyt-use-cases', label: t('settings.lyt.useEyebrow') },
    { id: 'link:lyt-github', label: 'GitHub' },
    { id: 'link:lyt-npm', label: 'npm' },
  ]
  const chipW = (l: string) => Math.ceil(textW(l, 12) * 1.08 + 24 + 18)
  const rows = (w: number) => {
    let n = 1
    let cx = 0
    for (const l of links()) {
      const cw = chipW(l.label)
      if (cx && cx + cw > w) {
        n++
        cx = 0
      }
      cx += cw + 8
    }
    return n
  }
  return tile([1, 2, 3], (_f, w) => 24 + 14 + 16 + rows(w - 48) * 38 + 16, (f, x, y, w, h) => {
    const b = panel(f, 'lyt', x, y, w, h)
    eyebrow(f, x + 24, y + 34, 'linkyourthink.com', b.cap)
    let cx = x + 24
    let cy = y + 24 + 14 + 16
    for (const l of links()) {
      const shown = f.d.flash?.id === l.id ? f.d.flash.label : l.label
      const cw = chipW(shown)
      if (cx > x + 24 && cx + cw > x + w - 24) {
        cx = x + 24
        cy += 38
      }
      f.rect(cx, cy, cw, 30, 6, 'none', b.edge)
      f.add(`<text x="${cx + 12}" y="${cy + 19.5}" font-family="${FONT}" font-size="12" fill="${b.text}">${esc(shown)}</text>`)
      f.add(arrowUR(cx + cw - 22, cy + 10, b.cap, 9))
      f.hit(l.id, cx, cy, cw, 30, { x: cx, y: cy, w: cw, h: 30, r: 6 })
      cx += cw + 8
    }
  })
}

// The latest save's frontmatter, as Lyt reads it (protocol.ts field order).
function noteLines(d: PaneData): Code[] {
  const s0 = d.saves[0]
  const q = (v: string) => JSON.stringify(v)
  return [
    { t: '---', dim: true },
    { t: `title: ${q(s0 ? s0.title : t('settings.lyt.noteNone'))}` },
    { t: `tags: [${(s0?.tags ?? []).map(q).join(', ')}]` },
    { t: 'topic: "savepoint session"' },
    { t: 'mesh-visibility: local', acc: true },
    { t: '---', dim: true },
  ]
}

export function pageLyt(d: PaneData): Item[] {
  clipN = 0
  const s0 = d.saves[0]
  return [
    lytHero(),
    codeCard(t('settings.lyt.noteEyebrow'), noteLines(d), s0 ? { id: `open:${s0.path}`, label: t('settings.sess.openSave'), icon: 'open' } : null, t('settings.lyt.noteLocal')),
    lytSection(t('settings.lyt.whatEyebrow'), t('settings.lyt.whatTitle'), () => [
      { icon: 'vault', title: t('settings.lyt.vault'), line: t('settings.lyt.vaultLine') },
      { icon: 'mesh', title: t('settings.lyt.mesh'), line: t('settings.lyt.meshLine') },
      { icon: 'pod', title: t('settings.lyt.pod'), line: t('settings.lyt.podLine') },
    ], false),
    lytSection(t('settings.lyt.useEyebrow'), t('settings.lyt.useTitle'), () => [
      { icon: 'vault', title: t('settings.lyt.uc.brief'), line: t('settings.lyt.uc.briefLine'), id: 'link:lyt-uc-brief' },
      { icon: 'list', title: t('settings.lyt.uc.decision'), line: t('settings.lyt.uc.decisionLine'), id: 'link:lyt-uc-decision' },
      { icon: 'search', title: t('settings.lyt.uc.research'), line: t('settings.lyt.uc.researchLine'), id: 'link:lyt-uc-research' },
      { icon: 'box', title: t('settings.lyt.uc.adopt'), line: t('settings.lyt.uc.adoptLine'), id: 'link:lyt-uc-adopt' },
      { icon: 'hard-drive', title: t('settings.lyt.uc.rebuild'), line: t('settings.lyt.uc.rebuildLine'), id: 'link:lyt-uc-rebuild' },
    ], true),
    codeCard(t('settings.lyt.get'), [{ t: `$ ${LYT_INSTALL}` }], { id: 'brand-copy:lyt-install', label: t('settings.lyt.copy'), icon: 'copy', isCopy: true }, t('settings.lyt.getFoot')),
    lytAsk(),
    lytLinks(),
  ]
}

// ---------------------------------------------------------------- YounndAI

// Hero: the savepoint swirl beside the YounndAI mark, the story line, and
// what YounndAI is, in its own words.
function yaiHero(): Tile {
  const geo = (w: number) => {
    const hs = w >= 600 ? 24 : 21
    const tw = w - 56
    return { hs, hn: accentCount('yai', hs, tw), bl: wrapText(t('settings.yai.what'), 14, Math.min(tw, 470)), tw }
  }
  return tile([1, 2, 3], (_f, w) => { const g = geo(w); return 28 + 30 + 34 + g.hn * (g.hs + 8) + 14 + g.bl.length * 22 + 26 }, (f, x, y, w, h) => {
    const g = geo(w)
    const d = Math.min(h * 1.25, 330)
    const b = panel(f, 'younndai', x, y, w, h, { x: x + w - d * 0.82, y: y + (h - d) / 2, s: d, o: 0.06 })
    mark(f, 'savepoint-icon', x + 28, y + 28, 30, 30)
    f.line(x + 72, y + 33, x + 72, y + 53, b.ghost)
    const lw = Math.round((24 * 826) / 199)
    mark(f, 'younndai-logo-wide', x + 86, y + 31, Math.min(lw, w - 86 - 28), 24)
    let by = y + 28 + 30 + 34
    eyebrow(f, x + 28, by - 6, t('settings.yai.eyebrow'), b.acc, 10.5)
    by += 14 + g.hs
    accentLines(f, x + 28, by, 'yai', g.hs, g.hs + 8, g.tw, b.text, b.acc)
    by += (g.hn - 1) * (g.hs + 8) + 14 + 18
    g.bl.forEach((ln, i) => f.add(`<text x="${x + 28}" y="${by + i * 22}" font-family="${FONT}" font-size="14" fill="${b.dim}">${esc(ln)}</text>`))
  })
}

// The Quiet Law: the four principle names, written plainly, and that
// savepoint was built following them.
const PRINCIPLES = () => [t('settings.yai.p1'), t('settings.yai.p2'), t('settings.yai.p3'), t('settings.yai.p4')]
function yaiLaw(): Tile {
  const geo = (w: number) => {
    const iw = w - 48
    const cols = iw >= 360 ? 2 : 1
    const cw = (iw - 24 * (cols - 1)) / cols
    const rows = Math.ceil(PRINCIPLES().length / cols)
    const built = wrapText(t('settings.yai.built'), 13, iw)
    return { cols, cw, built, gridH: rows * 26 }
  }
  return tile([1, 2, 3], (_f, w) => { const g = geo(w); return 24 + 20 + g.gridH + 14 + g.built.length * 19 + 18 }, (f, x, y, w, h) => {
    const g = geo(w)
    const b = panel(f, 'younndai', x, y, w, h)
    eyebrow(f, x + 24, y + 34, t('settings.yai.lawEyebrow'), b.acc, 10.5)
    const top = y + 24 + 20 + 18
    PRINCIPLES().forEach((name, i) => {
      const cx = x + 24 + (i % g.cols) * (g.cw + 24)
      const ty = top + Math.floor(i / g.cols) * 26
      f.add(`<circle cx="${cx + 3}" cy="${ty - 4.5}" r="3" fill="${b.acc}"></circle>`)
      f.add(`<text x="${cx + 14}" y="${ty}" font-family="${FONT}" font-size="14" font-weight="650" fill="${b.text}">${esc(name)}</text>`)
    })
    const byy = y + 24 + 20 + g.gridH + 14 + 13
    g.built.forEach((ln, i) => f.add(`<text x="${x + 24}" y="${byy + i * 19}" font-family="${FONT}" font-size="13" fill="${b.dim}">${esc(ln)}</text>`))
  })
}

// A build card: mark and name, mono full name, one line, a footer that is the link.
function yaiCard(span: [number, number, number], id: string, icon: string, name: string, full: string, line: () => string, foot: () => string, isExternal: boolean): Tile {
  const lines = (w: number) => wrapText(line(), 13.5, w - 32)
  return tile(span, (_f, w) => 16 + 26 + 18 + 8 + 14 + lines(w).length * 21 + 18 + 1 + 15 + 14 + 14, (f, x, y, w, h) => {
    const b = panel(f, 'younndai', x, y, w, h)
    mark(f, icon, x + 16, y + 16, 26, 26)
    f.add(`<text x="${x + 52}" y="${y + 35}" font-family="${FONT}" font-size="18" font-weight="600" fill="${b.text}">${esc(name)}</text>`)
    let ty = y + 16 + 26 + 18 + 4
    f.add(`<text x="${x + 16}" y="${ty}" font-family="${MONO}" font-size="11" letter-spacing="0.9" fill="${b.cap}">${esc(full.toUpperCase())}</text>`)
    ty += 8 + 18
    lines(w).forEach((ln, i) => f.add(`<text x="${x + 16}" y="${ty + i * 21}" font-family="${FONT}" font-size="13.5" fill="${b.dim}">${esc(ln)}</text>`))
    const fy = y + h - 15 - 14 - 14
    f.line(x + 16, fy, x + w - 16, fy, b.edge)
    const label = f.d.flash?.id === id ? f.d.flash.label : foot()
    f.add(`<text x="${x + 16}" y="${y + h - 17}" font-family="${MONO}" font-size="11.5" letter-spacing="0.9" fill="${b.acc}">${esc(label.toUpperCase())}</text>`)
    f.icon(isExternal ? 'external' : 'right', x + w - 32, y + h - 31, 15, b.cap)
    f.hit(id, x, y, w, h, { x, y, w, h, r: 12 })
  })
}
function yaiNext(): Tile {
  return tile([1, 2, 3], () => 30, (f, x, y) => eyebrow(f, x + 4, y + 20, t('settings.yai.next'), bt(f, 'younndai').acc, 10.5))
}

// Closing row: Sponsor, younndai.com, GitHub, centred, and the one reason
// to sponsor under them.
function yaiCta(): Tile {
  const btns = (f: Frame): { id: string; label: string; solid: boolean }[] => [
    { id: 'link:sponsor', label: t('settings.yai.sponsor'), solid: true },
    { id: 'link:younndai', label: 'younndai.com', solid: false },
    { id: 'link:yai-github', label: 'GitHub', solid: false },
  ].map(p => ({ ...p, label: f.d.flash?.id === p.id ? f.d.flash.label : p.label }))
  const rows = (f: Frame, w: number) => {
    const all = btns(f)
    const tot = all.reduce((a, p) => a + pillW(p.label, p.solid), 0) + 12 * (all.length - 1)
    return tot <= w - 48 ? [all] : [all.slice(0, 1), all.slice(1)]
  }
  const why = (w: number) => wrapText(t('settings.yai.sponsorWhy'), 13, w - 48)
  return tile([1, 2, 3], (f, w) => 26 + rows(f, w).length * 40 - 12 + 18 + why(w).length * 19 + 22, (f, x, y, w, h) => {
    const b = panel(f, 'younndai', x, y, w, h)
    const cx = x + w / 2
    let ry = y + 26
    for (const row of rows(f, w)) {
      const tot = row.reduce((a, p) => a + pillW(p.label, p.solid), 0) + 12 * (row.length - 1)
      let bx = Math.round(cx - tot / 2)
      for (const p of row) bx += pill(f, b, p.id, bx, ry, p.label, p.solid, p.solid) + 12
      ry += 40
    }
    ry += -12 + 18 + 13
    why(w).forEach((ln, i) => f.add(`<text x="${cx}" y="${ry + i * 19}" text-anchor="middle" font-family="${FONT}" font-size="13" fill="${b.dim}">${esc(ln)}</text>`))
  })
}

export function pageYai(_d: PaneData): Item[] {
  clipN = 100
  return [
    yaiHero(),
    yaiLaw(),
    yaiNext(),
    yaiCard([1, 1, 2], 'go-tab:Lyt', 'lyt-icon', 'Lyt', 'Link Your Think™', () => t('settings.yai.lytLine'), () => t('settings.yai.lytGo'), false),
    yaiCard([1, 1, 1], 'link:yon', 'yon-icon', 'YON', 'YounndAI Object Notation™', () => t('settings.yai.yonLine'), () => t('settings.yai.yonGo'), true),
    yaiCta(),
  ]
}

// The About rows' hover words for the brand ids, else ''.
export function brandTip(id: string) {
  if (id.startsWith('link:')) return BRAND_LINKS[id]?.replace(/^https:\/\//, '') ?? ''
  return ''
}
