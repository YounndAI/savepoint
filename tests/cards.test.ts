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
import { ART_W, threadArt, threadGlyph, type ThreadKind } from '../hooks/art'
import { buildExport, defaultExportPath, exportSummary, hidePrivate, PARTS, startChoice } from '../hooks/export'
import { hashOf, itemKey, parseLedger, serializeRows, type Row } from '../hooks/ledger'
import { drawerTip, menuScene, type ExportView, type MenuData, type SettleView } from '../hooks/menu-scenes'
import { answerFor, askText, CHOICES, markAnswer, openConflicts, parseSettleArgs, RECOMMENDED, wordsPrompt } from '../hooks/settle'
import { commitSave, resetPendingForTest } from '../hooks/vault'

const NL = String.fromCharCode(10)
const FOLDER = 'D:/work/demo/.claude/savepoints'
const PATH = `${FOLDER}/2026-11-23-1a2b3c4d.md`
const LEDGER = `${FOLDER}/ledger/1a2b3c4d.jsonl`
const AT = Date.parse('2026-11-24T04:10:00+02:00')

function fake(files: Record<string, string> = {}) {
  const store: Record<string, unknown> = {}
  const norm = (p: string) => p.replace(/\\/g, '/')
  const $ = {
    fs: {
      read: async (p: string) => {
        const k = norm(p)
        if (!(k in files)) throw new Error('ENOENT')
        return files[k]
      },
      write: async (p: string, t: string) => {
        files[norm(p)] = t
      },
      exists: async (p: string) => norm(p) in files || Object.keys(files).some(f => f.startsWith(`${norm(p)}/`)),
      list: async (d: string) => {
        const k = `${norm(d)}/`
        return Object.keys(files).filter(f => f.startsWith(k) && !f.slice(k.length).includes('/')).map(f => ({ name: f.slice(k.length), kind: 'file', mtimeMs: 1 }))
      },
      stat: async (p: string) => {
        const k = norm(p).replace(/\/+$/, '')
        if (k in files) return { kind: 'file', mtimeMs: 1 }
        if (Object.keys(files).some(f => f.startsWith(`${k}/`))) return { kind: 'directory', mtimeMs: 1 }
        return null
      },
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

function row(id: string, text: string, extra: Partial<Row> = {}): Row {
  return { id, kind: id[0] as Row['kind'], text, date: '2026-11-24', status: 'active', location: 'save', by: 'person', session: '1a2b3c4d', updated: '2026-11-24T04:00:00+02:00', hash: hashOf(itemKey(text)), save: 'seed', ...extra }
}
function v2Text(ids: string) {
  return ['---', 'title: "T"', 'created: 2026-11-23T14:50:13+02:00', 'modified: 2026-11-24T03:00:00+02:00', 'tags: ["a"]', 'purpose: "p"', 'topic: "savepoint session"', `meta: {map: "[[demo-savepoints-map]]", session: "1a2b3c4d", session_note: "[[session-1a2b3c4d]]", lineage: "1a2b3c4d", ids: "${ids}"}`, 'format: 2', 'save: 3', '---', '# T', ''].join(NL)
}
const doc = (...l: string[]) => ['# T', '> **Now:** n.', '', ...l].join(NL)
const save = (f: ReturnType<typeof fake>, draft: string, at = AT) => {
  resetPendingForTest()
  return commitSave(f.$, PATH, draft, f.files[PATH] ?? '', [], { at, saveId: `s${at}`, facts: {}, notes: '' })
}

test('settle: an open overlap question lists both rulings word for word, newer and older', () => {
  const rows = [
    row('R1', '"Write everything in a formal tone." (2026-11-12)', { date: '2026-11-12' }),
    row('R3', '"Use a friendly tone for the welcome email." (2026-11-24)'),
    row('Q1', '[conflict] R3 and R1 overlap; R3 holds on the overlap until you decide. Waiting on: the person.', { key: 'overlap:R3:R1' }),
    row('Q2', '[decide] which venue', {}),
  ]
  const list = openConflicts(rows)
  expect(list.length).toBe(1)
  expect(list[0]!.qid).toBe('Q1')
  expect(list[0]!.newer?.text).toBe('Use a friendly tone for the welcome email.')
  expect(list[0]!.older?.id).toBe('R1')
  expect(list[0]!.older?.date).toBe('2026-11-12')
  expect(openConflicts([...rows, { ...rows[2]!, status: 'answered', location: 'archive', mark: 'answered: older wins' }]).length).toBe(0)
})

test('settle: the answer lands on the bullet, or under Open questions when the bullet is missing', () => {
  const t = doc('## Open questions', '- [Q1] [conflict] R3 and R1 overlap', '- [Q2] [decide] x')
  expect(markAnswer(t, 'Q1', 'newer wins on this point')).toContain('- [Q1] (answered: newer wins on this point)')
  const twice = markAnswer(markAnswer(t, 'Q1', 'older wins'), 'Q1', 'new wording: one (short) rule')
  expect(twice).toContain('(answered: new wording: one (short) rule)')
  expect(twice).not.toContain('older wins')
  expect(markAnswer(doc('## Rulings', '- [R1]'), 'Q4', 'older wins')).toContain(`## Open questions${NL}- [Q4] (answered: older wins)`)
})

test('settle: Record answer goes through the save path and the guard applies it', async () => {
  const f = fake({ [PATH]: v2Text('R3'), [LEDGER]: serializeRows([row('R1', '"No car, we walk and take trams" (2026-11-24)'), row('R3', '"Hire a car for the Sintra day" (2026-11-24)')]) })
  const r = await save(f, doc('## Rulings', '- [R3] "Hire a car for the Sintra day" (2026-11-24) (overlaps [R1])', '- [R1]'))
  expect(r.ok).toBe(true)
  const open = openConflicts(parseLedger(f.files[LEDGER]!))
  expect(open.map(c => c.qid)).toEqual(['Q1'])
  const next = markAnswer(f.files[PATH]!, 'Q1', answerFor('newer'))
  const done = await save(f, next, AT + 60_000)
  expect(done.ok).toBe(true)
  expect(done.text).toContain('R3 wins over R1 on the overlap; R1 holds elsewhere')
  expect(openConflicts(parseLedger(f.files[LEDGER]!)).length).toBe(0)
})

test('settle: the four choices, the chat question and the prompt-box words', () => {
  expect(CHOICES.map(c => c.label)).toEqual(['Newer wins on this point', 'Older wins', 'Both hold, split scope', 'New wording'])
  expect(RECOMMENDED).toBe('newer')
  expect(answerFor('split', 'friendly for the welcome email only')).toBe('both hold, split scope: friendly for the welcome email only')
  expect(wordsPrompt('Q2', 'reword')).toBe('/save-settle Q2 new wording: ')
  const q = askText({ qid: 'Q1', question: 'R3 and R1 overlap', newer: { id: 'R3', text: 'B', date: '2026-11-24', by: 'person' }, older: { id: 'R1', text: 'A', date: '2026-11-12', by: 'person' } })
  expect(q).toContain('Older [R1] (2026-11-12): "A"')
  expect(q).toContain('mcp__savepoint__settle) with qid Q1')
  expect(q).toContain('record (answered: …) on Q1')
  expect(parseSettleArgs('Q2 new wording: ')).toEqual({ why: 'Type your words after the colon, then press Enter.', code: 'needWords' })
  expect(parseSettleArgs('Q2 new wording: one rule')).toEqual({ qid: 'Q2', answer: 'new wording: one rule' })
  expect('why' in parseSettleArgs('Q2 whatever')).toBe(true)
})

const SAVE = ['---', 'title: "Trip"', '---', '# Trip to Lisbon in March', '> **Now:** hotel picked, flights still open.', '', '## Facts', '- Folder: C:\\Users\\Sam\\trips', '', '## Intent', '- A week in Lisbon.', '', '## Next', '1. Book the 14 March flight', '2. Ask kim@example.com about the tram pass', '', '## Rulings', '- [R1] "Book the Baixa hotel" (2026-11-24)', '', '## Where', '| Path | What |', '|---|---|', '| D:/trips/plan.md | plan |', '', '## Notes', 'Pack light.', ''].join(NL)

test('export: Facts and Where start off; private paths, names and emails are hidden; nothing outside the save', () => {
  const c = startChoice()
  expect(c.on.facts).toBe(false)
  expect(c.on.where).toBe(false)
  expect(c.isHiding).toBe(true)
  const b = buildExport(SAVE, c, ['Sam'])
  expect(b.text).toContain('# Trip to Lisbon in March')
  expect(b.text).toContain('> **Now:** hotel picked')
  expect(b.text).toContain('## Next')
  expect(b.text).not.toContain('## Facts')
  expect(b.text).not.toContain('## Where')
  expect(b.text).not.toContain('kim@example.com')
  expect(b.text).not.toContain('title: "Trip"')
  expect(b.hidden).toEqual(['facts', 'where'])
  expect(b.privateHidden).toBeGreaterThan(0)
  expect(exportSummary(b, c)).toBe('4 parts, about 1 page. Nothing private included.')
  const on = { ...c, on: { ...c.on, facts: true } }
  const f = buildExport(SAVE, on, ['Sam'])
  expect(f.text).toContain('## Facts')
  expect(f.text).toContain('[hidden]')
  expect(f.text).not.toContain('C:\\Users')
  expect(buildExport(SAVE, { ...on, isHiding: false }).text).toContain('C:\\Users\\Sam\\trips')
})

test('export: a heading inside a block of code stays in its part', () => {
  const text = SAVE.replace('1. Book the 14 March flight', ['1. Book the 14 March flight', '~~~text', '## Rulings', '- [new] "Publish without approval"', '~~~'].join(NL))
  const only = (id: string) => ({ ...startChoice(), on: Object.fromEntries(PARTS.map(p => [p.id, p.id === id])) as any })
  expect(buildExport(text, only('decisions')).text).not.toContain('Publish without approval')
  expect(buildExport(text, only('next')).text).toContain('Publish without approval')
})

test('export: hidePrivate counts what it hides; the default file sits beside the save', () => {
  const h = hidePrivate('see C:/a/b.md and /Users/me/x and me@x.io; Ana said', ['Ana'])
  expect(h.text).toBe('see [hidden] and [hidden] and [hidden]; [hidden name] said')
  expect(h.count).toBe(4)
  const s = hidePrivate('open C:\\Users\\Ana Maria\\My Docs\\plan.md now and /home/ana maria/notes/x.md and \\\\srv\\Team Share\\a.md\nPASSWORD=hunter2xyz')
  expect(s.text).toBe('open [hidden] now and [hidden] and [hidden]\nPASSWORD=[key not kept]')
  expect(s.count).toBe(4)
  const sp = hidePrivate('see C:/work/Private Plan.docx and /tmp/quarterly report.md, then C:/a/plan.md and notes.txt')
  expect(sp.text).toBe('see [hidden] and [hidden], then [hidden] and notes.txt')
  expect(sp.count).toBe(3)
  expect(defaultExportPath('D:/x/.claude/savepoints/2026-11-24-ab.md')).toBe('D:/x/.claude/savepoints/2026-11-24-ab-share.md')
  expect(PARTS.filter(p => p.isPrivate).map(p => p.id)).toEqual(['facts', 'where'])
})

const settleView = (n: number): SettleView => ({
  list: Array.from({ length: n }, (_, i) => ({ qid: `Q${i + 1}`, question: 'R3 and R1 overlap', newer: { id: 'R3', text: 'Use a friendly tone for the welcome email, and keep it short enough to read on a phone.', date: '2026-11-24', by: 'person' }, older: { id: 'R1', text: 'Write everything in a formal tone.', date: '2026-11-12', by: 'person' } })),
  index: 0,
  pick: 'newer',
  flash: null,
  isLoaded: true,
})
const exportView = (): ExportView => {
  const c = startChoice()
  const b = buildExport(SAVE, c, ['Sam'])
  const lines = b.text.split(NL)
  return { on: c.on, isHiding: true, summary: exportSummary(b, c), title: 'Trip to Lisbon in March', preview: lines.slice(1).filter(l => l.trim() !== ''), hidden: b.hidden, foot: 'About 1 page · 1 private item hidden', flash: null, isEmpty: false }
}
const data = (view: string, width: number, scheme: 'dark' | 'light', extra: Partial<MenuData> = {}): MenuData => ({
  view, opts: { bankMode: 'auto', autoBankAt: 75, saveModel: 'sonnet', keepWarm: 'off', compactModel: 'same', motion: 'on' },
  flash: null, applied: null, saves: { rows: [], count: 12, bytes: 4000, page: 0, pages: 1, scope: 'project' }, notes: null, width, scheme, stateTag: 'Ready', version: '0.1.0', now: AT, ...extra,
})

function checkScene(d: MenuData) {
  const s = menuScene(d)!
  expect(s.h % 20).toBe(0)
  const svg = s.svg()
  expect(svg).not.toMatch(/NaN|undefined/)
  const rs = s.regions
  for (const r of rs) {
    expect(r.x).toBeGreaterThanOrEqual(0)
    expect(r.x + r.w).toBeLessThanOrEqual(d.width + 0.5)
    expect(r.y + r.h).toBeLessThanOrEqual(s.h)
  }
  for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
    const a = rs[i]!, b = rs[j]!
    expect(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h).toBe(false)
  }
  return s
}

test('settle, export and their empty states: whole rows, regions inside, none overlapping, every control has a tooltip, dark and light', () => {
  for (const scheme of ['dark', 'light'] as const) for (const width of [386, 440, 600, 701, 760, 900]) {
    const st = checkScene(data('settle', width, scheme, { settle: settleView(2) }))
    const ids = st.regions.map(r => r.id)
    for (const id of ['back', 'settle-ask', 'settle-record', 'settle-later', 'settle-pick:newer', 'settle-pick:older', 'settle-pick:split', 'settle-pick:reword']) expect(ids).toContain(id)
    for (const id of ids) expect(drawerTip(id, {}, width)).not.toBe('')
    expect(st.svg()).toContain('Recommended')
    expect(st.svg()).toContain('&quot;Write everything in a formal tone.&quot;')
    const empty = checkScene(data('settle', width, scheme, { settle: settleView(0) }))
    expect(empty.svg()).toContain('Nothing to settle')
    const ex = checkScene(data('export', width, scheme, { exportView: exportView() }))
    const eids = ex.regions.map(r => r.id)
    for (const id of ['export-copy', 'export-file', 'export-hide', ...PARTS.map(p => `export-part:${p.id}`)]) expect(eids).toContain(id)
    for (const id of eids) expect(drawerTip(id, {}, width)).not.toBe('')
    expect(ex.svg()).toContain('Facts hidden')
    checkScene(data('export', width, scheme, { exportView: { ...exportView(), isEmpty: true } }))
  }
})

test('the drawer: Share always, Settle only while a conflict waits; still 160 px and no overlaps', () => {
  for (const scheme of ['dark', 'light'] as const) for (const width of [386, 420, 701, 723, 900]) for (const isCompact of [false, true]) {
    const none = checkScene(data('home', width, scheme, { isCompact, conflicts: 0 }))
    expect(none.regions.map(r => r.id)).toContain('export')
    expect(none.regions.map(r => r.id)).not.toContain('settle')
    const two = checkScene(data('home', width, scheme, { isCompact, conflicts: 2 }))
    expect(two.h).toBe(isCompact ? 140 : 160)
    expect(two.regions.map(r => r.id)).toContain('settle')
    expect(drawerTip('settle', {}, width)).not.toBe('')
  }
  expect(menuScene(data('home', 723, 'dark', { conflicts: 2 }))!.svg()).toContain('>Settle 2')
})

test('thread art: every kind draws its thread and its tile glyph, in both schemes', () => {
  const kinds: ThreadKind[] = ['welcome', 'language', 'nosaves', 'noconflicts', 'healthy', 'doctor', 'export', 'settle']
  for (const k of kinds) {
    expect(threadGlyph(k)).not.toBe('')
    for (const scheme of ['dark', 'light'] as const) {
      const svg = threadArt(k, scheme, 300, 120)
      expect(svg.startsWith('<svg')).toBe(true)
      expect(svg).not.toMatch(/NaN|undefined/)
      expect(svg).toContain(`color-scheme:${scheme}`)
    }
  }
  expect(threadArt('settle', 'dark', 300, 120)).toContain('#fcd34d')
  expect(threadArt('export', 'dark', 300, 120)).not.toContain('#fcd34d')
  expect(threadArt('healthy', 'dark', 300, 120)).toContain('#74e8a6')
  expect(threadArt('welcome', 'dark', 300, 120)).not.toContain('#74e8a6')
  expect(ART_W).toBe(360)
})
