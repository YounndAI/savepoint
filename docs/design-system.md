# Design system

A summary of how the band is designed, for building the mod, adding a state, or making material about it. The detailed specs are the source; this page points to them. Where this page and a spec differ, the spec wins.

| Spec | Owns |
|---|---|
| [states.md](states.md) | The state machine: snapshot, priority, triggers, actions, transitions |
| [tokens.md](tokens.md) and `design/tokens.json` | Every state colour, the light theme rule, shared colours |
| [transitions.md](transitions.md) | Each state's entry flourish |
| [stagger.md](stagger.md) | Order and timing of aura entry |
| [aura-recipe.md](aura-recipe.md) | How aura art is layered |
| `design/README.md`, `design/boards/` | The design boards, drawn by the real code (`design/render/` holds the generators) |
| `plugin/art/final/` | Engine-ready art: aura, still and icon per state and theme |

## The band

Two lines inside a rounded box (radius 10, 1 px edge in the state's edge colour, soft outer shadow). From left to right: the state icon (16 px), the bold state word in its hue, the sentence, and a dimmer second line below it. On the right sit the aura and a fixed strip of icon buttons: the main action and Menu, plus Hide and GitHub while the drawer is open.

The engine draws the box, text and button hit areas natively. The aura, the icon, the pill fill and its shadow, the icon buttons and the band shadow are SVG.

## Tokens

One table drives the shell, word, icon and aura. Nothing else may introduce a state colour.

- **Dark**: each state has a hue (word, icon, aura accent), a band background and an edge colour.
- **Light**: background is the hue mixed 90% toward white; edge 50% toward white; word and icon 42% toward black, which must reach 4.5:1. Saved is the exception and uses #4a4d55.
- **Shared**: one kit palette for band, drawer and dock (`plugin/hooks/svg-kit.ts`). There is one accent, tuned per theme: indigo #5563ee fill and #9aa3ff text (dark), and a deeper #4352e0 fill and #3a49d1 text (light) so white text on the fill and the fill on a light band both keep their contrast. Text uses #ececef / #a9a9b3 (dark) and #1d1d20 / #55555e (light). Buttons have 8 px corners, an edge on normal ones and the kit shadow. Full table: tokens.md, Shared.
- **Rules**: Held is green (the Save due family), never amber. There is no amber state colour. The one accent marks selection and links; state colours stay fixed.

## Motion rules

- One state machine owns motion. Motion starts and stops with its state and never shifts layout.
- Everything breathes slowly; particles are sparse and tiny; only the right side moves. Working is the exception: a dot grid with a fine shimmer and rare sparks, no particles or signature element.
- Looping layers use negative delays, so a state is already in motion when it appears.
- Motion keeps its calm loop while Claude is replying; a reply only queues presses (`isAnimated` ignores `isWorking`).
- Reduced motion: still art, instant swaps, no animation.
- One-shot animations (slides, cross-fades, the check, the shake) are off on the desktop: a one-shot replays on every redraw there (`Scene.isOneShotOn = false`). Only loops run: the aura, the spinner (900 ms), the save-due breath (2400 ms) and the text caret.

## Drawer and dock

The drawer and the settings dock are drawn from one kit (`plugin/hooks/svg-kit.ts`): bento cards that let the band art show through, one icon set, one picture per view with hover, press and focus marks drawn into it, and click regions that never sit over a native control. Tooltips in the drawer show in the band's text line; in the dock they never cover another control.

## Stagger

Aura elements enter in four groups: glow, main shapes, particles, accents. Each group starts 50 ms after the previous one (plus the state's fade delay); inside a group, elements trickle in 15 ms apart, capped at 8 steps. Fades are opacity only, with cubic-bezier(.3,.1,.3,1). Saved adds an inward anticipation before its bloom; Failed keeps its own staggered one-shot. See [stagger.md](stagger.md).

## Aura recipe

Each aura is a 12:1 SVG (viewBox 0 0 360 30) drawn exactly as tall as the band (64 px on desktop) and as wide as the band, anchored right, so its effect always fills the band from top to bottom. A fade mask leaves the left 45% of the art untouched, and a second fade in band pixels keeps the text clear on narrow bands. Back to front: a breathing tint in the state hue; a depth gradient that gives the state its body (from below, settling, or at the edges); 8 to 14 tiny particles with staggered negative delays; and one signature element per state. No grain layer. See [aura-recipe.md](aura-recipe.md).

## How to add a state

1. **Spec it** in [states.md](states.md): meaning, trigger, priority group, what the band shows, one action, motion, how it ends, and its transitions. Add a test case.
2. **Colour it** in [tokens.md](tokens.md) and `design/tokens.json`: hue, background, edge, aura effect and icon metaphor. Check light-theme contrast reaches 4.5:1; pick an override if not.
3. **Draw the aura** following the recipe: dark and light, plus still versions for reduced motion. Prefix every id, class and keyframe with `<state>-<theme>` so files never collide. Add the entry block ([transitions.md](transitions.md)) and stagger wrappers ([stagger.md](stagger.md)).
4. **Draw the icon** at 16 px with the same metaphor as the aura, dark and light, with a reduced-motion rule.
5. **Add copy**: word, sentence and facts line, in `plugin/hooks/state.ts` `view`.
6. **Render it on the boards** (`design/render/`) and, for the README, add a preview to `assets/readme/`.
7. **Check**: the art parses, references resolve, motion respects reduced motion, and the layout never shifts when the state changes.
