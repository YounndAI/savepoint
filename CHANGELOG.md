# Changelog

All notable changes to savepoint are listed here.

## 1.3.0 - 2026-12-26

### Added
- **Session history.** Rules, places and finished work that leave a save, and lines that are reworded, are kept word for word in one file beside it, `history/<id>.md`. The save and the session note name the file, and the save says when to search it. It is not sent when you continue, so it costs nothing there.
- A next step, or a point that is blocked, running or not checked, that vanishes from a save is named in that save, so the next one can put it back.
- A decision you type or change in a save by hand is kept in the session history when the next save leaves your words out.

### Changed
- Saves stay shorter. Finished work, old results and repeated lines now leave State, Next, Rules and Where, and the save points to a document of yours when that already holds the details. When a part gets long, the writer sees its size and a target.
- When a save is too long to send, long lines about places, state and rules are shortened first and decisions last. The new chat is told that the save file holds them whole.

### Fixed
- When Claude compacted by itself in a long run, the save from before went back in as the current truth. It now says that Claude's summary wins where it tells of later work, and notes you added since that save go along.
- Undo for a deleted note lost the note without a word when it could not be written back. The Undo now stays, and savepoint says so.
- In long chats, State, Rules and Where grew with every save until savepoint refused to continue from it.
- Past 80,000 characters, the save file showed decisions as short lines while lists of files stayed whole. The file now always holds every decision in full.
- A line under State or Next that starts with an id, such as `- [Q4] waits for Ana`, could stop the whole save, in a chat without decisions every save after the first. Once that question was closed, the next chat did not get the line.
- A block of code that nobody closed hid every part of the save after it, and a heading inside a block between tildes was read as a real part.

## 1.2.0 - 2026-12-23

### Added
- **Save as you go**, a switch under Save point on the Saving page and in setup, on by default. With Save for me or Save + compact, savepoint now also saves at a pause before the save point: after 10 edits or messages (at most every 30 minutes), after two hours with new work, or shortly before a one-hour cache goes cold. If you already use automatic saving, you will see more saves; switch it off to save only at the save point.
- These early saves run beside the chat. They never compact, never take a turn in the chat, and never re-read a chat that has gone cold: Sonnet or Haiku writes the save instead.
- The README inside the plugin lists the slash commands savepoint runs, the messages it sends, every file it writes and what Jev gets, with three short examples. The plugin also links to its privacy page and to where you can get help.

### Changed
- savepoint reads how long the prompt cache lasts from Claude Code. On a 5-minute cache, Cooling, Asleep and keep warm now follow the 5 minutes instead of assuming an hour, so keep warm pings about every 4 minutes there.
- On a 5-minute cache, keep warm stops after about 45 minutes (12 pings) in each pause, whatever time you chose. More pings than that cost more than one full re-read of the chat.
- A save or a ping restarts the cache timer only when it read most of the chat from the cache. Keep warm does not ping while a save reads the chat.
- With Save as you go on, the band no longer says "saves at 75%", and the Automatic saving card in the drawer shows Save as you go.
- Long chats keep shorter saves. Claude closes a finished one-off ruling with a line of its own, and a ruling it leaves out stays exactly as it was. Older rulings that already say done are asked about once, up to 80 per save; the ones that still hold stay for good.
- For 24 hours after a ruling is closed as done, the next save and the next chat are told about it, so a wrong closing can be undone.
- The request that writes a save holds each item once instead of twice.
- A save that would pass 80,000 characters shows its oldest rulings as one line each. The ledger keeps every word, and Continue, Compact and continue, Refresh and Share put the full words back.
- A long save is refused only when the text that would be sent is over 100,000 characters, not by the size of its file. Nothing is cut off the end any more.
- Installs are smaller: the tests moved out of the plugin folder.
- savepoint no longer listens to permission requests. Automatic saves and keep warm still wait while one is open.

### Fixed
- The first save of a continued chat lost the Rules, your notes and most of State, Next and Where. It now builds on the save the chat continues from, however you continued, and leaves that save as it was.
- Save + compact no longer compacts when you came back while the save was being written. In the desktop app the compaction can wait in a queue; if you send a message or start typing before it runs, it is skipped and done at a later pause.
- Save + compact checks that the save is still there and unchanged before a later compaction, and saves again first if it is not.
- Settle changed nothing for two rulings or two dropped items that read alike, and said Recorded. The answer now applies. An answer that cannot be applied, such as a split without words or keeping a ruling that is already closed, leaves the question open.
- An answer in Settle, or Bring back, given while a save was being written put back the older State and Rules.
- A lesson or question written again with other quote marks or without its last punctuation keeps its id.
- Saves say what day it is to the model that writes them, so rulings no longer get a guessed date or a remark that none was given.
- When notes grew too long after a chat was cleared, the message said Restored. It now says the save is too large to carry whole.
- The message count in a save, and the check that asks you to save first, no longer count `/compact`, savepoint's own commands or its own prompts as messages.
- A save or a Refresh whose chat was cleared meanwhile no longer marks the new chat as saved.
- Messages too old to fit in what Sonnet or Haiku reads still count as new work for automatic saves until a save has read them.
- An edit to another chat's save file, or to a History copy, no longer counts as a save of this chat. In a save folder you chose yourself, savepoint's own files no longer count as changes either.
- A save, Refresh and a keep-warm ping could run at the same time.
- After a compaction, new talk with no file edits was not seen as new work until the chat grew past its old size.
- Messages and edits made while Claude writes a save in the chat stay unsaved.
- A finished mark followed by a full stop, as in "(done).", was not read, so finished rulings stayed in the save.
- Settle and Bring back cannot close rulings whose own words already say done.
- With two new rulings in one save, a replaced ruling could be linked to the wrong new one.
- A ruling that another ruling's scope or an open conflict still names cannot be closed as done.
- A new ruling with the same words as a finished one is no longer merged into it.
- A save written by Sonnet or Haiku that ran out of room is not kept; savepoint asks this chat for the save instead.
- Continuing from a save also recovers its ledger after a crash mid-write.
- After a crash between the ledger and the save, the first Continue missed the newest rulings. It now takes them from the ledger.
- A new ruling that ended in a note such as "(scope: the yearly plan only)." could lose that limit for good.
- Two rulings that differ only by a sign or a symbol, such as +5% and -5%, are both kept; the second used to be dropped.
- Settle with new wording kept only the first quoted words of a longer answer, and lost round brackets.
- An answer with round brackets inside replaced the question it answered and left it open.
- Bring back left a dropped item of several lines dropped while saying it was back.
- A ruling whose ledger line is damaged no longer disappears when a save is rewritten.
- With two chats on one ledger, or after a crash, Claude could be asked to carry over rulings that had already been replaced.
- Notes were sent twice when continuing, which made a save look too long.
- Sonnet and Haiku saves of long chats were thrown away for being long; the room for a reply went from 8,000 to 20,000 tokens.
- Refresh now checks that the save fits before it compacts, and Clear and continue and New session check again when the save lands.
- The Archive keeps the commit, PR or date of a finished ruling.
- The first changed file in Facts could lose the first letter of its name.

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
