# ADR 0004: Scripts, design render, art generation

Status: accepted (2026-11-30).

Decisions behind non-obvious code, grouped by the file they govern.

## `art/gen.mjs`

- **Aura art fits the desktop band.**
  Decision: Auras use a 360 x 30 viewBox drawn at 768 x 64, animate only through class rules, and use deeper inks of the same hue in the light theme.
  Why: The desktop app drops inline styles, and the band measures 64 px high (measured on the desktop app). Lighter inks alone wash out on a light background.

- **Working aura never visibly repeats.**
  Decision: The Working aura is one long dot-matrix shimmer whose loop periods are never whole multiples of each other, with per-dot phases quantised into a few shared classes.
  Why: Non-multiple periods make the combined cycle run for minutes, so the loop does not look mechanical. Shared phase classes avoid per-dot inline styles, which the desktop drops.

## `design/render/band.ts`

- **Design boards reuse the band's pure helpers.**
  Decision: Boards compose the band as SVG from `hooks/band-pure.ts` and the real modules, with a fixed clock.
  Why: `band.tsx` is JSX on the desktop's native layout and cannot run outside it. A fixed clock keeps the boards stable between renders.

- **Each board is a nested SVG.**
  Decision: Every board picture is nested in its own `<svg>` inside the frame.
  Why: Ids are scoped per picture, but the frame repeats its own defs, so flat composition would collide ids.

## `design/render/hooks.mjs`

- **Render loader matches the mod loader.**
  Decision: The loader resolves extensionless relative imports to `.ts` files and folder imports to `index.ts`.
  Why: The hooks are written for the mod loader's resolution rules, so the renderer must resolve them the same way to load the real plugin code.

- **Tests resolve as if inside the plugin.**
  Decision: For a file in `tests/`, a relative import that is not found is looked up from `plugin/tests/`; `rootDirs` in `tsconfig.json` does the same for the type check.
  Why: The tests run in one folder with the plugin, so they import `../hooks`. See `scripts/test.mjs`.

## `scripts/i18n-check.mjs`

- **Duplicate JSON keys are an error.**
  Decision: The check fails on duplicate keys in any JSON object, comparing keys after decoding escapes.
  Why: `JSON.parse` silently keeps only the last duplicate, and an escaped key such as `"one"` is the same key as `"one"`.

- **Links are reported, never followed.**
  Decision: Files are inspected with `lstat`, and a link is reported instead of followed.
  Why: Following a link could read files outside the repository.

- **Pending translations fail only on release.**
  Decision: A key waiting for translation (`PENDING_KEYS` in `en.ts`) shows in English and is a note, failing only with `--release`.
  Why: Work in progress must not block everyday checks, but nothing untranslated may ship.

- **Pending keys are counted separately.**
  Decision: Pending keys are counted from the source file, not from the validator's problem list.
  Why: The validator stops at `MAX_PROBLEMS`, so a long pending list would spill into "more problems" and fail a non-release check.

## `scripts/protocol-fixture.mjs`

- **Protocol fixture is a hashed copy.**
  Decision: The script writes `tests/fixtures/protocol-yon.ts` as a copy of `protocol.yon` with the source's FNV-1a hash, the same hash as `hashOf` in `hooks/ledger.ts`; `--check` fails when the copy is stale.
  Why: Tests cannot read files, so they need an in-code copy, and the hash is the only way to prove the copy still matches its source.

## `scripts/release-check.mjs`

- **Missing folders fail the check.**
  Decision: The check stays strict whether or not the expected files exist.
  Why: Losing a whole folder must fail the release, not pass it as "nothing to check".

## `scripts/test.mjs`

- **Tests live outside the plugin and run in a copy.**
  Decision: `tests/` sits at the repository root. The script copies `plugin/` and `tests/` into one temporary folder, runs `claude plugin test` there, passes on its output and exit code, and removes only that folder.
  Why: Everything under `plugin/` is installed, and more than a third of its files were tests. `claude plugin test` runs only in a folder with `hooks/hooks.json`. A `hooks/hooks.json` and a manifest at the root, pointing into `plugin/`, would also work, but the repository root would then look like a second savepoint that people could load by mistake, with a manifest to keep in step.
