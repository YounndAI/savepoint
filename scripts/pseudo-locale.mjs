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

// Writes the pseudo languages built from the English catalog into
// plugin/tests/fixtures/pseudo/, for looking at and for the width harness
// (plugin/tests/fixtures/l10n-fit.ts builds the same files in memory). Never into
// plugin/hooks/i18n/locales: pseudo languages do not ship. Needs Node 22.18 or later.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { register } from 'node:module'

const HELP = `Usage: node scripts/pseudo-locale.mjs [--check] [--help]

Builds one file per pseudo language from the English catalog:
  en-XA     accented Latin, about 1.35 times as long, in ⟦ ⟧
  qps-Hani  full-width ideographs, no spaces between words, in ⟦ ⟧
  qps-Deva  Devanagari syllables, about 1.2 times as long, in ⟦ ⟧
into plugin/tests/fixtures/pseudo/<tag>.json.

The qps tags are private use and have no Intl data; their files name the
language of the script they imitate ("intl": ja for qps-Hani, hi for
qps-Deva), so numbers, times, dates and plurals follow it.

  --check   change nothing; exit 1 when a file is missing or out of date`

if (process.argv.includes('--help') || process.argv.includes('-h')) {
  console.log(HELP)
  process.exit(0)
}
const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..')
register(pathToFileURL(join(repo, 'design/render/hooks.mjs')).href)
const { pseudoLocales } = await import(pathToFileURL(join(repo, 'plugin/tests/fixtures/l10n-fit.ts')).href)
const { validateLocale } = await import(pathToFileURL(join(repo, 'plugin/hooks/i18n/check.ts')).href)
const { EN } = await import(pathToFileURL(join(repo, 'plugin/hooks/i18n/en.ts')).href)

const dir = join(repo, 'plugin/tests/fixtures/pseudo')
const isCheck = process.argv.includes('--check')
const files = pseudoLocales()
const bad = []
for (const [tag, file] of Object.entries(files)) {
  const v = validateLocale(JSON.parse(JSON.stringify(file)), EN)
  if (!v.file || v.problems.length) bad.push(`${tag}: the core reports ${v.file ? v.problems.length + v.more : 'a rejected file'} problem(s): ${v.problems.slice(0, 3).map(p => `${p.key ?? '-'} ${p.reason}`).join('; ')}`)
  const text = JSON.stringify(file, null, 1) + '\n'
  const path = join(dir, `${tag}.json`)
  if (isCheck) {
    let have = null
    try { have = readFileSync(path, 'utf8') } catch {}
    if (have !== text) bad.push(`${tag}.json: ${have === null ? 'missing' : 'out of date'} (run node scripts/pseudo-locale.mjs)`)
  } else {
    mkdirSync(dir, { recursive: true })
    writeFileSync(path, text)
  }
}
if (isCheck) {
  let names = []
  try { names = readdirSync(dir) } catch {}
  for (const n of names) if (n.endsWith('.json') && !(n.slice(0, -5) in files)) bad.push(`${n}: not a pseudo language any more`)
}
if (bad.length) {
  for (const b of bad) console.log(b)
  process.exit(1)
}
console.log(`${isCheck ? 'up to date' : 'wrote'}: ${Object.keys(files).map(t => `${t}.json`).join(', ')} (${Object.keys(EN).length} keys)`)
