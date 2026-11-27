# Security

## Supported versions

| Version | Supported |
|---|---|
| 1.0.x | Yes |

## Reporting a vulnerability

Please do not open a public issue for a security problem.

Email **office@younndai.com**, or report it through GitHub Security Advisories on this repository. Include what you found, how to reproduce it, the affected version, and what it could expose. Leave out real secrets and private chat content.

| Action | SLA |
|---|---|
| Acknowledgement | 72 hours |
| Initial assessment | 7 calendar days |
| Remediation or advisory | 30 calendar days |

We work with you to reproduce it, agree on a disclosure date, and credit you in the advisory unless you prefer not to be named.

## What savepoint can access

savepoint is an in-process Claude Code mod. It runs inside Claude Code with the permissions Claude Code gives mods, and uses that access to:

- read the chat transcript, how full the context is, cache timing and your usage limits;
- read the session's file edits, and run read-only `git` commands in repositories the session edited;
- write save files, the ledger, snapshots and notes to the save folder;
- write its own settings and a local run log;
- write an export to a file you name, and move a file to the Recycle Bin or trash only after you confirm (a Doctor fix, or deleting a save from the saves list);
- make model requests through your Claude login: saves, effort and routing picks, keep-warm pings, and the compaction summary when you pick a compaction model;
- clear or compact this chat when you press Continue, and open `claude://code/new` for New session (its first message waits for you to press Enter);
- register two tools, `save_draft` and `settle`, served only to the main conversation;
- send your message text to Jev, only if you pick Jev as the judge and a key is found.

Because it runs in-process, a mod can technically reach more than it uses. Treat it like any code you run: read it before you trust it. [Privacy](docs/privacy.md) holds the full list.

## Safeguards

- Automatic saves wait 90 seconds after the last turn and leave 10 minutes between runs; every save is read back before savepoint goes on.
- Continue and Uninstall ask you to press twice. savepoint will not clear a chat while subagents are still working.
- Unless When to save is Off, a manual `/compact` with unsaved edits is held once so you can save first; typing `/compact` again within 2 minutes goes ahead anyway.
- The Jev key is kept only in the plugin's Jev key setting, in Claude Code's secure storage. savepoint writes no key file and no longer reads, writes or removes `~/.config/jev/.env` (it only checks that the file exists, to show a one-time note). The key is never logged, never put in a save or the chat, and sent only to Jev.
- No telemetry or analytics.

---

© 2026 MARLINK TRADING SRL (YounndAI).
