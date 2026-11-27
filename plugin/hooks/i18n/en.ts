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

// The English catalog: the reference every language file is checked against,
// compiled into the mod. Keys go by surface and meaning, never by text. Each
// surface keeps its strings in its own file under en/; a key lives in one
// file only (a test checks no two files share a key).

import { BAND } from './en/band'
import { COMMANDS } from './en/commands'
import { DRAWER } from './en/drawer'
import { MESSAGES } from './en/messages'
import { ONBOARD } from './en/onboard'
import { SETTINGS } from './en/settings'
import type { EnEntry } from './en-types'

export type { EnEntry } from './en-types'

export const EN_META = { tag: 'en', endonym: 'English', aliases: ['english', 'anglais', 'englisch', 'inglés', 'inglese', 'inglês', 'engleză', 'inggris', 'bahasa inggris', '英語', '영어', '英语', '英文'] } as const

export const EN_PARTS = { band: BAND, settings: SETTINGS, onboard: ONBOARD, drawer: DRAWER, commands: COMMANDS, messages: MESSAGES } as const

export const EN = { ...BAND, ...SETTINGS, ...ONBOARD, ...DRAWER, ...COMMANDS, ...MESSAGES } as const satisfies Record<string, EnEntry>

export type Key = keyof typeof EN

// English keys added after the last native writer round. A language file
// without one is still complete: the key shows in English until the native
// panel translates it. scripts/i18n-check.mjs notes them, and --release
// fails until every launch language has them. Empty the list as they land.
export const PENDING_KEYS: ReadonlySet<Key> = new Set<Key>([
])
