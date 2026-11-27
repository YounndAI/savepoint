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

// Pill tabs. The mods API has no tab element, so this Client draws one with
// fixed-width cells: desktop text is proportional, so nothing is aligned to
// text width.
// A press posts { id, tab } to the hooks module; tab is ids[i] when ids is
// given (the label otherwise), so no shown words travel back. With ids,
// `active` is an id too: the highlight, the press check and the element keys
// all go by id, so two tabs with the same translated label stay apart. Inside a Client
// position="relative" is ignored: every absolute child names its top.

type TabsProps = { id: string; tabs: string[]; ids?: string[]; active: string; text: string; dim: string; fill: string; cell?: number }

export const TAB_CELL = 12.5

const current: Record<string, TabsProps> = {}

// Pure: which tab a column falls in.
export function tabAt(tabs: readonly string[], x: number, cell = TAB_CELL) {
  const i = Math.floor(x / cell)
  return i >= 0 && i < tabs.length ? (tabs[i] ?? null) : null
}

// Pure: the highlighted tab's index; by id when ids are given, never by label.
export function activeIndex(p: Pick<TabsProps, 'tabs' | 'ids' | 'active'>) {
  return p.ids ? p.ids.indexOf(p.active) : p.tabs.indexOf(p.active)
}

export default function Tabs(props: TabsProps, surface: any) {
  current[props.id] = props
  const { Box, Text } = surface.elements
  const cell = props.cell ?? TAB_CELL
  if (surface.state === undefined) {
    surface.onPointer((ev: any) => {
      if (ev.type !== 'down') return
      const p = current[props.id]
      if (!p) return
      const i = Math.floor(ev.x / (p.cell ?? TAB_CELL))
      const label = tabAt(p.tabs, ev.x, p.cell ?? TAB_CELL)
      if (label === null) return
      const tab = p.ids ? p.ids[i] : label
      if (tab === undefined || tab === p.active) return
      surface.post({ id: p.id, tab })
    })
    surface.setState({ wired: true })
  }
  const at = activeIndex(props)
  return (
    <Box key="tabs" flexDirection="row" height={1} width={props.tabs.length * cell}>
      {at >= 0 ? (
        <Box key="pill" position="absolute" top={0} left={at * cell} width={cell} height={1} borderStyle="round" borderColor={props.fill} backgroundColor={props.fill} />
      ) : null}
      <Box key="labels" position="absolute" top={0} left={0} flexDirection="row">
        {props.tabs.map((t, i) => (
          <Box key={`t-${props.ids?.[i] ?? t}`} width={cell} flexDirection="row" justifyContent="center">
            <Text bold={i === at || undefined} color={i === at ? props.text : props.dim} wrap="truncate-end">{t}</Text>
          </Box>
        ))}
      </Box>
    </Box>
  )
}
