# Installation and updates

This page covers installing, updating and removing savepoint. Choose one route per Claude Code installation: loading the same mod twice can draw two bands.

## Before you install

savepoint runs inside Claude Code, in the same process, with access to your chat. Read [privacy](privacy.md) first: it lists what savepoint reads, writes and sends. Read the code in `plugin/hooks/` if you want to check it yourself.

**Claude Code version:** mods load from Claude Code 2.1.287 in the terminal and 2.1.286 in the desktop app. savepoint's drawn band, drawer and settings dock also need the desktop app to load its click layer, which works from 2.1.329 (2.1.286 refused it); use 2.1.329 or later. In `/plugin`, check that savepoint is listed and on.

**What works where:** the band, the drawer and the settings dock are drawn for the Claude Code desktop app; the terminal shows plain text rows and has no menu. Managed machines and some Team or Enterprise logins may stop user mods from loading; savepoint cannot detect this.

## Load from a checkout

```text
git clone https://github.com/YounndAI/savepoint
claude --plugin-dir ./savepoint/plugin
```

`--plugin-dir` loads the mod for that session only. On the first run the band shows a welcome with **Set it up** and **Use defaults**; setup then opens in the settings dock ([onboarding](guide-onboarding.md)).

## Install with `claude plugin`

This repository is its own marketplace, named `savepoint`:

```text
claude plugin marketplace add YounndAI/savepoint
claude plugin install savepoint@savepoint
```

Inside a session the same commands are `/plugin marketplace add` and `/plugin install`.

## Update an existing installation

Your saves are plain Markdown files in your folders, and the run log is in `~/.claude/savepoint/diag`. No update route touches them. Read the [changelog](../CHANGELOG.md) first.

- **Checkout:** pull or check out the version you want. The next session loads the new code. `node scripts/sync-check.mjs` compares an installed copy with the checkout.
- **Plugin manager:** update through the manager (`claude plugin --help` lists its update command). Do not rewrite the plugin cache by hand.

After an update, the [Doctor](guide-doctor.md) shows whether a restart is pending and whether files from an older version are left over. savepoint does not check for updates in the background; Settings, About, **Check for updates** opens the release page.

## Uninstall

Settings, About, **Uninstall** asks you to press twice, then opens the plugin manager, where you finish the removal. Your saves stay where they are. If you loaded savepoint with `--plugin-dir`, stop passing that flag.

[Guides](README.md) · [Privacy](privacy.md) · [Changelog](../CHANGELOG.md)
