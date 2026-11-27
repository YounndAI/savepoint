# Design sources

Every file here is drawn by the mod's own code, so the design cannot drift from what ships. Regenerate after any change to the scenes or the palette.

| What | Where | Made by |
|---|---|---|
| Tokens, machine | `tokens.json` | `render/tokens.ts` from `plugin/hooks/theme.ts` and `plugin/hooks/svg-kit.ts` `palette()` |
| Tokens, human | `../docs/tokens.md` | by hand |
| Boards (drawer, settings dock, onboarding) | `boards/*.svg` | `render/boards.ts` from `drawerScene`, `paneScene`, `setupScene` |
| Band sheet (every COPY row, usage row 80/95, 820 and 575 px) | `boards/band-*.svg` | `render/band.ts`: band.tsx layout recomposed as SVG from `view()`, `tone()`, `plugin/art/final`, `usageScene` |
| State art and icons | `../plugin/art/final/` | `../art/gen.mjs` |
| State rules | `../docs/states.md`, `../docs/stagger.md`, `../docs/transitions.md` | by hand |

## Regenerate

Run from the repo root (Node 22.18 or newer):

```sh
node --import ./design/render/reg.mjs design/render/tokens.ts
node --import ./design/render/reg.mjs design/render/boards.ts
node --import ./design/render/reg.mjs design/render/band.ts
node art/gen.mjs plugin/art/final
```

The boards show sample data, never real saves. Motion is off, so each board is a still. The band uses native layout in `plugin/hooks/band.tsx`, so `render/band.ts` recomposes it: it copies band.tsx's pure layout helpers (keep both copies in sync) and draws motion-off stills with sample values (480k, Chat 50% full, 16 changes, 3 files not committed, saved 14m ago, save point 75%, usage resets 16:40). Text is SVG text at band.tsx's measured 12.5 px Segoe UI, so wrapping is approximate.

## Band sheet

- `band-sheet-dark.svg`, `band-sheet-light.svg`: every board below, both widths side by side. Built locally by `render/band.ts` and not kept in git (over the plugin directory size limit).
- `boards/band-<row>-<scheme>-<width>.svg`: one per COPY row (`ready` ... `failed-unknown`) plus `usage-80` and `usage-95`, and the band-with-work boards (`band-working-cooling`, `band-working-finished`, `band-save-due-with-work`, `band-unsaved-with-work`), scheme `dark` or `light`, width `820` or `575`.

## Boards

- [`drawer-narrow-dark.svg`](boards/drawer-narrow-dark.svg)
- [`drawer-narrow-light.svg`](boards/drawer-narrow-light.svg)
- [`drawer-wide-dark.svg`](boards/drawer-wide-dark.svg)
- [`drawer-wide-light.svg`](boards/drawer-wide-light.svg)
- [`onboarding-done-dark.svg`](boards/onboarding-done-dark.svg)
- [`onboarding-done-light.svg`](boards/onboarding-done-light.svg)
- [`onboarding-step-1-dark.svg`](boards/onboarding-step-1-dark.svg)
- [`onboarding-step-1-light.svg`](boards/onboarding-step-1-light.svg)
- [`onboarding-step-2-dark.svg`](boards/onboarding-step-2-dark.svg)
- [`onboarding-step-2-light.svg`](boards/onboarding-step-2-light.svg)
- [`onboarding-step-3-dark.svg`](boards/onboarding-step-3-dark.svg)
- [`onboarding-step-3-light.svg`](boards/onboarding-step-3-light.svg)
- [`onboarding-step-4-dark.svg`](boards/onboarding-step-4-dark.svg)
- [`onboarding-step-4-light.svg`](boards/onboarding-step-4-light.svg)
- [`onboarding-step-5-dark.svg`](boards/onboarding-step-5-dark.svg)
- [`onboarding-step-5-light.svg`](boards/onboarding-step-5-light.svg)
- [`onboarding-step-6-dark.svg`](boards/onboarding-step-6-dark.svg)
- [`onboarding-step-6-light.svg`](boards/onboarding-step-6-light.svg)
- [`onboarding-step-7-dark.svg`](boards/onboarding-step-7-dark.svg)
- [`onboarding-step-7-light.svg`](boards/onboarding-step-7-light.svg)
- [`onboarding-wide-done-dark.svg`](boards/onboarding-wide-done-dark.svg)
- [`onboarding-wide-done-light.svg`](boards/onboarding-wide-done-light.svg)
- [`onboarding-wide-step-1-dark.svg`](boards/onboarding-wide-step-1-dark.svg)
- [`onboarding-wide-step-1-light.svg`](boards/onboarding-wide-step-1-light.svg)
- [`onboarding-wide-step-2-dark.svg`](boards/onboarding-wide-step-2-dark.svg)
- [`onboarding-wide-step-2-light.svg`](boards/onboarding-wide-step-2-light.svg)
- [`onboarding-wide-step-3-dark.svg`](boards/onboarding-wide-step-3-dark.svg)
- [`onboarding-wide-step-3-light.svg`](boards/onboarding-wide-step-3-light.svg)
- [`onboarding-wide-step-4-dark.svg`](boards/onboarding-wide-step-4-dark.svg)
- [`onboarding-wide-step-4-light.svg`](boards/onboarding-wide-step-4-light.svg)
- [`onboarding-wide-step-5-dark.svg`](boards/onboarding-wide-step-5-dark.svg)
- [`onboarding-wide-step-5-light.svg`](boards/onboarding-wide-step-5-light.svg)
- [`onboarding-wide-step-6-dark.svg`](boards/onboarding-wide-step-6-dark.svg)
- [`onboarding-wide-step-6-light.svg`](boards/onboarding-wide-step-6-light.svg)
- [`onboarding-wide-step-7-dark.svg`](boards/onboarding-wide-step-7-dark.svg)
- [`onboarding-wide-step-7-light.svg`](boards/onboarding-wide-step-7-light.svg)
- [`settings-about-dark.svg`](boards/settings-about-dark.svg)
- [`settings-about-doctor-dark.svg`](boards/settings-about-doctor-dark.svg)
- [`settings-about-doctor-light.svg`](boards/settings-about-doctor-light.svg)
- [`settings-about-light.svg`](boards/settings-about-light.svg)
- [`settings-about-narrow-dark.svg`](boards/settings-about-narrow-dark.svg)
- [`settings-about-narrow-light.svg`](boards/settings-about-narrow-light.svg)
- [`settings-about-wide-dark.svg`](boards/settings-about-wide-dark.svg)
- [`settings-about-wide-light.svg`](boards/settings-about-wide-light.svg)
- [`settings-continue-dark.svg`](boards/settings-continue-dark.svg)
- [`settings-continue-light.svg`](boards/settings-continue-light.svg)
- [`settings-cost-dark.svg`](boards/settings-cost-dark.svg)
- [`settings-cost-light.svg`](boards/settings-cost-light.svg)
- [`settings-history-dark.svg`](boards/settings-history-dark.svg)
- [`settings-history-light.svg`](boards/settings-history-light.svg)
- [`settings-judge-dark.svg`](boards/settings-judge-dark.svg)
- [`settings-judge-key-none-dark.svg`](boards/settings-judge-key-none-dark.svg)
- [`settings-judge-key-none-light.svg`](boards/settings-judge-key-none-light.svg)
- [`settings-judge-key-set-dark.svg`](boards/settings-judge-key-set-dark.svg)
- [`settings-judge-key-set-light.svg`](boards/settings-judge-key-set-light.svg)
- [`settings-judge-light.svg`](boards/settings-judge-light.svg)
- [`settings-look-dark.svg`](boards/settings-look-dark.svg)
- [`settings-look-light.svg`](boards/settings-look-light.svg)
- [`settings-lyt-dark.svg`](boards/settings-lyt-dark.svg)
- [`settings-lyt-light.svg`](boards/settings-lyt-light.svg)
- [`settings-lyt-narrow-dark.svg`](boards/settings-lyt-narrow-dark.svg)
- [`settings-lyt-narrow-light.svg`](boards/settings-lyt-narrow-light.svg)
- [`settings-lyt-wide-dark.svg`](boards/settings-lyt-wide-dark.svg)
- [`settings-lyt-wide-light.svg`](boards/settings-lyt-wide-light.svg)
- [`settings-saving-dark.svg`](boards/settings-saving-dark.svg)
- [`settings-saving-light.svg`](boards/settings-saving-light.svg)
- [`settings-saving-wide-dark.svg`](boards/settings-saving-wide-dark.svg)
- [`settings-saving-wide-light.svg`](boards/settings-saving-wide-light.svg)
- [`settings-younndai-dark.svg`](boards/settings-younndai-dark.svg)
- [`settings-younndai-light.svg`](boards/settings-younndai-light.svg)
- [`settings-younndai-narrow-dark.svg`](boards/settings-younndai-narrow-dark.svg)
- [`settings-younndai-narrow-light.svg`](boards/settings-younndai-narrow-light.svg)
- [`settings-younndai-wide-dark.svg`](boards/settings-younndai-wide-dark.svg)
- [`settings-younndai-wide-light.svg`](boards/settings-younndai-wide-light.svg)
