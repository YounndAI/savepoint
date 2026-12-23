# Glossary

**Band:** the strip savepoint draws above the Claude Code prompt box. It shows one state, a line of facts and one main action.

**Drawer:** the panel that opens from the band's Menu button, with Save now, notes, continue, saves, Share and the settings tile.

**Settings dock:** the pane with savepoint's nine settings pages, grouped into Work (Saving, Continue, History), Activity (Requests, Judge), Look, and About with Lyt and YounndAI (the last two groups have no label).

**State:** what the band shows at any moment, such as Saved, Save due, Saving or Cooling. One state machine picks it; the more urgent state wins.

**Save:** a Markdown note of where the work stands: goal, what is done, next steps, rulings, what was dropped. A file you can read and edit. One living save is kept per session.

**Ruling:** a standing decision kept in the save in the words of whoever made it. **Dropped:** an idea that was ruled out; it stays out unless you bring it back.

**Ledger:** an append-only file beside the saves that keeps every ruling, dropped item, lesson and question with a stable id, so none is lost or reworded.

**Lineage:** the chain of saves that continue one piece of work across sessions; they share one ledger.

**Settle:** resolving a conflict between two rulings: newer wins on that point, older wins, both hold with a split, or new wording.

**Share:** a copy of the save containing only the parts you pick, with private paths and names hidden, written to a file you name.

**Doctor:** read-only health checks in Settings, About; a fix runs only after you confirm.

**Judge:** the model that reads each message to pick an effort level or route it, when those settings are on: Haiku, or Jev with your own key.

**Save point:** the percentage of the way to Claude Code's compaction point at which savepoint saves or reminds you. 75% by default.

**Save as you go:** automatic saves at pauses before the save point, when there is new work. On by default; a switch in Settings, Saving.

**Compaction:** Claude Code shrinking a long chat into a summary so it can continue. savepoint can save before it and put the save back after it.

**Prompt cache:** Claude's short-lived copy of a chat it has just read. Reading from it is faster and uses less of your plan than reading the whole chat again. It lapses after a while without messages.

**Warm and cold:** whether the prompt cache is still alive. A warm save is written by a fork of the chat from the cache; a cold save, or the save of a short chat, is written by a smaller model.

**Keep warm:** an optional request, sent while you are idle, that restarts the cache timer. On a 5-minute cache it stops after about 45 minutes. Off by default.

**Continue from a save:** clearing or compacting the chat, or opening a new session, and carrying on from its save.

**Snapshot:** a read-only copy of a save kept in a history folder before a compaction, a clear, a new session or a new day's first save.

**Session note:** a file per session that lists its snapshots and the sessions it came from and continued into.

**Run log:** a local file per session recording savepoint's saves, continuations, keep-warm pings and judged messages, with the model and time for each entry.

**Mod:** code that runs inside Claude Code and draws its own interface or changes its behaviour. savepoint is a mod packaged as a Claude Code plugin.
