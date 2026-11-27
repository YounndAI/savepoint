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

// Deadlines without trusting that the mod runtime has setTimeout: the types
// do not promise it (types/globals.d.ts only declares it). When it is
// missing, $.clock.after (a host timer that can be cancelled) is used; when
// that fails too, there is no deadline and the wait is the host's own.

export const HAS_TIMERS = typeof setTimeout === 'function' && typeof clearTimeout === 'function'

// One line for the diag file, so a desktop run shows which path ran.
export const TIMERS_LINE = HAS_TIMERS ? 'timers: setTimeout present' : 'timers: setTimeout missing, $.clock.after used'

// Calls fn once after ms; the returned function stops it. Looks for
// setTimeout on each call, so a test can take it away.
export function after($: any, ms: number, fn: () => void): () => void {
  if (typeof setTimeout === 'function' && typeof clearTimeout === 'function') {
    const handle = setTimeout(fn, ms)
    return () => clearTimeout(handle)
  }
  try {
    const timer: any = $.clock.after(ms, fn)
    return () => {
      try {
        timer?.cancel?.()
      } catch {}
    }
  } catch {
    return () => undefined
  }
}

// Waits for p at most ms, then goes on; never rejects, and stops its timer.
export async function waitAtMost($: any, p: Promise<unknown>, ms: number): Promise<void> {
  let stop: () => void = () => undefined
  try {
    await Promise.race([p.then(() => undefined, () => undefined), new Promise<void>(done => (stop = after($, ms, done)))])
  } finally {
    stop()
  }
}
