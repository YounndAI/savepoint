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

import { MESSAGES } from '../hooks/i18n/en/messages'
import { loadLocales, resetI18nForTest, setLanguage, t } from '../hooks/i18n/index'
import { howText, saveToast } from '../hooks/save'
import { CHOICES, EXAMPLE_CONFLICT, parseSettleArgs, whyText } from '../hooks/settle'
import { exporting, exportSummary, hideTip, PARTS, resetExportConfirmForTest, startChoice, writeExport } from '../hooks/export'
import { folderPathProblems } from '../hooks/folders'
import { handoffCopy } from '../hooks/handoff'
import { jevFailure, jevFailureText } from '../hooks/effort'

// Slice 2d, worker B: toasts, replies and refusals come from the catalog;
// callers decide by outcome ids, never by English text. English stays
// byte-identical to the literals it replaced.

const RO = {
  tag: 'ro', endonym: 'Rom\u00e2n\u0103', aliases: ['romanian'], messages: {
    'msg.settle.older.label': 'Cel vechi c\u00e2\u0219tig\u0103',
    'msg.export.notes.label': 'Noti\u021be',
    'msg.settle.example.older': 'Toate e-mailurile formale',
    'msg.key.empty': 'Cheia este goal\u0103.',
    'msg.export.saved': 'Exportul a fost salvat \u00een {path}',
  },
}
const IN_LOCALES = /hooks[\\/]i18n[\\/]locales$/
function host(): any {
  const kept = new Map<string, unknown>()
  return {
    plugin: { root: 'C:/plugin' },
    fs: {
      list: async (p: string) => (IN_LOCALES.test(p) ? [{ name: 'ro.json', kind: 'file' }] : []),
      read: async (p: string) => (/ro\.json$/.test(p) ? JSON.stringify(RO) : null),
    },
    store: { get: async (k: string) => kept.get(k), set: async (k: string, v: unknown) => void kept.set(k, v), delete: async (k: string) => void kept.delete(k), keys: async () => [...kept.keys()] },
    settings: { read: async () => ({}) },
    clock: { after: () => ({ cancel() {} }) },
  }
}
async function inRomanian() {
  resetI18nForTest()
  const $ = host()
  await loadLocales($)
  expect(await setLanguage($, 'ro')).toBe(true)
}

test('English messages equal the literals they replaced', () => {
  resetI18nForTest()
  // save.ts
  expect(saveToast('18:37', 34, howText('sonnet'), false)).toBe('Saved at 18:37 · 34 lines · written by Sonnet.')
  expect(saveToast('9:05', 1, howText('conversation'), true)).toBe('Saved at 9:05 · 1 line · written from the conversation. Rules carried forward.')
  expect(howText('chat')).toBe('written in this chat')
  expect(howText('haiku')).toBe('written by Haiku')
  expect(t('msg.save.queued')).toBe('Queued until Claude finishes this turn.')
  expect(t('msg.save.startCold')).toBe('Saving from the conversation. About a minute.')
  expect(t('msg.can.notYet', { list: 'save, turn' })).toBe('Not yet: save, turn.')
  expect(t('msg.can.uncheckedDirty.repos', { unchecked: 1, n: 2, dirty: 1 })).toBe('1 of 2 edited repos could not be checked; 1 not committed')
  expect(t('msg.can.dirty.oneRepo', { dirty: 1, n: 1 })).toBe('1 not committed in 1 edited repo')
  expect(t('msg.can.share', { share: 40 })).toBe('40% of the compact point')
  // warm.ts
  expect(t('msg.warm.kept')).toBe('Kept warm: your next reply stays quick.')
  // folders.ts
  expect(folderPathProblems('')).toEqual(['No folder given.'])
  expect(folderPathProblems('saves')).toEqual(['Not a full path: start with a drive or a slash, such as D:\\work\\saves.'])
  expect(t('msg.folder.c.fail', { why: 'No folder given.' })).toBe('Fail: No folder given.')
  expect(t('msg.folder.c.noParentAt', { parent: 'Q:/x' })).toBe('Fail: neither the folder nor its parent (Q:/x) exists.')
  expect(t('msg.folder.adopted', { dir: 'D:/s' })).toBe('This session saves to D:/s, like the save it continues.')
  // settle.ts
  expect(CHOICES.map(c => c.label)).toEqual(['Newer wins on this point', 'Older wins', 'Both hold, split scope', 'New wording'])
  expect(whyText()).toBe('The newer ruling is your latest word on this point, and the older one still holds everywhere else.')
  expect(EXAMPLE_CONFLICT.question).toBe('R2 and R1 overlap on the writing tone.')
  expect(parseSettleArgs('nonsense')).toEqual({ why: 'Usage: /save-settle Q3 newer wins on this point (or: older wins; both hold, split scope: \u2026; new wording: \u2026)', code: 'usage' })
  expect(parseSettleArgs('Q3 new wording:')).toEqual({ why: 'Type your words after the colon, then press Enter.', code: 'needWords' })
  // export.ts
  expect(PARTS.map(p => p.label)).toEqual(['Summary and goal', 'Next steps', 'Decisions', 'Notes', 'Facts', 'Where'])
  expect(hideTip()).toBe('Replaces folder paths, your user name and email addresses with [hidden] in what you send.')
  const b = { text: '', parts: [], hidden: [], privateHidden: 0, pages: 1, lines: 1 }
  expect(exportSummary(b, startChoice())).toBe('4 parts, about 1 page. Nothing private included.')
  expect(exportSummary({ ...b, pages: 3 }, { ...startChoice(), on: { ...startChoice().on, facts: true } })).toBe('5 parts, about 3 pages. Private parts in, paths and names hidden.')
  // effort.ts: the person's words equal the run log's English.
  for (const s of ['timeout', 'unreachable', 'no-key', 'unsure', 'unusable', 401, 402, 429, 500] as const) expect(jevFailureText(s)).toBe(`${jevFailure(s)}. Haiku decides meanwhile.`)
})

test('every message key sits in the msg namespace and has English text', () => {
  for (const [k, v] of Object.entries(MESSAGES)) {
    expect(k.startsWith('msg.')).toBe(true)
    expect(typeof v === 'string' ? v.length : 1).toBeGreaterThan(0)
  }
})

test('drawn Settle, Export and example words follow a live language switch; written answers stay English', async () => {
  await inRomanian()
  expect(CHOICES.find(c => c.id === 'older')!.label).toBe('Cel vechi c\u00e2\u0219tig\u0103')
  // The answer written into the save never changes language.
  expect(CHOICES.find(c => c.id === 'older')!.answer).toBe('older wins')
  // A key the file lacks shows English.
  expect(CHOICES.find(c => c.id === 'newer')!.label).toBe('Newer wins on this point')
  expect(PARTS.find(p => p.id === 'notes')!.label).toBe('Noti\u021be')
  expect(PARTS.find(p => p.id === 'notes')!.heads).toEqual(['Notes'])
  expect(EXAMPLE_CONFLICT.older!.text).toBe('Toate e-mailurile formale')
  resetI18nForTest()
  expect(PARTS.find(p => p.id === 'notes')!.label).toBe('Notes')
})

function exportFs(files: Record<string, string>) {
  return {
    fs: {
      read: async (p: string) => files[p] ?? null,
      write: async (p: string, x: string) => void (files[p] = x),
      exists: async (p: string) => p in files,
      stat: async (p: string) => (p in files ? { kind: 'file', mtimeMs: 1 } : null),
    },
  }
}

test('writeExport answers with an outcome id; the words follow the language', async () => {
  resetI18nForTest()
  const files: Record<string, string> = { 'C:/out/trip.md': 'mine' }
  const $ = exportFs(files)
  exporting.text = '# T\n\n## State\n- x\n'
  exporting.savePath = 'D:/s/save.md'
  exporting.names = []
  resetExportConfirmForTest()
  expect(await writeExport($, 'C:/out/trip.txt.bad', 1000)).toMatchObject({ outcome: 'failed', reason: 'badName' })
  const first = await writeExport($, 'C:/out/trip.md', 1000)
  expect(first).toMatchObject({ outcome: 'confirm', path: 'C:/out/trip.md' })
  expect(first.text).toBe('C:/out/trip.md already exists. Run the same command again within 20 seconds to replace it.')
  expect(await writeExport($, 'C:/out/trip.md', 2000)).toEqual({ outcome: 'replaced', path: 'C:/out/trip.md', text: 'Replaced C:/out/trip.md' })
  expect(await writeExport($, 'C:/out/new.md', 3000)).toEqual({ outcome: 'saved', path: 'C:/out/new.md', text: 'Saved the export to C:/out/new.md' })
  await inRomanian()
  const ro = await writeExport($, 'C:/out/other.md', 4000)
  expect(ro.outcome).toBe('saved')
  expect(ro.text).toBe('Exportul a fost salvat \u00een C:/out/other.md')
  resetI18nForTest()
})

test('handoffCopy answers with an outcome id', async () => {
  resetI18nForTest()
  const toasts: string[] = []
  const store = new Map<string, unknown>()
  const $: any = {
    store: { get: async (k: string) => store.get(k), set: async (k: string, v: unknown) => void store.set(k, v), delete: async () => undefined, keys: async () => [...store.keys()] },
    fs: { stat: async () => null },
    ui: { toast: (x: string) => void toasts.push(x), copy: async () => ({ isCopied: true }) },
    session: { id: async () => 'abcdef12-0000' },
    state: { get: async (r: any) => ({ value: store.get(r.key), version: 0 }), set: async (r: any, v: unknown) => (store.set(r.key, v), { isSet: true, version: 1 }) },
  }
  const r = await handoffCopy($)
  expect(r.outcome).toBe('notCopied')
  if (r.outcome === 'notCopied') expect(r.reason).toBe('saveFirst')
  expect(r.text).toBe('Save first: there are changes since the last save.')
  expect(toasts).toEqual(['Save first: there are changes since the last save.'])
})
