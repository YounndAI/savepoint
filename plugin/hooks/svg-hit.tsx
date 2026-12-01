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


type Region = { id: string; x: number; y: number; w: number; h: number }
type HitProps = { id: string; regions: Region[]; cellPx: number; rowPx: number; cols: number; rows: number }

const current: Record<string, HitProps> = {}
const hovered: Record<string, string | null> = {}
const focused: Record<string, string | null> = {}
const held: Record<string, boolean> = {}

const G: any = globalThis
const sentDark: Record<string, boolean> = {}
const QUERY = '(prefers-color-scheme: dark)'

function schemeQuery(): any {
  try {
    if (typeof G.matchMedia !== 'function') return null
    const mq = G.matchMedia(QUERY)
    return mq && typeof mq.matches === 'boolean' ? mq : null
  } catch {
    return null
  }
}

export function schemeReport(key: string, dark: boolean | null): { id: 'app-scheme'; dark: boolean } | null {
  if (dark === null || sentDark[key] === dark) return null
  sentDark[key] = dark
  return { id: 'app-scheme', dark }
}

export function resetSchemeReports() {
  for (const k of Object.keys(sentDark)) delete sentDark[k]
}

function watchScheme(key: string, surface: any) {
  const check = () => {
    try {
      const mq = schemeQuery()
      const msg = schemeReport(key, mq ? !!mq.matches : null)
      if (msg) surface.post(msg)
    } catch {  }
  }
  check()
  try {
    const mq = schemeQuery()
    if (mq && typeof mq.addEventListener === 'function') mq.addEventListener('change', check)
    else if (mq && typeof mq.addListener === 'function') mq.addListener(check)
    if (mq && typeof surface.every === 'function') surface.every(1000, check)
  } catch {  }
}

export function regionAt(regions: readonly Region[], px: number, py: number) {
  for (let i = regions.length - 1; i >= 0; i--) {
    const r = regions[i]!
    if (px >= r.x && px < r.x + r.w && py >= r.y && py < r.y + r.h) return r.id
  }
  return null
}

export function pointPx(ev: { x: number; y: number; fine?: { x: number; y: number } }, cellPx: number, rowPx: number) {
  return { px: (ev.fine?.x ?? ev.x + 0.5) * cellPx, py: (ev.fine?.y ?? ev.y + 0.5) * rowPx, isFine: ev.fine !== undefined }
}

export function stepFocus(regions: readonly Region[], from: string | null, dir: 1 | -1) {
  const order = [...regions].sort((a, b) => a.y - b.y || a.x - b.x).map(r => r.id)
  if (order.length === 0) return null
  const i = from === null ? -1 : order.indexOf(from)
  if (i < 0) return dir === 1 ? order[0]! : order[order.length - 1]!
  return order[(i + dir + order.length) % order.length]!
}

export default function SvgHit(props: HitProps, surface: any) {
  current[props.id] = props
  const { Box } = surface.elements
  if (surface.state === undefined) {
    surface.onPointer((ev: any) => {
      const p = current[props.id]
      if (!p) return
      if (ev.type === 'leave') {
        held[p.id] = false
        if ((hovered[p.id] ?? null) !== null) {
          hovered[p.id] = null
          surface.post({ id: p.id, hover: null })
        }
        return
      }
      if (ev.type === 'up') {
        held[p.id] = false
        return
      }
      const { px, py } = pointPx(ev, p.cellPx, p.rowPx)
      const hit = regionAt(p.regions, px, py)
      if (ev.type === 'down') {
        held[p.id] = true
        hovered[p.id] = null
        if (hit !== null) surface.post({ id: p.id, press: hit })
        return
      }
      if (ev.type === 'move' && !held[p.id] && hit !== (hovered[p.id] ?? null)) {
        hovered[p.id] = hit
        surface.post({ id: p.id, hover: hit })
      }
    })
    surface.onKey((ev: any) => {
      const p = current[props.id]
      if (!p) return
      const k = String(ev.key)
      const back = k === 'left' || k === 'up' || (k === 'tab' && ev.shift)
      const fwd = k === 'right' || k === 'down' || (k === 'tab' && !ev.shift)
      if (back || fwd) {
        const next = stepFocus(p.regions, focused[p.id] ?? null, back ? -1 : 1)
        focused[p.id] = next
        surface.post({ id: p.id, focus: next })
        return
      }
      if ((k === 'return' || k === ' ' || k === 'space') && focused[p.id]) surface.post({ id: p.id, press: focused[p.id] })
    })
    watchScheme(props.id, surface)
    surface.setState({ wired: true })
  }
  return <Box key="hit" width={props.cols} height={props.rows} />
}
