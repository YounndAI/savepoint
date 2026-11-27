# Aura recipe

How savepoint builds a state's aura art. The art comes from one generator, `art/gen.mjs`.

## The frame

- The art is 12:1 (`viewBox="0 0 360 30"`) and every effect fills it from the top edge to the bottom edge.
- The band draws it in a sandboxed frame (`isInteractive`) at the band's own width and exactly the band's height (64 px): `slice` on a band narrower than 12:1, `meet` on a wider one, right-anchored, so the band's width never moves the art.
- A fade keeps the left side plain, so the words sit on the band, and a second fade in band pixels keeps them clear on a narrow band. Where the words end is measured by their drawn width, not their character count, so Chinese, Japanese and Korean lines fade where they actually end. Minute counts are measured as two digits, so a ticking clock keeps the same picture.
- The frame reloads only when the picture changes, so loops never restart on a redraw.
- Every animation is a `<style>` class rule; the desktop drops inline styles.
- Dark uses the hue with lighter highlights; light uses deeper inks of the same hue.

## Layers, back to front

1. **Tint:** a horizontal gradient in the state's hue, rising from nothing under the words to full strength at the right edge. It breathes slowly, ease-in-out.
2. **Depth:** a vertical gradient that gives the state its body: heat glows up from the bottom, silt settles at the bottom, frost gathers on the top and bottom edges.
3. **Particles:** a few tiny shapes with staggered negative animation delays, so they are already mid-motion when the art appears. Each particle fades in, holds, and fades out over a slightly different duration.
4. **One signature element per state:** for example snowflakes that turn slowly, glints that twinkle only in a short window of a long loop, or a heartbeat trace revealed by a moving mask.

Working is the exception: Shimmer is a faint dot grid on the right with a fine shimmer and rare sparks, built in `art/gen.mjs`, not from these layers.

No grain texture is drawn.

## Why it works

- Only the right side moves, so the art never competes with the words.
- Everything breathes slowly, and particles are sparse and tiny.
- Negative delays mean there is no start-up moment: the state is already there.
- Each state differs in hue, in body and in particle behaviour, so it reads at a glance even in greyscale.
