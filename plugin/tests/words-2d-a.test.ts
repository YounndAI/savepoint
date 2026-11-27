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

import { COMMANDS } from '../hooks/i18n/en/commands'
import { loadLocales, resetI18nForTest, setLanguage, t } from '../hooks/i18n/index'
import { buildChecks, doctorDoneText, languageCheck, type DoctorInput } from '../hooks/doctor'
import { agentsUnknown, hopDraft, isAgentRefusal } from '../hooks/hop'
import { continuedHereText } from '../hooks/session-view'
import { recordAnswer, recordFailText, SECTION_FIELDS, SETUP_CARDS, tabIdOf, tabLabel } from '../hooks/menu'

// Slice 2d, worker A: Doctor rows, command replies, hop toasts and the
// native drawer come from the catalog; outcomes and tabs are ids. English
// stays byte-identical to the literals it replaced.

const RO = {
  tag: 'ro', endonym: 'Rom\u00e2n\u0103', aliases: ['romanian'], messages: {
    'doctor.saving.on': 'Salvarea automat\u0103 e pornit\u0103',
    'doctor.left.some': { plural: 'n', one: 'Un fi\u0219ier vechi a r\u0103mas', few: '{n} fi\u0219iere vechi au r\u0103mas', other: '{n} de fi\u0219iere vechi au r\u0103mas' },
    'doctor.left.fix': { plural: 'n', one: 'Mut\u0103-l \u00een co\u0219', few: 'Mut\u0103-le \u00een co\u0219', other: 'Mut\u0103-le \u00een co\u0219' },
    'settings.tab.saving': 'Salvare',
    'settings.tab.look': 'Aspect',
    'opt.bankMode.label': 'C\u00e2nd salvez',
    'cmd.hop.draft': 'Continu\u0103 din salvarea mea.',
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
  return $
}

const input = (o: Partial<DoctorInput> = {}): DoctorInput => ({
  isPaused: false, folder: 'D:/p/.claude/savepoints', folderExists: true, folderLink: null,
  runLog: { path: 'C:/u/.claude/savepoint/diag/run.json', state: 'ok' }, leftovers: [], hooksDir: 'C:/u/.claude/mods/savepoint/hooks',
  installedVersion: '1.0.0', runningVersion: '1.0.0', stored: {},
  opts: { keepWarm: 'off', effortMode: 'off', routeMode: 'off', saveModel: 'sonnet', compactModel: 'same', appearance: 'auto', language: 'auto' },
  appScheme: 'dark', lang: null, ...o,
})

test('English text of each converted message equals the literal it replaced', () => {
  resetI18nForTest()
  const same: [string, string][] = [
    [t('doctor.saving.paused'), 'Automatic saving is paused'],
    [t('doctor.fix.moveWhat', { n: 1 }), 'Moves this file to the bin:'],
    [t('doctor.fix.moveWhat', { n: 2 }), 'Moves these files to the bin:'],
    [t('doctor.left.some', { n: 1 }), 'An old file is left over'],
    [t('doctor.left.some', { n: 3 }), '3 old files are left over'],
    [t('doctor.settings.bad', { n: 2 }), '2 settings have unknown values'],
    [t('doctor.lang.problems', { n: 1 }), 'A language file has problems'],
    [t('doctor.fixed.trashed', { n: 1 }), 'Moved to the Recycle Bin: 1 file. Restore from there if needed.'],
    [t('doctor.fixed.trashed', { n: 4 }), 'Moved to the Recycle Bin: 4 files. Restore from there if needed.'],
    [t('doctor.fixed.partly.oneMoved', { moved: 1, kept: 2 }), '1 moved to the Recycle Bin; 2 not moved (no Recycle Bin there, or it failed). Nothing was deleted.'],
    [t('doctor.settings.fixLine', { key: 'keepWarm', old: 'x', now: 'off' }), 'keepWarm: "x" becomes "off"'],
    [t('cmd.hop.agentsBusy', { n: 1, names: 'a' }), '1 agent is still running or waiting (a). Clearing could stop it: wait, or set Continue here by to Compacting (settings, Continue tab), which keeps it running.'],
    [t('cmd.hop.agentsBusy', { n: 2, names: 'a, b' }), '2 agents are still running or waiting (a, b). Clearing could stop them: wait, or set Continue here by to Compacting (settings, Continue tab), which keeps them running.'],
    [t('cmd.hop.tooLarge', { n: 95000 }), 'The save is too large to carry whole (95000 characters). Save again with less, or open it and paste what you need.'],
    [t('cmd.hop.notTaken', { draft: hopDraft() }), 'savepoint could not take the handoff here; send "Continue from my save." yourself.'],
    [t('cmd.hop.readyType', { draft: hopDraft() }), 'Ready. Type "Continue from my save." and send it; your save goes with it.'],
    [t('cmd.compact.held', { age: '12m ago' }), 'Held once: the last change, 12m ago, is not saved. /save first, or /compact again within 2 minutes to go anyway.'],
    [t('cmd.setup.step', { n: 3, total: 7 }), 'Setup: step 3 of 7 in the settings dock.'],
    [t('cmd.jev.statusNone', { command: '/plugin configure savepoint@savepoint' }), 'No Jev key set. Add it in the Jev key setting: /plugin configure savepoint@savepoint'],
    [continuedHereText('clear and continue', 'x'), 'continued here by clear and continue from x \u00b7 not saved yet in this chat'],
    [t('native.note.kept', { n: 1 }), '1 kept note \u00b7 every save keeps them word for word'],
    [t('native.note.kept', { n: 2 }), '2 kept notes \u00b7 every save keeps them word for word'],
    [t('drawer.saves.pages', { from: 1, to: 5, total: 9, page: 1, pages: 2 }), '1\u20135 of 9 \u00b7 page 1 of 2'],
    [t('native.card.settingsSummary', { mode: t('native.card.auto'), pct: '75%', warm: '3h' }), 'auto at 75% \u00b7 keep warm 3h'],
    [t('native.toast.notSaved', { name: 'Save point' }), 'savepoint could not save "Save point". Nothing changed.'],
    [t('native.settle.recorded', { qid: 'Q3', answer: 'newer' }), 'Recorded on Q3: newer'],
  ]
  for (const [now, old] of same) expect(now).toBe(old)
  expect(continuedHereText('restore by wording', 'x')).toBe('continued here by restore by wording from x · not saved yet in this chat')
  expect(continuedHereText(null, 'x')).toBe('continued here by a hop from x · not saved yet in this chat')
  expect(SECTION_FIELDS.saving![1]!.options.map(o => o[1])).toEqual(['60% full', '70% full', '75% full', '80% full', '90% full'])
  expect(SECTION_FIELDS.warm![0]!.options.map(o => o[1])).toEqual(['Off', 'For 1 hour', 'For 3 hours', 'For 8 hours', 'For a day', 'Until I stop it'])
  expect(SETUP_CARDS.map(tabLabel)).toEqual(['Saving', 'New chat', 'Keep warm', 'Judge', 'Models', 'Look', 'About'])
  expect(doctorDoneText({ checks: buildChecks(input()), at: new Date(2026, 10, 25, 9, 5).getTime() })).toBe('Checks done: 8 of 8 healthy \u00b7 09:05')
  // Every new key has English text.
  for (const v of Object.values(COMMANDS)) expect(typeof v === 'string' ? v.length : 1).toBeGreaterThan(0)
  expect(Object.keys(COMMANDS).every(k => /^(doctor|cmd|native)\./.test(k))).toBe(true)
})

test('Doctor row titles and fixes follow a live language switch; detail lines stay English', async () => {
  resetI18nForTest()
  const checks = buildChecks(input({ leftovers: ['a.bak', 'b.bak'] }))
  const left = checks.find(c => c.id === 'leftovers')!
  const saving = checks.find(c => c.id === 'saving')!
  expect(left.title).toBe('2 old files are left over')
  expect(left.fix!.label).toBe('Move them to the bin')
  expect(saving.title).toBe('Automatic saving is on')
  const detail = left.detail
  await inRomanian()
  // The same run, read again: its words are in the new language.
  expect(left.title).toBe('2 fi\u0219iere vechi au r\u0103mas')
  expect(left.fix!.label).toBe('Mut\u0103-le \u00een co\u0219')
  expect(saving.title).toBe('Salvarea automat\u0103 e pornit\u0103')
  // A key the file lacks shows English.
  expect(left.fix!.what).toBe('Moves these files to the bin:')
  expect(left.detail).toBe(detail)
  expect(languageCheck(null).title).toBe('Language')
  resetI18nForTest()
})

test('native tabs are ids: labels follow the language, a posted tab is an id', async () => {
  resetI18nForTest()
  expect(tabIdOf('settings', 'look')).toBe('look')
  // Before any draw, an English label is not an id.
  expect(tabIdOf('settings', 'Look')).toBe(null)
  await inRomanian()
  expect(tabLabel('saving')).toBe('Salvare')
  expect(SECTION_FIELDS.saving![0]!.label).toBe('C\u00e2nd salvez')
  expect(hopDraft()).toBe('Continu\u0103 din salvarea mea.')
  resetI18nForTest()
})

test('a refusal says whether agents are the reason by flag, never by its words', () => {
  resetI18nForTest()
  expect(isAgentRefusal(agentsUnknown())).toBe(true)
  expect(isAgentRefusal({ why: 'still running or waiting', isAgents: false })).toBe(false)
})

test('recordAnswer answers with an outcome id; the reason words come from the catalog', async () => {
  resetI18nForTest()
  const $: any = { fs: { read: async () => null } }
  const r = await recordAnswer($, 'C:/x/save.md', 'Q1', 'newer')
  expect(r).toEqual({ outcome: 'refused', reason: 'unreadable' })
  expect(recordFailText(r)).toBe('savepoint could not record the answer: the save could not be read. Nothing changed.')
  expect(recordFailText({ outcome: 'refused', reason: 'unwritten' })).toBe('savepoint could not record the answer: the save could not be written. Nothing changed.')
})
