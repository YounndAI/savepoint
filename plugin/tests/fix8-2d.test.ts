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

import { loadLocales, LOCALES_DIR, percent, resetI18nForTest, setLanguage, t, tr } from '../hooks/i18n/index'
import { openPath, openUrl } from '../hooks/open'
import { parseSettleArgs } from '../hooks/settle'
import { copyFlash, recordFailText, settleFlash, settleReply, SETTLE_TOOL_DENY } from '../hooks/menu'
import Tabs, { activeIndex } from '../hooks/tabs'
import { canBankText } from '../hooks/save'
import { continuedHereText } from '../hooks/session-view'
import { hopLabel } from '../hooks/views'
import { jevFailureText } from '../hooks/effort'
import { cutName } from '../hooks/hop'
import { EN } from '../hooks/i18n/en'

// Fix round 8 on slice 2d: one regression test per fix.

const ROOT = 'C:/plug/savepoint'
const DIR = `${ROOT}/${LOCALES_DIR}`

function host(files: Record<string, string>) {
  const store = new Map<string, unknown>()
  const state = new Map<string, unknown>()
  const $ = {
    plugin: { root: ROOT },
    fs: {
      list: async (p: string) => {
        if (p !== DIR) throw new Error('ENOENT')
        return Object.keys(files).map(name => ({ name, kind: 'file', size: 1, mtimeMs: 0, isLink: false }))
      },
      read: async (p: string) => {
        const name = p.slice(DIR.length + 1)
        if (name in files) return files[name]
        throw new Error('ENOENT')
      },
    },
    store: {
      get: async (k: string) => store.get(k),
      keys: async () => [...store.keys()],
      delete: async (k: string) => void store.delete(k),
      set: (k: string, v: unknown) => (store.set(k, v), Promise.resolve()),
    },
    settings: { read: () => Promise.resolve({}) },
    state: {
      get: async (r: any) => ({ value: state.get(r.key), version: 0 }),
      set: async (r: any, v: unknown) => (state.set(r.key, v), { isSet: true, version: 1 }),
    },
  }
  return $
}

const RO = JSON.stringify({
  tag: 'ro',
  endonym: 'Rom\u00e2n\u0103',
  aliases: ['romanian'],
  messages: {
    'msg.settle.newer.label': 'Cel nou c\u00e2\u0219tig\u0103 aici',
    'msg.settle.split.label': 'Ambele r\u0103m\u00e2n, \u00eemp\u0103r\u021bite',
    'msg.settle.badStart': '\u00cencepe cu o alegere.',
    'drawer.settle.flash.notRecordedUnreadable': 'Nu s-a \u00eenregistrat: salvarea nu a putut fi citit\u0103.',
  },
})

async function romanian() {
  resetI18nForTest()
  const $ = host({ 'ro.json': RO })
  await loadLocales($)
  await setLanguage($, 'ro')
}

function fakeSurface() {
  const posted: any[] = []
  let press: ((ev: any) => void) | null = null
  const el = (type: string) => (props: any) => ({ type, props })
  const surface: any = {
    state: undefined,
    elements: { Box: el('Box'), Text: el('Text') },
    onPointer: (fn: any) => { press = fn },
    setState: (s: any) => { surface.state = s },
    post: (m: any) => posted.push(m),
  }
  return { surface, posted, press: (x: number) => press!({ type: 'down', x, y: 0 }) }
}

test('1. open.ts toasts come from the catalog, English unchanged', async () => {
  resetI18nForTest()
  const toasts: string[] = []
  const $: any = { env: { get: async () => 'Windows_NT' }, process: { run: async () => { throw new Error('no') } }, ui: { copy: async () => ({}), toast: (s: string) => toasts.push(s) } }
  await openUrl($, 'https://x.test/a')
  await openPath($, 'C:/a/b/save.md')
  expect(toasts).toEqual(['Could not open the browser; link copied: https://x.test/a', 'Could not open it; path copied: save.md'])
})

test('2. /save-settle takes the English words and the shown choice names', async () => {
  resetI18nForTest()
  expect(parseSettleArgs('Q3 newer wins on this point')).toEqual({ qid: 'Q3', answer: 'newer wins on this point' })
  await romanian()
  expect(parseSettleArgs('Q3 older wins')).toEqual({ qid: 'Q3', answer: 'older wins' })
  expect(parseSettleArgs('Q3 cel nou c\u00e2\u0219tig\u0103 aici')).toEqual({ qid: 'Q3', answer: 'newer wins on this point' })
  expect(parseSettleArgs('Q4 Ambele r\u0103m\u00e2n, \u00eemp\u0103r\u021bite: ton prietenos')).toEqual({ qid: 'Q4', answer: 'both hold, split scope: ton prietenos' })
  expect(parseSettleArgs('Q4 Ambele r\u0103m\u00e2n, \u00eemp\u0103r\u021bite:')).toMatchObject({ code: 'needWords' })
  expect(parseSettleArgs('Q4 altceva')).toEqual({ why: '\u00cencepe cu o alegere.', code: 'badStart' })
  resetI18nForTest()
})

test('3. the settle tool answers Claude in English while the person sees their language', async () => {
  await romanian()
  const r = await settleReply(null, 'Q4 altceva')
  expect(r).toMatchObject({ isRecorded: false, text: '\u00cencepe cu o alegere.', code: 'badStart' })
  expect(SETTLE_TOOL_DENY[r.code!]).toBe(EN['msg.settle.badStart'])
  resetI18nForTest()
  // Each model-facing failure equals the English the person would read.
  expect(SETTLE_TOOL_DENY.usage).toBe(t('msg.settle.usage'))
  expect(SETTLE_TOOL_DENY.needWords).toBe(t('msg.settle.needWords'))
  expect(SETTLE_TOOL_DENY.noSave).toBe(t('native.settle.noSave'))
  expect(SETTLE_TOOL_DENY.unreadable).toBe(recordFailText({ outcome: 'refused', reason: 'unreadable' }))
  expect(SETTLE_TOOL_DENY.unwritten).toBe(recordFailText({ outcome: 'refused', reason: 'unwritten' }))
})

test('4. tabs with two identical translated labels stay apart: by id', () => {
  const f = fakeSurface()
  const props = { id: 'settings', tabs: ['Same', 'Same'], ids: ['saving', 'look'], active: 'saving', text: '#fff', dim: '#888', fill: '#333', cell: 10 }
  const tree: any = Tabs(props, f.surface)
  f.press(15)
  expect(f.posted).toEqual([{ id: 'settings', tab: 'look' }])
  f.press(5)
  expect(f.posted.length).toBe(1)
  expect(activeIndex(props)).toBe(0)
  expect(activeIndex({ ...props, active: 'look' })).toBe(1)
  // A label passed as active never matches when ids exist.
  expect(activeIndex({ ...props, active: 'Same' })).toBe(-1)
  expect(JSON.stringify(tree)).toContain('t-saving')
  expect(JSON.stringify(tree)).toContain('t-look')
})

test('5. /can-compact save row: whole sentences per status, English unchanged', () => {
  resetI18nForTest()
  const at = 1_000_000
  const b = (o: any) => ({ lastBankAt: null, lastEditAt: null, bankPendingAt: null, ...o }) as any
  expect(canBankText(b({}), at)).toBe('no changes yet')
  expect(canBankText(b({ lastEditAt: at - 5000, lastBankAt: at - 1000 }), at)).toBe('saved 1s ago')
  expect(canBankText(b({ lastEditAt: at - 120_000 }), at)).toBe('not saved: last change 2m ago -> /save')
  expect(canBankText(b({ lastEditAt: at - 9000, bankPendingAt: at - 3000 }), at)).toBe('saving, started 3s ago -> /save')
  expect(canBankText(b({ bankPendingAt: at - 3000 }), at)).toBe('saving, started 3s ago')
  expect(t('msg.can.mark.ok').padEnd(3)).toBe('ok ')
  expect(t('msg.can.dirty.repos', { dirty: 3, n: 2 })).toBe('3 not committed in 2 edited repos')
  expect(t('msg.can.unchecked.many', { unchecked: 2, n: 3 })).toBe('2 of 3 edited repos could not be checked')
})

test('6. a clipboard failure shows Could not copy, not Save first', () => {
  resetI18nForTest()
  expect(tr(copyFlash({ outcome: 'notCopied', reason: 'copyFailed', text: '' }))).toBe('Could not copy')
  expect(tr(copyFlash({ outcome: 'notCopied', reason: 'saveFirst', text: '' }))).toBe(t('flash.saveFirst'))
  expect(tr(copyFlash({ outcome: 'copied', text: '' }))).toBe('Copied')
})

test('7. the Settle footer reason is resolved when drawn, so a switch reaches it', async () => {
  resetI18nForTest()
  const m = settleFlash({ outcome: 'refused', reason: 'unreadable' }, 'Q3')
  expect(tr(m)).toBe('Not recorded: the save could not be read. Nothing changed.')
  await romanian()
  expect(tr(m)).toBe('Nu s-a \u00eenregistrat: salvarea nu a putut fi citit\u0103.')
  resetI18nForTest()
})

test('9. whole sentences: hop labels, continued-here rows, Jev failures, fractional save point', () => {
  resetI18nForTest()
  expect(hopLabel('new session')).toBe('New session')
  expect(hopLabel('restore by wording')).toBe('Restore by wording')
  expect(hopLabel(undefined)).toBe('Hop')
  expect(continuedHereText('new', 'x')).toBe('continued here by new session from x \u00b7 not saved yet in this chat')
  expect(continuedHereText('hand-made', 'x')).toBe('continued here by hand-made from x \u00b7 not saved yet in this chat')
  expect(jevFailureText('timeout')).toBe('Jev did not answer in time. Haiku decides meanwhile.')
  expect(jevFailureText(500)).toBe('Jev failed (500). Haiku decides meanwhile.')
  expect(t('msg.judge.jevWorks', { effort: 'low', ms: '1234' })).toBe('Jev works: it picked low in 1234 ms.')
  expect(t('doctor.fixed.partly.manyMoved', { moved: 2, kept: 1 })).toBe('2 moved to the Recycle Bin; 1 not moved (no Recycle Bin there, or it failed). Nothing was deleted.')
  expect(t('doctor.done', { healthy: 5, total: 6, at: '09:00' })).toBe('Checks done: 5 of 6 healthy \u00b7 09:00')
  expect(percent(74.5, 1)).toBe('74.5%')
  expect(percent(75)).toBe('75%')
})

test('10. dead and duplicate keys are gone', () => {
  for (const k of ['toast.saved', 'settings.status.on', 'msg.judge.jevFailed', 'cmd.session.continuedHere', 'native.settle.failed', 'drawer.settle.flash.notRecorded', 'native.open', 'native.tab.saving']) expect(Object.hasOwn(EN, k)).toBe(false)
})

test('11. agent names are cut by grapheme', () => {
  const name = `${'a'.repeat(38)}\u{1F469}\u200D\u{1F4BB}xyz`
  expect(cutName(name)).toBe(`${'a'.repeat(38)}\u{1F469}\u200D\u{1F4BB}\u2026`)
  expect(cutName('short')).toBe('short')
})

test('12. wording: the chat has gone cold', () => {
  resetI18nForTest()
  expect(t('msg.warm.cooled')).toBe('The chat has already gone cold; the next reply re-reads it.')
  expect(t('msg.warm.lapsed')).toBe('Keep warm: the chat had already gone cold; stopped until your next turn.')
})
