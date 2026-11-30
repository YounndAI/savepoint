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

import { tr, type MessageRef } from './i18n/index'

export type FlashKind = 'pending' | 'armed' | 'done' | 'refused' | 'info'
export type Flash = { id: string; readonly label: string; at?: number; kind: FlashKind; msg?: MessageRef }

export function flashOf(id: string, msg: MessageRef, kind: FlashKind, at?: number): Flash {
  const f = Object.defineProperty({ id, kind, msg } as any, 'label', { get: () => tr(msg), enumerable: true }) as Flash
  if (at !== undefined) f.at = at
  return f
}

export function isDoneFlash(f: { kind?: FlashKind } | null | undefined) {
  return f?.kind === 'done'
}

export function isSameFlash(a: { id: string; kind?: FlashKind } | null | undefined, b: { id: string; kind?: FlashKind } | null | undefined) {
  return !!a && !!b && a.id === b.id && a.kind === b.kind
}
