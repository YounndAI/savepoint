# ADR 0003: Tests and fixtures

Status: accepted (2026-11-30).

Decisions behind non-obvious code, grouped by the file they govern.

## `tests/app-scheme.test.ts`

- **Match follows the app, not the OS.** Decision: Appearance Match reads the desktop app's light or dark mode through a Client's matchMedia, with the /config row as a fallback. Why: The band lives inside the app, so it must match the app even when the app's theme differs from the operating system's.

## `tests/art.test.ts`

- **Crop the aura from the left.** Decision: Below a 12:1 ratio the aura keeps its full height and crops its faded left side. Why: Scaling it down would leave a short strip of art; the left side is faded, so losing it costs nothing visible.

- **One concrete colour scheme for the art.** Decision: The art sets a single concrete color-scheme on a transparent background. Why: It renders in a sandboxed frame, which needs one concrete scheme to draw correctly.

## `tests/band-btns.test.ts`

- **Hover ring drawn into the strip.** Decision: The hover ring is part of the strip picture, not a separate picture. Why: The desktop app leaves a separate hover picture on screen after the pointer moves away.

## `tests/band-flow.test.tsx`

- **Test supplies aura art.** Decision: The test passes its own state art. Why: The test kit's file system has no art folder.

- **Wide band so hover could move the fade.** Decision: The test uses 180 columns. Why: At narrower widths the fade is pinned at its cap and a hover could not move it, so the test would prove nothing.

## `tests/band-text.test.ts`

- **Each band line says something new.** Decision: Line 1 holds the state word and a sentence that does not repeat it, line 2 holds facts only, and the last line shows only blockers not shown elsewhere, never in working states. Why: The band has very little room, so any repeated word or fact pushes out information the user needs.

- **Tests use the real band assembly.** Decision: The tests build band text with bandWordsOf and bandTextOf, the functions the band draws with. Why: A copy of the assembly in the test would drift from the real band and pass while the band is wrong.

- **English button widths stay fixed.** Decision: English native button widths must equal the formula used before localization. Why: Adding languages must not change the English layout.

## `tests/cache.test.ts`

- **Animations as class rules.** Decision: Rim motions are CSS class rules, never inline style animations. Why: Inline style animations did not run on the desktop app.

- **Open band stays under the height cap.** Decision: The open band, including border, padding, header rows and the 8-row drawer, stays at or under 227 px. Why: The desktop caps the band at about 247 px (12 rows); 20 px of slack keeps it from scrolling.

## `tests/doctor.test.ts`

- **Read the run log from disk.** Decision: The test reads the run log file the mod wrote instead of in-memory state. Why: The mod runs in its own module instance, so the test cannot see its memory.

## `tests/drawer-width.test.ts`

- **Labels cut rather than overrun.** Decision: Buttons are sized from their labels, fixed-width tiles use short forms, and text that still does not fit is cut with an ellipsis; English keeps its sizes. Why: Translated labels vary widely in length, and text running into the switch or icon beside it is worse than a cut.

## `tests/effort.test.ts`

- **Only measured versions are cache-safe.** Decision: An effort change counts as cache-safe only for model versions where it was measured. Why: Whether it breaks the prompt cache differs per version and cannot be assumed.

- **A fresh session still counts as early.** Decision: About 115k tokens still counts as early, so the request is routed. Why: A fresh Claude Code session already reads about 115k tokens before any conversation.

- **Routing stops at 150k.** Decision: A warm Haiku cache never lifts the 150k routing limit. Why: Past that size a routed request re-reads too much context for the saving to be worth it.

- **Old run-log tallies are ignored.** Decision: Tallies without a version field are ignored. Why: They were written before the tally counted model picks, when effort was stored under the same key, so they mean something else.

## `tests/fixtures/engine-host.ts`

- **Closing press removes the layer first.** Decision: When a press closes the menu, the harness removes the layer before the release event. Why: This is what the desktop app does, and tests must see the same order.

## `tests/fixtures/idle-host.ts`

- **Time passes by moving stored times back.** Decision: The host moves every stored time into the past instead of moving a clock. Why: The plugin reads the real clock, which the test sandbox does not let a test replace, and a real wait would take hours.

## `tests/fixtures/l10n-fit.ts`

- **Pseudo-language tags.** Decision: Pseudo languages use en-XA and private-use qps tags (ISO 639 range qaa-qtz) with the real script subtag of the script they imitate. Why: No real language file can claim those tags, while the script subtag still drives script-specific measuring.

- **Wide drawer measured at 900 px.** Decision: The three-column drawer is checked at 900 px. Why: In the pseudo languages it needs more than 730 px to draw its saves tile, All and Settle.

- **Harness prints JSON to stdout.** Decision: The harness writes its JSON to standard output; redirect it to a file. Why: The tests load it as a hooks module, which allows no dynamic import and cannot write files.

## `tests/fixtures/samples.ts`

- **One shared set of band samples.** Decision: The design boards and the width harness draw the same sample snapshots, built from a clock passed in. Why: Both then show the same states, and a wording row with no sample is reported by both.

## `tests/format-v2.test.ts`

- **Ids are never reused.** Decision: An archived ruling's id stays taken; the next ruling gets the next unused number. Why: A reused id would make old references point at a different ruling.

- **Dropped Rules are carried forward.** Decision: When a draft drops whole sections, items with ids come back from the ledger, and a dropped Rules section comes back from the previous save. Why: Rules is free text with no ids, so the previous save is the only place to recover it from.

## `tests/hop-ids.test.ts`

- **English words on disk.** Decision: Session kinds and hops are ids in code, but session notes on disk keep their English words, converted at the file boundary. Why: Existing notes must keep working unchanged.

## `tests/hover-align.test.ts`

- **Picture fills its Svg box.** Decision: The Svg box is rows * 20 px high and the viewBox matches it. Why: A shorter viewBox is centred in the box, and every control drifts away from its hover box.

- **One region per id.** Decision: Each id has exactly one click region. Why: A second region with the same id takes over the first one's hover box, lighting the wrong control.

## `tests/i18n-band.test.ts`

- **The band decides by ids, never by text.** Decision: Band decisions use fact and blocker ids; a made-up language that changes every word and separator must leave every decision as in English. Why: Logic that reads its own text breaks as soon as the text is translated.

## `tests/i18n-fixes.test.ts`

- **No dotted thousands.** Decision: Token counts never render as a seven-character form like 480.000. Why: Some ICU builds have no short thousands for German and Italian, and the long form does not fit.

- **Ban "free of charge", not "free".** Decision: The English price-word check bans "free of charge" but allows "free". Why: "Free up room" is not about price.

- **Language file size budget.** Decision: Catalogs must fit twice today's size and a projected 1,700 keys with headroom, and never exceed 1 MiB. Why: 1 MiB is the largest file the loader reads.

## `tests/i18n-r5.test.ts`

- **Keep ZWNJ and ZWJ.** Decision: Text cleaning keeps zero-width non-joiner and joiner. Why: Devanagari and emoji need them to render correctly.

## `tests/i18n-start.test.ts`

- **Session start does not wait on languages.** Decision: session.start waits at most 1.5 s for the language files, then goes on. Why: A locales listing that never answers must not block the session.

## `tests/i18n.test.ts`

- **Traditional Chinese falls back to English.** Decision: When Claude Code is set to Traditional Chinese, savepoint uses English, not Simplified Chinese. Why: Simplified Chinese is a different written standard, not a usable substitute.

## `tests/jev-key.test.ts`

- **Jev key only from secure storage.** Decision: The Jev key comes only from the plugin's jevKey option; savepoint never reads, writes or removes ~/.config/jev/.env and only checks that it exists for a one-time note. Why: Plugin secure storage keeps the key out of plain files and out of the chat.

## `tests/l10n-fit.test.ts`

- **Full fit run gets 20 s.** Decision: The run that draws every view in every pseudo language has a 20 s timeout. Why: It takes about 5 s, and the default limit is too tight.

- **Undrawn-keys list only shrinks.** Decision: Keys no view draws are listed with a reason; an unlisted undrawn key fails, and a listed key that is now drawn fails until removed. Why: This catches both new keys nobody draws and views that stop drawing a key.

- **Pseudo languages get the narrow welcome.** Decision: Every pseudo language uses the narrow welcome at any band width. Why: With pseudo lengths the two buttons alone exceed the hero's 240 px cap (HERO_MAX); a real language about a third longer than English will hit this too.

- **Narrow stepper cuts instead of splitting.** Decision: At 480 px a step name too wide for its cell steps down to 7.5 px, then is cut with an ellipsis. Why: Splitting a word across two lines read worse than a cut.

## `tests/language-switch.test.ts`

- **Language switch redraws through the session clock.** Decision: A language press answers at once, and when the switch lands it also asks the 1 s session clock to redraw; two quick presses each keep their own flash and Undo. Why: On the desktop app a redraw through the press hook's $ after that hook has returned paints nothing.

## `tests/layers-facts.test.ts`

- **One global layer order.** Decision: Every click region sits on a drawn control inside the picture, none covers a native control, the band and drawer draw no tooltip, and each fact appears once per view. Why: Overlapping layers created dead zones and mismatched hover highlights.

- **No tips in dense chip grids.** Decision: Dense chip grids (Look's languages, the History tabs) draw no tips; the key card's Cancel always gets one. Why: Those grids leave no free spot for a tip.

## `tests/menu.test.ts`

- **No quotes in the Explorer argument.** Decision: The path passed to Explorer contains no quote characters. Why: A quote splits the Explorer argument.

## `tests/onboard.test.ts`

- **Onboarding uses 11 band rows.** Decision: Onboarding is 11 rows high. Why: With the band's border and padding it stays under the desktop's 12-row cap.

- **Width sweep split into three tests.** Decision: The 300 to 900 px sweep runs as three tests. Why: All 5,400 scenes in one test ran past the per-test time limit.

## `tests/onboarding-flow.test.tsx`

- **Fixture settings differ from defaults.** Decision: The fixture uses non-default settings. Why: Otherwise Use defaults would have nothing to store and the failure path would not run.

## `tests/protocol.test.ts`

- **protocol.ts must equal protocol.yon.** Decision: A small reader for protocol.yon's single-line records checks it against hooks/protocol.ts, using a generated fixture. Why: Tests cannot read files, and a full YON parser is not needed for single-line records.

- **The fixture is generated.** Decision: The fixture comes from node scripts/protocol-fixture.mjs with the source's hash; a hand edit fails the test, and --check catches a stale copy. Why: A hand-maintained mirror would drift from protocol.yon.

## `tests/review2-copy.test.ts`

- **No money words or jargon.** Decision: Nothing the drawer, settings or onboarding shows uses money words or jargon; the tab named Cost is the only exception. Why: savepoint is for non-technical users too, and it counts requests, not money.

## `tests/permission-wait.test.tsx`

- **An earlier turn ends before the prompt opens.** Decision: The chat has been idle once before the test opens a permission prompt. Why: A chat that was never idle holds automatic saves anyway, so the test would pass without the check it proves.

## `tests/saves-session-tabs.test.tsx`

- **Saves are dated from today.** Decision: The saves in the click tests are a few days old, counted back from the current date. Why: The chart shows only the last weeks and reads the real clock, so fixed dates leave it as time passes.

- **Chart day count follows bar spacing.** Decision: The chart shows 21 days at 760 px and 14 on a narrow pane. Why: 21 days fit only while bars stay at least 28 px apart; otherwise the chart falls back to 14 days, which can sit closer on very narrow panes.

## `tests/seeded-cache.test.tsx`

- **Test both slash styles on Windows.** Decision: The test seeds the path with both forward and back slashes. Why: The engine may hand the path back with backslashes on Windows.

## `tests/settings.test.ts`

- **No coin on the Requests page.** Decision: The Requests page (tab id Cost) uses the send arrow, never a coin icon. Why: The page counts requests and shows no money.

- **Ring arcs are paths.** Decision: The ring's arc is a path, never a rotated dashed circle. Why: The rotated dashed circle did not draw on the desktop app.

## `tests/state.test.ts`

- **Routed requests never warm the cache.** Decision: A request routed to another model does not count as warming this chat's cache. Why: It runs on a different model, so this chat's cache is not touched.

- **Text cuts are not counted down.** Decision: Text cutting no longer counts down one grapheme at a time; the old method stays in the test only for comparison. Why: On 20,000 characters the count-down took seconds.

## `tests/text-width.test.ts`

- **Old measuring kept as the oracle.** Decision: The measure, cut and wrap from before grapheme support stay in the test, and English must match them exactly. Why: Grapheme support must not change any English layout.

- **One expect for all cases.** Decision: Every case is compared and one expect lists all mismatches. Why: 84k separate expect calls took seconds on their own.

## `tests/usage-prompt-flow.test.ts`

- **Usage prompt through paneOpts.** Decision: The usage prompt option travels through paneOpts, the same path the pane and onboarding use. Why: A stored Off must reach the drawn switch and cards.

## `tests/verdict.test.tsx`

- **Change count lives on line 1.** Decision: The band's change count shows on line 1, so the verdict can omit "work not saved" even when the facts line is hidden. Why: Line 1 always shows, so repeating the unsaved-work warning in the verdict would state the same fact twice.

## `tests/words-2d-a.test.ts`, `tests/words-2d-b.test.ts`

- **Text from the catalog, decisions by id.** Decision: Doctor rows, command replies, toasts, refusals and the native drawer take text from the catalog, and callers decide by outcome ids; English stays byte-identical to the old literals. Why: Code that branches on English text breaks once translated, and English users should see no change.
