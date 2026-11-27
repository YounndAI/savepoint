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

import { REFRESH_STEPS, type RefreshStep, SAVE_FORK_MIN_MS, TAIL_N } from './state'
import { redactKeys } from './transcript'
// Refresh session: save, double-check, keep the last 10 messages word for
// word, compact, re-prime (the save file and the 10 messages ride the next
// prompt). One at a time; needs a warm cache because steps 1-2 fork it.


import { commitSave, saveContext, saveWriteRefusal, splitFrontmatter, updateSessionNote } from './vault'
import { BANK_MARK, cacheLeft, cleanText, fileBody, winPath } from './core'
import { noteFork } from './diag'
import { compactOrSlash, forkBank, reprimeTarget } from './save'
import { DRAFT_SPEC } from './protocol'
import { getCache, getNow, S, setBank, setCache } from './shared'
import { setFailed, setNow, stateChanged } from './model'
import { t } from './i18n/index'

export { TAIL_N }
const TAIL_MSG_MAX = 8_000

// The running step, by id (state.ts REFRESH_STEPS): the band reads its place
// and count from there.
async function setRefresh($: any, step: Exclude<RefreshStep, 'done'> | null) {
  S.refreshStep = step
  await stateChanged($)
}
// Step i of n, for the toasts.
const stepOf = (step: RefreshStep) => ({ i: REFRESH_STEPS.indexOf(step) + 1, n: REFRESH_STEPS.length })

// The second pass of a refresh: same save id and time as the first, so the
// guard reuses the ids it minted there and mints nothing twice.
export async function doubleCheckReprime($: any, path: string, at: number) {
  const prevFile = String(await $.fs.read(path).catch(() => ''))
  const text = cleanText(splitFrontmatter(prevFile).body)
  if (text.trim() === '') return false
  const ctx = await saveContext($, path, prevFile).catch(() => null)
  if (ctx === null) return false
  const prompt = [
    `${BANK_MARK} Double-check this save against the whole conversation above, as a fresh agent will rely on it alone.`,
    'Fix: contradictions with what was decided or built; stale lines; rulings or decisions missing or not word for word; next steps that no longer hold; anything the next agent needs and cannot infer. Remove what no longer matters.',
    'Keep this layout and these rules:',
    DRAFT_SPEC,
    'Output ONLY the corrected Markdown body, nothing before or after it.',
    `The save:\n\n${ctx.promptPrev.slice(0, 90_000)}`,
    ctx.active,
  ].filter(Boolean).join('\n\n')
  const r: any = await $.model.fork({ prompt: redactKeys(prompt) }).catch(() => null)
  const body = fileBody(r)
  noteFork({ ok: body.length > 200, read: Number(r?.usage?.cache_read_input_tokens ?? 0), write: Number(r?.usage?.cache_creation_input_tokens ?? 0), note: `refresh-check ${body.length} chars` })
  if (body.length < 200) return false
  // The checked text passes the same guard as every save.
  const done0 = await commitSave($, path, body, prevFile, [], { at, saveId: `s${at}` }).catch(() => null)
  // A write that failed is a failure, not "no change".
  if (!done0 || !done0.ok) return 'failed' as const
  await updateSessionNote($, path).catch(() => undefined)
  const done = Date.now()
  await setBank($, b => ({ ...b, lastReprimeAt: done, lastReprimePath: path }))
  return true
}

export async function saveTail($: any, path: string) {
  const msgs: any = await $.session.messages().catch(() => [])
  if (!Array.isArray(msgs)) return null
  const last = msgs.filter((m: any) => (m?.role === 'user' || m?.role === 'assistant') && typeof m.text === 'string' && m.text.trim() !== '').slice(-TAIL_N)
  if (last.length === 0) return null
  const parts = last.map((m: any, i: number) => {
    const text = redactKeys(String(m.text))
    // The person's words stay whole; only long replies are cut, and say so.
    const body = m.role === 'assistant' && text.length > TAIL_MSG_MAX ? `${text.slice(0, TAIL_MSG_MAX)}\n[... ${text.length - TAIL_MSG_MAX} more characters not kept]` : text
    return `### ${i + 1}. ${m.role === 'user' ? 'You' : 'Assistant'}\n\n${body}`
  })
  const tail = path.replace(/\.md$/i, '.tail.md')
  // The save's own folder guard, and the file itself: never through a link.
  const refusal = (await saveWriteRefusal($, path)) ?? ((await $.fs.stat(tail).catch(() => null))?.isLink ? `${tail} is a link` : null)
  if (refusal !== null) throw new Error(`${refusal}; last messages not written`)
  await $.fs.write(tail, `# Last ${last.length} messages before the refresh (yours word for word; replies over ${TAIL_MSG_MAX} characters cut and marked)\n\n${parts.join('\n\n')}\n`)
  return tail
}

export async function refreshSession($: any) {
  if (S.refreshStep !== null || S.isForking) {
    $.ui.toast(t('refresh.toast.busy'))
    return
  }
  const at = Date.now()
  const left = cacheLeft(await getCache($), at)
  if (left === null || left < SAVE_FORK_MIN_MS) {
    $.ui.toast(t('refresh.toast.cold'))
    return
  }
  if ((await getNow($)).turnStartedAt !== null) {
    $.ui.toast(t('refresh.toast.turn'))
    return
  }
  const path = await reprimeTarget($)
  S.failed = null
  try {
    await setRefresh($, 'saving')
    $.ui.toast(t('refresh.toast.saving', stepOf('saving')))
    S.isForking = true
    await setBank($, b => ({ ...b, bankPendingAt: at }))
    const saved = await forkBank($, path, at, true).catch(() => false as const)
    S.isForking = false
    // Only a written save goes on: a refusal already showed Save failed.
    if (saved === 'refused') return
    if (saved !== true) {
      await setBank($, b => ({ ...b, bankPendingAt: null }))
      $.ui.toast(t('refresh.toast.firstFailed'))
      await setFailed($, 'refresh-first')
      return
    }
    await setRefresh($, 'checking')
    $.ui.toast(t('refresh.toast.checking', stepOf('checking')))
    S.isForking = true
    const isChecked = await doubleCheckReprime($, path, at).catch(() => 'failed' as const)
    S.isForking = false
    if (isChecked === 'failed') {
      $.ui.toast(t('refresh.toast.checkFailed'))
      await setFailed($, 'refresh-checked')
      return
    }
    if (!isChecked) $.ui.toast(t('refresh.toast.noChange'))
    await setRefresh($, 'tail')
    const tailWrite = await saveTail($, path).catch(() => 'failed' as const)
    if (tailWrite === 'failed') {
      S.tailFile = null
      $.ui.toast(t('refresh.toast.tailFailed'))
      await setFailed($, 'refresh-error')
      return
    }
    S.tailFile = tailWrite
    await setRefresh($, 'compacting')
    $.ui.toast(t('refresh.toast.compacting', stepOf('compacting')))
    S.reprimeFile = path
    S.reprimeText = null
    S.isReprimeDue = true
    const tailFile = S.tailFile
    const r: any = await compactOrSlash(
      $,
      `Keep the latest decisions, open threads and next steps. After this compaction the re-primer ${winPath(path)}${tailFile ? ` and the last ${TAIL_N} messages (${winPath(tailFile)})` : ''} are put back word for word with the next message: do not restate them.`,
    )
    if (r?.via === 'slash') {
      $.ui.toast(t('refresh.toast.compactingSlash', stepOf('compacting')))
      // The desktop compacts through the /compact slash command (see compactOrSlash).
      return
    }
    if (r && r.skip !== undefined) {
      S.tailFile = null
      S.isReprimeDue = false
      $.ui.toast(t('refresh.toast.compactSkipped', { why: String(r.skip).slice(0, 120) }))
      await setFailed($, 'compact-skipped')
      return
    }
    await setCache($, c => ({ ...c, lastMainAt: null, firstRead: 0, firstWrite: 0 }))
    $.ui.toast(S.tailFile ? t('refresh.toast.doneTail', { n: REFRESH_STEPS.length, count: TAIL_N }) : t('refresh.toast.done', { n: REFRESH_STEPS.length }))
  } catch (err: any) {
    S.tailFile = null
    S.isReprimeDue = false
    $.ui.toast(t('refresh.toast.stopped', { why: String(err?.message ?? err).slice(0, 100) }))
    await setFailed($, 'refresh-error').catch(() => undefined)
  } finally {
    S.isForking = false
    await setRefresh($, null)
  }
}
