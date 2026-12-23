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

import type { BankState } from '../types'
import { BANK_MARK, baseName, isBanked, normPath, winPath } from './core'
import { hashOf } from './ledger'
import { chatNow, getBank, isSameChat, S, setBank } from './shared'
import { t } from './i18n/index'

export const SKILL_CAP = 25
const HINT = /hand-?off|re-?prim|checkpoint|resume|bank|save/i

type Cmd = { name: string; description?: string; source?: string; plugin?: string }

export function rankHandoffSkills(list: readonly Cmd[]) {
  const score = (c: Cmd) => (/hand-?off/i.test(c.name) ? 0 : HINT.test(c.name) ? 1 : HINT.test(c.description ?? '') ? 2 : 3)
  return list
    .filter(c => c.source !== 'builtin' && c.plugin !== 'savepoint' && !['save', 'save-note', 'can-compact', 'savepoint', 'savepoint-perf'].includes(c.name))
    .filter(c => score(c) < 3)
    .sort((a, b) => score(a) - score(b) || a.name.localeCompare(b.name))
    .slice(0, SKILL_CAP)
}

export function resumePrompt(path: string) {
  return `Continue from my save: ${winPath(path)}`
}

export async function handoffSkillsText($: any) {
  const all: any[] = await $.command.list().catch(() => [])
  const top = rankHandoffSkills(all)
  if (top.length === 0) return t('msg.handoff.noSkills')
  const head = t('msg.handoff.skillsHead')
  return [head, ...top.map(c => `  /${c.name}  ${String(c.description ?? '').slice(0, 80)}`)].join('\n')
}

export type SaveRefusal = 'saveFirst' | 'missing' | 'changed'
export type Verified = { path: string; why: null; reason: null } | { path: null; why: string; reason: SaveRefusal }

export function textHash(s: string) {
  return `${s.length}:${hashOf(s)}`
}

export type TurnMark = { n: number; last: string | null; anchor?: string | null }

const OWN_COMMAND = /^<command-(?:name|message)>\/?(?:save|save-note|save-settle|save-export|can-compact|savepoint|savepoint-perf|compact)</

export function isPersonTurn(m: any) {
  if (m?.role !== 'user' || typeof m.text !== 'string') return false
  const s = m.text.trim()
  return s !== '' && !s.includes(BANK_MARK) && !/^\/[A-Za-z][\w:-]*(\s|$)/.test(s) && !OWN_COMMAND.test(s) && !s.startsWith('Continue from my save') && s !== t('cmd.hop.draft')
}

export function turnMark(msgs: unknown): TurnMark | null {
  if (!Array.isArray(msgs)) return null
  const turns = msgs.filter(isPersonTurn)
  const last = turns[turns.length - 1]
  return { n: turns.length, last: last ? textHash(String(last.text).trim()) : null }
}

export function readMark(bank: BankState) {
  return typeof bank.readTurns === 'number' ? { readTurns: bank.readTurns, readLast: bank.readLast ?? null } : { readTurns: bank.savedTurns ?? 0, readLast: bank.savedLast ?? null }
}

export function unreadTurns(msgs: readonly any[], from: number, bank: BankState): number {
  const turns = msgs.map((m, i) => ({ m, i })).filter(x => isPersonTurn(x.m))
  const { readTurns: n, readLast } = readMark(bank)
  const isLast = (x: { m: any } | undefined) => x !== undefined && readLast !== null && textHash(String(x.m.text).trim()) === readLast
  let covered = isLast(turns[n - 1]) ? n : turns.length
  while (covered > 0 && !isLast(turns[covered - 1])) covered--
  return turns.slice(covered).filter(x => x.i < from).length
}

async function lastRowId($: any): Promise<string | null> {
  const r: any = await $.session.messages({ last: 1 }).catch(() => null)
  const id = Array.isArray(r) ? r[r.length - 1]?.uuid : undefined
  return typeof id === 'string' && id !== '' ? id : null
}

export async function markOf($: any, msgs: unknown, anchor?: string | null): Promise<TurnMark | null> {
  const mark = turnMark(msgs)
  return mark === null ? null : { ...mark, anchor: anchor === undefined ? await lastRowId($) : anchor }
}

export async function readMarked($: any): Promise<{ msgs: any; mark: TurnMark | null }> {
  const anchor = await lastRowId($)
  const msgs: any = await $.session.messages().catch(() => null)
  return { msgs, mark: await markOf($, msgs, anchor) }
}

export async function currentMark($: any): Promise<TurnMark | null> {
  return (await readMarked($)).mark
}

export type StampTurns = TurnMark | null | 'now' | 'keep'

export async function stampSave($: any, path: string, opts: { onlyIfCurrent?: boolean; turns?: StampTurns; chat?: string } = {}) {
  const chat = opts.chat ?? (await chatNow($))
  const text = await $.fs.read(path).then((x: any) => String(x ?? '')).catch(() => null)
  const st: any = await $.fs.stat(path).catch(() => null)
  const turns = opts.turns === undefined ? 'now' : opts.turns
  const mark = turns === 'now' ? await currentMark($) : turns
  if (!(await isSameChat($, chat))) return
  await setBank($, b => {
    if (!chat.startsWith(`${S.chatGen}:`)) return b
    if (opts.onlyIfCurrent && (typeof b.lastReprimePath !== 'string' || normPath(b.lastReprimePath) !== normPath(path))) return b
    const fresh =
      mark === 'keep'
        ? { savedTurns: b.savedTurns ?? null, savedLast: b.savedLast ?? null, savedAnchor: b.savedAnchor ?? null }
        : { savedTurns: mark?.n ?? null, savedLast: mark?.last ?? null, savedAnchor: mark?.anchor ?? null }
    if (text === null || !st) return { ...b, lastReprimeAt: Number(st?.mtimeMs) || Date.now(), lastReprimePath: path, lastReprimeHash: null, ...fresh }
    return { ...b, lastReprimeAt: Number(st.mtimeMs) || Date.now(), lastReprimePath: path, lastReprimeHash: textHash(text), ...fresh }
  })
}

export async function saveState($: any, bank: BankState, path: string): Promise<'ok' | 'missing' | 'changed'> {
  const stat: any = await $.fs.stat(path).catch(() => null)
  if (!stat || Number(stat.size) === 0) return 'missing'
  if (typeof bank.lastReprimeHash === 'string' && bank.lastReprimeHash !== '') {
    const text = await $.fs.read(path).then((x: any) => String(x ?? '')).catch(() => null)
    if (text === null) return 'missing'
    return textHash(text) === bank.lastReprimeHash ? 'ok' : 'changed'
  }
  return typeof bank.lastReprimeAt === 'number' && Math.abs(Number(stat.mtimeMs) - bank.lastReprimeAt) <= 5_000 ? 'ok' : 'changed'
}

const AFTER_PAGE = 4096
const AFTER_PAGES_MAX = 8

export function isStaleMark(bank: BankState, now: TurnMark | null) {
  if (typeof bank.savedTurns !== 'number' || now === null) return false
  return now.n > bank.savedTurns || (now.n > 0 && now.last !== (bank.savedLast ?? null))
}

export async function isStaleSave($: any, bank: BankState) {
  if (typeof bank.savedAnchor === 'string' && bank.savedAnchor !== '') {
    let from = bank.savedAnchor
    for (let page = 0; page < AFTER_PAGES_MAX; page++) {
      const after: any = await $.session.messages({ after: from }).catch(() => null)
      if (after && typeof after === 'object' && !Array.isArray(after) && 'deny' in after) return ((await currentMark($))?.n ?? 0) > 0
      const isRanged = Array.isArray(after) && after.every((r: any) => typeof r?.uuid === 'string' && r.uuid !== bank.savedAnchor && r.uuid !== from)
      if (!isRanged) break
      if (after.some(isPersonTurn)) return true
      if (after.length < AFTER_PAGE) return false
      from = after[after.length - 1].uuid
    }
  }
  return isStaleMark(bank, await currentMark($))
}

export async function verifiedSave($: any, isLeaving = true): Promise<Verified> {
  const bank = await getBank($)
  const path = bank.lastReprimePath
  if (!isBanked(bank) || typeof path !== 'string' || typeof bank.lastReprimeAt !== 'number' || (isLeaving && (await isStaleSave($, bank)))) return { path: null, why: t('msg.handoff.saveFirst'), reason: 'saveFirst' }
  const state = await saveState($, bank, path)
  if (state === 'missing') return { path: null, why: t('msg.handoff.missing', { name: baseName(path) }), reason: 'missing' }
  if (state === 'changed') return { path: null, why: t('msg.handoff.changed', { name: baseName(path) }), reason: 'changed' }
  return { path, why: null, reason: null }
}

export type CopyResult = { outcome: 'copied'; text: string } | { outcome: 'notCopied'; reason: SaveRefusal | 'copyFailed'; text: string }

export async function handoffCopy($: any): Promise<CopyResult> {
  const v = await verifiedSave($)
  if (v.path === null) {
    $.ui.toast(v.why)
    return { outcome: 'notCopied', reason: v.reason, text: v.why }
  }
  const text = resumePrompt(v.path)
  const ok = await $.ui.copy({ text }).then((r: any) => r?.isCopied === true).catch(() => false)
  if (ok) {
    const msg = t('msg.handoff.copied')
    $.ui.toast(msg)
    return { outcome: 'copied', text: msg }
  }
  $.ui.toast(t('msg.handoff.copyFailedToast'))
  return { outcome: 'notCopied', reason: 'copyFailed', text: t('msg.handoff.copyFailed', { text }) }
}
