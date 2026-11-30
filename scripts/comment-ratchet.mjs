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
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HELP = `Usage: node scripts/comment-ratchet.mjs [--update | --self-test | --list <file>]

Counts comment lines per file and fails when any file has more than its
baseline. Files may lose comments, never gain them.

  --update      lower the baseline to the current counts (never raises it)
  --self-test   run the scanner's own test cases
  --list <file> print the comments the scanner finds in one file
  --help        this text

Config: .comment-ratchet.json at the repo root (all keys optional):
  extensions  file extensions to scan
  exclude     path regexes to skip (vendored, generated, string catalogs)
  markers     comment words that code or tools read; such comments never count
  baseline    path of the baseline file`

const DEFAULTS = {
  extensions: ['ts', 'tsx', 'mts', 'cts', 'js', 'jsx', 'mjs', 'cjs'],
  exclude: [],
  markers: [],
  baseline: 'scripts/comment-baseline.json',
}
const TOOL_WORDS = ['@ts-', 'eslint', 'biome', 'prettier', 'istanbul', 'c8 ', 'v8 ', '@jsx', '#__PURE__', '@__PURE__', 'webpack', 'vite-ignore', '@vite-ignore', 'SPDX-License-Identifier', '@license', '@preserve', 'global ', 'jshint', '@flow', 'tslint']

const REGEX_AFTER = new Set(['(', ',', '=', ':', '[', '!', '&', '|', '?', '{', '}', ';', '+', '-', '*', '%', '<', '>', '~', '^', '', '=>'])
const REGEX_KEYWORDS = new Set(['return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void', 'throw', 'case', 'do', 'else', 'yield', 'await'])

export function scan(src) {
  const out = []
  const len = src.length
  let i = 0
  let prev = ''
  const braces = []
  if (src.startsWith('#!')) i = Math.max(0, src.indexOf('\n'))
  const lineAt = p => src.slice(0, p).split('\n').length
  const skipString = q => {
    i++
    while (i < len && src[i] !== q) { if (src[i] === '\\') i++; else if (src[i] === '\n') break; i++ }
    i++
  }
  const skipRegex = () => {
    i++
    let cls = false
    while (i < len) {
      const c = src[i]
      if (c === '\\') { i += 2; continue }
      if (c === '\n') break
      if (cls) { if (c === ']') cls = false } else if (c === '[') cls = true
      else if (c === '/') { i++; break }
      i++
    }
    while (i < len && /[a-z]/i.test(src[i])) i++
  }
  const skipTemplateText = () => {
    while (i < len) {
      const c = src[i]
      if (c === '\\') { i += 2; continue }
      if (c === '`') { i++; return 'end' }
      if (c === '$' && src[i + 1] === '{') { i += 2; return 'expr' }
      i++
    }
    return 'end'
  }
  while (i < len) {
    const c = src[i], d = src[i + 1]
    if (c === '/' && d === '/') {
      const end = src.indexOf('\n', i)
      const stop = end < 0 ? len : end
      out.push({ line: lineAt(i), lines: 1, text: src.slice(i, stop).replace(/\r$/, ''), first: false })
      i = stop
      continue
    }
    if (c === '/' && d === '*') {
      const end = src.indexOf('*/', i + 2)
      const stop = end < 0 ? len : end + 2
      const text = src.slice(i, stop)
      out.push({ line: lineAt(i), lines: text.split('\n').length, text, first: prev === '' })
      i = stop
      continue
    }
    if (c === '"' || c === "'") { skipString(c); prev = 'str'; continue }
    if (c === '`') {
      i++
      if (skipTemplateText() === 'expr') braces.push('tpl')
      prev = 'str'
      continue
    }
    if (c === '{') { braces.push('{'); prev = '{'; i++; continue }
    if (c === '}') {
      const top = braces.pop()
      i++
      if (top === 'tpl') {
        if (skipTemplateText() === 'expr') braces.push('tpl')
        prev = 'str'
      } else prev = '}'
      continue
    }
    if (c === '/') {
      if (REGEX_AFTER.has(prev) || REGEX_KEYWORDS.has(prev)) { skipRegex(); prev = 'regex'; continue }
      prev = '/'
      i++
      continue
    }
    if (/\s/.test(c)) { i++; continue }
    if (/[A-Za-z_$0-9]/.test(c)) {
      let j = i
      while (j < len && /[A-Za-z_$0-9]/.test(src[j])) j++
      prev = src.slice(i, j)
      i = j
      continue
    }
    if (c === '=' && d === '>') { prev = '=>'; i += 2; continue }
    if (c === ')' || c === ']') { prev = ')'; i++; continue }
    prev = c
    i++
  }
  return out
}

export function countable(comments, markers = []) {
  const words = [...TOOL_WORDS, ...markers]
  return comments.filter(cm => {
    const body = cm.text.replace(/^\/\/\/?|^\/\*+|\*+\/$/g, '').trim()
    if (cm.text.startsWith('///') && body.startsWith('<reference')) return false
    if (cm.first && /Copyright|License|SPDX/i.test(cm.text)) return false
    if (words.some(w => body.startsWith(w) || body === w.trim())) return false
    if (markers.some(m => new RegExp(`(^|\\s)${m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\s|$)`).test(body))) return false
    return true
  }).reduce((n, cm) => n + cm.lines, 0)
}

const CASES = [
  ['const a = 1 // note', 1],
  ['const r = /[/*]/;', 0],
  ['const r = /"/; const s = 1 // real', 1],
  ['const t = `a ${b /* inside */ } c`', 1],
  ['const t = `x ${`y ${z}`} // not a comment`', 0],
  ['const u = "http://example.com"', 0],
  ['const d = a / b / c', 0],
  ['if (x) return /a\\/b/.test(s)', 0],
  ['x = y // i18n-measure', 0],
  ['// eslint-disable-next-line\nfoo()', 0],
  ['/* eslint-disable */', 0],
  ['/*\n * Copyright 2026 X\n */\nconst a = 1', 0],
  ['const a = 1\n/*\n * two\n */', 3],
  ['// SPDX-License-Identifier: MIT', 0],
  ['/// <reference types="node" />', 0],
  ['const re = /\\/\\//g // after a slash regex', 1],
]

function selfTest() {
  let bad = 0
  for (const [src, want] of CASES) {
    const got = countable(scan(src), ['i18n-measure'])
    if (got !== want) { bad++; console.log(`FAIL ${JSON.stringify(src)}: got ${got}, want ${want}`) }
  }
  console.log(bad ? `${bad} of ${CASES.length} cases failed.` : `All ${CASES.length} scanner cases pass.`)
  return bad === 0
}

function main() {
  const args = process.argv.slice(2)
  if (args.includes('--help') || args.includes('-h')) { console.log(HELP); return 0 }
  if (args.includes('--self-test')) return selfTest() ? 0 : 1
  const repo = execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd: dirname(fileURLToPath(import.meta.url)), encoding: 'utf8' }).trim()
  const cfgFile = join(repo, '.comment-ratchet.json')
  const cfg = { ...DEFAULTS, ...(existsSync(cfgFile) ? JSON.parse(readFileSync(cfgFile, 'utf8')) : {}) }
  const li = args.indexOf('--list')
  if (li >= 0) {
    const f = args[li + 1]
    for (const cm of scan(readFileSync(resolve(f), 'utf8'))) console.log(`${cm.line}: ${cm.text.split('\n')[0]}`)
    return 0
  }
  const exclude = cfg.exclude.map(p => new RegExp(p))
  const files = execFileSync('git', ['ls-files', ...cfg.extensions.map(e => `*.${e}`)], { cwd: repo, encoding: 'utf8' })
    .split('\n').filter(f => f && !exclude.some(r => r.test(f)))
  const now = Object.fromEntries(files.map(f => [f, countable(scan(readFileSync(join(repo, f), 'utf8')), cfg.markers)]).filter(([, n]) => n > 0))
  const baselineFile = join(repo, cfg.baseline)
  const hasBase = existsSync(baselineFile)
  const base = hasBase ? JSON.parse(readFileSync(baselineFile, 'utf8')) : {}
  const grew = Object.entries(now).filter(([f, n]) => n > (base[f] ?? 0))
  const total = o => Object.values(o).reduce((a, b) => a + b, 0)
  const show = list => list.map(([f, n]) => `${f}: ${base[f] ?? 0} -> ${n}`).join('\n  ')
  if (args.includes('--update')) {
    if (hasBase && grew.length) { console.log('Refusing to raise the baseline:\n  ' + show(grew)); return 1 }
    writeFileSync(baselineFile, JSON.stringify(Object.fromEntries(Object.entries(now).sort()), null, 2) + '\n')
    console.log(`Baseline written: ${total(now)} comment lines in ${Object.keys(now).length} files.`)
    return 0
  }
  if (!hasBase) { console.log(`No baseline at ${cfg.baseline}. Run with --update once to create it.`); return 1 }
  console.log(`Comment lines: ${total(now)} (baseline ${total(base)}).`)
  if (grew.length) { console.log('New comments are not allowed. Put the reason in docs/adr/ or in the code itself:\n  ' + show(grew)); return 1 }
  const shrank = Object.entries(base).filter(([f, n]) => (now[f] ?? 0) < n)
  if (shrank.length) console.log(`${shrank.length} files are below the baseline; run with --update to lock it in.`)
  return 0
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main())
