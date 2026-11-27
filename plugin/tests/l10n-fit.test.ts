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

import { validateLocale, slotsOf } from '../hooks/i18n/check'
import { EN } from '../hooks/i18n/en'
import { t, tokens } from '../hooks/i18n/index'
import { CELL, palette, Scene, textW, wrapLines } from '../hooks/svg-kit'
import * as BP from '../hooks/band-pure'
import { view } from '../hooks/state'
import { bandSlots, bandTextCols, CLOSE, cutDrift, MUST_FIT_KEY, distinctLocale, type KnownCuts, type Status, NATIVE_PAD, nativeSlot, OPEN, prefixScore, PSEUDO_TAGS, pseudoLocale, runFit, sceneJob, type FitReport } from './fixtures/l10n-fit'
import { bandBase, bandVariants } from './fixtures/samples'
import * as PS from '../hooks/pane-scenes'

// Every English form, for the placeholder check.
function forms(e: unknown): string[] {
  const text = (x: any): string[] => (typeof x === 'string' ? [x] : x && typeof x === 'object' && typeof x.full === 'string' ? [x.full, ...(typeof x.short === 'string' ? [x.short] : [])] : [])
  if (e && typeof e === 'object' && typeof (e as any).plural === 'string') return Object.entries(e as any).filter(([k]) => k !== 'plural' && k !== 'cap').flatMap(([, b]) => text(b))
  return text(e)
}

test('pseudo languages load in the core with every key and no problem', () => {
  for (const tag of PSEUDO_TAGS) {
    const file = pseudoLocale(tag)
    const v = validateLocale(JSON.parse(JSON.stringify(file)), EN as any)
    expect(v.file).not.toBe(null)
    expect(v.problems).toEqual([])
    expect(Object.keys(file.messages).sort()).toEqual(Object.keys(EN).sort())
    for (const [key, e] of Object.entries(file.messages)) {
      const enSlots = new Set(forms((EN as any)[key]).flatMap(f => [...slotsOf(f)]))
      for (const f of forms(e)) {
        for (const s of slotsOf(f)) expect(enSlots.has(s)).toBe(true)
        // Text with letters is marked, so the harness can find it when drawn.
        if (/[A-Za-z]/.test(forms((EN as any)[key])[0]!.replace(/\{[^}]*\}/g, ''))) {
          expect(f.startsWith(OPEN)).toBe(true)
          expect(f.endsWith(CLOSE)).toBe(true)
        }
      }
    }
  }
})

test('pseudo tags cannot be taken by a real language', () => {
  expect([...PSEUDO_TAGS]).toEqual(['en-XA', 'qps-Hani', 'qps-Deva'])
  // The accented one is longer than English; the CJK one has no spaces between words.
  const xa = pseudoLocale('en-XA').messages['action.saveNow'] as { full: string }
  expect(xa.full.length).toBeGreaterThan('Save now'.length * 1.3)
  const hani = pseudoLocale('qps-Hani').messages['action.saveNow'] as { full: string }
  expect(hani.full.includes(' ')).toBe(false)
})

// A made-up surface: the same key drawn in a wide slot, a narrow slot, wrapped
// over two runs and as a button too wide for its frame.
function probe(width: number) {
  return sceneJob('probe', width, () => {
    const s = new Scene(width, 120, palette('dark'), false)
    s.text(8, 0, 20, t('action.saveNow'), { maxW: 400 })
    s.text(8, 20, 20, t('action.saveNow'), { maxW: 30 })
    wrapLines(t('action.saveNow'), 40, 12).forEach((ln, i) => s.text(8, 40 + i * 20, 20, ln))
    s.pill('p', width - 4, 100, 20, t('action.saveNow'))
    return s
  })
}

test('the harness tells fits, cuts, wraps and runs past the frame apart', async () => {
  const r = await runFit({ locales: ['en-XA'], only: () => false, extra: [probe(200)] })
  const got = r.hits.filter(h => h.key === 'action.saveNow').map(h => h.status)
  expect(got.includes('fits')).toBe(true)
  expect(got.includes('truncated')).toBe(true)
  expect(got.includes('wrapped')).toBe(true)
  expect(got.includes('overflow')).toBe(true)
  // action.* is mustFit by name: the cut one and the button past the frame
  // fail; the wrap is reported only.
  expect(r.failures.every(f => f.key === 'action.saveNow' && (f.status === 'truncated' || f.status === 'overflow'))).toBe(true)
  expect(r.failures.some(f => f.status === 'overflow')).toBe(true)
  const cut = r.failures.find(f => f.status === 'truncated')!
  expect(cut.slotW).toBe(30)
  expect(cut.textW).toBeGreaterThan(30)
})

test('a cut key that starts with a placeholder is still named', async () => {
  // "{n} changes": the shown start holds the number, then text.
  const parts = ['⟦', ' çĥåñĝéš⟧']
  expect(prefixScore('⟦5 çĥå', parts)).toBe(5)
  expect(prefixScore('⟦5 ûñ', parts)).toBe(1)
  expect(prefixScore('⟦ab', ['⟦xy'])).toBe(-1)
  const job = sceneJob('probe-cut', 300, () => {
    const s = new Scene(300, 40, palette('dark'), false)
    s.text(8, 0, 20, t('band.fact.changes', { n: 5 }), { maxW: 60 })
    return s
  })
  const r = await runFit({ locales: ['en-XA'], only: () => false, extra: [job] })
  expect(r.hits.some(h => h.key === 'band.fact.changes' && h.status === 'truncated')).toBe(true)
  expect(r.unattributed).toEqual([])
})

test("the band slots are band-pure's own", () => {
  const v = view('cooling', { ...bandBase(Date.now()), edits: 0, cacheLeft: 4 * 60_000 })
  const i = textW('i', 12.5)
  for (const textCols of [40, 60, 90]) {
    const { l1Room, lineRoom } = bandSlots(textCols, v.word)
    // narrowOf keeps a line 1 that fits l1Room and swaps one just past it.
    const fits = 'i'.repeat(Math.floor(l1Room / i))
    expect(BP.narrowOf({ ...v, sentence: fits }, textCols).sentence).toBe(fits)
    expect(BP.narrowOf({ ...v, sentence: `${fits}ii` }, textCols).sentence).toBe(v.sentenceShort)
    // bandTextOf packs the facts into lineRoom: one that fits stays whole, a longer one is cut.
    const lineFits = 'i'.repeat(Math.floor(lineRoom / i))
    const lines = (text: string) => BP.bandTextOf({ state: 'cooling', v: { ...v, facts: [{ id: 'note', text }], factsShort: [{ id: 'note', text }] }, cacheFact: null, isRuler: false, verdict: null, pick: null, isPaused: false, bandDetail: 'always', hoverTip: '', textCols, bodyCols: textCols + 20, longRun: null }).restLines.map(l => l.text)
    expect(lines(lineFits)).toEqual([lineFits])
    expect(lines(`${lineFits}ii`)[0]!.endsWith('…')).toBe(true)
  }
  expect(CELL).toBe(7.5)
})

test("the hover tip's second line gets bandSlots' tip2Room, as band-pure's tipLines gives it", () => {
  const word = 'Saved'
  for (const textCols of [40, 60, 90]) {
    const { l1Room, tip2Room } = bandSlots(textCols, word)
    const i = textW('i', 12.5)
    // A first word that fills line 1, then a second line just within, then just past, tip2Room.
    const first = 'i'.repeat(Math.floor(l1Room / i))
    const fits = 'i'.repeat(Math.floor(tip2Room / i))
    expect(BP.tipLines(`${first} ${fits}`, word, textCols)).toEqual([first, fits])
    expect(BP.tipLines(`${first} ${fits}ii`, word, textCols)[1]!.endsWith('\u2026')).toBe(true)
  }
})

test("the harness's column budget and native padding are the production numbers", () => {
  // band.tsx bandBody: textCols = Math.max(24, bodyCols - colCols - 9).
  expect(bandTextCols(98, 15)).toBe(98 - 15 - 9)
  expect(bandTextCols(30, 15)).toBe(24)
  // The native button's padding is the drawn pill's: Scene.pill draws a
  // label of w px in a box of w + 2 x NATIVE_PAD.
  for (const label of ['Save', 'Save now and keep going']) {
    const s = new Scene(400, 40, palette('dark'), false)
    s.pill('p', 0, 0, 40, label)
    const rect = /<rect x="[\d.]+" y="[\d.]+" width="([\d.]+)"/.exec(s.svg())!
    expect(Number(rect[1]) + 1).toBe(Math.ceil(textW(label, 12, true) + 2 * NATIVE_PAD))
    // band-pure nativeCols leaves the label its own width inside nativeSlot.
    expect(nativeSlot(BP.nativeCols([label]))).toBeGreaterThanOrEqual(textW(label, 12.5))
  }
})

// The reviewer's case: a required label at x=119 in a 120 px frame, given a
// 110 px slot it fits in. It fits its slot but runs past the frame.
test('a slotted run that starts inside the frame and ends past it is overflow', async () => {
  const job = sceneJob('probe-slot-over', 120, () => {
    const s = new Scene(120, 40, palette('dark'), false)
    s.text(119, 0, 20, t('action.saveNow'), { maxW: 110 })
    return s
  })
  const r = await runFit({ locales: ['en-XA'], only: () => false, extra: [job] })
  const hit = r.hits.find(h => h.key === 'action.saveNow')!
  expect(hit.slotW).toBe(110)
  expect(hit.textW).toBeLessThan(110)
  expect(hit.status).toBe('overflow')
  expect(r.failures.some(f => f.key === 'action.saveNow' && f.status === 'overflow')).toBe(true)
})

// The reviewer's probe: two keyed labels in an 80 px segmented control, cut
// by segments() outside text(). Each cut is named for its own label, and no
// other key that starts the same way is failed.
test('a cut drawn outside text() is named for its own label, never for unrelated keys', async () => {
  const job = sceneJob('probe-segments', 300, () => {
    const s = new Scene(300, 40, palette('dark'), false)
    s.segments('seg', 8, 0, 40, [['a', t('action.saveNow')], ['b', t('band.fact.changes', { n: 5 })]], 'a', 80)
    return s
  })
  const r = await runFit({ locales: ['en-XA'], only: () => false, extra: [job] })
  expect([...new Set(r.hits.map(h => h.key))].sort()).toEqual(['action.saveNow', 'band.fact.changes'])
  expect(r.hits.every(h => h.status === 'truncated')).toBe(true)
  // Segment labels are buttons, so both cuts fail, and only those two.
  expect([...new Set(r.failures.map(f => f.key))].sort()).toEqual(['action.saveNow', 'band.fact.changes'])
  expect(r.unattributed).toEqual([])
})

test('a cut whose full text is unknown and fits several keys is unattributed, not failed', async () => {
  // Drawn straight into the picture: no text() call and no recorded label.
  const job = sceneJob('probe-raw-cut', 300, () => {
    const s = new Scene(300, 40, palette('dark'), false)
    ;(s as any).parts.push(`<text x="8" y="20" font-size="12">${t('action.saveNow').slice(0, 3)}\u2026</text>`)
    return s
  })
  const r = await runFit({ locales: ['en-XA'], only: () => false, extra: [job] })
  expect(r.failures).toEqual([])
  expect(r.unattributed.length).toBe(1)
})

test('pseudo languages format numbers with their own Intl data, qps as the script it imitates', async () => {
  const got: Record<string, string> = {}
  for (const tag of PSEUDO_TAGS) {
    await runFit({ locales: [tag], only: () => false, extra: [{ surface: 'probe-intl', width: 300, draw: () => { got[tag] = tokens(480_000); return [] } }] })
  }
  expect(got['qps-Hani']).toBe(new Intl.NumberFormat('ja', { notation: 'compact' }).format(480_000))
  expect(got['qps-Deva']).toBe(new Intl.NumberFormat('hi', { notation: 'compact' }).format(480_000))
  expect(got['en-XA']).toBe(new Intl.NumberFormat('en-XA', { notation: 'compact' }).format(480_000))
  expect(pseudoLocale('qps-Hani').intl).toBe('ja')
  expect(pseudoLocale('en-XA').intl).toBe(undefined)
})

test('the harness draws every key distinct: identical English never shares pseudo text', () => {
  for (const tag of PSEUDO_TAGS) {
    const owner = new Map<string, string>()
    const clash: string[] = []
    for (const [key, e] of Object.entries(distinctLocale(pseudoLocale(tag)).messages)) {
      const forms = typeof e === 'string' ? [e] : Object.entries(e as any).filter(([k]) => k !== 'plural' && k !== 'cap').flatMap(([, v]: any) => (typeof v === 'string' ? [v] : [v.full, v.short].filter(Boolean)))
      for (const f of new Set<string>(forms)) {
        if (!f.startsWith(OPEN)) continue
        if (owner.has(f) && owner.get(f) !== key) clash.push(`${tag} ${key} = ${owner.get(f)}`)
        owner.set(f, key)
      }
    }
    expect(clash).toEqual([])
  }
  // The reviewer's pairs, which collided in the checked-in pseudo files.
  const xa = distinctLocale(pseudoLocale('en-XA')).messages
  expect(xa['settings.saving.byHand']).not.toEqual(xa['onboard.sum.whenOff'])
})

test('a placeholder never stands for unmarked pseudo text, so "{from} to {to}" names no wrapped paragraph', async () => {
  // A long plain sentence: its Devanagari has the syllable for "to" many times.
  const key = Object.keys(EN).find(k => typeof (EN as any)[k] === 'string' && !(EN as any)[k].includes('{') && (EN as any)[k].length > 60 && /e/.test((EN as any)[k]))!
  const r = await runFit({ locales: ['qps-Deva'], only: () => false, extra: [sceneJob('probe:wildcard', 2000, () => {
    const s = new Scene(2000, 40, palette('dark'), false)
    s.text(0, 0, 20, (t as any)(key))
    return s
  })] })
  expect(r.hits.some(h => h.key === key)).toBe(true)
  expect(r.hits.filter(h => h.key === 'settings.sess.hopIds' || h.key === 'onboard.sum.whenAt')).toEqual([])
})

test('the harness catches buttons that overlap or run past the frame', async () => {
  // Two buttons on one row whose labels each fit their own box: the first
  // covered by the second, the second past the 300 px frame.
  const probe = (gap: number) => sceneJob('probe:buttons', 300, () => {
    const s = new Scene(300, 60, palette('dark'), false)
    const f = new PS.Frame(s, { width: 300, flash: null } as any)
    const bw = f.button('a', 20, 10, t('onboard.footer.back'), 'normal')
    f.button('b', 20 + bw + gap, 10, t('onboard.footer.next'), 'primary')
    return s
  })
  const bad = async (gap: number) => {
    const r = await runFit({ locales: ['en-XA'], only: () => false, extra: [probe(gap)] })
    return [...new Set(r.failures.map(f => `${f.key} ${f.status}`))].sort()
  }
  expect(await bad(-20)).toEqual(['onboard.footer.back overflow', 'onboard.footer.next overflow'])
  // Apart and inside the frame: nothing fails.
  expect(await bad(8)).toEqual([])
})

// One full run, shared by the checks below.
let full: FitReport | null = null
const fullRun = async () => (full ??= await runFit())

// The full run draws every view in every pseudo language; it took about
// 5 s once the Doctor samples came from buildChecks, so it gets 20 s.
test('every view draws in every pseudo language, and every band row and variant has its sample', { timeoutMs: 20_000 }, async () => {
  const r = await fullRun()
  expect(r.errors).toEqual([])
  expect(r.unsampled).toEqual([])
  expect(r.unattributed).toEqual([])
  expect(r.surfaces).toBeGreaterThan(140)
})

// Keys no view draws, with why. The list only shrinks: a key not drawn that
// is not here fails (a new key nobody draws yet, or a view that stopped
// drawing one), and a key here that is drawn now fails until it is taken out.
const NOT_DRAWN: Record<string, string[]> = {
  // Shown by the host as a toast, not in a picture.
  toast: ['band.failToast.historyCopy', 'band.failToast.notFinished', 'band.failToast.noStart', 'band.failToast.nothingHanded', 'band.failToast.notStored', 'band.failToast.couldNotFinish',
    'refresh.toast.busy', 'refresh.toast.cold', 'refresh.toast.turn', 'refresh.toast.saving', 'refresh.toast.firstFailed', 'refresh.toast.checking', 'refresh.toast.checkFailed', 'refresh.toast.noChange', 'refresh.toast.tailFailed', 'refresh.toast.compacting', 'refresh.toast.compactingSlash', 'refresh.toast.compactSkipped', 'refresh.toast.done', 'refresh.toast.doneTail', 'refresh.toast.stopped',
    'band.toast.resumed', 'band.toast.compactSkipped', 'band.toast.queued', 'band.toast.warmPaused', 'footer.toast.paused', 'footer.toast.pausedNotKept', 'footer.toast.on', 'footer.toast.onNotKept', 'footer.toast.hidden', 'footer.toast.hiddenNotKept'],
  // Drawn only before the first save (the Lyt note's title); the boards and harness show a save.
  firstSave: ['settings.lyt.noteNone'],
  // Alt text for screen readers, never drawn.
  alt: ['band.alt.art', 'band.alt.ruler', 'band.alt.buttons', 'band.alt.shadow', 'band.alt.welcome', 'usage.alt.near', 'usage.alt.soon'],
  // Native-layout text in band.tsx (the welcome and draw-failure fallbacks,
  // the terminal status), the footer (off), and model.ts's private ruler view
  // and /savepoint show replies: no pure scene draws them.
  native: ['band.welcome.title', 'band.welcome.body', 'band.welcome.setup', 'band.welcome.defaults', 'band.fail.back', 'band.fail.draw', 'band.status', 'band.status.facts',
    'band.ruler.word', 'band.ruler.l1', 'band.ruler.short', 'band.ruler.facts', 'band.preview.ruler', 'band.preview.off', 'band.preview.unknown', 'band.preview.on', 'footer.label.on', 'footer.label.off', 'footer.label.hidden'],
  // Defensive: derive() sends Unsaved with no save to Unsaved first, so the band never draws it.
  noSaveYet: ['band.unsaved.noSave'],
  // Working states show no verdict, so "a save is running" shows only in /can-compact.
  canCompact: ['band.blocker.saving'],
  // The band drops "work not saved" wherever the facts show the count, the
  // short "3 unsaved" included; it draws only with the
  // second line hidden, which no sample sets, and in /can-compact.
  dedupedByCount: ['band.blocker.unsaved'],
  // The form is never picked at the band's two widths in any pseudo language:
  // the full line 1 never fits at 820 px, so the short one shows, or the full
  // one always fits, so the short one never shows.
  form: ['band.fail.historyCopy.l1', 'band.fail.notFinished.l1', 'band.suggestFresh.noSize.l1', 'band.readyRestored.noAge.short',
    // The warm clock's short "cooled" shows only when the long form has no room;
    // "cools at" never shows: whenever a cooling time is known, the timeline draws it.
    'settings.clock.cooledShort', 'settings.clock.coolsAt',
    // Whole-sentence clock subs for states the samples do not set (cooling
    // with a fork or a model change, warm with a short keep).
    'settings.clock.sub.cooling.fork', 'settings.clock.sub.cooling.model', 'settings.clock.sub.warm.short',
    // "Change" shows only once a custom project folder is set; no sample sets one.
    'settings.saves.change'],
  // Too long for their room in every pseudo language, so a shorter form is
  // drawn instead: the ring shows its number alone, and the wide drawer's
  // All drops its count so the saves caption stays whole.
  fitFallback: ['settings.clock.noReply', 'settings.clock.minLeft', 'drawer.all.count'],
  // Native-layout text (the drawer's Settings card) and a Judge test reply:
  // no pure scene draws them.
  nativeWords: ['native.card.warm.off', 'native.card.warm.1h', 'native.card.warm.3h', 'native.card.warm.8h', 'native.card.warm.24h', 'native.card.warm.2d', 'native.card.warm.3d', 'native.card.warm.1w', 'native.card.warm.inf',
    'msg.judge.level.low', 'msg.judge.level.medium', 'msg.judge.level.high'],
  // Settings hover tips: the host shows them over the dock, no scene draws them.
  // One matches drawn text by its pseudo form and counts as drawn:
  // settings.tip.set ("{what}: {value}"). settings.tip.save no longer
  // borrows the band's usage.tip.save: the harness draws each key distinct.
  settingsTips: Object.keys(EN).filter(k => k.startsWith('settings.tip.') && k !== 'settings.tip.set'),
  // Dock toasts and command replies (pane.tsx), and the dock's alt text.
  settingsToasts: [...Object.keys(EN).filter(k => k.startsWith('settings.say.') && k !== 'settings.say.desktopOnly' && k !== 'settings.say.drawFailed'), 'settings.alt'],
  // Native Text in place of the dock (terminal, or a refused click layer).
  settingsNative: ['settings.say.desktopOnly', 'settings.say.drawFailed',
    // The native key Input over the Jev key card (placeholder, submit label,
    // the terminal's instruction) and the dock picture's alt texts.
    'settings.alt.export', 'settings.alt.settle'],
  // Three long hints have no card of their own (Continue and Saving say it in
  // cards); the Language hint feeds the Undo toast through menu.tsx (slice 2c).
  settingsUnused: ['settings.hint.hopContinue', 'settings.hint.usagePrompt', 'settings.lang.hint'],
  // History states with no sample yet: the empty all-projects and custom
  // scopes, saves in Global, the project scope with its own folder (Default),
  // tag paging (Top), the narrow filter row (Clear) and save rows that carry
  // a session id. To be sampled; listed so they are not forgotten.
  settingsUnsampled: ['settings.saves.none.all', 'settings.saves.none.custom', 'settings.saves.some.global', 'settings.saves.default', 'settings.saves.top', 'settings.saves.clear', 'settings.saves.dayRestSess'],
  // The wide welcome (hero beside six feature tiles): with pseudo lengths its
  // two buttons alone pass the hero's 240 px cap (HERO_MAX), so every pseudo
  // language gets the narrow welcome at any band width. A real language
  // about a third longer than English will too: a design call.
  // Slice 2c. Option names and hints from segOf: the dock and onboarding draw
  // their own settings.* and onboard.* names; these feed menu.tsx's toasts
  // and its native fallback rows, which no scene draws.
  // Listed one by one, so a new option key nobody draws fails here.
  optNames: ['opt.bankMode.label', 'opt.bankMode.hint', 'opt.savesPerPage.label', 'opt.savesPerPage.hint', 'opt.autoBankAt.label', 'opt.autoBankAt.hint', 'opt.saveModel.label', 'opt.saveModel.hint',
    'opt.keepWarm.label', 'opt.keepWarm.hint', 'opt.continueBy.label', 'opt.continueBy.hint', 'opt.continueBy.clear', 'opt.continueBy.compact', 'opt.hopContinue.label', 'opt.hopContinue.hint', 'opt.hopContinue.auto', 'opt.hopContinue.wait',
    'opt.compactModel.label', 'opt.compactModel.hint', 'opt.effortMode.label', 'opt.effortMode.hint', 'opt.routeMode.label', 'opt.routeMode.hint', 'opt.judge.label', 'opt.judge.hint', 'opt.usagePrompt.label', 'opt.usagePrompt.hint',
    'opt.motion.label', 'opt.motion.hint', 'opt.bandDetail.label', 'opt.bandDetail.hint', 'opt.bandVerdict.label', 'opt.bandVerdict.hint', 'opt.bandUncommitted.label', 'opt.bandUncommitted.hint', 'opt.bandArt.label', 'opt.bandArt.hint',
    'opt.appearance.label', 'opt.appearance.hint', 'opt.appearance.dark', 'opt.appearance.light'],
  // Drawer hover tips are measured on the band's text line (band:drawer-tips).
  // Save now's live hint parts join its tip only with a live save line
  // (drawerTip saveHint), which the band samples do not set.
  drawerTips: ['drawer.tip.saveWith.writes', 'drawer.tip.saveWith.warm', 'drawer.tip.saveWith.by'],
  // Flash labels: drawn in place only after a press. The armed drawer draws
  // drawer.armed, not its flash; two flashes are sampled (saving, couldNotOpen).
  // Listed one by one, so a new flash nobody draws fails here.
  flashes: ['flash.switching', 'flash.notAvailable', 'flash.couldNotSave', 'flash.openedFolder', 'flash.openedPage', 'flash.openedSave', 'flash.openedFile', 'flash.openedSession', 'flash.notOpened', 'flash.opening', 'flash.couldNotRemove', 'flash.copied', 'flash.notCopied', 'flash.couldNotCopy',
    'flash.saveFirst', 'flash.agents', 'flash.typeFirst', 'flash.kept', 'flash.typeNote', 'flash.inPrompt', 'flash.noPrompt', 'flash.saved', 'flash.savedAt', 'flash.pressBringBack', 'flash.broughtBack', 'flash.notBroughtBack', 'flash.sent', 'flash.notSent'],
  // Settle footer messages after a press (menu.tsx settle.flash), and the
  // export footer, which menu.tsx exportViewOf builds (the samples pass a foot).
  drawerAfterPress: ['drawer.settle.flash.example', 'drawer.settle.flash.asked', 'drawer.settle.flash.noPrompt', 'drawer.settle.flash.words', 'drawer.settle.flash.recording', 'drawer.settle.flash.notRecordedUnreadable', 'drawer.settle.flash.notRecordedUnwritten', 'drawer.settle.flash.recorded', 'drawer.export.pagesN', 'drawer.export.privateN'],
  // Save now's "writes" hint shows only in its tip.
  drawerActHints: ['drawer.saveHint.writes'],
  // One whole sentence per option or part; the samples draw keep warm at 3 h
  // and 1 day, and hide notes and where. The Undo after a removed note and
  // the preview's Now line need a press or a save with a Now line.
  drawerVariants: ['drawer.kept.upTo.1h', 'drawer.kept.upTo.8h', 'drawer.kept.upTo.other', 'drawer.undo.removed', 'drawer.export.now', 'drawer.export.hidden.summary', 'drawer.export.hidden.next', 'drawer.export.hidden.decisions', 'drawer.export.hidden.facts'],
  // The cache line (cacheLine) is read by no scene; the samples' saves are
  // minutes old, so "just now" is not drawn. "Settle 3 conflicts" and its
  // short form do not fit beside Share and All in the pseudo languages at
  // 900 px, so the bare count shows (English fits: menu-scenes tests).
  drawerUnsampled: ['drawer.settleN', 'drawer.cache.cold', 'drawer.cache.left', 'drawer.when.now'],
  // views.ts session chips and the long-run line: the Session tab samples draw
  // this session and new session only; the long-run line goes to the band.
  // The timeline samples' hops carry no kind, so the hop labels are not drawn.
  viewsUnsampled: ['views.hopLabel.clear', 'views.hopLabel.new', 'views.hopLabel.restore', 'views.kind.clear', 'views.kind.restored', 'views.kind.first', 'views.longRun', 'views.n.sessions', 'views.n.hops', 'views.n.saves'],
  wideWelcome: ['onboard.welcome.version', 'onboard.welcome.lede', 'onboard.feat.save.hint', 'onboard.feat.restore.hint', 'onboard.feat.warm.hint', 'onboard.feat.judge.hint', 'onboard.feat.timeline.hint', 'onboard.feat.notes.hint'],
  // Doctor: the toast after a run (doctorDoneText) and after a fix (runFix); toasts, not drawn.
  // Listed one by one, so a new key nobody draws fails here.
  doctorToasts: [
    'doctor.done', 'doctor.fixed.saving', 'doctor.fixed.noRead', 'doctor.fixed.stored', 'doctor.fixed.noStore', 'doctor.fixed.trashed', 'doctor.fixed.partly.oneMoved', 'doctor.fixed.partly.manyMoved',
  ],
  // /can-compact's reply (msg.can.*): a command reply in the chat, no scene draws it.
  // Listed one by one, so a new key nobody draws fails here.
  canCompactReply: [
    'msg.can.safe', 'msg.can.notYet', 'msg.can.row.save', 'msg.can.row.turn', 'msg.can.row.repos', 'msg.can.row.context', 'msg.can.row.reprime', 'msg.can.idle', 'msg.can.running', 'msg.can.noRepos',
    'msg.can.clean', 'msg.can.unchecked.one', 'msg.can.unchecked.many', 'msg.can.uncheckedDirty.oneRepo', 'msg.can.uncheckedDirty.repos', 'msg.can.dirty.oneRepo', 'msg.can.dirty.repos', 'msg.can.unknown',
    'msg.can.mark.ok', 'msg.can.mark.no', 'msg.can.bank.pending', 'msg.can.bank.pendingUnsaved', 'msg.can.bank.none', 'msg.can.bank.saved', 'msg.can.bank.unsaved', 'msg.can.share', 'msg.can.off', 'msg.can.reprime',
  ],
  // Settle choice and export part hover tips: the host shows them on hover, and the drawer-tips sample hovers neither card.
  // Listed one by one, so a new key nobody draws fails here.
  partTips: [
    'msg.settle.newer.tip', 'msg.settle.older.tip', 'msg.settle.split.tip', 'msg.settle.reword.tip', 'msg.export.summary.tip', 'msg.export.next.tip', 'msg.export.decisions.tip',
    'msg.export.notes.tip', 'msg.export.facts.tip', 'msg.export.where.tip',
  ],
  // exportSummary and its parts: the native export rows and the /save-export reply; the drawn export card words its own footer (drawer.export.*).
  // Listed one by one, so a new key nobody draws fails here.
  exportSummary: [
    'msg.export.summaryLine', 'msg.export.pages', 'msg.export.priv.hidden', 'msg.export.priv.included', 'msg.export.priv.none',
  ],
  // Toasts, command replies and refusal reasons from save, folders, handoff, settle, export, effort (Jev key and failures), judge, warm, ledger and vault: shown by the host, never in a picture.
  // Listed one by one, so a new key nobody draws fails here.
  msgReplies: [
    'msg.save.queued', 'msg.save.running', 'msg.save.startCold', 'msg.save.startShort', 'msg.save.startFork', 'msg.save.autoPaused', 'msg.save.draftNotEmptied', 'msg.save.noAutoCompact',
    'msg.save.how.conversation', 'msg.save.how.haiku', 'msg.save.how.sonnet', 'msg.save.how.chat', 'msg.save.toast', 'msg.save.toastCarried', 'msg.open.browserFailed', 'msg.open.pathFailed', 'msg.warm.waits', 'msg.warm.cooled', 'msg.warm.kept',
    'msg.warm.lapsed', 'msg.warm.failed', 'msg.folder.needFull', 'msg.folder.noSession', 'msg.folder.notStored', 'msg.folder.noProject', 'msg.folder.failedCheck', 'msg.folder.adopted',
    'msg.folder.p.empty', 'msg.folder.p.notFull', 'msg.folder.p.notLocal', 'msg.folder.p.isFile', 'msg.folder.c.fail', 'msg.folder.c.fullPath', 'msg.folder.c.isLink', 'msg.folder.c.isFile',
    'msg.folder.c.exists', 'msg.folder.c.noParent', 'msg.folder.c.noParentAt', 'msg.folder.c.parentLink', 'msg.folder.c.new', 'msg.folder.c.chainLink', 'msg.folder.c.inRepo', 'msg.folder.c.noWrite',
    'msg.folder.row.session', 'msg.folder.row.custom', 'msg.folder.row.project', 'msg.folder.row.projectCustom', 'msg.folder.row.global', 'msg.handoff.saveFirst', 'msg.handoff.missing',
    'msg.handoff.changed', 'msg.handoff.copied', 'msg.handoff.copyFailed', 'msg.handoff.copyFailedToast', 'msg.handoff.noSkills', 'msg.handoff.skillsHead', 'msg.settle.usage', 'msg.settle.needWords',
    'msg.settle.badStart', 'msg.export.noSave', 'msg.export.badName', 'msg.export.isSave', 'msg.export.exists', 'msg.export.failed', 'msg.export.replaced', 'msg.export.saved',
    'msg.judge.jevWorks', 'msg.judge.haikuWorks', 'msg.judge.haikuFailed', 'msg.jev.noKey', 'msg.judge.jevFailed.timeout', 'msg.judge.jevFailed.unreachable',
    'msg.judge.jevFailed.noKey', 'msg.judge.jevFailed.unsure', 'msg.judge.jevFailed.unusable', 'msg.judge.jevFailed.rejected', 'msg.judge.jevFailed.account', 'msg.judge.jevFailed.rateLimited', 'msg.judge.jevFailed.other',
  ],
  // Slash-command replies and toasts (register.tsx, hop.ts, session-view.ts): shown by the host, never in a picture.
  // Listed one by one, so a new key nobody draws fails here.
  cmdReplies: [
    'cmd.restored', 'cmd.compact.held', 'cmd.restore.unread', 'cmd.modelSwitch', 'cmd.resumedCold', 'cmd.compact.noHistory', 'cmd.compact.modelFailed', 'cmd.save.into', 'cmd.note.onlyYou',
    'cmd.note.yours', 'cmd.note.none', 'cmd.note.noted', 'cmd.note.notedIn', 'cmd.settings.open', 'cmd.settings.noPane', 'cmd.setup.welcome', 'cmd.setup.usage', 'cmd.setup.notOpen',
    'cmd.setup.closed', 'cmd.setup.done', 'cmd.setup.step', 'cmd.menu.bandBack', 'cmd.menu.terminal', 'cmd.menu.open', 'cmd.jev.statusSet', 'cmd.jev.envNote', 'cmd.jev.statusNone',
    'cmd.jev.notTaken', 'cmd.folder.projectDefault', 'cmd.folder.projectAt', 'cmd.folder.projectResetHint',
    'cmd.folder.projectReset', 'cmd.folder.projectSet', 'cmd.folder.sessionAt', 'cmd.folder.sessionDefault', 'cmd.folder.sessionReset', 'cmd.folder.sessionSet', 'cmd.review.sent',
    'cmd.review.notSent', 'cmd.refresh.started', 'cmd.status', 'cmd.session.unsaved', 'cmd.session.continuedHere.clear', 'cmd.session.continuedHere.new', 'cmd.session.continuedHere.restore', 'cmd.session.continuedHere.other', 'cmd.session.continuedHere.unknown', 'cmd.session.noSave', 'cmd.hop.draft',
    'cmd.hop.notSaveFolder', 'cmd.hop.noSaveAt', 'cmd.hop.tooLargeAttach', 'cmd.hop.emptySave', 'cmd.hop.tooLarge', 'cmd.hop.noStore', 'cmd.hop.agentsUnknown', 'cmd.hop.anAgent', 'cmd.hop.agentsBusy',
    'cmd.hop.saveChanged', 'cmd.hop.noHistoryClear', 'cmd.hop.clearFailed', 'cmd.hop.newOpening', 'cmd.hop.noHistoryNew', 'cmd.hop.linkRefused', 'cmd.hop.opening', 'cmd.hop.notTaken',
    'cmd.hop.tooOld', 'cmd.hop.gone', 'cmd.hop.continuing', 'cmd.hop.ready', 'cmd.hop.readyType', 'cmd.hop.busy', 'cmd.hop.compactOnWay', 'cmd.hop.compactError', 'cmd.hop.compactSkippedWhy',
    'cmd.hop.compactSkipped',
  ],
  // menu.tsx native fallback rows and their toasts: drawn only in the terminal or after a refused Client, where no scene runs.
  // Listed one by one, so a new key nobody draws fails here.
  nativeRows: [
    'native.tab.newChat', 'native.tab.warm', 'native.tab.models', 'native.scope.project', 'native.scope.all',
    'native.off', 'opt.bankMode.label', 'native.bankMode.hint', 'native.bankMode.autoCompact', 'opt.autoBankAt.label', 'native.autoBankAt.hint', 'native.opt.full', 'native.saveModel.label',
    'native.saveModel.hint', 'native.keepWarm.hint', 'native.keepWarm.1h', 'native.keepWarm.3h', 'native.keepWarm.8h', 'native.keepWarm.24h', 'native.keepWarm.inf', 'opt.compactModel.label',
    'opt.compactModel.hint', 'opt.appearance.label', 'native.appearance.hint', 'opt.appearance.dark', 'opt.appearance.light',
    'opt.motion.label', 'native.motion.hint', 'native.motion.on', 'native.motion.off', 'native.info.where', 'native.info.auto', 'native.info.whereHint', 'native.info.newChat',
    'native.info.whenAdvised', 'native.info.withJudge', 'native.info.ownCommand', 'native.info.none', 'native.info.ownCommandHint', 'native.info.whoJudges', 'native.info.whoJudgesHint',
    'native.info.effort', 'native.info.later', 'native.info.quicker', 'native.info.quickerHint', 'drawer.when.now',     'native.note.kept', 'native.note.placeholder', 'native.note.keep', 'native.note.typeCommand', 'native.done', 'native.act.compact',
    'native.act.clear', 'native.card.savesSummaryN', 'native.card.savesSummary', 'native.card.settingsSummary',
    'native.card.remind', 'native.card.auto', 'native.back.saves', 'native.back', 'native.savesMeta', 'native.saves.noneIndexed', 'native.saves.none',
    'native.newer', 'native.older', 'native.saves.inProject', 'native.cancel', 'native.about.version',     'native.about.noRelease', 'native.about.logHint', 'native.about.opensManager',
    'native.about.asksTwice', 'native.applied', 'native.settings.meta', 'native.toast.notSaved', 'native.toast.noLanguage', 'native.toast.savesUnread', 'settings.say.uninstallFallback',
    'native.toast.noRunLog', 'native.toast.onlyListed', 'native.toast.onlyLocal', 'native.toast.continueChanged', 'native.toast.noPane', 'native.settle.noSave', 'native.settle.failedUnreadable',
    'native.settle.failedUnwritten', 'native.settle.recorded',
  ],
}

test('no key is left undrawn without a reason, and the list only shrinks', async () => {
  const r = await fullRun()
  const known = new Set(Object.values(NOT_DRAWN).flat())
  expect(r.keysNotDrawn.filter(k => !known.has(k))).toEqual([])
  expect([...known].filter(k => !r.keysNotDrawn.includes(k))).toEqual([])
})

// The guard: state words, line 1 and button labels never take an ellipsis or
// run past the frame in any pseudo language at the narrowest or a wide width.
// Other keys are report-only (node --import ./design/render/reg.mjs plugin/tests/fixtures/l10n-fit.ts).
// Cuts not fixed yet, as "<key> [<locale>] <surface> @<width>". The guard
// fails on any other cut, and on an entry here that no longer happens, so the
// list only shrinks.
//
// All are pseudo Devanagari on the narrow band (575 px): the short line 1 is
// wider than the room hooks/band-pure.ts leaves after the icon, the word and
// the buttons. Until 2026-11-25 the harness measured a wider room (it copied
// the boards' layout), which hid all but one. They need shorter short forms
// (the catalog) or more room (band-pure.ts), outside this harness. The
// Devanagari measure (svg-kit DEVANAGARI_EM, 0.53) still undercounts, so real
// Devanagari text will cut more.
const KNOWN = new Set<string>([
  'band.readyNoSize.short [qps-Deva] band:ready-no-size @575',
  'band.restored.short.minutes [qps-Deva] band:restored @575',
  'band.unsavedFirst.short [qps-Deva] band:unsaved-first @575',
  'band.savingQuiet.short [qps-Deva] band:saving-quiet @575',
  'band.savingShort.short [qps-Deva] band:saving-short @575',
  'band.checking.short [qps-Deva] band:checking @575',
  'band.compacting.short [qps-Deva] band:compacting @575',
  'band.handingOff.short [qps-Deva] band:handing-off @575',
  'band.suggestFresh.short [qps-Deva] band:suggest-fresh @575',
  'band.held.short [qps-Deva] band:held @575',
  'band.warming.noTime [qps-Deva] band:warming @575',
  'band.cooling.short [qps-Deva] band:cooling @575',
  'band.coolingNoSize.short [qps-Deva] band:cooling-no-size @575',
  'band.asleep.short [qps-Deva] band:asleep @575',
  'band.asleepNoSize.short [qps-Deva] band:asleep-no-size @575',
  'band.fail.historyCopy.short [qps-Deva] band:failed-history-copy @575',
  'band.fail.notFinished.short [qps-Deva] band:failed-not-finished @575',
  'band.fail.noStart.short [qps-Deva] band:failed-no-start @575',
  'band.fail.nothingHanded.short [qps-Deva] band:failed-nothing-handed @575',
  'band.fail.notStored.short [qps-Deva] band:failed-not-stored @575',
  'band.fail.couldNotFinish.short [qps-Deva] band:failed-could-not-finish @575',
  'band.fail.refreshFirst.short [qps-Deva] band:failed-refresh-first @575',
  'band.fail.refreshChecked.short [qps-Deva] band:failed-refresh-checked @575',
  'band.fail.compactSkipped.short [qps-Deva] band:failed-compact-skipped @575',
  'band.fail.refreshError.short [qps-Deva] band:failed-refresh-error @575',
  'band.fail.unknown.short [qps-Deva] band:failed-unknown @575',
  'band.asleep.short [qps-Deva] band:verdict-agents @575',
  'band.cooling.short [qps-Deva] band:warm-off @575',
  'band.restored.short.now [qps-Deva] band:restored-age-now @575',
  'band.fail.couldNotFinish.short [qps-Deva] band:last-good-age-now @575',
  'band.cooling.short [qps-Deva] band:saved-fact-age-now @575',
  'band.restored.short.hours [qps-Deva] band:restored-age-hours @575',
  'band.fail.couldNotFinish.short [qps-Deva] band:last-good-age-hours @575',
  'band.cooling.short [qps-Deva] band:saved-fact-age-hours @575',
  'band.restored.short.days [qps-Deva] band:restored-age-days @575',
  'band.fail.couldNotFinish.short [qps-Deva] band:last-good-age-days @575',
  'band.cooling.short [qps-Deva] band:saved-fact-age-days @575',
  'band.suggestFresh.noSize.short [qps-Deva] band:suggest-fresh-no-size @575',
  // Found when the Unsaved age samples were added (2026-11-25): the same
  // short form as menu-open, with "just now" as its age; same cause as above.
])

test('the age words are drawn: every age unit has an Unsaved sample', () => {
  const ids = bandVariants(Date.now()).map(v => v.id)
  for (const u of ['now', 'hours', 'days']) expect(ids.includes(`unsaved-age-${u}`)).toBe(true)
})

test('no mustFit key is cut or runs past the frame in a pseudo language', async () => {
  const r = await fullRun()
  const cuts = [...new Set(r.failures.map(f => `${f.key} [${f.locale}] ${f.surface} @${f.width}`))]
  expect(cuts.filter(c => !KNOWN.has(c))).toEqual([])
  expect([...KNOWN].filter(k => !cuts.includes(k))).toEqual([])
})

// Settings and onboarding (slice 2b): every cut of a dock key, as
// "<key> [<locale>] @<width>", any surface. Report-only in the harness (none
// is a mustFit key), listed here so none is hidden and the list only shrinks.
// Why, by group:
// - settings.tab.*: the narrow strip gives each page 64 px at 480 (and the
//   rail at 900 cuts the two longest qps-Deva names); the strip steps its label
//   size down to 9 px (stripLabelSize), and the names still wider than that
//   need two lines or the rail: a design call.
// - onboard.step.*, onboard.per.title: the setup rail's rows leave 94 px at
//   900; the names wrap in the narrow stepper but not in the rail yet.
// - onboard.sum.*, settings.saving.byHand: the Done tiles hold one line of
//   136 px at 480; their values need a second line or a two-row tile.
// - settings.judge.*Count, settings.saving.noReading, settings.cont.clear,
//   settings.cost.pings, settings.saves.every, settings.jev.*,
//   onboard.feat.judge.narrow: one-line slots (counts, live tile units, info
//   titles, the key line, the narrow welcome hint) that cut instead of wrapping.
// Fixed in 2b: setup card titles wrap and their pill moves under the title
// (measured, like judgeCtlW), so no card title is cut.
// Each entry: the tuple, how many surfaces it is cut on, and its worst
// status. A cut that spreads to another surface, or turns from truncated
// into overflow (past the frame), fails even when its tuple is listed.
// onboard.per.title [qps-Hani] and settings.saving.byHand [qps-Deva] were
// phantoms of identical pseudo text (onboard.step.per, onboard.sum.whenOff);
// the harness now draws every key's pseudo text distinct.
const KNOWN_DOCK = new Map<string, readonly [number, 'truncated' | 'overflow']>(([
  // The narrow stepper at 480: a name whose word is wider than its cell
  // steps down to 7.5 px, then is cut with an ellipsis rather than split
  // mid-word across two lines (fr review, 296 px).
  ['onboard.step.per [qps-Hani] @480', 15, 'truncated'],
  ['onboard.feat.judge.narrow [qps-Deva] @575', 1, 'truncated'],
  ['onboard.step.language [en-XA] @900', 1, 'truncated'],
  ['onboard.step.language [qps-Deva] @900', 15, 'truncated'],
  ['onboard.step.per [en-XA] @900', 15, 'truncated'],
  ['onboard.step.per [qps-Deva] @900', 15, 'truncated'],
  ['onboard.step.per [qps-Hani] @900', 15, 'truncated'],
  ['onboard.step.warm [en-XA] @900', 15, 'truncated'],
  ['onboard.step.warm [qps-Deva] @900', 15, 'truncated'],
  ['onboard.step.who [en-XA] @900', 15, 'truncated'],
  ['onboard.step.who [qps-Deva] @900', 15, 'truncated'],
  ['onboard.sum.perBoth [en-XA] @480', 1, 'truncated'],
  ['onboard.sum.perBoth [qps-Deva] @480', 1, 'truncated'],
  ['onboard.sum.perBoth [qps-Hani] @480', 1, 'truncated'],
  ['onboard.sum.warmMotionOff [en-XA] @480', 3, 'truncated'],
  ['onboard.sum.warmMotionOff [qps-Deva] @480', 3, 'truncated'],
  ['onboard.sum.warmMotionOff [qps-Hani] @480', 3, 'truncated'], // 3 since slice 2c: the option names in it are translated now,
  ['onboard.sum.warmMotionOn [en-XA] @480', 1, 'truncated'],
  ['onboard.sum.warmMotionOn [qps-Deva] @480', 1, 'truncated'],
  ['onboard.sum.warmMotionOn [qps-Hani] @480', 1, 'truncated'],
  ['onboard.sum.when [qps-Deva] @480', 4, 'truncated'],
  ['onboard.sum.whenAt [en-XA] @480', 3, 'truncated'],
  ['onboard.sum.whenAt [qps-Deva] @480', 3, 'truncated'], // 3 since slice 2c: the option names in it are translated now,
  ['onboard.sum.whenAt [qps-Hani] @480', 3, 'truncated'],
  // The short save mode inside it ("Auto-saves + compacts"), cut with it in the long pseudo languages.
  ['onboard.sum.mode.autoCompact [en-XA] @480', 1, 'truncated'],
  ['onboard.sum.mode.autoCompact [qps-Deva] @480', 1, 'truncated'],
  ['onboard.sum.mode.autoCompact [qps-Hani] @480', 1, 'truncated'], // since string round 2: "Auto-saves + compacts" is longer.
  ['settings.cont.clear [en-XA] @480', 1, 'truncated'],
  ['settings.cont.clear [en-XA] @900', 1, 'truncated'],
  ['settings.cont.clear [qps-Deva] @480', 1, 'truncated'],
  ['settings.cont.clear [qps-Deva] @900', 1, 'truncated'],
  ['settings.cost.pings [qps-Deva] @900', 5, 'truncated'],
  ['settings.judge.effortCount [qps-Hani] @480', 1, 'truncated'],
  ['settings.saves.every [en-XA] @900', 1, 'truncated'],
  ['settings.saves.every [qps-Deva] @900', 1, 'truncated'],
  ['settings.saving.noReading [qps-Deva] @480', 1, 'truncated'],
  ['settings.tab.continue [en-XA] @480', 53, 'truncated'],
  // The strip gained the Lyt and YounndAI marks (2026-11-27): the labelled cells are a little narrower.
  ['settings.tab.continue [qps-Deva] @480', 53, 'truncated'],
  ['settings.tab.continue [qps-Deva] @900', 53, 'truncated'],
  ['settings.tab.history [qps-Deva] @480', 53, 'truncated'],
  ['settings.tab.requests [en-XA] @480', 53, 'truncated'],
  ['settings.tab.requests [qps-Deva] @480', 53, 'truncated'],
  ['settings.tab.requests [qps-Deva] @900', 5, 'truncated'],
  // Drawer (slice 2c width round, 2026-11-25). Each needs a layout change or
  // a shorter wording per language, not this harness:
  // - drawer.auto.*: the narrow Automatic saving tile (140 px) leaves 78 px
  //   beside its switch; the short forms are still too long in the pseudo
  //   languages, so they are cut there. A wider tile or shorter short forms.
  // - drawer.paused.short: the paused tile (184 px) leaves 122 px; same.
  // - drawer.saves: the wide saves tile's caption shares 185 px with Share and
  //   All {n}; a long All leaves 12 to 39 px, so the caption is cut.
  // - opt.bankMode.*: option names inside the setup Done tile (136 px at 480),
  //   the same cause as onboard.sum.* above.
  ['drawer.auto.compact [en-XA] @560', 1, 'truncated'],
  ['drawer.auto.compact [en-XA] @730', 1, 'truncated'],
  ['drawer.auto.compact [qps-Deva] @560', 1, 'truncated'],
  ['drawer.auto.compact [qps-Deva] @730', 1, 'truncated'],
  ['drawer.auto.compact [qps-Hani] @560', 1, 'truncated'],
  ['drawer.auto.compact [qps-Hani] @730', 1, 'truncated'],
  ['drawer.auto.byHand [qps-Deva] @560', 1, 'truncated'],
  ['drawer.auto.byHand [qps-Deva] @730', 1, 'truncated'],
  ['drawer.auto.off [qps-Deva] @560', 1, 'truncated'],
  ['drawer.auto.off [qps-Deva] @730', 1, 'truncated'],
  ['drawer.auto.remind [en-XA] @560', 1, 'truncated'],
  ['drawer.auto.remind [en-XA] @730', 1, 'truncated'],
  ['drawer.auto.remind [qps-Deva] @560', 1, 'truncated'],
  ['drawer.auto.remind [qps-Deva] @730', 1, 'truncated'],
  ['drawer.auto.remind [qps-Hani] @560', 1, 'truncated'],
  ['drawer.auto.remind [qps-Hani] @730', 1, 'truncated'],
  ['drawer.paused.short [qps-Deva] @560', 1, 'truncated'],
  ['drawer.paused.short [qps-Deva] @730', 1, 'truncated'],
] as const).map(([k, n, st]) => [k, [n, st]] as const))

test('dock and drawer keys: every cut in Settings, onboarding and the drawer is known, spreads nowhere, and the list only shrinks', async () => {
  const r = await fullRun()
  const d = cutDrift(r.hits, KNOWN_DOCK, /^(settings|onboard|drawer|opt|flash|views)\./)
  expect(d.unknown).toEqual([])
  expect(d.gone).toEqual([])
  expect(d.spread).toEqual([])
})

test('the dock check sees a cut that spreads to a new surface or past the frame', () => {
  const hit = (surface: string, status: Status) => ({ key: 'settings.x', locale: 'en-XA', surface, width: 480, site: 'text' as const, slotW: 10, textW: 20, status, mustFit: false })
  const known: KnownCuts = new Map([['settings.x [en-XA] @480', [1, 'truncated']]])
  expect(cutDrift([hit('a', 'truncated'), hit('a', 'truncated')], known, /^settings\./)).toEqual({ unknown: [], gone: [], spread: [] })
  expect(cutDrift([hit('a', 'truncated'), hit('b', 'truncated')], known, /^settings\./).spread).toEqual(['settings.x [en-XA] @480: 2 surfaces, truncated'])
  expect(cutDrift([hit('a', 'overflow')], known, /^settings\./).spread).toEqual(['settings.x [en-XA] @480: 1 surfaces, overflow'])
  expect(cutDrift([], known, /^settings\./).gone).toEqual(['settings.x [en-XA] @480'])
})

test('drawer buttons and confirmations are mustFit keys', () => {

  for (const k of ['flash.saved', 'flash.couldNotOpen', 'drawer.act.note', 'drawer.act.clear', 'drawer.open', 'drawer.remove', 'drawer.armed', 'drawer.scope.all', 'drawer.scope.project', 'drawer.all', 'drawer.all.count', 'drawer.settleN']) expect(MUST_FIT_KEY.test(k)).toBe(true)
  expect(MUST_FIT_KEY.test('drawer.saves')).toBe(false)
})

test('drawer buttons are measured as buttons in their real slot, and a run into a neighbour is a cut', async () => {
  const r = await fullRun()
  for (const k of ['drawer.open', 'drawer.remove', 'drawer.scope.all', 'drawer.act.note', 'drawer.armed', 'drawer.all']) {
    const hs = r.hits.filter(h => h.key === k)
    expect(hs.length).toBeGreaterThan(0)
    expect(hs.every(h => h.site === 'button' && h.slotW !== null)).toBe(true)
  }
  // A slot narrower than its text, inside the frame, reads as a cut.
  const job = sceneJob('probe:slot', 400, () => {
    const s = new Scene(400, 40, palette('dark'), false)
    s.text(10, 0, 20, t('drawer.auto'), { slot: 20 })
    return s
  })
  const r2 = await runFit({ locales: ['en-XA'], only: () => false, extra: [job] })
  expect(r2.hits.some(h => h.key === 'drawer.auto' && h.status === 'truncated')).toBe(true)
})
