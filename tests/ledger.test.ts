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

import { expect, test } from 'claude-code/testing'
import { answerWords } from '../hooks/ledger'

test('overlap answers: split scope and new wording take the words from the answer', () => {
  expect(answerWords('both hold, split scope: the band rule applies to the drawer only')).toBe('the band rule applies to the drawer only')
  expect(answerWords('new wording: "Saves stay local unless shared"')).toBe('Saves stay local unless shared')
  expect(answerWords('new wording: one accent, indigo')).toBe('one accent, indigo')
  expect(answerWords('newer wins')).toBe('')
})
