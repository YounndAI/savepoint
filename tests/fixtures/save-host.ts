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

import { hashOf, itemKey, parseLedger, serializeRows, type Row } from '../../hooks/ledger'
import { commitSave, resetPendingForTest } from '../../hooks/vault'

export const NL = String.fromCharCode(10)
export const FOLDER = 'D:/work/book/.claude/savepoints'
export const PATH = `${FOLDER}/2026-11-23-1a2b3c4d.md`
export const LEDGER = `${FOLDER}/ledger/1a2b3c4d.jsonl`
export const AT = Date.parse('2026-11-24T04:10:00+02:00')

export function saveHost(files: Record<string, string> = {}) {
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
      list: async () => [],
      stat: async (p: string) => (norm(p) in files ? { kind: 'file', mtimeMs: 1 } : null),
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
    env: { get: async () => undefined },
    ui: { toast: () => undefined },
  }
  return { $: $ as any, files, store }
}

export function row(id: string, text: string, extra: Partial<Row> = {}): Row {
  const status = extra.status ?? 'active'
  return { id, kind: id[0] as Row['kind'], text, date: '2026-11-24', status, location: status === 'active' || status === 'reinstated' ? 'save' : 'archive', by: 'person', session: '1a2b3c4d', updated: '2026-11-24T04:00:00+02:00', hash: hashOf(itemKey(text)), save: 'seed', ...extra }
}

export const shown = (rows: readonly Row[]) => {
  const part = (kind: string, head: string) => {
    const l = rows.filter(r => r.kind === kind).map(r => `- [${r.id}] ${r.text}`)
    return l.length > 0 ? [`## ${head}`, ...l, ''] : []
  }
  return [...part('R', 'Rulings'), ...part('D', 'Dropped'), ...part('L', 'Learned'), ...part('Q', 'Open questions')]
}

export function savedFile(ids: string, body: readonly string[]) {
  return ['---', 'title: "T"', 'created: 2026-11-23T14:50:13+02:00', 'modified: 2026-11-24T03:00:00+02:00', 'tags: ["a"]', 'purpose: "p"', 'topic: "savepoint session"', `meta: {map: "[[book-savepoints-map]]", session: "1a2b3c4d", session_note: "[[session-1a2b3c4d]]", lineage: "1a2b3c4d", ids: "${ids}"}`, 'format: 2', 'save: 3', '---', '# The book', '> **Now:** chapter two.', '', ...body, ''].join(NL)
}

export const seeded = (rows: readonly Row[], ids: string, body: readonly string[] = shown(rows)) => saveHost({ [PATH]: savedFile(ids, body), [LEDGER]: serializeRows(rows) })

export const rowsOf = (f: { files: Record<string, string> }) => parseLedger(f.files[LEDGER] ?? '')

export const draft = (...lines: string[]) => ['# The book', '> **Now:** chapter two.', '', ...lines].join(NL)

export function save(f: ReturnType<typeof saveHost>, text: string, opts: { at?: number; asked?: readonly string[]; facts?: any; notes?: string } = {}) {
  resetPendingForTest()
  const at = opts.at ?? AT
  return commitSave(f.$, PATH, text, f.files[PATH] ?? '', [], { at, saveId: `s${at}`, facts: opts.facts ?? {}, notes: opts.notes ?? '', asked: opts.asked })
}
