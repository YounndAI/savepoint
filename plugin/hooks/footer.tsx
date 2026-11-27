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

// Claude Code's footer draws text and glyphs only, not pictures.
// The engine's footer content is kept (next(e)): a footer hook that draws
// its own tree without it hides every other mod's footer.

import { stateChanged } from './model'
import { noteCompact } from './diag'
import { S } from './shared'
import { t } from './i18n/index'

export const FOOTER_KEY = 'footer-state'
const HOVER_BOX = '#3a3a3f'

export async function restoreFooter($: any) {
  const kept: any = await $.store.get(FOOTER_KEY).catch(() => null)
  if (kept && typeof kept === 'object') {
    S.isPaused = kept.isPaused === true
    S.isBandHidden = kept.isBandHidden === true
  }
}

// True when the choice was stored; false means it holds only until restart.
async function persist($: any): Promise<boolean> {
  return $.store.set(FOOTER_KEY, { isPaused: S.isPaused, isBandHidden: S.isBandHidden }).then(() => true).catch(() => false)
}

export async function togglePaused($: any) {
  S.isPaused = !S.isPaused
  noteCompact('footer', S.isPaused ? 'paused automatic work' : 'resumed automatic work')
  const isKept = await persist($)
  // Whole sentences per case, so each language words them its own way.
  if (S.isPaused) $.ui.toast(isKept ? t('footer.toast.paused') : t('footer.toast.pausedNotKept'))
  else $.ui.toast(isKept ? t('footer.toast.on') : t('footer.toast.onNotKept'))
  await stateChanged($)
}

export async function toggleBand($: any) {
  S.isBandHidden = !S.isBandHidden
  if (S.isBandHidden) S.menuView = null
  noteCompact('footer', S.isBandHidden ? 'band hidden' : 'band shown')
  const isKept = await persist($)
  if (S.isBandHidden) $.ui.toast(isKept ? t('footer.toast.hidden') : t('footer.toast.hiddenNotKept'))
  await stateChanged($)
}

export async function showBand($: any) {
  if (!S.isBandHidden) return
  S.isBandHidden = false
  noteCompact('footer', 'band shown')
  await persist($)
}

export async function footerBody($: any, e: any, next: any, openMenu: () => void) {
  const engine = await next(e)
  const { Box, Button } = $.ui.resolve(e)
  // One button, first in the row: the footer cuts what overflows at its end,
  // and a power glyph here could be confused with another mod's.
  // A space each side pads the button.
  const label = ` ${S.isPaused ? t('footer.label.off') : S.isBandHidden ? t('footer.label.hidden') : t('footer.label.on')} `
  return (
    <Box key="sp-footer" flexDirection="row" alignItems="center" gap={1}>
      <Button key="sp-foot-name" plain label={label} dimColor={S.isPaused || undefined} hover={{ scope: 'sp-name', backgroundColor: HOVER_BOX }} onPress={openMenu} />
      {engine ?? null}
    </Box>
  )
}
