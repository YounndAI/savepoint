# Commands

These are the slash commands savepoint registers. Type them at the Claude Code prompt. Most have a button in the drawer or the settings too; the commands are there for the terminal and for when you prefer typing.

## Saving

| Command | What it does |
|---|---|
| `/save` | Saves this session now into its save file. |
| `/save-note <text>` | Adds a note every later save keeps word for word. Without text it lists your notes. Only text you type yourself is accepted. |
| `/save-export <file.md>` | Writes a shareable copy of this save to a `.md` or `.txt` file, with the parts picked on the Share card. An existing file is replaced only if you run the same command again within 20 seconds; the save itself is never overwritten. See [History and sharing](guide-history.md#share-a-save). |
| `/save-settle <Q#> <answer>` | Records your answer to a save conflict, for example `/save-settle Q3 newer wins`. The answers are newer wins, older wins, a split scope, or `new wording: ...`. |
| `/can-compact` | A checklist: is it safe to compact now? |

## `/savepoint`

| Command | What it does |
|---|---|
| `/savepoint` or `/savepoint menu` | Shows the band (if hidden) and opens its menu, with a one-line status. The terminal band has no menu. |
| `/savepoint settings` | Opens the settings dock. |
| `/savepoint setup` | Opens the first-run welcome and the seven setup steps. `/savepoint setup next`, `back`, `finish`, `done` or `defaults` drive the steps from the prompt. |
| `/savepoint refresh` | Saves, double-checks the save, keeps the last 10 messages and compacts. |
| `/savepoint review` | Asks Claude to walk through this session's history and check that the save still matches what was decided. |
| `/savepoint find <words>` | Opens History, Saves filtered to saves whose title, tags, file name, session or project match the words. `/savepoint find` alone clears the filter. |
| `/savepoint folder [<path> \| reset]` | Shows or sets the save folder for this session only; its continuations keep it. |
| `/savepoint project-folder [<path> \| check \| reset]` | Shows, checks or sets the save folder for every chat in this project. The default is `.claude/savepoints`. |
| `/savepoint handoff` | Checks the save and gives the line that continues from it in another chat: `Continue from my save: <path>`. |
| `/savepoint skills` | Lists handoff skills you have installed that could take the save. None runs on its own. |
| `/savepoint jev-key` | Says whether a Jev key is set and points to the Jev key setting (`/plugin configure savepoint@savepoint`). It never takes a key as an argument. See [Judge](guide-judge.md). |
| `/savepoint judge test` | Sends one test call to the judge in use and reports the answer. |
| `/savepoint show <state>` | Previews a band state with sample numbers; `next` steps through them, `off` ends the preview. Button presses still act on the live session. |

## For maintainers

| Command | What it does |
|---|---|
| `/savepoint-perf` | savepoint's hook call counts and timings since it loaded. |
| `/savepoint show ruler` | Shows the band's height in pixels at its bottom edge. |
