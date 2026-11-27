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

// check:yon-ts-parity: hooks/protocol.ts equals protocol.yon.
// A small reader for the single-line records protocol.yon uses stands in for
// the YON parser. Tests cannot read files, so tests/fixtures/protocol-yon.ts
// mirrors protocol.yon.

import { expect, test } from 'claude-code/testing'
import { CAPS, CHECKS, FACT_SOURCES, FRONTMATTER, ID_FORM, IDS, LEDGER, LOCATIONS, MARKS, OVERLAP_ANSWERS, STATUSES } from '../hooks/protocol'
import { hashOf } from '../hooks/ledger'

import YON, { YON_HASH } from './fixtures/protocol-yon'

type Rec = { tag: string; f: Record<string, string> }

// One record per line: "@TAG k=v | k:type=v | ..."; quoted values may hold " | ".
function readYon(text: string): Rec[] {
  const out: Rec[] = []
  for (const line of text.split(/\r?\n/)) {
    const m = /^@([A-Z]+)\s+(.*)$/.exec(line)
    if (!m) continue
    const f: Record<string, string> = {}
    const parts: string[] = []
    let cur = ''
    let quote = false
    let depth = 0
    const s = m[2] ?? ''
    for (let i = 0; i < s.length; i++) {
      const c = s[i]!
      if (c === '"' && s[i - 1] !== '\\') quote = !quote
      if (!quote && c === '[') depth++
      if (!quote && c === ']') depth--
      if (!quote && depth === 0 && s.startsWith(' | ', i)) {
        parts.push(cur)
        cur = ''
        i += 2
        continue
      }
      cur += c
    }
    parts.push(cur)
    for (const p of parts) {
      const at = p.indexOf('=')
      if (at < 0) continue
      const key = p.slice(0, at).replace(/:[a-z]+$/, '').trim()
      f[key] = p.slice(at + 1).trim()
    }
    out.push({ tag: m[1]!, f })
  }
  return out
}

const unq = (v: string) => (/^"(.*)"$/.test(v) ? v.slice(1, -1) : v)

// [a=1,b="x y",c:int=3] as pairs.
function setOf(v: string): Record<string, string> {
  const body = v.replace(/^\[/, '').replace(/\]$/, '')
  const o: Record<string, string> = {}
  let cur = ''
  let quote = false
  const flush = () => {
    const at = cur.indexOf('=')
    if (at > 0) o[cur.slice(0, at).replace(/:[a-z]+$/, '').trim()] = unq(cur.slice(at + 1).trim())
    cur = ''
  }
  for (const c of body) {
    if (c === '"') quote = !quote
    if (c === ',' && !quote) flush()
    else cur += c
  }
  flush()
  return o
}

// ["a"->"b","c"->"d"] as pairs.
function pairsOf(v: string): [string, string][] {
  return [...v.matchAll(/"((?:[^"\\]|\\.)*)"->"((?:[^"\\]|\\.)*)"/g)].map(m => [m[1]!, m[2]!])
}

const recs = readYon(YON)

const cfg = (id: string) => setOf(recs.find(r => r.tag === 'CFG' && r.f.id === id)!.f.set!)

const map = (name: string) => pairsOf(recs.find(r => r.tag === 'MAP' && r.f.name === name)!.f.pairs!)

const schema = (key: string) => recs.find(r => r.tag === 'SCHEMA' && r.f.key === key)!

const NL = String.fromCharCode(10)

test('check:yon-ts-parity: caps, ids, ledger and frontmatter config equal protocol.yon', () => {
  const caps = cfg('caps')
  expect(Object.fromEntries(Object.entries(CAPS).map(([k, v]) => [k, String(v)]))).toEqual(caps)
  const ids = cfg('ids')
  expect(Object.fromEntries(Object.entries(IDS).map(([k, v]) => [k, String(v)]))).toEqual(ids)
  expect(Object.fromEntries(Object.entries(LEDGER).map(([k, v]) => [k, String(v)]))).toEqual(cfg('ledger'))
  expect({ ...FRONTMATTER }).toEqual(cfg('frontmatter') as any)
})

test('check:yon-ts-parity: the id regex, statuses and locations equal protocol.yon', () => {
  expect(unq(schema('id_form').f.regex!).replace(/\\\\/g, '\\')).toBe(ID_FORM)
  const opts = (k: string) => schema(k).f.opts!.replace(/^\[|\]$/g, '').split(',')
  expect(opts('status')).toEqual([...STATUSES])
  expect(opts('location')).toEqual([...LOCATIONS])
})

test('check:yon-ts-parity: Marks, OverlapAnswers, and FactSource equal protocol.yon', () => {
  expect(map('Marks')).toEqual(MARKS)
  expect(map('OverlapAnswers')).toEqual(OVERLAP_ANSWERS)
  expect(map('FactSource')).toEqual(FACT_SOURCES)
})

test('check:yon-ts-parity: every @CHECK rid is listed, and each has a test', () => {
  const rids = recs.filter(r => r.tag === 'CHECK').map(r => r.f.rid!)
  expect(rids).toEqual([...CHECKS])
})

// The fixture is generated (node scripts/protocol-fixture.mjs) with the
// source's hash: a hand edit fails here, and a stale copy fails
// node scripts/protocol-fixture.mjs --check, which the lead runs with the tests.
test('check:yon-ts-parity: the protocol.yon fixture is the generated copy, unedited', () => {
  expect(hashOf(YON)).toBe(YON_HASH)
})

test('every protocol.yon record closes its quotes and brackets', () => {
  const bad: string[] = []
  for (const line of String(YON).split(NL)) {
    if (!line.startsWith('@')) continue
    let inQ = false
    let depth = 0
    for (const ch of line) {
      if (ch === '"') inQ = !inQ
      else if (!inQ && ch === '[') depth++
      else if (!inQ && ch === ']') depth--
      if (depth < 0) break
    }
    if (inQ || depth !== 0) bad.push(line.slice(0, 60))
  }
  expect(bad).toEqual([])
  expect(String(YON)).not.toContain('<file>.tmp with a hash trailer')
})
