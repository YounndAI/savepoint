# Accessibility

savepoint's band moves, changes colour and sits where you look most. These are the rules that keep it usable for everyone. They have not been checked by an outside accessibility audit.

## Reduced motion

- Turn **Motion** Off in Settings, Look to keep everything still. The band art also follows your system's reduced-motion setting. Each art file has a `prefers-reduced-motion` rule. The drawer and dock follow only the Motion setting.
- With reduced motion, every state shows its still art (`plugin/art/final/*-still-*.svg`), nothing breathes, drifts or shakes, and every state change is an instant swap.
- Colours, words and icons still change to signal the new state.
- For a plain band, turn **Background art** Off to remove the aura entirely.

## Colour is never the only cue

- Every state has its own **word** (Saved, Save due, Cooling...), **sentence**, **second line** and **icon**.
- States in the same colour family say different things: Save due and Held are both green but read "Save due" and "Held", with different icons and actions.
- The auras also differ in shape and behaviour (rising, settling, drifting, twinkling, cracking), so they can be told apart in greyscale.
- The aura stays on the right side of the band, behind a fade, so the words always sit on the plain band.

## Contrast

- Text is designed to reach at least 4.5:1 against its background, in dark and light themes.
- In the light theme, state words and icons use the state hue mixed 42% toward black. The near-white Saved hue only reaches about 3.6:1 that way, so it uses #4a4d55 instead.
- Primary buttons are solid: light pill with dark text in the dark theme, dark pill with white text in the light theme.

## Layout

- The icon buttons sit in a fixed strip on the right: the main action and Menu, plus Hide and GitHub while the drawer is open. A state change never moves them, so you do not have to hunt for a control. Hovering over one shows what it does in the band's text line.
- There is one main action at a time, sometimes with one quieter secondary action.

## Screen readers

Screen reader support is a known limitation. The band, drawer and dock are drawn pictures with alt text for the state; how that text reaches assistive technology depends on Claude Code. Every action also has a [command](commands.md) you can type.

## Feedback

If something is hard to read or use, please open an issue. See [CONTRIBUTING](../CONTRIBUTING.md).
