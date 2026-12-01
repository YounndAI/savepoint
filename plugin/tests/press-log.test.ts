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
import { pressForLog } from '../hooks/diag'

test('the run log never keeps a path from a press id', () => {
  expect(pressForLog('del:C:/work/Private Plan.md')).toBe('del:save')
  expect(pressForLog('share:/home/ana/x.md')).toBe('share:save')
  expect(pressForLog(String.raw`copy:C:\Users\ana\a.md`)).toBe('copy:path')
  expect(pressForLog('cont:/Users/ana/s.md')).toBe('cont:path')
  expect(pressForLog('open:D:/x/.claude/savepoints/a.md')).toBe('open:path')
  expect(pressForLog('sess-row:/tmp/s/2026.md')).toBe('sess-row:path')
  expect(pressForLog('set:lang:ro')).toBe('set:lang:ro')
  expect(pressForLog('dock:export')).toBe('dock:export')
  expect(pressForLog('menu')).toBe('menu')
})
