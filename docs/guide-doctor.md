# Doctor

Settings, About, **Open Doctor** runs read-only health checks. Nothing changes until you press a check's fix and confirm it. A file is only ever moved to the Recycle Bin or trash, never deleted.

| Check | What it looks at | Fix, after you confirm |
|---|---|---|
| Automatic saving | Whether automatic saving is paused | Turn automatic saving on |
| Saves folder | Whether the folder exists, can be found, or goes through a link | None; it tells you what it found |
| Run log | Whether the run log can be read | Move the unreadable log to the bin so a new one starts |
| Leftover files | Installed files from an earlier version that this release does not ship | Move them to the bin |
| Version | Whether the installed and running versions match, or a restart is pending | None; restart Claude Code |
| Settings | Settings with unknown values (savepoint uses the default for each) | Reset those settings |
| Requests | Which features that send requests are on | None; it lists them |
| Theme and language | What the theme and language follow | None |

Each check is marked as needing you, a note, fine, or skipped when it could not run. If something looks wrong in the band, start here, then see [Troubleshooting](troubleshooting.md).
