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

// Background work Claude started that still runs after its turn: the
// Working band state (state.ts). Pure: no engine imports, nothing that takes $.
//
// Sources, newest wins:
// - classic.Stop of the main thread lists background_tasks (id, type shell,
//   subagent, monitor or workflow, status). Its rows, monitors left out
//   (WATCH_TYPES), are the count's base; a Stop that lists none clears
//   everything.
// - classic.SubagentStart and SubagentStop move the subagent part between
//   two Stops.
// - $.agent.list() (polled on the tick while work runs, bounded) gives the
//   live subagent count; shells are not in it.
// "Ended": tasks that left the list while others still run. The count adds
// up while each new end lands inside FINISHED_MS of the last one; it shows
// as a steady look for FINISHED_MS, never a one-shot animation.

export type BgTask = { id: string; type: string }
export type WorkTrack = {
  tasks: BgTask[] // running at the last main Stop
  subDelta: number // SubagentStart minus SubagentStop since that Stop
  polledSubs: number | null // running subagents from the last agent list
  polledAt: number | null
  finishedAt: number | null
  ended: number // tasks that ended since the hold window opened
}

export const FINISHED_MS = 90_000
// A polled agent count older than this gives way to the event count.
export const POLL_FRESH_MS = 45_000
export const AGENT_POLL_MS = 3_000 // the agent list call's deadline

export const emptyTrack = (): WorkTrack => ({ tasks: [], subDelta: 0, polledSubs: null, polledAt: null, finishedAt: null, ended: 0 })

export const DONE_STATUSES: ReadonlySet<string> = new Set(['completed', 'failed', 'killed', 'cancelled', 'canceled', 'stopped', 'error'])

// Watchers wait for something else to change and stay open long after their
// job (artifact live updates, log tails); they are not work, so they never
// hold the band in Working.
export const WATCH_TYPES: ReadonlySet<string> = new Set(['monitor'])

// The running entries of a Stop's background_tasks, watchers left out. A row
// without an id still counts (by position); an unknown status counts as running.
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

// Running now: the Stop's shells and workflows, plus subagents
// from a fresh poll, else from the Stop moved by the events since.
export function workingCount(w: WorkTrack, at: number): number {
  const others = w.tasks.length - subsOf(w.tasks)
  const isFresh = w.polledSubs !== null && w.polledAt !== null && at - w.polledAt <= POLL_FRESH_MS
  const subs = isFresh ? w.polledSubs! : Math.max(0, subsOf(w.tasks) + w.subDelta)
  return others + subs
}

// The band's input: null when nothing runs.
export function backgroundOf(w: WorkTrack, at: number): { n: number; finished: number } | null {
  const n = workingCount(w, at)
  if (n <= 0) return null
  const isFinished = w.finishedAt !== null && at - w.finishedAt < FINISHED_MS
  return { n, finished: isFinished ? Math.max(1, w.ended) : 0 }
}

// k tasks ended at `at`: they join the count while the window is open.
function ended(w: WorkTrack, k: number, at: number): Pick<WorkTrack, 'finishedAt' | 'ended'> {
  const isOpen = w.finishedAt !== null && at - w.finishedAt < FINISHED_MS
  return { finishedAt: at, ended: (isOpen ? w.ended : 0) + k }
}

// A main Stop: its list replaces the base. A task that left the list while
// others still run marks "one finished"; an empty list clears all.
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
  // A start with nothing else running is foreground work inside a turn: the
  // next Stop says whether it outlives the turn.
  if (isStart && before === 0) return w
  const after = workingCount(next, at)
  if (!isStart && after > 0 && after < before) return { ...next, ...ended(w, before - after, at) }
  return next
}

// A polled agent list (rows with a status); null when it failed or stalled.
export function onPoll(w: WorkTrack, running: number | null, at: number): WorkTrack {
  if (running === null) return w
  const before = workingCount(w, at)
  const next: WorkTrack = { ...w, polledSubs: running, polledAt: at }
  const after = workingCount(next, at)
  return after > 0 && after < before ? { ...next, ...ended(w, before - after, at) } : next
}
