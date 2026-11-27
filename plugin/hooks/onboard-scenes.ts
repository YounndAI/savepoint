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

// Onboarding: the first-run welcome in the band, then seven setup steps in the
// settings dock. Plain data to a Scene, drawn from the dock's own parts
// (pane-scenes.ts Frame).

import { fit, palette, Scene, textW } from './svg-kit'
import { addGlow, drawCtl, Frame, GAP, languageTile, languageWords, layout, PAD, RAIL_MIN, RAIL_W, segOf, setting, wrapText, type Opt, type PaneData, type Tint } from './pane-scenes'
import { threadArtBody } from './art'
import { percent, t } from './i18n/index'
import { previewH, usagePreview } from './usage'

// What Use defaults applies, in this order, and nothing else.
export const SETUP_DEFAULTS: [string, string][] = [
  ['bankMode', 'auto'],
  ['autoBankAt', '75'],
  ['keepWarm', 'off'],
]

export const SETUP_STEPS = 7 // steps 0 to 6; 7 is the Done page
// Icon and name per step, read when drawn so a language switch shows at once.
const steps = (): [string, string][] => [['globe', t('onboard.step.language')], ['folder', t('onboard.step.where')], ['timer', t('onboard.step.when')], ['pen', t('onboard.step.who')], ['flame', t('onboard.step.warm')], ['alert', t('onboard.step.usage')], ['gauge', t('onboard.step.per')]]

const optsOf = (field: string): Opt[] => (segOf(field)?.options ?? []).map(([v, l]) => [v, l])
const labelOf = (field: string, value: unknown) => segOf(field)?.options.find(o => o[0] === String(value))?.[1] ?? String(value ?? '')
// When to save in its short form, for the Done summary ("Saves at 75%").
const bankShort = (v: unknown) => (v === 'remind' ? t('onboard.sum.mode.remind') : v === 'auto' ? t('onboard.sum.mode.auto') : v === 'auto-compact' ? t('onboard.sum.mode.autoCompact') : labelOf('bankMode', v))

// ---------------------------------------------------------------- welcome (band)

type Feature = { icon: string; tint: Tint; label: string; hint: string; narrow: string; pill?: string }
const features = (): Feature[] => [
  { icon: 'save', tint: 'b', label: t('onboard.feat.save.label'), hint: t('onboard.feat.save.hint'), narrow: t('onboard.feat.save.narrow') },
  { icon: 'restore', tint: 'g', label: t('onboard.feat.restore.label'), hint: t('onboard.feat.restore.hint'), narrow: t('onboard.feat.restore.narrow') },
  { icon: 'flame', tint: 'a', label: t('onboard.feat.warm.label'), hint: t('onboard.feat.warm.hint'), narrow: t('onboard.feat.warm.narrow') },
  { icon: 'gauge', tint: 'b', label: t('onboard.feat.judge.label'), hint: t('onboard.feat.judge.hint'), narrow: t('onboard.feat.judge.narrow'), pill: t('onboard.pill.optional') },
  { icon: 'history', tint: 'g', label: t('onboard.feat.timeline.label'), hint: t('onboard.feat.timeline.hint'), narrow: t('onboard.feat.timeline.narrow') },
  { icon: 'archive', tint: 'a', label: t('onboard.feat.notes.label'), hint: t('onboard.feat.notes.hint'), narrow: t('onboard.feat.notes.narrow') },
]

export const WELCOME_H = 200 // 10 band rows: the band needs ~20 px of slack under its 12-row cap or it scrolls
// The band's own padding is the margin, so the welcome draws none.
const TOP = 2 // content runs from y 2 to 198
const CONTENT_H = 196
const HERO_MAX = 240
const FEAT_PAD_L = 12
const FEAT_PAD_R = 6
const FEAT_LABEL_MIN = 12 // the feature label shrinks from 12.5 to 12 before the layout gives up
const HALO_MS = 5000

export type WelcomeData = { width: number; scheme: 'dark' | 'light'; isMotion: boolean; version: string; logo?: string }

const featLabelW = (sz: number) => Math.max(...features().map(ft => textW(ft.label, sz, true)))
// The hero's two buttons side by side, its 16 px inset at the left and at
// least 12 px at the right.
const heroMin = () => Math.ceil(btnW(t('onboard.welcome.setup'), true) + GAP + btnW(t('onboard.welcome.defaults'), false)) + 28
// The kit button width (pane-scenes Frame.btnW): label, an icon, 24 px of padding.
function btnW(label: string, isPrimary: boolean) {
  return Math.ceil(textW(label, 12, isPrimary) + (isPrimary ? 20 : 0) + 24)
}

// Wide: the hero gives up width first (down to its two buttons side by
// side), then the feature labels drop to 12 px; below that, narrow.
export function welcomeLayout(width: number) {
  const featMin = Math.ceil(featLabelW(FEAT_LABEL_MIN) + FEAT_PAD_L + FEAT_PAD_R)
  // The hero, a gap, then three feature columns with two gaps between them.
  const heroW = Math.min(HERO_MAX, Math.floor(width - 3 * GAP - 3 * featMin))
  if (heroW < heroMin()) return { isWide: false as const, heroW: 0, featW: 0, labelSize: 12.5 }
  const featW = (width - heroW - 3 * GAP) / 3
  const labelSize = featLabelW(12.5) <= featW - FEAT_PAD_L - FEAT_PAD_R ? 12.5 : FEAT_LABEL_MIN
  return { isWide: true as const, heroW, featW, labelSize }
}

function frameOf(width: number, scheme: 'dark' | 'light', isMotion: boolean) {
  const s = new Scene(width, WELCOME_H, palette(scheme), isMotion)
  // The welcome shows no flash or tab: a minimal dock data for the shared parts.
  const f = new Frame(s, { width, flash: null } as unknown as PaneData)
  addGlow(f)
  return f
}

// A class rule, because on desktop class-rule animations loop and inline
// animation styles do not. It lives in the welcome picture itself: a
// separate interactive frame for it does not show on desktop.
function halo(f: Frame, cx: number, cy: number, r: number, isMotion: boolean) {
  const p = f.s.p
  f.add(`<defs><radialGradient id="sp-halo-g" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="${p.accF}" stop-opacity="0.9"></stop><stop offset="0.55" stop-color="${p.accF}" stop-opacity="0.35"></stop><stop offset="1" stop-color="${p.accF}" stop-opacity="0"></stop></radialGradient></defs>`)
  if (isMotion) f.s.keyframes.push(`.sp-halo{animation:sp-halo ${HALO_MS}ms linear infinite}@keyframes sp-halo{0%,100%{opacity:.1}50%{opacity:1}}`)
  f.add(`<circle class="${isMotion ? 'sp-halo' : 'sp-halo-still'}" cx="${cx}" cy="${cy}" r="${r}" fill="url(#sp-halo-g)"${isMotion ? '' : ' opacity="0.8"'}></circle>`)
}

function logoAt(f: Frame, logo: string | undefined, x: number, y: number, size: number) {
  if (!f.s.logo(logo, x, y, size)) f.add(`<circle cx="${x + size / 2}" cy="${y + size / 2}" r="${size / 2 - 4}" fill="${f.s.p.accF}"></circle>`)
}

export function welcomeScene(d: WelcomeData) {
  const W = d.width
  const f = frameOf(W, d.scheme, d.isMotion)
  const tk = f.t
  const lay = welcomeLayout(W)
  const y0 = TOP
  if (lay.isWide) {
    const hw = lay.heroW
    f.tile(0, y0, hw, CONTENT_H)
    f.rect(0, y0, hw, CONTENT_H, 12, 'url(#sp-glow)')
    halo(f, 36, y0 + 36, 44, d.isMotion)
    logoAt(f, d.logo, 16, y0 + 16, 40)
    f.text(68, y0 + 33, 'savepoint', 18, 600)
    f.text(68, y0 + 50, t('onboard.welcome.version', { version: d.version }), 10.5, 600, tk.cap, 'start', hw - 68 - 12, false, true)
    const pl = twoLines(t('onboard.welcome.promise'), 15, true)
    pl.forEach((ln, i) => f.text(16, y0 + 84 + i * 19, ln, 15, 600, undefined, 'start', hw - 32))
    const lines = wrapText(t('onboard.welcome.lede'), 11.5, hw - 32)
    lines.slice(0, 2).forEach((ln, i) => f.text(16, y0 + 124 + i * 16, ln, 11.5, 400, tk.dim))
    const room = hw - 32 - GAP
    // 100 px buttons, never narrower than their labels.
    const half = Math.min(100, Math.floor(room / 2))
    const setup = t('onboard.welcome.setup')
    const defaults = t('onboard.welcome.defaults')
    const w1 = f.button('wl-setup', 16, y0 + 156, setup, 'primary', 'arrow-r', Math.max(btnW(setup, true), half), { isIconRight: true })
    f.button('wl-defaults', 16 + w1 + GAP, y0 + 156, defaults, 'normal', undefined, Math.max(btnW(defaults, false), half))
    const x0 = hw + GAP
    const fw = lay.featW
    features().forEach((ft, i) => {
      const x = Math.round(x0 + (i % 3) * (fw + GAP))
      const x1 = Math.round(x0 + (i % 3) * (fw + GAP) + fw)
      const y = y0 + Math.floor(i / 3) * 102
      const w = x1 - x
      f.tile(x, y, w, 94)
      f.chip(x + FEAT_PAD_L, y + 12, 28, ft.tint, ft.icon)
      if (ft.pill) f.pill(x + w - FEAT_PAD_L, y + 17, ft.pill, 'b', 'end')
      f.text(x + FEAT_PAD_L, y + 56, ft.label, lay.labelSize, 600, undefined, 'start', w - FEAT_PAD_L - FEAT_PAD_R)
      wrapText(ft.hint, 11.5, w - FEAT_PAD_L - FEAT_PAD_R).slice(0, 2).forEach((ln, j) => f.text(x + FEAT_PAD_L, y + 72 + j * 15, ln, 11.5, 400, tk.dim))
    })
    return f.s
  }
  // Narrow: a header tile with the buttons beside the promise, then 2 x 3 tiles.
  const iw = W
  f.tile(0, y0, iw, 64)
  f.rect(0, y0, iw, 64, 12, 'url(#sp-glow)')
  halo(f, 28, y0 + 32, 34, d.isMotion)
  logoAt(f, d.logo, 12, y0 + 16, 32)
  f.text(54, y0 + 24, 'savepoint', 15, 600)
  const setup = t('onboard.welcome.setup')
  const defaults = t('onboard.welcome.defaults')
  // The promise is one sentence, drawn whole: two balanced lines beside the
  // buttons, else wrapped beside the stacked buttons, cut only at its end.
  const promise = t('onboard.welcome.promise')
  const pl = twoLines(promise, 11.5)
  const bw1 = btnW(setup, true)
  const bw2 = btnW(defaults, false)
  const right = W - 12
  const promiseRoom = right - bw1 - bw2 - GAP - 12 - 54
  if (promiseRoom >= Math.max(...pl.map(ln => textW(ln, 11.5)))) {
    pl.forEach((ln, i) => f.text(54, y0 + 40 + i * 14, ln, 11.5, 400, tk.dim))
    f.button('wl-defaults', right - bw2, y0 + 18, defaults, 'normal')
    f.button('wl-setup', right - bw2 - GAP - bw1, y0 + 18, setup, 'primary', 'arrow-r', undefined, { isIconRight: true })
  } else {
    // Too narrow for both beside the promise: stacked at the right.
    const bw = Math.max(bw1, bw2)
    const room = right - bw - 12 - 54
    const first = wrapText(promise, 11.5, room)[0] ?? ''
    const rest = promise.slice(promise.indexOf(first) + first.length).trim() // i18n-measure
    if (rest === '') f.text(54, y0 + 42, first, 11.5, 400, tk.dim, 'start', room)
    else {
      f.text(54, y0 + 35, first, 11.5, 400, tk.dim, 'start', room)
      f.text(54, y0 + 49, rest, 11.5, 400, tk.dim, 'start', room)
    }
    f.button('wl-setup', right - bw, y0 + 2, setup, 'primary', 'arrow-r', bw, { isIconRight: true })
    f.button('wl-defaults', right - bw, y0 + 34, defaults, 'normal', undefined, bw)
  }
  const tw = (iw - GAP) / 2
  features().forEach((ft, i) => {
    const x = Math.round((i % 2) * (tw + GAP))
    const x1 = Math.round((i % 2) * (tw + GAP) + tw)
    const y = y0 + 70 + Math.floor(i / 2) * 44
    const w = x1 - x
    f.tile(x, y, w, 38, 10)
    f.chip(x + 8, y + 7, 24, ft.tint, ft.icon)
    f.text(x + 40, y + 16, ft.label, 12, 600, undefined, 'start', w - 48)
    f.text(x + 40, y + 30, ft.narrow, 11.5, 400, tk.dim, 'start', w - 48)
  })
  return f.s
}

// ---------------------------------------------------------------- setup steps (dock)

export type SetupData = PaneData & {
  step: number // 0 to 4, 5 is Done
  fileName: string // the name the next save gets
  folderWhere: 'project' | 'global' | 'session' | 'custom'
}

const monoFit = (s: string, maxW: number, sz: number) => {
  const n = Math.floor(maxW / (sz * 0.6))
  if (s.length <= n) return s
  const a = Math.ceil((n - 1) / 2)
  return `${s.slice(0, a)}…${s.slice(s.length - (n - 1 - a))}`
}

function header(f: Frame, caption: string) {
  const tk = f.t
  const W = f.w
  const lw = f.s.logo(f.d.logo, PAD, 16, 24)
  const tx = PAD + (lw ? 34 : 0)
  const capEnd = W - PAD - 28 - 10
  // The title stops before the step caption ("STEP 7 OF 7"), so a long
  // title is cut instead of running under it.
  const capW = textW(caption.toUpperCase(), 10.5, true) + 0.6 * caption.length // i18n-measure
  const titleRoom = capEnd - capW - 8 - tx
  const title = t('onboard.title')
  // Down to 13 px before the title is cut.
  let tsz = 15
  while (tsz > 13 && textW(title, tsz, true) > titleRoom) tsz -= 0.5 // i18n-measure
  f.text(tx, 33, title, tsz, 600, undefined, 'start', textW(title, tsz, true) > titleRoom ? titleRoom : undefined) // i18n-measure
  f.text(capEnd, 32, caption, 10.5, 600, tk.cap, 'end', undefined, false, true)
  f.button('ob-close', W - PAD - 28, 14, null, 'quiet', 'x')
}

export const STEP_LABEL_MIN = 8.5
export const stepLabels = () => steps().map(([, lab]) => lab)

function stepper(f: Frame, cur: number) {
  const tk = f.t
  const STEPS = steps()
  const y = 60
  const cw = f.inner / STEPS.length
  // Labels wrap only between words: the size drops until the longest word
  // fits its cell, so a word is never split.
  const room = (i: number) => Math.round(PAD + cw * (i + 1)) - Math.round(PAD + cw * i) - 4
  let sz = cw >= 80 ? 10.5 : 10
  // i18n-measure: the words of a step name, for width only.
  while (sz > STEP_LABEL_MIN && STEPS.some(([, lab], i) => lab.split(' ').some(wd => textW(wd, sz, true) > room(i)))) sz -= 0.5
  // A word still too wide is never split across lines: that one name steps
  // down to 7.5 px, and is cut to one line with an ellipsis only after that.
  const tooWide = (lab: string, s: number, i: number) => lab.split(' ').some(wd => textW(wd, s, true) > room(i)) // i18n-measure
  const sizes = STEPS.map(([, lab], i) => {
    let s = sz
    while (s > 7.5 && tooWide(lab, s, i)) s -= 0.5
    return s
  })
  const labs = STEPS.map(([, lab], i) => (tooWide(lab, sizes[i]!, i) ? [fit(lab, room(i), sizes[i]!, true)] : wrapText(lab, sizes[i]!, room(i), true))) // i18n-measure
  const isTwo = labs.some(l => l.length > 1)
  const H = isTwo ? 72 : 60
  f.tile(PAD, y, f.inner, H)
  STEPS.forEach(([ic, lab], i) => {
    const cx = PAD + cw * (i + 0.5)
    const x = Math.round(cx - 14)
    if (i < STEPS.length - 1) {
      const nx = Math.round(PAD + cw * (i + 1.5) - 14)
      f.add(`<line x1="${x + 36}" y1="${y + 22}" x2="${nx - 8}" y2="${y + 22}" stroke="${i < cur ? tk.ok : tk.pedge}" stroke-width="1.5"${i < cur ? ' stroke-opacity="0.55"' : ''}></line>`)
    }
    let fg = tk.cap
    let wt = 400
    if (i < cur) {
      f.chip(x, y + 8, 28, 'g', ic)
      f.add(`<circle cx="${x + 27}" cy="${y + 9}" r="6.5" fill="${tk.ok}" stroke="${tk.panel}" stroke-width="2"></circle>`)
      f.s.check(x + 23, y + 5, 8, tk.panel, false)
      fg = tk.dim
    } else if (i === cur) {
      f.rect(x - 3, y + 5, 34, 34, 10, 'none', undefined, 1, `stroke="${tk.asoft}" stroke-width="3"`)
      f.rect(x, y + 8, 28, 28, 8, tk.afill)
      f.icon(ic, x + 6, y + 14, 16, tk.onacc)
      fg = tk.text
      wt = 600
    } else f.chip(x, y + 8, 28, 'n', ic)
    const x0 = Math.round(PAD + cw * i)
    const x1 = Math.round(PAD + cw * (i + 1))
    labs[i]!.forEach((ln, k) => f.text(Math.round(cx), y + 52 + k * 12, ln, sizes[i]!, wt, fg, 'middle'))
    if (i !== cur) f.hit(`ob-step:${i}`, x0, y, x1 - x0, H, { x: x0 + 3, y: y + 4, w: x1 - x0 - 6, h: H - 8, r: 8 })
  })
  return y + H + 8
}

// At most 360 px; a new sentence starts its own line when the line already
// holds 70% of that.
export const HERO_LINE = 360
export function heroLines(intro: string, width: number) {
  const W = Math.min(HERO_LINE, width)
  const out: string[] = []
  let cur = ''
  for (const word of intro.split(' ')) {
    const isFull = cur !== '' && /[.;:]$/.test(cur) && textW(cur, 12.5) >= 0.7 * W
    const next = cur === '' ? word : `${cur} ${word}`
    if (!isFull && textW(next, 12.5) <= W) {
      cur = next
      continue
    }
    if (cur !== '') out.push(cur)
    cur = word
  }
  if (cur !== '') out.push(cur)
  // A single word wider than the line still breaks (wrapText cuts it).
  return out.flatMap(ln => wrapText(ln, 12.5, W))
}

function hero(f: Frame, y: number, icon: string, tint: Tint, title: string, intro: string, pill?: string) {
  const tk = f.t
  const w = f.inner
  const lines = heroLines(intro, w - 76 - 16)
  const h = Math.max(76, 54 + 18 * (lines.length - 1) + 18)
  f.tile(f.left, y, w, h)
  f.rect(f.left, y, w, h, 12, 'url(#sp-glow)')
  f.chip(f.left + 16, y + 16, 44, tint, icon, 22, 12)
  const tw = f.text(f.left + 76, y + 34, title, 18, 600, undefined, 'start', w - 76 - 16 - (pill ? f.pillW(pill) + 10 : 0))
  if (pill) f.pill(f.left + 76 + tw + 10, y + 20, pill, 'g')
  lines.forEach((ln, i) => f.text(f.left + 76, y + 54 + 18 * i, ln, 12.5, 400, tk.dim))
  return y + h + GAP
}

type Card = { id: string; icon: string; tint: Tint; title: string; desc: string; sel: boolean; pill?: string }

function cards(f: Frame, y: number, list: Card[]) {
  const tk = f.t
  const cols = f.inner >= 440 ? 2 : 1
  const cw = (f.inner - GAP * (cols - 1)) / cols
  // The text column sits beside the icon and clear of the radio.
  const bodies = list.map(c => wrapText(c.desc, 11.5, cw - 92))
  const rows = Math.ceil(list.length / cols)
  const wOf = (j: number) => Math.round(f.left + j * (cw + GAP) + cw) - Math.round(f.left + j * (cw + GAP))
  // Measured, like the Judge page's control column: the pill moves under the
  // title when both do not fit on one line, so a title is never cut.
  // A title wider than its column wraps, never cut.
  const isPillBelow = (c: Card, j: number) => !!c.pill && textW(c.title, 12.5, true) > wOf(j) - 50 - 34 - f.pillW(c.pill) - 8
  const titleOf = (c: Card, j: number) => wrapText(c.title, 12.5, wOf(j) - 50 - 34 - (c.pill && !isPillBelow(c, j) ? f.pillW(c.pill) + 8 : 0), true)
  const extraOf = (c: Card, j: number) => (isPillBelow(c, j) ? 22 : 0) + (titleOf(c, j).length - 1) * 16
  for (let r = 0; r < rows; r++) {
    const row = list.slice(r * cols, r * cols + cols)
    const ch = Math.max(72, ...row.map((c, j) => 47 + 15 * (bodies[r * cols + j]!.length - 1) + 14 + extraOf(c, j)))
    row.forEach((c, j) => {
      const x = Math.round(f.left + j * (cw + GAP))
      const w = wOf(j)
      const below = isPillBelow(c, j)
      const tl = titleOf(c, j)
      const by = extraOf(c, j)
      f.tile(x, y, w, ch, 12, c.sel)
      f.chip(x + 12, y + 12, 28, c.tint, c.icon)
      const pw = c.pill && !below ? f.pillW(c.pill) + 8 : 0
      tl.forEach((ln, i) => f.text(x + 50, y + 30 + i * 16, ln, 12.5, 600, undefined, 'start', w - 50 - 34 - pw))
      if (c.pill && below) f.pill(x + 50, y + 37 + (tl.length - 1) * 16, c.pill, 'b')
      else if (c.pill) f.pill(x + w - 34, y + 13, c.pill, 'b', 'end')
      const rx = x + w - 28
      const ry = y + 12
      if (c.sel) {
        f.add(`<circle cx="${rx + 8}" cy="${ry + 8}" r="7.5" fill="${tk.afill}"></circle>`)
        f.s.check(rx + 3, ry + 3, 10, tk.onacc, false)
      } else f.add(`<circle cx="${rx + 8}" cy="${ry + 8}" r="7" fill="none" stroke="${tk.cedge}" stroke-width="1.5"></circle>`)
      bodies[r * cols + j]!.forEach((ln, i) => f.text(x + 50, y + by + 47 + 15 * i, ln, 11.5, 400, tk.dim))
      f.hit(c.id, x, y, w, ch, { x, y, w, h: ch, r: 12 })
    })
    y += ch + GAP
  }
  return y
}

// A bold lead is a title; a plain lead is the note's first sentence.
function note(f: Frame, y: number, icon: string, lead: string, text: string, isBold = false) {
  const tk = f.t
  const w = f.inner
  const tw = w - 40 - 16
  const leadLines = wrapText(lead, isBold ? 12 : 11.5, tw, isBold)
  const lines = wrapText(text, 11.5, tw)
  const lh = isBold ? 18 : 16
  const top = isBold ? 25 : 24
  const last = top + (leadLines.length - 1) * lh + lh + (lines.length - 1) * 15
  const h = last + 12
  f.rect(f.left, y, w, h, 12, tk.asoft)
  f.icon(icon, f.left + 14, y + (isBold ? 13 : 12), 16, tk.atext)
  leadLines.forEach((ln, i) => f.text(f.left + 40, y + top + i * lh, ln, isBold ? 12 : 11.5, isBold ? 600 : 400, tk.text))
  const ty = y + top + leadLines.length * lh
  lines.forEach((ln, i) => f.text(f.left + 40, ty + i * 15, ln, 11.5, 400, tk.dim))
  return y + h + GAP
}

// Pure: a sentence in at most two lines of about equal width (the narrowest
// width that still takes two lines), so neither line is a lone word.
export function twoLines(text: string, sz: number, bold = false): string[] {
  const full = textW(text, sz, bold)
  let lo = 0
  let hi = Math.ceil(full) + 1
  for (let i = 0; i < 16 && hi - lo > 0.5; i++) {
    const mid = (lo + hi) / 2
    if (wrapText(text, sz, mid, bold).length <= 2) hi = mid
    else lo = mid
  }
  return wrapText(text, sz, hi, bold).slice(0, 2)
}

function footer(f: Frame, y: number, step: number) {
  const W = f.left + f.inner + PAD
  f.line(f.left, y + 0.5, W - PAD, y + 0.5, f.t.pedge)
  const by = y + 16
  const isDone = step >= SETUP_STEPS
  // Measured, right to left, so a long word never pushes Next past the frame
  // or under Back; English keeps its 88 and 76 px buttons.
  const label = isDone ? t('onboard.done') : step === SETUP_STEPS - 1 ? t('onboard.footer.finish') : t('onboard.footer.next')
  const icon = isDone || step === SETUP_STEPS - 1 ? 'check' : 'arrow-r'
  const back = t('onboard.footer.back')
  const nw = Math.max(88, f.btnW(label, icon, 'primary'))
  const bkw = Math.max(76, f.btnW(back, 'left'))
  // No room for both on one row: Back goes under Next.
  const isBackBelow = W - PAD - nw - GAP - bkw < f.left
  const backX = isBackBelow ? W - PAD - bkw : W - PAD - nw - GAP - bkw
  const backY = isBackBelow ? by + 28 + GAP : by
  // Narrow panes: Use defaults takes its own row under Back and Next, so the
  // buttons never overlap at any width.
  const defaults = t('onboard.footer.defaults')
  const dw = f.btnW(defaults, 'sparkles', 'quiet')
  const isStacked = !isDone && (isBackBelow || f.left + dw + GAP > backX)
  const dy = isStacked ? backY + 28 + GAP : by
  if (!isDone) f.button('ob-defaults', f.left, isBackBelow ? dy : isStacked ? by + 28 + GAP : by, defaults, 'quiet', 'sparkles')
  f.button(isDone ? 'ob-done' : step === SETUP_STEPS - 1 ? 'ob-finish' : 'ob-next', W - PAD - nw, by, label, 'primary', icon, nw, { isIconRight: true })
  f.button('ob-back', backX, backY, back, 'normal', 'left', bkw, { isOff: step === 0 })
  return (isDone ? backY : isStacked ? (isBackBelow ? dy : by + 28 + GAP) : by) + 28 + 16
}

// A setting tile from the dock (same parts, same press ids: set:<field>:<value>).
function one(f: Frame, y: number, icon: string, tint: Tint, label: string, hint: string, field: string, o: { inline?: boolean; pill?: string; ptint?: Tint } = {}) {
  const sel = String((f.d.opts as any)[field] ?? '')
  const ctl = field === 'autoBankAt'
    ? ({ kind: 'slider', id: 'set:autoBankAt:', stops: optsOf(field).map(x => Number(x[0])), sel: Number(sel) } as const)
    : ({ kind: 'seg', id: `set:${field}:`, opts: optsOf(field), sel } as const)
  return layout(f, y, [setting(icon, tint, label, hint, ctl, { span: [1, 2, 3], inline: o.inline, pill: o.pill, ptint: o.ptint, applied: f.d.applied === field, look: 'c' })])
}

// The slider uses the setting's real stops.
function savePoint(f: Frame, y: number) {
  const tk = f.t
  const w = f.inner
  const o: any = f.d.opts
  const sel = Number(o.autoBankAt)
  const lines = wrapText(t('onboard.savePoint.text'), 11.5, w - 24 - 8)
  const cap = t('onboard.savePoint.cap')
  const capW = textW(cap.toUpperCase(), 10.5, true) + 0.6 * cap.length // i18n-measure
  const top = 41 + (lines.length - 1) * 15
  const h = top + 63
  f.tile(f.left, y, w, h)
  f.text(f.left + 12, y + 22, cap, 10.5, 600, tk.cap, 'start', w - 24 - 60, false, true)
  if (f.d.applied === 'autoBankAt') {
    f.s.check(f.left + 12 + capW + 8, y + 11, 13, tk.ok, false)
    f.text(f.left + 12 + capW + 25, y + 22, t('onboard.applied'), 11, 600, tk.ok)
  }
  f.text(f.left + w - 12, y + 27, percent(sel), 18, 600, tk.atext, 'end')
  lines.forEach((ln, i) => f.text(f.left + 12, y + 41 + i * 15, ln, 11.5, 400, tk.dim))
  drawCtl(f, { kind: 'slider', id: 'set:autoBankAt:', stops: optsOf('autoBankAt').map(x => Number(x[0])), sel }, f.left + 12, y + top + 13, w - 24, false)
  return y + h + GAP
}

function folderWords(d: SetupData) {
  if (d.folderWhere === 'project') return { path: '.claude/savepoints', where: t('onboard.where.inProject') }
  if (d.folderWhere === 'global') return { path: '~/.claude/savepoints', where: t('onboard.where.outside') }
  return { path: d.saveFolder.replace(/\\/g, '/'), where: d.folderWhere === 'session' ? t('onboard.where.chatOnly') : t('onboard.where.custom') }
}

function stepWhere(f: Frame, d: SetupData, y: number) {
  const tk = f.t
  y = hero(f, y, 'folder', 'b', t('onboard.where.title'), t('onboard.where.intro'))
  const isOwn = d.folderWhere === 'session'
  // A folder set in the settings is not this project's folder: the first card
  // names the real folder.
  const isSet = d.folderWhere === 'custom'
  const setName = d.saveFolder.replace(/\\/g, '/').replace(/\/+$/, '').split('/').pop() || t('onboard.where.setFolder')
  y = cards(f, y, [
    isSet
      ? { id: 'ob-folder:project', icon: 'folder', tint: 'b', title: setName, desc: t('onboard.where.setDesc'), sel: !isOwn, pill: t('onboard.where.setPill') }
      : { id: 'ob-folder:project', icon: 'folder', tint: 'b', title: t('onboard.where.project'), desc: t('onboard.where.projectDesc'), sel: !isOwn, pill: t('onboard.pill.default') },
    { id: 'ob-folder:other', icon: 'folder-open', tint: 'n', title: t('onboard.where.other'), desc: t('onboard.where.otherDesc'), sel: isOwn },
  ])
  // The folder in use, with Change (the prompt box takes the path).
  const w = f.inner
  const fw = folderWords(d)
  const change = t('onboard.where.change')
  const bw = f.btnW(change, 'folder-open')
  f.tile(f.left, y, w, 64)
  f.text(f.left + 12, y + 18, t('onboard.where.folder'), 10.5, 600, tk.cap, 'start', undefined, false, true)
  const fieldW = w - 24 - bw - GAP
  f.rect(f.left + 12, y + 26, fieldW, 28, 8, tk.field, tk.cedge)
  const ww = textW(fw.where, 11.5)
  const room = fieldW - 20 - ww - 12
  const showWhere = room >= 90
  f.text(f.left + 22, y + 44, monoFit(fw.path, showWhere ? room : fieldW - 20, 12), 12, 400, tk.text, 'start', undefined, true)
  if (showWhere) f.text(f.left + 12 + fieldW - 10, y + 44, fw.where, 11.5, 400, tk.cap, 'end')
  f.button('ob-change', f.left + w - 12 - bw, y + 26, change, 'normal', 'folder-open')
  y += 64 + GAP
  // What a save looks like: the file's name and its headings.
  const mockW = Math.min(236, w - 24)
  const side = w - 24 - mockW - 16 >= 180
  const words1 = t('onboard.where.plain')
  const words2 = t('onboard.where.readBack')
  const tw = side ? w - 24 - mockW - 16 : w - 24
  const l1 = wrapText(words1, 12, tw)
  const l2 = wrapText(words2, 12, tw)
  const textH = (l1.length + l2.length) * 17 + 10
  const h = side ? Math.max(136, 32 + Math.max(92, textH) + 12) : 32 + 92 + 12 + textH + 4
  f.tile(f.left, y, w, h)
  f.text(f.left + 12, y + 20, t('onboard.where.example'), 10.5, 600, tk.cap, 'start', w - 24, false, true)
  const fx = f.left + 12
  const fy = y + 32
  f.rect(fx, fy, mockW, 92, 8, tk.field, tk.cedge)
  f.icon('save', fx + 10, fy + 8, 12, tk.cap)
  f.text(fx + 28, fy + 18, monoFit(d.fileName, mockW - 36, 11), 11, 400, tk.cap, 'start', undefined, true)
  f.line(fx + 1, fy + 27.5, fx + mockW - 1, fy + 27.5, tk.cedge)
  f.text(fx + 10, fy + 44, monoFit(t('onboard.where.mockTitle'), mockW - 20, 11.5), 11.5, 600, tk.text, 'start', undefined, true)
  // Two columns of headings (SVG folds repeated spaces, so each is its own text).
  const col2 = 11 * 11 * 0.6
  for (const [row, a, b] of [[60, '## Intent', '## State'], [76, '## Next', '## Rulings']] as const) {
    f.text(fx + 10, fy + row, a, 11, 400, tk.dim, 'start', undefined, true)
    if (10 + col2 + b.length * 6.6 <= mockW - 10) f.text(fx + 10 + col2, fy + row, b, 11, 400, tk.dim, 'start', undefined, true)
  }
  const tx = side ? fx + mockW + 16 : fx
  let ty = side ? y + 32 + Math.max(0, Math.round((92 - textH) / 2)) + 14 : fy + 92 + 22
  l1.forEach(ln => {
    f.text(tx, ty, ln, 12, 400, tk.dim)
    ty += 17
  })
  ty += 10
  l2.forEach(ln => {
    f.text(tx, ty, ln, 12, 400, tk.dim)
    ty += 17
  })
  return y + h + GAP + 8
}

// Step 1: the language, on its own.
function stepLanguage(f: Frame, d: SetupData, y: number) {
  y = hero(f, y, 'globe', 'b', t('onboard.language.title'), t('onboard.language.intro'))
  return layout(f, y, [languageTile(d, true, true)]) + 8
}

function stepWhen(f: Frame, d: SetupData, y: number) {
  const o: any = d.opts
  y = hero(f, y, 'timer', 'b', t('onboard.when.title'), t('onboard.when.intro'))
  y = cards(f, y, [
    { id: 'set:bankMode:remind', icon: 'bell', tint: 'b', title: t('onboard.when.remind'), desc: t('onboard.when.remindDesc'), sel: o.bankMode === 'remind' },
    { id: 'set:bankMode:auto', icon: 'save', tint: 'b', title: t('onboard.when.auto'), desc: t('onboard.when.autoDesc'), sel: o.bankMode === 'auto', pill: t('onboard.pill.default') },
    { id: 'set:bankMode:auto-compact', icon: 'layers', tint: 'b', title: t('onboard.when.autoCompact'), desc: t('onboard.when.autoCompactDesc'), sel: o.bankMode === 'auto-compact' },
    { id: 'set:bankMode:off', icon: 'off', tint: 'n', title: t('onboard.when.off'), desc: t('onboard.when.offDesc'), sel: o.bankMode === 'off' },
  ])
  return savePoint(f, y) + 8
}

function stepWho(f: Frame, _d: SetupData, y: number) {
  y = hero(f, y, 'pen', 'b', t('onboard.who.title'), t('onboard.who.intro'))
  y = one(f, y, 'save', 'b', t('onboard.who.quick'), t('onboard.who.quickHint'), 'saveModel', { inline: false })
  y = one(f, y, 'layers', 'b', t('onboard.who.compact'), t('onboard.who.compactHint'), 'compactModel', { inline: false })
  return note(f, y, 'info', t('onboard.who.note'), t('onboard.who.noteSame')) + 8
}

function stepWarm(f: Frame, _d: SetupData, y: number) {
  y = hero(f, y, 'flame', 'a', t('onboard.warm.title'), t('onboard.warm.intro'))
  y = one(f, y, 'flame', 'a', t('onboard.warm.for'), t('onboard.warm.forHint'), 'keepWarm', { inline: false })
  y = note(f, y, 'info', t('onboard.warm.why'), t('onboard.warm.whyText'), true)
  return one(f, y, 'wind', 'b', t('onboard.warm.motion'), t('onboard.warm.motionHint'), 'motion') + 8
}

function stepUsage(f: Frame, d: SetupData, y: number) {
  y = hero(f, y, 'alert', 'b', t('onboard.usage.title'), t('onboard.usage.intro'))
  const isOn = (d.opts as any).usagePrompt !== 'off'
  y = cards(f, y, [
    { id: 'set:usagePrompt:on', icon: 'bell', tint: 'b', title: t('onboard.usage.on'), desc: t('onboard.usage.onDesc'), sel: isOn, pill: t('onboard.pill.default') },
    { id: 'set:usagePrompt:off', icon: 'off', tint: 'n', title: t('onboard.usage.off'), desc: t('onboard.usage.offDesc'), sel: !isOn },
  ])
  const tk = f.t
  const w = f.inner
  const pw = w - 24
  const ph = previewH(pw - 12)
  const h = Math.ceil(32 + ph + 12 + 12)
  f.tile(f.left, y, w, h)
  f.text(f.left + 12, y + 22, t('onboard.usage.preview'), 10.5, 600, tk.cap, 'start', w - 24, false, true)
  f.rect(f.left + 12, y + 32, pw, ph + 12, 10, tk.field, tk.pedge)
  f.add(usagePreview(d.scheme, f.left + 18, y + 38, pw - 12, !isOn).svg)
  return y + h + GAP + 8
}

function stepPer(f: Frame, _d: SetupData, y: number) {
  y = hero(f, y, 'gauge', 'g', t('onboard.per.title'), t('onboard.per.intro'), t('onboard.pill.optional'))
  y = one(f, y, 'gauge', 'g', t('onboard.per.effort'), t('onboard.per.effortHint'), 'effortMode')
  y = one(f, y, 'zap', 'a', t('onboard.per.route'), t('onboard.per.routeHint'), 'routeMode', { pill: t('onboard.per.experimental'), ptint: 'a' })
  f.text(f.left + 12, y + 10, t('onboard.per.later'), 11.5, 400, f.t.cap, 'start', f.inner - 24)
  return y + 24 + 8
}

function stepDone(f: Frame, d: SetupData, y: number) {
  const tk = f.t
  const o: any = d.opts
  y = hero(f, y, 'done', 'g', t('onboard.ready.title'), t('onboard.ready.intro', { later: t('onboard.ready.later') }))
  f.add(threadArtBody('welcome', f.s.p as any, f.left + 12, y, f.inner - 24, 56))
  y += 64
  const fw = folderWords(d)
  const isEffort = o.effortMode === 'auto'
  const isRoute = (o.routeMode ?? 'off') !== 'off'
  // Effort set to a level other than auto, with routing off, shows nothing (as before).
  const per = (o.effortMode ?? 'off') === 'off' && !isRoute ? t('onboard.sum.off') : isEffort && isRoute ? t('onboard.sum.perBoth') : isEffort ? t('onboard.sum.perEffort') : isRoute ? t('onboard.sum.perHaiku') : ''
  const when = o.bankMode === 'off' ? t('onboard.sum.whenOff') : t('onboard.sum.whenAt', { mode: bankShort(o.bankMode), pct: percent(Number(o.autoBankAt)) })
  const warmTime = labelOf('keepWarm', o.keepWarm)
  const items: [string, string, string, number, boolean][] = [
    ['globe', t('onboard.sum.language'), languageWords(o.language), 0, false],
    ['folder', t('onboard.sum.folder'), fw.path, 1, true],
    ['timer', t('onboard.sum.when'), when, 2, false],
    ['pen', t('onboard.sum.quick'), labelOf('saveModel', o.saveModel), 3, false],
    ['layers', t('onboard.sum.compact'), labelOf('compactModel', o.compactModel), 3, false],
    ['flame', t('onboard.sum.warm'), o.motion === 'off' ? t('onboard.sum.warmMotionOff', { time: warmTime }) : t('onboard.sum.warmMotionOn', { time: warmTime }), 4, false],
    ['alert', t('onboard.sum.usage'), o.usagePrompt === 'off' ? t('onboard.sum.off') : t('onboard.sum.on'), 5, false],
    ['gauge', t('onboard.sum.per'), per, 6, false],
  ]
  const cols = f.inner >= 440 ? 2 : 1
  const cw = (f.inner - GAP * (cols - 1)) / cols
  // An odd count in two columns: Language spans the first row, so no tile is
  // left alone on the last one.
  const lead = cols === 2 && items.length % 2 === 1 ? 1 : 0
  const cells = items.map((_, i) => (i < lead ? { col: 0, row: 0, span: 2 } : { col: (i - lead) % cols, row: lead + Math.floor((i - lead) / cols), span: 1 }))
  const rowsN = lead + Math.ceil((items.length - lead) / cols)
  items.forEach(([ic, cap, val, step, mono], i) => {
    const c = cells[i]!
    const x = Math.round(f.left + c.col * (cw + GAP))
    const w = c.span === 2 ? f.inner : Math.round(f.left + c.col * (cw + GAP) + cw) - x
    const yy = y + c.row * 64
    f.tile(x, yy, w, 56)
    f.chip(x + 12, yy + 14, 28, 'b', ic)
    f.text(x + 50, yy + 23, cap, 10.5, 600, tk.cap, 'start', w - 50 - 34, false, true)
    if (mono) f.text(x + 50, yy + 41, monoFit(val, w - 50 - 34, 12), 12, 400, tk.text, 'start', undefined, true)
    else {
      // A value too wide at 12.5 px steps down to 11 px before it is cut.
      const room = w - 50 - 34
      let vs = 12.5
      while (vs > 11 && textW(val, vs, true) > room) vs -= 0.5 // i18n-measure
      f.text(x + 50, yy + 41, val, vs, 600, tk.text, 'start', room)
    }
    f.icon('pen', x + w - 28, yy + 20, 14, tk.cap)
    // ob-edit:<step>.<tile>: its own id, never the stepper's, so each tile has its own hover box.
    f.hit(`ob-edit:${step}.${i}`, x, yy, w, 56, { x, y: yy, w, h: 56, r: 12 })
  })
  return y + rowsN * 64 + 8
}

// Wide docks: the step list drawn like the Settings rail (group labels,
// 28 px rows, icon and name, the accent pill on the current step), with a
// faint step number at the right; a finished step's number turns ok.
export const RAIL_GROUPS = [['basics', [0, 1]], ['saving', [2, 3, 4]], ['limits', [5, 6]], ['finish', [7]]] as const
export function railLabel(id: (typeof RAIL_GROUPS)[number][0]) {
  if (id === 'basics') return t('onboard.rail.basics')
  if (id === 'saving') return t('onboard.rail.saving')
  if (id === 'limits') return t('onboard.rail.limits')
  return t('onboard.rail.finish')
}
const RAIL_ROW = 28

function stepRail(f: Frame, cur: number) {
  const tk = f.t
  const x = PAD
  const w = RAIL_W
  const y = 60
  let h = 8
  for (const [, items] of RAIL_GROUPS) h += 22 + items.length * RAIL_ROW
  h += 8
  f.tile(x, y, w, h)
  let yy = y + 8
  const STEPS = steps()
  for (const [gid, items] of RAIL_GROUPS) {
    f.text(x + 12, yy + 16, railLabel(gid), 10.5, 600, tk.cap, 'start', w - 24, false, true)
    yy += 22
    for (const i of items) {
      const on = i === cur
      const isStep = i < SETUP_STEPS
      const box = { x: x + 6, y: yy + 2, w: w - 12, h: RAIL_ROW - 4, r: 8 }
      if (on) f.rect(box.x, box.y, box.w, box.h, box.r, tk.asoft)
      f.icon(isStep ? STEPS[i]![0] : 'sparkles', x + 14, yy + 6, 16, on ? tk.atext : tk.dim)
      const nw = isStep ? f.text(x + w - 14, yy + 18.5, String(i + 1), 10.5, 400, on ? tk.atext : i < cur ? tk.ok : tk.cap, 'end') : 0
      f.text(x + 38, yy + 18.5, isStep ? STEPS[i]![1] : t('onboard.done'), 12.5, on ? 600 : 400, on ? tk.atext : tk.text, 'start', w - 50 - nw - 6)
      // Every row but the current one presses, Done included.
      if (!on) f.hit(`ob-step:${i}`, x + 4, yy, w - 8, RAIL_ROW, box)
      yy += RAIL_ROW
    }
  }
  return y + h + GAP
}

const BODIES = [stepLanguage, stepWhere, stepWhen, stepWho, stepWarm, stepUsage, stepPer, stepDone]

export function setupScene(d: SetupData) {
  const s = new Scene(d.width, 0, palette(d.scheme), d.opts.motion !== 'off')
  const f = new Frame(s, d)
  addGlow(f)
  const step = Math.min(Math.max(0, Math.floor(d.step)), SETUP_STEPS)
  header(f, step >= SETUP_STEPS ? t('onboard.allSet') : t('onboard.stepOf', { n: step + 1, total: SETUP_STEPS }))
  let y = 60
  let railEnd = 0
  if (d.width >= RAIL_MIN) {
    railEnd = stepRail(f, step)
    f.setColumn(PAD + RAIL_W + PAD, d.width - 2 * PAD - RAIL_W - PAD)
  } else y = stepper(f, step)
  if (d.undo && step < SETUP_STEPS) {
    // A step's change: the same Applied toast as the dock's, with Undo.
    const tk = f.t
    const undo = t('settings.undo')
    const uw = textW(undo, 12, true)
    const lines = wrapText(t('settings.toast.applied', { what: d.undo.label }), 12, f.inner - 34 - uw - 40, true)
    const h = 20 + lines.length * 16
    f.rect(f.left, y, f.inner, h, 10, tk.asoft)
    f.s.check(f.left + 12, y + 11, 14, tk.atext, false)
    lines.forEach((ln, i) => f.text(f.left + 34, y + 22.2 + i * 16, ln, 12, 600, tk.text))
    f.icon('undo', f.left + f.inner - 12 - uw - 18, y + 11, 14, tk.atext)
    f.text(f.left + f.inner - 12, y + 22.2, undo, 12, 600, tk.atext, 'end')
    f.hit('undo', f.left + f.inner - 12 - uw - 24, y + 4, uw + 30, 28, { x: f.left + f.inner - 12 - uw - 24, y: y + 4, w: uw + 30, h: 28, r: 8 })
    y += h + GAP
  }
  y = BODIES[step]!(f, d, y)
  y = Math.max(footer(f, y, step), railEnd)
  s.h = Math.ceil((y + 4) / 20) * 20
  return s
}

// What a step's press id asks for; the pane acts on it.
export function setupMove(id: string, step: number): { step: number | null; finish?: boolean } | null {
  if (id === 'ob-next') return { step: Math.min(step + 1, SETUP_STEPS - 1) }
  if (id === 'ob-back') return { step: Math.max(step - 1, 0) }
  if (id === 'ob-finish') return { step: SETUP_STEPS, finish: true }
  if (id === 'ob-done' || id === 'ob-close') return { step: null, finish: true }
  if (id.startsWith('ob-step:') || id.startsWith('ob-edit:')) {
    const n = Number(id.slice(8).split('.')[0])
    // The rail's Done row (n === SETUP_STEPS) opens the Done page without finishing.
    return Number.isInteger(n) && n >= 0 && n <= SETUP_STEPS ? { step: n } : null
  }
  return null
}

