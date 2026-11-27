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
import { monoW, paneScene, PANE_TABS, PAD, stripCell, stripLabelSize, tabLabel } from '../hooks/pane-scenes'
import { bandLines, type Fact } from '../hooks/state'
import { graphemes, isWideChar, textW, wrapLines } from '../hooks/svg-kit'

const measure = (s: string) => textW(s, 12.5)

test('strip labels: English keeps its size, a long bold label steps the size down until it fits', () => {
  expect(stripLabelSize(480, stripCell(480 - 2 * PAD))).toBe(11.5)
  expect(stripLabelSize(400, stripCell(400 - 2 * PAD))).toBe(10.5)
  const cell = 44
  const sz = stripLabelSize(480, cell)
  expect(sz < 11.5).toBe(true)
  for (const name of PANE_TABS.filter(n => n !== 'Lyt' && n !== 'YounndAI')) expect(textW(tabLabel(name), sz, true) <= cell + 0.01).toBe(true)
})

test('strip group headers: the divider starts after the label as drawn (upper case, spaced)', () => {
  const d: any = { opts: { ...DEFAULT_OPTIONS, motion: 'off' }, width: 480, scheme: 'dark', version: '1.0.0', now: Date.now(), applied: null, flash: null, isArmed: false, isPaused: false,
    saveFolder: '~/.claude/savepoints', saves: [], savesCount: 0, tab: 'Saving', cache: null, live: { ctx: 12, cacheLeft: 0, cacheTtl: 3_600_000, warmToday: 0, warmHours: [], judge: null }, session: null, jevKeyFrom: null }
  const svg: string = paneScene(d).svg()
  for (const label of ['WORK', 'ACTIVITY']) {
    const m = svg.match(new RegExp(`<text x="([\\d.]+)" y="([\\d.]+)"[^>]*letter-spacing="0.6">${label}</text>`))
    expect(m !== null).toBe(true)
    const x = Number(m![1])
    const drawnEnd = x + textW(label, 10.5, true) + 0.6 * label.length
    // The section line runs at the label's middle (baseline - 3.5).
    const y = Number(m![2]) - 3.5
    const lineAfter = [...svg.matchAll(/<line x1="([\d.]+)" y1="([\d.]+)" x2="([\d.]+)"/g)].filter(l => Number(l[2]) === y).map(l => Number(l[1])).filter(x1 => x1 > x)
    expect(lineAfter.length > 0).toBe(true)
    expect(Math.min(...lineAfter) >= drawnEnd).toBe(true)
  }
})

test('band facts: the idle hint leaves instead of wrapping the facts line', () => {
  const facts = [{ id: 'changes', text: '16 cambios sin guardar' }, { id: 'uncommitted', text: '3 archivos sin confirmar' }, { id: 'idle', text: 'guarda tras un rato sin actividad' }] as Fact[]
  const room = measure('16 cambios sin guardar · 3 archivos sin confirmar') + 20
  const lines = bandLines(facts, null, room, measure, 3)
  expect(lines.length).toBe(1)
  expect(lines[0]!.text.includes('tras un rato')).toBe(false)
  // Room for all: the hint stays.
  expect(bandLines(facts, null, 2000, measure, 3)[0]!.text.includes('tras un rato')).toBe(true)
  // Two lines even without it: not the hint's fault, it stays.
  const long = [{ id: 'changes', text: '16 cambios sin guardar · 3 archivos sin confirmar' }, { id: 'step', text: 'paso 2 de 5' }, { id: 'idle', text: 'tras un rato' }] as any
  const tight = bandLines(long, null, measure(long[0].text) + 4, measure, 3)
  expect(tight.length).toBe(2)
  expect(tight.map(l => l.text).join(' ').includes('tras un rato')).toBe(true)
})

test('mono width: Hangul and kana count about 1 em, ASCII stays 0.6 em', () => {
  expect(Math.abs(monoW('18:50', 11.5) - 5 * 0.6 * 11.5) < 1e-9).toBe(true)
  expect(Math.abs(monoW('오후 1:59', 11.5) - (2 + 5 * 0.6) * 11.5) < 1e-9).toBe(true)
})

test('wide wrap: no one- or two-character last line, no line starting with closing marks', () => {
  for (const [text, w] of [['保存して圧縮します。', 100], ['コンテキストがいっぱいになる前に保存し、会話を元に戻します。', 150], ['コンテキストがいっぱいになる前に保存し、会話を元に戻します。', 120]] as const) {
    const lines = wrapLines(text, w, 11.5)
    expect(lines.join('')).toBe(text)
    if (lines.length > 1) expect(graphemes(lines[lines.length - 1]!).length >= 3).toBe(true)
    for (const ln of lines) expect(textW(ln, 11.5) <= w + 0.01).toBe(true)
    for (const ln of lines.slice(1)) expect('。、」』）'.includes(ln[0]!)).toBe(false)
  }
  // Word breaks never add a line.
  const plain = wrapLines('コンテキストがいっぱいになる前に保存し、会話を元に戻します。', 120, 11.5)
  expect(plain.length).toBe(3)
  // English is untouched (the oracle in text-width.test.ts covers it in full).
  expect(wrapLines('Saves and compacts the chat before it fills up.', 120, 11.5).some(l => [...l].some(isWideChar))).toBe(false)
})
