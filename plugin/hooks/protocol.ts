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

export type Kind = 'R' | 'D' | 'L' | 'Q'

export const IDS = { rulings: 'R', dropped: 'D', learned: 'L', questions: 'Q', new_token: '[new]', max_digits: 6 } as const

export const ID_FORM = '^- \\[(R|D|L|Q)([1-9][0-9]{0,5})\\] '

export const LEDGER = {
  path: '<save folder>/ledger/<lineage>.jsonl',
  fields: 'id kind text date status location by session updated hash save key target mark scope',
  append_only: true,
} as const

export const STATUSES = ['active', 'done', 'superseded', 'lifted', 'reinstated', 'answered', 'passed-over', 'merged', 'archived-cap'] as const
export type Status = (typeof STATUSES)[number]
export const LOCATIONS = ['save', 'stub', 'archive'] as const
export type Location = (typeof LOCATIONS)[number]

export const MARKS: [string, string][] = [
  ['(done)', 'ruling carried out; status done; to Archive'],
  ['(superseded by [R#])', 'status superseded; to Archive'],
  ['(reinstated by [R#])', 'archived ruling back to active'],
  ['(reinstated)', 'ruling closed as done holds again; back to active'],
  ['(lifted by [R#])', 'dropped item no longer holds; to Archive'],
  ['(overlaps [R#])', 'new ruling wins on the shared point, both stay active, code opens a conflict question'],
  ['(revives [D#])', 'bullet would bring back a dropped item; code opens a conflict question'],
  ['(answered: <text>)', 'question closed; status answered; to Archive'],
  ['(passed over)', 'question asked and passed over; to Archive'],
  ['(scope: <text>)', 'written by code from an overlap answer; the ruling holds only within it; later rows keep it'],
]

export const OVERLAP_ANSWERS: [string, string][] = [
  ["newer wins", "the newer holds on the shared point; the older stays active with (scope: holds except where [newer] overlaps; [newer] wins there)"],
  ["older wins", "the newer stays active with (scope: holds except where [older] overlaps; [older] wins there)"],
  ["both hold, split scope", "both stay active; the split line becomes the newer ruling's (scope: ...)"],
  ["new wording", "a [new] ruling with the person's words; both old ones get (superseded by [new])"],
]

export const CAPS = { dropped_full: 30, learned: 5, decide: 3, archive_note: 200, save_chars: 1000000, restore_chars: 100000, draft_tokens: 20000, ask_done: 80, closed_hours: 24, closed_lines: 60, closed_chars: 100, now_chars: 240, map_now_chars: 60 } as const

export const FREE_TARGETS = { State: 8000, Next: 5000, Rules: 8000, Where: 5000 } as const
export type FreeHead = keyof typeof FREE_TARGETS

export const SHORT_WIDTHS = [160, 100, 60] as const

export const FACT_SOURCES: [string, string][] = [
  ['folder', 'working folder from the session; omitted when not known'],
  ['messages', 'count of person messages'],
  ['branch', 'git rev-parse --abbrev-ref HEAD in the folder, only when it succeeds'],
  ['commit', 'short head plus ahead count, only when branch exists'],
  ['uncommitted', 'git status --porcelain, up to 8 paths, only when branch exists'],
  ['touched', 'files Claude or its agents edited this chat, newest first, relative to the folder, up to 8 plus a count'],
  ['ledger', 'damaged ledger lines skipped when read, with the first line numbers, only when any'],
  ['tests', 'last test or type-check command run this session with exit code and time, only when one ran'],
  ['agents', 'background agents running at save time, only when any'],
]

export const FRONTMATTER = {
  order: 'title created modified tags purpose topic mesh-visibility weight meta',
  meta_order: 'map session carried-from hop <foreign keys> session_note lineage ids',
  new_top_keys_after_meta: 'format save',
} as const

export const SECTION_ORDER = ['Facts', 'Intent', 'State', 'Next', 'Rulings', 'Dropped', 'Rules', 'Learned', 'Open questions', 'Where', 'Changed since last save', 'Notes'] as const
export const ID_SECTIONS: Record<string, Kind> = { Rulings: 'R', Dropped: 'D', Learned: 'L', 'Open questions': 'Q' }

export const SHORT_WORK_MESSAGES = 12

export const READING_LINE = 'Reading: ids are stable; marks decide status; Dropped stays dropped; Archive is history.'

export const DRAFT_SPEC = [
  'A fresh agent, or the person, resumes this work from this file alone. Write only what changes what they do next. Write every part below in full, except items with ids that stay as they are.',
  '',
  'Ids: every active item is shown to you in full with its id, like [R12]. An item you leave out stays exactly as it is, so write only the items that change. Write full text only for an item you add ("- [new] …") or a lesson or question you correct. To change a mark, write the id and the mark alone, with nothing after it: "- [R12] (done)". Never invent an id. Never write an id directly before "(".',
  'Marks, written in English exactly: (done) · (superseded by [R#]) · (reinstated by [R#]) · (reinstated) · (lifted by [R#]) · (overlaps [R#]) · (revives [D#]) · (answered: <answer>, with no round brackets inside) · (passed over). A new item can be the target as [new].',
  '',
  'Write these parts, in this order. Leave out a section that would be empty; never write "none". Never point to an earlier save for the details.',
  'State, Next, Rules and Where hold only what a fresh agent still needs. Keep, even when nothing changed: what is open, running, unchecked, blocked, owed or forbidden, and how the work is done here. Remove finished work that nothing depends on, older results, what the person was already told, and anything said twice. savepoint keeps every line you remove, word for word, in the session history beside the save. If a line you remove holds a decision or a limit from the person that still holds and is not under Rulings, add it there as [new], in the person\'s own words. When a document this chat has read or written already holds the details, give its path and one line instead of the details.',
  '',
  '# <what this work is about, 3 to 7 words>',
  'Tags: 3 to 8 short lowercase tags separated by " · ", most important first.',
  '> **Now:** one sentence: where the work stands and the next concrete step, or who it waits on.',
  '',
  '## Intent',
  'The goal in at most 3 lines: why, for whom, what good looks like. Mark what you inferred (inferred).',
  '',
  '## State',
  'Under these labels, each only when it has items: Done: · Checked: (and how) · Not checked: · Blocked: (on what).',
  '',
  '## Next',
  'Numbered steps in the order they must happen. Put anything a step needs before that step. A step that waits on someone starts "Waiting on <who>:" and names the question id. Leave Next out when nothing is pending.',
  '',
  '## Rulings',
  'Standing decisions, in the words of whoever made them (the person, an editor, a client), quoted, dated, newest first. If a new ruling replaces an older one, mark the older (superseded by [R#]). If it conflicts only in part, mark the newer (overlaps [R#]). Write only bullets, no closing remark.',
  '(done) closes a ruling: it leaves the save, and only the Archive keeps it. Ask: would a fresh agent do anything differently because of this line? Close it only when the answer is no, as for a request, approval or go-ahead already carried out, like "yes, send it" or "show me both versions". Never close a rule, a limit, a preference, a wording, a "not now", something still owed, or a choice later work must respect, even when the first work it led to is finished. If a finished ruling also holds something lasting, add that part as [new] in the same words and mark the old one (superseded by [new]) on the next line. When unsure, leave it open.',
  '',
  '## Dropped',
  'What was ruled out, quoted and dated, one line each. Never bring a dropped item back in another section. If a bullet anywhere would bring one back, keep it and mark it (revives [D#]).',
  '',
  '## Rules',
  'How the work is done here, and short dos and don\'ts, each with its reason after "because".',
  '',
  '## Learned',
  'At most 5 lessons: what was tried and what happened, dated.',
  '',
  '## Open questions',
  'Questions only. Tag a contradiction [conflict], a choice the person may have missed [decide]. At most 3 [decide]. Mark (answered: …) or (passed over) when that happened.',
  '',
  '## Where',
  'A table: place | what. Files, folders, links, documents, people or contacts.',
  '',
  'State each fact once. Bold only the one fact per section that matters most. No em dashes, no filler.',
  'Do not write frontmatter, the session line, Facts, Notes or Changed since last save; code writes them.',
  'Short work (fewer than 12 messages from the person): write Now, Intent, State, Next and Where, plus any item that changes.',
].join('\n')

export const RESTORE_LINES = {
  head: 'You are resuming from a savepoint save. Read it as the current truth.',
  ids: '- Ids like [R12] are stable. A marked item\'s status is final until a newer mark changes it.',
  overlaps: '- Where two rulings overlap, the newer holds on that point and the older holds elsewhere. Ask each overlap question once at the first chance: show both rulings word for word, offer newer wins / older wins / both hold with a split scope / new wording, recommend one with a reason, ask once, then call the savepoint settle tool (mcp__savepoint__settle) with the question id, the choice and any words; only if that tool is missing or fails, record (answered: …) on the question.',
  dropped: '- Dropped stays dropped. Never bring one back unless it is marked (lifted by …). The full list follows this save.',
  facts: '- Facts were written by code at save time; re-check what may have changed.',
  history: '- History (snapshots, earlier sessions, the Archive) is read-only. Ask once, naming the snapshot, only when the current task needs an item. Never raise archived items on your own.',
  kept: '- The session history named in Facts is different: search it whenever the work touches it.',
  shortened: '- Lines in State, Rules and Where ending in … are shortened here so that everything fits. The save file named above holds them whole: read it before relying on one.',
  notes: "- Notes are the person's own words. Follow them as written.",
} as const

export const CHECKS = [
  'check:id-format',
  'check:id-unique',
  'check:id-monotonic',
  'check:id-no-plan-labels',
  'check:double-pass',
  'check:omitted-restored',
  'check:mark-valid',
  'check:mark-logged',
  'check:revival-once',
  'check:dropped-restore',
  'check:fm-order',
  'check:fm-links',
  'check:fm-created',
  'check:crash-order',
  'check:fallback-staged',
  'check:facts-source',
  'check:empty-out',
  'check:echo-stripped',
  'check:yon-ts-parity',
  'check:overlap-asked',
] as const
