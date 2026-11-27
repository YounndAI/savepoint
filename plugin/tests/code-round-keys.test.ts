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
import { EN } from '../hooks/i18n/en'
import { resetI18nForTest, t } from '../hooks/i18n/index'
import { drawerScene, type MenuData } from '../hooks/menu-scenes'
import { paneScene } from '../hooks/pane-scenes'
import { paneData } from './fixtures/pane-data'

// Code round 2026-11-27 (keys): one key per noun for "Opened", the bug card's
// button apart from its title, the empty saves folder, and the Automatic
// saving line when keep warm is off.

const NOW = new Date(2026, 10, 24, 18, 50).getTime()
const words = (svg: string) => [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map(m => m[1]!.replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, "'")).join(' ').replace(/\s+/g, ' ')

test('Opened has one key per noun, all English "Opened", so gendered languages can agree', () => {
  resetI18nForTest()
  expect([t('flash.openedFolder'), t('flash.openedPage'), t('flash.openedSave'), t('flash.openedFile'), t('flash.openedSession')]).toEqual(Array(5).fill('Opened'))
  expect('flash.opened' in EN).toBe(false)
})

test('Report a bug: the button has its own key, English unchanged', () => {
  resetI18nForTest()
  expect(t('settings.about.bugButton')).toBe(t('settings.about.bug'))
})

test('empty saves folder with a filter set: no "all 0", the empty-folder card speaks', () => {
  resetI18nForTest()
  const q = { scope: 'project', day: null, tags: ['x'], find: '', sort: 'newest' }
  const d = paneData(760, 'Saves', { opts: { ...DEFAULT_OPTIONS, motion: 'off' } as any, now: NOW, savesQuery: q } as any)
  const w = words(paneScene({ ...d, savesQuery: { ...d.savesQuery, tags: ['x'] } } as any).svg())
  expect(w).not.toContain('all 0')
  expect(w).not.toContain(t('settings.saves.emptyMatch'))
  expect(w).toContain(t('settings.saves.emptyHere'))
})

const base = (keepWarm: string): MenuData => ({
  view: 'home', opts: { bankMode: 'off', autoBankAt: 75, saveModel: 'sonnet', keepWarm, compactModel: 'same', motion: 'off' },
  flash: null, applied: null, saves: { rows: [], count: 0, bytes: 0, page: 0, pages: 1, scope: 'project' }, notes: null,
  width: 760, scheme: 'dark', stateTag: 'Ready', version: '1.0.0', now: NOW,
})

test('Automatic saving off: "Keep-warm only" only while keep warm is on', () => {
  resetI18nForTest()
  const on = words(drawerScene(base('3h'), null).svg())
  expect(on).toContain('Keep-warm only; you save')
  const off = words(drawerScene(base('off'), null).svg())
  expect(off).not.toContain('Keep-warm only')
  expect(off).toContain('Save by hand')
})
