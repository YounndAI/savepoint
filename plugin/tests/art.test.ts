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
import { classify, compose, framed, inner } from '../hooks/art'
import { rimTempOf } from '../hooks/band'

const ART = '<svg xmlns="http://www.w3.org/2000/svg" class="x-root" width="440" height="64" viewBox="0 0 360 30"><style>.x-root *{transform-box:fill-box}.x-e{animation:e 1s both}</style><g class="x-e" style="animation-delay:.1s"><circle r="1" style="opacity:0;animation:L 5s linear -1s infinite"/></g><path style="animation-delay:.1s" d="M0 0Z"></path></svg>'

test('inline styles become class rules in the art\'s own style block', () => {
  const out = classify(ART)
  expect(out).not.toContain(' style="')
  expect(out).toContain('class="x-e x-root-s0"')
  expect(out).toContain('<circle r="1" class="x-root-s1"/>')
  // Identical styles share one class.
  expect(out).toContain('<path d="M0 0Z" class="x-root-s0">')
  expect(out).toContain('.x-root .x-root-s1.x-root-s1.x-root-s1{opacity:0;animation:L 5s linear -1s infinite}</style>')
})

test('a root class without "-root" still names the art', () => {
  const out = classify(ART.replace(/x-root/g, 'h-dark'))
  expect(out).not.toContain(' style="')
  expect(out).toContain('.h-dark .h-dark-s0')
})

test('a state change draws the old aura fading out under the new one', () => {
  const a = classify(ART)
  const b = classify(ART.replace(/x-/g, 'y-'))
  const both = compose(a, b, 672, 56, true)
  expect(both).toContain('<svg x="0" y="0" width="672" height="56" viewBox="0 0 360 30" preserveAspectRatio="xMaxYMid meet">')
  expect(both).toContain(`<g class="sp-out">${inner(a)}</g>${inner(b)}`)
  expect(both).toContain('prefers-reduced-motion')
  // Narrower than 12:1 at full height: crop the faded left side, keep the height.
  expect(compose(null, b, 480, 64, true)).toContain('width="480" height="64" viewBox="0 0 360 30" preserveAspectRatio="xMaxYMid slice"')
  // The text stays clear: a band-pixel fade from clearLeft over 100 px.
  const clear = compose(null, b, 480, 64, true, 'dark', 280)
  expect(clear).toContain('x1="280" x2="380"')
  expect(clear).toContain('<g mask="url(#sp-cm)">')
  expect(compose(null, b, 480, 64, true)).not.toContain('sp-cm')
  expect(compose(null, b, 900, 64, true)).toContain('preserveAspectRatio="xMaxYMid meet"')
  // A sandboxed frame needs one concrete scheme on a transparent background.
  expect(compose(null, b, 768, 64, true, 'light')).toContain(':root,svg{color-scheme:light;background:transparent}')
  // No motion: no exit layer.
  expect(compose(a, b, 672, 56, false)).not.toContain('sp-out')
  expect(compose(null, b, 672, 56, true)).not.toContain('sp-out')
})

test('a framed icon names its scheme and pauses when the band is still', () => {
  const icon = '<svg xmlns="http://www.w3.org/2000/svg" class="i" width="16" height="16"><style>.i{}</style></svg>'
  expect(framed(icon, 'dark', true)).toContain('height="16"><style>:root,svg{color-scheme:dark;background:transparent}</style><style>.i{}')
  expect(framed(icon, 'light', false)).toContain('*{animation-play-state:paused !important}')
})

test('background art Off: no cache rim either', () => {
  expect(rimTempOf(false, false, true, 'warm', 'on')).toBe('warm')
  expect(rimTempOf(false, false, true, 'warm', 'off')).toBe(null)
})

test('band art: a long fade blends the art in under the words', () => {
  const art = '<svg viewBox="0 0 360 30" class="a-root"><rect width="360" height="30"/></svg>'
  const long = compose(null, art, 700, 84, false, 'dark', 0, 480)
  expect(long).toContain('mask="url(#sp-cm)"')
  expect(long).toContain('x2="480"')
  expect(long).toContain('offset="0.55"')
  expect(compose(null, art, 700, 64, false, 'dark', 0)).not.toContain('mask=')
})
