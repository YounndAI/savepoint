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

// Read-only checks on the real language files and sources (tests cannot read
// files). Needs Node 22.18 or later (runs the TypeScript checks directly).
import { existsSync, lstatSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { register } from 'node:module'

const HELP = `Usage: node scripts/i18n-check.mjs [--release] [--help]

Checks, without changing anything:
  1. every hooks/i18n/locales/*.json: valid JSON, no duplicate keys, the
     shape and every message checked against English (placeholders, plural
     categories), complete, file name equal to the tag
  2. aliases include the English name of the language
  3. no price or money words (English words count in every file)
  4. hooks/*.ts(x): no code parses text returned by t(), ts() or tr(), keeps
     it in a variable it then compares, keys a table by it, or compares an
     English catalog text; failing in the band files, reported elsewhere
     until their strings move
  5. report only: string literals in UI code that look like shown English
  7. no tag, endonym or alias is claimed by two files (or by English)
  8. every literal key in t(), ts() and ref() is in the English catalog
     (fails); catalog keys no call names are reported

  6. every launch language has a file (de, es, fr, id, it, ja, ko,
     pt-BR, ro, zh-Hans): reported, and required with --release; keys
     still pending translation (en.ts PENDING_KEYS) likewise

Exit 0 when 1-4 and 8 (and 6 with --release) pass, 1 with a list otherwise.`

if (process.argv.includes('--help') || process.argv.includes('-h')) {
  console.log(HELP)
  process.exit(0)
}
const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..')
register(pathToFileURL(join(repo, 'design/render/hooks.mjs')).href)
const { validateLocale } = await import(pathToFileURL(join(repo, 'plugin/hooks/i18n/check.ts')).href)
const { bannedHits, checkKeyUses, englishTexts, findParsedText, findHardcoded, usesI18n } = await import(pathToFileURL(join(repo, 'plugin/hooks/i18n/guards.ts')).href)
const { EN, EN_META, PENDING_KEYS } = await import(pathToFileURL(join(repo, 'plugin/hooks/i18n/en.ts')).href)

const problems = []
const notes = []
const isRelease = process.argv.includes('--release')

// Duplicate keys inside any JSON object: JSON.parse keeps only the last one.
// Keys are compared decoded, so "one" and "\u006fne" are the same key.
function duplicateKeys(text) {
  const out = []
  const stack = []
  const re = /"((?:[^"\\]|\\.)*)"\s*(:)?|[{}[\]]/g
  for (const m of text.matchAll(re)) {
    const tok = m[0]
    if (tok === '{') stack.push(new Set())
    else if (tok === '[') stack.push(null)
    else if (tok === '}' || tok === ']') stack.pop()
    else if (m[2] === ':') {
      const keys = stack[stack.length - 1]
      if (!keys) continue
      let key = m[1]
      try {
        key = JSON.parse(`"${m[1]}"`)
      } catch {}
      if (keys.has(key)) out.push(key)
      keys.add(key)
    }
  }
  return out
}

const dir = join(repo, 'plugin/hooks/i18n/locales')
const names = existsSync(dir) ? readdirSync(dir).filter(n => /\.json$/i.test(n)).sort() : []
const english = new Intl.DisplayNames('en', { type: 'language' })
const fold = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
const seenTags = new Map()
// Every name a file claims (tag, endonym, aliases), folded, to its file; English first.
const owners = new Map([EN_META.tag, EN_META.endonym, ...EN_META.aliases].map(n => [fold(n), 'English']))
for (const name of names) {
  const p = join(dir, name)
  try {
    // lstat: a link is reported, never followed.
    const st = lstatSync(p)
    if (st.isSymbolicLink() || !st.isFile()) {
      problems.push(`${name}: not a plain file`)
      continue
    }
    const text = readFileSync(p, 'utf8').replace(/^\uFEFF/, '')
    let json
    try {
      json = JSON.parse(text)
    } catch (e) {
      problems.push(`${name}: not valid JSON: ${e.message}`)
      continue
    }
    for (const k of duplicateKeys(text)) problems.push(`${name}: duplicate key "${k}"`)
    const v = validateLocale(json, EN)
    // A key still waiting for its translation (en.ts PENDING_KEYS) shows in
    // English: noted, and a failure only with --release.
    const isPending = pr => pr.reason === 'missing' && pr.key !== null && PENDING_KEYS.has(pr.key)
    // Pending keys are counted from the file itself: the validator lists at
    // most MAX_PROBLEMS, so a long pending list would otherwise spill into
    // "more problems" and fail a non-release check.
    const msgs = json && typeof json === 'object' && json.messages && typeof json.messages === 'object' ? json.messages : {}
    const pendingKeys = [...PENDING_KEYS].filter(k => !Object.hasOwn(msgs, k))
    const unlisted = pendingKeys.length - v.problems.filter(isPending).length
    if (pendingKeys.length > 0) (isRelease ? problems : notes).push(`${name}: ${pendingKeys.length} key${pendingKeys.length === 1 ? '' : 's'} pending translation (English shows): ${pendingKeys.join(', ')}`)
    for (const pr of v.problems.filter(pr => !isPending(pr))) problems.push(`${name}: ${pr.key ? `${pr.key}: ` : ''}${pr.reason}`)
    const more = v.more - Math.max(0, unlisted)
    if (more > 0) problems.push(`${name}: ${more} more problems`)
    if (!v.file) continue
    const lower = v.file.tag.toLowerCase()
    if (name.replace(/\.json$/i, '').toLowerCase() !== lower) problems.push(`${name}: file name should be ${v.file.tag}.json`)
    if (lower === 'en' || seenTags.has(lower)) problems.push(`${name}: tag ${v.file.tag} is already used${seenTags.has(lower) ? ` by ${seenTags.get(lower)}` : ''}`)
    else seenTags.set(lower, name)
    let exonyms = []
    try {
      exonyms = [english.of(v.file.tag), english.of(v.file.tag.split('-')[0])].filter(Boolean).map(fold)
    } catch {}
    if (!v.file.aliases.map(fold).some(a => exonyms.includes(a))) problems.push(`${name}: aliases lack the English name (${exonyms.join(' or ') || 'unknown'})`)
    // The runtime keeps the first owner of a name and drops the rest; say so here.
    for (const n of [v.file.tag, v.file.endonym, ...v.file.aliases]) {
      const k = fold(n)
      if (k === '') continue
      const o = owners.get(k)
      if (o !== undefined && o !== name) problems.push(`${name}: "${n}" is already a name of ${o}`)
      else owners.set(k, name)
    }
    // Only the checked text (what can show), the picker label included.
    for (const h of bannedHits(v.file.tag, { endonym: v.file.endonym, ...v.file.messages })) problems.push(`${name}: ${h.key}: price word "${h.word}"`)
  } catch (e) {
    problems.push(`${name}: could not be checked: ${e?.message ?? e}`)
  }
}

// The launch languages (English is built in). --release requires each.
const ROSTER = ['de', 'es', 'fr', 'id', 'it', 'ja', 'ko', 'pt-BR', 'ro', 'zh-Hans']
const absent = ROSTER.filter(tag => !seenTags.has(tag.toLowerCase()))
if (absent.length > 0) {
  const line = `launch languages without a valid file: ${absent.join(', ')}`
  if (isRelease) problems.push(line)
  else notes.push(`${line} (required with --release)`)
}

// Source guards.
const hooks = join(repo, 'plugin/hooks')
const sources = readdirSync(hooks).filter(n => /\.tsx?$/.test(n)).map(n => [n, readFileSync(join(hooks, n), 'utf8')])
// The band slice has moved to ids, so a hit there fails; the other files are
// reported until their string slices land.
const BAND_FILES = new Set(['state.ts', 'band-pure.ts', 'band.tsx', 'usage.ts', 'model.ts', 'footer.tsx'])
const englishCatalog = englishTexts(EN)
for (const [n, src] of sources) {
  const hits = usesI18n(src) ? findParsedText(src, englishCatalog) : findParsedText(src.replace(/(?<![\w$.])(?:t|ts|tr)\(/g, '_x('), englishCatalog)
  if (hits.length === 0) continue
  if (BAND_FILES.has(n)) for (const hit of hits) problems.push(`hooks/${n}: rendered text parsed, ${hit}`)
  else notes.push(`hooks/${n}: ${hits.length} place${hits.length === 1 ? '' : 's'} parse shown text (fails once its strings move): ${hits.slice(0, 3).join('; ')}`)
}
// Key uses: every literal key in t(), ts() and ref() must exist (fails);
// catalog keys no source names are reported, so dead keys are seen.
{
  const i18nDir = join(hooks, 'i18n')
  const keySources = Object.fromEntries([
    ...sources.filter(([, src]) => usesI18n(src)),
    ...readdirSync(i18nDir).filter(n => /\.tsx?$/.test(n) && n !== 'guards.ts').map(n => [`i18n/${n}`, readFileSync(join(i18nDir, n), 'utf8')]),
  ])
  const uses = checkKeyUses(keySources, EN)
  for (const u of uses.unknown) problems.push(`hooks/${u}: key not in the English catalog`)
  if (uses.unused.length > 0) notes.push(`${uses.unused.length} catalog key${uses.unused.length === 1 ? '' : 's'} named by no t(), ts() or ref() call (tables, getters or dead): ${uses.unused.slice(0, 8).join(', ')}${uses.unused.length > 8 ? ', ...' : ''}`)
  if (uses.dynamic.length > 0) notes.push(`${uses.dynamic.length} call${uses.dynamic.length === 1 ? '' : 's'} with a key that is not a literal: ${uses.dynamic.slice(0, 3).join('; ')}`)
}

// Report only until the strings move into the catalog.
// Only the bare product name: "savepoint could not ..." is a sentence.
const ALLOW = [/^savepoint$/i]
for (const [n, src] of sources) {
  if (!/(?:scenes|pane|menu|band|tabs|footer|onboard)/.test(n)) continue
  const hits = findHardcoded(src, ALLOW)
  if (hits.length > 0) notes.push(`hooks/${n}: ${hits.length} English literal${hits.length === 1 ? '' : 's'} not in the catalog yet`)
}

console.log(`${names.length} language file${names.length === 1 ? '' : 's'} checked.`)
for (const n of notes) console.log(`note: ${n}`)
if (problems.length > 0) {
  console.log(problems.map(p => `- ${p}`).join('\n'))
  process.exit(1)
}
console.log('i18n checks passed.')
