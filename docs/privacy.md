# Privacy: what savepoint reads, writes and sends

savepoint is a mod that runs inside Claude Code, in the same process, with access to your chat. Read this before installing it. This page is the source for these facts; other docs link here.

## Reads

| What | Why |
|---|---|
| The chat transcript | To write a save when the cache is cold or the chat is short, and to keep your last messages word for word |
| Your messages in the chat: counted, the last one hashed, and the id of the last row a save covered (kept in the session's state, never written to a file) | So Clear and continue, New session and copying the continue line ask you to save first when you wrote since the last save |
| How full the context is | For the save point, Save due and the facts line |
| When you sent each message since the last save (times only, up to 100, kept in the session's state, never written to a file) | So Save as you go can count your messages as new work |
| Prompt cache timing and lifetime, from Claude Code's usage reports and each reply's token counts | For the cache minutes, Cooling, Asleep, keep warm and Save as you go |
| Your five-hour and weekly usage limits, from Claude Code's usage reports | For the usage prompt; only while it is on. No numbers are shown |
| File edits made in this session | For "N changes" |
| `git status`, `git rev-parse` and `git rev-list` in repositories this session edited | For "N not committed" and the save's Facts (branch, commit, uncommitted files); cached for 30 seconds; read-only |
| The program name and outcome of test, build, lint and type-check commands Claude ran | For the Facts block's last check line |
| The type and description of background work still running when a turn ends | For the Facts block |
| The previous save, its ledger, its session history, the session note and your notes; for the first save of a continued chat, those of the save it continues from, found through the session notes in the folder when needed | So a new save builds on the last one and nothing decided is lost, and so Continue and Share carry the full words of rulings a long save shows short |
| The plugin's Jev key option (`jevKey`, kept by Claude Code in secure storage) | The Jev key, only once Jev is picked as the judge (the Judge page also checks whether one is set) |
| Whether `~/.config/jev/.env` exists (never its contents) | To show a one-time note asking you to move the key into the Jev key setting |
| Its own settings, and Claude Code's theme setting | To behave as you configured |
| Claude Code's `language` setting | For Auto language: savepoint shows that language when a matching file exists, otherwise English. Read at session start and when you pick Auto, then every 30 seconds while the pick is Auto or names a language with no file (which acts as Auto). When that one setting cannot be read on its own, savepoint reads Claude Code's whole settings object once and keeps only its `language` value |
| The language files in savepoint's own `hooks/i18n/locales/` folder | To show savepoint in your language. Only `.json` files directly in that folder, named like `fr.json` and up to 1 MB, are read. Where Claude Code's folder listing gives only names, savepoint cannot tell a link from a plain file before reading it |
| Its language pick: the list of store keys in Claude Code's plugin store (each pick is a `language@...` key whose name holds the pick), an earlier version's `language@<id>` keys, and the older `language` key | To show the language you picked, including in other windows: the newest pick wins. Read at session start, when you pick, and every 30 seconds |
| The list of files in its own installed `hooks`, `hooks/i18n` and `hooks/i18n/en` folders | For Doctor, to find files left over from an older version |

## Writes

| What | Where |
|---|---|
| Save files (Markdown), one per session | The save folder: `.claude/savepoints` in the project by default, or the folder you set |
| The ledger: one JSONL file per line of work, a row for every ruling, dropped item, lesson and question, plus each later change, word for word. Past 2.5 MB its history moves, unchanged, to `<line of work>.part-<n>.jsonl` beside it, and the ledger keeps each item's first row and current state | `<save folder>/ledger/` |
| The session history: lines that left the save, word for word. Past 500,000 characters it is copied whole to `<line of work>.part-<n>.md` beside it | `<save folder>/history/<line of work>.md` |
| Snapshots of the save before a compaction, a clear, a new session or a new day | `<save folder>/history/<session>/` |
| Session notes (`session-<id>.md`) and a map of the folder | The save folder |
| Your notes (`/save-note`) | A notes file beside the save |
| Staged copies of the save, its notes, the ledger and the session history while each is written, with a short fingerprint file beside each; emptied once the write reads back | `<save folder>/.staging/` and `<save folder>/history/.staging/` |
| A lock file (`.savepoint.lock`) while a save runs, emptied afterwards | The save folder |
| A draft of the save (`<save>.draft.md`), written by Claude in the chat when a save needs a turn and savepoint's own save tool is not available; emptied once the save is written | Beside the save |
| The last 10 messages before a Refresh or Compact and continue, fewer when together they pass 98,000 characters, put back after it compacts (`<save>.tail.md`) | Beside the save |
| A `.gitignore` holding `*` | In a `.claude/savepoints` folder, or in a project folder you set inside a git repository, only when none exists |
| A pending Clear and continue or New session: the checked save text, its path and the project folder, until the new chat uses it | Claude Code's plugin store |
| A shared copy of a save | Only the `.md` or `.txt` file you name with `/save-export` |
| Settings and setup choices, the save folders you set, a list of your saves (path, title, project, time and size), closed items waiting to go into a session note, usage readings, the keep-warm pause and the language pick (one key per pick, `language@<time>.<window id>.<count>.<language>`, storing the same fields: the language, when it was picked, a random id for the window and a count; a window removes its own older picks, and any pick 7 days older than the newest once two newer picks exist. When the list of store keys cannot be read, a pick is refused and nothing is written) | Claude Code's plugin store |
| The shown language: its tag, name and messages (up to 896 KB), so a reload does not flash English | Claude Code's in-memory plugin state, gone when Claude Code closes |
| Run log: every save, continuation, keep-warm ping and judged message, with model, tokens and time; language file problems and the first missing text per language (no file paths); at session start, whether the runtime has timers | `~/.claude/savepoint/diag/`, one file per session |

savepoint does not change your project files and never commits. It moves a file to the Recycle Bin or trash only after you confirm: a Doctor fix, or deleting a save from the saves list.

## Sends

All model calls go through your own Claude login, as Claude Code does, unless noted.

| Request | Model | Content | When |
|---|---|---|---|
| Save, warm cache | A fork of the chat | The cached chat, the previous save, every active ledger item in full, rulings closed as done in the last 24 hours (the first 100 characters of each, 60 lines at most), and the Facts lines | When a save runs, the cache has 2 minutes or more left and the chat is not short |
| Save, cold cache or short chat | Sonnet, or Haiku if picked | The transcript (capped), your messages word for word, the previous save, every active ledger item, the same list of rulings closed in the last 24 hours, and the Facts lines | When a save runs otherwise |
| Compaction summary | Sonnet or Haiku | The chat, as Claude Code would compact it | Only when Compaction model is not Same as chat |
| Effort or routing pick | Haiku | The first 4,000 characters of each message you send, with one classifying question | Before each of your messages, only while Effort per message or Model routing is on |
| Routed message | Haiku | The whole request your model would have received | Only for a message judged simple while the chat is short |
| Effort or routing pick, Jev | Jev (TypeSafe, `api.typesafe.ai`) | The first 4,000 characters of each message, the question, and your key as a bearer token | Only while Who judges is Jev and a key is found; always `https://api.typesafe.ai`, declared in the plugin manifest's `network` hosts |
| Judge test | Haiku, or Jev when Who judges is Jev | The fixed sample `Rename the variable x to count in one file.` and the question; for Jev, also your key as a bearer token | When you run `/savepoint judge test` |
| Refresh double-check | A fork of the chat | The cached chat, the save, every active ledger item and the same list of rulings closed in the last 24 hours, asking for a corrected save | When you run Refresh, before it compacts |
| Keep-warm ping | The chat's model | A tiny request on the cached chat | While keep warm is on and you are away, on a 5-minute cache for about 45 minutes at most, and once when you press Keep warm in the band, whatever the setting |
| Continue from my save | The chat's model | The save, attached to your message: with the full words of its rulings, active rulings, questions and dropped items from the ledger, your notes, the same list of rulings closed in the last 24 hours, and the full words of a closed ruling that the scope of an active one names | When you send a `Continue from my save: <path>` message, for example after New session, and with the next message after Clear and continue, Compact and continue or Refresh. After the first two savepoint sends that message, "Continue from my save.", itself, unless Start from the save is Wait for me |
| Fallback save turn | The chat's model | A message in this chat asking Claude to write the save | When a background save you asked for fails, or an automatic save at the save point fails while you are away. Never for a Save as you go save |
| Review this session | The chat's model | A message in this chat asking Claude to check the save against its history | When you press Review this session or run `/savepoint review` |

The messages savepoint sends in your chat, the slash commands it runs and its file names are listed in the [plugin README](../plugin/README.md).

savepoint also opens links in your browser or the app when you press them: GitHub, the releases page, a new issue, `claude://code/new` for New session, and on the Lyt, YounndAI and About pages the fixed addresses in `hooks/brand-pages.ts` (linkyourthink.com, younndai.com, allemaar.com, GitHub Sponsors and the YounndAI GitHub and npm pages). Opening a link sends nothing from savepoint; your browser fetches the page. The Lyt page reads the title and tags of your latest save (already listed for the History page) and only displays them. The brand marks are read from the plugin's own `assets/brand/` folder; nothing is fetched.

savepoint sends no analytics or telemetry. It sends nothing to the author. There is no background update check.

Automatic saves run at the save point and, with Save as you go on (the default), at earlier pauses with new work: after 10 edits or messages (at most every 30 minutes), after two hours, or before a one-hour cache lapses. Automatic saves are at least 10 minutes apart. Each is one of the first two requests above. If a save at the save point fails while you are away, the fallback save turn is a third kind.

Every request above that uses your Claude login counts toward your Claude plan limits. Jev requests go to TypeSafe under your TypeSafe key and count toward that account, not your Claude plan. The run log lists each request with model, tokens and time.

## Sensitive values

- **Setting the Jev key.** The key is set only in the plugin's Jev key setting, with `/plugin configure savepoint@savepoint` or the Judge page's **Open setting** button. savepoint has no field of its own for it. The Judge page shows only "Key set" or "No key", never any part of the key.
- **Where it is kept.** Claude Code keeps the setting in secure storage. savepoint writes no key file. It no longer reads, writes or removes `~/.config/jev/.env`: it only checks whether that file exists and, once, shows a note asking you to move the key into the setting. The file is left as it is. savepoint never reads a key or an endpoint from your environment.
- **Where it never goes.** savepoint holds the key in memory only while it is in use, and never writes it to its store, a save, the last-messages file, the run log, a toast or the prompt box. It is sent only to Jev. `/savepoint jev-key` never takes a key as an argument; a key typed there is not kept and is replaced with `[key not kept]` in anything savepoint writes or sends.
- **Removing it.** Clear the Jev key setting. Any old `~/.config/jev/.env` is yours to delete: savepoint never touches it.
- **Facts.** The Facts block holds the session folder, the git branch, commit and up to 8 uncommitted file names, a last check line (category, program name, passed or failed, time; never arguments or environment) and running background work with paths, key=value pairs and long tokens removed. It is in the save and goes to the model with a restore.
- **Secrets in chat text.** savepoint replaces values it recognises as secrets with `[key not kept]` before chat text, a save or your notes go into a model prompt (saves, the judge's Haiku and Jev requests, and the latest reply added to a warm save), a restore, the last-messages file or a Share copy with Hide private on. It catches a key typed after `/savepoint jev-key`, `NAME_KEY=`, `_TOKEN=`, `_SECRET=` and `PASSWORD=` style lines, `sk-` style keys, and `Bearer` tokens. This is best effort: a secret in another format passes through. A fork of the chat still sees the cached chat as Claude Code holds it; savepoint cannot change that text.
- **Save content.** Saves can contain anything that was in your chat, including secrets you pasted. They live in your folders: keep them out of public repositories if your chats hold sensitive material. Share with Hide private on replaces the recognised secrets above with `[key not kept]`, and folder paths (including folders with spaces), your username and email addresses with `[hidden]`. It is best effort: read the copy before you give it to someone else.

## Known limits

- The run log has no automatic cleanup.
- savepoint cannot tell whether a managed machine or a Team or Enterprise setup blocks its hooks.

See also [SECURITY](../SECURITY.md).
