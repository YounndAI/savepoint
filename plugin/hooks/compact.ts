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

// Compaction model (setting compactModel): Claude Code's own compaction, or a
// summary written by Sonnet or Haiku from the transcript. The person's last
// messages ride along word for word. Any failure hands the compaction back to
// Claude Code, so a weak or refused call never loses the conversation.

import { cleanText } from './core'
import { noteCompact } from './diag'
import { S } from './shared'
import { lastWithText, redactKeys, transcriptText } from './transcript'

const KEEP_LAST = 6
const SUMMARY_MIN = 400

const SYSTEM = 'You compact a conversation between a person and Claude Code, an AI coding agent, so the agent can continue it with no other memory of it. You did not take part in it.'

const ASK = [
  'Write the summary the agent continues from. Markdown, these sections in order:',
  '1. Request and intent: what the person asked for, in their words where it matters.',
  '2. Decisions: every ruling the person made, quoted exactly, newest first.',
  '3. State: what is built, verified and unverified, with file paths.',
  '4. Errors and fixes: what failed and how it was solved.',
  '5. Open work: what is pending, and the very next step.',
  'Only what the conversation shows; mark inference as (inferred). No preamble.',
].join('\n')

function modelName(m: string) {
  return m === 'haiku' ? 'Haiku' : 'Sonnet'
}

// The summary as one user message, or null when the model did not deliver.
export async function ownCompaction($: any, messages: readonly any[], instructions: string | undefined) {
  const model = S.opts.compactModel
  if (model === 'same' || messages.length === 0) return null
  const r: any = await $.model
    .complete({
      model,
      system: SYSTEM,
      prompt: [
        `<conversation>\n${cleanText(transcriptText(messages))}\n</conversation>`,
        ASK,
        instructions?.trim() ? `Also keep or stress: ${instructions.trim()}` : '',
      ].filter(Boolean).join('\n\n'),
      maxTokens: 12_000,
      timeoutMs: 240_000,
    })
    .catch(() => null)
  const text = r?.isAnswered === true ? String(r.text ?? '').trim() : ''
  const u = r?.usage ?? {}
  noteCompact(`own ${model}`, text.length >= SUMMARY_MIN ? `done ${Number(u.input_tokens ?? 0)} in ${Number(u.output_tokens ?? 0)} out` : `failed: ${r?.reason ?? 'short or empty'}`)
  if (text.length < SUMMARY_MIN) return null
  const tail = lastWithText(messages, KEEP_LAST)
    .map(m => `### ${m.role === 'user' ? 'The person' : 'Claude'}\n\n${redactKeys(String(m.text).trim())}`)
    .join('\n\n')
  return {
    messages: [
      {
        role: 'user' as const,
        text: [
          `This session continues from a conversation that was compacted. ${modelName(model)} wrote the summary below for savepoint.`,
          text,
          tail !== '' ? `## The last ${Math.min(KEEP_LAST, lastWithText(messages, KEEP_LAST).length)} messages, word for word\n\n${tail}` : '',
          'Continue from where it left off without asking the person to repeat anything.',
        ].filter(Boolean).join('\n\n'),
        toolUses: [],
      },
    ],
  }
}
