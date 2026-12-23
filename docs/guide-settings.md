# Settings

Open the settings from the drawer's Settings tile, or with `/savepoint settings`. The dock has nine pages in four groups, in the same order at every width: **Work** (Saving, Continue, History), **Activity** (Requests, Judge), **Look**, then **About**, **Lyt** and **YounndAI**. On a narrow dock without room for nine labels, Lyt and YounndAI leave the tab bar; About links to YounndAI, and the YounndAI page links to Lyt. A change applies at once.

## Saving

| Setting | Choices | Default |
|---|---|---|
| When to save | Remind me · Save for me · Save + compact · Off | Save for me |
| Save point | 60% · 70% · 75% · 80% · 90% of the way to compaction | 75% |
| Save as you go (shown for Save for me and Save + compact) | On · Off | On |
| Quick saves (who writes a save from a short or cold chat) | Sonnet · Haiku | Sonnet |
| Usage prompt | On · Off | On |
| Where saves go | Open folder | `.claude/savepoints` in the project |

The page also shows the last save and how full this chat is. **Remind me** asks you on the band; **Save for me** saves on its own at the save point; **Save + compact** saves, then compacts and carries on from the save; **Off** saves only when you press Save now. **Save as you go** also saves at pauses before the save point: after 10 edits or messages (at most every 30 minutes), after two hours, or before a one-hour cache goes cold; the exact rules are in [Saving and continuing](guide-saving-and-handoff.md#save-as-you-go). The Automatic saving card in the drawer shows Save as you go while that is on, else the save point, and says when automatic saves are paused; Save now still works. The usage prompt is described in [Keep warm](guide-keep-warm.md#the-usage-prompt). To use another folder, run `/savepoint folder` for this session or `/savepoint project-folder` for the project ([commands](commands.md)).

## Continue

| Setting | Choices | Default |
|---|---|---|
| Continue here by | Clearing · Compacting | Clearing |
| Start from the save | On its own · Wait for me | On its own |

What each way of continuing does is in [Saving and continuing](guide-saving-and-handoff.md#continue-from-a-save). Clearing will not run while subagents are still working; background shells are not visible to savepoint. The page shows only those two choices and your current picks, with no summary above them. Two dimmed tiles under **Coming soon** do nothing yet: Continue on the band and Your own command.

## History

Saves, snapshots, sessions, Review this session and Bring back: see [History and sharing](guide-history.md). Saves per page: 5, 10, 20 or 50 (default 5).

## Requests

| Setting | Choices | Default |
|---|---|---|
| Keep warm while idle | Off · 1 h · 3 h · 8 h · 1 day · Always | Off |
| Compaction model | Same as chat · Sonnet · Haiku | Same as chat |

The Cache clock tile shows how much longer the next reply can read from the cache; while keep warm is on it shows **Kept warm**, and the setting below says for how long. **Keep-warm requests** counts today's pings from the run log and, once a ping has run, the largest chat size kept warm (the cold re-read it held off). **Compaction model**: Same as chat keeps Claude Code's own compaction; Sonnet or Haiku writes the summary instead, and if that fails, Claude Code compacts as usual. See [Keep warm](guide-keep-warm.md).

## Judge

| Setting | Choices | Default |
|---|---|---|
| Effort per message | Off · Auto | Off |
| Model routing (experimental; only while the chat is under 150k tokens) | Off · Haiku | Off |
| Who judges | Haiku · Jev (TypeSafe) | Haiku |
| Jev key (while Jev is picked) | Open setting (shows Key set or No key) | none |

See [Judge](guide-judge.md).

## Look

| Setting | Choices | Default |
|---|---|---|
| Theme | Match Claude Code · Dark · Light | Match Claude Code |
| Language | Auto, English, or any installed language | Auto |
| Motion | On · Off | On |
| Background art | On · Off | On |
| Second line (the facts under the state) | Always · When needed · Hidden | Always |
| Ready to compact | Always · When needed · Hidden | When needed |
| Not committed count | When needed · Hidden | When needed |

The list shows **Auto**, English, and every language file savepoint found in its `hooks/i18n/locales/` folder, each by its own name. **Auto** follows Claude Code's `language` setting if a matching file exists. Otherwise it uses English. A pick applies at once in this window; other windows follow within about 30 seconds. If a chosen language's file is removed, savepoint treats the pick as **Auto** until the file returns, matching what the picker shows. Traditional Chinese uses a Traditional Chinese file when one is installed, otherwise English, never Simplified Chinese; Gan uses Simplified Chinese.

## About

The page lists **Doctor** ([guide](guide-doctor.md)), **Made by Alexandru Mareș** (allemaar.com), **Part of YounndAI™** (the YounndAI page and younndai.com), GitHub, **Report a bug** (a new GitHub issue), **Check for updates** (opens the releases page), **Open run log**, and **Uninstall**. **Uninstall** asks you to press twice and leaves your save files where they are. The version shows once, beside the name at the top of the dock. Run `/savepoint setup` to go through setup again.

## Lyt

Lyt is a YounndAI tool that keeps Markdown notes your agents can find in any chat. The page shows your latest save's frontmatter as a Lyt note (title and tags from the real save), what a vault, mesh and pod are, five use cases (each opens its page on linkyourthink.com), the install command with **Copy**, a prompt to give your agent with **Copy prompt** and the command it runs, and links to the quickstart, use cases, GitHub and npm. savepoint installs nothing and runs nothing here; Copy only fills the clipboard.

## YounndAI

The page explains what YounndAI is, lists its four principles (the Quiet Law) in one line each, and notes that savepoint was built following them. **Open the Lyt tab** goes to the Lyt page; YON opens its GitHub page. **Sponsor** opens github.com/sponsors/YounndAI; **younndai.com** and **GitHub** open those sites. Sponsorship helps these tools grow.

## The plugin settings file

Most settings are also stored as plugin options under `userConfig` in `.claude-plugin/plugin.json`. A few values exist only there: Keep warm for 2 days, 3 days or 1 week.
