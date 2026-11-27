# savepoint transitions spec (aura layer)

## Entry flourish in the incoming art

The engine replaces the entire SVG. When the new SVG mounts, its animations start from the beginning. Each state's art carries a one-shot entry in its first second. Nothing in the engine changes.

On the desktop, one-shot animations are off (`Scene.isOneShotOn = false` in `plugin/hooks/svg-kit.ts`), because a one-shot replays on every redraw there. The entry block below applies where one-shots run.

## The entry block (added to each animated art)

- `<P>-in`: a wrapper `<g>` around the aura body, inside the fade mask. It animates opacity from 0 to 1, once, with fill both. The looping layers keep their negative delays, so the motion is already running when it shows.
- `<P>-bl`: an ellipse (cx 290, cy 15, rx 52, ry 15) with a radial gradient in the incoming hue. It animates once: opacity 0 to peak to 0, scale from .45 through 1.08 to 1.2, plus an optional vertical start offset.
- Easing: the fade uses cubic-bezier(.3,.1,.3,1); the bloom uses cubic-bezier(.2,.7,.25,1).

| Incoming state | Group (states.md) | Fade delay | Fade | Bloom peak | Bloom start | Bloom | Feel |
|---|---|---|---|---|---|---|---|
| unsaved | Attention | 0 | 0.4 s | .25 | centre | 0.8 s | quiet |
| save-due | Attention | 0.6 s | 0.9 s | .55 | from below, 4 px | 1.3 s | the bog rises in after the 600 ms wait |
| saving | Working | 0 | 0.12 s | .60 | centre | 0.7 s | quick, matches the 120 ms cross-fade |
| working | Working | 0 | 0.3 s | n/a | n/a | n/a | partial entry: fades from 50% to full, no rise, no bloom; the grid is on screen from the first frame |
| saved | Rest | 0 | 0.3 s | .85 | centre | 1.0 s | bright heal bloom next to the 1 s check |
| cooling | Cache | 0 | 0.4 s | .45 | from above, 2 px | 1.1 s | cold settles in |
| asleep | Cache | 0.1 s | 0.9 s | .35 | from above, 3 px | 1.6 s | slow, so cooling drains into the dream |
| suggest-fresh | Advice | 0.45 s | 1.1 s | .70 | centre | 1.5 s, starts at 0.35 s | the buff blooms in after the wait |
| failed | Fault | built in | 0.9 s tint | n/a | n/a | n/a | anticipation, one 300 ms shake, rest |

## Main sequences

- save-due to saving to saved to unsaved: green rises in late, violet-silver snaps in, silver-white blooms (with the check), then warm grey eases in quietly.
- cooling to asleep: blue-grey hands over to slate blue through a slow fade, so there is no hard cut.
- saving to failed: the violet channel cuts out, the red glow gathers for 80 ms, then the crack hits and shakes once and the band rests. Nothing loops after about 2.6 s apart from a 9.3 s breath of the tint.

## Reduced motion

The engine shows the `-still-` art and every transition is an instant swap. The still files have no animation at all.

## Engine notes

- No engine change is needed. The SVG must remount whenever the state changes. The swap already remounts it.
- By design, setting the same state again without remounting the SVG does not replay the entry animation.
