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

import { shortTokens } from './format'
import { EN, EN_META, type EnEntry, type Key } from './en'
import { isPlural, MAX_PROBLEMS, SLOT, validateLocale, type Entry, type LocaleFile, type Problem, type Text } from './check'
import { fold, isTraditionalChinese, resolveIn, type Candidate } from './resolve'
import { after } from './timer'

export type { Key } from './en'
export { HAS_TIMERS, TIMERS_LINE, waitAtMost } from './timer'

export const LANGUAGE_KEY = 'language'
export const LANGUAGE_SLOT = 'language@'
export const LOCALES_DIR = 'hooks/i18n/locales'
const MAX_FILE_BYTES = 1024 * 1024
const READ_MS = 3_000
export const MAX_KEPT_BYTES = 896 * 1024
const SLOT_KEEP_MS = 7 * 24 * 60 * 60 * 1000

export type LangSource = 'pick' | 'claude' | 'default' | 'missing'
export type LocaleSnapshot = { readonly tag: string; readonly pick: string; readonly source: LangSource; readonly revision: number }
export type Language = { tag: string; endonym: string }

type Loaded = { file: LocaleFile; intl: string; rules: Intl.PluralRules; nums: Intl.NumberFormat; names: string[]; fmts: Map<string, any> }
type FileReport = { name: string; tag: string | null; problems: Problem[]; more: number }

type Slots<S> = S extends `${string}{${infer P}}${infer R}` ? P | Slots<R> : never
type ValSlots<O> = { [k in keyof O]: O[k] extends string ? Slots<O[k]> : O[k] extends object ? ValSlots<O[k]> : never }[keyof O]
type EntrySlotsOf<E> = E extends string ? Slots<E> : E extends { plural: infer P extends string } ? P | Exclude<ValSlots<Omit<E, 'plural' | 'cap'>>, 'max'> : ValSlots<E>
type PluralArgOf<E> = E extends { plural: infer P extends string } ? P : never
export type SlotsOf<K extends Key> = EntrySlotsOf<(typeof EN)[K]>
export type Args<K extends Key> = { [P in SlotsOf<K>]: P extends PluralArgOf<(typeof EN)[K]> ? number : string | number }
type ArgsTuple<K extends Key> = [SlotsOf<K>] extends [never] ? [args?: Record<string, never>] : [args: Args<K>]
type IsUnion<T, U = T> = T extends unknown ? ([U] extends [T] ? false : true) : never
type Lit<K extends Key> = IsUnion<K> extends false ? K : never

export type MessageRef = { readonly key: Key; readonly args?: Readonly<Record<string, string | number>> }

const EN_MESSAGES = EN as unknown as Record<string, EnEntry>
const EN_FILE: LocaleFile = { tag: 'en', endonym: EN_META.endonym, aliases: [...EN_META.aliases], intl: 'en-GB', messages: EN as unknown as Record<string, Entry> }
const EN_LOADED = compile(EN_FILE, ownNames(EN_FILE))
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

export type PickRecord = { readonly v: 1; readonly pick: string; readonly at: number; readonly by: string; readonly seq: number }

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

const PICK_KEY = /^language@(\d{1,13})\.([a-z0-9]{1,40})\.(\d{1,12})\.([A-Za-z0-9-]+)$/
const KEY_PICK = /^[A-Za-z0-9-]+$/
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
let snap: LocaleSnapshot = { tag: 'en', pick: 'auto', source: 'default', revision: Date.now() }
let claudeLanguage: string | null = null
let primed: string | null = null
let log: (line: string) => void = () => undefined
const logged = new Set<string>()
const missing = new Map<string, Set<string>>()
let chain: Promise<unknown> = Promise.resolve()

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

let readMs = READ_MS

function within<T>($: any, p: Promise<T>, ms = readMs): Promise<T> {
  let stop: () => void = () => undefined
  const late = new Promise<never>((_, no) => (stop = after($, ms, () => no(new Error(`no answer in ${ms} ms`)))))
  return Promise.race([p, late]).finally(() => stop())
}

async function settle($: any, p: Promise<unknown>, ms: number): Promise<'ok' | 'failed' | 'late'> {
  let stop: () => void = () => undefined
  const late = new Promise<'late'>(done => (stop = after($, ms, () => done('late'))))
  try {
    return await Promise.race([p.then(() => 'ok' as const, () => 'failed' as const), late])
  } finally {
    stop()
  }
}

function queued<T>(job: () => Promise<T>, onError: () => T): Promise<T> {
  const run = chain.then(job).catch(() => onError())
  chain = run
  return run
}

export function snapshot(): LocaleSnapshot {
  return snap
}

export function langKey() {
  return `${snap.tag}#${snap.revision}`
}

export function languages(): Language[] {
  return listed
}

export function hasLanguage(tag: string) {
  return loadedTag(tag) !== null
}

function loadedTag(tag: string): string | null {
  if (registry.has(tag)) return tag
  const lower = tag.toLowerCase()
  for (const t of registry.keys()) if (t.toLowerCase() === lower) return t
  return null
}

export function resolveLang(input: unknown): string | null {
  return resolveIn(input, candidates)
}

function decide(pick: string): Omit<LocaleSnapshot, 'revision'> {
  const fromClaude = resolveLang(claudeLanguage)
  if (pick !== 'auto') {
    const tag = loadedTag(pick)
    if (tag !== null) return { tag, pick: tag, source: 'pick' }
    if (isTraditionalChinese(pick)) return { tag: resolveLang(pick) ?? 'en', pick, source: 'missing' }
    return { tag: fromClaude ?? 'en', pick, source: 'missing' }
  }
  return fromClaude ? { tag: fromClaude, pick, source: 'claude' } : { tag: 'en', pick, source: 'default' }
}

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

let WRITER = writerId()
let writes = 0
let mine: PickRecord | null = null
let seen: PickRecord | null = null
let lastAt = 0
let pickAt = 0
let isRepairDue = false
const PICK_STEP = 2

async function readPicks($: any): Promise<{ best: PickRecord | null; stale: string[]; isComplete: boolean }> {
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
  const newerThan = (r: PickRecord) => stamped.filter(s => isNewer(s.rec, r)).length
  const stale = stamped.filter(s => (s.rec.by === WRITER ? mine !== null && isNewer(mine, s.rec) : best !== null && best.at - s.rec.at >= SLOT_KEEP_MS && newerThan(s.rec) >= 2)).map(s => s.key)
  return { best, stale, isComplete }
}

function drop($: any, keys: string[]) {
  for (const k of keys) {
    try {
      Promise.resolve($.store.delete(k)).catch(() => undefined)
    } catch {}
  }
}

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
    isRepairDue = true
  } else {
    isRepairDue = true
    const landed = async () => {
      if (rec.seq !== writes || !isRepairDue) return
      if (isPick) return repair($)
      mine = rec
      isRepairDue = false
    }
    void write.then(() => void queued(landed, () => undefined), () => undefined)
  }
  return outcome
}

async function repair($: any) {
  const read = await readPicks($)
  if (!read.isComplete) return
  const base = newest([read.best, seen])
  const raw = base?.pick ?? snap.pick
  const pick = KEY_PICK.test(raw) ? raw : (loadedTag(raw.replace(/_/g, '-')) ?? 'auto')
  await send($, { v: 1, pick, at: Math.max(pickAt, base?.at ?? 0) + 1, by: WRITER, seq: ++writes }, false)
}

type Listed = { name: string; kind?: string; size?: number; isLink?: boolean }
function entryOf(x: unknown): Listed | null {
  if (typeof x === 'string') return { name: x }
  if (!x || typeof x !== 'object' || typeof (x as any).name !== 'string') return null
  const o = x as any
  return { name: o.name, kind: typeof o.kind === 'string' ? o.kind : undefined, size: typeof o.size === 'number' ? o.size : undefined, isLink: o.isLink === true }
}

async function readClaudeLanguage($: any): Promise<string | null> {
  let v: unknown
  try {
    v = await within($, Promise.resolve($.settings.read({ key: 'language' })))
  } catch {
    v = { failed: true }
  }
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
    const toRead: { ent: Listed; rep: FileReport }[] = []
    for (const ent of listedNow) {
      const rep: FileReport = { name: ent.name, tag: null, problems: [], more: 0 }
      nextReports.push(rep)
      const drop = (reason: string) => rep.problems.push({ key: null, reason, drop: true })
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
  setRegistry(next)
  reports = nextReports
  claudeLanguage = claude
  seen = stored
  missing.clear()
  logged.clear()
  for (const r of nextReports) {
    const n = r.problems.length + r.more
    if (n > 0) logOnce(`load:${r.name}:${n}:${r.problems[0]!.reason}`, `language file ${r.name}: ${n} problem${n === 1 ? '' : 's'}, first: ${r.problems[0]!.key ? `${r.problems[0]!.key}: ` : ''}${r.problems[0]!.reason}`)
  }
  const pick = !isComplete && primed !== null ? primed : stored ? stored.pick : typeof fallbackPick === 'string' && fallbackPick !== '' ? fallbackPick : 'auto'
  const s = publish(pick, true)
  await keep($)
  return s
}

export function setLanguage($: any, pick: string): Promise<boolean> {
  return queued(async () => {
    const tag = typeof pick !== 'string' ? null : pick === 'auto' ? 'auto' : loadedTag(pick)
    if (tag === null) return false
    const [claude, { best, isComplete }] = await Promise.all([tag === 'auto' ? readClaudeLanguage($) : claudeLanguage, readPicks($)])
    if (!isComplete) return false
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

export function languageReport() {
  return {
    ...snap,
    claudeLanguage,
    isRepairDue,
    files: reports.map(r => ({ name: r.name, tag: r.tag, problems: r.problems.slice(), more: r.more })),
    missing: Object.fromEntries([...missing].map(([tag, keys]) => [tag, [...keys]])),
  }
}

function pickText(x: Text, isShort: boolean) {
  return typeof x === 'string' ? x : isShort ? (x.short ?? x.full) : x.full
}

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
  const branch = (n === 0 && e.zero !== undefined ? e.zero : Number.isFinite(n) ? (e as any)[l.rules.select(n)] : undefined) ?? e.other
  if (branch === undefined) throw new Error('no branch')
  return fill(pickText(branch as Text, isShort), args, l)
}

function noteMissing(tag: string, key: string) {
  let keys = missing.get(tag)
  if (!keys) missing.set(tag, (keys = new Set()))
  keys.add(key)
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

export function t<K extends Key>(key: K & Lit<K>, ...a: ArgsTuple<K>): string {
  return render(key, a[0] as any, false)
}

export function ts<K extends Key>(key: K & Lit<K>, ...a: ArgsTuple<K>): string {
  return render(key, a[0] as any, true)
}

export function ref<K extends Key>(key: K & Lit<K>, ...a: ArgsTuple<K>): MessageRef {
  return a[0] === undefined ? { key } : { key, args: a[0] as any }
}

export function tr(r: MessageRef, isShort = false): string {
  return render(r.key, r.args, isShort)
}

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

export function tokens(n: number) {
  const l = active
  if (l === EN_LOADED) return shortTokens(n)
  const f = cached(l, 'compact', intl => new Intl.NumberFormat(intl, { notation: 'compact' }))
  if (!f) return shortTokens(n)
  const out = f.format(n)
  if (n < 1000 || /[^\d\s.,'\u00a0\u202f]/u.test(out)) return out
  if (n < 10_000 && cached(l, 'myriad', () => /[^\d\s.,'\u00a0\u202f]/u.test(f.format(10_000)))) return out
  if (n < 999_500) return `${l.nums.format(Math.round(n / 1000))}k`
  return f.format(Math.round(n / 100_000) * 100_000)
}

export function decimal(n: number, digits: number) {
  const l = active
  if (l === EN_LOADED) return n.toFixed(digits)
  const f = cached(l, `decimal:${digits}`, intl => new Intl.NumberFormat(intl, { minimumFractionDigits: digits, maximumFractionDigits: digits }))
  return f ? f.format(n) : n.toFixed(digits)
}

export function percent(points: number, digits = 0) {
  const l = active
  const en = digits > 0 ? `${points.toFixed(digits)}%` : `${Math.round(points)}%`
  if (l === EN_LOADED) return en
  const f = cached(l, `percent:${digits}`, intl => new Intl.NumberFormat(intl, { style: 'percent', minimumFractionDigits: digits, maximumFractionDigits: digits }))
  if (!f) return en
  const out = f.format(points / 100)
  return /^fr\b/i.test(l.intl) ? out.replace(/ %/gu, ' %') : out
}

const TWO_DIGIT_HOUR = /^es(?![a-z])/i

export function clock(ms: number) {
  const l = active
  const f = l === EN_LOADED ? cached(l, 'clock', () => new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })) : cached(l, 'clock', intl => new Intl.DateTimeFormat(intl, TWO_DIGIT_HOUR.test(intl) ? { hour: '2-digit', minute: '2-digit' } : { timeStyle: 'short' }))
  if (f && l !== EN_LOADED && TWO_DIGIT_HOUR.test(l.intl)) {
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

export function list(items: string[], type: 'conjunction' | 'disjunction' = 'conjunction') {
  const f = cached(active, `list:${type}`, intl => new Intl.ListFormat(intl, { type, style: 'long' }))
  return f ? f.format(items) : items.join(', ')
}

export function duration(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000))
  if (s < 60) return t('dur.seconds', { n: s })
  const m = Math.floor(s / 60)
  if (m < 60) return t('dur.minutes', { n: m })
  return t('dur.hours', { h: Math.floor(m / 60), mm: String(m % 60).padStart(2, '0') })
}

export function setI18nWaitsForTest(w: { readMs?: number } = {}) {
  readMs = w.readMs ?? READ_MS
}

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
