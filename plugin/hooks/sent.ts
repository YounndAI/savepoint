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

import { RESTORE_MAX, restoreText } from './ledger'
import { notesForSave, notesPathOf } from './save'
import { redactKeys } from './transcript'
import { ledgerRowsFor } from './vault'

export type SaveKind = 'hop' | 'compact' | 'reprime' | 'named'

function leadOf(kind: SaveKind, file: string) {
  switch (kind) {
    case 'hop':
      return `Your save, carried into this cleared or new session (${file}). Continue from it.`
    case 'named':
      return `Your save, named in your message (${file}). Continue from it.`
    case 'compact':
      return `Your save, put back after Compact and continue (${file}). Continue from it; the compaction summary above is Claude's, the save is yours.`
    case 'reprime':
      return `Re-primer written before the last compaction (${file}). Resume from it. Its session line says when it was saved: where the compaction summary tells of later work, the summary is newer and wins.`
  }
}

export type SentSave = { text: string; isTooLong: boolean; isLedgerUnread: boolean }

export async function sentSave($: any, file: string, saveText: string, kind: SaveKind): Promise<SentSave> {
  const lead = `${leadOf(kind, file)}\n\n`
  const rows = await ledgerRowsFor($, file, saveText).catch(() => null)
  const notesFile: unknown = await $.fs.read(notesPathOf(file)).catch(() => null)
  const own = typeof notesFile === 'string' ? notesForSave(notesFile) : ''
  const isOwn = own !== '' || (typeof notesFile === 'string' && notesFile.trim() === '')
  const notes = own !== '' ? `\n\n## Notes (as of the handoff, word for word)\n\n${own}` : ''
  const build = (room: number) => `${lead}${redactKeys(`${restoreText(saveText, rows ?? [], { isLedgerUnread: rows === null, max: room, notes: isOwn ? own : undefined })}${notes}`)}`
  const room = RESTORE_MAX - lead.length - notes.length
  let text = build(room)
  if (text.length > RESTORE_MAX) text = build(room - (text.length - RESTORE_MAX))
  return { text, isTooLong: text.length > RESTORE_MAX, isLedgerUnread: rows === null }
}
