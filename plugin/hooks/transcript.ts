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

// The conversation as plain text for a model that did not see it: the
// person's messages whole, Claude's replies capped, newest kept first when
// the whole does not fit. Pure, so the tests read it without an engine.

export const ASSISTANT_MAX = 4_000
export const TRANSCRIPT_MAX = 240_000 // about 60k tokens

type Msg = { role?: string; text?: unknown; toolUses?: readonly { name?: unknown }[] }

function cut(t: string, max: number) {
  return t.length > max ? `${t.slice(0, max)}\n[... ${t.length - max} more characters not kept]` : t
}

// Best effort: secrets in chat text are replaced before any model prompt,
// restore or last-messages file. Covers a key typed after /savepoint jev-key,
// NAME_KEY / TOKEN / SECRET / PASSWORD = value lines, sk- style keys and
// Bearer tokens.
const HIDDEN = '[key not kept]'
export function redactKeys(t: string) {
  return t
    .replace(/(\/savepoint\s+jev-key\s+)(?!clear\b)\S+/gi, `$1${HIDDEN}`)
    .replace(/\b([A-Z0-9_]*(?:KEY|TOKEN|SECRET|PASSWORD|PASSWD)[A-Z0-9_]*[ \t]*[=:][ \t]*|(?:[a-z0-9]+_)*(?:api_?key|token|secret|password|passwd)[ \t]*=[ \t]*)("[^"\n]*"|'[^'\n]*'|[^\s"']+)/g, (m, k: string, v: string) => (v.startsWith('[key') ? m : `${k}${HIDDEN}`))
    .replace(/\b(?:sk|pk|rk)-[A-Za-z0-9_-]{16,}/g, HIDDEN)
    .replace(/\b(Bearer\s+)[A-Za-z0-9._~+/=-]{8,}/gi, `$1${HIDDEN}`)
}

export function messageBlock(m: Msg, assistantMax = ASSISTANT_MAX) {
  const text = typeof m.text === 'string' ? redactKeys(m.text.trim()) : ''
  if (m.role === 'user') return text === '' ? '' : `## You\n\n${text}`
  if (m.role !== 'assistant') return ''
  const tools = (m.toolUses ?? []).map(u => String(u?.name ?? '')).filter(Boolean)
  const toolLine = tools.length > 0 ? `(tools: ${tools.slice(0, 12).join(', ')}${tools.length > 12 ? `, +${tools.length - 12}` : ''})` : ''
  if (text === '' && toolLine === '') return ''
  return `## Claude\n\n${[text === '' ? '' : cut(text, assistantMax), toolLine].filter(Boolean).join('\n')}`
}

// Newest first until the budget is spent; the person's messages are never cut,
// and an older one that no longer fits ends the walk (no gaps in the middle).
export function transcriptText(msgs: readonly Msg[], max = TRANSCRIPT_MAX, assistantMax = ASSISTANT_MAX) {
  const out: string[] = []
  let used = 0
  let dropped = 0
  for (let i = msgs.length - 1; i >= 0; i--) {
    const b = messageBlock(msgs[i] ?? {}, assistantMax)
    if (b === '') continue
    if (used + b.length > max && out.length > 0) {
      dropped = msgs.slice(0, i + 1).filter(m => messageBlock(m, assistantMax) !== '').length
      break
    }
    out.push(b)
    used += b.length + 2
  }
  out.reverse()
  if (dropped > 0) out.unshift(`[${dropped} older messages not included]`)
  return out.join('\n\n')
}

// The last n messages with text, whole, for handing back after a compaction.
export function lastWithText<T extends Msg>(msgs: readonly T[], n: number): T[] {
  return msgs.filter(m => (m.role === 'user' || m.role === 'assistant') && typeof m.text === 'string' && m.text.trim() !== '').slice(-n)
}

// When the cache clock has no last reply at session start (a resumed or old
// chat), the transcript's last main-thread assistant row gives its time, so a
// stale chat shows cold.
// Pure over the file's text (or its tail: a cut first line is skipped).
// Never invents a time: no such row, or no readable timestamp, is null.
export function lastAssistantAt(jsonl: string): number | null {
  const lines = jsonl.split('\n')
  for (let i = lines.length - 1; i >= 0; i--) {
    const ln = lines[i]!.trim()
    if (ln === '' || !ln.includes('"assistant"')) continue
    let row: any
    try {
      row = JSON.parse(ln)
    } catch {
      continue
    }
    if (row?.type !== 'assistant' || row.isSidechain === true) continue
    if (row.message?.model === '<synthetic>') continue
    const at = typeof row.timestamp === 'string' ? Date.parse(row.timestamp) : NaN
    if (Number.isFinite(at)) return at
  }
  return null
}

// How much of the transcript's end is read for that row.
export const TRANSCRIPT_TAIL = 512 * 1024
// On a miss (one huge record after the last reply), one wider read, bounded.
export const TRANSCRIPT_TAIL_WIDE = 4 * 1024 * 1024
