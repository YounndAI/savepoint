# Troubleshooting

Start with the [Doctor](guide-doctor.md) in Settings, About: it checks the saves folder, the run log, leftover files, the version and the settings.

| Symptom | Likely cause | What to try |
|---|---|---|
| **Save failed** | The last save did not finish; the reason is on the band | Press **Retry**; retrying is safe. Nothing was counted as saved |
| **Paused** | After a compaction the chat is still past the save point | It resumes once the chat is shorter, or press **Resume** |
| Automatic saves never happen | Automatic saving is paused from the drawer, or When to save is Off or Remind me | The Doctor's first check; Settings, Saving, **When to save** |
| **Held** after `/compact` | Edits are not saved yet | Press **Save**, or run `/compact` again within 2 minutes to compact anyway |
| Clear and continue will not run | Subagents are still working | Wait for them, or use Compact and continue |
| No cache minutes on the band | The cache is in the first half of its life, or its timing is unknown | Expected |
| The band is too busy | Motion and art are on | Settings, Look: **Motion** Off or **Background art** Off |
| "not committed" shows when you do not want it | The count is on | Settings, Look: **Not committed count** Hidden |
| The band is plain text | You are in the terminal | Expected; use the [commands](commands.md) |
| savepoint saves more often than you want | Save as you go also saves at pauses before the save point | Settings, Saving: switch **Save as you go** off |
| Keep warm sends more than expected | A long window on chats you do not return to | Settings, Requests: shorten **Keep warm while idle** or turn it off |
| Jev never answers | No key, a rejected key, an account that refuses the request, or no connection | `/savepoint judge test` gives the reason; Haiku decides in the meantime |
| A save misses something | A save is a summary | Add a note with `/save-note`, or edit the file; it is plain Markdown |
| Two bands | The mod is loaded twice | Keep one route ([installation](installation.md)) |

## Run log

Settings, About, **Open run log** lists every save, continuation, keep-warm ping and judged message, with model, tokens and time. Include the relevant lines, without private content, when you report a problem.

## Reporting

See [CONTRIBUTING](../CONTRIBUTING.md) for bugs and [SECURITY](../SECURITY.md) for anything security-related.
