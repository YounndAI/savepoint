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

// Pure. Settle conflicts: the open [conflict] questions of the current save, shown
// as a guided card. An answer is written as (answered: …) on the question's
// bullet and goes through the one save path (commitSave), so the ledger guard
// applies it exactly as it applies an answer the model records.

import { isActive, itemsOf, stripMarks, type Item, type Row } from './ledger'
import { t, type MessageRef } from './i18n/index'

const NL = String.fromCharCode(10)

export type Ruling = { id: string; text: string; date: string; by: string }
export type Conflict = { qid: string; question: string; newer: Ruling | null; older: Ruling | null }
export type ChoiceId = 'newer' | 'older' | 'split' | 'reword'
// `label`, `effect` and `tip` are drawn, so they are getters on the catalog
// (a language switch repaints them); `answer` is written into the save, which
// stays English, and is what the typed /save-settle words are matched against.
export type Choice = { id: ChoiceId; readonly label: string; readonly effect: string; readonly tip: string; answer: string; needsWords: boolean }

export const CHOICES: Choice[] = [
  { id: 'newer', get label() { return t('msg.settle.newer.label') }, get effect() { return t('msg.settle.newer.effect') }, get tip() { return t('msg.settle.newer.tip') }, answer: 'newer wins on this point', needsWords: false },
  { id: 'older', get label() { return t('msg.settle.older.label') }, get effect() { return t('msg.settle.older.effect') }, get tip() { return t('msg.settle.older.tip') }, answer: 'older wins', needsWords: false },
  { id: 'split', get label() { return t('msg.settle.split.label') }, get effect() { return t('msg.settle.split.effect') }, get tip() { return t('msg.settle.split.tip') }, answer: 'both hold, split scope: ', needsWords: true },
  { id: 'reword', get label() { return t('msg.settle.reword.label') }, get effect() { return t('msg.settle.reword.effect') }, get tip() { return t('msg.settle.reword.tip') }, answer: 'new wording: ', needsWords: true },
]
export const RECOMMENDED: ChoiceId = 'newer'
// Why the recommended choice: drawn on the card, in the shown language.
export function whyText() {
  return t('msg.settle.why')
}

// The ruling's own words: its marks, trailing date and outer quotes off.
export function wordsOf(text: string) {
  const t = stripMarks(text).trim().replace(/\s*\(\d{4}-\d{2}-\d{2}\)\s*$/, '').trim()
  const q = /^["“](.*)["”]$/s.exec(t)
  return (q ? q[1]! : t).trim()
}
const dateOf = (it: Item) => /\((\d{4}-\d{2}-\d{2})\)\s*$/.exec(stripMarks(it.text).trim())?.[1] ?? it.first.date
const rulingOf = (it: Item | undefined): Ruling | null => (it ? { id: it.id, text: wordsOf(it.text), date: dateOf(it), by: it.first.by } : null)

// Pure: the open conflict questions, oldest first, with both sides when the
// question's key names them (an overlap or a drift between two rulings; a
// revival names a dropped item and the new words).
export function openConflicts(rows: readonly Row[]): Conflict[] {
  const items = itemsOf(rows)
  const out: Conflict[] = []
  for (const it of items.values()) {
    if (it.kind !== 'Q' || !isActive(it.status)) continue
    const key = it.key ?? ''
    if (!/^\[conflict\]/.test(it.text) && !/^(overlap|drift|revive):/.test(key)) continue
    const question = stripMarks(it.text).replace(/^\[conflict\]\s*/, '').trim()
    let newer: Ruling | null = null
    let older: Ruling | null = null
    const pair = /^(?:overlap|drift):([RD]\d+):([RD]\d+)$/.exec(key)
    const rev = /^revive:(D\d+):/.exec(key)
    if (pair) {
      newer = rulingOf(items.get(pair[1]!))
      older = rulingOf(items.get(pair[2]!))
    } else if (rev) {
      older = rulingOf(items.get(rev[1]!))
      const quoted = /"([^"]+)"/.exec(question)?.[1]
      if (quoted) newer = { id: '', text: quoted, date: it.first.date, by: it.first.by }
    }
    out.push({ qid: it.id, question, newer, older })
  }
  return out.sort((a, b) => Number(a.qid.slice(1)) - Number(b.qid.slice(1)))
}

// Pure: the save text with (answered: …) on the question's bullet. A bullet
// not in the body is added under Open questions (the guard reads it there).
export function markAnswer(saveText: string, qid: string, answer: string): string {
  const ans = answer.replace(/[()\r\n]+/g, ' ').replace(/\s+/g, ' ').trim()
  const lines = saveText.split(/\r?\n/)
  const re = new RegExp(`^- \\[${qid}\\](.*)$`)
  const i = lines.findIndex(l => re.test(l))
  if (i >= 0) {
    lines[i] = `${lines[i]!.replace(/\s*\(answered: [^)]*\)/, '').replace(/\s*\(passed over\)/, '')} (answered: ${ans})`
    return lines.join(NL)
  }
  const h = lines.findIndex(l => /^##\s+Open questions\s*$/.test(l))
  const bullet = `- [${qid}] (answered: ${ans})`
  if (h >= 0) {
    lines.splice(h + 1, 0, bullet)
    return lines.join(NL)
  }
  return `${saveText.replace(/\s+$/, '')}${NL}${NL}## Open questions${NL}${bullet}${NL}`
}

// Pure: the answer text for a choice, with the person's words where it needs them.
export function answerFor(choice: ChoiceId, words = '') {
  const c = CHOICES.find(x => x.id === choice)!
  return c.needsWords ? `${c.answer}${words.trim()}` : c.answer
}

// Pure: the one question for "Ask me in chat", word for word.
export function askText(c: Conflict) {
  const side = (label: string, r: Ruling | null) => (r ? `${label}${r.id ? ` [${r.id}]` : ''} (${r.date}): "${r.text}"` : '')
  return [
    `Help me settle ${c.qid} in my save: ${c.question}`,
    side('Older', c.older),
    side('Newer', c.newer),
    'Choices: newer wins on this point; older wins; both hold with a split scope; or new wording that replaces both.',
    `Recommend one with a one-sentence reason, ask me once, then record my answer by calling the savepoint settle tool (mcp__savepoint__settle) with qid ${c.qid}; only if that tool is missing or fails, record (answered: …) on ${c.qid} in the save.`,
  ].filter(Boolean).join(' ')
}

// The settle tool: the model records the person's answer to an open conflict
// through the same path as the Settle card (/save-settle, commitSave).
export const SETTLE_NAME = 'settle'
export const SETTLE_SPEC = {
  name: SETTLE_NAME,
  isDeferred: false,
  description: "savepoint: record the person's answer to an open conflict question in the save (an overlap between two rulings). Call it only after the person answered, never on your own recommendation. choice: newer (newer wins on this point), older (older wins), split (both hold, split scope; words = the split), reword (new wording; words = the one ruling that replaces both). said: the person's reply word for word; for split and reword, words come from it.",
  inputSchema: {
    type: 'object',
    properties: {
      qid: { type: 'string', description: 'The question id, like Q3.' },
      choice: { type: 'string', enum: ['newer', 'older', 'split', 'reword'] },
      words: { type: 'string', description: 'The person\'s words: the split for split, the new ruling for reword.' },
      said: { type: 'string', description: 'The person\'s reply that gave this answer, word for word.' },
    },
    required: ['qid', 'choice', 'said'],
  },
}
// Pure: the tool's input as /save-settle arguments, or why not.
export function settleToolArgs(input: any): { args: string } | { why: string } {
  const qid = String(input?.qid ?? '').trim().toUpperCase()
  if (!/^Q\d+$/.test(qid)) return { why: 'qid must be a question id like Q3.' }
  const choice = String(input?.choice ?? '') as ChoiceId
  const c = CHOICES.find(x => x.id === choice)
  if (!c) return { why: 'choice must be newer, older, split or reword.' }
  const words = String(input?.words ?? '').replace(/[\r\n]+/g, ' ').trim()
  if (c.needsWords && words === '') return { why: `choice ${choice} needs the person's words in words.` }
  // The person's answer must be in the call: their reply, and for split and
  // reword the words taken from it. Code cannot see the chat; this is the
  // check it can make, and the tool text tells the agent the rest.
  const fold = (x: string) => x.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
  const said = String(input?.said ?? '').replace(/[\r\n]+/g, ' ').trim()
  if (said === '') return { why: "said needs the person's reply word for word; ask the person first." }
  if (c.needsWords && !fold(said).includes(fold(words))) return { why: "words must be the person's own words, as they appear in said." }
  return { args: `${qid} ${answerFor(choice, words)}` }
}

// Pure: the prompt box text for a choice that needs the person's words.
export function wordsPrompt(qid: string, choice: ChoiceId) {
  return `/save-settle ${qid} ${answerFor(choice)}`
}

// ---- engine side ----

// `flash` is a catalog message, rendered when drawn (menu.tsx), so a footer
// message already on screen follows a language switch.
export type SettleState = { list: Conflict[]; index: number; pick: ChoiceId; savePath: string | null; flash: MessageRef | null; isLoaded: boolean; isExample?: boolean }
export const settle: SettleState = { list: [], index: 0, pick: RECOMMENDED, savePath: null, flash: null, isLoaded: false, isExample: false }

// A made-up conflict for "Show an example": shown only, never written.
// Its words are getters on the catalog, so the example follows the language.
export const EXAMPLE_CONFLICT: Conflict = {
  qid: 'Q0',
  get question() { return t('msg.settle.example.question') },
  newer: { id: 'R2', get text() { return t('msg.settle.example.newer') }, date: '2026-11-20', by: 'example' },
  older: { id: 'R1', get text() { return t('msg.settle.example.older') }, date: '2026-11-02', by: 'example' },
}

// Pure: a few words naming what a conflict is about, for the card's meta.
export function topicOf(c: Conflict): string {
  const src = (c.newer?.text ?? c.older?.text ?? c.question).replace(/["“”]/g, '').trim()
  const clause = src.split(/[.;:,(]/)[0]!.trim()
  const words = clause.split(/\s+/).filter(Boolean)
  const short = words.slice(0, 5).join(' ')
  return words.length > 5 ? `${short}…` : short
}

// Pure: "/save-settle <Q#> <answer>" read into its parts, or why not.
export type SettleFail = 'usage' | 'needWords' | 'badStart'
export function parseSettleArgs(args: string): { qid: string; answer: string } | { why: string; code: SettleFail } {
  const m = /^\s*(Q\d+)\s+([\s\S]+)$/.exec(args ?? '')
  if (!m) return { why: t('msg.settle.usage'), code: 'usage' }
  const answer = m[2]!.trim()
  if (/(?:split scope|new wording):\s*$/i.test(answer)) return { why: t('msg.settle.needWords'), code: 'needWords' }
  if (!/newer wins|older wins|split scope|both hold|new wording|replaces both/i.test(answer)) {
    // The shown choice names are accepted too, so a person typing in their own
    // language is understood; the save gets the English answer words.
    const local = fromLabel(answer)
    if (!local) return { why: t('msg.settle.badStart'), code: 'badStart' }
    if ('why' in local) return local
    return { qid: m[1]!, answer: local.answer }
  }
  return { qid: m[1]!, answer }
}

// Pure: an answer that starts with a shown choice name (in the shown language)
// becomes that choice's English answer; words after a colon follow it.
function fromLabel(answer: string): { answer: string } | { why: string; code: SettleFail } | null {
  const low = answer.toLocaleLowerCase()
  const sorted = [...CHOICES].sort((a, b) => b.label.length - a.label.length)
  for (const c of sorted) {
    const label = c.label.trim()
    if (!label || !low.startsWith(label.toLocaleLowerCase())) continue
    const rest = answer.slice(label.length).replace(/^\s*[:FF1A]?\s*/, '').trim()
    if (!c.needsWords) return { answer: c.answer }
    if (!rest) return { why: t('msg.settle.needWords'), code: 'needWords' }
    return { answer: `${c.answer}${rest}` }
  }
  return null
}
