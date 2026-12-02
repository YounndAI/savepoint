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

import { t } from './i18n/index'
import { redactKeys } from './transcript'

const NL = String.fromCharCode(10)

export type PartId = 'summary' | 'next' | 'decisions' | 'notes' | 'facts' | 'where'
export type Part = { id: PartId; readonly label: string; readonly hint: string; heads: string[]; isPrivate: boolean; readonly tip: string }

export const PARTS: Part[] = [
  { id: 'summary', get label() { return t('msg.export.summary.label') }, get hint() { return t('msg.export.summary.hint') }, heads: ['Intent', 'State'], isPrivate: false, get tip() { return t('msg.export.summary.tip') } },
  { id: 'next', get label() { return t('msg.export.next.label') }, get hint() { return t('msg.export.next.hint') }, heads: ['Next'], isPrivate: false, get tip() { return t('msg.export.next.tip') } },
  { id: 'decisions', get label() { return t('msg.export.decisions.label') }, get hint() { return t('msg.export.decisions.hint') }, heads: ['Rulings', 'Dropped'], isPrivate: false, get tip() { return t('msg.export.decisions.tip') } },
  { id: 'notes', get label() { return t('msg.export.notes.label') }, get hint() { return t('msg.export.notes.hint') }, heads: ['Notes'], isPrivate: false, get tip() { return t('msg.export.notes.tip') } },
  { id: 'facts', get label() { return t('msg.export.facts.label') }, get hint() { return t('msg.export.facts.hint') }, heads: ['Facts'], isPrivate: true, get tip() { return t('msg.export.facts.tip') } },
  { id: 'where', get label() { return t('msg.export.where.label') }, get hint() { return t('msg.export.where.hint') }, heads: ['Where'], isPrivate: true, get tip() { return t('msg.export.where.tip') } },
]
export function hideTip() {
  return t('msg.export.hideTip')
}

export type ExportChoice = { on: Record<PartId, boolean>; isHiding: boolean }
export const startChoice = (): ExportChoice => ({ on: { summary: true, next: true, decisions: true, notes: true, facts: false, where: false }, isHiding: true })

export type Built = { text: string; parts: PartId[]; hidden: PartId[]; privateHidden: number; pages: number; lines: number }

function bodyOf(text: string) {
  const m = /^---\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/.exec(text)
  return m ? text.slice(m[0].length) : text
}

type Sec = { head: string; lines: string[] }
function sections(body: string): { title: string; now: string; secs: Sec[] } {
  let title = ''
  let now = ''
  const secs: Sec[] = []
  for (const l of body.split(/\r?\n/)) {
    const h1 = /^#\s+(.+?)\s*$/.exec(l)
    if (h1 && !title && secs.length === 0) {
      title = h1[1]!
      continue
    }
    const h = /^##\s+(.+?)\s*$/.exec(l)
    if (h) {
      secs.push({ head: h[1]!, lines: [] })
      continue
    }
    if (secs.length === 0) {
      const n = /^>\s*\*\*Now:\*\*\s*(.+)$/.exec(l)
      if (n) now = n[1]!.trim()
      continue
    }
    secs[secs.length - 1]!.lines.push(l)
  }
  return { title, now, secs }
}

const SEG = "[^\\s`\"'|)\\]>\\\\/]+"
const WORD = "[^\\s`\"'|)\\]>\\\\/@]+"
const PRE = "[^\\s`\"'|)\\]>\\\\/@.]+"
const LAST = `(?:(?:${PRE} )+?${WORD}\\.[A-Za-z0-9]{1,8}(?![\\w.@])|${SEG})`
const TAIL = `(?:${SEG}(?: ${SEG})*[\\\\/])*${LAST}?`
const WIN_PATH = new RegExp(`[A-Za-z]:[\\\\/]${TAIL}`, 'g')
const POSIX_PATH = new RegExp(`(?<![\\w.])(?:~|\\/(?:Users|home|mnt|var|opt|srv|tmp))\\/${TAIL}`, 'g')
const UNC_PATH = new RegExp(`\\\\\\\\${SEG}[\\\\/]?${TAIL}`, 'g')
const KEY_MARK = '[key not kept]'
const marks = (s: string) => s.split(KEY_MARK).length - 1

export function hidePrivate(text: string, names: readonly string[] = []): { text: string; count: number } {
  let count = 0
  const swap = (_m: string) => {
    count++
    return '[hidden]'
  }
  const keyed = redactKeys(text)
  count += Math.max(0, marks(keyed) - marks(text))
  let out = keyed
    .replace(WIN_PATH, swap)
    .replace(POSIX_PATH, swap)
    .replace(UNC_PATH, swap)
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, swap)
  for (const n of names) {
    const name = n.trim()
    if (name.length < 3) continue
    out = out.replace(new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi'), () => {
      count++
      return '[hidden name]'
    })
  }
  return { text: out, count }
}

export function buildExport(saveText: string, choice: ExportChoice, names: readonly string[] = []): Built {
  const { title, now, secs } = sections(bodyOf(saveText))
  const out: string[] = []
  if (title) out.push(`# ${title}`, '')
  const parts: PartId[] = []
  const hidden: PartId[] = []
  for (const p of PARTS) {
    if (!choice.on[p.id]) {
      hidden.push(p.id)
      continue
    }
    const got = secs.filter(s => p.heads.includes(s.head) && s.lines.some(l => l.trim() !== ''))
    if (p.id === 'summary' && now) out.push(`> **Now:** ${now}`, '')
    if (got.length === 0 && !(p.id === 'summary' && now)) continue
    parts.push(p.id)
    for (const s of got) out.push(`## ${s.head}`, ...trimBlank(s.lines), '')
  }
  let text = out.join(NL).replace(/\n{3,}/g, '\n\n').trim() + NL
  let privateHidden = 0
  if (choice.isHiding) {
    const h = hidePrivate(text, names)
    text = h.text
    privateHidden = h.count
  }
  const lines = text.split(NL).length
  return { text, parts, hidden, privateHidden, pages: Math.max(1, Math.ceil(lines / 50)), lines }
}

function trimBlank(lines: string[]) {
  let a = 0
  let b = lines.length
  while (a < b && lines[a]!.trim() === '') a++
  while (b > a && lines[b - 1]!.trim() === '') b--
  return lines.slice(a, b)
}

export function exportSummary(b: Built, choice: ExportChoice) {
  const n = PARTS.filter(p => choice.on[p.id]).length
  const priv = PARTS.some(p => p.isPrivate && choice.on[p.id])
  const pages = t('msg.export.pages', { n: b.pages })
  const privacy = priv ? (choice.isHiding ? t('msg.export.priv.hidden') : t('msg.export.priv.included')) : t('msg.export.priv.none')
  return t('msg.export.summaryLine', { n, pages, privacy })
}

export function defaultExportPath(savePath: string) {
  return savePath.replace(/\.md$/i, '') + '-share.md'
}

export function saveLabel(text: string, path: string) {
  const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? ''
  const iso = /^modified:\s*"?(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/m.exec(fm) ?? /^created:\s*"?(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/m.exec(fm)
  const title = /^#\s+(.+?)\s*$/m.exec(bodyOf(text))?.[1] ?? (path.split(/[\\/]/).pop() ?? path).replace(/\.md$/i, '')
  return iso ? `${title} (${iso[1]} ${iso[2]})` : title
}

export type ExportState = { choice: ExportChoice; savePath: string | null; latestPath: string | null; text: string | null; names: string[]; flash: string | null }
export const exporting: ExportState = { choice: startChoice(), savePath: null, latestPath: null, text: null, names: [], flash: null }

export function exportWhich() {
  const norm = (p: string | null) => (p ?? '').replace(/\\/g, '/').toLowerCase()
  if (!exporting.savePath || exporting.text === null || norm(exporting.savePath) === norm(exporting.latestPath)) return null
  return saveLabel(exporting.text, exporting.savePath)
}

export async function loadExport($: any, savePath: string | null, latestPath: string | null = savePath) {
  exporting.savePath = savePath
  exporting.latestPath = latestPath
  exporting.flash = null
  exporting.text = savePath ? await $.fs.read(savePath).then((x: any) => String(x ?? '')).catch(() => null) : null
  const home = String((await $.env.get('USERPROFILE').catch(() => undefined)) || (await $.env.get('HOME').catch(() => undefined)) || '')
  const user = home.split(/[\\/]/).filter(Boolean).pop() ?? ''
  const uname = String((await $.env.get('USERNAME').catch(() => undefined)) || (await $.env.get('USER').catch(() => undefined)) || '')
  exporting.names = [...new Set([user, uname].filter(n => n.length >= 3))]
}

export function currentExport(): Built | null {
  return exporting.text ? buildExport(exporting.text, exporting.choice, exporting.names) : null
}

async function realOf($: any, p: string) {
  const norm = (x: string) => x.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
  const st: any = await $.fs.stat(p, { resolve: true }).catch(() => null)
  if (st && typeof st.realPath === 'string' && st.realPath !== '') return norm(st.realPath)
  const cut = p.replace(/\\/g, '/').lastIndexOf('/')
  if (cut > 0) {
    const dst: any = await $.fs.stat(p.slice(0, cut), { resolve: true }).catch(() => null)
    if (dst && typeof dst.realPath === 'string' && dst.realPath !== '') return `${norm(dst.realPath)}/${norm(p.slice(cut + 1))}`
  }
  return norm(p)
}

export const REPLACE_CONFIRM_MS = 20_000
let pendingReplace: { path: string; at: number } | null = null
export function resetExportConfirmForTest() {
  pendingReplace = null
}

export type ExportReason = 'noSave' | 'badName' | 'isSave' | 'writeFailed'
export type ExportResult = { outcome: 'saved' | 'replaced' | 'confirm'; path: string; text: string } | { outcome: 'failed'; reason: ExportReason; text: string }

export async function writeExport($: any, target: string, at: number = Date.now()): Promise<ExportResult> {
  const b = currentExport()
  if (!b) return { outcome: 'failed', reason: 'noSave', text: t('msg.export.noSave') }
  const path = target.trim().replace(/^"(.*)"$/, '$1')
  if (!/\.(md|txt)$/i.test(path)) return { outcome: 'failed', reason: 'badName', text: t('msg.export.badName') }
  const real = await realOf($, path)
  if (exporting.savePath && real === (await realOf($, exporting.savePath))) return { outcome: 'failed', reason: 'isSave', text: t('msg.export.isSave') }
  const isThere = await $.fs.exists(path).catch(() => true)
  if (isThere) {
    const isConfirmed = pendingReplace !== null && pendingReplace.path === real && at - pendingReplace.at <= REPLACE_CONFIRM_MS
    if (!isConfirmed) {
      pendingReplace = { path: real, at }
      return { outcome: 'confirm', path, text: t('msg.export.exists', { path }) }
    }
  }
  pendingReplace = null
  const r = await $.fs.write(path, b.text).then(() => null).catch((e: any) => String(e?.message ?? e))
  if (r) return { outcome: 'failed', reason: 'writeFailed', text: t('msg.export.failed', { path, why: r.slice(0, 120) }) }
  return isThere ? { outcome: 'replaced', path, text: t('msg.export.replaced', { path }) } : { outcome: 'saved', path, text: t('msg.export.saved', { path }) }
}
