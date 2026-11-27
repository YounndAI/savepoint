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

// The band: everything it shows comes from derive(snapshot) and the token
// table; no part of it checks the session on its own.

import { classify, compose, framed, pillShadow, rimSvg } from './art'
import { baseName, winPath } from './core'
import { handoffCopy } from './handoff'
import { BAND_CHROME_PX, cacheOfModel, drawerBody, drawnMenu, menuMessage, finishOnboard, isSection, maybeOnboard, MENU_VERSION, menuWidthPx, pickCompact, restoreMenu, sectionBody, toggleMenu } from './menu'
import { DRAWER_H, DRAWER_H_COMPACT, drawerTip, saveHintId, sceneRows } from './menu-scenes'
import { isSavePath, openPath } from './open'
import { redrawNow, reloadIfStale, startSetup, useDefaults } from './pane'
import { WELCOME_H, welcomeLayout, welcomeScene, type WelcomeData } from './onboard-scenes'
import { compactOrSlash, reprimeName, submitBank } from './save'
import { getBank, getTick, S } from './shared'
import { bandHoverNow, getModel, refreshModel, setFailed, snapshot, stateChanged } from './model'
import { noteCompact, rec, caught } from './diag'
import { langKey, t, tr } from './i18n/index'
import { type BandLine, derive, failKeyOf, GLYPH, GROUP, isAnimated, isReadyVerdict, verdictText, view, viewWithoutUncommitted, withFacts } from './state'
import { auraTextPx, type BandBtn, bandButtons, bandStrip, bandTextOf, type BandTextIn, drawerFacts, fadeW, nativeCols, narrowOf, narrowWords, pickCacheLines, stripCols, tipLines } from './band-pure'
import { refreshSession } from './refresh'
import type { StateKey } from './theme'
import { CELL, ROW_PX, clickRegions, marksParts, palette, withMarks, type Region, type VisBox } from './svg-kit'
import { SHARED, tone } from './theme'
import { isWarmPaused, pauseWarm, warmNow } from './warm'
import { dismissUsage, promptOf, USAGE_ROW_H, USAGE_TIPS, usageScene, usageState } from './usage'

// Desktop columns are about 7.8 px; the aura is drawn a little narrower than
// the band so the desktop never scales it down to fit.
const AURA_PX_PER_COL = CELL
// The band is 64 px tall on desktop (measured with /savepoint show ruler);
// the aura matches it so nothing is cut.
const AURA_H = 64
const SVG_MAX = 131_072

// Cached per session: a stable source per state keeps the image from
// reloading between redraws.
const art = new Map<string, string | null>()

async function artOf($: any, name: string): Promise<string | null> {
  if (art.has(name)) return art.get(name) ?? null
  const root = String($.plugin.root ?? '').replace(/[\\/]+$/, '')
  const text = root === '' ? null : await $.fs.read(`${root}/art/final/${name}.svg`).catch(() => null)
  const raw = typeof text === 'string' && text.trimStart().startsWith('<svg') ? classify(text) : null
  const svg = raw !== null && raw.length <= SVG_MAX ? raw : null
  art.set(name, svg)
  return svg
}

// The logo artwork is All Rights Reserved (NOTICE): read at runtime, never
// embedded.
async function logoOf($: any, scheme: 'dark' | 'light'): Promise<string | undefined> {
  const name = `logo-${scheme}`
  if (art.has(name)) return art.get(name) ?? undefined
  const root = String($.plugin.root ?? '').replace(/[\\/]+$/, '')
  const text = root === '' ? null : await $.fs.read(`${root}/assets/brand/savepoint-icon-on${scheme}.svg`).catch(() => null)
  const svg = typeof text === 'string' && text.includes('<svg') && text.length <= 20_000 ? text : null
  art.set(name, svg)
  return svg ?? undefined
}

// Kept until the next state change, when the outgoing aura fades out under
// the incoming one.
let shownAura: { name: string; width: number; height: number; clear: number; fade: number; rim: string; source: string } | null = null

// `svg` '' draws the rim alone. The source changes only with the rim
// temperature, so the loop keeps running across the 15 s redraws.
function auraImage(name: string, svg: string, prev: string | null, width: number, height: number, clear: number, fade: number, isMotion: boolean, scheme: 'dark' | 'light', rimKey: string, rim: string) {
  if (shownAura?.name === name && shownAura.width === width && shownAura.height === height && shownAura.clear === clear && shownAura.fade === fade && shownAura.rim === rimKey) return shownAura.source
  // A resize or a rim change redraws the same aura with no exit layer.
  const from = shownAura?.name === name ? null : prev
  const both = compose(from, svg, width, height, isMotion, scheme, clear, fade, rim)
  const source = both.length <= SVG_MAX ? both : compose(null, svg, width, height, isMotion, scheme, clear, fade, rim)
  shownAura = { name, width, height, clear, fade, rim: rimKey, source }
  return source
}

// The last band drew as plain text (terminal): no menu or dock there.
export let bandIsText = false

export async function runAction($: any, id: string) {
  switch (id) {
    case 'save':
      S.failed = null
      await submitBank($, 'Save requested from the band.', true)
      return reloadIfStale($).catch(() => undefined)
    case 'retry': {
      // A failed save and compact runs again whole; any other failure saves again.
      const isRefresh = /^(refresh-|compact-skipped$)/.test(failKeyOf(S.failed?.reason))
      await setFailed($, null)
      if (isRefresh) return refreshSession($)
      await submitBank($, 'Save retried from the band.', true)
      return reloadIfStale($).catch(() => undefined)
    }
    case 'resume':
      S.autoPausedUntilBelow = false
      $.ui.toast(t('band.toast.resumed'))
      return stateChanged($)
    case 'keep-warm':
      return warmNow($)
    case 'compact': {
      const r: any = await compactOrSlash($, undefined).catch(() => null)
      if (r?.skip !== undefined) $.ui.toast(t('band.toast.compactSkipped', { why: String(r.skip).slice(0, 120) }))
      return
    }
    case 'open-save': {
      const bank = await getBank($)
      const path = bank.lastReprimePath ?? bank.carriedFrom
      // A local Markdown file only.
      if (!path || !isSavePath(path)) return
      return openPath($, path)
    }
    case 'fresh-start':
      // Keep chat & copy until Clear & wait is proven on the desktop.
      await handoffCopy($)
      return
  }
}

// A press while Claude works waits for the turn to end.
function press($: any, id: string, isWorking: boolean) {
  if (isWorking) {
    S.queuedAction = id
    $.ui.toast(t('band.toast.queued'))
    // Redraw now so the tooltip says queued at once, not at the next tick.
    void stateChanged($).catch(() => undefined)
    return
  }
  void runAction($, id).catch(caught('band'))
}

let lastIsWorking = false

export { bandButtons, bandStrip, bandTextOf, fadeW, narrowOf, pickCacheLines, stripCols, tipLines, type BandBtn, type BandTextIn }

// ---- The first-run welcome ----
// The logo halo is drawn in the main picture: a small interactive frame for
// it does not show on desktop.
let welcomeHover: string | null = null
let welcomeFocus: string | null = null
let lastWelcome: { key: string; svg: string; regions: Region[]; vis: Record<string, VisBox> } | null = null

export async function welcomePress($: any, id: string) {
  noteCompact('band', `welcome ${id}`)
  welcomeHover = null
  welcomeFocus = null
  if (id === 'wl-setup') {
    await finishOnboard($)
    return startSetup($, 0)
  }
  if (id === 'wl-defaults') {
    // Answered only when every default applied; else the welcome stays
    // (applySetting has already toasted which setting failed).
    if (!(await useDefaults($))) return stateChanged($)
    return finishOnboard($)
  }
}

async function welcomeMessage($: any, data: any) {
  if ('focus' in (data ?? {})) {
    welcomeFocus = typeof data.focus === 'string' ? data.focus : null
    return redrawNow($)
  }
  if ('hover' in (data ?? {})) {
    const hv = typeof data.hover === 'string' ? data.hover : null
    if (hv === welcomeHover) return
    welcomeHover = hv
    return redrawNow($)
  }
  if (typeof data?.press === 'string') return welcomePress($, data.press)
}

async function welcomeBand($: any, e: any, scheme: 'dark' | 'light', tn: any) {
  const { Box, Text, Button, Svg, Client } = $.ui.resolve(e)
  const isDrawn = !!Svg && !!Client && e?.surface !== 'terminal' && !S.isTabsFailed
  if (!isDrawn) {
    return (
      <Box key="sp-band" flexDirection="column" paddingX={1} borderStyle="round" borderColor={tn.edge} backgroundColor={tn.bg}>
        <Text key="wl-t" bold>{t('band.welcome.title')}</Text>
        <Text key="wl-p" color={tn.dim}>{t('band.welcome.body')}</Text>
        <Box key="wl-b" flexDirection="row" gap={1}>
          <Button key="wl-setup" variant="primary" label={t('band.welcome.setup')} onPress={() => void welcomePress($, 'wl-setup').catch(caught('band'))} />
          <Button key="wl-defaults" variant="secondary" label={t('band.welcome.defaults')} onPress={() => void welcomePress($, 'wl-defaults').catch(caught('band'))} />
        </Box>
      </Box>
    )
  }
  const cols = Math.max(40, Number(e?.props?.bodyColumns ?? 98))
  // The band's inner width, as the drawer does.
  const width = menuWidthPx(cols)
  const wd: WelcomeData = { width, scheme, isMotion: S.opts.motion !== 'off', version: MENU_VERSION, logo: await logoOf($, scheme) }
  const key = JSON.stringify({ width, scheme, m: wd.isMotion, v: wd.version, l: wd.logo?.length ?? 0, lang: langKey() })
  if (lastWelcome === null || lastWelcome.key !== key) {
    const sc = welcomeScene(wd)
    lastWelcome = { key, svg: sc.svg(), regions: sc.regions, vis: sc.vis }
    // Diagnostic log line: what was drawn, for debugging on desktop.
    const halo = lastWelcome.svg.includes('class="sp-halo"') ? 'loop' : lastWelcome.svg.includes('sp-halo-still') ? 'still' : 'missing'
    noteCompact('welcome', `drawn cols ${cols} maxRows ${e?.props?.maxRows ?? '?'} width ${width} rows ${WELCOME_H / ROW_PX} layout ${welcomeLayout(width).isWide ? 'wide' : 'narrow'} halo ${halo} logo ${wd.logo ? 'yes' : 'no'}`)
  }
  const dw = lastWelcome
  const rows = WELCOME_H / ROW_PX
  // The hover tint goes into the main picture: on desktop a separate hover
  // picture stays on screen after it is removed.
  const hv = welcomeHover ? dw.vis[welcomeHover] : undefined
  const main = hv ? dw.svg.replace(/<\/g><\/svg>$/, `<rect x="${hv.x}" y="${hv.y}" width="${hv.w}" height="${hv.h}" rx="${hv.r}" fill="${palette(scheme).hov}"></rect></g></svg>`) : dw.svg
  return (
    <Box key="sp-band" flexDirection="column" paddingX={1} borderStyle="round" borderColor={tn.edge} backgroundColor={tn.bg} overflow="hidden">
      <Box key="sp-welcome" position="relative" width={width / CELL} height={rows}>
        <Box key="wp" position="absolute" top={0} left={0}>
          <Svg source={main} alt={t('band.alt.welcome')} width={width} height={WELCOME_H} />
        </Box>
        <Box key="wh" position="absolute" top={0} left={0}>
          <Client key="welcome-hit" module="./svg-hit.tsx" width={Math.round(width / CELL)} height={rows} props={{ id: 'band-welcome', regions: dw.regions, cellPx: CELL, rowPx: ROW_PX, cols: Math.round(width / CELL), rows }} />
        </Box>
      </Box>
    </Box>
  )
}

// The desktop sends no leave when the pointer quits the band, so a hover
// expires on its own after TIP_MS.
export async function bandMessage($: any, data: any) {
  if (data?.id === 'band-welcome') return welcomeMessage($, data)
  if (data?.hover !== undefined) {
    const h2 = typeof data.hover === 'string' ? data.hover : null
    if (h2 === S.bandHover) return
    S.bandHover = h2
    S.bandHoverAt = Date.now()
    return stateChanged($)
  }
  if (typeof data?.press !== 'string') return
  // Menu stays under the pointer as Close, so its ring and new tooltip show
  // at once; any other button may be gone after the press.
  S.bandHover = data.press === 'menu' ? 'menu' : null
  S.bandHoverAt = Date.now()
  if (data.press === 'menu') {
    return toggleMenu($)
  }
  // Drawer press ids, routed to the drawer's handlers.
  if (data.press === 'hide-band' || data.press === 'github') return menuMessage($, { press: data.press })
  if (data.press.startsWith('usage-')) return usagePress($, data.press)
  press($, data.press, lastIsWorking)
  void stateChanged($).catch(() => undefined)
}



// The usage prompt shown now, or null (off, nothing near the limit, answered).
export function usageNow(now = Date.now()) {
  return promptOf(usageState(), now, S.opts.usagePrompt !== 'off')
}

// Save now, Pause keep warm or close: each answers the prompt for its window.
export async function usagePress($: any, id: string) {
  const pr = usageNow()
  if (!pr) return stateChanged($)
  await dismissUsage($, pr)
  if (id === 'usage-save') press($, 'save', lastIsWorking)
  if (id === 'usage-pause') {
    await pauseWarm($, pr.resetsAt)
    $.ui.toast(t('band.toast.warmPaused'))
  }
  return stateChanged($)
}

// Labels every 8 px down a 120 px column, pinned to the band top.
function rulerSvg() {
  let marks = ''
  for (let y = 8; y <= 120; y += 8) marks += `<line x1="0" x2="${y % 16 ? 10 : 18}" y1="${y - 0.5}" y2="${y - 0.5}" stroke="#ffcc00"/><text x="22" y="${y + 3}" font-size="9" fill="#ffcc00" font-family="Segoe UI,sans-serif">${y}</text>`
  return `<svg xmlns="http://www.w3.org/2000/svg" width="60" height="120" viewBox="0 0 60 120">${marks}</svg>`
}

let lastAura: string | null = null
let lastRimTrace = ''
// Pure: the rim drawn on the band, or null. Background art Off means no
// picture at all, the cache rim included.
export function rimTempOf<T>(isRuler: boolean, isMenuOpen: boolean, isRim: boolean, temp: T | null, bandArt: string): T | null {
  return isRuler || isMenuOpen || !isRim || bandArt === 'off' ? null : temp
}

// With the drawer open, when even the compact drawer passes the row cap,
// the header keeps one facts row.
export function headerFit(fitIn: { lines: BandLine[]; restLines: BandLine[] }, maxRows: number | null) {
  if (maxRows === null || fitIn.restLines.length <= 1) return fitIn
  const headerPx = Math.max(2, 1 + fitIn.restLines.length) * ROW_PX
  const pick = pickCompact(maxRows, headerPx, sceneRows(DRAWER_H) * ROW_PX)
  if (!pick.isCompact || BAND_CHROME_PX + headerPx + sceneRows(DRAWER_H_COMPACT) * ROW_PX <= pick.capPx) return fitIn
  return { lines: fitIn.lines.slice(0, 1), restLines: fitIn.restLines.slice(0, 1) }
}

export async function bandBody($: any, e: any, next: any) {
  if (e?.props?.hasSurvey) return next(e)
  if (S.isBandHidden) return next(e)
  await getTick($)
  if (!S.isMenuRestored) {
    await restoreMenu($).catch(() => undefined)
    await maybeOnboard($).catch(() => undefined)
  }
  const { state, v: v0, scheme, isRuler, verdict0, verdict: verdictWide, verdictFull, cache, artStem } = getModel() ?? (await refreshModel($), getModel())!
  let v = S.opts.bandUncommitted === 'hidden' ? viewWithoutUncommitted(v0) : v0
  const isQuiet = v.action?.id === 'open-save' || v.action?.id === 'keep-warm'
  const queued = S.queuedAction === v.action?.id
  const btns = bandButtons(v.action, isQuiet, queued, S.menuView !== null)
  const hoverId = bandHoverNow(Date.now())
  // One hover for band and drawer: a drawer control's tip shows here too,
  // never as a drawn tooltip.
  const mc = hoverId === 'save' ? cacheOfModel() : null
  const liveSave = mc && mc.temp !== null ? saveHintId(mc, S.opts.saveModel) : undefined
  const usageTip = hoverId ? USAGE_TIPS[hoverId] : undefined
  const hoverTip = hoverId ? ((usageTip ? tr(usageTip) : undefined) ?? btns.find(b => b.id === hoverId)?.tip ?? drawerTip(hoverId, { continueBy: S.opts.continueBy, hopContinue: S.opts.hopContinue, isPaused: S.isPaused, saveHint: liveSave }, 2000)) : ''
  // The text gets the band less the button column and the indent (7.5 px cells).
  const actionLabel0 = v.action ? (S.queuedAction === v.action.id ? t('band.action.queued', { label: v.action.label }) : v.action.label) : ''
  const isDrawnBtns = !!$.ui.resolve(e)?.Client && !!$.ui.resolve(e)?.Svg && e?.surface !== 'terminal' && !S.isTabsFailed
  const nBtns = isDrawnBtns ? btns.length : v.action ? 2 : 1
  const menuLabel = S.menuView === null ? t('band.action.menu') : t('band.action.close')
  const colCols = isDrawnBtns ? stripCols(nBtns) : nativeCols([actionLabel0, menuLabel])
  const bodyCols = Number(e?.props?.bodyColumns ?? 98)
  const textCols = Math.max(24, bodyCols - colCols - 9)
  // The verdict is deduped again against the short facts, so a blocker they drop still shows.
  const nw = narrowWords(state, v, verdict0, verdictWide, textCols, S.opts.bandDetail, isRuler)
  // The band shows live facts only: the Keep warm span lives in the drawer
  // and the dock; the warm rim still shows it holds.
  const keptFact = null
  v = S.menuView !== null ? withFacts(nw.v, drawerFacts(nw.v.facts), drawerFacts(nw.v.factsShort)) : nw.v
  const verdict = nw.verdict
  const text0 = bandTextOf({ state, v, cacheFact: cache.fact, isRuler, verdict, pick: S.lastPick, isPaused: S.isPaused && S.menuView === null, bandDetail: S.opts.bandDetail, hoverTip: '', textCols, bodyCols, longRun: S.longRun, verdictFull, keptFact })
  const { lines, restLines } = headerFit(text0, S.menuView === 'home' ? Number(e?.props?.maxRows ?? 0) || null : null)
  const tip = hoverTip ? tipLines(hoverTip, v.word, textCols) : null
  const second = [lines.filter(l => l.kind === 'detail').map(l => l.text).join(t('sep.facts')), verdictText(verdict)].filter(Boolean).join(t('sep.facts'))
  const isWorking = e?.props?.isWorking === true
  const { Box, Text, Button, Svg, Client } = $.ui.resolve(e)
  const tn = tone(state, scheme)
  if (S.menuView === 'welcome') return welcomeBand($, e, scheme, tn)
  // Primary only for a call to act; a look or an optional nudge stays quiet.
  const action = v.action ? (
    <Button key={`sp-${v.action.id}`} variant={isQuiet ? 'secondary' : 'primary'} label={queued ? t('band.action.queued', { label: v.action.label }) : v.action.label} onPress={() => press($, v.action!.id, isWorking)} />
  ) : null

  bandIsText = e?.surface === 'terminal' || !Svg
  if (bandIsText) {
    return (
      <Box flexDirection="row" gap={1} paddingX={1}>
        <Text color={tn.hue}>{GLYPH[state]}</Text>
        <Text bold color={tn.hue}>{v.word}</Text>
        <Text wrap="truncate-end">{v.sentence}</Text>
        {second ? <Text dimColor wrap="truncate-end">{second}</Text> : null}
        {action}
      </Box>
    )
  }

  const isMotion = isAnimated(state, isWorking, S.opts.motion === 'on')
  const auraName = `${artStem}${isMotion ? '' : '-still'}-${scheme}`
  const prevName = shownAura !== null && shownAura.name !== auraName ? shownAura.name : null
  const [auraSvg, prevSvg, icon] = await Promise.all([artOf($, auraName), prevName ? artOf($, prevName) : null, artOf($, `icon-${state}-${scheme}`)])
  const cols = Math.max(40, Number(e?.props?.bodyColumns ?? 98))
  // Whole 10 px steps, so a small resize keeps the same picture running.
  // The aura stops short of native buttons: on desktop a frame laid over a
  // Button takes its clicks.
  const actionLabel = v.action ? (queued ? t('band.action.queued', { label: v.action.label }) : v.action.label) : ''
  const actionCols = colCols
  const shadow = pillShadow(actionLabel, scheme)
  // Drawn icons sit in a click layer above the art, so the art may run under
  // them; native buttons keep the gap.
  const bleed = isDrawnBtns ? Math.max(0, actionCols - 2) : 0
  const auraW = Math.max(200, Math.floor(((cols - actionCols + bleed) * AURA_PX_PER_COL) / 10) * 10)
  // Where the text ends, in aura pixels, rounded up to 40 px so ticking
  // numbers in the detail line do not change the picture.
  const textPx = auraTextPx(v.word, v.sentence, restLines)
  // 64 px at 2 rows, 20 px per extra row. The fade grows in 40 px steps so
  // ticking text keeps the picture. Rows come from the resting lines, so a
  // hover never changes the band's height.
  const bandRows = Math.max(2, 1 + restLines.length)
  const auraH = AURA_H + (Math.max(2, 1 + restLines.length) - 2) * ROW_PX
  const fade = Math.max(200, Math.min(auraW - 60, Math.ceil((textPx + 220) / 40) * 40))
  // With the menu open the aura is cut to the main row, so the rim is left
  // out; the drawer's Settings tile carries the cache clock.
  const isMenuOpen = S.menuView !== null
  const rimTemp = rimTempOf(isRuler, isMenuOpen, cache.isRim, cache.temp, S.opts.bandArt)
  const rim = rimSvg(rimTemp, auraW, auraH, scheme, isMotion)
  const rimKey = `${rimTemp ?? 'none'}:${isMotion ? 'm' : 's'}`
  const artSrc = S.opts.bandArt === 'off' ? '' : (auraSvg ?? '')
  const aura = isRuler ? rulerSvg() : artSrc === '' && rim === '' ? null : auraImage(artSrc === '' ? `none-${scheme}` : auraName, artSrc, prevSvg, auraW, auraH, 0, fade, isMotion, scheme, rimKey, rim)
  const rimTrace = `${rimTemp ?? 'none'} ${isMotion ? 'loop' : 'still'} ${rim === '' ? 'not drawn' : `drawn ${auraW}x${auraH}`} art ${artSrc === '' ? 'off' : 'on'} ${scheme}${isMenuOpen ? ' (menu open)' : ''}`
  if (rimTrace !== lastRimTrace) {
    lastRimTrace = rimTrace
    // Diagnostic log line: which rim was drawn.
    noteCompact('band', `rim ${rimTrace} cacheLeft ${cache.left === null ? 'null' : Math.round(cache.left / 60_000)}m ttl ${cache.ttl === null ? 'null' : Math.round(cache.ttl / 60_000)}m`)
  }
  if (aura !== lastAura) {
    lastAura = aura
    rec('aura.src', 0) // counts image source changes; each one restarts the loop
  }
  // Closed, the aura spans the whole band; open, it moves into the main row
  // so the drawer never has art behind its controls. It is not always in the
  // row because the row cuts its height.
  const isOpen = S.menuView !== null
  const auraNode = aura ? (
    <Box key="sp-aura" position="absolute" top={0} right={actionCols + 1 - bleed} bottom={0} left={0} flexDirection="row" justifyContent="flex-end" alignItems={isRuler ? 'flex-start' : 'center'} overflow="hidden">
      <Svg source={aura} alt={isRuler ? t('band.alt.ruler') : t('band.alt.art', { word: v.word })} width={isRuler ? 60 : auraW} height={isRuler ? 120 : auraH} isInteractive={isRuler ? undefined : true} />
    </Box>
  ) : null
  lastIsWorking = isWorking
  const isAuraInRow = auraInMainRow(isOpen, isDrawnBtns && (S.menuView === null || S.menuView === 'home') && usageNow() !== null)
  const strip = bandStrip(btns, colCols * CELL, bandRows * ROW_PX, scheme, hoverId)
  const drawnBtns = (
    // Never shrinks: a narrow band cuts the words, never the buttons.
    <Box key="sp-btns" position="relative" width={colCols} minWidth={colCols} flexShrink={0} height={bandRows}>
      <Box key="sp-bp" position="absolute" top={0} left={0}>
        <Svg source={strip.svg} alt={t('band.alt.buttons', { tips: btns.map(b => b.tip).join(t('sep.list')) })} width={colCols * CELL} height={bandRows * ROW_PX} />
      </Box>
      <Box key="sp-bh" position="absolute" top={0} left={0}>
        <Client key="band-hit" module="./svg-hit.tsx" width={colCols} height={bandRows} props={{ id: 'band-btns', regions: strip.regions, cellPx: CELL, rowPx: ROW_PX, cols: colCols, rows: bandRows }} />
      </Box>
    </Box>
  )
  const nativeBtns = (
    <Box key="sp-native">
      {/* A small gap so the stacked buttons do not touch; fractional heights are honoured. */}
      <Box key="sp-btns" width={colCols} minWidth={colCols} flexShrink={0} height={action ? Math.max(bandRows, 2.4) : bandRows} flexDirection="column" justifyContent="center" alignItems="center">
        {action ? (
          // The shadow picture first, the button laid over it: later absolute
          // boxes paint on top, so the button keeps its clicks.
          <Box key="sp-act-box" position="relative" width={colCols} height={1}>
            <Box position="absolute" top={0} right={0} bottom={0} left={0} flexDirection="row" justifyContent="center" alignItems="center">
              {isQuiet ? null : <Svg source={shadow.svg} alt={t('band.alt.shadow')} width={shadow.width} height={shadow.height} />}
            </Box>
            <Box position="absolute" top={0} right={0} bottom={0} left={0} flexDirection="row" justifyContent="center" alignItems="center">
              {action}
            </Box>
          </Box>
        ) : null}
        {action ? <Box key="sp-btn-gap" width={colCols} height={0.4} /> : null}
        <Box key="sp-menu-box" width={colCols} height={1} flexDirection="row" justifyContent="center" alignItems="center">
          <Button key="sp-menu" variant="secondary" label={menuLabel} onPress={() => void toggleMenu($).catch(caught('band'))} />
        </Box>
      </Box>
    </Box>
  )
  const mainRow = (
    <Box key="sp-row" position="relative" flexDirection="row" alignItems="center" gap={1}>
      {isAuraInRow ? auraNode : null}
      <Box position="relative" flexDirection="column" flexGrow={1} flexShrink={1}>
        <Box flexDirection="row" gap={1} alignItems="center">
          {icon ? <Svg source={framed(icon, scheme, isMotion)} alt={v.word} width={16} height={16} isInteractive /> : <Text color={tn.hue}>{GLYPH[state]}</Text>}
          <Text bold color={tn.hue}>{v.word}</Text>
          {tip ? <Text color={palette(scheme).acc} wrap="truncate-end">{tip[0]}</Text> : <Text color={tn.text} wrap="truncate-end">{v.sentence}</Text>}
        </Box>
        {tip && tip[1] !== null ? (
          <Box key="sp-line-0" paddingLeft={3}>
            <Text color={palette(scheme).acc} wrap="truncate-end">{tip[1]}</Text>
          </Box>
        ) : null}
        {(tip && tip[1] !== null ? lines.slice(1) : lines).map((ln, i0) => {
          const i = tip && tip[1] !== null ? i0 + 1 : i0
          const color = ln.kind === 'verdict' && !isReadyVerdict(verdict) ? tn.text : tn.dim
          // Plain text: on desktop an inline plain Button splits the line and
          // does not fire.
          return (
            <Box key={`sp-line-${i}`} paddingLeft={3}>
              <Text color={color} wrap="truncate-end">{ln.text}</Text>
            </Box>
          )
        })}
      </Box>
      {isDrawnBtns ? drawnBtns : nativeBtns}
    </Box>
  )
  const isDark = scheme === 'dark'
  const kp = palette(scheme)
  const look = {
    accent: SHARED[scheme].accent,
    fill: kp.ctl,
    card: kp.pan,
    ok: kp.ok,
    warn: kp.warn,
  }
  // Native rows are the fallback where Svg or Client is missing.
  const ui = $.ui.resolve(e)
  const stateTag = v.detail ? `${v.word}${t('sep.facts')}${v.detail}` : v.word
  const logo = S.menuView !== null ? await logoOf($, scheme) : undefined
  // The usage row: its own picture under line 2, closed or on the drawer's home.
  const up = isDrawnBtns && (S.menuView === null || S.menuView === 'home') ? usageNow() : null
  let usageNode: any = null
  if (up) {
    const uw = menuWidthPx(cols)
    const ur = usageScene(uw, scheme, up.level, isOpen, S.opts.keepWarm !== 'off' && !isWarmPaused(), up.resetsAt)
    const uHover = hoverId && ur.vis[hoverId] && ur.regions.some(r => r.id === hoverId) ? hoverId : null
    const src = withMarks(ur.svg, marksParts(uw, USAGE_ROW_H, palette(scheme), ur.vis, { hover: uHover, focus: null, regions: ur.regions }))
    const uRows = USAGE_ROW_H / ROW_PX
    usageNode = (
      <Box key="sp-usage" position="relative" width={uw / CELL} height={uRows}>
        <Box key="up" position="absolute" top={0} left={0}>
          <Svg source={src} alt={up.level === 95 ? t('usage.alt.soon') : t('usage.alt.near')} width={uw} height={USAGE_ROW_H} />
        </Box>
        <Box key="uh" position="absolute" top={0} left={0}>
          <Client key="usage-hit" module="./svg-hit.tsx" width={ur.cols} height={uRows} props={{ id: 'band-usage', regions: clickRegions(ur.regions, ur.vis), cellPx: CELL, rowPx: ROW_PX, cols: ur.cols, rows: uRows }} />
        </Box>
      </Box>
    )
  }
  // With the prompt up, the drawer's Save now breathes amber (the one Save now on screen).
  const drawn = S.menuView !== null ? safeDrawn($, ui, cols, scheme, stateTag, up ? 'save-due' : state, logo, { maxRows: Number(e?.props?.maxRows ?? 0) || null, headerPx: bandRows * ROW_PX + (usageNode ? USAGE_ROW_H : 0) }) : null
  if (isSection(S.menuView)) {
    return (
      <Box key="sp-band" flexDirection="column" paddingX={1} borderStyle="round" borderColor={tn.edge} backgroundColor={tn.bg} overflow="hidden">
        {drawn ?? safeSection($, ui, tn, look)}
      </Box>
    )
  }
  return (
    <Box key="sp-band" flexDirection="column" paddingX={1} borderStyle="round" borderColor={tn.edge} backgroundColor={tn.bg} overflow="hidden">
      {isAuraInRow ? null : auraNode}
      {mainRow}
      {usageNode}
      {S.menuView !== null ? drawn ?? drawerBody($, ui, tn, look) : null}
    </Box>
  )
}

// Pure: the aura sits in the main row (clipped to the two state lines) when
// the drawer is open or the usage row shows, so no art runs behind either.
export function auraInMainRow(isOpen: boolean, hasUsageRow: boolean) {
  return isOpen || hasUsageRow
}

// The drawn menu, guarded: a throw falls back to the native rows and is logged.
function safeDrawn($: any, ui: any, cols: number, scheme: 'dark' | 'light', stateTag: string, stateKey: string, logo: string | undefined, fit: { maxRows: number | null; headerPx: number }) {
  try {
    return drawnMenu(ui, cols, scheme, stateTag, stateKey, logo, fit)
  } catch (err: any) {
    rec('r.drawn.fail', 0)
    noteCompact('menu', `drawn menu failed: ${String(err?.stack ?? err?.message ?? err).slice(0, 300)}`)
    return null
  }
}

// A drawing that throws makes the desktop band vanish with no error: catch
// it, log why, and draw a way back.
function safeSection($: any, ui: any, tn: any, look: any) {
  try {
    return sectionBody($, ui, tn, look)
  } catch (err: any) {
    const why = String(err?.stack ?? err?.message ?? err).slice(0, 300)
    rec('r.section.fail', 0)
    noteCompact('menu', `section draw failed: ${why}`)
    const { Box, Text, Button } = ui
    return (
      <Box key="sp-section-fail" flexDirection="row" gap={1} alignItems="center" paddingY={1}>
        <Button key="mn-fail-back" variant="secondary" label={t('band.fail.back')} onPress={() => void toggleMenu($).catch(caught('band'))} />
        <Text color={tn.dim} wrap="truncate-end">{t('band.fail.draw', { why: why.split(String.fromCharCode(10))[0] ?? '' })}</Text>
      </Box>
    )
  }
}

export async function statusText($: any) {
  const s = await snapshot($)
  const v = view(derive(s), s)
  return v.detail ? t('band.status.facts', { word: v.word, sentence: v.sentence, facts: v.detail, file: reprimeName() }) : t('band.status', { word: v.word, sentence: v.sentence, file: reprimeName() })
}
