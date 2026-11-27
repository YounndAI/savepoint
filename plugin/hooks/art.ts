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

// Aura art preparation. Pure: no engine imports, nothing that takes $.
//
// 1. classify: every inline style="..." becomes a generated class rule in the
//    art's own <style>. The desktop draws a band Svg as an image, where
//    class-rule animations loop and inline-style animations do not.
// 2. compose: one image per state change, holding the outgoing aura (fading
//    out) and the incoming one (its own entrance, then its loop). The source
//    stays the same until the next change, so the image never reloads mid-loop.

import { iconPath, palette, shadowDefs, svgRoot } from './svg-kit'

export const ART_W = 360 // the art's viewBox: every aura file is 360 x 30 (12:1)
export const ART_H = 30
export const EXIT_MS = 600

// Inline styles to class rules. Specificity (0,4,0) keeps them above the
// art's own single-class rules, as an inline style was; they stay normal
// declarations, so animations still override them.
export function classify(svg: string): string {
  // The root <svg>'s own class names the art (most end in "-root"; six do not).
  const root = /class="([^"\s]+)/.exec(/<svg[^>]*>/.exec(svg)?.[0] ?? '')?.[1]
  if (!root) return svg
  const byStyle = new Map<string, string>()
  const body = svg.replace(/<([a-zA-Z][\w:-]*)(\s[^<>]*?)?(\/?)>/g, (tag, name: string, attrs: string | undefined, close: string) => {
    if (!attrs || !/\sstyle="/.test(attrs)) return tag
    const style = /\sstyle="([^"]*)"/.exec(attrs)?.[1] ?? ''
    let cls = byStyle.get(style)
    if (cls === undefined) {
      cls = `${root}-s${byStyle.size}`
      byStyle.set(style, cls)
    }
    let rest = attrs.replace(/\sstyle="[^"]*"/, '')
    rest = /\sclass="/.test(rest) ? rest.replace(/\sclass="([^"]*)"/, (_m, c: string) => ` class="${c} ${cls}"`) : `${rest} class="${cls}"`
    return `<${name}${rest}${close}>`
  })
  if (byStyle.size === 0) return svg
  const rules = [...byStyle].map(([style, cls]) => `.${root} .${cls}.${cls}.${cls}{${style}}`).join('')
  return body.includes('</style>') ? body.replace('</style>', `${rules}</style>`) : body.replace(/(<svg[^>]*>)/, `$1<style>${rules}</style>`)
}

// The art inside its root <svg>, as a <g> carrying the root's class, so its
// own scoped rules (".x-root *") keep applying inside a wrapper.
export function inner(svg: string): string | null {
  const open = /<svg[^>]*>/.exec(svg)
  const end = svg.lastIndexOf('</svg>')
  if (!open || end < 0) return null
  const root = /class="([^"]*)"/.exec(open[0])?.[1] ?? ''
  return `<g class="${root}">${svg.slice(open.index + open[0].length, end)}</g>`
}

export const CLEAR_FADE = 100 // px over which the aura fades in after the text

// Right-anchored at full band height: narrower than 12:1 crops the art's
// left side (slice), wider leaves it empty (meet). `clearLeft` keeps the
// first px clear of the text. A sandboxed frame must name one concrete colour
// scheme on a transparent background: a frame whose scheme differs from the
// app's paints an opaque box. `fade` over its width uses an ease-in curve.
export function compose(prev: string | null, next: string, width: number, height: number, isMotion: boolean, scheme: 'dark' | 'light' = 'dark', clearLeft = 0, fade = CLEAR_FADE, rim = ''): string {
  const a = next === '' ? '' : (inner(next) ?? '')
  const b = prev !== null && isMotion ? inner(prev) : null
  const fit = width < (ART_W * height) / ART_H ? 'slice' : 'meet'
  const exit = b
    ? `@keyframes sp-out{0%{opacity:1;transform:translateY(0)}100%{opacity:0;transform:translateY(-2px);visibility:hidden}}.sp-out{animation:sp-out ${EXIT_MS}ms cubic-bezier(.4,0,.6,1) forwards}@media (prefers-reduced-motion:reduce){.sp-out{animation:none;display:none}}`
    : ''
  const css = `<style>:root,svg{color-scheme:${scheme};background:transparent}${exit}</style>`
  const span = Math.max(CLEAR_FADE, Math.min(fade, width))
  const clear = Math.max(0, Math.min(clearLeft, width - span))
  const isLong = span > CLEAR_FADE
  const stops = isLong
    ? '<stop offset="0" stop-color="#000"/><stop offset="0.3" stop-color="#141414"/><stop offset="0.55" stop-color="#4d4d4d"/><stop offset="0.8" stop-color="#b3b3b3"/><stop offset="1" stop-color="#fff"/>'
    : '<stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#fff"/>'
  const isMasked = clear > 0 || isLong
  const mask =
    isMasked
      ? `<defs><linearGradient id="sp-clr" gradientUnits="userSpaceOnUse" x1="${clear}" x2="${clear + span}" y1="0" y2="0">${stops}</linearGradient><mask id="sp-cm" maskUnits="userSpaceOnUse" x="0" y="0" width="${width}" height="${height}"><rect width="${width}" height="${height}" fill="url(#sp-clr)"/></mask></defs>`
      : ''
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" aria-hidden="true">` +
    css +
    mask +
    `<g${isMasked ? ' mask="url(#sp-cm)"' : ''}><svg x="0" y="0" width="${width}" height="${height}" viewBox="0 0 ${ART_W} ${ART_H}" preserveAspectRatio="xMaxYMid ${fit}">` +
    (b ? `<g class="sp-out">${b}</g>` : '') +
    a +
    '</svg></g>' +
    rim +
    '</svg>'
  )
}

// ---- The cache rim ----
// The rim never encodes the time left, so the aura frame's source changes
// only when the temperature does. Every motion is a class rule.
export type RimTemp = 'warm' | 'cooling' | 'cold'
// One cache colour everywhere: band rim, drawer ring and Requests clock.
// Light values reach 4.5:1 on the light panel (#f6f6f9) as text.
export const CACHE_HUE: Record<'ember' | 'frost', Record<'dark' | 'light', string>> = {
  ember: { dark: '#f08a3c', light: '#a8520f' },
  frost: { dark: '#7cc4ff', light: '#1f6aa8' },
}
export function cacheHueOf(temp: RimTemp, scheme: 'dark' | 'light') {
  return CACHE_HUE[temp === 'warm' ? 'ember' : 'frost'][scheme]
}
// Line and glow opacity.
const RIM: Record<RimTemp, Record<'dark' | 'light', [number, number]>> = {
  warm: { dark: [0.42, 0.21], light: [0.42, 0.15] },
  cooling: { dark: [0.45, 0.2], light: [0.42, 0.14] },
  cold: { dark: [0.28, 0], light: [0.28, 0] },
}
// The line sits this far above the picture's bottom, inside the band's 1 px border.
export const RIM_INSET = 2

export function rimSvg(temp: RimTemp | null, width: number, height: number, scheme: 'dark' | 'light', isMotion: boolean): string {
  if (temp === null || width < 40) return ''
  const [lineOp, glowOp] = RIM[temp][scheme]
  const col = cacheHueOf(temp, scheme)
  const x0 = 10
  const x1 = width - 10
  const yLine = height - RIM_INSET
  const css: string[] = []
  if (isMotion && temp === 'warm') css.push('@keyframes sp-rim-br{0%,100%{opacity:.55}50%{opacity:1}}.sp-rim-g{animation:sp-rim-br 6s cubic-bezier(.45,0,.55,1) infinite}')
  if (isMotion && temp === 'cooling') {
    css.push('@keyframes sp-rim-dr{0%{transform:translate(0,0);opacity:0}20%{opacity:1}80%{opacity:1}100%{transform:translate(-36px,-3px);opacity:0}}')
    for (let i = 0; i < 4; i++) css.push(`.sp-rim-s${i}{animation:sp-rim-dr 8s linear infinite;animation-delay:-${i * 2}s}`)
  }
  if (css.length) css.push('@media (prefers-reduced-motion:reduce){.sp-rim *{animation:none !important}}')
  const defs =
    `<defs><linearGradient id="sp-rim-h" gradientUnits="userSpaceOnUse" x1="${x0}" x2="${x1}" y1="0" y2="0"><stop offset="0" stop-color="${col}" stop-opacity="0"/><stop offset="0.18" stop-color="${col}" stop-opacity="1"/><stop offset="0.82" stop-color="${col}" stop-opacity="1"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient>` +
    `<linearGradient id="sp-rim-v" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity="0"/><stop offset="1" stop-color="${col}" stop-opacity="${glowOp}"/></linearGradient>` +
    `<linearGradient id="sp-rim-mh" gradientUnits="userSpaceOnUse" x1="${x0}" x2="${x1}" y1="0" y2="0"><stop offset="0" stop-color="#000"/><stop offset="0.18" stop-color="#fff"/><stop offset="0.82" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient>` +
    `<mask id="sp-rim-m" maskUnits="userSpaceOnUse" x="0" y="${yLine - 10}" width="${width}" height="12"><rect x="${x0}" y="${yLine - 10}" width="${x1 - x0}" height="12" fill="url(#sp-rim-mh)"/></mask></defs>`
  const body: string[] = []
  if (glowOp > 0) body.push(`<g${isMotion && temp === 'warm' ? ' class="sp-rim-g"' : ''}><rect x="${x0}" y="${yLine - 9}" width="${x1 - x0}" height="9" fill="url(#sp-rim-v)" mask="url(#sp-rim-m)"/></g>`)
  body.push(`<line x1="${x0}" y1="${yLine}" x2="${x1}" y2="${yLine}" stroke="url(#sp-rim-h)" stroke-width="1.4" opacity="${lineOp}"/>`)
  const at = (f: number) => Math.round(x0 + (x1 - x0) * f)
  if (temp === 'cooling') [0.3, 0.48, 0.66, 0.84].forEach((f, i) => body.push(`<circle${isMotion ? ` class="sp-rim-s${i}"` : ''} cx="${at(f)}" cy="${yLine - 3}" r="1.1" fill="${col}" opacity="0.45"/>`))
  if (temp === 'cold') [0.22, 0.41, 0.6, 0.79].forEach(f => body.push(`<path d="M${at(f) - 2} ${yLine - 3.5}h4 M${at(f)} ${yLine - 5.5}v4" stroke="${col}" stroke-width="1" stroke-linecap="round" opacity="0.3"/>`))
  return `${css.length ? `<style>${css.join('')}</style>` : ''}${defs}<g class="sp-rim" data-rim="${temp}">${body.join('')}</g>`
}

// A small animated picture (the state icon) for a sandboxed frame: one
// concrete scheme on a transparent background, and its motion paused while
// the band is still (motion off, or Claude working).
export function framed(svg: string, scheme: 'dark' | 'light', isMotion: boolean): string {
  const css = `<style>:root,svg{color-scheme:${scheme};background:transparent}${isMotion ? '' : '*{animation-play-state:paused !important}'}</style>`
  return svg.replace(/(<svg[^>]*>)/, `$1${css}`)
}

// The native button cannot carry a shadow, so this picture sits beneath it
// and the button, laid over it, keeps its clicks. A desktop button is about
// 7 px per character plus 21 px, 26 px tall.
export function pillShadow(label: string, scheme: 'dark' | 'light'): { svg: string; width: number; height: number } {
  const w = Math.round(label.length * 7 + 21)
  const h = 26
  const pad = 12
  const [a, b] = scheme === 'dark' ? [0.4, 0.22] : [0.14, 0.08]
  const fill = scheme === 'dark' ? '#f4f4f6' : '#1c1c20'
  const width = w + pad * 2
  const height = h + pad * 2
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `<defs><filter id="ps" x="-30%" y="-60%" width="160%" height="220%"><feDropShadow dx="0" dy="1" stdDeviation="0.5" flood-color="#000" flood-opacity="${a}"/><feDropShadow dx="0" dy="3" stdDeviation="5" flood-color="#000" flood-opacity="${b}"/></filter></defs>` +
    `<rect x="${pad}" y="${pad}" width="${w}" height="${h}" rx="6" fill="${fill}" filter="url(#ps)"/></svg>`
  return { svg, width, height }
}

// ---- H2 assets: a thread that ends in an icon tile ----
// One picture language for empty states, the Export and Settle cards and the
// onboarding welcome and Language step. Accent for the thread and tile;
// green only for agreement and health, amber only for a conflict waiting.
export type ThreadKind = 'welcome' | 'language' | 'nosaves' | 'noconflicts' | 'healthy' | 'doctor' | 'export' | 'settle'
type ArtInk = { t2: string; ctl: string; ctlE: string; acc: string; accF: string; accS: string; tint: { g: [string, string]; a: [string, string] } }

// Glyphs the kit does not carry yet; iconPath() wins once it has them.
const THREAD_GLYPH_FALLBACK: Record<string, string> = {
  globe: 'M12 3a9 9 0 1 1 0 18a9 9 0 1 1 0-18z M3 12h18 M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9 M12 3c-2.5 2.5-3.5 5.5-3.5 9s1 6.5 3.5 9',
  pulse: 'M3 12h4l2-5 3 10 2-5h7',
}
const THREAD_GLYPH: Record<ThreadKind, string> = { welcome: 'save', language: 'globe', nosaves: 'note', noconflicts: 'scale', healthy: 'done', doctor: 'pulse', export: 'send', settle: 'scale' }
export function threadGlyph(kind: ThreadKind) {
  const name = THREAD_GLYPH[kind]
  return iconPath(name) ?? THREAD_GLYPH_FALLBACK[name] ?? ''
}

// Pure: the art inside a box (x, y, w, h), as SVG parts for a picture that
// already holds the kit's shadow filter (#sh). The tile sits at the right end.
export function threadArtBody(kind: ThreadKind, ink: ArtInk, x: number, y: number, w: number, h: number) {
  const cy = y + h / 2
  const x0 = x + 8
  const S = Math.min(h * 0.46, 48)
  const tone: [string, string] = kind === 'healthy' || kind === 'noconflicts' ? ink.tint.g : kind === 'settle' ? ink.tint.a : [ink.accS, ink.acc]
  const tx = x + w - 8 - S / 2
  const xe = tx - S / 2
  const mid = (x0 + xe) / 2
  const r1 = (n: number) => Math.round(n * 10) / 10
  const line = (d: string, extra = '', c = ink.accF) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round"${extra ? ` ${extra}` : ''}></path>`
  const dot = (cx: number, r: number, f = ink.accF) => `<circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r}" fill="${f}"></circle>`
  const isEmpty = kind === 'nosaves'
  const k = (S * 0.5) / 24
  const glyph = `<g transform="translate(${r1(tx - S * 0.25)} ${r1(cy - S * 0.25)}) scale(${k.toFixed(3)})"><path d="${threadGlyph(kind)}" fill="none" stroke="${isEmpty ? ink.t2 : tone[1]}" stroke-width="${(2 / k).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round"></path></g>`
  const tile =
    `<rect x="${r1(tx - S / 2)}" y="${r1(cy - S / 2)}" width="${r1(S)}" height="${r1(S)}" rx="${r1(S * 0.26)}" fill="${ink.ctl}" stroke="${isEmpty ? ink.acc : ink.ctlE}"${isEmpty ? ' stroke-dasharray="3 3" stroke-opacity="0.7"' : ' filter="url(#sh)"'}></rect>` +
    (isEmpty ? '' : `<rect x="${r1(tx - S / 2 + 4)}" y="${r1(cy - S / 2 + 4)}" width="${r1(S - 8)}" height="${r1(S - 8)}" rx="${r1(S * 0.2)}" fill="${tone[0]}"></rect>`) +
    glyph
  const at = (f: number) => x0 + (xe - x0) * f
  let o = ''
  switch (kind) {
    case 'welcome':
      o = line(`M${r1(x0)} ${r1(cy)}H${r1(xe)}`) + dot(at(0.33), 3) + dot(at(0.66), 3)
      break
    case 'language': {
      const marks = ['A', '文', 'é']
      o = line(`M${r1(x0)} ${r1(cy)}H${r1(xe)}`) + [0.15, 0.5, 0.85].map((f, i) => dot(at(f), 3.5) + `<text x="${r1(at(f))}" y="${r1(cy - 16)}" font-size="18" font-weight="${i === 0 ? 600 : 400}" fill="${i === 0 ? ink.acc : ink.t2}" text-anchor="middle" font-family="Segoe UI, system-ui, sans-serif">${marks[i]}</text>`).join('')
      break
    }
    case 'nosaves':
      o = line(`M${r1(x0)} ${r1(cy)}H${r1(xe - 6)}`, 'stroke-dasharray="2 7" stroke-opacity="0.6"')
      break
    case 'noconflicts':
      o = line(`M${r1(x0)} ${r1(cy - 18)}C${r1(mid - 30)} ${r1(cy - 18)} ${r1(mid - 20)} ${r1(cy)} ${r1(mid)} ${r1(cy)}`) + line(`M${r1(x0)} ${r1(cy + 18)}C${r1(mid - 30)} ${r1(cy + 18)} ${r1(mid - 20)} ${r1(cy)} ${r1(mid)} ${r1(cy)}`) + line(`M${r1(mid)} ${r1(cy)}H${r1(xe)}`)
      break
    case 'healthy':
      o = line(`M${r1(x0)} ${r1(cy)}H${r1(xe)}`) + dot(mid, 3, ink.tint.g[1])
      break
    case 'doctor':
      o = line(`M${r1(x0)} ${r1(cy)}H${r1(mid - 20)}l7-14 9 26 7-12H${r1(xe)}`)
      break
    case 'export':
      o = line(`M${r1(x0)} ${r1(cy)}H${r1(mid)}`) + line(`M${r1(mid)} ${r1(cy)}H${r1(xe)}`, 'stroke-dasharray="3 5"') + dot(mid, 4)
      break
    case 'settle':
      o = line(`M${r1(x0)} ${r1(cy - 16)}C${r1(mid - 30)} ${r1(cy - 16)} ${r1(mid - 20)} ${r1(cy + 16)} ${r1(mid)} ${r1(cy)}`, '', ink.tint.a[1]) + line(`M${r1(x0)} ${r1(cy + 16)}C${r1(mid - 30)} ${r1(cy + 16)} ${r1(mid - 20)} ${r1(cy - 16)} ${r1(mid)} ${r1(cy)}`) + line(`M${r1(mid)} ${r1(cy)}H${r1(xe)}`)
      break
  }
  return o + tile
}

// Pure: the art as its own picture (w x h, transparent, one scheme), for a
// surface that draws it alone: the onboarding steps, a dock tile.
export function threadArt(kind: ThreadKind, scheme: 'dark' | 'light', w: number, h: number) {
  const p = palette(scheme)
  return svgRoot(w, h, p, shadowDefs(p) + threadArtBody(kind, p, 0, 0, w, h))
}

