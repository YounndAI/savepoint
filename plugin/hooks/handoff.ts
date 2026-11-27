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

// Handoff: carry this chat into a fresh one from its save. Keep chat & copy
// verifies the save and copies a one-line resume prompt; nothing is cleared.
// The handoff-skill list only ranks installed commands; nothing runs on its own.

import { baseName, isBanked, winPath } from './core'
import { getBank } from './shared'
import { t } from './i18n/index'

export const SKILL_CAP = 25
const HINT = /hand-?off|re-?prim|checkpoint|resume|bank|save/i

type Cmd = { name: string; description?: string; source?: string; plugin?: string }

// Commands that could write a handoff, handoff-like first; built-ins and
// savepoint's own left out. Pure.
export function rankHandoffSkills(list: readonly Cmd[]) {
  const score = (c: Cmd) => (/hand-?off/i.test(c.name) ? 0 : HINT.test(c.name) ? 1 : HINT.test(c.description ?? '') ? 2 : 3)
  return list
    .filter(c => c.source !== 'builtin' && c.plugin !== 'savepoint' && !['save', 'save-note', 'can-compact', 'savepoint', 'savepoint-perf'].includes(c.name))
    .filter(c => score(c) < 3)
    .sort((a, b) => score(a) - score(b) || a.name.localeCompare(b.name))
    .slice(0, SKILL_CAP)
}

export function resumePrompt(path: string) {
  // The named-restore wording: the new chat restores through the same path
  // as every handoff, ledger expansion included.
  return `Continue from my save: ${winPath(path)}`
}

export async function handoffSkillsText($: any) {
  const all: any[] = await $.command.list().catch(() => [])
  const top = rankHandoffSkills(all)
  if (top.length === 0) return t('msg.handoff.noSkills')
  const head = t('msg.handoff.skillsHead')
  return [head, ...top.map(c => `  /${c.name}  ${String(c.description ?? '').slice(0, 80)}`)].join('\n')
}

// Why a save cannot be handed on, by id; `why` is its text in the shown
// language, rendered at the call (toasted at once, never stored).
export type SaveRefusal = 'saveFirst' | 'missing' | 'changed'
export type Verified = { path: string; why: null; reason: null } | { path: null; why: string; reason: SaveRefusal }

// The save must be this session's newest, unchanged since it was written.
export async function verifiedSave($: any): Promise<Verified> {
  const bank = await getBank($)
  const path = bank.lastReprimePath
  if (!isBanked(bank) || typeof path !== 'string' || typeof bank.lastReprimeAt !== 'number') return { path: null, why: t('msg.handoff.saveFirst'), reason: 'saveFirst' }
  const stat = await $.fs.stat(path).catch(() => null)
  if (!stat) return { path: null, why: t('msg.handoff.missing', { name: baseName(path) }), reason: 'missing' }
  if (Math.abs(Number(stat.mtimeMs) - bank.lastReprimeAt) > 5_000) return { path: null, why: t('msg.handoff.changed', { name: baseName(path) }), reason: 'changed' }
  return { path, why: null, reason: null }
}

// What Keep chat & copy did: 'copied', or 'notCopied' (no current save, or
// the copy failed; `reason` says which). `text` is the reply in words.
export type CopyResult = { outcome: 'copied'; text: string } | { outcome: 'notCopied'; reason: SaveRefusal | 'copyFailed'; text: string }

export async function handoffCopy($: any): Promise<CopyResult> {
  const v = await verifiedSave($)
  if (v.path === null) {
    $.ui.toast(v.why)
    return { outcome: 'notCopied', reason: v.reason, text: v.why }
  }
  const text = resumePrompt(v.path)
  // `{ isCopied: false }` resolves too: only a true flag is a copy.
  const ok = await $.ui.copy({ text }).then((r: any) => r?.isCopied === true).catch(() => false)
  if (ok) {
    const msg = t('msg.handoff.copied')
    $.ui.toast(msg)
    return { outcome: 'copied', text: msg }
  }
  $.ui.toast(t('msg.handoff.copyFailedToast'))
  return { outcome: 'notCopied', reason: 'copyFailed', text: t('msg.handoff.copyFailed', { text }) }
}
