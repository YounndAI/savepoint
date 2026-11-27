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

import { DEFAULT_OPTIONS } from '../../hooks/core'
import type { PaneData } from '../../hooks/pane-scenes'
import { SAVES_QUERY, SESSION_QUERY } from '../../hooks/views'

export const PANE_NOW = Date.UTC(2026, 10, 24, 12)

// A settings dock view's data with empty saves and no cache; each test file overrides what it checks.
export function paneData(width: number, tab: string, extra: Partial<PaneData> = {}): PaneData {
  return {
    opts: { ...DEFAULT_OPTIONS }, width, scheme: 'dark', version: '0.1.0', now: PANE_NOW, applied: null, flash: null, undo: null, isArmed: false, isPaused: false,
    saveFolder: 'D:/w/.claude/savepoints', saves: [], savesCount: 0, savesPerPage: 5, tab, savesScope: 'project', savesQuery: SAVES_QUERY,
    scopeFolders: { session: 'D:/w/.claude/savepoints', project: 'D:/w/.claude/savepoints', global: 'C:/Users/t/.claude/savepoints' }, scopeCounts: {}, session: null, sessQuery: SESSION_QUERY, lastSaveMs: null, lastSaveName: null,
    live: { ctx: 10, cacheLeft: null, cacheTtl: null, warmToday: 0, warmHours: Array.from({ length: 12 }, () => 0), judge: null },
    cache: null, ...extra,
  } as any
}
