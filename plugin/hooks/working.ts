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

export type BgTask = { id: string; type: string }
export type WorkTrack = {
  tasks: BgTask[]
  subDelta: number
  polledSubs: number | null
  polledAt: number | null
  finishedAt: number | null
  ended: number
}

export const FINISHED_MS = 90_000
export const POLL_FRESH_MS = 45_000
export const AGENT_POLL_MS = 3_000

export const emptyTrack = (): WorkTrack => ({ tasks: [], subDelta: 0, polledSubs: null, polledAt: null, finishedAt: null, ended: 0 })

export const DONE_STATUSES: ReadonlySet<string> = new Set(['completed', 'failed', 'killed', 'cancelled', 'canceled', 'stopped', 'error'])

export const WATCH_TYPES: ReadonlySet<string> = new Set(['monitor'])

export function runningTasks(list: unknown): BgTask[] {
  if (!Array.isArray(list)) return []
  return list
    .map((t: any, i): BgTask | null => {
      if (t === null || typeof t !== 'object') return null
      if (DONE_STATUSES.has(String(t.status ?? 'running').toLowerCase())) return null
      const type = String(t.type ?? 'task').toLowerCase()
      if (WATCH_TYPES.has(type)) return null
      return { id: String(t.id ?? `#${i}`), type }
    })
    .filter((t): t is BgTask => t !== null)
}

const subsOf = (tasks: readonly BgTask[]) => tasks.filter(t => t.type === 'subagent').length

export function workingCount(w: WorkTrack, at: number): number {
  const others = w.tasks.length - subsOf(w.tasks)
  const isFresh = w.polledSubs !== null && w.polledAt !== null && at - w.polledAt <= POLL_FRESH_MS
  const subs = isFresh ? w.polledSubs! : Math.max(0, subsOf(w.tasks) + w.subDelta)
  return others + subs
}

export function backgroundOf(w: WorkTrack, at: number): { n: number; finished: number } | null {
  const n = workingCount(w, at)
  if (n <= 0) return null
  const isFinished = w.finishedAt !== null && at - w.finishedAt < FINISHED_MS
  return { n, finished: isFinished ? Math.max(1, w.ended) : 0 }
}

function ended(w: WorkTrack, k: number, at: number): Pick<WorkTrack, 'finishedAt' | 'ended'> {
  const isOpen = w.finishedAt !== null && at - w.finishedAt < FINISHED_MS
  return { finishedAt: at, ended: (isOpen ? w.ended : 0) + k }
}

export function onStop(w: WorkTrack, list: unknown, at: number): WorkTrack {
  const tasks = runningTasks(list)
  if (tasks.length === 0) return emptyTrack()
  const ids = new Set(tasks.map(t => t.id))
  const left = w.tasks.filter(t => !ids.has(t.id)).length
  const keep = { finishedAt: w.finishedAt, ended: w.ended }
  return { tasks, subDelta: 0, polledSubs: null, polledAt: null, ...(left > 0 ? ended(w, left, at) : keep) }
}

export function onSubagent(w: WorkTrack, isStart: boolean, at: number): WorkTrack {
  const before = workingCount(w, at)
  const next: WorkTrack = { ...w, subDelta: w.subDelta + (isStart ? 1 : -1), polledSubs: null, polledAt: null }
  if (isStart && before === 0) return w
  const after = workingCount(next, at)
  if (!isStart && after > 0 && after < before) return { ...next, ...ended(w, before - after, at) }
  return next
}

export function onPoll(w: WorkTrack, running: number | null, at: number): WorkTrack {
  if (running === null) return w
  const before = workingCount(w, at)
  const next: WorkTrack = { ...w, polledSubs: running, polledAt: at }
  const after = workingCount(next, at)
  return after > 0 && after < before ? { ...next, ...ended(w, before - after, at) } : next
}
