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

import { paneScene, type PaneData } from '../hooks/pane-scenes'
import { paneOpts } from '../hooks/pane'
import { readOptions } from '../hooks/core'

// Who judges (Cost tab): the pane is handed the stored choice, both choices
// have a press region, and the explainer is drawn.

const scene = (judge: string, width = 520, jevKeyFrom: string | null = null) => {
  const d: any = {
    opts: paneOpts({ ...readOptions({}), judge }), jevKeyFrom, width, scheme: 'dark', version: '0', now: 0, applied: null, flash: null, undo: null, isArmed: false, isPaused: false,
    saveFolder: 'D:/w', saves: [], savesCount: 0, savesPerPage: 5, tab: 'Judge', savesScope: 'project', savesQuery: {},
    scopeFolders: { session: 'D:/w', project: 'D:/w', global: 'D:/g' }, scopeCounts: { session: 0, project: 0, global: 0, all: 0 },
    session: null, sessQuery: {}, lastSaveMs: null, lastSaveName: null, live: null, cache: null,
  }
  return paneScene(d as PaneData)
}

test('Who judges: the pane gets the stored choice, both segments press, the explainer is drawn', () => {
  expect(paneOpts(readOptions({ judge: 'jev' })).judge).toBe('jev')
  for (const width of [340, 520, 760]) {
    for (const judge of ['haiku', 'jev']) {
      const s = scene(judge, width)
      const ids = s.regions.map(r => r.id)
      expect(ids).toContain('set:judge:haiku')
      expect(ids).toContain('set:judge:jev')
      const words = [...s.svg().matchAll(/>([^<]+)<\/text>/g)].map(m => m[1]).join(' ')
      expect(words.includes('Uses your Claude login.')).toBe(true)
      // The fallback is said once, and only while Jev is picked.
      expect(words.split('Haiku decides').length - 1).toBe(judge === 'jev' ? 1 : 0)
    }
  }
  expect(scene('haiku').svg()).not.toBe(scene('jev').svg())
})

test('Jev key tile: Open setting with or without a key; Key set or No key; never the key or a file path', () => {
  for (const width of [340, 520, 760, 1000]) {
    const none = scene('jev', width)
    expect(none.regions.map(r => r.id)).toContain('jev-key:configure')
    expect(none.regions.map(r => r.id)).toContain('jev-key:get')
    expect(none.svg()).toContain('No key')
    // The key lives inside the Jev choice: with Haiku picked it is not drawn.
    expect(scene('haiku', width, 'option').regions.map(r => r.id)).not.toContain('jev-key:configure')
    const set = scene('jev', width, 'option')
    const ids = set.regions.map(r => r.id)
    expect(ids).toContain('jev-key:configure')
    for (const gone of ['jev-key:set', 'jev-key:remove', 'jev-key:get']) expect(ids).not.toContain(gone)
    expect(set.svg()).toContain('Key set')
    expect(set.svg()).toContain('Kept in secure storage.')
    expect(set.svg()).not.toContain('.config/jev')
  }
})
