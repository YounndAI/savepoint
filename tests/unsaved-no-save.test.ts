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

import { resetI18nForTest } from '../hooks/i18n/index'
import { copyText, type Snapshot } from '../hooks/state'

const M = 60_000
const AT = Date.UTC(2026, 10, 27, 9, 0)
const base: Snapshot = { ctx: 40, cacheLeft: 41 * M, cacheTtl: 60 * M, isWarming: false, edits: 3, uncommitted: 0, unchecked: 0, savedAt: AT - 6 * M, step: null, stepIndex: null, stepCount: null, isCold: false, isSaveQueued: false, isModelSave: false, heldEdits: null, paused: null, failed: null, restoredAt: null, restoredFile: null, carriedFrom: null, suggest: false, savePoint: 70, at: AT }

test('unsaved with no save yet says so, never "3 changes in ."', () => {
  resetI18nForTest()
  const c = copyText('unsaved', { ...base, savedAt: null })
  expect(c.line1).toBe('3 changes, not saved yet.')
  expect(c.short).toBe('3 changes, not saved yet.')
})

test('unsaved after a save names the save and its age', () => {
  resetI18nForTest()
  const c = copyText('unsaved', base)
  expect(c.short).toBe('3 changes in 6m.')
  expect(c.line1.includes('since your save')).toBe(true)
})
