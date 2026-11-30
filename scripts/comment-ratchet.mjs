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

import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HELP = `Usage: node scripts/comment-ratchet.mjs [--update]

Comments are banned in code. Existing ones are allowed only up to the count
in scripts/comment-baseline.json; a file may lose comments, never gain them.

  --update   rewrite the baseline to the current counts (only ever lowers it)
  --help     this text

Exempt: license headers, shebangs, @ts- and lint directives, i18n-measure
markers (read by i18n/guards.ts), triple-slash
references, and the English string catalogs in plugin/hooks/i18n/en/
(translator notes). Decisions belong in docs/adr/.`

const args = process.argv.slice(2)
if (args.includes('--help') || args.includes('-h')) { console.log(HELP); process.exit(0) }

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const baselineFile = join(repo, 'scripts', 'comment-baseline.json')
const EXEMPT_PATH = new RegExp('^plugin/hooks/i18n/en/')
const DIRECTIVE = /^\/\/\s*(@ts-|eslint|biome|prettier|i18n-measure$)|^\/\/\/\s*<reference/

function count(src) {
  let n = 0, i = 0, first = true
  const len = src.length
  let quote = null
  while (i < len) {
    const c = src[i], d = src[i + 1]
    if (quote) {
      if (c === '\\') { i += 2; continue }
      if (c === quote) quote = null
      i++; continue
    }
    if (c === '"' || c === "'" || c === '`') { quote = c; i++; continue }
    if (c === '#' && d === '!' && i === 0) { i = src.indexOf('\n'); if (i < 0) break; continue }
    if (c === '/' && d === '/') {
      const end = src.indexOf('\n', i)
      const text = src.slice(i, end < 0 ? len : end)
      const prev = src.slice(src.lastIndexOf('\n', i - 1) + 1, i)
      if (!DIRECTIVE.test(text) && !/https?:$/.test(prev)) n++
      i = end < 0 ? len : end; continue
    }
    if (c === '/' && d === '*') {
      const end = src.indexOf('*/', i + 2)
      const body = src.slice(i, end < 0 ? len : end + 2)
      const license = first && /Copyright|License/.test(body)
      if (!license) n += body.split('\n').length
      i = end < 0 ? len : end + 2; continue
    }
    if (!/\s/.test(c)) first = false
    i++
  }
  return n
}

const files = execFileSync('git', ['ls-files', '*.ts', '*.mjs', '*.js'], { cwd: repo, encoding: 'utf8' })
  .split('\n').filter(f => f && !EXEMPT_PATH.test(f))
const now = Object.fromEntries(files.map(f => [f, count(readFileSync(join(repo, f), 'utf8'))]).filter(([, n]) => n > 0))
const base = existsSync(baselineFile) ? JSON.parse(readFileSync(baselineFile, 'utf8')) : {}

const grew = Object.entries(now).filter(([f, n]) => n > (base[f] ?? 0))
const total = o => Object.values(o).reduce((a, b) => a + b, 0)

if (args.includes('--update')) {
  if (existsSync(baselineFile) && grew.length) { console.log('Refusing to raise the baseline:\n  ' + grew.map(([f, n]) => `${f}: ${base[f] ?? 0} -> ${n}`).join('\n  ')); process.exit(1) }
  writeFileSync(baselineFile, JSON.stringify(Object.fromEntries(Object.entries(now).sort()), null, 2) + '\n')
  console.log(`Baseline written: ${total(now)} comment lines in ${Object.keys(now).length} files.`)
  process.exit(0)
}

console.log(`Comment lines: ${total(now)} (baseline ${total(base)}).`)
if (grew.length) {
  console.log('New comments are not allowed. Move the why into docs/adr/ or the code itself:\n  ' + grew.map(([f, n]) => `${f}: ${base[f] ?? 0} -> ${n}`).join('\n  '))
  process.exit(1)
}
const shrank = Object.entries(base).filter(([f, n]) => (now[f] ?? 0) < n)
if (shrank.length) console.log(`${shrank.length} files are below the baseline; run with --update to lock it in.`)
