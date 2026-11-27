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

// In-place confirmations (flashes), apart from their words. Pure: no engine
// calls, so the drawing kit, the scenes and the width harness share it.
//
// A flash's kind decides how it looks and how long it stays, never its
// label: 'pending' (a running job: "Saving…"), 'armed' (press again to
// confirm), 'done' (it worked: "Copied", "Opened"), 'refused' (it did not:
// "Save first"), 'info' (anything else).
import { tr, type MessageRef } from './i18n/index'

export type FlashKind = 'pending' | 'armed' | 'done' | 'refused' | 'info'
export type Flash = { id: string; readonly label: string; at?: number; kind: FlashKind; msg?: MessageRef }

// A confirmation whose words come from the catalog when drawn: `label` is a
// getter, so a language switch while it shows repaints it in the new language.
export function flashOf(id: string, msg: MessageRef, kind: FlashKind, at?: number): Flash {
  const f = Object.defineProperty({ id, kind, msg } as any, 'label', { get: () => tr(msg), enumerable: true }) as Flash
  if (at !== undefined) f.at = at
  return f
}

// True for a confirmation that reports success (drawn green, with a check).
export function isDoneFlash(f: { kind?: FlashKind } | null | undefined) {
  return f?.kind === 'done'
}

// The same flash for a replayed animation: id and kind, never the words, so
// a language switch does not replay a check that already played.
export function isSameFlash(a: { id: string; kind?: FlashKind } | null | undefined, b: { id: string; kind?: FlashKind } | null | undefined) {
  return !!a && !!b && a.id === b.id && a.kind === b.kind
}
