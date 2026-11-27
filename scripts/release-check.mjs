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

// Read-only release checks: one version everywhere, referenced assets exist,
// no private paths, other mod names, probe files or tool trailers.
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HELP = `Usage: node scripts/release-check.mjs [--help]

Checks, without changing anything:
  1. version in plugin/.claude-plugin/plugin.json, marketplace.json (if present)
     and the top versioned CHANGELOG entry agree
  2. local files that README.md and docs/*.md link to exist
  3. tracked files hold no private absolute paths (C:\\Users\\, /Users/),
     other mod names (handler-hud, effortless) or probe files
  4. git log holds no Co-Authored-By or "Generated with" trailers
  5. scripts/i18n-check.mjs --release, always: every launch language
     needs its file, so a release with no language files fails here

Exit 0 when all pass, 1 with a list otherwise.`

if (process.argv.includes('--help') || process.argv.includes('-h')) {
  console.log(HELP)
  process.exit(0)
}
const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const git = a => spawnSync('git', ['-C', repo, ...a], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 60_000 })
const problems = []
// Why a git call failed: spawn error, signal or timeout, or its stderr.
const why = r => r.error ? r.error.message : r.status === null ? `no exit status (signal ${r.signal ?? 'none'})` : String(r.stderr ?? '').trim() || `exit ${r.status}`
// Inline code spans hold examples, not real links or paths.
const stripCode = s => s.replace(/`[^`\n]*`/g, '')
// Test fixtures may use placeholder home paths such as /Users/me.
const PLACEHOLDER = /\/Users\/(me|you|user|username|name|example|someone|alice|bob)\b|[A-Za-z]:\\Users\\(me|you|user|username|name|example|someone|alice|bob)\b/i
const isFixture = f => /^plugin\/tests\//.test(f)
// A tracked file deleted in the working tree reads as empty instead of crashing.
const read = p => (existsSync(join(repo, p)) ? readFileSync(join(repo, p), 'utf8') : '')

// 1. Versions.
const versions = {}
try { versions['plugin/.claude-plugin/plugin.json'] = JSON.parse(read('plugin/.claude-plugin/plugin.json')).version } catch (e) { problems.push(`plugin.json unreadable: ${e.message}`) }
for (const m of ['marketplace.json', '.claude-plugin/marketplace.json']) {
  if (!existsSync(join(repo, m))) continue
  try {
    const j = JSON.parse(read(m))
    const v = j.version ?? j.metadata?.version ?? (j.plugins ?? []).find(p => p.name === 'savepoint')?.version
    versions[m] = v
  } catch (e) { problems.push(`${m} unreadable: ${e.message}`) }
}
if (existsSync(join(repo, 'CHANGELOG.md'))) {
  const m = /^##\s*\[?v?(\d+\.\d+\.\d+[^\]\s]*)\]?/m.exec(read('CHANGELOG.md'))
  versions['CHANGELOG.md'] = m ? m[1] : undefined
  if (!m) problems.push('CHANGELOG.md has no versioned entry (top entry is not "## x.y.z")')
} else problems.push('CHANGELOG.md missing')
const vs = Object.entries(versions).filter(([, v]) => v !== undefined)
if (new Set(vs.map(([, v]) => v)).size > 1) problems.push(`versions disagree: ${vs.map(([f, v]) => `${f}=${v}`).join(', ')}`)

// Tracked files.
const ls = git(['ls-files', '-z'])
const tracked = ls.status === 0 ? ls.stdout.split('\0').filter(Boolean) : []
if (ls.status !== 0) problems.push(`git ls-files failed: ${why(ls)}`)

// 2. Referenced local assets.
const docs = tracked.filter(f => f === 'README.md' || /^docs\/.*\.md$/.test(f))
for (const d of docs) {
  const text = stripCode(read(d).replace(/^```[\s\S]*?^```/gm, ''))
  const refs = [...text.matchAll(/\]\(([^)\s]+)(?:\s+"[^"]*")?\)|<img[^>]+src="([^"]+)"/g)].map(m => m[1] ?? m[2])
  for (const r of refs) {
    if (/^(https?:|mailto:|#|data:)/.test(r)) continue
    const p = decodeURI(r.split('#')[0])
    if (p && !existsSync(join(repo, dirname(d), p))) problems.push(`${d}: missing ${r}`)
  }
}

// 3. Leak scan.
const LEAKS = [
  [/[A-Za-z]:\\Users\\/, 'private Windows path'],
  [/(^|[\s"'`(])\/Users\/[A-Za-z]/, 'private macOS path'],
  [/handler-hud/i, 'other mod name handler-hud'],
  [/\beffortless\b/i, 'other mod name effortless'],
]
const SELF = 'scripts/release-check.mjs'
for (const f of tracked) {
  if (/(^|\/)probe[-_.]|probe-log/i.test(f)) problems.push(`probe file tracked: ${f}`)
  if (f === SELF || /\.(png|jpe?g|gif|webp|ico|mp4|woff2?|ttf|zip)$/i.test(f)) continue
  let text
  try { text = read(f) } catch { continue }
  text.split(/\r?\n/).forEach((line, i) => {
    if (isFixture(f) && PLACEHOLDER.test(line)) line = line.replace(new RegExp(PLACEHOLDER.source, 'gi'), '')
    for (const [re, what] of LEAKS) if (re.test(line)) problems.push(`${f}:${i + 1}: ${what}`)
  })
}

// 4. Trailers.
const log = git(['log', '--format=%H%x00%B%x01'])
if (log.status === 0) {
  for (const entry of log.stdout.split('\x01')) {
    const [sha, body = ''] = entry.trim().split('\0')
    if (!sha) continue
    if (/^co-authored-by:/im.test(body)) problems.push(`commit ${sha.slice(0, 7)}: Co-Authored-By trailer`)
    if (/generated with/i.test(body)) problems.push(`commit ${sha.slice(0, 7)}: "Generated with" line`)
  }
} else problems.push(`git log failed: ${why(log)}`)

// 5. Languages.
const localesDir = join(repo, 'plugin/hooks/i18n/locales')
// Strict whether or not files exist: losing the whole folder must fail too.
const localeCount = existsSync(localesDir) ? readdirSync(localesDir).filter(n => /\.json$/i.test(n)).length : 0
if (localeCount === 0) problems.push('languages: plugin/hooks/i18n/locales holds no language files; the 1.0.0 release needs every launch language')
const i18n = spawnSync(process.execPath, [join(repo, 'scripts/i18n-check.mjs'), '--release'], { cwd: repo, encoding: 'utf8', timeout: 120_000 })
const i18nOut = `${i18n.stdout ?? ''}${i18n.stderr ?? ''}`.trim()
if (i18n.status !== 0) problems.push(`i18n-check --release failed: ${i18n.error ? i18n.error.message : i18nOut.split('\n').slice(-12).join(' | ')}`)

console.log(`Versions: ${vs.map(([f, v]) => `${f}=${v}`).join(', ') || 'none found'}`)
console.log(`Scanned ${tracked.length} tracked files, ${docs.length} docs.`)
if (problems.length) {
  console.log(`${problems.length} problems:`)
  for (const p of problems) console.log(`  ${p}`)
  process.exit(1)
}
console.log('All release checks pass.')
