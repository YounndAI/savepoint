# Changelog

All notable changes to savepoint are listed here.

## 1.1.0 - 2026-12-03

### Added
- Saves list the files Claude or its agents changed in this chat ("Changed this chat" in Facts), newest first.

### Fixed
- macOS and Linux: the copied "Continue from my save" line, Copy path and the compact instruction kept backslashes, so continuing from a copied line failed. Paths now keep their own slashes; a line copied by an older version still works.
- After Settle or Bring back, continuing was refused as "changed", and a compaction could leave the save out, until the next save.
- Clear and continue, New session and copying the continue line now ask you to save first when you have written in the chat since the last save, even if no file changed. Compact and continue still runs. Settle, Bring back and Claude's own edits to the save do not count as a save of the chat.
- The save check compares the save's words instead of its file time.
- Continuing from a save, compacting and editing notes first recover the save and its notes from their staged copies after a crash mid-write.
- A save that cannot be read keeps its staged copy for later.
- A note could wipe the other notes when the notes file was briefly unreadable; notes are now written staged.
- A Windows `..\` step in a save path is refused like `../`.
- `/save-export` resolves links before deciding whether it would overwrite the living save.
- Ids past 9999 are read back (up to 999999 per kind).
- The ledger no longer stops at the host's 4 MiB file limit: past 2.5 MB its history moves to a part file beside it and the ledger keeps each item's current state, still readable by older versions.
- Crash recovery uses a fingerprint of the file before each write, so an edit made seconds after a crash is no longer undone.
- The save-first check follows the chat's message ids, so a message repeated word for word after a compaction is no longer missed.
- Damaged ledger lines (bad JSON, or a wrong kind, status or location) are skipped, logged by line number, and shown in the save's Facts and as a Doctor row.
- The cross-window save lock re-reads its claim before going in. It stays best-effort: the host has no exclusive file create.

## 1.0.0 - 2026-11-28

The first release.

### Saving
- One Markdown save per session, kept up to date: decisions, dropped items, lessons and open questions, with your own messages as written (trimmed, recognised secrets hidden, the oldest left out in a very long chat) and rulings quoted exactly.
- Written from the warm cache when possible; when the cache is cold or the chat is short, Sonnet or Haiku writes it in the background.
- Automatic saving at the save point (75% of the way to the compaction point by default): Remind me, Save for me, Save + compact, or Off.
- Notes every save keeps word for word (`/save-note`).
- Snapshots before a compaction, a clear, a new session or a new day.

### Continuing
- Continue from a save by clearing, compacting or opening a new session; the save is carried into the new chat.
- Refresh: save, double-check the save, keep the last 10 messages, then compact.
- History: past saves and snapshots, a check of the save against the session, and Bring back for dropped items.
- Share a copy of a save with private paths, names, emails and recognised secrets hidden on a best-effort basis (`/save-export`), and settle conflicts between rulings (`/save-settle`).

### Keep warm
- Optional, off by default: keeps an idle chat's prompt cache warm for 1 hour or longer, or indefinitely, so the next reply does not re-read the whole chat.
- The band shows how many tokens a cold chat will re-read.
- Each ping counts toward your plan limits.

### The band
- One band above the prompt box shows a single state, what it means and one action.
- States include Unsaved, Save due, Saving, Saved, Cooling, Asleep and Working. Working appears while subagents or background tasks are still running after Claude's turn. Its Shimmer art is a faint dot grid with a fine shimmer and rare sparks. Monitors (watchers such as artifact live updates) are not counted as work.
- Usage prompt: near the five-hour or weekly limit, a one-time offer to save. It can be switched off.
- Dark and light themes; art and motion can be switched off.

### Settings and setup
- A settings dock grouped as Work (Saving, Continue, History), Activity (Requests, Judge), Look, About, and two pages from the same makers: Lyt (Link Your Think™) and YounndAI™.
- Optional per-message help, off by default: effort picked per message, and simple messages in short chats sent to Haiku.
- Optional Jev (TypeSafe) judge with your own key, never sent to the chat or a model.
- The Jev key is kept only in the plugin's secure setting (`/plugin configure savepoint@savepoint`). savepoint no longer reads, writes or removes `~/.config/jev/.env`.
- Doctor: read-only health checks, with fixes only after you confirm.
- A seven-step setup on first run, starting with the language.

### Languages
- 11 languages: English, French, German, Indonesian, Italian, Japanese, Korean, Portuguese (Brazil), Romanian, Simplified Chinese and Spanish.
- Follows Claude Code's language setting, otherwise English; you can pick one in setup or Settings.

### Privacy
- No analytics or telemetry; nothing goes to the author.
- Model calls use your own Claude login, except Jev when you pick it.
- savepoint never changes or commits your project files. See [privacy](docs/privacy.md).
