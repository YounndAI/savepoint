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

// savepoint's languages: English compiled in, every other language one JSON
// file in hooks/i18n/locales/<tag>.json, found at session start. Each pick
// is kept in the store under a key of its own that names its stamp and
// never changes, so a module reload or another window keeps it, the newest
// wins, and no late write or delete can take it away. Read files and
// settings outside render; t() only reads what is loaded.
//
// Import from './i18n/index' (one specifier everywhere, so a search finds
// every user). Tables of text keyed by an id hold a MessageRef, never a
// rendered string: `const LABEL: Record<Id, MessageRef> = { save: ref('action.saveNow') }`,
// then `tr(LABEL[id])` where it is drawn, so a language switch shows at once.
// Never name a local `t`, `ts`, `ref` or `tr` in a file that imports them:
// the shadowed call is not this module's, and the key scan cannot tell.

import { shortTokens } from './format'
import { EN, EN_META, type EnEntry, type Key } from './en'
import { isPlural, MAX_PROBLEMS, SLOT, validateLocale, type Entry, type LocaleFile, type Problem, type Text } from './check'
import { fold, isTraditionalChinese, resolveIn, type Candidate } from './resolve'
import { after } from './timer'

export type { Key } from './en'
export { HAS_TIMERS, TIMERS_LINE, waitAtMost } from './timer'

// The pick as savepoint stored it before stamped picks: a plain string.
// Still read (as the oldest pick), never written.
export const LANGUAGE_KEY = 'language'
// Every pick is written once, under its own key: LANGUAGE_SLOT + stamp and
// pick ("language@<at>.<writer>.<seq>.<tag>"), and never changed. The newest
// key is the pick, found from the key list alone however many there are. A
// key is removed only when a newer one exists, so no delete, late or not,
// can take away the newest pick. A key LANGUAGE_SLOT + writer id (no dots)
// is an earlier build's per-window slot: read, never written or removed.
export const LANGUAGE_SLOT = 'language@'
export const LOCALES_DIR = 'hooks/i18n/locales'
// A language file larger than this, in UTF-8 bytes, is skipped (the biggest
// real one is far smaller).
const MAX_FILE_BYTES = 1024 * 1024
// Each host read or write during a load or a switch gives up after this
// long, so the queue never waits on a call that does not answer.
const READ_MS = 3_000
// The shown language's messages kept across a module reload stay under this,
// in UTF-8 bytes. Sized from the catalog: the Devanagari pseudo file (longer
// than real Devanagari text) is about 252 bytes a key at 1,580 keys; 1,700 keys (the
// projection with every slice) with half again for headroom (about 627 KiB)
// fit, as does twice today's file, and a test holds it. It stays under the
// largest file the loader reads (1 MiB).
export const MAX_KEPT_BYTES = 896 * 1024
// A stored pick this much older than the newest is removed, so the picks of
// windows long closed do not pile up.
const SLOT_KEEP_MS = 7 * 24 * 60 * 60 * 1000

// pick: what the person chose ('auto' or a tag). source: why tag is shown.
export type LangSource = 'pick' | 'claude' | 'default' | 'missing'
export type LocaleSnapshot = { readonly tag: string; readonly pick: string; readonly source: LangSource; readonly revision: number }
export type Language = { tag: string; endonym: string }

type Loaded = { file: LocaleFile; intl: string; rules: Intl.PluralRules; nums: Intl.NumberFormat; names: string[]; fmts: Map<string, any> }
type FileReport = { name: string; tag: string | null; problems: Problem[]; more: number }

// ---- types for keys and their placeholders --------------------------------

// Mirrors SLOT in check.ts: a test checks every {…} in English is an identifier.
type Slots<S> = S extends `${string}{${infer P}}${infer R}` ? P | Slots<R> : never
type ValSlots<O> = { [k in keyof O]: O[k] extends string ? Slots<O[k]> : O[k] extends object ? ValSlots<O[k]> : never }[keyof O]
type EntrySlotsOf<E> = E extends string ? Slots<E> : E extends { plural: infer P extends string } ? P | Exclude<ValSlots<Omit<E, 'plural' | 'cap'>>, 'max'> : ValSlots<E>
type PluralArgOf<E> = E extends { plural: infer P extends string } ? P : never
export type SlotsOf<K extends Key> = EntrySlotsOf<(typeof EN)[K]>
// The count of a plural is a number; other placeholders take text or a number.
export type Args<K extends Key> = { [P in SlotsOf<K>]: P extends PluralArgOf<(typeof EN)[K]> ? number : string | number }
type ArgsTuple<K extends Key> = [SlotsOf<K>] extends [never] ? [args?: Record<string, never>] : [args: Args<K>]
// One literal key per call: a union (a key held in a variable typed Key) is
// refused, so every use can be found by searching for the key.
type IsUnion<T, U = T> = T extends unknown ? ([U] extends [T] ? false : true) : never
type Lit<K extends Key> = IsUnion<K> extends false ? K : never

export type MessageRef = { readonly key: Key; readonly args?: Readonly<Record<string, string | number>> }

// ---- state ----------------------------------------------------------------

const EN_MESSAGES = EN as unknown as Record<string, EnEntry>
const EN_FILE: LocaleFile = { tag: 'en', endonym: EN_META.endonym, aliases: [...EN_META.aliases], intl: 'en-GB', messages: EN as unknown as Record<string, Entry> }
const EN_LOADED = compile(EN_FILE, ownNames(EN_FILE))
// UTF-8 length, without TextEncoder (the mod runtime does not promise it).
export function utf8Bytes(s: string) {
  let n = 0
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    if (c < 0x80) n += 1
    else if (c < 0x800) n += 2
    else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length && (s.charCodeAt(i + 1) & 0xfc00) === 0xdc00) {
      n += 4
      i++
    } else n += 3
  }
  return n
}

function ownNames(f: LocaleFile) {
  return [...new Set([f.tag, f.endonym, ...f.aliases].map(fold).filter(Boolean))]
}

function compile(file: LocaleFile, names: string[]): Loaded {
  const intl = file.intl ?? file.tag
  try {
    return { file, intl, rules: new Intl.PluralRules(intl), nums: new Intl.NumberFormat(intl), names, fmts: new Map() }
  } catch {
    return { file, intl: 'en-GB', rules: new Intl.PluralRules('en'), nums: new Intl.NumberFormat('en-GB'), names, fmts: new Map() }
  }
}

// One stored pick: what was chosen, when, by which module instance, and its
// count in that instance. The newest stamp wins.
export type PickRecord = { readonly v: 1; readonly pick: string; readonly at: number; readonly by: string; readonly seq: number }

// This module instance's writer id: a reload or another window has its own.
function writerId() {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`
}

function isNewer(a: PickRecord, b: PickRecord) {
  if (a.at !== b.at) return a.at > b.at
  if (a.by !== b.by) return a.by > b.by
  return a.seq > b.seq
}

function newest(list: (PickRecord | null)[]): PickRecord | null {
  let best: PickRecord | null = null
  for (const r of list) if (r && (!best || isNewer(r, best))) best = r
  return best
}

// The key a record is stored under, and the record a key names.
const PICK_KEY = /^language@(\d{1,13})\.([a-z0-9]{1,40})\.(\d{1,12})\.([A-Za-z0-9-]+)$/
// A pick as it may stand in a key name.
const KEY_PICK = /^[A-Za-z0-9-]+$/
// Stamps stay far below 2^53, so a stamp plus a step is always a new number
// (year 2286; Date.now() is about 1.8e12). A larger stamp is not a pick.
const MAX_AT = 9_999_999_999_999
const isStamp = (n: unknown): n is number => Number.isSafeInteger(n) && (n as number) >= 0 && (n as number) <= MAX_AT
export function pickKey(r: PickRecord) {
  return `${LANGUAGE_SLOT}${r.at}.${r.by}.${r.seq}.${r.pick}`
}
function keyRecord(k: string): PickRecord | null {
  const m = PICK_KEY.exec(k)
  if (!m || !isStamp(Number(m[1]))) return null
  return { v: 1, at: Number(m[1]), by: m[2]!, seq: Number(m[3]), pick: m[4]! }
}

// A stored value as a record; the old plain string counts as the oldest pick.
function recordOf(x: unknown): PickRecord | null {
  if (typeof x === 'string') return x === '' ? null : { v: 1, pick: x, at: 0, by: '', seq: 0 }
  if (!x || typeof x !== 'object') return null
  const o = x as any
  if (o.v !== 1 || typeof o.pick !== 'string' || o.pick === '' || !isStamp(o.at) || typeof o.by !== 'string' || !Number.isSafeInteger(o.seq)) return null
  return { v: 1, pick: o.pick, at: o.at, by: o.by, seq: o.seq }
}

export type LanguageRequest = 'pending' | 'refused'

let registry = new Map<string, Loaded>([['en', EN_LOADED]])
let candidates: Candidate[] = [{ tag: 'en', names: EN_LOADED.names }]
let active: Loaded = EN_LOADED
let listed: Language[] = [{ tag: 'en', endonym: EN_FILE.endonym }]
let reports: FileReport[] = []
// Starts at the load time, so a cache kept across a module reload never
// matches a revision from before it.
let snap: LocaleSnapshot = { tag: 'en', pick: 'auto', source: 'default', revision: Date.now() }
let claudeLanguage: string | null = null
// The pick primeLanguage put back from before a module reload (null: none).
let primed: string | null = null
let log: (line: string) => void = () => undefined
const logged = new Set<string>()
const missing = new Map<string, Set<string>>()
let chain: Promise<unknown> = Promise.resolve()



// Paths and long noise out of a log line: the run log is kept on disk.
function bare(err: unknown) {
  return String((err as any)?.message ?? err ?? 'unknown')
    .replace(/(?:[A-Za-z]:)?[\\/](?:[^\s'"\\/]+[\\/])+[^\s'"]*/g, '<path>')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120)
}

function logOnce(id: string, line: string) {
  if (logged.has(id)) return
  logged.add(id)
  try {
    log(line)
  } catch {}
}

// Tests only shorten the wait.
let readMs = READ_MS

// A host read with a deadline (none when the runtime has no timer at all).
function within<T>($: any, p: Promise<T>, ms = readMs): Promise<T> {
  let stop: () => void = () => undefined
  const late = new Promise<never>((_, no) => (stop = after($, ms, () => no(new Error(`no answer in ${ms} ms`)))))
  return Promise.race([p, late]).finally(() => stop())
}

// How a host promise ended within ms: answered, refused, or still open.
async function settle($: any, p: Promise<unknown>, ms: number): Promise<'ok' | 'failed' | 'late'> {
  let stop: () => void = () => undefined
  const late = new Promise<'late'>(done => (stop = after($, ms, () => done('late'))))
  try {
    return await Promise.race([p.then(() => 'ok' as const, () => 'failed' as const), late])
  } finally {
    stop()
  }
}

// Runs one load, switch or sync after the ones before it; a failure in one
// never blocks the next, and answers with what holds when it failed.
function queued<T>(job: () => Promise<T>, onError: () => T): Promise<T> {
  const run = chain.then(job).catch(() => onError())
  chain = run
  return run
}

export function snapshot(): LocaleSnapshot {
  return snap
}

// For draw caches: changes on every language change and every load.
export function langKey() {
  return `${snap.tag}#${snap.revision}`
}

export function languages(): Language[] {
  return listed
}

export function hasLanguage(tag: string) {
  return loadedTag(tag) !== null
}

// ---- Auto: mapping a name or code to a loaded language ---------------------

// The loaded tag a pick or code names, whatever its case ("pt-br" is pt-BR).
function loadedTag(tag: string): string | null {
  if (registry.has(tag)) return tag
  const lower = tag.toLowerCase()
  for (const t of registry.keys()) if (t.toLowerCase() === lower) return t
  return null
}

// Free text such as "japanese", "日本語", "ja-JP", "pt_PT.UTF-8" or "zh-TW",
// to a loaded tag, or null (Auto then shows English). Traditional Chinese
// never maps to Simplified. The rules are in resolve.ts.
export function resolveLang(input: unknown): string | null {
  return resolveIn(input, candidates)
}

function decide(pick: string): Omit<LocaleSnapshot, 'revision'> {
  const fromClaude = resolveLang(claudeLanguage)
  if (pick !== 'auto') {
    const tag = loadedTag(pick)
    if (tag !== null) return { tag, pick: tag, source: 'pick' }
    // A pick with no file acts as Auto, as the picker
    // already shows; the source still says why for Doctor. A Traditional
    // Chinese pick never shows Simplified: a Traditional file under another
    // code, else English.
    if (isTraditionalChinese(pick)) return { tag: resolveLang(pick) ?? 'en', pick, source: 'missing' }
    return { tag: fromClaude ?? 'en', pick, source: 'missing' }
  }
  return fromClaude ? { tag: fromClaude, pick, source: 'claude' } : { tag: 'en', pick, source: 'default' }
}

// isForced: files were (re)loaded, so cached text may differ even for the same tag.
function publish(pick: string, isForced = false) {
  const next = decide(pick)
  if (isForced || next.tag !== snap.tag || next.pick !== snap.pick || next.source !== snap.source) snap = { ...next, revision: snap.revision + 1 }
  active = registry.get(snap.tag) ?? EN_LOADED
  return snap
}

function setRegistry(next: Map<string, Loaded>) {
  registry = next
  candidates = [...next.values()].map(l => ({ tag: l.file.tag, names: l.names }))
  const rest = [...next.values()].map(l => l.file).filter(f => f.tag !== 'en').sort((a, b) => (a.tag < b.tag ? -1 : 1))
  listed = [EN_FILE, ...rest].map(f => ({ tag: f.tag, endonym: f.endonym }))
}

// ---- the shown language across a module reload -----------------------------

// A reload starts with empty module state; the shown language and its file
// are kept in $.state (memory, kept across a reload) so the first draw after
// it is not English while the files are read again.
// Only what drawing needs: the tag, its plural locale, the endonym for the
// picker and the messages; none when the messages are too large to keep.
type KeptFile = { tag: string; endonym: string; intl?: string; messages: Record<string, Entry> }
type Kept = { tag: string; pick: string; source: LangSource; file: KeptFile | null }

function keptFile(tag: string): KeptFile | null {
  const f = tag === 'en' ? undefined : registry.get(tag)?.file
  if (!f) return null
  let size = 0
  try {
    size = utf8Bytes(JSON.stringify(f.messages))
  } catch {
    return null
  }
  if (size > MAX_KEPT_BYTES) return null
  return { tag: f.tag, endonym: f.endonym, ...(f.intl ? { intl: f.intl } : {}), messages: f.messages }
}

async function keep($: any) {
  const value: Kept = { tag: snap.tag, pick: snap.pick, source: snap.source, file: keptFile(snap.tag) }
  try {
    await within($, Promise.resolve($.state.set({ plugin: 'savepoint', key: 'language' }, value)))
  } catch {}
}

// Session start: the language shown before a module reload, until the files
// are read again. true when one was put back. opts.log is the run-log line
// writer (set here so a missing key drawn before the load is logged);
// opts.waitMs bounds the read.
export async function primeLanguage($: any, opts: { log?: (line: string) => void; waitMs?: number } = {}): Promise<boolean> {
  if (opts.log) log = opts.log
  let kept: any
  try {
    kept = (await within($, Promise.resolve($.state.get({ plugin: 'savepoint', key: 'language' })), opts.waitMs))?.value
  } catch {
    return false
  }
  if (!kept || typeof kept !== 'object' || typeof kept.tag !== 'string' || kept.tag === 'en' || snap.tag !== 'en') return false
  const v = validateLocale(kept.file, EN_MESSAGES)
  if (!v.file || v.file.tag !== kept.tag) return false
  primed = typeof kept.pick === 'string' ? kept.pick : 'auto'
  const next = new Map(registry)
  next.set(v.file.tag, compile(v.file, ownNames(v.file)))
  setRegistry(next)
  snap = { tag: v.file.tag, pick: typeof kept.pick === 'string' ? kept.pick : 'auto', source: (['pick', 'claude', 'default', 'missing'] as const).includes(kept.source) ? kept.source : 'pick', revision: snap.revision + 1 }
  active = registry.get(snap.tag) ?? EN_LOADED
  return true
}

// ---- the pick in the store ---------------------------------------------------

let WRITER = writerId()
let writes = 0
// This instance's newest write that was answered (null: none).
let mine: PickRecord | null = null
// The record behind the shown pick.
let seen: PickRecord | null = null
// The highest stamp this instance ever sent, answered or not: each new
// write is stamped above it, so a late one never outranks a later one.
let lastAt = 0
// The highest stamp of a pick (not a repair) this instance sent.
let pickAt = 0
// A write had no answer in time, or was refused, and may still land (a host
// can store a write it reports as failed): the next tick stores the shown
// pick again, stamped above it.
let isRepairDue = false
// A pick is stamped at least PICK_STEP above every pick it has seen; a repair
// only 1 above what it read. So a pick made after another window's late write
// always outranks the repair of that write, whichever lands first.
// Known limits: a pick made before the late write was visible is ordered by
// the two clocks, so a clock running behind can still lose to a repair; and
// the repair is owed by this module instance only, so a write that lands
// after a module reload or after the window closed stays the pick.
const PICK_STEP = 2

// The newest stored pick, and the keys no reader needs any more: this
// instance's keys older than mine, and any stamped pick SLOT_KEEP_MS older
// than the newest. This instance's other keys are writes it was not told
// landed; mine stands for them, so its own late write is never taken for a
// newer pick. A host without keys() gives the old key only.
// isComplete: the key list was read; false means best may miss newer picks.
async function readPicks($: any): Promise<{ best: PickRecord | null; stale: string[]; isComplete: boolean }> {
  // A host with no keys() at all (the call throws at once) lists nothing,
  // ever: that is complete, only the old key exists there. A keys() that
  // fails, gives no answer in time or answers no list is not.
  let keys: unknown = []
  let listing: Promise<unknown> | null = null
  try {
    listing = Promise.resolve($.store.keys())
  } catch {}
  if (listing) {
    try {
      keys = await within($, listing)
    } catch {
      keys = null
    }
  }
  const isComplete = Array.isArray(keys)
  const stamped: { key: string; rec: PickRecord }[] = []
  const loose = [LANGUAGE_KEY]
  for (const k of Array.isArray(keys) ? (keys as unknown[]) : []) {
    if (typeof k !== 'string' || !k.startsWith(LANGUAGE_SLOT)) continue
    const rec = keyRecord(k)
    if (rec) stamped.push({ key: k, rec })
    else if (!k.includes('.')) loose.push(k)
  }
  const values = await Promise.all(loose.map(k => within($, Promise.resolve($.store.get(k))).then(recordOf, () => null)))
  const best = newest([...values, ...stamped.filter(s => s.rec.by !== WRITER).map(s => s.rec), mine])
  // Another window's pick goes only once two picks are newer than it and the
  // newest is a week newer: one newer write may be a late one its window was
  // told failed, so the pick before it stays while that one stands alone.
  const newerThan = (r: PickRecord) => stamped.filter(s => isNewer(s.rec, r)).length
  const stale = stamped.filter(s => (s.rec.by === WRITER ? mine !== null && isNewer(mine, s.rec) : best !== null && best.at - s.rec.at >= SLOT_KEEP_MS && newerThan(s.rec) >= 2)).map(s => s.key)
  return { best, stale, isComplete }
}

// Removes keys nothing reads any more; nothing waits for it. Safe whenever
// it lands: a key never changes, and the newest is never among them.
function drop($: any, keys: string[]) {
  for (const k of keys) {
    try {
      Promise.resolve($.store.delete(k)).catch(() => undefined)
    } catch {}
  }
}

// Writes one record under its own key. 'ok': it is this instance's pick.
// 'late': it may land later; a late pick is then repaired, a late repair
// then counts as answered.
async function send($: any, rec: PickRecord, isPick: boolean): Promise<'ok' | 'failed' | 'late'> {
  lastAt = Math.max(lastAt, rec.at)
  if (isPick) pickAt = Math.max(pickAt, rec.at)
  let write: Promise<unknown>
  try {
    write = Promise.resolve($.store.set(pickKey(rec), rec))
  } catch {
    return 'failed'
  }
  const outcome = await settle($, write, readMs)
  if (outcome === 'ok') {
    if (mine) drop($, [pickKey(mine)])
    mine = rec
    isRepairDue = false
  } else if (outcome === 'failed') {
    // The host may have stored it anyway: repair on the next tick.
    isRepairDue = true
  } else {
    isRepairDue = true
    const landed = async () => {
      // Only the newest write this instance sent may settle the repair.
      if (rec.seq !== writes || !isRepairDue) return
      if (isPick) return repair($)
      mine = rec
      isRepairDue = false
    }
    void write.then(() => void queued(landed, () => undefined), () => undefined)
  }
  return outcome
}

// A pick of this instance had no answer in time or was refused, may land,
// and other windows may take it up. Store the newest pick again (what this
// window shows after this read), stamped 1 above every pick this instance
// sent and the newest it read: above the late one, but below any pick
// another window makes after seeing either (those step PICK_STEP). A retried
// repair keeps that stamp. A pick that cannot stand in a key name (an old
// 'pt_BR') is stored as the loaded tag it names, else as Auto. Waits for a
// tick that reads the key list. Never removes anything.
async function repair($: any) {
  const read = await readPicks($)
  if (!read.isComplete) return
  const base = newest([read.best, seen])
  const raw = base?.pick ?? snap.pick
  const pick = KEY_PICK.test(raw) ? raw : (loadedTag(raw.replace(/_/g, '-')) ?? 'auto')
  await send($, { v: 1, pick, at: Math.max(pickAt, base?.at ?? 0) + 1, by: WRITER, seq: ++writes }, false)
}

// ---- loading ----------------------------------------------------------------

type Listed = { name: string; kind?: string; size?: number; isLink?: boolean }
function entryOf(x: unknown): Listed | null {
  if (typeof x === 'string') return { name: x }
  if (!x || typeof x !== 'object' || typeof (x as any).name !== 'string') return null
  const o = x as any
  return { name: o.name, kind: typeof o.kind === 'string' ? o.kind : undefined, size: typeof o.size === 'number' ? o.size : undefined, isLink: o.isLink === true }
}

// Claude Code's own language setting: free text, or null when not set.
async function readClaudeLanguage($: any): Promise<string | null> {
  let v: unknown
  try {
    v = await within($, Promise.resolve($.settings.read({ key: 'language' })))
  } catch {
    v = { failed: true }
  }
  // A host without the keyed read answers with the whole settings object.
  if (v !== undefined && v !== null && typeof v === 'object') {
    try {
      const all: any = await within($, Promise.resolve($.settings.read()))
      v = all?.language
    } catch {
      v = undefined
    }
  }
  return typeof v === 'string' && v.trim() !== '' ? v.trim() : null
}

// At session start (and after a module reload, which re-runs it): find the
// language files, check each against English, read the pick and Claude
// Code's language setting, then publish. fallbackPick is the older
// settings.language value, used until a pick is stored. Runs in the same
// queue as switches, so a late load never undoes a newer pick. A load that
// fails answers with the snapshot that holds then.
export function loadLocales($: any, opts: { fallbackPick?: string; log?: (line: string) => void } = {}): Promise<LocaleSnapshot> {
  if (opts.log) log = opts.log
  return queued(() => load($, opts.fallbackPick), () => snap)
}

async function load($: any, fallbackPick: string | undefined) {
  const nextReports: FileReport[] = []
  const found: { name: string; file: LocaleFile }[] = []
  let root = ''
  try {
    root = String($.plugin.root ?? '').replace(/[\\/]+$/, '')
  } catch {}
  if (root === '') nextReports.push({ name: LOCALES_DIR, tag: null, problems: [{ key: null, reason: 'plugin folder unknown; English only', drop: true }], more: 0 })
  else {
    const dir = `${root}/${LOCALES_DIR}`
    let entries: unknown = []
    try {
      entries = await within($, Promise.resolve($.fs.list(dir)))
    } catch (err) {
      if (!/ENOENT/.test(String((err as any)?.message ?? err))) nextReports.push({ name: LOCALES_DIR, tag: null, problems: [{ key: null, reason: `folder unreadable: ${bare(err)}`, drop: true }], more: 0 })
    }
    const listedNow = (Array.isArray(entries) ? entries : []).map(entryOf).filter((e): e is Listed => e !== null && /\.json$/i.test(e.name)).sort((a, b) => (a.name < b.name ? -1 : 1))
    // Names, kinds and sizes first; then every candidate is read at once, so
    // one slow read does not add up with the others.
    const toRead: { ent: Listed; rep: FileReport }[] = []
    for (const ent of listedNow) {
      const rep: FileReport = { name: ent.name, tag: null, problems: [], more: 0 }
      nextReports.push(rep)
      const drop = (reason: string) => rep.problems.push({ key: null, reason, drop: true })
      // Only plain files directly in the folder: no links, no paths in names,
      // no huge files. A host that lists names only gives no kind, link or
      // size, so those checks then rest on the read and its size.
      if (!/^[A-Za-z0-9-]+\.json$/i.test(ent.name)) drop('not a language file name')
      else if (ent.isLink || (ent.kind !== undefined && ent.kind !== 'file')) drop('not a plain file')
      else if (ent.size !== undefined && ent.size > MAX_FILE_BYTES) drop('too large')
      else toRead.push({ ent, rep })
    }
    const texts = await Promise.all(toRead.map(({ ent }) => within($, Promise.resolve().then(() => $.fs.read(`${dir}/${ent.name}`))).then((text: unknown) => ({ text, err: null as unknown }), (err: unknown) => ({ text: undefined as unknown, err }))))
    for (let i = 0; i < toRead.length; i++) {
      const { ent, rep } = toRead[i]!
      const drop = (reason: string) => rep.problems.push({ key: null, reason, drop: true })
      const { text, err } = texts[i]!
      if (err !== null) {
        drop(`unreadable: ${bare(err)}`)
        continue
      }
      if (typeof text !== 'string') {
        drop('unreadable')
        continue
      }
      if (utf8Bytes(text) > MAX_FILE_BYTES) {
        drop('too large')
        continue
      }
      let json: unknown
      try {
        json = JSON.parse(text.replace(/^\ufeff/, ''))
      } catch (err) {
        drop(`not valid JSON: ${bare(err)}`)
        continue
      }
      const v = validateLocale(json, EN_MESSAGES)
      rep.problems.push(...v.problems)
      rep.more = v.more
      if (!v.file) continue
      rep.tag = v.file.tag
      if (ent.name.replace(/\.json$/i, '').toLowerCase() !== v.file.tag.toLowerCase()) {
        drop(`file name should be ${v.file.tag}.json`)
        continue
      }
      const lower = v.file.tag.toLowerCase()
      if (lower === 'en' || found.some(f => f.file.tag.toLowerCase() === lower)) {
        drop(`tag ${v.file.tag} is already loaded`)
        continue
      }
      found.push({ name: ent.name, file: v.file })
    }
  }
  // Names: tags first, then endonyms, then aliases; the first owner keeps a name.
  const owner = new Map<string, string>()
  const claim = (n: string, tag: string) => {
    const k = fold(n)
    if (k === '') return true
    const o = owner.get(k)
    if (o !== undefined && o !== tag) return false
    owner.set(k, tag)
    return true
  }
  for (const n of EN_LOADED.names) owner.set(n, 'en')
  const names = new Map<string, string[]>(found.map(f => [f.file.tag, [fold(f.file.tag)]]))
  // Name problems share the file's MAX_PROBLEMS with the others.
  const note = (f: { name: string }, reason: string) => {
    const rep = nextReports.find(r => r.name === f.name)!
    if (rep.problems.length < MAX_PROBLEMS) rep.problems.push({ key: null, reason, drop: false })
    else rep.more++
  }
  for (const f of found) if (!claim(f.file.tag, f.file.tag)) note(f, `tag ${f.file.tag} is a name of ${owner.get(fold(f.file.tag))}`)
  for (const f of found) {
    if (claim(f.file.endonym, f.file.tag)) names.get(f.file.tag)!.push(fold(f.file.endonym))
    else note(f, `endonym "${f.file.endonym}" already names ${owner.get(fold(f.file.endonym))}`)
  }
  for (const f of found) {
    const kept: string[] = []
    for (const a of f.file.aliases) {
      if (claim(a, f.file.tag)) (kept.push(a), names.get(f.file.tag)!.push(fold(a)))
      else note(f, `alias "${a}" already names ${owner.get(fold(a))}`)
    }
    f.file = { ...f.file, aliases: kept }
  }
  const next = new Map<string, Loaded>([['en', EN_LOADED]])
  for (const f of found) next.set(f.file.tag, compile(f.file, [...new Set(names.get(f.file.tag)!)]))
  const [claude, { best: stored, stale, isComplete }] = await Promise.all([readClaudeLanguage($), readPicks($)])
  drop($, stale)
  // Registry, setting and shown language change together.
  setRegistry(next)
  reports = nextReports
  claudeLanguage = claude
  seen = stored
  missing.clear()
  // A load starts the run-log lines afresh: problems and missing keys are said again.
  logged.clear()
  for (const r of nextReports) {
    const n = r.problems.length + r.more
    if (n > 0) logOnce(`load:${r.name}:${n}:${r.problems[0]!.reason}`, `language file ${r.name}: ${n} problem${n === 1 ? '' : 's'}, first: ${r.problems[0]!.key ? `${r.problems[0]!.key}: ` : ''}${r.problems[0]!.reason}`)
  }
  // An unread key list may hide the newest pick: the pick kept across the
  // reload (primeLanguage) holds until a tick reads the list.
  const pick = !isComplete && primed !== null ? primed : stored ? stored.pick : typeof fallbackPick === 'string' && fallbackPick !== '' ? fallbackPick : 'auto'
  const s = publish(pick, true)
  await keep($)
  return s
}

// ---- switching --------------------------------------------------------------

// The picker's write: serialized, and the shown language changes only after
// the store has the new pick. false: refused, not stored, or no answer in
// time; nothing changed. A write with no answer may land later: repair()
// then stores the shown pick again, stamped above it.
export function setLanguage($: any, pick: string): Promise<boolean> {
  return queued(async () => {
    const tag = typeof pick !== 'string' ? null : pick === 'auto' ? 'auto' : loadedTag(pick)
    if (tag === null) return false
    const [claude, { best, isComplete }] = await Promise.all([tag === 'auto' ? readClaudeLanguage($) : claudeLanguage, readPicks($)])
    // Without the key list the stamp could fall below a pick not seen, and
    // the pick could not be found again: refused, nothing changes.
    if (!isComplete) return false
    // PICK_STEP above every pick read, above every write sent here, even if the clock stepped back.
    const rec: PickRecord = { v: 1, pick: tag, at: Math.max(Date.now(), (best?.at ?? 0) + PICK_STEP, (seen?.at ?? 0) + PICK_STEP, lastAt + 1), by: WRITER, seq: ++writes }
    if ((await send($, rec, true)) !== 'ok') return false
    seen = rec
    claudeLanguage = claude
    const before = snap.revision
    publish(tag)
    if (snap.revision !== before) await keep($)
    return true
  }, () => false)
}

// For a press: checks the pick at once and queues the switch, so the press
// hook returns well inside its budget however slow the store is. 'refused':
// no such language, nothing queued. onDone hears whether the pick was stored
// (then redraw; false: say nothing changed); it may run long after the press.
export function requestLanguage($: any, pick: string, onDone?: (isSet: boolean) => void): LanguageRequest {
  if (typeof pick !== 'string' || (pick !== 'auto' && loadedTag(pick) === null)) return 'refused'
  const tell = (isSet: boolean) => {
    try {
      onDone?.(isSet)
    } catch {}
  }
  void setLanguage($, pick).then(tell, () => tell(false))
  return 'pending'
}

// For the session tick: another window's newer pick, or a changed Claude
// Code setting (reread while the pick is Auto or names no loaded file,
// which acts as Auto). true when the shown
// language or its source changed. A stamp older than the one shown is a
// superseded write and is ignored.
export function syncLanguage($: any): Promise<boolean> {
  return queued(async () => {
    if (isRepairDue) await repair($)
    const { best: stored, stale, isComplete } = await readPicks($)
    drop($, stale)
    let pick = snap.pick
    if (isComplete && stored && (seen === null || !isNewer(seen, stored))) {
      seen = stored
      pick = stored.pick
    }
    if (pick === 'auto' || loadedTag(pick) === null) claudeLanguage = await readClaudeLanguage($)
    const before = snap.revision
    if (publish(pick).revision === before) return false
    await keep($)
    return true
  }, () => false)
}

// For Doctor: the pick, what shows and why, each file's problems, and the
// keys found missing while drawing.
export function languageReport() {
  return {
    ...snap,
    claudeLanguage,
    isRepairDue,
    files: reports.map(r => ({ name: r.name, tag: r.tag, problems: r.problems.slice(), more: r.more })),
    missing: Object.fromEntries([...missing].map(([tag, keys]) => [tag, [...keys]])),
  }
}

// ---- rendering --------------------------------------------------------------

function pickText(x: Text, isShort: boolean) {
  return typeof x === 'string' ? x : isShort ? (x.short ?? x.full) : x.full
}

// English shows numbers as before (1234, not 1,234); other languages group them.
function fill(s: string, args: Readonly<Record<string, string | number>> | undefined, l: Loaded) {
  if (args === undefined) return s
  return s.replace(SLOT, (all, name: string) => {
    const v = args[name]
    if (v === undefined) return all
    return typeof v === 'number' ? (l === EN_LOADED ? String(v) : l.nums.format(v)) : v
  })
}

function renderIn(l: Loaded, e: Entry, en: EnEntry, args: Readonly<Record<string, string | number>> | undefined, isShort: boolean): string {
  if (!isPlural(e)) return fill(pickText(e as Text, isShort), args, l)
  const cap = isPlural(en) ? en.cap : undefined
  const n = Number(args?.[e.plural])
  if (cap !== undefined && n > cap && e.over !== undefined) return fill(pickText(e.over, isShort), { ...args, max: cap }, l)
  // An exact zero form, where the file has one; else the language's rules.
  const branch = (n === 0 && e.zero !== undefined ? e.zero : Number.isFinite(n) ? (e as any)[l.rules.select(n)] : undefined) ?? e.other
  if (branch === undefined) throw new Error('no branch')
  return fill(pickText(branch as Text, isShort), args, l)
}

function noteMissing(tag: string, key: string) {
  let keys = missing.get(tag)
  if (!keys) missing.set(tag, (keys = new Set()))
  keys.add(key)
  // One line per language in the run log; Doctor counts the keys.
  logOnce(`miss:${tag}`, `language ${tag}: ${key} missing, English shown (Doctor shows how many keys are missing)`)
}

function render(key: Key, args: Readonly<Record<string, string | number>> | undefined, isShort: boolean): string {
  const en = EN_MESSAGES[key]
  if (en === undefined) return key
  const l = active
  if (l !== EN_LOADED) {
    const e = l.file.messages[key]
    if (e === undefined) noteMissing(l.file.tag, key)
    else {
      try {
        return renderIn(l, e, en, args, isShort)
      } catch {
        noteMissing(l.file.tag, key)
      }
    }
  }
  try {
    return renderIn(EN_LOADED, en as Entry, en, args, isShort)
  } catch {
    return key
  }
}

// The full form of a message in the shown language.
export function t<K extends Key>(key: K & Lit<K>, ...a: ArgsTuple<K>): string {
  return render(key, a[0] as any, false)
}

// The short form; the same language's full form when it has none.
export function ts<K extends Key>(key: K & Lit<K>, ...a: ArgsTuple<K>): string {
  return render(key, a[0] as any, true)
}

// A message kept for later (a pending flash, an Undo label): rendered when
// drawn, so a language switch in between shows the new language.
export function ref<K extends Key>(key: K & Lit<K>, ...a: ArgsTuple<K>): MessageRef {
  return a[0] === undefined ? { key } : { key, args: a[0] as any }
}

export function tr(r: MessageRef, isShort = false): string {
  return render(r.key, r.args, isShort)
}

// ---- formatters ---------------------------------------------------------------

// One Intl formatter per language and kind, made on first use.
function cached<T>(l: Loaded, id: string, make: (intl: string) => T): T | null {
  if (l.fmts.has(id)) return l.fmts.get(id)
  let f: T | null = null
  try {
    f = make(l.intl)
  } catch {
    f = null
  }
  l.fmts.set(id, f)
  return f
}

export function count(n: number) {
  const l = active
  return l === EN_LOADED ? String(n) : l.nums.format(n)
}

// Token counts: English exactly as the band always showed them ("480k",
// "1.2M"); elsewhere the language's compact form ("48万", "4.8 लाख"). Where
// a language has no short form for thousands (German, Italian: "480.000"),
// "480k" style with the language's digits.
export function tokens(n: number) {
  const l = active
  if (l === EN_LOADED) return shortTokens(n)
  const f = cached(l, 'compact', intl => new Intl.NumberFormat(intl, { notation: 'compact' }))
  if (!f) return shortTokens(n)
  const out = f.format(n)
  if (n < 1000 || /[^\d\s.,'\u00a0\u202f]/u.test(out)) return out
  // Languages that count in ten thousands (Japanese, Chinese: 1.2万) keep
  // their own digits below that, never an English k.
  if (n < 10_000 && cached(l, 'myriad', () => /[^\d\s.,'\u00a0\u202f]/u.test(f.format(10_000)))) return out
  if (n < 999_500) return `${l.nums.format(Math.round(n / 1000))}k`
  return f.format(Math.round(n / 100_000) * 100_000)
}

// A number with a fixed count of decimals: English exactly as toFixed;
// elsewhere the language's own digits and decimal mark ("1,5" in German).
export function decimal(n: number, digits: number) {
  const l = active
  if (l === EN_LOADED) return n.toFixed(digits)
  const f = cached(l, `decimal:${digits}`, intl => new Intl.NumberFormat(intl, { minimumFractionDigits: digits, maximumFractionDigits: digits }))
  return f ? f.format(n) : n.toFixed(digits)
}

// `digits` > 0 keeps that many decimals (a fractional save point, 74.5).
export function percent(points: number, digits = 0) {
  const l = active
  const en = digits > 0 ? `${points.toFixed(digits)}%` : `${Math.round(points)}%`
  if (l === EN_LOADED) return en
  const f = cached(l, `percent:${digits}`, intl => new Intl.NumberFormat(intl, { style: 'percent', minimumFractionDigits: digits, maximumFractionDigits: digits }))
  if (!f) return en
  const out = f.format(points / 100)
  // French typography wants a narrow no-break space (U+202F) before "%";
  // Intl gives a full one (U+00A0).
  return /^fr\b/i.test(l.intl) ? out.replace(/ %/gu, ' %') : out
}

// Spanish short time gives "1:05", and a sentence around it ("a las {time}")
// reads wrong before one o'clock; a two-digit hour ("01:05") fits every hour.
const TWO_DIGIT_HOUR = /^es(?![a-z])/i

// Hours and minutes: 24-hour "09:05" in English as before; elsewhere the
// language's own short time ("09:05" in French, "오전 9:05" in Korean).
export function clock(ms: number) {
  const l = active
  const f = l === EN_LOADED ? cached(l, 'clock', () => new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })) : cached(l, 'clock', intl => new Intl.DateTimeFormat(intl, TWO_DIGIT_HOUR.test(intl) ? { hour: '2-digit', minute: '2-digit' } : { timeStyle: 'short' }))
  if (f && l !== EN_LOADED && TWO_DIGIT_HOUR.test(l.intl)) {
    // Some runtimes ignore hour '2-digit' here: pad the hour part by hand.
    return f.formatToParts(ms).map(p => (p.type === 'hour' && /^\d$/.test(p.value) ? `0${p.value}` : p.value)).join('')
  }
  if (f) return f.format(ms)
  const d = new Date(ms)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export function date(ms: number, o: Intl.DateTimeFormatOptions) {
  const f = cached(active, `date:${JSON.stringify(o)}`, intl => new Intl.DateTimeFormat(intl, o))
  return f ? f.format(ms) : new Date(ms).toISOString().slice(0, 10)
}

// A list of names or facts: "a, b and c" (conjunction) or "a, b or c".
export function list(items: string[], type: 'conjunction' | 'disjunction' = 'conjunction') {
  const f = cached(active, `list:${type}`, intl => new Intl.ListFormat(intl, { type, style: 'long' }))
  return f ? f.format(items) : items.join(', ')
}

// A span of time, the way the band has always shown it in English: "45s",
// "12m", "1h05". The units are catalog keys (dur.*), so each language words
// them; no Intl.RelativeTimeFormat, which says "in 5 minutes".
export function duration(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000))
  if (s < 60) return t('dur.seconds', { n: s })
  const m = Math.floor(s / 60)
  if (m < 60) return t('dur.minutes', { n: m })
  return t('dur.hours', { h: Math.floor(m / 60), mm: String(m % 60).padStart(2, '0') })
}

// Tests only: a shorter host wait (ms), so a call that never answers is quick to test.
export function setI18nWaitsForTest(w: { readMs?: number } = {}) {
  readMs = w.readMs ?? READ_MS
}

// Tests only: back to English with no files, no pick and no Claude setting,
// as a module reload: a new writer id, so the old keys are another window's.
export function resetI18nForTest() {
  WRITER = writerId()
  mine = null
  seen = null
  lastAt = 0
  pickAt = 0
  primed = null
  isRepairDue = false
  setRegistry(new Map([['en', EN_LOADED]]))
  active = EN_LOADED
  reports = []
  claudeLanguage = null
  logged.clear()
  missing.clear()
  log = () => undefined
  chain = Promise.resolve()
  snap = { tag: 'en', pick: 'auto', source: 'default', revision: snap.revision + 1 }
}

// Tests only: play two windows in one module (the loader refuses a second
// copy of the module in a test). Puts the given window's state in place, or
// a fresh window's (a new writer id), and returns the state it replaced. A
// write still in flight finishes in whichever window is in place then.
export type WindowForTest = { readonly held: readonly unknown[] }
export function swapWindowForTest(next?: WindowForTest): WindowForTest {
  const held: unknown[] = [registry, candidates, active, listed, reports, snap, claudeLanguage, log, chain, WRITER, writes, mine, seen, lastAt, isRepairDue, new Set(logged), new Map(missing), pickAt, primed]
  if (next === undefined) resetI18nForTest()
  else {
    const h = next.held as any[]
    ;[registry, candidates, active, listed, reports, snap, claudeLanguage, log, chain, WRITER, writes, mine, seen, lastAt, isRepairDue] = h
    pickAt = h[17] as number
    primed = h[18] as string | null
    logged.clear()
    for (const x of h[15] as Set<string>) logged.add(x)
    missing.clear()
    for (const [k, v] of h[16] as Map<string, Set<string>>) missing.set(k, v)
  }
  return { held }
}
