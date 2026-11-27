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

// The shape of an English catalog entry: a string, { full, short? }, or a
// plural { plural: '<arg>', cap?, zero?, one?, two?, few?, many?, other, over? },
// where `over` (with {max}) is used past `cap`. Placeholders are {name}.

type EnText = string | { readonly full: string; readonly short?: string }
export type EnEntry = EnText | { readonly plural: string; readonly cap?: number; readonly zero?: EnText; readonly one?: EnText; readonly two?: EnText; readonly few?: EnText; readonly many?: EnText; readonly other: EnText; readonly over?: EnText }
