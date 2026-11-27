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

// Writes design/tokens.json from the code: hooks/theme.ts and hooks/svg-kit.ts palette().
// usage: node --import ./design/render/reg.mjs design/render/tokens.ts
import { writeFileSync } from 'node:fs'
import { DARK, SHARED, STATE_KEYS, tone } from '../../plugin/hooks/theme.ts'
import { palette } from '../../plugin/hooks/svg-kit.ts'

const out = {
  source: 'Generated from plugin/hooks/theme.ts and plugin/hooks/svg-kit.ts palette() by design/render/tokens.ts. Do not edit by hand.',
  accent: {
    dark: { fill: SHARED.dark.accentFill, text_and_tips: SHARED.dark.accent },
    light: { fill: SHARED.light.accentFill, text_and_tips: SHARED.light.accent },
  },
  text: { dark: { text: SHARED.dark.text, dim: SHARED.dark.dim }, light: { text: SHARED.light.text, dim: SHARED.light.dim } },
  palette: { dark: palette('dark'), light: palette('light') },
  card_glass: {
    dark: { fill_opacity: palette('dark').cardA, edge_opacity: palette('dark').cardEA },
    light: { fill_opacity: palette('light').cardA, edge_opacity: palette('light').cardEA },
  },
  states: STATE_KEYS.map(k => ({
    state: k,
    dark: tone(k, 'dark'),
    light: tone(k, 'light'),
    art: { dark: `plugin/art/final/${k}-dark.svg`, light: `plugin/art/final/${k}-light.svg`, icon_dark: `plugin/art/final/icon-${k}-dark.svg`, icon_light: `plugin/art/final/icon-${k}-light.svg` },
  })),
}
void DARK
writeFileSync(new URL('../tokens.json', import.meta.url), JSON.stringify(out, null, 2) + '\n')
console.log('design/tokens.json:', out.states.length, 'states')
