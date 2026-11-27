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

// The Lyt and YounndAI pages and the About rows.
import { expect, test } from 'claude-code/testing'
import { DEFAULT_OPTIONS } from '../hooks/core'
import { BRAND_LINKS, brandCopyText } from '../hooks/brand-pages'
import { PANE_GROUPS, PANE_TABS, paneScene, tipFor } from '../hooks/pane-scenes'
import { EN, PENDING_KEYS } from '../hooks/i18n/en'

const data = (tab: string, width = 760, extra: any = {}): any => ({
  opts: { ...DEFAULT_OPTIONS, motion: 'off' }, width, scheme: 'dark', version: '1.0.0', now: Date.now(), applied: null, flash: null, isArmed: false, isPaused: false,
  saveFolder: '~/.claude/savepoints', saves: [{ path: 'a.md', title: 'Spring plan', mtimeMs: 0, bytes: 1, project: 'x', tags: ['plan'] }], savesCount: 1, tab, cache: null,
  live: { ctx: 12, cacheLeft: 0, cacheTtl: 3_600_000, warmToday: 0, warmHours: [], judge: null }, session: null, jevKeyFrom: null, ...extra,
})
const textOf = (svg: string) => [...svg.matchAll(/<text[^>]*>([\s\S]*?)<\/text>/g)].map(m => m[1]!.replace(/<[^>]+>/g, '')).join('\n')

test('tab order: About, then Lyt, then YounndAI, in the last group', () => {
  expect(PANE_TABS.slice(-3)).toEqual(['About', 'Lyt', 'YounndAI'])
  expect(PANE_GROUPS.at(-1)!.tabs).toEqual(['About', 'Lyt', 'YounndAI'])
})

test('link targets: only the approved addresses, YON on GitHub, never yon.younndai.com', () => {
  expect(BRAND_LINKS['link:yon']).toBe('https://github.com/YounndAI/yon')
  expect(BRAND_LINKS['link:sponsor']).toBe('https://github.com/sponsors/YounndAI')
  expect(BRAND_LINKS['link:yai-github']).toBe('https://github.com/YounndAI')
  expect(BRAND_LINKS['link:younndai']).toBe('https://younndai.com')
  for (const url of Object.values(BRAND_LINKS)) {
    expect(url.startsWith('https://')).toBe(true)
    expect(url.includes('yon.younndai.com')).toBe(false)
  }
  // Every link a page draws is in the list.
  for (const tab of ['Lyt', 'YounndAI', 'About']) for (const w of [420, 760, 900]) {
    for (const r of paneScene(data(tab, w)).regions) if (r.id.startsWith('link:')) expect(BRAND_LINKS[r.id]).toBeDefined()
  }
})

test('the sponsor reason says grow and evolve, never free', () => {
  const s = String(EN['settings.yai.sponsorWhy'])
  expect(s).toContain('grow and evolve')
  for (const k of Object.keys(EN).filter(k => k.startsWith('settings.yai.'))) expect(/\bfree\b/i.test(JSON.stringify((EN as any)[k]))).toBe(false)
  expect(/\bfree\b/i.test(textOf(paneScene(data('YounndAI')).svg()))).toBe(false)
})

test('keys present: every new brand key has English text and has left PENDING_KEYS once drafted in every locale', () => {
  const keys = Object.keys(EN).filter(k => /^settings\.(lyt|yai)\./.test(k) || ['settings.about.madeBy', 'settings.about.madeByHint', 'settings.about.part', 'settings.about.partHint', 'settings.tip.copyCmd', 'settings.tip.copyPrompt'].includes(k))
  expect(keys.length > 50).toBe(true)
  for (const k of keys) expect(PENDING_KEYS.has(k as any)).toBe(false)
})

test('each fact once: the four principles, the sponsor reason and the maker each show once', () => {
  for (const w of [420, 760, 900]) {
    const yai = textOf(paneScene(data('YounndAI', w)).svg())
    for (const p of ['Discipline with Flow', 'Human before Machine', 'Structure before Scale', 'Continuity before Chaos']) expect(yai.split(p).length - 1).toBe(1)
    expect(yai.split('Sponsorship helps').length - 1).toBe(1)
    const about = textOf(paneScene(data('About', w)).svg())
    expect(about.split('Made by Alexandru Mareș').length - 1).toBe(1)
    expect(about.split('Part of YounndAI™').length - 1).toBe(1)
    expect(about.includes('Alexandru Mares<')).toBe(false)
  }
})

test('the Lyt note shows the real latest save, and the copies are fixed texts', () => {
  const svg = paneScene(data('Lyt')).svg()
  expect(svg).toContain('title: &quot;Spring plan&quot;')
  expect(svg).toContain('tags: [&quot;plan&quot;]')
  expect(brandCopyText('brand-copy:lyt-install')).toBe('npm install -g @younndai/lyt')
  expect(brandCopyText('brand-copy:lyt-cmd')).toBe('lyt init --auto --json')
  expect(brandCopyText('brand-copy:other')).toBe(null)
  for (const id of ['brand-copy:lyt-prompt', 'brand-copy:lyt-cmd', 'link:yon']) expect(tipFor(id) !== '').toBe(true)
})
