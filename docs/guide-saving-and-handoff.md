# Saving and continuing

## What a save is

A save is a Markdown note that lets you or a fresh chat resume the work from that file alone. It holds a title and tags, a **Now** line, the goal, what is done and checked, the next steps, the rulings in the words of whoever made them, what was dropped, how the work is done, what was learned, open questions, and a table of where things are. It works for any long work: a manuscript, a plan, a research thread or a build. Fields about code (branch, tests) appear only when they apply.

Each session keeps one living save, named `<YYYY-MM-DD>-<session id>.md`, for example `2026-11-24-a1b2c3d4.md`. Beside it savepoint keeps:

- `session-<id>.md`, the session note with a timeline and an archive of closed items;
- `ledger/`, the record of every ruling, dropped item, lesson and question with its id;
- `history/<id>/`, read-only snapshots taken before a compaction, a clear, a new session or a new day;
- one map of the saves folder;
- your notes file (from `/save-note`).

How a save is drafted, checked and written is in the [save protocol](protocol.md).

## Where saves go

Saves go to `.claude/savepoints` inside your project by default, or `~/.claude/savepoints` outside one. Setup's **Where** step offers This project or Another folder. `/savepoint project-folder <path>` sets a folder for every chat in the project; `/savepoint folder <path>` sets one for this session and the sessions that continue it ([commands](commands.md)).

## Who writes it

| Case | Who writes the save | The band says |
|---|---|---|
| The cache is warm (2 minutes or more left) and the chat is not short | A fork of this chat, from the cache | "Writing down where the work stands." |
| The cache is cold | Sonnet, or Haiku if you chose it under Quick saves | "The chat went quiet, so a lighter model writes the save." |
| The chat is short | Sonnet or Haiku | "Short chat, so a lighter model writes the save." |

Your own messages go in as written: trimmed, with recognised secrets hidden, and the oldest left out if the chat is very long. Rulings are quoted exactly. Then savepoint's code checks the draft before writing it: it keeps every active item, owns the ids and refuses the save if it cannot finish. **Refresh** adds a second pass (**Checking**) that reads the save against the chat before compacting.

## When it saves

Settings, Saving, **When to save**:

- **Remind me**: the band shows Save due at the save point; you press Save now.
- **Save for me** (default): saves on its own at the save point.
- **Save + compact**: saves, then compacts and continues from the save.
- **Off**: saves only when you press Save or type `/save`.

The save point is 75% of the way to Claude Code's compaction point by default. An automatic save waits 90 seconds after the last turn and leaves at least 10 minutes between automatic saves. After a compaction, if the chat is still past the save point, automatic saves wait (**Paused**) until it drops below; **Resume** turns them back on. Pausing automatic saves from the drawer leaves Save now and keep warm working.

## A held compaction

Unless When to save is Off, a `/compact` you type while edits are unsaved is held once: the band shows **Held** with Save. Type `/compact` again within 2 minutes to compact anyway.

## Continue from a save

In the drawer, each option needs a second press within 20 seconds:

- **Clear and continue**: checks the save, clears this chat and picks up from the save. The new context holds only your save. It will not run while subagents are still working. Background shells do not block it (savepoint cannot see them).
- **Compact and continue**: the same, but this session compacts instead. It keeps Remote Control, background agents and a model set mid-chat, and the context holds Claude's summary, the last 10 messages and your save. Pick it under Settings, Continue, **Continue here by**.
- **New session**: opens a new session for this project with its first message filled in; confirm the folder, press Enter, and it starts from your save. This chat stays open.

After Clear and continue or Compact and continue, savepoint sends "Continue from my save." for you, once, unless **Start from the save** is Wait for me. New session always waits for you to press Enter.

In any chat, sending `Continue from my save: <path>` restores that save. `/savepoint handoff` gives you that line for the current save.
