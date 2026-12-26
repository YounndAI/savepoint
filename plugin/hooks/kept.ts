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

import { canonHead, closed, CODE_OPEN, codeLines, ownTop, parseBody, type Row, type Section } from './ledger'
import { FREE_TARGETS, ID_SECTIONS, SECTION_ORDER, type FreeHead } from './protocol'

const NL = '\n'
const FREE = Object.keys(FREE_TARGETS) as FreeHead[]
const USEFUL: readonly FreeHead[] = ['Rules', 'Where']
const DONE: readonly FreeHead[] = ['State', 'Next']
const PART = { useful: 'Still useful', done: 'Earlier states and steps' } as const
const NOT_KEPT = 'Removed or reworded lines, not open unless said above. Kept here because the session history could not be written.'
const TOP = 'Above the first heading'

export const KEPT_MAX = 500_000
const FRESH_MAX = 200_000
const SHORT_LABEL = 41
const LONG_LABEL = 200

export type Left = { head: FreeHead; text: string; point?: string }
export type KeptCounts = Record<FreeHead, number>

type Kind = 'item' | 'row' | 'code' | 'text'
type Entry = { labels: readonly string[]; kind: Kind; body: string; under: string }

const ITEM = /^(\s*)(?:[-*+]|\d+[.)])\s+(?=\S)/
const HEADING = /^(#{1,6})\s+(\S.*?)(?:\s+#+)?\s*$/
const INLINE = /`[^`\n]+`/g
const BOLD = /\*\*(\S(?:[^*]*\S)?)\*\*/g
const HOLD = String.fromCharCode(0xe000)
const HELD = new RegExp(`${HOLD}(\\d+)${HOLD}`, 'g')

const isFree = (head: string): head is FreeHead => (FREE as string[]).includes(head)
const isBreak = (l: string) => /^\s*([-*_])(?:\s*\1){2,}\s*$/.test(l)
const isBlank = (l: string) => l.trim() === '' || isBreak(l)
const isRow = (l: string) => /^\s*\|/.test(l)
const isRuleRow = (l: string) => /^\s*\|[\s:|-]+$/.test(l)
const isItem = (l: string) => ITEM.test(l)
const isNumbered = (l: string) => /^\s*\d/.test(l)
const USUAL_LINE = /^\**(?:Done|Checked|Not checked|Blocked|Running)\b[^:：]{0,80}[:：]/i
const isUsual = (text: string) => /^(?:Done|Checked|Not checked|Blocked|Running):$/i.test(text)
const indentOf = (l: string) => /^\s*/.exec(l)![0].length
const dedent = (l: string, n: number) => l.slice(Math.min(n, indentOf(l)))
const hasColon = (l: string) => /[:：]\**\s*$/.test(l)
const isBold = (l: string) => /^\*\*[^*]+\*\*$/.test(l.trim())

function tidyLine(text: string): string {
  const code: string[] = []
  return text
    .replace(INLINE, c => `${HOLD}${code.push(c) - 1}${HOLD}`)
    .replace(BOLD, '$1')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(HELD, (_, i) => code[Number(i)] ?? '')
}

function tidy(text: string): string {
  const lines = text.split(NL)
  const code = codeLines(lines)
  const out: string[] = []
  let prose: string[] = []
  const flush = () => {
    const l = tidyLine(prose.join(' '))
    if (l !== '') out.push(l)
    prose = []
  }
  for (const [i, l] of lines.entries()) {
    if (code[i] === 0) prose.push(l)
    else {
      flush()
      out.push(l)
    }
  }
  flush()
  return out.join(NL)
}

const withColon = (text: string) => (/[.!?。！？:：]$/.test(text) ? text : `${text}:`)
const tailOf = (text: string) => {
  if (text.length <= LONG_LABEL) return text
  const end = text.slice(-LONG_LABEL)
  return `… ${end.slice(end.indexOf(' ') + 1)}`
}

function rowOf(l: string): { body: string; cells: string } {
  const cells = l.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(c => c.trim())
  const isPlain = cells.every(c => c !== '' && !c.includes(': ') && c.split('`').length % 2 === 1)
  return { body: isPlain ? cells.join(': ') : l.trim(), cells: cells.join(' | ') }
}

function entriesIn(lines: readonly string[]): Entry[] {
  const code = codeLines(lines)
  const size = lines.length
  const nextOf: number[] = new Array(size + 2).fill(size)
  for (let i = size - 1; i >= 0; i--) nextOf[i] = code[i]! > 0 || !isBlank(lines[i]!) ? i : nextOf[i + 1]!
  const out: Entry[] = []
  let titles: { level: number; text: string }[] = []
  let label: { text: string; isBare: boolean } | null = null
  let isAlone = false
  let used: Kind | '' = ''
  let group: { labels: readonly string[]; indent: number; isFlat: boolean; isNumbered: boolean } | null = null
  let open: Entry | null = null
  let offset = 0
  let top = 0
  let under = ''
  let isGap = false

  const line = (i: number) => lines[i]!.trimEnd()
  const isPlain = (i: number) => i < size && code[i] === 0 && !isBlank(line(i)) && !isRow(line(i)) && !isItem(line(i)) && !HEADING.test(line(i))
  const isList = (i: number) => i < size && (code[i]! > 0 || isItem(line(i)) || isRow(line(i)))
  const push = (labels: readonly string[], kind: Kind, body: string, head = '') => {
    const e: Entry = { labels, kind, body, under: head }
    out.push(e)
    return e
  }
  const above = () => titles.map(x => x.text)
  const labelsFor = (kind: Kind): string[] => {
    const isOver = used !== '' && kind !== 'code' && (used === 'code' || (isGap && (kind !== used || kind === 'text')))
    if (isOver) label = null
    used = kind
    isAlone = false
    return label === null ? above() : [...above(), label.text]
  }
  const endLabel = () => {
    if (isAlone && label !== null) push(above(), 'text', label.text)
    isAlone = false
    label = null
    used = ''
    group = null
    open = null
    under = ''
  }
  const setLabel = (text: string, isBare = false, isSentence = false) => {
    const over = label !== null && used === '' && (isBare || !isUsual(label.text)) ? label.text : ''
    if (over !== '') isAlone = false
    endLabel()
    const whole = tidy(text)
    const short = tailOf(whole)
    const isWhole = !isSentence && short === whole
    if (!isWhole) push(over === '' ? above() : [...above(), over], 'text', text)
    label = { text: `${over}${over === '' ? '' : ' '}${withColon(short)}`, isBare }
    isAlone = isWhole && !isUsual(label.text)
  }
  const setTitle = (level: number, text: string, next: number) => {
    endLabel()
    titles = text === NOT_KEPT ? [] : titles.filter(x => x.level < level)
    if (text === NOT_KEPT) return
    const whole = tidy(text)
    const name = withColon(tailOf(whole))
    const sub = next < size && code[next] === 0 ? HEADING.exec(line(next)) : null
    if (next === size || (sub !== null && sub[1]!.length <= level) || whole.length > LONG_LABEL) push(above(), 'text', withColon(whole))
    titles = [...titles, { level, text: name }]
  }

  for (let at = 0; at < size; at++) {
    const l = line(at)
    const indent = indentOf(l)
    if (code[at]! > 0) {
      let end = at
      while (code[end + 1] === code[at]) end++
      const less = open === null ? indent : Math.min(indent, offset)
      const block = lines.slice(at, end + 1).map(x => dedent(x, less)).join(NL)
      if (open === null) {
        group = null
        open = push(labelsFor('code'), 'code', block)
        offset = 0
      } else open.body += `${NL}${block}`
      isGap = false
      at = end
      continue
    }
    if (isBlank(l)) {
      if (isBreak(l) && (isGap || used !== '')) endLabel()
      isGap = true
      under = ''
      const n = nextOf[at]!
      const isJoined = n < size && (indentOf(lines[n]!) > 0 || (code[n]! > 0 && open !== null && hasColon(open.body)))
      if (!isJoined) open = null
      continue
    }
    const title = HEADING.exec(l)
    if (title) {
      setTitle(title[1]!.length, title[2]!, nextOf[at + 1]!)
      isGap = false
      continue
    }
    if (isRow(l) && (open === null || indent === 0)) {
      open = null
      group = null
      if (!isRuleRow(l)) {
        const row = rowOf(l)
        const isHead = at + 1 < size && isRuleRow(line(at + 1))
        const isPlace = row.cells.toLowerCase() === 'place | what'
        if (isHead) under = ''
        if (!isPlace) push(labelsFor('row'), 'row', row.body, under)
        if (isHead && !isPlace) under = row.cells
      }
      isGap = false
      continue
    }
    under = ''
    const item = ITEM.exec(l)
    if (item) {
      const body = l.slice(item[0].length)
      if (open === null && group === null) top = indent
      top = Math.min(top, indent)
      if (group?.isFlat === true && indent === top && isNumbered(l) === group.isNumbered) {
        open = push(group.labels, 'item', body)
        offset = item[0].length
      } else if (indent > top && group !== null && (open === null || indent <= group.indent)) {
        open = push(group.labels, 'item', body)
        offset = item[0].length
      } else if (indent > top && open !== null) open.body += `${NL}${dedent(l, offset)}`
      else {
        group = null
        const n = nextOf[at + 1]!
        const isFlat = n < size && indentOf(line(n)) === indent && isNumbered(line(n)) !== isNumbered(l)
        const isGroup = (hasColon(body) || isBold(body)) && tidy(body).length <= LONG_LABEL && n < size && code[n] === 0 && isItem(line(n)) && (isFlat || indentOf(line(n)) > indent)
        const labels = labelsFor('item')
        if (isGroup) {
          group = { labels: [...labels, withColon(tidy(body))], indent: indentOf(line(n)), isFlat, isNumbered: isNumbered(line(n)) }
          open = null
        } else {
          open = push(labels, 'item', body)
          offset = item[0].length
        }
      }
      isGap = false
      continue
    }
    const isStart = (i: number) => indentOf(line(i)) === 0 && USUAL_LINE.test(line(i))
    if (isStart(at)) open = null
    let end = at + 1
    while (isPlain(end) && !isStart(end)) end++
    const words = lines.slice(at, end).map(x => x.trimEnd())
    const n = nextOf[end]!
    const last = words[words.length - 1]!
    if (open !== null && (!isGap || indent > 0)) {
      const over = label as { text: string; isBare: boolean } | null
      const isBare = over?.isBare === true && words.length === 1 && (!/^\p{Ll}/u.test(last) || /^\p{Ll}/u.test(over.text))
      const isLead = isList(n) && indentOf(lines[n]!) <= top && (hasColon(last) || isBold(last) || isBare)
      const isNamed = indentOf(last) === 0 && (isLead || (hasColon(last) && last.length <= SHORT_LABEL && !/^\p{Ll}/u.test(last)))
      for (const w of isNamed ? words.slice(0, -1) : words) open.body += `${NL}${dedent(w, offset)}`
      if (isNamed) setLabel(last, !hasColon(last))
    } else {
      group = null
      while (words.length > 1 && hasColon(words[0]!) && words[0]!.length <= SHORT_LABEL) setLabel(words.shift()!)
      const whole = words.join(' ')
      const isSentence = /[.!?。！？…]$/.test(tidy(whole)) && !(words.length === 1 && isBold(whole))
      if (hasColon(whole)) setLabel(whole)
      else if (isList(n) && !isSentence) setLabel(whole, true)
      else if (isList(n)) setLabel(words.join(NL), true, true)
      else {
        open = push(labelsFor('text'), 'text', words.join(NL))
        offset = 0
      }
    }
    isGap = false
    at = end - 1
  }
  endLabel()
  return out
}

const textOf = (e: Entry) => {
  const lead = e.labels.join(' ')
  return `${lead}${lead === '' ? '' : e.kind === 'code' ? NL : ' '}${e.body}${e.under === '' ? '' : ` (under "${e.under}")`}`
}

export const freeEntries = (lines: readonly string[]): string[] => entriesIn(lines).map(textOf)

const isOwn = (head: string) => !(SECTION_ORDER as readonly string[]).includes(head)
const ENTRY_ID = /^\[(?:[RDLQ]\d+|new)\]\s*/
const hasIds = (head: string) => ID_SECTIONS[head] !== undefined
const isWatched = (s: Section) => isFree(s.head) || s.head === 'Intent' || hasIds(s.head) || isOwn(s.head)
const withoutId = (e: Entry): Entry => ({ ...e, labels: e.labels.map(l => l.replace(ENTRY_ID, '')), body: e.body.replace(ENTRY_ID, '') })

const OPEN_LABEL = /^(?:Not checked|Blocked|Running)\b/i
const OPEN_ITEM = /^(?:Not checked|Blocked|Running)\b[^:：]{0,80}[:：]\s+(?=\S)/i

function pointOf(head: string, e: Entry): string | undefined {
  if (head === 'Next') return tidy(textOf(e))
  if (head !== 'State') return undefined
  const body = tidy(e.body)
  if (OPEN_ITEM.test(body)) return body.replace(OPEN_ITEM, '')
  return e.labels.some(l => OPEN_LABEL.test(l)) ? body : undefined
}

export const topOf = (pre: readonly string[]): Section => ({ head: TOP, lines: ownTop(pre) })
export const partsOf = (body: string): Section[] => {
  const { pre, sections } = parseBody(body)
  return [topOf(pre), ...sections]
}

export function leftOut(before: readonly Section[], after: readonly Section[], rows: readonly Row[] = []): Left[] {
  const out: Left[] = []
  for (const head of new Set(before.filter(isWatched).map(s => s.head))) {
    const [was, now0] = [before, after].map(x => x.filter(s => s.head === head).flatMap(s => entriesIn(s.lines))) as [Entry[], Entry[]]
    const held = rows.filter(r => r.kind === ID_SECTIONS[head]).flatMap(r => `- [${r.id}] ${r.text}`.split(NL))
    const is = hasIds(head) ? [...now0.flatMap(e => [e, withoutId(e)]), ...entriesIn(held)] : now0
    const now = new Set(is.flatMap(e => [e, { ...e, under: '' }]).map(e => tidy(textOf(e))))
    for (const e of was) {
      const text = textOf(e)
      if (now.has(tidy(text)) || (hasIds(head) && now.has(tidy(textOf(withoutId(e)))))) continue
      const point = pointOf(head, e)
      if (isFree(head)) out.push({ head, text, ...(point === undefined ? {} : { point }) })
      else out.push({ head: head === 'Intent' || head === TOP || hasIds(head) ? 'Rules' : 'Where', text: `${head}: ${text}` })
    }
  }
  return out
}

const OPEN_SHOWN = 8
const OPEN_CHARS = 140
const OPEN_CHECKED = 200
const WORD = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]|(?:(?![\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}])[\p{L}\p{N}])+/gu
const wordsOf = (text: string) => new Set(text.toLowerCase().match(WORD) ?? [])

function isReworded(point: string, words: ReadonlySet<string>): boolean {
  const own = [...point.matchAll(WORD)].map(m => ({ word: m[0].toLowerCase(), isKey: /\d/.test(m[0]) || (m.index > 0 && /^\p{Lu}/u.test(m[0])) }))
  const isIn = (w: string) => words.has(w) || (w.length > 3 && [...words].some(n => n.length > 3 && (n.startsWith(w) || w.startsWith(n))))
  const missing = own.filter(x => !isIn(x.word))
  return own.length > 0 && missing.length <= Math.floor(own.length / 10) && !missing.some(x => x.isKey)
}

export function openLeft(left: readonly Left[], before: readonly Section[], after: readonly Section[]): string | undefined {
  const open = left.filter(l => l.point !== undefined)
  if (open.length === 0) return undefined
  const old = new Set(before.flatMap(s => entriesIn(s.lines)).map(e => tidy(textOf(e))))
  const added = after.flatMap(s => entriesIn(s.lines)).map(e => tidy(textOf(e))).filter(x => !old.has(x)).map(wordsOf)
  const gone = open.slice(0, OPEN_CHECKED).filter(l => {
    const at = added.findIndex(n => isReworded(l.point!, n))
    if (at >= 0) added.splice(at, 1)
    return at < 0
  })
  if (gone.length === 0) return undefined
  const shown = gone.slice(0, OPEN_SHOWN).map(l => {
    const chars = [...`${l.head === 'Next' ? 'Next: ' : ''}${tidy(l.text).replace(/\s+/g, ' ')}`]
    return `  - ${chars.length > OPEN_CHARS ? `${chars.slice(0, OPEN_CHARS).join('')}…` : chars.join('')}`
  })
  const rest = gone.length - shown.length + Math.max(0, open.length - OPEN_CHECKED)
  const more = rest > 0 ? [`  - and ${rest} more, under "${PART.done}" in the session history`] : []
  return ['Open lines that left this save; put one back only if it is still open, missing above and not under Dropped:', ...shown, ...more].join(NL)
}

const asLines = (text: string) => closed(text.split(NL)).map((l, i) => (i === 0 ? `- ${l}` : l === '' ? '' : `  ${l}`))

export function putBack(sections: Section[], left: readonly Left[]) {
  for (const head of FREE) {
    const lines = left
      .filter(l => l.head === head)
      .flatMap(({ text }) => asLines(/^\[[RDLQ]\d+\]/.test(text) ? `About ${text}` : CODE_OPEN.test(text.split(NL)[0]!) ? `Code:${NL}${text}` : text))
    if (lines.length === 0) continue
    const block = ['', `### ${NOT_KEPT}`, '', ...lines]
    const s = sections.find(x => x.head === head)
    if (s) s.lines = [...closed(s.lines), ...block]
    else sections.push({ head, lines: block.slice(1) })
  }
}

const OLDER = /^> Older lines: \[\[([^\]]+?)\]\]/m
const olderLine = (name: string) => `> Older lines: [[${name}]].`
const partNo = (name: string) => Number(/\.part-(\d{1,3})$/.exec(name)?.[1] ?? 0)

export const olderOf = (text: string) => OLDER.exec(text)?.[1] ?? ''
export const partsBefore = (text: string) => partNo(olderOf(text))

function emptyKept(title: string, older = '') {
  return [
    `# Session history: ${title}`,
    '> Written by savepoint: lines that left the save or were reworded there, in their own words, each with the day it first left. Newer lines mostly stand higher. This file is not sent when you continue. You can edit it.',
    ...(older !== '' ? [olderLine(older)] : []),
    '',
    `## ${PART.useful}`,
    'Rules, tools and places. The save wins where it says something newer; the rest may still hold.',
    '',
    ...USEFUL.flatMap(h => [`### ${h}`, '']),
    `## ${PART.done}`,
    'What was done, open or planned when it left the save. History only: the save says what is open now.',
    '',
    ...DONE.flatMap(h => [`### ${h}`, '']),
  ].join(NL)
}

type Spot = { at: number; end: number }
function spotOf(lines: readonly string[], head: FreeHead): Spot | null {
  const at = lines.findIndex(l => new RegExp(`^###\\s+${head}\\s*$`).test(l))
  if (at < 0) return null
  const next = lines.findIndex((l, i) => i > at && /^#{1,3}\s/.test(l))
  return { at, end: next < 0 ? lines.length : next }
}

function keptEntries(lines: readonly string[], head: FreeHead): string[] {
  const s = spotOf(lines, head)
  if (s === null) return []
  const out: string[] = []
  let blank = 0
  for (const l of lines.slice(s.at + 1, s.end)) {
    if (/^[-*+] /.test(l)) out.push(l.slice(2))
    else if (l.trim() === '') {
      blank++
      continue
    } else if (out.length > 0 && (blank === 0 || /^ {2}/.test(l))) out[out.length - 1] += `${NL.repeat(blank + 1)}${l.replace(/^ {2}/, '')}`
    blank = 0
  }
  return out
}

const keptKey = (entry: string) => tidy(entry.replace(/^\(\d{4}-\d{2}-\d{2}\) /, ''))

export function countKept(text: string): KeptCounts {
  const lines = text.split(/\r?\n/)
  return Object.fromEntries(FREE.map(h => [h, keptEntries(lines, h).length])) as KeptCounts
}

const CHUNK = 10_000
function insert(lines: string[], head: FreeHead, add: readonly string[]) {
  let spot = spotOf(lines, head)
  if (spot === null) {
    const part = USEFUL.includes(head) ? PART.useful : PART.done
    if (!lines.includes(`## ${part}`)) lines.push('', `## ${part}`)
    const at = lines.indexOf(`## ${part}`)
    const next = lines.findIndex((l, i) => i > at && /^##\s/.test(l))
    lines.splice(next < 0 ? lines.length : next, 0, `### ${head}`, '')
    spot = spotOf(lines, head)!
  }
  for (let i = 0; i < add.length; i += CHUNK) lines.splice(spot.at + 1 + i, 0, ...add.slice(i, i + CHUNK))
}

const asText = (lines: readonly string[]) => `${lines.join(NL).trimEnd()}${NL}`

export function addKept(text: string, left: readonly Left[], title: string, day: string): string {
  const lines = (text.trim() === '' ? emptyKept(title) : text).split(/\r?\n/)
  for (const head of FREE) {
    const known = new Set(keptEntries(lines, head).map(keptKey))
    const add: string[] = []
    for (const l of left) {
      if (l.head !== head || known.has(tidy(l.text))) continue
      known.add(tidy(l.text))
      for (const x of asLines(`(${day}) ${l.text}`)) add.push(x)
    }
    if (add.length > 0) insert(lines, head, add)
  }
  return asText(lines)
}

export function mergeKept(own: string, other: string): string {
  const lines = own.split(/\r?\n/)
  const from = other.split(/\r?\n/)
  for (const head of FREE) {
    const known = new Set(keptEntries(lines, head).map(keptKey))
    const add = keptEntries(from, head).filter(e => !known.has(keptKey(e)))
    if (add.length > 0) insert(lines, head, add.flatMap(asLines))
  }
  if (partsBefore(other) > partsBefore(own)) {
    const at = lines.findIndex(l => OLDER.test(l))
    lines.splice(at < 0 ? Math.max(1, lines.findIndex(l => l.startsWith('> ')) + 1) : at, at < 0 ? 0 : 1, olderLine(olderOf(other)))
  }
  return asText(lines)
}

export function freshKept(full: string, title: string, partName: string): string {
  const from = full.split(/\r?\n/)
  const lines = emptyKept(title, partName).split(NL)
  let room = FRESH_MAX
  for (const head of USEFUL) {
    const add: string[] = []
    for (const e of keptEntries(from, head)) {
      if (e.length > room) break
      room -= e.length
      for (const x of asLines(e)) add.push(x)
    }
    insert(lines, head, add)
  }
  return asText(lines)
}

export const isKeptLine = (l: string) => l.startsWith('- Session history: [[history/')
export const keptLineOf = (body: string) => parseBody(body).sections.find(s => s.head === 'Facts')?.lines.find(isKeptLine)

export function keptLine(name: string, text: string): string | undefined {
  if (text.trim() === '') return undefined
  const c = countKept(text)
  const done = c.State + c.Next
  const older = olderOf(text)
  const n = (k: number, one: string, many: string) => (k === 0 ? [] : [`${k} ${k === 1 ? one : many}`])
  const counts = [...n(c.Rules, 'rule', 'rules'), ...n(c.Where, 'place', 'places'), ...n(done, 'line of finished or earlier work', 'lines of finished or earlier work')]
  return `Session history: [[history/${name}]], the file \`history/${name}.md\` beside this save, keeps what left it or was reworded${counts.length > 0 ? `: ${counts.join(', ')}` : ''}.${older !== '' ? ` Older lines are in \`history/${older}.md\`${partNo(older) > 1 ? ' and the parts before it' : ''}.` : ''} Before work that an older rule, tool, place or step could touch, search it; newer lines mostly stand higher. This save wins where it says something newer; otherwise a rule there may still hold, so check before you break it.`
}

export function sizeBlock(prevBody: string): string {
  const size = new Map<string, number>()
  for (const s of parseBody(prevBody).sections) if (isFree(s.head)) size.set(s.head, (size.get(s.head) ?? 0) + s.lines.join(NL).trim().length)
  const over = FREE.filter(h => (size.get(h) ?? 0) > FREE_TARGETS[h])
  if (over.length === 0) return ''
  return [
    `This save is getting long. Characters now, and the most each part should take: ${FREE.map(h => `${h} ${size.get(h) ?? 0} of ${FREE_TARGETS[h]}`).join(', ')}.`,
    `Shorten ${over.join(', ')} now: remove finished work, merge lines that say the same, give each place one short row. savepoint keeps every line you remove in the session history. Never remove what is open, running, unchecked, blocked, owed or forbidden, or how the work is done here, even to reach the number.`,
  ].join(NL)
}

const SHORTEN: readonly (readonly [FreeHead, number])[] = [['Where', 160], ['State', 240], ['Rules', 240], ['Where', 80], ['State', 120]]

function cutLine(l: string, max: number): string {
  const isTable = isRow(l)
  const chars = [...(isTable ? l.trimEnd().replace(/\s*\|$/, '') : l.trimEnd())]
  if (chars.length <= max) return l
  const head = chars.slice(0, max).join('')
  const at = head.lastIndexOf(' ')
  return `${(at > max / 2 ? head.slice(0, at) : head).trimEnd()} …${isTable ? ' |' : ''}`
}

export function shortenFree(body: string, over: number): { body: string; isCut: boolean } {
  const lines = body.split(NL)
  const inCode = codeLines(lines)
  let left = over
  let isCut = false
  for (const [head, max] of SHORTEN) {
    if (left <= 0) break
    let now = ''
    for (const [i, l] of lines.entries()) {
      const m = inCode[i] ? null : /^##\s+(.+?)\s*$/.exec(l)
      if (m) now = canonHead(m[1]!)
      if (left <= 0) break
      if (now !== head || m || inCode[i] || isRuleRow(l)) continue
      const short = cutLine(l, max)
      if (short.length >= l.length) continue
      left -= l.length - short.length
      lines[i] = short
      isCut = true
    }
  }
  return { body: lines.join(NL), isCut }
}
