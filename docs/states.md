# savepoint states

One state machine decides what the band shows: the state word, the sentence, the facts line, the one action and the motion. No part of the band checks the session on its own. `derive(snapshot)` picks exactly one state, `view(state, snapshot)` gives its words and action, and `transition(prev, next)` names how the band moves between two states (`plugin/hooks/state.ts`). The [states guide](guide-states.md) lists the band text for every state and variant. This spec defines the triggers, priority and timing.

## The snapshot

| Field | Meaning |
|---|---|
| `ctx` | percentage of the way to the compaction point, 0 to 100 and over, or null |
| `cacheLeft`, `cacheTtl` | ms until the prompt cache cools (null when unknown), and its life (5 min or 1 h, or null). Both come from Claude Code's own cache clock when it reports one, else from each reply's token counts by lifetime |
| `isWarming` | a keep-warm ping is running |
| `edits`, `agentEdits` | the chat's own edits and background agents' edits since the last save |
| `uncommitted`, `unchecked` | uncommitted files in repos this session edited; repos whose git status failed |
| `savedAt` | time of the last save, or null |
| `step`, `stepIndex`, `stepCount` | a running job: `saving`, `checking`, `tail`, `compacting`, `clearing`, `seeding`, or null; and its step |
| `isCold`, `isSaveQueued`, `isModelSave`, `modelSaveWhy` | how the running save is written: through a turn, waiting for the current turn, or by the quick-save model because the cache is cold or the chat is short |
| `heldEdits` | a compaction is held until a save |
| `paused` | automatic saves paused: the chat is still past the save point after a compaction, with how full the chat was after compacting |
| `failed` | the last job failed, with its reason |
| `restoredAt`, `restoredFile`, `carriedFrom` | a save was carried into this chat, by a restore or a session hop |
| `suggest` | reserved; always false in this release |
| `isSaveOff` | When to save is Off: no Save due, and no save point facts |
| `isAheadOn` | an automatic mode with Save as you go on: no "saves at {pct}" or "next save at {pct}" fact, because the save point is not the next save |
| `background` | background tasks still running after Claude's turn (`plugin/hooks/working.ts`): `n` running, `finished` the tasks that left the list while others run, counted while each task ends within 90 s of the last (0 otherwise); null when none |
| `savePoint` | the percentage at which saving is due (setting, default 75) |
| `at` | now |

## Priority

`derive` returns the first trigger that holds, in this order:

1. `failed` (fault)
2. `saving`, `checking`, `compacting` (`tail` or `compacting`), `handing-off` (`clearing` or `seeding`) (working)
3. `held`, then `paused` (guard)
4. `restored`, while `restoredAt` is under 8 s old (arrival)
5. `suggest-fresh` (advice; unreachable while `suggest` is false, so it is not shown and the guide omits it; never while background work runs)
6. `save-due`: `ctx >= savePoint` with edits, or with `chatGrew` (no file changes, but no save yet, no size baseline, or the chat grew by `CTX_GROWTH_MIN` since the save), and When to save not Off (`isSaveOff`); then `unsaved`: edits (attention). With background work running they still win; line 2 adds "{n} tasks running", dropped first when narrow. Unsaved never draws an empty save age: with no save it reads "{n} changes, not saved yet." (derive normally sends that case to Unsaved, before the first save)
7. `working`: `background.n > 0` (group working, below Unsaved and above the cache states). The count comes from the main thread's last `classic.Stop` `background_tasks`, updated by `classic.SubagentStart` and `SubagentStop`, corrected once per tick by `$.agent.list()` (3 s deadline); a Stop that lists none clears it. Monitors (watchers such as artifact live updates, `WATCH_TYPES` in `plugin/hooks/working.ts`) are not counted. The state `working` is not the whole `working` group, which also holds saving, checking, compacting and handing-off
8. `warming`; `asleep`: `cacheLeft <= 0` and `ctx >= 30`; `cooling`: `cacheLeft` at or under the cooling lead, 6 min for a 1 h cache and 75 s for a 5 min cache (cache)
9. `saved` (rest), including its Ready forms when nothing is saved yet

Claude working is not a state. While a turn runs, a button press is queued and runs when the turn ends; every state keeps its calm loop.

## Actions

| State | Action |
|---|---|
| failed | Retry |
| held, unsaved | Save |
| save-due | Save now |
| paused | Resume |
| restored, saved after a restore, Ready after a hop, working after a restore or hop | Open save |
| cooling | Keep warm |
| asleep | Compact |
| saving, checking, compacting, handing off, warming, saved, working (no save carried in) | none |

## Timings and constants

| Constant | Value | Use |
|---|---|---|
| `RESTORED_MS` | 8 s | how long `restored` holds after `restoredAt`; the band redraws when it ends |
| `ASLEEP_MIN_CTX` | 30 | `asleep` needs `ctx` at or above this |
| `coolLeadMs(ttl)` | 6 min for a 1 h life, 75 s for a 5 min life | `cooling` starts at this lead; keep warm uses the same lead |
| `isCacheShown` | last half of the life | when the generic cache fact ("next reply slow", "replies slow in {mins}") may show; never in working, guard or cache states. Working has its own fact, "cools in {n}m", only while cooling (`coolsFact`) |
| `SAVE_FORK_MIN_MS` | 2 min | with less than this left, a save is written by the lighter model |
| `EDITS_CAP` | 99 | counts above show as 99+ |
| `FAILED_MS` (`model.ts`) | 10 min | a failure stays on the band until Retry, a later success, or this time elapses |

Line 2 facts are composed per state in `view`; their wording is in the guide.

## Transitions

`transition` returns a move per pair of groups (a cross-fade, a check after work, a shake into a fault, a delayed start for nudges). On the desktop one-shot moves are off (`Scene.isOneShotOn = false`, `plugin/hooks/svg-kit.ts`), because a one-shot replays on every redraw there: the band swaps, and only loops run. With Motion off, every move is an instant swap.

## Tests

`tests/state.test.ts` checks:

- every state is reachable from a snapshot, and each snapshot yields exactly one state;
- priority: a higher group always wins when two triggers hold;
- each pair of groups gets the move `transition` defines;
- reduced motion maps every motion to `still` and every move to `swap`.

## Aura art

Every effect fills the band from its top edge to its bottom edge. Files: `plugin/art/final/<state>-<theme>.svg` and `<state>-still-<theme>.svg`, drawn by `art/gen.mjs`.

| State | Art |
|---|---|
| unsaved | Settling dust: specks fall slowly and gather in a faint layer along the bottom |
| save-due | Bog rising: a murky green body swells from the bottom, slow bubbles climb |
| saving | Mana channel: streams from every height flow into a bright core |
| checking | Lens pass: a lens sweeps across, glints twinkle |
| compacting | Squeeze: chevrons press in from both edges toward one line |
| handing-off | Buff carried out: streaks flow right past a soft bar |
| held | The bog holds its breath: body and bubbles frozen, a slow breath of light |
| paused | Haze: soft fog banks cross slowly, motes hang |
| restored | Rain of arrows, big and small, into a tray glow |
| suggest-fresh | Buff: sparkles rise around a breathing column |
| working | Shimmer: a faint dot grid on the right, a fine shimmer across it and rare bright sparks; one long, random-feeling loop for every task count |
| warming | Embers: a low dark glow along the bottom, embers rising slowly |
| cooling | Drain with snowflakes: a cold body sinks and refills, flakes fall |
| asleep | Dream drift plus frost: rime creeps in from both edges, z's drift up |
| failed | Stun: dizzy stars orbit, jolts flash, a red haze pulses |
| saved | Heal sparkle: crosses gather and rise, glints twinkle |

Light theme uses deeper inks of the same hue (tokens.md).
