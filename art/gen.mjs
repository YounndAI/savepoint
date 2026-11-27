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

// savepoint aura round 6: every state's effect fills the band top to bottom.
// Layout A: 360 x 30 viewBox (12:1), right-anchored,
// left fade kept. Drawn 768 x 64 on desktop (band measured 64 px).
// Rules: every animation is a class rule (desktop drops inline styles);
// an entrance (class -e, staggered) then infinite loops; the still variant
// drops the entrance and pauses each loop at a mid-cycle frame. Light theme
// uses deeper inks of the same hue (docs/tokens.md), never just dimmer.
// usage: node art/gen.mjs plugin/art/final [state ...]
import { mkdirSync, writeFileSync } from 'node:fs'

const out = process.argv[2]
const only = process.argv.slice(3)
mkdirSync(out, { recursive: true })

// ------------------------------------------------------------------ helpers
function rng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const f = n => +(+n).toFixed(2)
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
const hex = c => '#' + c.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')
const mix = (a, b, t) => hex(rgb(a).map((v, i) => v + (rgb(b)[i] - v) * t))

// Hues from docs/tokens.md.
const HUE = {
  unsaved: '#cfc4b4', 'save-due': '#a7c98f', saving: '#c3b8ff', checking: '#b9c4ff', compacting: '#9fd0d6',
  'handing-off': '#d3b3ff', held: '#a7c98f', paused: '#a9adb8', restored: '#9fe0b8', 'suggest-fresh': '#b3a6ff',
  warming: '#f08a3c', cooling: '#a9c3d6', asleep: '#7cc4ff', failed: '#e89a92', saved: '#e6e8ee',
}

// main: the effect; hi: bright detail; top: brightest point; deep: body ink;
// k: opacity scale for washes and glows.
function pal(hue, scheme) {
  return scheme === 'dark'
    ? { main: hue, hi: mix(hue, '#ffffff', 0.45), top: mix(hue, '#ffffff', 0.82), deep: mix(hue, '#000000', 0.45), k: 1, dark: true }
    : { main: mix(hue, '#000000', 0.3), hi: mix(hue, '#000000', 0.46), top: mix(hue, '#000000', 0.6), deep: mix(hue, '#000000', 0.18), k: 0.85, dark: false }
}

function art(P, build, p, still, seed) {
  const css = []
  const add = s => css.push(s)
  const defs = []
  const def = s => defs.push(s)
  const r = rng(seed)
  const R = (a, b) => a + r() * (b - a)
  const body = build({ P, add, def, p, r, R })
  const base =
    `.${P}-root *{transform-box:fill-box;transform-origin:center}` +
    (still
      ? `.${P}-root *{animation-play-state:paused !important}.${P}-root .${P}-e{animation:none !important}`
      : `@keyframes ${P}-e{0%{opacity:0;transform:translateY(2px)}100%{opacity:1;transform:translateY(0)}}.${P}-e{animation:${P}-e .7s cubic-bezier(.3,.1,.3,1) both}` +
        [0, 1, 2, 3, 4, 5, 6].map(i => `.${P}-d${i}{animation-delay:${f(i * 0.09)}s}`).join('')) +
    `@media (prefers-reduced-motion:reduce){.${P}-root *{animation:none !important}}`
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" class="${P}-root" width="440" height="64" viewBox="0 0 360 30" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">` +
    `<style>${base}${css.join('')}</style>` +
    `<defs><linearGradient id="${P}-fm" x1="0" x2="1" y1="0" y2="0"><stop offset=".45" stop-color="#000"/><stop offset=".66" stop-color="#fff"/><stop offset=".93" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient>` +
    `<mask id="${P}-m" maskUnits="userSpaceOnUse" x="0" y="0" width="360" height="30"><rect width="360" height="30" fill="url(#${P}-fm)"/></mask>${defs.join('')}</defs>` +
    `<g mask="url(#${P}-m)">${body}</g></svg>`
  )
}

const L = (P, i, inner) => `<g class="${P}-e ${P}-d${i}">${inner}</g>`
const EASE = 'cubic-bezier(.45,0,.55,1)'

// A full-height wash, `from` the edge it is strongest at.
function wash(c, id, color, a, b, from = 'bottom') {
  const [y1, y2] = from === 'bottom' ? [1, 0] : from === 'top' ? [0, 1] : [0, 1]
  if (from === 'edges') {
    c.def(`<linearGradient id="${c.P}-${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity="${f(a * c.p.k)}"/><stop offset=".5" stop-color="${color}" stop-opacity="${f(b * c.p.k)}"/><stop offset="1" stop-color="${color}" stop-opacity="${f(a * c.p.k)}"/></linearGradient>`)
  } else {
    c.def(`<linearGradient id="${c.P}-${id}" x1="0" y1="${y1}" x2="0" y2="${y2}"><stop offset="0" stop-color="${color}" stop-opacity="${f(a * c.p.k)}"/><stop offset="1" stop-color="${color}" stop-opacity="${f(b * c.p.k)}"/></linearGradient>`)
  }
  return `<rect class="${c.P}-${id}" width="360" height="30" fill="url(#${c.P}-${id})"/>`
}

// Breathing opacity on a class.
function breathe(c, cls, dur, lo = 0.7, hi = 1, delay = 0) {
  c.add(`@keyframes ${c.P}-br${cls}{0%,100%{opacity:${lo}}50%{opacity:${hi}}}.${c.P}-${cls}{animation:${c.P}-br${cls} ${dur}s ${EASE} ${delay}s infinite}`)
}

// A soft radial glow, taller than the band so it reaches both edges.
function glow(c, id, cx, cy, rx, ry, color, a) {
  c.def(`<radialGradient id="${c.P}-${id}"><stop offset="0" stop-color="${color}" stop-opacity="${f(a * c.p.k)}"/><stop offset=".55" stop-color="${color}" stop-opacity="${f(a * 0.35 * c.p.k)}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`)
  return `<ellipse class="${c.P}-${id}" cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="url(#${c.P}-${id})"/>`
}

// A wave body rising from the bottom edge; slides by whole periods.
function wave(y, amp, per, from = 0, to = 460) {
  let d = `M${from} 31 L${from} ${y}`
  for (let x = from; x < to; x += per) d += ` q${per / 4} ${-amp} ${per / 2} 0 t${per / 2} 0`
  return `${d} L${to} 31Z`
}
function body(c, id, y, amp, fill, dur, dir, op, bob) {
  const { P, add } = c
  add(`@keyframes ${P}-${id}s{from{transform:translateX(${dir > 0 ? 0 : -80}px)}to{transform:translateX(${dir > 0 ? -80 : 0}px)}}.${P}-${id}s{animation:${P}-${id}s ${dur}s linear infinite}`)
  add(`@keyframes ${P}-${id}b{0%,100%{transform:translateY(0)}50%{transform:translateY(${-bob}px)}}.${P}-${id}b{animation:${P}-${id}b ${f(dur * 0.6)}s ${EASE} infinite}`)
  return `<g class="${P}-${id}b"><path class="${P}-${id}s" d="${wave(y, amp, 40)}" fill="${fill}" opacity="${op}"/></g>`
}

// n particles, each its own keyframes: moves by (dx, dy), fades in and out,
// scales s0 -> s1. `shape(x, y, size, cls)` draws one.
function drift(c, id, n, o) {
  const { P, add, R } = c
  let s = ''
  for (let i = 0; i < n; i++) {
    const x = f(R(...o.x))
    const y = f(R(...o.y))
    const dx = f(R(...(o.dx ?? [0, 0])))
    const dy = f(R(...(o.dy ?? [0, 0])))
    const d = f(R(...o.dur))
    const size = f(R(...o.size))
    const pk = o.peak ?? 0.9
    const s0 = o.s0 ?? 1
    const s1 = o.s1 ?? 1
    const mid = o.mid ? `50%{transform:translate(${f(dx * 0.5 + R(...o.mid))}px,${f(dy * 0.5)}px) scale(${f((s0 + s1) / 2)})}` : ''
    const fadeIn = o.fadeIn ?? 15
    const fadeOut = o.fadeOut ?? 80
    add(`@keyframes ${P}-${id}${i}{0%{transform:translate(0,0) scale(${s0});opacity:0}${fadeIn}%{opacity:${pk}}${mid}${fadeOut}%{opacity:${f(pk * 0.8)}}100%{transform:translate(${dx}px,${dy}px) scale(${s1});opacity:0}}.${P}-${id}${i}{animation:${P}-${id}${i} ${d}s ${o.ease ?? 'linear'} ${f(-R(0, d))}s infinite}`)
    s += o.shape(x, y, size, `${P}-${id}${i}`, i)
  }
  return s
}

const dot = color => (x, y, s, cls) => `<circle class="${cls}" cx="${x}" cy="${y}" r="${s}" fill="${typeof color === 'function' ? color() : color}"/>`
const star4 = color => (x, y, s, cls) => `<path class="${cls}" fill="${color}" d="M${x} ${f(y - s)}C${f(x + s * 0.08)} ${f(y - s * 0.3)} ${f(x + s * 0.3)} ${f(y - s * 0.08)} ${f(x + s)} ${y}C${f(x + s * 0.3)} ${f(y + s * 0.08)} ${f(x + s * 0.08)} ${f(y + s * 0.3)} ${x} ${f(y + s)}C${f(x - s * 0.08)} ${f(y + s * 0.3)} ${f(x - s * 0.3)} ${f(y + s * 0.08)} ${f(x - s)} ${y}C${f(x - s * 0.3)} ${f(y - s * 0.08)} ${f(x - s * 0.08)} ${f(y - s * 0.3)} ${x} ${f(y - s)}Z"/>`
const plus = color => (x, y, s, cls) => `<path class="${cls}" d="M${x} ${f(y - s)}V${f(y + s)}M${f(x - s)} ${y}H${f(x + s)}" stroke="${color}" stroke-width="${f(s * 0.42)}" stroke-linecap="round"/>`
const flake = color => (x, y, s, cls) => `<path class="${cls}" d="M${x} ${f(y - s)}V${f(y + s)}M${f(x - s * 0.87)} ${f(y - s / 2)}L${f(x + s * 0.87)} ${f(y + s / 2)}M${f(x - s * 0.87)} ${f(y + s / 2)}L${f(x + s * 0.87)} ${f(y - s / 2)}" stroke="${color}" stroke-width="${f(Math.max(0.2, s * 0.2))}" stroke-linecap="round"/>`

// ------------------------------------------------------------------ states
const S = {}

// Embers (picked 2026-11-21, over the brighter lava): a low dark glow along
// the bottom edge, embers rising slowly through the height.
S.warming = c => {
  const { P, def, p } = c
  const D = p.dark
  def(`<linearGradient id="${P}-low" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.main}" stop-opacity=".35"/><stop offset="1" stop-color="${D ? '#8a3a14' : p.hi}" stop-opacity=".75"/></linearGradient>`)
  breathe(c, 'heat', 8, 0.75, 1)
  let s = L(P, 0, wash(c, 'heat', p.main, 0.42, 0.04))
  s += L(P, 1, body(c, 'lo', 24.5, 1.2, `url(#${P}-low)`, 22, 1, 0.8, 0.6))
  s += L(P, 2, drift(c, 'e', 20, { x: [130, 355], y: [24, 29], dx: [-6, 6], dy: [-30, -18], mid: [-3, 3], dur: [7, 12], size: [0.3, 0.6], peak: 0.8, ease: 'cubic-bezier(.3,.2,.6,1)', shape: dot(D ? '#ffcf96' : p.top) }))
  return s
}

// Mana channel (approved pilot).
S.saving = c => {
  const { P, add, def, p, r, R } = c
  const D = p.dark
  const cx = 318
  const cy = 15
  def(`<radialGradient id="${P}-core"><stop offset="0" stop-color="${D ? '#ffffff' : p.top}"/><stop offset=".35" stop-color="${D ? '#f6f3ff' : p.hi}"/><stop offset=".7" stop-color="${p.main}" stop-opacity=".6"/><stop offset="1" stop-color="${p.main}" stop-opacity="0"/></radialGradient>`)
  def(`<linearGradient id="${P}-wash" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${D ? '#7d6ee0' : p.main}" stop-opacity="0"/><stop offset="1" stop-color="${D ? '#7d6ee0' : p.main}" stop-opacity="${f(0.22 * p.k)}"/></linearGradient>`)
  breathe(c, 'wash', 3.7, 0.7, 1)
  add(`@keyframes ${P}-halo{0%,100%{transform:scale(.9);opacity:.75}55%{transform:scale(1.08);opacity:1}}.${P}-halo{animation:${P}-halo 3.7s ${EASE} infinite}`)
  let s = L(P, 0, `<rect class="${P}-wash" width="360" height="30" fill="url(#${P}-wash)"/>` + glow(c, 'halo', cx, cy, 70, 22, D ? '#b8aef0' : p.main, 0.55))
  let streams = ''
  ;[0.5, 4, 8, 12, 18, 22, 26, 29.5].forEach((y0, i) => {
    const x0 = f(110 + r() * 60)
    const d = f(1.4 + r() * 1.3)
    add(`@keyframes ${P}-fw${i}{to{stroke-dashoffset:-${i % 2 ? 18 : 24}}}.${P}-s${i}{animation:${P}-fw${i} ${d}s linear infinite}`)
    streams += `<path class="${P}-s${i}" d="M${x0} ${y0} C${f(x0 + 70 + r() * 30)} ${y0} ${f(cx - 40 - r() * 20)} ${f(cy + (y0 - cy) * 0.25)} ${cx} ${cy}" fill="none" stroke="${p.main}" stroke-width="${f(0.3 + r() * 0.4)}" stroke-linecap="round" stroke-dasharray="${i % 2 ? '1.5 7.5' : '3 9'}" opacity="${f(0.35 + r() * 0.3)}"/>`
  })
  s += L(P, 1, streams)
  let motes = ''
  for (let i = 0; i < 28; i++) {
    const x = f(140 + r() * 160)
    const y = f(0.5 + r() * 29)
    const d = f(2.2 + r() * 2.4)
    add(`@keyframes ${P}-p${i}{0%{transform:translate(0,0) scale(.5);opacity:0}20%{opacity:1;transform:translate(${f((cx - x) * 0.12)}px,${f((cy - y) * 0.05)}px) scale(1.1)}100%{transform:translate(${f(cx - x)}px,${f(cy - y)}px) scale(.2);opacity:0}}.${P}-p${i}{animation:${P}-p${i} ${d}s cubic-bezier(.55,0,.85,.4) ${f(-r() * d)}s infinite}`)
    motes += `<circle class="${P}-p${i}" cx="${x}" cy="${y}" r="${f(0.35 + r() * 0.45)}" fill="${r() > 0.3 ? (D ? '#e4deff' : p.hi) : D ? '#ffffff' : p.top}"/>`
  }
  s += L(P, 2, motes)
  add(`@keyframes ${P}-ring{0%{transform:scale(.3);opacity:0}15%{opacity:.6}100%{transform:scale(4.2);opacity:0}}`)
  let rings = ''
  for (let i = 0; i < 3; i++) {
    add(`.${P}-r${i}{animation:${P}-ring 3.7s cubic-bezier(.1,.6,.3,1) ${f(-i * 1.23)}s infinite}`)
    rings += `<circle class="${P}-r${i}" cx="${cx}" cy="${cy}" r="4.5" fill="none" stroke="${D ? '#cac2f4' : p.hi}" stroke-width=".35"/>`
  }
  s += L(P, 3, rings)
  add(`@keyframes ${P}-core{0%,100%{transform:scale(.88);opacity:.85}52%{transform:scale(1.18);opacity:1}}.${P}-core{animation:${P}-core 3.7s ${EASE} -.6s infinite}@keyframes ${P}-spin{to{transform:rotate(360deg)}}.${P}-star{animation:${P}-spin 9s linear infinite}`)
  s += L(P, 4, `<circle class="${P}-core" cx="${cx}" cy="${cy}" r="8" fill="url(#${P}-core)"/>` + star4(D ? '#ffffff' : p.top)(cx, cy, 3.2, `${P}-star`))
  return s
}

// Dream drift plus frost (approved pilot).
S.asleep = c => {
  const { P, add, def, p, r, R } = c
  const D = p.dark
  const ice = D ? '#e8f6ff' : p.hi
  def(`<linearGradient id="${P}-ice" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${ice}" stop-opacity="${D ? 0.6 : 0.5}"/><stop offset="1" stop-color="${p.main}" stop-opacity=".08"/></linearGradient>`)
  def(`<linearGradient id="${P}-iceb" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="${ice}" stop-opacity="${D ? 0.55 : 0.45}"/><stop offset="1" stop-color="${p.main}" stop-opacity=".08"/></linearGradient>`)
  breathe(c, 'night', 6)
  breathe(c, 'moon', 7.5, 0.7, 1, -2)
  let s = L(P, 0, wash(c, 'night', D ? '#2f5c80' : p.main, 0.34, 0.12, 'edges') + glow(c, 'moon', 320, 15, 46, 20, D ? '#bfe3ff' : p.main, 0.4))
  const fringe = top => {
    const e = top ? 0 : 30
    const dir = top ? 1 : -1
    let d = `M100 ${e} L100 ${f(e + dir * 0.6)}`
    let x = 100
    while (x < 360) {
      const w = 7 + r() * 12
      const ny = e + dir * (0.8 + r() * (x > 230 ? 4.2 : 2.2))
      d += ` Q${f(x + w / 2)} ${f(ny + dir * (0.6 + r() * 1.4))} ${f(x + w)} ${f(ny)}`
      x += w
    }
    return `${d} L${f(x)} ${e}Z`
  }
  add(`@keyframes ${P}-creep{0%,100%{transform:scaleY(.7)}50%{transform:scaleY(1.12)}}.${P}-ft{transform-origin:50% 0;animation:${P}-creep 9s ${EASE} infinite}.${P}-fb{transform-origin:50% 100%;animation:${P}-creep 9s ${EASE} -4.5s infinite}`)
  s += L(P, 1, `<path class="${P}-ft" d="${fringe(true)}" fill="url(#${P}-ice)" opacity=".8"/><path class="${P}-fb" d="${fringe(false)}" fill="url(#${P}-iceb)" opacity=".8"/>`)
  add(`@keyframes ${P}-tw{0%,100%{transform:scale(.55) rotate(0deg);opacity:.35}50%{transform:scale(1.05) rotate(20deg);opacity:1}}`)
  let cr = ''
  for (let i = 0; i < 12; i++) {
    const d = f(2.8 + r() * 3)
    add(`.${P}-c${i}{animation:${P}-tw ${d}s ${EASE} ${f(-r() * d)}s infinite}`)
    cr += flake(ice)(f(150 + r() * 205), f(i % 2 ? 1.5 + r() * 4 : 24.5 + r() * 4), f(0.9 + r() * 1.1), `${P}-c${i}`)
  }
  s += L(P, 2, cr)
  let zs = ''
  for (let i = 0; i < 13; i++) {
    const x = f(160 + r() * 185)
    const k = f(0.55 + r() * 0.7)
    const d = f(6 + r() * 4.5)
    const sway = f(3 + r() * 5)
    add(`@keyframes ${P}-z${i}{0%{transform:translate(0,0) scale(.6) rotate(-8deg);opacity:0}15%{opacity:.95}50%{transform:translate(${sway}px,-13px) scale(1) rotate(6deg)}85%{opacity:.75}100%{transform:translate(${-sway / 2}px,-26px) scale(1.25) rotate(-4deg);opacity:0}}.${P}-z${i}{animation:${P}-z${i} ${d}s cubic-bezier(.4,0,.6,1) ${f(-r() * d)}s infinite}`)
    zs += `<path class="${P}-z${i}" d="M${x} 26.5h${f(3 * k)}l${f(-3 * k)} ${f(3.4 * k)}h${f(3 * k)}" fill="none" stroke="${r() > 0.5 ? (D ? '#9fd6ff' : p.main) : D ? '#cfeaff' : p.hi}" stroke-width="${f(0.45 + k * 0.2)}" stroke-linecap="round" stroke-linejoin="round"/>`
  }
  s += L(P, 3, zs)
  s += L(P, 4, drift(c, 'n', 20, { x: [130, 355], y: [-0.5, -0.5], dx: [-4, 4], dy: [31, 31], mid: [-3, 3], dur: [5, 10], size: [0.3, 0.65], peak: 0.8, fadeIn: 12, fadeOut: 90, shape: dot(ice) }))
  return s
}

// Settling dust (picked 2026-11-21): specks fall slowly and gather in a
// faint layer along the bottom edge, unsaved work piling up.
S.unsaved = c => {
  const { P, def, p } = c
  def(`<linearGradient id="${P}-sed" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.hi}" stop-opacity=".35"/><stop offset="1" stop-color="${p.main}" stop-opacity=".55"/></linearGradient>`)
  breathe(c, 'uw', 7, 0.8, 1)
  let s = L(P, 0, wash(c, 'uw', p.main, 0.24, 0.06))
  s += L(P, 1, drift(c, 'f', 44, { x: [130, 355], y: [-1, 2], dx: [-4, 4], dy: [24, 28], mid: [-3, 3], dur: [9, 15], size: [0.25, 0.6], peak: 0.85, fadeIn: 12, fadeOut: 88, ease: 'cubic-bezier(.3,0,.6,1)', shape: dot(p.hi) }))
  breathe(c, 'sedb', 6, 0.7, 1)
  s += L(P, 2, `<g class="${P}-sedb">${body(c, 'sd', 27.2, 0.7, `url(#${P}-sed)`, 30, 1, 0.75, 0.4)}</g>`)
  return s
}

// Bog rising: a murky green body swells from the bottom, slow bubbles climb
// to the top edge, the glow breathes (attention, but calm).
S['save-due'] = c => {
  const { P, def, p } = c
  def(`<linearGradient id="${P}-bog" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.hi}" stop-opacity=".6"/><stop offset="1" stop-color="${p.deep}" stop-opacity=".9"/></linearGradient>`)
  breathe(c, 'bw', 2.8, 0.65, 1)
  let s = L(P, 0, wash(c, 'bw', p.main, 0.5, 0.12))
  s += L(P, 1, body(c, 'g1', 14, 2, `url(#${P}-bog)`, 12, 1, 0.45, 2.2))
  s += L(P, 2, body(c, 'g2', 20, 1.5, `url(#${P}-bog)`, 9, -1, 0.75, 1.4))
  s += L(P, 3, drift(c, 'u', 18, { x: [130, 355], y: [25, 29], dx: [-2, 2], dy: [-29, -18], dur: [5, 8.5], size: [0.6, 1.8], s0: 0.5, s1: 1.15, peak: 0.85, ease: 'cubic-bezier(.3,.2,.6,1)', shape: (x, y, s, cls) => `<circle class="${cls}" cx="${x}" cy="${y}" r="${s}" fill="none" stroke="${p.hi}" stroke-width=".35"/>` }))
  s += L(P, 4, drift(c, 's', 16, { x: [130, 355], y: [6, 28], dx: [-5, 5], dy: [-10, -4], dur: [4, 7], size: [0.25, 0.5], shape: dot(p.top) }))
  return s
}

// Lens pass: a lens sweeps right to left across the full height, the scan
// lines it crosses light up, glints twinkle behind it.
S.checking = c => {
  const { P, add, def, p } = c
  def(`<linearGradient id="${P}-beam" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${p.hi}" stop-opacity="0"/><stop offset=".5" stop-color="${p.hi}" stop-opacity="${f(0.7 * p.k)}"/><stop offset="1" stop-color="${p.hi}" stop-opacity="0"/></linearGradient>`)
  breathe(c, 'cw', 4, 0.7, 1)
  let s = L(P, 0, wash(c, 'cw', p.main, 0.22, 0.22, 'edges'))
  let lines = ''
  for (let y = 1.5; y < 30; y += 3) lines += `<line x1="100" x2="360" y1="${y}" y2="${y}" stroke="${p.main}" stroke-width=".22" opacity=".22"/>`
  s += L(P, 1, lines)
  add(`@keyframes ${P}-sweep{0%{transform:translateX(0)}50%{transform:translateX(-190px)}100%{transform:translateX(0)}}.${P}-lens{animation:${P}-sweep 4.4s cubic-bezier(.6,0,.4,1) infinite}`)
  s += L(P, 2, `<g class="${P}-lens"><rect x="310" y="0" width="50" height="30" fill="url(#${P}-beam)"/><circle cx="335" cy="15" r="13.5" fill="${p.main}" opacity=".16"/><circle cx="335" cy="15" r="13.5" fill="none" stroke="${p.top}" stroke-width=".7" opacity=".95"/><path d="M328 9 A9 9 0 0 1 340 8" fill="none" stroke="${p.top}" stroke-width=".5" stroke-linecap="round" opacity=".8"/></g>`)
  s += L(P, 3, drift(c, 'g', 22, { x: [140, 355], y: [1, 29], dur: [1.6, 3.4], size: [0.5, 1.3], s0: 0.3, s1: 0.3, peak: 1, fadeIn: 40, fadeOut: 60, ease: EASE, shape: star4(p.top) }))
  return s
}

// Squeeze: chevrons from the top and bottom edges press toward the middle,
// particles are pulled into one line.
S.compacting = c => {
  const { P, add, p, R } = c
  breathe(c, 'kw', 3, 0.7, 1)
  let s = L(P, 0, wash(c, 'kw', p.main, 0.3, 0.08, 'edges'))
  let ch = ''
  add(`@keyframes ${P}-cd{0%{transform:translateY(0);opacity:0}25%{opacity:.85}100%{transform:translateY(9px);opacity:0}}@keyframes ${P}-cu{0%{transform:translateY(0);opacity:0}25%{opacity:.85}100%{transform:translateY(-9px);opacity:0}}`)
  for (let i = 0; i < 9; i++) {
    const x = f(150 + i * 24)
    const d = 2.4
    const delay = f(-(i % 3) * 0.8)
    add(`.${P}-a${i}{animation:${P}-cd ${d}s cubic-bezier(.5,0,.8,.6) ${delay}s infinite}.${P}-b${i}{animation:${P}-cu ${d}s cubic-bezier(.5,0,.8,.6) ${delay}s infinite}`)
    ch += `<path class="${P}-a${i}" d="M${f(x - 4)} 1.5 L${x} 5 L${f(x + 4)} 1.5" fill="none" stroke="${p.hi}" stroke-width=".55" stroke-linecap="round" stroke-linejoin="round"/>`
    ch += `<path class="${P}-b${i}" d="M${f(x - 4)} 28.5 L${x} 25 L${f(x + 4)} 28.5" fill="none" stroke="${p.hi}" stroke-width=".55" stroke-linecap="round" stroke-linejoin="round"/>`
  }
  s += L(P, 1, ch)
  let pts = ''
  for (let i = 0; i < 26; i++) {
    const x = f(R(130, 355))
    const top = i % 2 === 0
    const y = f(top ? R(0.5, 8) : R(22, 29.5))
    const d = f(R(1.8, 3.2))
    add(`@keyframes ${P}-q${i}{0%{transform:translate(0,0);opacity:0}20%{opacity:.9}100%{transform:translate(${f(R(-3, 3))}px,${f(15 - y)}px);opacity:0}}.${P}-q${i}{animation:${P}-q${i} ${d}s cubic-bezier(.55,0,.85,.4) ${f(-R(0, d))}s infinite}`)
    pts += `<circle class="${P}-q${i}" cx="${x}" cy="${y}" r="${f(R(0.3, 0.6))}" fill="${p.top}"/>`
  }
  s += L(P, 2, pts)
  breathe(c, 'mid', 1.2, 0.35, 0.9)
  s += L(P, 3, `<line class="${P}-mid" x1="120" x2="360" y1="15" y2="15" stroke="${p.hi}" stroke-width=".5" stroke-linecap="round"/>`)
  return s
}

// Buff carried out: streaks at every height flow right past a soft bar and
// leave the band.
S['handing-off'] = c => {
  const { P, p } = c
  breathe(c, 'hw', 3.2, 0.7, 1)
  let s = L(P, 0, wash(c, 'hw', p.main, 0.26, 0.26, 'edges') + glow(c, 'hg', 330, 15, 26, 22, p.main, 0.45))
  breathe(c, 'bar', 1.6, 0.4, 0.95)
  s += L(P, 1, `<rect class="${P}-bar" x="329" y="0" width="1.2" height="30" rx=".6" fill="${p.hi}"/>`)
  s += L(P, 2, drift(c, 'k', 34, { x: [120, 300], y: [0.8, 29.2], dx: [60, 110], dy: [0, 0], dur: [1.4, 2.8], size: [5, 14], peak: 1, fadeIn: 20, fadeOut: 70, ease: 'cubic-bezier(.5,0,.9,.6)', shape: (x, y, w, cls) => `<line class="${cls}" x1="${x}" x2="${f(x + w)}" y1="${y}" y2="${y}" stroke="${p.hi}" stroke-width=".6" stroke-linecap="round"/>` }))
  s += L(P, 3, drift(c, 'o', 18, { x: [150, 320], y: [1, 29], dx: [40, 80], dy: [-2, 2], dur: [1.8, 3.2], size: [0.3, 0.6], peak: 1, ease: 'cubic-bezier(.5,0,.9,.6)', shape: dot(p.top) }))
  return s
}

// The bog holds its breath: the body and its bubbles are frozen mid-rise,
// only a slow breath of light moves (no mark on the bog).
S.held = c => {
  const { P, def, p, R } = c
  def(`<linearGradient id="${P}-bog" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.hi}" stop-opacity=".6"/><stop offset="1" stop-color="${p.deep}" stop-opacity=".9"/></linearGradient>`)
  breathe(c, 'hb', 5, 0.55, 1)
  breathe(c, 'all', 5, 0.75, 1)
  let s = L(P, 0, wash(c, 'hb', p.main, 0.5, 0.14))
  let still = `<path d="${wave(14, 2, 40)}" fill="url(#${P}-bog)" opacity=".45"/><path d="${wave(20, 1.5, 40)}" fill="url(#${P}-bog)" opacity=".75"/>`
  for (let i = 0; i < 16; i++) still += `<circle cx="${f(R(130, 355))}" cy="${f(R(2, 26))}" r="${f(R(0.6, 1.8))}" fill="none" stroke="${p.hi}" stroke-width=".35" opacity="${f(R(0.4, 0.9))}"/>`
  s += L(P, 1, `<g class="${P}-all">${still}</g>`)
  s += L(P, 2, drift(c, 'gl', 10, { x: [140, 355], y: [2, 28], dur: [3.5, 6], size: [0.25, 0.5], peak: 0.8, fadeIn: 45, fadeOut: 55, ease: EASE, shape: dot(p.top) }))
  return s
}

// Paused: a desaturated haze, two fog banks crossing slowly, motes hanging.
S.paused = c => {
  const { P, def, p } = c
  def(`<radialGradient id="${P}-fog"><stop offset="0" stop-color="${p.main}" stop-opacity="1"/><stop offset="1" stop-color="${p.main}" stop-opacity="0"/></radialGradient>`)
  breathe(c, 'pw', 7, 0.75, 1)
  let s = L(P, 0, wash(c, 'pw', p.main, 0.22, 0.22, 'edges'))
  s += L(P, 1, drift(c, 'f', 3, { x: [180, 300], y: [6, 24], dx: [-30, 30], dy: [-3, 3], dur: [14, 20], size: [9, 13], peak: 0.35, fadeIn: 30, fadeOut: 70, ease: EASE, shape: (x, y, s, cls) => `<ellipse class="${cls}" cx="${x}" cy="${y}" rx="${f(s * 5)}" ry="${f(s * 1.3)}" fill="url(#${P}-fog)"/>` }))
  s += L(P, 2, drift(c, 'h', 22, { x: [130, 355], y: [1, 29], dx: [-2, 2], dy: [-2, 2], dur: [8, 12], size: [0.25, 0.5], peak: 0.6, fadeIn: 30, fadeOut: 70, ease: EASE, shape: dot(p.hi) }))
  return s
}

// Rain of arrows, big and small, falling the full height into a tray glow.
S.restored = c => {
  const { P, p } = c
  breathe(c, 'tray', 1.8, 0.45, 1)
  let s = L(P, 0, wash(c, 'rw', p.main, 0.4, 0.14) + `<rect class="${P}-tray" x="120" y="28.6" width="240" height="1.4" fill="${p.hi}" opacity=".7"/>`)
  const arrow = col => (x, y, s, cls) => `<path class="${cls}" d="M${x} ${f(y - s * 3)}V${y}M${f(x - s)} ${f(y - s)}L${x} ${y}L${f(x + s)} ${f(y - s)}" fill="none" stroke="${col}" stroke-width="${f(0.25 + s * 0.22)}" stroke-linecap="round" stroke-linejoin="round"/>`
  s += L(P, 1, drift(c, 'a', 30, { x: [130, 355], y: [-2, 0], dy: [31, 34], dur: [1.4, 2.4], size: [0.6, 1.1], peak: 0.8, fadeIn: 10, fadeOut: 85, ease: 'cubic-bezier(.5,0,.9,.5)', shape: arrow(p.main) }))
  s += L(P, 2, drift(c, 'A', 12, { x: [150, 352], y: [-6, -3], dy: [35, 38], dur: [1.2, 1.9], size: [1.5, 2.3], peak: 1, fadeIn: 10, fadeOut: 85, ease: 'cubic-bezier(.5,0,.9,.5)', shape: arrow(p.hi) }))
  return s
}

// Buff: sparkles rise through the full height around a breathing column.
S['suggest-fresh'] = c => {
  const { P, p } = c
  breathe(c, 'col', 3.4, 0.6, 1)
  let s = L(P, 0, wash(c, 'sw', p.main, 0.3, 0.1) + glow(c, 'col', 310, 15, 40, 22, p.main, 0.5))
  s += L(P, 1, drift(c, 'v', 26, { x: [140, 355], y: [24, 31], dx: [-4, 4], dy: [-33, -22], mid: [-3, 3], dur: [3, 5.5], size: [1, 2.3], s0: 0.4, s1: 1, peak: 1, ease: 'cubic-bezier(.3,.2,.6,1)', shape: star4(p.hi) }))
  s += L(P, 2, drift(c, 'x', 30, { x: [130, 355], y: [0.5, 29.5], dy: [-6, -2], dur: [1.8, 3.4], size: [0.6, 1.1], s0: 0.2, s1: 0.2, peak: 1, fadeIn: 40, fadeOut: 60, ease: EASE, shape: plus(p.top) }))
  return s
}

// Drain with snowflakes: a cold body sinks and refills slowly, snowflakes
// fall through the whole height turning.
S.cooling = c => {
  const { P, add, def, p } = c
  def(`<linearGradient id="${P}-cold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.hi}" stop-opacity=".55"/><stop offset="1" stop-color="${p.deep}" stop-opacity=".85"/></linearGradient>`)
  add(`@keyframes ${P}-drain{0%,100%{transform:translateY(0)}50%{transform:translateY(7px)}}.${P}-drain{animation:${P}-drain 10s ${EASE} infinite}`)
  let s = L(P, 0, wash(c, 'cw', p.main, 0.32, 0.1))
  s += L(P, 1, `<g class="${P}-drain">${body(c, 'c1', 13, 1.6, `url(#${P}-cold)`, 14, 1, 0.5, 0.8)}${body(c, 'c2', 18, 1.2, `url(#${P}-cold)`, 10, -1, 0.7, 0.6)}</g>`)
  const turn = (x, y, s, cls) => flake(p.top)(x, y, s, cls)
  s += L(P, 2, drift(c, 'n', 16, { x: [130, 355], y: [-1.5, -0.5], dx: [-5, 5], dy: [31, 32], mid: [-3, 3], dur: [5, 9], size: [0.7, 1.5], peak: 0.9, fadeIn: 10, fadeOut: 90, shape: turn }))
  s += L(P, 3, drift(c, 's', 14, { x: [130, 355], y: [-0.5, -0.5], dx: [-3, 3], dy: [31, 31], dur: [4, 7], size: [0.25, 0.45], peak: 0.7, fadeIn: 10, fadeOut: 90, shape: dot(p.hi) }))
  return s
}

// Stun, staggered: dizzy stars orbit through the full height, jolts flash
// at random, a red haze pulses.
S.failed = c => {
  const { P, add, p, R } = c
  breathe(c, 'fw', 1.6, 0.6, 1)
  let s = L(P, 0, wash(c, 'fw', p.main, 0.3, 0.3, 'edges') + glow(c, 'fg', 318, 15, 46, 20, p.main, 0.35))
  let orb = ''
  for (let i = 0; i < 4; i++) {
    const steps = 12
    const rx = 30
    const ry = 11
    let kf = ''
    for (let k = 0; k <= steps; k++) {
      const a = (k / steps) * Math.PI * 2
      kf += `${f((k / steps) * 100)}%{transform:translate(${f(Math.cos(a) * rx)}px,${f(Math.sin(a) * ry)}px) scale(${f(0.75 + 0.35 * Math.sin(a))})}`
    }
    const d = 3.2
    add(`@keyframes ${P}-o${i}{${kf}}.${P}-o${i}{animation:${P}-o${i} ${d}s linear ${f((-i * d) / 4)}s infinite}`)
    orb += star4(p.top)(318, 15, 2.8, `${P}-o${i}`)
  }
  s += L(P, 1, orb)
  let jolts = ''
  for (let i = 0; i < 14; i++) {
    const x = f(R(150, 350))
    const y = f(R(3, 27))
    const d = f(R(1.6, 2.8))
    add(`@keyframes ${P}-j${i}{0%,70%,100%{opacity:0}74%{opacity:1}80%{opacity:.2}84%{opacity:.9}}.${P}-j${i}{animation:${P}-j${i} ${d}s steps(1,end) ${f(-R(0, d))}s infinite}`)
    jolts += `<path class="${P}-j${i}" d="M${x} ${f(y - 3)} l1.8 3 l-2 1.5 l2.2 3.2" fill="none" stroke="${p.top}" stroke-width=".55" stroke-linecap="round" stroke-linejoin="round"/>`
  }
  s += L(P, 2, jolts)
  return s
}

// Heal sparkle with anticipation: crosses gather, swell, then rise and fade
// through the full height; a soft glow breathes.
S.saved = c => {
  const { P, p } = c
  breathe(c, 'hg', 4.4, 0.55, 1)
  let s = L(P, 0, wash(c, 'hw', p.main, 0.22, 0.1, 'edges') + glow(c, 'hg', 318, 15, 56, 24, p.main, 0.45))
  s += L(P, 1, drift(c, 'p', 22, { x: [140, 355], y: [22, 30], dx: [-2, 2], dy: [-30, -18], dur: [3.6, 6], size: [1, 2], s0: 0.2, s1: 1.1, peak: 0.95, fadeIn: 35, fadeOut: 80, ease: 'cubic-bezier(.6,0,.4,1)', shape: plus(p.hi) }))
  s += L(P, 2, drift(c, 't', 28, { x: [130, 355], y: [0.5, 29.5], dur: [2.2, 4], size: [0.6, 1.3], s0: 0.2, s1: 0.2, peak: 1, fadeIn: 45, fadeOut: 55, ease: EASE, shape: star4(p.top) }))
  return s
}

// ------------------------------------------------------------------ write
let seed = 101
for (const [k, build] of Object.entries(S)) {
  seed += 17
  if (only.length > 0 && !only.includes(k)) continue
  for (const scheme of ['dark', 'light']) {
    for (const still of [false, true]) {
      const name = `${k}${still ? '-still' : ''}-${scheme}`
      const svg = art(name, build, pal(HUE[k], scheme), still, seed)
      if (/\sstyle="/.test(svg)) throw new Error(`${name}: inline style`)
      writeFileSync(`${out}/${name}.svg`, svg)
      console.log(name.padEnd(28), svg.length)
    }
  }
}

// ------------------------------------------------------------------ working (Shimmer C)
// Shimmer: one art for every Working case, a long random-feeling loop: a
// faint 33 x 7 dot matrix on the right, a fine shimmer over about 35% of the
// dots and 9 rare bright sparks with a halo. No task count, no finished look.
// Loops: twinkle 7.3, 11.9, 17.1, 23.7 s; sparks 13.1, 19.7, 29.3, 37.1,
// 43.7 s; wash 13.7 s; glow drift 29.3 s. No period is a whole multiple of
// another, so the combined cycle runs for minutes. Per-dot phases come from a
// fixed seed and are quantised to 8 phase classes per period (no inline style).
// usage: node art/gen.mjs plugin/art/final working
const WPAL = {
  dark: { wash: '#5563ee', glow: '#7d86f5', dot: '#a2a9f6', hi: '#e4e6ff', base: 0.16, washA: 0.24, washB: 0.04, glowA: 0.3 },
  light: { wash: '#4352e0', glow: '#4352e0', dot: '#3743b8', hi: '#2a338b', base: 0.14, washA: 0.2, washB: 0.03, glowA: 0.26 },
}
const WCOLS = []
for (let x = 196; x <= 356; x += 5) WCOLS.push(x)
const WROWS = [3, 7, 11, 15, 19, 23, 27]
const TW = [7.3, 11.9, 17.1, 23.7]
const SP = [13.1, 19.7, 29.3, 37.1, 43.7]
const PH = 8

function shimmer(c, w) {
  const { P, add, def } = c
  let sd = 303
  const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647
  // A class per period and phase: `${P}-${id}${i}q${q}`.
  const phased = (id, kf, durs) => durs.forEach((d, i) => {
    for (let q = 0; q < PH; q++) add(`.${P}-${id}${i}q${q}{animation:${P}-${kf} ${d}s ${EASE} ${f(-d * q / PH)}s infinite}`)
  })
  add(`@keyframes ${P}-br{0%,100%{opacity:.75}50%{opacity:1}}.${P}-wash{animation:${P}-br 13.7s ${EASE} infinite}`)
  add(`@keyframes ${P}-gl{0%,100%{opacity:.8;transform:translateX(0)}50%{opacity:1;transform:translateX(-14px)}}.${P}-gl{animation:${P}-gl 29.3s ${EASE} infinite}`)
  add(`@keyframes ${P}-t{0%,100%{opacity:0}4%{opacity:.95}11%{opacity:.2}18%{opacity:0}}`)
  add(`@keyframes ${P}-sp{0%,100%{opacity:0;transform:scale(.5)}2%{opacity:1;transform:scale(1.9)}6%{opacity:.4;transform:scale(1.1)}11%{opacity:0;transform:scale(.7)}}`)
  phased('t', 't', TW)
  phased('sp', 'sp', SP)
  def(`<linearGradient id="${P}-sw" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="${w.wash}" stop-opacity="${w.washA}"/><stop offset="1" stop-color="${w.wash}" stop-opacity="${w.washB}"/></linearGradient>`)
  def(`<radialGradient id="${P}-sg"><stop offset="0" stop-color="${w.glow}" stop-opacity="${w.glowA}"/><stop offset=".55" stop-color="${w.glow}" stop-opacity=".1"/><stop offset="1" stop-color="${w.glow}" stop-opacity="0"/></radialGradient>`)
  const q = () => Math.floor(rnd() * PH)
  let s = L(P, 0, `<rect class="${P}-wash" width="360" height="30" fill="url(#${P}-sw)"/><g class="${P}-gl"><ellipse cx="298" cy="26" rx="78" ry="20" fill="url(#${P}-sg)"/></g>`)
  let grid = ''
  for (const x of WCOLS) for (const y of WROWS) grid += `<circle cx="${x}" cy="${y}" r="0.42" fill="${w.dot}" opacity="${w.base}"/>`
  s += L(P, 0, grid)
  let h = ''
  for (const x of WCOLS) for (const y of WROWS) {
    if (rnd() < 0.35) { const i = Math.floor(rnd() * 4); h += `<circle class="${P}-t${i}q${q()}" cx="${x}" cy="${y}" r="0.5" fill="${w.dot}"/>` }
  }
  for (let n = 0; n < 9; n++) {
    const i = n % 5
    const x = WCOLS[8 + Math.floor(rnd() * 25)], y = WROWS[Math.floor(rnd() * WROWS.length)]
    h += `<g class="${P}-sp${i}q${q()}"><circle cx="${x}" cy="${y}" r="2.4" fill="url(#${P}-sg)"/><circle cx="${x}" cy="${y}" r="0.85" fill="${w.hi}"/></g>`
  }
  return s + L(P, 0, h)
}

if (only.length === 0 || only.includes('working')) {
  for (const scheme of ['dark', 'light']) {
    for (const still of [false, true]) {
      const name = `working${still ? '-still' : ''}-${scheme}`
      let svg = art(name, c => shimmer(c, WPAL[scheme]), pal('#5563ee', scheme), still, 701)
      // Short, partial entrance: the grid is on screen from the first frame.
      svg = svg.replace('0%{opacity:0;transform:translateY(2px)}', '0%{opacity:.5;transform:translateY(0)}').replace(' .7s cubic-bezier', ' .3s cubic-bezier')
      if (/\sstyle="/.test(svg)) throw new Error(`${name}: inline style`)
      svg = svg.replace(/}}/g, '} }').replace(/{{/g, '{ {')
      writeFileSync(`${out}/${name}.svg`, svg)
      console.log(name.padEnd(36), svg.length)
    }
  }
}
