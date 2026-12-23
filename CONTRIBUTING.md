# Contributing

savepoint is a YounndAI™ product by MARLINK TRADING SRL, licensed under the [Apache License 2.0](LICENSE). The logo artwork in `plugin/assets/brand/` is not open for changes or reuse (see [NOTICE](NOTICE)).

## Code contributions

Issues, discussions and bug reports are welcome. External code is not merged yet. Pull requests will open once a CLA check runs on each one. Each contributor then signs the [Individual CLA](CLA.md) or, for an employer or organization, the [Entity CLA](CLA-entity.md). Having the CLA files here does not mean the check is active.

New source files carry the Apache-2.0 copyright header used in the existing files.

## Reporting a bug or an idea

Open an issue on [GitHub Issues](https://github.com/YounndAI/savepoint/issues); questions go to [Discussions](https://github.com/YounndAI/savepoint/discussions). Useful reports include:

- what you expected the band to show, and what it showed (the state word and sentence);
- your Claude Code version and whether you use the desktop app or the terminal;
- what the Doctor (Settings, About) reports;
- relevant run log lines, with private content removed.

Security problems go through [SECURITY](SECURITY.md), not public issues.

## Develop

Load your checkout:

```text
claude --plugin-dir ./savepoint/plugin
```

Do this once in a fresh clone before the type check: Claude Code writes the types it needs into `plugin/.claude-plugin/types/` when it loads the mod.

Before sending a change, run these checks from the repository root:

```text
node scripts/test.mjs                 # tests in tests/
tsc --noEmit -p .                     # type check (TypeScript installed outside the repo)
claude plugin validate plugin            # plugin manifest and hooks
node scripts/protocol-fixture.mjs --check   # save protocol fixture matches protocol.yon
node scripts/release-check.mjs        # versions, links, private paths
node scripts/i18n-check.mjs           # language files, price words, text guards
```

The tests live in `tests/`, outside `plugin/`, so an install holds only the plugin. `claude plugin test` needs both in one folder: `scripts/test.mjs` copies them into a temporary folder, runs the tests there and removes it. Add part of a file name to run fewer tests: `node scripts/test.mjs keep-warm`.

`node scripts/sync-check.mjs` compares an installed copy with the checkout. Read [AGENTS.md](AGENTS.md) for the repository rules: docs follow the code, and [privacy](docs/privacy.md) changes with any new read, write or request.

## Design changes

Any change to states, colours or motion starts in the specs: [states.md](docs/states.md), [tokens.md](docs/tokens.md), [transitions.md](docs/transitions.md), [stagger.md](docs/stagger.md). See [how to add a state](docs/design-system.md#how-to-add-a-state).
