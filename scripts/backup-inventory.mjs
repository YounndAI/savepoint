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

// Inventory before and after an update: the install folder, settings
// presence and the saves folder. Read-only except the JSON it writes.
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, relative, resolve, sep } from 'node:path'

const HELP = `Usage:
  node scripts/backup-inventory.mjs --out <file.json> [--install <dir>] [--saves <dir>] [--settings <file>]
  node scripts/backup-inventory.mjs --diff <a.json> <b.json>

  --install   install folder (default ~/.claude/plugins/cache/savepoint/savepoint,
              every installed version)
  --saves     saves folder (default ./.claude/savepoints)
  --settings  settings file to check for savepoint entries (default ~/.claude/settings.json)
  --out       where to write the inventory JSON
  --diff      compare two inventories; exit 1 when they differ
  --help      this text`

const args = process.argv.slice(2)
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 && args[i + 1] ? args[i + 1].replace(/^~(?=$|[\\/])/, homedir()) : d }
if (args.includes('--help') || args.includes('-h') || args.length === 0) {
  console.log(HELP)
  process.exit(0)
}

const rel = p => p.split(sep).join('/')
function files(root) {
  const out = []
  const go = dir => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name)
      const st = statSync(p)
      if (st.isDirectory()) go(p)
      else out.push({ path: rel(relative(root, p)), size: st.size, mtime: st.mtime.toISOString(), p })
    }
  }
  if (existsSync(root)) go(root)
  return out.sort((a, b) => a.path.localeCompare(b.path))
}

if (args.includes('--diff')) {
  const i = args.indexOf('--diff')
  const [a, b] = [args[i + 1], args[i + 2]].map(f => JSON.parse(readFileSync(f, 'utf8')))
  const lines = []
  for (const part of ['install', 'saves']) {
    const A = new Map(a[part].files.map(f => [f.path, f]))
    const B = new Map(b[part].files.map(f => [f.path, f]))
    for (const [p, f] of A) {
      const g = B.get(p)
      if (!g) lines.push(`${part}: removed ${p}`)
      else if ((f.sha256 ?? f.size) !== (g.sha256 ?? g.size) || f.lines !== g.lines) lines.push(`${part}: changed ${p}${f.lines !== undefined ? ` (lines ${f.lines} -> ${g.lines})` : ''}`)
    }
    for (const p of B.keys()) if (!A.has(p)) lines.push(`${part}: added ${p}`)
  }
  if (a.version !== b.version) lines.push(`version: ${a.version} -> ${b.version}`)
  if (a.settings.hasSavepoint !== b.settings.hasSavepoint) lines.push(`settings savepoint entry: ${a.settings.hasSavepoint} -> ${b.settings.hasSavepoint}`)
  console.log(lines.length ? lines.join('\n') : 'No differences.')
  process.exit(lines.length ? 1 : 0)
}

const install = resolve(opt('--install', join(homedir(), '.claude', 'plugins', 'cache', 'savepoint', 'savepoint')))
const saves = resolve(opt('--saves', join(process.cwd(), '.claude', 'savepoints')))
const settings = resolve(opt('--settings', join(homedir(), '.claude', 'settings.json')))
const out = opt('--out', null)
if (!out) {
  console.log('--out <file.json> is required.\n\n' + HELP)
  process.exit(1)
}

let version = null
// A single install folder holds plugin.json; the cache folder holds one folder per version.
try { version = JSON.parse(readFileSync(join(install, '.claude-plugin', 'plugin.json'), 'utf8')).version ?? null } catch {
  try { version = readdirSync(install).filter(n => existsSync(join(install, n, '.claude-plugin', 'plugin.json'))).sort().join(', ') || null } catch {}
}
const inv = {
  takenAt: new Date().toISOString(),
  version,
  install: { dir: install, exists: existsSync(install), files: files(install).map(({ p, ...f }) => ({ ...f, sha256: createHash('sha256').update(readFileSync(p)).digest('hex') })) },
  settings: { file: settings, exists: existsSync(settings), hasSavepoint: existsSync(settings) && /savepoint/.test(readFileSync(settings, 'utf8')) },
  saves: {
    dir: saves,
    exists: existsSync(saves),
    files: files(saves).map(({ p, ...f }) => (/\.(md|yon|jsonl|txt)$/i.test(f.path) ? { ...f, lines: readFileSync(p, 'utf8').split(/\r?\n/).length } : f)),
  },
}
writeFileSync(out, JSON.stringify(inv, null, 2))
console.log(`Wrote ${out}: version ${version}, ${inv.install.files.length} install files, ${inv.saves.files.length} save files, settings ${inv.settings.exists ? (inv.settings.hasSavepoint ? 'mention savepoint' : 'present, no savepoint entry') : 'missing'}.`)
