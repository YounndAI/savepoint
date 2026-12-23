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
import { openUrl, trashPath } from '../hooks/open'

function fake(os: string, platform: string) {
  const runs: string[][] = []
  const $ = {
    env: { get: async (k: string) => (k === 'OS' && os !== '' ? os : undefined) },
    session: { info: async () => ({ platform }) },
    process: { run: async (cmd: string[]) => (runs.push(cmd), { exitCode: 0 }) },
    fs: { exists: async () => false },
    ui: { copy: async () => undefined, toast: () => undefined },
  }
  return { $, runs }
}

test('Linux opens links with xdg-open and moves files to the trash with gio', async () => {
  const f = fake('', 'linux')
  await openUrl(f.$, 'https://github.com/YounndAI/savepoint')
  await trashPath(f.$, '/home/a/.claude/savepoints/x.md')
  expect(f.runs[0]![0]).toBe('xdg-open')
  expect(f.runs[1]!.slice(0, 2)).toEqual(['gio', 'trash'])
})

test('macOS keeps open and Finder; Windows keeps explorer and the Recycle Bin script', async () => {
  const m = fake('', 'macos')
  await openUrl(m.$, 'https://example.com')
  await trashPath(m.$, '/tmp/a/x.md')
  expect(m.runs[0]![0]).toBe('open')
  expect(m.runs[1]![0]).toBe('osascript')
  const w = fake('Windows_NT', 'unknown')
  await openUrl(w.$, 'https://example.com')
  await trashPath(w.$, 'C:/a/x.md')
  expect(w.runs[0]![0]).toBe('explorer')
  expect(w.runs[1]![0]).toBe('powershell')
})
