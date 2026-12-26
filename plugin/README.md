# savepoint

savepoint is a Claude Code mod: one band above the prompt box that shows where your chat stands, saves it before it fills up, and carries the save into a cleared, compacted or new session. If you turn it on, it also keeps the prompt cache warm while you are away. It works for any long session, not only code: writing, planning, research or a build.

Install it with:

```text
claude plugin marketplace add YounndAI/savepoint
claude plugin install savepoint@savepoint
```

It is drawn for the Claude Code desktop app, 2.1.329 or later; the terminal shows plain text rows and no menu. On the first run the band shows a welcome with **Set it up** and **Use defaults**.

## Three examples

**Writing a book chapter over two days.** You and Claude settle that the narrator never lies and that chapter 3 stays in the past tense. Before you stop for the night, you press **Save now** in the band's menu. The next day you press **New session** twice (the second press confirms): a new chat opens with `Continue from my save: <path>` filled in. You press Enter, and Claude has both decisions, in your words, and the next step.

**Fixing a bug in a long session.** The band says **Save due**: the chat is 75% of the way to being compacted. With the default settings, savepoint saves it once it has been idle for 90 seconds; you can also press Save now. You press **Clear and continue** twice. savepoint checks the save, clears the chat and sends "Continue from my save." for you. Claude goes on from the save, with the branch, the last commit and the changed files in it.

**Planning a trip with a decision you must not lose.** You type `/save-note Budget is 1,200 euros, flights included`. Every later save keeps that line word for word. To give the plan to a friend, save, then type `/save-export trip.md`. The copy leaves out the sections about folders, files and links unless you add them on the Share card, and **Hide private**, on by default, hides folder paths, email addresses and keys it recognises. Read the copy before you send it.

## Slash commands it runs

savepoint runs four of Claude Code's own commands:

| Command | When |
|---|---|
| `/clear` | After you confirm **Clear and continue** |
| `/compact` | Only when Claude Code turns down savepoint's direct request to compact. That request is made when you press **Compact**, **Compact and continue** or **Refresh**, and after a save if you chose **Save + compact**, but never after a Save as you go save. After an automatic save it is sent only while you are still away. Claude Code may queue it; if you send a message or start typing before it runs, savepoint skips it and compacts at a later pause |
| `/plugin` | When you confirm **Uninstall** on the About page. It opens the plugin manager; you remove the plugin there |
| `/plugin configure savepoint@savepoint` | When you press **Open setting** on the Judge page, to set your own Jev key |

savepoint's own commands, such as `/save` and `/savepoint`, are in [commands](https://github.com/YounndAI/savepoint/blob/main/docs/commands.md).

## Messages it sends in your chat

Each one shows in the chat and uses a turn.

| Message | When |
|---|---|
| "Continue from my save." | Once, after Clear and continue or Compact and continue. Set **Start from the save** to Wait for me and it only fills the prompt box |
| A request to write the save, starting with `[savepoint save]` | When a save that runs beside the chat fails: one you asked for, or an automatic one at the save point while you are still away. Never for Save as you go |
| A request to check the save against this session's history | When you press **Review this session** or type `/savepoint review` |

New session, Find and a few other buttons only fill the prompt box. You press Enter.

## Files it writes

The save folder is `.claude/savepoints` in your project, `~/.claude/savepoints` outside a project, or a folder you choose. `<save>` is `<date>-<session id>`.

| File | What it is |
|---|---|
| `<save>.md` | The save, one per session |
| `<save>.notes.md` | Your notes from `/save-note`. The first save of a continued chat adds the notes of the save it continues from |
| `<save>.tail.md` | Up to the last 10 messages, kept before Refresh or Compact and continue |
| `<save>.draft.md` | A draft Claude writes when savepoint's save tool is not available; emptied afterwards |
| `ledger/<id>.jsonl`, `ledger/<id>.part-<n>.jsonl` | Every ruling, dropped item, lesson and question, and its older history once the file is large |
| `history/<id>.md`, `history/<id>.part-<n>.md` | The session history: lines that left the save or were reworded, word for word |
| `history/<session id>/` | Copies of the save from before a compaction, a clear, a new session or a new day |
| `session-<session id>.md` | The session's timeline and archive |
| `<folder name>-savepoints-map.md` | A list of the saves in the folder |
| `.staging/`, `history/.staging/` | A copy of the save, your notes, the ledger or the session history while it is written; emptied once the write is checked |
| `.savepoint.lock` | Keeps two chats from saving at the same moment; emptied after each save |
| `.gitignore` | Keeps saves out of git. Added to `.claude/savepoints`, or to a project folder you pick inside a git repository, only when there is none |

Outside the save folder it writes two more: the run log, `~/.claude/savepoint/diag/<session id>.json`, with models, tokens, times and what savepoint did, but not your messages; and the copy you name with `/save-export`. Settings, a list of your saves and a save on its way to a cleared or new chat stay in Claude Code's own plugin storage.

It does not edit your project files and never commits. It moves a file to the Recycle Bin or trash only after you confirm.

## What it sends

- Claude models, through your own Claude Code login, write saves and compaction summaries. A Refresh sends the save to a fork of the chat for a second check.
- Keep warm, when you turn it on, sends a small ping on the cached chat while you are away.
- Effort per message and Quicker model for simple messages, both off by default, send the first 4,000 characters of each message you send to Haiku to judge it. A message judged simple can be answered by Haiku.
- **Jev** is a third-party service (TypeSafe, `api.typesafe.ai`), off by default. It gets those same first 4,000 characters, a fixed question and your key, and only when all three are true: you picked Jev as the judge, you set your own key in the Jev key setting (kept in secure storage), and you turned effort or quicker model on. Values that look like keys are removed first. It never gets your saves, files or Claude's replies. `/savepoint judge test` sends it one fixed sample sentence.

## Programs it runs

- `git`, read-only: the branch, the last commit, how far ahead it is, and which files are not committed.
- `explorer`, `rundll32`, `open`, `xdg-open` and PowerShell open folders and links you select; PowerShell, `osascript` or `gio trash` move deleted files to the trash.

[Privacy](https://github.com/YounndAI/savepoint/blob/main/docs/privacy.md) is the full list of what savepoint reads, writes and sends.

The full guide and the source are in the repository: [github.com/YounndAI/savepoint](https://github.com/YounndAI/savepoint).

Licensed under the Apache License 2.0 (see LICENSE). The logo artwork is not covered by the license (see NOTICE).
