# savepoint

savepoint is a Claude Code mod: one band above the prompt box that shows where your chat stands, saves it before it fills up, and carries the save into a cleared, compacted or new session. If you turn it on, it also keeps the prompt cache warm while you are away. It works for any long session, not only code: writing, planning, research or a build.

Install it with:

```text
claude plugin marketplace add YounndAI/savepoint
claude plugin install savepoint@savepoint
```

## What it sends and runs

- Claude models, through your own Claude Code login, write saves and compaction summaries. A Refresh sends the save to a fork of the chat for a second check.
- Keep warm, when you turn it on, sends a small ping on the cached chat while you are away.
- Effort per message and Quicker model for simple messages, when either is on, send the first 4,000 characters of each message to Haiku to judge it. A message judged simple can be answered by Haiku.
- Jev (TypeSafe, `api.typesafe.ai`, a third-party service) gets those same first 4,000 characters, with your key as a bearer token, only if you pick Jev as the judge, set your own key in the Jev key setting (kept in secure storage) and turn effort or routing on. The judge test sends a fixed sample request.
- `git` runs read-only: branch, last commit and status.
- `explorer`, `rundll32`, `open`, `xdg-open` and PowerShell open folders and links you select; PowerShell, `osascript` or `gio trash` move deleted saves to the trash.

The full list is in [privacy](https://github.com/YounndAI/savepoint/blob/main/docs/privacy.md).

The full guide, privacy notes and source are in the repository: [github.com/YounndAI/savepoint](https://github.com/YounndAI/savepoint).

Licensed under the Apache License 2.0 (see LICENSE). The logo artwork is not covered by the license (see NOTICE).
