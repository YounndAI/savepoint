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

// The one token table (docs/tokens.md). Pure: no engine imports. Every state
// colour on the band comes from here; light colours are derived by the
// documented rule, never picked by hand.

export type StateKey =
  | 'unsaved'
  | 'save-due'
  | 'saving'
  | 'checking'
  | 'compacting'
  | 'handing-off'
  | 'held'
  | 'paused'
  | 'restored'
  | 'suggest-fresh'
  | 'working'
  | 'warming'
  | 'cooling'
  | 'asleep'
  | 'failed'
  | 'saved'

export type Scheme = 'dark' | 'light'

export type Tone = {
  hue: string // state word and icon
  bg: string // band background
  edge: string // band edge (1 px)
  text: string // sentence
  dim: string // line 2
}

// Dark: hue, band background, band edge (tokens.md "Per state").
export const DARK: Record<StateKey, [string, string, string]> = {
  unsaved: ['#cfc4b4', '#16140f', '#4a4336'],
  'save-due': ['#a7c98f', '#111710', '#3e5a33'],
  saving: ['#c3b8ff', '#13121c', '#4a4378'],
  checking: ['#b9c4ff', '#11141c', '#3f4a78'],
  compacting: ['#9fd0d6', '#0f1719', '#33585d'],
  'handing-off': ['#d3b3ff', '#15111c', '#5a4380'],
  held: ['#a7c98f', '#111710', '#3e5a33'],
  paused: ['#a9adb8', '#141518', '#44474f'],
  restored: ['#9fe0b8', '#0f1913', '#2f6a48'],
  'suggest-fresh': ['#b3a6ff', '#14121f', '#4b4290'],
  working: ['#a4acff', '#12131f', '#424a8c'],
  warming: ['#f08a3c', '#1a110c', '#6a3418'],
  cooling: ['#a9c3d6', '#10161b', '#3b5566'],
  asleep: ['#7cc4ff', '#0e1820', '#2f5c80'],
  failed: ['#e89a92', '#1c1111', '#6a3a36'],
  saved: ['#e6e8ee', '#131416', '#4a4d55'],
}

export const STATE_KEYS = Object.keys(DARK) as StateKey[]

// One accent for band, drawer and dock; text and dim are the kit's t1 and t2.
export const SHARED = {
  dark: { accent: '#9aa3ff', accentFill: '#5563ee', text: '#ececef', dim: '#a9a9b3' },
  light: { accent: '#3a49d1', accentFill: '#4352e0', text: '#1d1d20', dim: '#55555e' },
} as const

function rgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '')
  const at = (i: number) => parseInt(h.slice(i, i + 2), 16) || 0
  return [at(0), at(2), at(4)]
}

function hex(c: [number, number, number]) {
  return `#${c.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`
}

// Mix `a` toward `b` by `t` (0 = a, 1 = b).
export function mix(a: string, b: string, t: number) {
  const [r1, g1, b1] = rgb(a)
  const [r2, g2, b2] = rgb(b)
  return hex([r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t])
}

function lum(c: string) {
  const lin = (v: number) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  const [r, g, b] = rgb(c)
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

export function contrast(a: string, b: string) {
  const x = lum(a)
  const y = lum(b)
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

export function tone(state: StateKey, scheme: Scheme): Tone {
  const [hue, bg, edge] = DARK[state]
  if (scheme === 'dark') return { hue, bg, edge, text: SHARED.dark.text, dim: SHARED.dark.dim }
  const lightBg = mix(hue, '#ffffff', 0.9)
  // tokens.md exception: saved's near-white hue misses 4.5:1 when darkened.
  // The rule is 42% toward black; where that misses 4.5:1 on the band (checking
  // measured 4.48), it darkens in 2% steps until it passes.
  let word = state === 'saved' ? '#4a4d55' : mix(hue, '#000000', 0.42)
  for (let t = 0.44; contrast(word, lightBg) < 4.5 && t <= 0.8; t += 0.02) word = mix(hue, '#000000', t)
  return { hue: word, bg: lightBg, edge: mix(hue, '#ffffff', 0.5), text: SHARED.light.text, dim: SHARED.light.dim }
}

// The /config theme row ("dark", "light-daltonized", "auto"...) to a scheme;
// null when it does not say.
export function schemeOf(configTheme: string | null): Scheme | null {
  const t = (configTheme ?? '').toLowerCase()
  if (t.includes('dark')) return 'dark'
  if (t.includes('light')) return 'light'
  return null
}

// The one scheme every surface draws in: Dark or Light as set; Match takes
// the desktop app's light or dark mode when a Client has reported it (the
// app's Appearance is not in the /config row), else the /config theme row,
// else dark.
export function schemeFor(appearance: string | undefined, configTheme: string | null, app: Scheme | null = null): Scheme {
  if (appearance === 'dark' || appearance === 'light') return appearance
  return app ?? schemeOf(configTheme) ?? 'dark'
}
