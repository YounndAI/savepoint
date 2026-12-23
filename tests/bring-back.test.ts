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

import { expect, test } from 'claude-code/testing'
import { hashOf, itemKey, itemsOf, parseLedger, restoreText, serializeRows, type Row } from '../hooks/ledger'
import { commitSave, resetPendingForTest } from '../hooks/vault'
import { droppedItemOf, liftDropped, type TimeEvent } from '../hooks/views'
import { reviewPrompt, timelineTable } from '../hooks/session-view'
import { bringBack } from '../hooks/pane'

import PROTOCOL_YON from './fixtures/protocol-yon'

const NL = String.fromCharCode(10)

const FOLDER = 'C:/work/project/.claude/savepoints'

const PATH = `${FOLDER}/2026-11-23-a1b2c3d4.md`

const LEDGER = `${FOLDER}/ledger/a1b2c3d4.jsonl`

const AT = Date.parse('2026-11-24T04:10:00+02:00')

function fake(files: Record<string, string>) {
  const store: Record<string, unknown> = {}
  const norm = (p: string) => p.replace(/\\/g, '/')
  const $ = {
    fs: {
      read: async (p: string) => {
        if (!(norm(p) in files)) throw new Error('ENOENT')
        return files[norm(p)]
      },
      write: async (p: string, t: string) => {
        files[norm(p)] = t
      },
      exists: async (p: string) => norm(p) in files,
      list: async (d: string) => {
        const k = `${norm(d)}/`
        return Object.keys(files).filter(f => f.startsWith(k) && !f.slice(k.length).includes('/')).map(f => ({ name: f.slice(k.length), kind: 'file', mtimeMs: 1 }))
      },
      stat: async (p: string) => (norm(p) in files ? { mtimeMs: 1 } : null),
    },
    store: {
      get: async (k: string) => store[k],
      set: async (k: string, v: unknown) => {
        store[k] = v
      },
      delete: async (k: string) => {
        delete store[k]
      },
    },
    ui: { toast: () => undefined },
  }
  return { $, files }
}

const row = (id: string, text: string): Row => ({ id, kind: id[0] as Row['kind'], text, date: '2026-11-24', status: 'active', location: 'save', by: 'person', session: 'a1b2c3d4', updated: '2026-11-24T04:00:00+02:00', hash: hashOf(itemKey(text)), save: 'seed' })

function v2(rows: Row[], ids: string, body: string) {
  const fm = ['---', 'title: "T"', 'created: 2026-11-23T14:50:13+02:00', 'modified: 2026-11-24T03:00:00+02:00', 'tags: ["a"]', 'purpose: "p"', 'topic: "savepoint session"', 'mesh-visibility: local', 'weight: 3', `meta: {map: "[[project-savepoints-map]]", session: "a1b2c3d4", session_note: "[[session-a1b2c3d4]]", lineage: "a1b2c3d4", ids: "${ids}"}`, 'format: 2', 'save: 3', '---', body].join(NL)
  return { [PATH]: fm, [LEDGER]: serializeRows(rows) }
}

test('liftDropped marks the bullet (lifted by [new]) and adds the ledger words as a ruling', () => {
  const body = ['# T', '## Rulings', '- [R1] "keep"', '## Dropped', '- [D2]'].join(NL)
  const out = liftDropped(body, droppedItemOf('- [D2]')!, '"the dark theme" (2026-11-21)')!
  expect(out).toContain('- [D2] (lifted by [new])')
  expect(out.split(NL)[2]).toBe('- "the dark theme" (2026-11-21) (brought back from D2)')
  expect(liftDropped(body, droppedItemOf('- [D9]')!, 'x')).toBe(null)
})

test('bringBack lifts in code through the one save path; the ledger archives D2 as lifted', async () => {
  resetPendingForTest()
  const rows = [row('R1', '"keep"'), row('D2', '"the dark theme" (2026-11-21)')]
  const f = fake(v2(rows, 'R1 D2', ['# T', '> **Now:** n.', '', '## Rulings', '- [R1]', '## Dropped', '- [D2]'].join(NL)))
  expect(await bringBack(f.$, PATH, droppedItemOf('- [D2]')!)).toBe(null)
  const st = itemsOf(parseLedger(f.files[LEDGER] ?? ''))
  expect(st.get('D2')!.status).toBe('lifted')
  const back = [...st.values()].find(i => i.kind === 'R' && i.text.includes('the dark theme'))
  expect(back?.status).toBe('active')
  expect(st.get('D2')!.target).toBe(back!.id)
})

test('an item no longer in the save is refused and nothing is written', async () => {
  resetPendingForTest()
  const f = fake(v2([row('R1', '"keep"')], 'R1', ['# T', '## Rulings', '- [R1]'].join(NL)))
  const before = f.files[PATH]
  expect(await bringBack(f.$, PATH, droppedItemOf('- [D5] gone')!)).toBe('missing')
  expect(f.files[PATH]).toBe(before)
})

test('the review prompt carries a code-built dated timeline, oldest first', () => {
  const ev: TimeEvent[] = [
    { at: new Date('2026-11-24T10:05').getTime(), kind: 'hop', session: 'bbbb2222', reason: '', text: '', path: null, from: 'aaaa1111', to: 'bbbb2222' },
    { at: new Date('2026-11-23T09:00').getTime(), kind: 'snap', session: 'aaaa1111', reason: 'compact', text: 'Snapshot before compact · Now then: a|b', path: null },
  ]
  const t = timelineTable(ev)
  expect(t.split(NL)).toEqual(['| When | Session | What changed |', '|---|---|---|', '| 2026-11-23 09:00 | aaaa1111 | Snapshot before compact · Now then: a\\|b |', '| 2026-11-24 10:05 | bbbb2222 | Continued from aaaa1111 in bbbb2222 |'])
  const p = reviewPrompt({ id8: 'bbbb2222', savePath: 'D:/s/x.md', notePath: 'D:/s/session-bbbb2222.md', folder: 'D:/s', events: ev })
  expect(p).toContain(t)
  expect(p).not.toContain('Report a dated timeline')
  expect(timelineTable([])).toBe('No timeline entries yet.')
})

test('the restore says code wrote the pair and answers; protocol marks show and offer as code ops', async () => {
  resetPendingForTest()
  const rows = [row('R1', '"No car" (2026-11-24)'), row('R3', '"Hire a car" (2026-11-24)')]
  const f = fake(v2(rows, 'R3', '# T'))
  const r = await commitSave(f.$, PATH, ['# T', '> **Now:** n.', '', '## Rulings', '- [R3] "Hire a car" (2026-11-24) (overlaps [R1])', '- [R1]'].join(NL), f.files[PATH]!, [], { at: AT, saveId: `s${AT}`, facts: {}, notes: '' })
  const sent = restoreText(r.text, parseLedger(f.files[LEDGER] ?? ''))
  expect(sent).toContain('savepoint wrote both rulings word for word from the ledger')
  expect(sent).toContain('- Offer: 1. newer wins on this point; 2. older wins; 3. both hold, with the split scope in one line; 4. new wording that replaces both.')
  for (const rid of ['proc:overlap-show', 'proc:overlap-offer']) {
    const line = PROTOCOL_YON.split(NL).find(l => l.includes(`rid=${rid} `))!
    expect(line).toContain('op=savepoint:code.restore@v1')
  }
})
