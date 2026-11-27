# Stagger system (aura entry)

Every state's art enters as a sequence, never as a block. One rule for all states, built into each SVG, so the engine still only swaps files.

## Order

Elements are sorted into four groups and enter in this order:

1. **Glow**: the tint rect, the depth gradients and any large soft gradient shape (radius 6 or more), plus the entry bloom.
2. **Main shapes**: the state's body (waves, cracks, the moon, rings, threads, or any path or shape that is not a particle).
3. **Particles**: dust, bubbles, motes, z's, sparks (circles of radius 1.5 or less, and `<use>` glyphs).
4. **Accents**: twinkles, frost glints, snowflakes (anything whose animation is a `-tw`, `-gl` or `-sf` layer).

## Timing

- Group start = the state's fade delay + group index x 50 ms (glow 0, shapes +50, particles +100, accents +150).
- Within a group, elements enter 15 ms apart, capped at 8 steps (120 ms). This keeps a large set of particles from appearing all at once.
- Each element fades from 0 to 1 over the state's fade duration with cubic-bezier(.3,.1,.3,1).
- Fade delay and fade duration per state come from the entry table in transitions.md (unsaved 0 / 0.4 s, save-due 0.6 / 0.9 s, saving 0 / 0.12 s, saved 0 / 0.3 s, cooling 0 / 0.4 s, asleep 0.1 / 0.9 s, suggest-fresh 0.45 / 1.1 s).
- The bloom keeps its own timing from the same table and sits under group 1.
- Looping layers keep their negative delays: they are already in motion when their wrapper fades in.

## Markup

Each top-level layer inside the fade mask is wrapped once:

```xml
<g class="<stem>-e" style="animation-delay:<start>s"> ...layer... </g>
```

with `.<stem>-e{animation:<stem>-e <fade>s cubic-bezier(.3,.1,.3,1) both}` and `@keyframes <stem>-e{0%{opacity:0}100%{opacity:1}}`. The wrapper animates only opacity, leaving the layer's own transform intact.

## Exceptions

- **working** does not stagger: every layer shares delay 0 and one 0.3 s fade from 50% opacity (`art/gen.mjs`, Shimmer). The grid, shimmer and sparks are on screen from the first frame.
- **saved** adds an anticipation phase before group 1: a ring and eight saving-coloured motes pull inward to the bloom centre over 0 to 0.5 s (motes 15 ms apart), the flash contracts to 0.18 at 0.43 s, then the bloom and burst open at 0.5 s. It plays once and rests on its final frame.
- **failed** keeps its own one-shot choreography, now staggered on the same grid: tint 0, glow +50 ms, cracks +100 / +160 / +220 / +280 ms, jolt at 290 ms, shards follow their crack (+140 ms), sinking motes from 700 ms.
- Reduced motion: the still files carry no entry animation; the swap is instant.
