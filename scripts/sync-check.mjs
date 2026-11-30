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

// Runs the plugin tests, then compares the shipped files with an installed
// copy by hash. --sync copies files that differ or are missing; it never
// deletes, and lists extra files for a person to remove.
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const HELP = `Usage: node scripts/sync-check.mjs [--to <dir>] [--sync] [--no-test]

  --to <dir>   installed copy to compare (default: the marketplace install,
               ~/.claude/plugins/cache/savepoint/savepoint/<version>)
  --sync       copy differing and missing files into the installed copy
  --no-test    skip "claude plugin test plugin"
  --help       this text

Exit 0 when tests pass and the copies match (or were synced), 1 otherwise.`

// Paths inside plugin/, the folder the marketplace installs.
export const SHIPPED = ['.claude-plugin/plugin.json', '.claude-plugin/icon.png', 'art', 'assets', 'hooks', 'types', 'README.md', 'LICENSE', 'NOTICE']

const args = process.argv.slice(2)
if (args.includes('--help') || args.includes('-h')) {
  console.log(HELP)
  process.exit(0)
}
const at = args.indexOf('--to')
const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..')
// The marketplace installs into a folder named after the plugin version.
const version = JSON.parse(readFileSync(join(repo, 'plugin', '.claude-plugin', 'plugin.json'), 'utf8')).version
const installed = join(homedir(), '.claude', 'plugins', 'cache', 'savepoint', 'savepoint', version)
const target = resolve(at >= 0 && args[at + 1] ? args[at + 1].replace(/^~(?=$|[\\/])/, homedir()) : installed)
const isSync = args.includes('--sync')

const rel = p => p.split(sep).join('/')
function walk(root, base = root, out = []) {
  if (!existsSync(root)) return out
  const st = statSync(root)
  if (st.isFile()) return out.concat(rel(relative(base, root)))
  for (const name of readdirSync(root)) {
    const p = join(root, name)
    if (statSync(p).isDirectory()) walk(p, base, out)
    else out.push(rel(relative(base, p)))
  }
  return out
}
const listShipped = dir => SHIPPED.flatMap(s => walk(join(dir, s), dir)).sort()
const hash = p => createHash('sha256').update(readFileSync(p)).digest('hex')

let failed = false
if (!args.includes('--no-test')) {
  console.log('Running: claude plugin test plugin')
  const r = spawnSync('claude', ['plugin', 'test', 'plugin'], { cwd: repo, encoding: 'utf8', shell: process.platform === 'win32', timeout: 600_000 })
  const tail = String(r.stdout ?? '').concat(String(r.stderr ?? '')).trim().split(/\r?\n/).slice(-3).join('\n')
  console.log(tail)
  if (r.status !== 0) {
    failed = true
    console.log(`Tests failed (exit ${r.status ?? r.error?.message ?? 'unknown'}).`)
  }
}

if (!existsSync(target)) {
  console.log(`Installed copy not found: ${target}`)
  process.exit(1)
}
const plug = join(repo, 'plugin')
const mine = listShipped(plug)
const theirs = new Set(listShipped(target))
const differing = []
const missing = []
for (const f of mine) {
  if (!theirs.has(f)) missing.push(f)
  else if (hash(join(plug, f)) !== hash(join(target, f))) differing.push(f)
}
const mineSet = new Set(mine)
const extra = [...theirs].filter(f => !mineSet.has(f))

console.log(`Compared ${mine.length} shipped files with ${target}`)
console.log(`Differing: ${differing.length}${differing.length ? '\n  ' + differing.join('\n  ') : ''}`)
console.log(`Missing in installed copy: ${missing.length}${missing.length ? '\n  ' + missing.join('\n  ') : ''}`)
console.log(`Extra in installed copy (not removed; remove by hand if unwanted): ${extra.length}${extra.length ? '\n  ' + extra.join('\n  ') : ''}`)

if (isSync && differing.length + missing.length > 0) {
  for (const f of [...differing, ...missing]) {
    mkdirSync(dirname(join(target, f)), { recursive: true })
    copyFileSync(join(plug, f), join(target, f))
  }
  const still = [...differing, ...missing].filter(f => hash(join(plug, f)) !== hash(join(target, f)))
  console.log(still.length ? `Sync left ${still.length} files different.` : `Synced ${differing.length + missing.length} files; read back by hash.`)
  if (still.length) failed = true
} else if (differing.length + missing.length > 0) failed = true

process.exit(failed ? 1 : 0)
