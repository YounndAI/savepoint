<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/plugin/assets/brand/savepoint-icon-ondark.png" />
    <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/plugin/assets/brand/savepoint-icon-onlight.png" />
    <img alt="savepoint" src="https://raw.githubusercontent.com/YounndAI/savepoint/main/plugin/assets/brand/savepoint-icon-onlight.png" width="120" />
  </picture>
</p>

<h1 align="center">savepoint</h1>

<p align="center">
  Long Claude Code chats fill up and compact, and the decisions you made get lost.<br />
  savepoint saves your goal, decisions and next steps to a plain Markdown file before that happens,<br />
  then continues in a fresh chat from that save. No prompts to write, no handoff system to build.
</p>

## Quick start

1. **Install.** Run these two commands in a terminal:

   ```text
   claude plugin marketplace add YounndAI/savepoint
   claude plugin install savepoint@savepoint
   ```

2. **Run.** Open a new Claude Code session. The savepoint band appears above the prompt.
3. **First result.** Chat as usual, then type `/save`. The band shows **Saved**, and your goal, decisions and next steps are in a Markdown file.

<p align="center">Free, Apache-2.0. Works in the terminal and the desktop app's Code tab.</p>

<p align="center">
  <a href="#pick-up-exactly-where-you-left-off">Start</a> · <a href="#how-it-works">How it works</a> · <a href="#install">Install</a> · <a href="docs/README.md">Guides</a> · <a href="CHANGELOG.md">Changelog</a>
</p>

<p align="center">
  <img alt="Claude Code mod" src="https://img.shields.io/badge/Claude%20Code-mod-6366f1.svg" />
  <a href="LICENSE"><img alt="License: Apache-2.0" src="https://img.shields.io/badge/license-Apache--2.0-blue.svg" /></a>
</p>

<p align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-save-due-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-save-due-light.svg" />
  <img alt="Save due: 80% full, past your 75% save point." src="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-save-due-light.svg" width="720" />
</picture><br />
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-saving-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-saving-light.svg" />
  <img alt="Saving: Writing down where the work stands." src="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-saving-light.svg" width="720" />
</picture><br />
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-saved-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-saved-light.svg" />
  <img alt="Saved: Everything so far is kept, as of 14m ago." src="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-saved-light.svg" width="720" />
</picture>
</p>

<p align="center"><em>Read before you trust.</em> Part of <a href="https://github.com/YounndAI">YounndAI™</a>.<br />
<a href="GLOSSARY.md">Glossary</a> · <a href="SCOPE.md">Scope</a> · <a href="#updating">Update</a> · <a href="#for-agents">For agents</a> · <a href="https://github.com/YounndAI/savepoint/discussions">Discussions</a> · <a href="LICENSE">Apache 2.0</a></p>

<p align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/drawer-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/drawer-light.svg" />
  <img alt="The drawer: Save now, Add a note, Clear and continue, New session, settings and the saves of this project." src="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/drawer-light.svg" width="720" />
</picture>
</p>

<p align="center">The band above the prompt box at a save, and the drawer that opens from its Menu.</p>

---

## What it does for you

- Saves where the work stands before the chat fills.
- Carries the save into a cleared, compacted or new session.
- Keeps the cache warm while you are away, if you turn it on.
- Shows background work Claude started that is still running.
- Keeps each decision with a stable id, word for word, across saves.
- Settles conflicting rulings: you pick which one holds.
- Shares a copy of a save with folder paths, names, emails and recognised keys hidden, on a best-effort basis.
- Works in 11 languages.

## Pick up exactly where you left off

A long chat with Claude fills up. When it does, Claude Code compacts it, and details you cared about can get lost. Leave a chat for a while and the prompt cache cools, so the next message re-reads the whole chat. None of this is visible while you work.

savepoint makes it visible. It is a Claude Code mod: one band above the prompt box that says, in a word and a colour, where the chat stands, and offers one action at a time. It writes a save of where the work stands before the chat fills and carries that save into a cleared, compacted or new session. If you turn it on, it also keeps the cache warm while you are away.

It is not only for code. One session can hold a book chapter, a launch plan, a research thread or a build. The save keeps the goal, what is done, the next steps, and every decision in your own words, with a timeline of saves that shows what was decided and when.

savepoint runs inside Claude Code with access to your chat. Read [what it reads, writes and sends](docs/privacy.md) before you install it.

## Start with the work

| What you want to do | Start here |
|---|---|
| Know what the band is telling you | [States](docs/guide-states.md) |
| Keep your place before a chat fills, and continue from it | [Saving and continuing](docs/guide-saving-and-handoff.md) |
| Look back over saves, bring an item back, share a save | [History and sharing](docs/guide-history.md) |
| Decide whether keep warm is worth it | [Keep warm](docs/guide-keep-warm.md) |
| Change how savepoint behaves | [Settings](docs/guide-settings.md) |
| Type a command instead of clicking | [Commands](docs/commands.md) |
| See what it touches before installing | [Privacy](docs/privacy.md) |
| Fix something that looks wrong | [Doctor](docs/guide-doctor.md) and [Troubleshooting](docs/troubleshooting.md) |

The [guide index](docs/README.md) lists every guide and the design specs. The [glossary](GLOSSARY.md) explains the terms.

## How it works

### The band

One state machine picks the state the band shows. If two states apply, it shows the more urgent one. The band shows the state word, a short sentence, and a line of facts: save age, how full the chat is, edits since the save, files not committed, and cache minutes when they matter. On the right sit the icon buttons: one for the main action and Menu, plus Hide and GitHub while the drawer is open. Hovering over a button shows what it does in the band's own text line.

### A session, state by state

These previews are drawn by the band's own code with sample values. The [states guide](docs/guide-states.md) covers every state.

#### Starting out

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-ready-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-ready-light.svg" />
  <img alt="Ready: Nothing to keep yet; saving starts with your first change." src="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-ready-light.svg" width="720" />
</picture>

**Ready.** A new chat with nothing to keep yet.

#### While you work

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-unsaved-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-unsaved-light.svg" />
  <img alt="Unsaved: 16 changes since your save 14m ago." src="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-unsaved-light.svg" width="720" />
</picture>

**Unsaved.** You or helper agents made changes that are not in the last save.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-working-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-working-light.svg" />
  <img alt="Working: 2 background tasks still running." src="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-working-light.svg" width="720" />
</picture>

**Working.** Background tasks Claude started are still running.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-fresh-start-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-fresh-start-light.svg" />
  <img alt="Fresh start: Each reply re-reads 480k; a new chat starts from your save." src="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-fresh-start-light.svg" width="720" />
</picture>

**Fresh start.** Each reply re-reads a large chat; a new chat would start from your save.

#### Saving

**Save due**, **Saving** and **Saved** are the three bands at the top of this page: the chat passed your save point, a save is being written while you keep working, and nothing has changed since.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-checking-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-checking-light.svg" />
  <img alt="Checking: Making sure the save matches the chat." src="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-checking-light.svg" width="720" />
</picture>

**Checking.** The new save is read against the chat before it replaces the old one.

#### Keeping the cache warm

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-warming-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-warming-light.svg" />
  <img alt="Warming: Keeping the next reply quick." src="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-warming-light.svg" width="720" />
</picture>

**Warming.** Keep warm is holding the chat ready while you are away.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-kept-warm-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-kept-warm-light.svg" />
  <img alt="Unsaved: 3 changes since your save 14m ago, with keep warm on." src="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-kept-warm-light.svg" width="720" />
</picture>

**Kept warm.** Any state can sit on a warm cache; here, Unsaved with keep warm on.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-cooling-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-cooling-light.svg" />
  <img alt="Cooling: In 4m the next reply re-reads all 480k." src="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-cooling-light.svg" width="720" />
</picture>

**Cooling.** The cache lapses soon; after that, the next reply re-reads the whole chat.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-asleep-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-asleep-light.svg" />
  <img alt="Asleep: The next reply re-reads all 480k." src="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-asleep-light.svg" width="720" />
</picture>

**Asleep.** The cache has lapsed.

#### Making room and coming back

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-held-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-held-light.svg" />
  <img alt="Held: Compaction waits until 16 changes are saved." src="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-held-light.svg" width="720" />
</picture>

**Held.** A compaction waits until your changes are saved.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-compacting-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-compacting-light.svg" />
  <img alt="Compacting: Shortening 480k so there is room to keep going." src="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-compacting-light.svg" width="720" />
</picture>

**Compacting.** The chat is shortened, with recent messages kept word for word.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-paused-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-paused-light.svg" />
  <img alt="Paused: Automatic saves are off: still 80% full after compacting." src="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-paused-light.svg" width="720" />
</picture>

**Paused.** Automatic saves stopped: the chat is still past the save point after compacting.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-handing-off-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-handing-off-light.svg" />
  <img alt="Handing off: Opening a fresh chat that starts from your save." src="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-handing-off-light.svg" width="720" />
</picture>

**Handing off.** A new chat is opening from your save.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-restored-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-restored-light.svg" />
  <img alt="Restored: Back where you left off, from your save of 14m ago." src="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-restored-light.svg" width="720" />
</picture>

**Restored.** A save was just brought into this chat.

#### When something fails

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-save-failed-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-save-failed-light.svg" />
  <img alt="Save failed: The save could not be confirmed; a retry is safe." src="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-save-failed-light.svg" width="720" />
</picture>

**Save failed.** A save did not finish; line 1 says what is still safe.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-compact-failed-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-compact-failed-light.svg" />
  <img alt="Compact failed: Your save is kept, but compaction was skipped." src="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/state-compact-failed-light.svg" width="720" />
</picture>

**Compact failed.** The save worked; only the shortening did not happen.

### Every state and its button

| Word | What it means | Button |
|---|---|---|
| Ready | A new chat with nothing to keep yet, or one just continued from a save | Open save, after a restore |
| Restored | A save was just brought into this chat | Open save |
| Saved | Nothing has changed since the last save | Open save, after a restore |
| Unsaved | You or helper agents made changes that aren't in the last save | Save |
| Save due | The chat passed your save point with work not saved | Save now |
| Saving | A save is being written; you can keep working | None |
| Checking | The new save is read against the chat before it replaces the old one | None |
| Compacting | The chat is being shortened, with recent messages kept word for word | None |
| Handing off | A new chat is opening from your save | None |
| Fresh start | Each reply re-reads a large chat; a new chat would start from your save | Fresh start |
| Held | A compaction waits until your changes are saved; type /compact again within 2 minutes to go anyway | Save |
| Paused | Automatic saves stopped: the chat is still past the save point after compacting | Resume |
| Working | Background tasks Claude started are still running | Open save, after a restore |
| Warming | Keep warm is holding the chat ready while you are away | None |
| Cooling | The cache will lapse soon; after that, the next reply re-reads the whole chat | Keep warm |
| Asleep | The cache has lapsed | Compact |
| Save failed | A save did not finish; line 1 says what is still safe | Retry |
| Compact failed | The save worked; only the shortening did not happen | Retry |

### See it

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/settings-saving-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/settings-saving-light.svg" />
  <img alt="The Saving page of the settings dock: when to save, the save point, the Save as you go switch and who writes quick saves." src="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/settings-saving-light.svg" width="720" />
</picture>

The settings dock, Saving page.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/setup-when-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/setup-when-light.svg" />
  <img alt="Setup step 3 of 7: when to save, with Save for me as the default, the save point at 75% and Save as you go on." src="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/setup-when-light.svg" width="720" />
</picture>

Setup, step 3 of 7: when to save.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/settings-doctor-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/settings-doctor-light.svg" />
  <img alt="The Doctor on the About page: a read-only health check with Run checks." src="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/settings-doctor-light.svg" width="720" />
</picture>

The Doctor, a read-only health check on the About page.

These are drawn by the mod's own code with sample values.

### The drawer and the settings

The drawer opens from the band's Menu. It holds Save now, notes, continue, this project's saves, Share, Settle conflicts (when two rulings disagree), and the settings tile. The settings dock has nine pages: Saving, Continue and History (under Work), Requests and Judge (under Activity), Look, About (with the Doctor), Lyt, and YounndAI. Setup walks through seven steps on the first run, starting with the language.

### Saves

Open the menu above the prompt and choose **Save now**. Watch the button change from **Saving** to a check mark and the time of the save.

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="assets/readme/save-now.png" />
    <img src="assets/readme/save-now.gif" alt="In Claude Code, the menu opens, Save now is selected and the button confirms the save." width="560" />
  </picture>
</p>

A save is a Markdown note of where the work stands: the goal, what is done, the next steps, the rulings, what was dropped and what was learned. Each session has one file named `<date>-<session id>.md`. By default, it lives in `.claude/savepoints` inside your project. Each ruling and dropped idea keeps a stable id, so nothing you decided is reworded or lost between saves. The [save protocol](docs/protocol.md) explains how a save is written and checked.

When the cache is warm, a fork of the chat writes the save from the cache. When it is cold, or the chat is short, Sonnet (or Haiku, if you choose) writes it, with your messages word for word.

By default savepoint saves for you when an idle chat reaches 75% of the way to Claude Code's compaction point. With **Save as you go** on (the default), it also saves at earlier pauses: after 10 edits or messages (at most every 30 minutes), after two hours, or before a one-hour cache goes cold. You can set it to only remind you, to save and then compact, or to stay off. Near your usage limit, it can offer once to save.

### Continuing from a save

From the drawer: **Clear and continue** (or **Compact and continue**, if you pick it in Settings) checks the save, clears or compacts this chat, and continues from the save. **New session** opens a new session for this project with its first message filled in. savepoint will not clear the chat while subagents are still working.

Check the project folder, add your question and press Enter. In this example the new chat reads the save and applies the rule from the first chat. Edits stay on the device until you press Sync.

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="assets/readme/new-session.png" />
    <img src="assets/readme/new-session.gif" alt="New session opens a prompt with the save path. Claude reads the file and repeats the Sync rule without being reminded." width="560" />
  </picture>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/settings-history-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/settings-history-light.svg" />
  <img alt="The History page: this session's saves, Share or settle, and the timeline of how the work evolved across sessions." src="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/settings-history-light.svg" width="720" />
</picture>

The History page is a map of what was decided and when: each ruling keeps a stable id across saves, and the timeline shows every save and hop.

### Languages

English, Română, Français, Deutsch, Español, Italiano, Português (Brasil), Bahasa Indonesia, 日本語, 한국어 and 简体中文. Every string went through native review. Setup asks for the language first.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/languages-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/languages-light.svg" />
  <img alt="The Save due band in English, Japanese, German and Brazilian Portuguese." src="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/languages-light.svg" width="720" />
</picture>

### Off by default

| Feature | What it does | What it uses |
|---|---|---|
| Keep warm | While you are idle, one small request shortly before the cache lapses restarts its timer, for 1 h, 3 h, 8 h, 1 day or always (2 days, 3 days and 1 week are in the plugin options). On a 5-minute cache it pings about every 4 minutes and stops after about 45 minutes | Each ping re-reads the cached chat and counts toward your plan limits |
| Effort per message | Haiku reads each message and picks low, medium or high effort, on Opus and Sonnet only | One small Haiku request per message |
| Quicker model (experimental) | A message judged simple is answered by Haiku, only while the chat is short | The judging request; a weaker answer if the judgement is wrong |

Automatic saving and the usage prompt are on by default; both can be switched off. The [judge guide](docs/guide-judge.md) covers Haiku and the optional Jev judge.

## What it sends and runs

- **Claude models, through your own login.** Saves, compaction summaries, the quick judge and keep-warm pings run on Claude models in your Claude Code session. Nothing goes to another Anthropic account.
- **Jev, only if you turn it on.** When you choose Jev as the quick judge and set your own key, savepoint sends each message you type to TypeSafe (`api.typesafe.ai`, a third-party service from [typesafe.ai](https://typesafe.ai)) to pick an effort level. The key comes only from the plugin's secure Jev key setting (`/plugin configure savepoint@savepoint`), never from a file or your environment. Off by default.
- **Read-only git.** `git` reads the branch, the last commit and the status for the save. It never commits, pushes or changes a repository.
- **Opening folders and links.** `explorer`, `rundll32`, `open` or `xdg-open` open the folder, file or link you select. On Windows, PowerShell brings an open folder window to the front.
- **Moving files to the trash.** When you delete a save, PowerShell (Windows), `osascript` with Finder (macOS) or `gio trash` (Linux) moves it to the trash, so it can be restored.

The full list of what savepoint reads, writes and sends is in [privacy](docs/privacy.md).

## Install

Needs Claude Code 2.1.287 or later; in the desktop app, 2.1.329 or later for the band and drawer ([installation](docs/installation.md)).

```text
claude plugin marketplace add YounndAI/savepoint
claude plugin install savepoint@savepoint
```

Or load it for one session from a clone: `git clone https://github.com/YounndAI/savepoint` then `claude --plugin-dir ./savepoint/plugin`.

The [installation guide](docs/installation.md) covers every route, what works where, and updating.

### First run

1. Install savepoint with the two commands above.
2. Open a new session. The band appears above the prompt.
3. Type `/save`, or keep working and let automatic saving save at a pause.
4. Open the drawer and pick **Clear and continue** or **New session** to carry on from the save. In the terminal, which has no drawer, `/savepoint handoff` gives you the line to paste into a new chat.

## Updating

Your saves are plain files in your folders; an update does not touch them. Read the [changelog](CHANGELOG.md) first. Settings, About, **Check for updates** opens the release page; savepoint does not check in the background.

## For agents

savepoint is a Claude Code mod that installs as a Claude Code plugin. There is no npm package and no CLI of its own.

Install from a terminal:

```text
claude plugin marketplace add YounndAI/savepoint
claude plugin install savepoint@savepoint
```

Inside a Claude Code session:

```text
/plugin marketplace add YounndAI/savepoint
/plugin install savepoint@savepoint
```

Update or remove it:

```text
claude plugin marketplace update savepoint
claude plugin update savepoint@savepoint
claude plugin uninstall savepoint@savepoint
```

Restart Claude Code to apply an update. Saves are Markdown files in `.claude/savepoints` inside the project, one per session, named `<date>-<session id>.md`; `/savepoint project-folder` shows or changes the folder.

Commands an agent can run at the prompt include `/save`, `/save-export <file.md>`, `/save-settle <Q#> <answer>`, `/can-compact`, `/savepoint refresh` and `/savepoint handoff`, which returns a `Continue from my save: <path>` line to paste into a new session. Notes come from the person: `/save-note` takes only text the person typed. [Commands](docs/commands.md) has every command.

savepoint registers two tools, `save_draft` and `settle`. Call `save_draft` only when savepoint asks for a save, with the whole draft; call `settle` only after the person has answered a conflict question. Never write the save file yourself. The [save protocol](docs/protocol.md) has the details.

To change the repository, read [AGENTS.md](AGENTS.md) for the rules and [CONTRIBUTING.md](CONTRIBUTING.md) for the checks.

## Support

- Questions and examples: [GitHub Discussions](https://github.com/YounndAI/savepoint/discussions)
- Bugs and feature requests: [GitHub Issues](https://github.com/YounndAI/savepoint/issues)
- Vulnerabilities: [SECURITY.md](SECURITY.md), never a public issue
- Trademark misuse and legal questions: office@younndai.com

## Part of YounndAI

YounndAI is a philosophy of structure, the Quiet Law beneath the architecture. The law comes first; the tools follow. Its four principles: Discipline with Flow, Human before Machine, Structure before Scale, Continuity before Chaos. savepoint was built following them. The settings dock has a YounndAI page with the principles, and a Lyt page: [Lyt](https://linkyourthink.com) lets your agents find your saves again, in any chat. savepoint's save protocol is written in [YON](https://github.com/YounndAI/yon).

## Sponsor

Sponsorship helps these tools grow: [sponsor YounndAI](https://github.com/sponsors/YounndAI).

## License

Copyright 2026 MARLINK TRADING SRL (YounndAI)

savepoint is licensed under the [Apache License, Version 2.0](LICENSE).

Unless required by applicable law or agreed to in writing, software distributed under the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied. See the [LICENSE](LICENSE) and [NOTICE](NOTICE) files for the full terms.

The savepoint logo artwork is reserved and is not covered by that license; forks should use their own name and logo.

## Trademarks

**YounndAI™** is a trademark of MARLINK TRADING SRL. The license does not grant you any rights to use it. You may use it to truthfully describe your use of savepoint or to attribute YounndAI products, but not to name your own products, services or company, to imply endorsement, or in domain names. See [TRADEMARK.md](TRADEMARK.md).

## Contributing

External code is not merged yet. Pull requests will open once a CLA check runs on each one. Each contributor then signs the [Individual CLA](CLA.md) or the [Entity CLA](CLA-entity.md). See [CONTRIBUTING.md](CONTRIBUTING.md).

---

<p align="center">
  <a href="https://allemaar.com">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/allemaar-logo-ondark.png" />
      <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/allemaar-logo-onlight.png" />
      <img alt="allemaar" src="https://raw.githubusercontent.com/YounndAI/savepoint/main/assets/readme/allemaar-logo-onlight.png" width="160" />
    </picture>
  </a>
</p>

<p align="center">Made by <a href="https://allemaar.com">Alexandru Mareș</a> · <a href="https://younndai.com">YounndAI™</a> · © 2026 MARLINK TRADING SRL</p>
