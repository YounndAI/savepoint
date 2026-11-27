# savepoint tokens (single source)

One table drives the band shell, the state word, the icon and the aura art. Nothing else may introduce a state colour.

## Per state (dark theme)

| State | Hue (word, icon, aura accent) | Band background | Band edge | Aura effect | Icon (same metaphor, 16 px) |
|---|---|---|---|---|---|
| unsaved | #cfc4b4 | #16140f | #4a4336 | Settling dust | dust ring, core breathing |
| save-due | #a7c98f | #111710 | #3e5a33 | Bog rising | bubble rising |
| saving | #c3b8ff | #13121c | #4a4378 | Mana channel | core with an orbiting mote |
| checking | #b9c4ff | #11141c | #3f4a78 | Lens pass | lens |
| compacting | #9fd0d6 | #0f1719 | #33585d | Squeeze | chevrons squeezing |
| handing-off | #d3b3ff | #15111c | #5a4380 | Buff carried out | arrow out past a bar |
| held | #a7c98f | #111710 | #3e5a33 | Bog holds its breath | pause on a bubble |
| paused | #a9adb8 | #141518 | #44474f | Haze: fog banks crossing slowly | two pause bars |
| restored | #9fe0b8 | #0f1913 | #2f6a48 | Rain of arrows | arrow into a tray |
| suggest-fresh | #b3a6ff | #14121f | #4b4290 | Buff | sparkle and star |
| working | #a4acff | #12131f | #424a8c | Shimmer: faint dot grid, fine shimmer, rare sparks | 3 x 3 dot grid, dots twinkling, a brighter spark in the centre |
| warming | #f08a3c | #1a110c | #6a3418 | Embers | flame |
| cooling | #a9c3d6 | #10161b | #3b5566 | Drain with snowflakes | small snowflake |
| asleep | #7cc4ff | #0e1820 | #2f5c80 | Dream drift plus frost | z with frost |
| failed | #e89a92 | #1c1111 | #6a3a36 | Stun, staggered | crack |
| saved | #e6e8ee | #131416 | #4a4d55 | Heal sparkle with anticipation | check that pops |

held is green (the save-due family), never amber. There is no amber state colour.

## Light theme rule

- Band background: the hue mixed 90% toward white.
- Band edge: the hue mixed 50% toward white.
- Word and icon: the hue mixed 42% toward black (must reach 4.5:1 on the background). Exception: saved's near-white hue only reaches about 3.6:1 this way; use #4a4d55 (its dark edge colour) for the saved word and icon in light theme. Checked by `plugin/tests/state.test.ts`: checking reaches only 4.48:1 at 42%, so where 42% misses, the word darkens in 2% steps until it reaches 4.5:1 (`plugin/hooks/theme.ts`).
- Light band shadow: 0 1px 0 rgba(0,0,0,.08), 0 6px 18px rgba(0,0,0,.10).
- Page background (canvas mocks only): #111113 dark, #f4f4f6 light.
- Aura art: deeper inks of the same hue, never just dimmer.

## Shared

One kit palette (`plugin/hooks/svg-kit.ts` `palette`) is the source for the band's controls and text, the drawer and the dock. `plugin/hooks/theme.ts` `SHARED` repeats its accent, text and dim values for the band's native text. One accent everywhere: indigo.

| Token | Dark | Light | Use |
|---|---|---|---|
| accF | #5563ee | #4352e0 | primary fill (Save now, a primary icon, a picked segment, a toggle that is on) |
| acc | #9aa3ff | #3a49d1 | accent text, focus ring, links |
| accM | #3d4170 | #c5caf3 | muted accent (chart bars that are not picked) |
| t1 / t2 / t3 | #ececef / #a9a9b3 / #959ab0 | #1d1d20 / #55555e / #565b74 | text, dim text, captions |
| ctl / ctlE | #25272d / #3b3e46 | #ffffff / #cfd2da | a normal control and its edge |
| hov | rgba(255,255,255,.07) | rgba(0,0,0,.05) | hover fill |
| ok / warn | #74e8a6 / #fda4af | #13803f / #b8163f | success flash, a press-twice confirmation or an error |
| onAcc | #ffffff | #ffffff | text and a toggle knob on the accent |

- Buttons (`pill`): 28 px high, 8 px corners, an edge on normal buttons, the kit shadow (`shadowDefs`) on normal and primary. Band icon buttons use the same shape. They are 28 px square, with a 14 px icon drawn at the kit's stroke width.
- Hover: the `hov` fill. On the band it is drawn into the strip picture and its name shows on line 2 for 3 s (the desktop did not repaint a separate hover picture).
- A flash is green with a check only when it reports success (`isGoodFlash`); a failure is a plain label.
- Press twice (continue, Delete, Uninstall): the second press must come within 20 s (`HOP_ARM_MS`); the confirmation prompt is drawn in the warn colour.
- Band shell: radius 10, 1 px edge in the state edge colour.
