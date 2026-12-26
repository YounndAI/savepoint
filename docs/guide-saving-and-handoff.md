# Saving and continuing

## What a save is

A save is a Markdown note that lets you or a fresh chat resume the work from that file alone. It holds a title and tags, a **Now** line, the goal, what is done and checked, the next steps, the rulings in the words of whoever made them, what was dropped, how the work is done, what was learned, open questions, and a table of where things are. It works for any long work: a manuscript, a plan, a research thread or a build. Fields about code (branch, tests) appear only when they apply.

Each session keeps one living save, named `<YYYY-MM-DD>-<session id>.md`, for example `2026-11-24-a1b2c3d4.md`. Beside it savepoint keeps:

- `session-<id>.md`, the session note with a timeline and an archive of closed items;
- `ledger/`, the record of every ruling, dropped item, lesson and question with its id;
- `history/<id>.md`, the session history: rules, places and finished work that left the save or were reworded, in their own words;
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

Your own messages go in as written: trimmed, with recognised secrets hidden, and the oldest left out if the chat is very long. Rulings are quoted exactly. Then savepoint's code checks the draft before writing it: it keeps every active item, owns the ids and refuses the save if it cannot finish. A ruling leaves the save only when it is replaced or marked done, never because the draft left it out; closed rulings stay in the session note's Archive, and for 24 hours the next save and the next chat are told what was closed. **Refresh** adds a second pass (**Checking**) that reads the save against the chat before compacting.

## When it saves

Settings, Saving, **When to save**:

- **Remind me**: the band shows Save due at the save point; you press Save now.
- **Save for me** (default): saves on its own at the save point.
- **Save + compact**: saves, then compacts and continues from the save. If you come back while the save is being written, or while the compaction waits its turn, it saves, leaves the chat as it is and compacts at a later pause. If the save is gone or was changed by then, it saves again first.
- **Off**: saves only when you press Save or type `/save`.

The save point is 75% of the way to Claude Code's compaction point by default. An automatic save waits until 90 seconds after the last turn and after your last typing, needs an empty prompt box, and leaves at least 10 minutes between automatic saves. After a compaction, if the chat is still past the save point, automatic saves wait (**Paused**) until it drops below; **Resume** turns them back on. Pausing automatic saves from the drawer leaves Save now and keep warm working.

### Save as you go

With **Save for me** or **Save + compact**, savepoint also saves before the save point. **Save as you go**, right under Save point, is on by default. At a pause with new work, it saves at the first of these:

- **By count:** 10 edits and messages together since the last save, and at least 30 minutes since it. Edits by Claude and by its agents count, and so do your own messages, so it works for writing and planning too.
- **Before the chat goes cold:** 8 to 2 minutes before the cache lapses, only on a cache known to last an hour. A 5-minute cache has no such save.
- **By time:** two hours since the last save.

New work means at least one edit, three of your messages, or 15,000 more tokens in the chat. A single "thanks" never starts a save. In a chat with no save yet, the 30 minutes and the two hours count from its first unsaved edit or message.

These early saves stay out of your way:

- They run beside the chat. If you come back and type, the save still finishes; what you write meanwhile waits for the next save.
- They never compact and never take a turn in the chat. If one fails, savepoint tries again at the next pause and the band does not change: it shows Unsaved only for file changes. After two failures in a row it shows **Save failed** once and stops early saves until a save works or you press Save.
- If you press Save while one runs, your save runs right after it when something changed meanwhile. With Save + compact and nothing new, savepoint only compacts.
- If you switch the setting off in one window, the others stop at their next early save.
- After the computer wakes from sleep, they wait 90 seconds.
- They never re-read a cold chat. With less than 2 minutes left on the cache, or more than 3 minutes after the last request when its lifetime is not known, the quick-save model writes the save from the transcript.

The save point is checked first and works the same with the switch on or off. With Save + compact, a chat past the save point that was already saved early is compacted at the next pause. If Claude Code reports no compaction point, only the early saves run.

## A held compaction

Unless When to save is Off, a `/compact` you type while edits are unsaved is held once: the band shows **Held** with Save. Type `/compact` again within 2 minutes to compact anyway.

## Continue from a save

In the drawer, each option needs a second press within 20 seconds:

- **Clear and continue**: checks the save, clears this chat and picks up from the save. The new context holds only your save. It will not run while subagents are still working. Background shells do not block it (savepoint cannot see them).
- **Compact and continue**: the same, but this session compacts instead. It keeps Remote Control, background agents and a model set mid-chat, and the context holds Claude's summary, the last 10 messages and your save. Pick it under Settings, Continue, **Continue here by**.
- **New session**: opens a new session for this project with its first message filled in; confirm the folder, press Enter, and it starts from your save. This chat stays open.

After Clear and continue or Compact and continue, savepoint sends "Continue from my save." for you, once, unless **Start from the save** is Wait for me. New session always waits for you to press Enter.

Very long saves still continue. Finished work leaves the save, and savepoint keeps every line that leaves in the session history beside it. The save says when to search that file, so it costs nothing until it is needed. If a step or an open point vanishes from a save, the save names it, so it can be put back. If a save is still too long to send, long lines about places, state and rules are shortened first and your decisions last; the save file keeps everything whole. When a document that Claude read or wrote in this chat already holds the details, the save gives its path instead. savepoint never changes your documents.

In any chat, sending `Continue from my save: <path>` restores that save. `/savepoint handoff` gives you that line for the current save.
