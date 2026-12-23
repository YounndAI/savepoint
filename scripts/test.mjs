#!/usr/bin/env node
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

import { spawnSync } from 'node:child_process'
import { cpSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HELP = `Usage: node scripts/test.mjs [name ...]

Runs the tests in tests/ against the plugin in plugin/. Copies both into a
temporary folder, runs "claude plugin test" there and removes that folder.

  name     run only the test files whose name contains this text
  --help   this text

Exits with the code of "claude plugin test".`

const LIMIT_MS = 600_000

const names = process.argv.slice(2)
if (names.includes('--help') || names.includes('-h')) {
  console.log(HELP)
  process.exit(0)
}
const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const tests = join(repo, 'tests')
const isTest = f => /\.test\.tsx?$/.test(f)
const isWanted = p => !isTest(p) || names.length === 0 || names.some(n => basename(p).includes(n))
if (!readdirSync(tests).some(f => isTest(f) && isWanted(f))) {
  console.error(`No test file in tests/ matches: ${names.join(' ')}`)
  process.exit(1)
}

const dir = mkdtempSync(join(tmpdir(), 'savepoint-test-'))
let code = 1
try {
  cpSync(join(repo, 'plugin'), dir, { recursive: true })
  cpSync(tests, join(dir, 'tests'), { recursive: true, filter: isWanted })
  const r = spawnSync('claude', ['plugin', 'test', '.'], { cwd: dir, stdio: 'inherit', shell: process.platform === 'win32', timeout: LIMIT_MS })
  if (r.error) console.error(`claude plugin test did not finish: ${r.error.message}`)
  code = r.status ?? 1
} finally {
  rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
}
process.exit(code)
