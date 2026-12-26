# FAQ

**Is it only for coding?**
No. A save keeps the goal, the next steps and every decision in your own words, so it works for writing, planning, marketing, research or building. The git parts ("not committed") appear only when you work in a git repository.

**What is "compact"?**
When a chat gets long, Claude shrinks it so you can keep going. That is compaction. "Chat 76% full" means the chat is 76% of the way to that point.

**Why save before Claude compacts?**
Details can get lost in a compaction. A save is kept as a file you can read and edit, and the next chat continues from it.

**Where are my saves?**
In `.claude/savepoints` inside your project by default, as plain Markdown. See [Saving and continuing](guide-saving-and-handoff.md#where-saves-go).

**Does git back up my saves?**
Not in the default folder. A `.gitignore` there keeps saves out of git, so git has no copy, and `git clean -x` deletes them. Copy the folder if you want a backup. A folder you picked yourself may not be ignored: saves hold your own words, so check before you commit.

**Will it do things without asking?**
By default it saves on its own at the save point, and at earlier pauses when there is new work (**Save as you go**: after 10 edits or messages, at most every 30 minutes; after two hours; or before a one-hour cache goes cold). It waits until the chat has been idle for 90 seconds and saves on its own at most once every 10 minutes. Settings, Saving switches the earlier saves off. Clearing, compacting and New session from the continue controls happen only when you press them twice. The one exception is a setting you choose: with When to save set to **Save + compact**, savepoint compacts on its own after it saves at the save point. See [Saving and continuing](guide-saving-and-handoff.md).

**Is keep warm worth it?**
Each ping is a small request that counts toward your plan limits. It only pays off if you come back to the chat before the time you chose runs out. On a 5-minute cache it stops after about 45 minutes, because more pings would cost more than reading the chat again. Off by default. See [Keep warm](guide-keep-warm.md).

**What does Asleep mean?**
The prompt cache has lapsed, so the next reply re-reads the whole chat. **Compact** shrinks it first.

**How do I share a save?**
**Share** in the drawer, then `/save-export <file.md>`. Private sections are off by default. See [History and sharing](guide-history.md#share-a-save).

**What are the ids like [R12]?**
Stable ids for rulings, dropped items, lessons and questions, kept in a ledger so nothing is lost or reworded between saves. See the [save protocol](protocol.md).

**Where is the Jev key kept?**
Only in the plugin's Jev key setting, which Claude Code keeps in secure storage. Set it with `/plugin configure savepoint@savepoint` or the Judge page's **Open setting** button. See [Privacy](privacy.md#sensitive-values).

**Does it work in the terminal?**
The band is drawn for the desktop app. In the terminal it shows text with a glyph per state and has no menu; the [commands](commands.md) still work.

**Why does `claude -p "/save"` save nothing?**
In that one-shot mode Claude Code exits before a save can finish; use `/save` in an open chat.

**Does it send my chat anywhere?**
Only to Claude, through your own login, and to Jev only if you pick it. Nothing to the author. See [privacy](privacy.md).

**Can I turn the motion off?**
Yes: Settings, Look, **Motion** Off or **Background art** Off.

**What is the licence?**
The code is Apache 2.0 (see [LICENSE](../LICENSE)). The logo artwork is reserved and not covered by the licence; forks should use their own name and logo.
