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
import { buildChecks, doctorLogLine, languageCheck, LEFTOVER_SUBDIRS, leftoversIn, type DoctorInput } from '../hooks/doctor'

import { PANE_ROOT, PANE_DIAG, paneEngine, paneFresh, panePressIn, mountPane } from './fixtures/pane-host'

const input = (extra: Partial<DoctorInput> = {}): DoctorInput => ({
  isPaused: false, folder: 'D:/w/.claude/savepoints', folderExists: true, folderLink: null,
  runLog: { path: 'C:/Users/t/.claude/savepoint/diag/abcd1234.json', state: 'ok' }, leftovers: [], hooksDir: 'C:/Users/t/.claude/mods/savepoint/hooks',
  installedVersion: '0.1.0', runningVersion: '0.1.0', stored: {},
  opts: { keepWarm: 'off', effortMode: 'off', routeMode: 'off', saveModel: 'sonnet', compactModel: 'same', appearance: 'auto', language: 'auto' },
  appScheme: 'dark', ...extra,
})

test('Doctor: "No leftover files" names the folder it checked; a run is one run-log row', () => {
  const ok = buildChecks(input())
  expect(ok.find(c => c.id === 'leftovers')!.detail).toBe('Checked C:/Users/t/.claude/mods/savepoint/hooks: only release files.')
  expect(ok.find(c => c.id === 'folder')!.title).toBe('Saves folder can be found')
  expect(doctorLogLine({ checks: ok, at: 0 })).toBe(`run 0/${ok.length} need you; leftovers 0`)
  const bad = buildChecks(input({ isPaused: true, leftovers: ['C:/x/hooks/theme-probe.tsx'] }))
  expect(doctorLogLine({ checks: bad, at: 0 })).toBe(`run 2/${bad.length} need you; leftovers 1; saving,leftovers`)
})

test('Doctor runs from the dock are written to the run log', async ($, on) => {
  const seen = paneFresh()
  const clock = paneEngine(on, seen)
  await $.session.start({ cwd: PANE_ROOT, surface: 'desktop', isInteractive: true } as any)
  await clock.settle()
  await ($ as any).command.run({ command: 'savepoint', args: 'settings' })
  await clock.settle()
  const pane = await mountPane($)
  await panePressIn(pane, 'tab:About', clock)
  await panePressIn(pane, 'about:doctor', clock)
  await panePressIn(pane, 'doc-run', clock)
  // The mod runs in its own module instance: read the run log it wrote.
  const log = JSON.parse(String(seen.writes.get(PANE_DIAG) ?? '{}'))
  expect((log.compacts ?? []).some((r: any) => r.how === 'doctor' && String(r.result).startsWith('run '))).toBe(true)
  await pane.unmount()
})

test('Doctor language row: from the language report, in English', () => {
  const rep = (extra: any = {}) => ({ tag: 'en', pick: 'auto', source: 'default', revision: 1, claudeLanguage: null, files: [], ...extra }) as any
  expect(languageCheck(null).status).toBe('skip')
  const plain = languageCheck(rep())
  expect(plain.status).toBe('ok')
  expect(plain.detail).toBe('Shows en, from the default. No language files besides English.')
  const ro = languageCheck(rep({ tag: 'ro', source: 'claude', claudeLanguage: 'romanian', files: [{ name: 'ro.json', tag: 'ro', problems: [] }] }))
  expect(ro.detail).toBe("Shows ro, from Claude Code's language setting. 1 language file loaded besides English.")
  const missing = languageCheck(rep({ pick: 'pl', source: 'missing' }))
  expect(missing.status).toBe('note')
  expect(missing.title).toBe('No language file for pl')
  expect(missing.detail).toContain('hooks/i18n/locales/pl.json')
  expect(missing.detail).toContain("from Auto (Claude Code's language setting, else English), because no file is loaded for your pick")
  const bad = languageCheck(rep({ files: [{ name: 'fr.json', tag: 'fr', problems: [{ key: 'drawer.saves.metaAll', reason: 'missing plural category many', drop: false }, { key: null, reason: 'x', drop: false }] }] }))
  expect(bad.status).toBe('note')
  expect(bad.title).toBe('A language file has problems')
  expect(bad.detail).toContain('fr.json: 2 problems, first drawer.saves.metaAll: missing plural category many')
  // buildChecks carries the row; with no report it is skipped, not a fault.
  expect(buildChecks(input()).find(c => c.id === 'language')!.status).toBe('skip')
  expect(buildChecks(input({ lang: rep() })).find(c => c.id === 'language')!.status).toBe('ok')
})

test('Doctor language row: capped problems count in full; keys missing while drawing are counted', () => {
  const rep = (extra: any = {}) => ({ tag: 'en', pick: 'auto', source: 'default', revision: 1, claudeLanguage: null, files: [], missing: {}, ...extra }) as any
  const capped = languageCheck(rep({ files: [{ name: 'fr.json', tag: 'fr', problems: [{ key: 'drawer.saves.metaAll', reason: 'x', drop: false }, { key: 'a', reason: 'y', drop: false }], more: 198 }] }))
  expect(capped.detail).toContain('fr.json: 200 problems, first drawer.saves.metaAll: x')
  const miss = languageCheck(rep({ tag: 'ro', source: 'pick', pick: 'ro', files: [{ name: 'ro.json', tag: 'ro', problems: [], more: 0 }], missing: { ro: ['band.word.saved', 'drawer.saves.metaAll', 'lang.auto'] } }))
  expect(miss.status).toBe('note')
  expect(miss.title).toBe('Some text shows in English')
  expect(miss.detail).toBe('Shows ro, from your pick. 1 language file loaded besides English. Missing while drawing, shown in English: ro 3 keys.')
  // No missing keys: the row stays as it was.
  expect(languageCheck(rep()).detail).toBe('Shows en, from the default. No language files besides English.')
})

test('Doctor leftovers: names-only listings, entries with a name, folders skipped; the i18n folders are scanned', () => {
  const dir = 'C:/u/.claude/mods/savepoint/hooks'
  expect(leftoversIn(dir, ['theme-probe.tsx', 'band.tsx', 'save.ts.bak', 7, null])).toEqual([`${dir}/theme-probe.tsx`, `${dir}/save.ts.bak`])
  expect(leftoversIn(dir, [{ name: 'x-probe.ts', kind: 'file' }, { name: 'probe-dir', kind: 'directory' }, { name: 'old.ts~' }])).toEqual([`${dir}/x-probe.ts`, `${dir}/old.ts~`])
  expect(LEFTOVER_SUBDIRS).toContain('i18n')
})
