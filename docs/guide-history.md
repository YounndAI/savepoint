# History and sharing

Settings, **History** holds everything savepoint kept about your work: your saves, the snapshots taken before context was lost, the sessions that continued the work, and the items marked done, replaced or dropped.

## Saves

History lists this project's saves newest first. Choose 5, 10, 20 or 50 saves per page. **Find** filters them by title, tags, file name, session and project (`/savepoint find <words>`); it does not search what the saves say. Each save opens in your editor. Deleting a save asks you to confirm and moves it, with its notes and last-messages files, to the Recycle Bin or trash; savepoint never removes a save outright. Its snapshots and ledger entries stay in History, and the session history in `history/` stays in the save folder. Chats that continue each other share one such file, named after the first chat, so delete it only when none of them needs it. If a notes or last-messages file cannot be moved, savepoint records the failure in the run log.

## Snapshots and sessions

Before a compaction, a clear, a new session or a new day's first save, savepoint copies the save into `history/<session>/`. These snapshots are read-only. The sessions list shows how the work moved from one session to the next, as a timeline of what was decided and when.

**Review this session** asks Claude, in this chat, to walk through that history and check that the save still matches what was decided (`/savepoint review`).

## Bring back

An item marked dropped, done or replaced stays out of later saves. Press **Bring back** twice on such an item to restore it as a new ruling; savepoint writes it to the save itself, and the change is recorded in the ledger.

## Settle conflicts

When a new ruling disagrees with an older one, the save keeps both and opens a conflict question; the newer holds on the shared point until you decide. The drawer then shows **Settle N conflicts**. The card shows both rulings word for word with their dates and offers four answers:

- **Newer wins on this point** (recommended): the older still holds everywhere else.
- **Older wins**: the newer gives way where the two meet.
- **Both hold, split scope**: each keeps its own part; you name the split.
- **New wording**: one ruling in your words replaces both.

Two rulings that read alike, such as +5% and -5%, get the same card. For two dropped items that read alike, the one you do not pick is closed, a split keeps both, and new wording is one dropped item in place of both.

`/save-settle Q3 newer wins` records the same answer from the prompt. The [save protocol](protocol.md#conflicting-active-rulings) explains how the answer is applied.

## Share a save

**Share** in the drawer opens a card where you pick what goes into a copy of the save:

| Part | Starts |
|---|---|
| Summary and goal | On |
| Next steps | On |
| Decisions (rulings and dropped) | On |
| Notes | On |
| Facts (folders, files, branch) | Off, private |
| Where (paths and links) | Off, private |

**Hide private** (on by default) replaces folder paths (including folders with spaces), your username and email addresses with `[hidden]`, and values it recognises as secrets (`PASSWORD=` style lines, `sk-` style keys, `Bearer` tokens) with `[key not kept]`. This is best effort: read the copy before you share it. The ledger, session note and snapshots are never included. `/save-export <file.md>` writes the copy to a `.md` or `.txt` file you name. An existing file is replaced only if you run the same command again within 20 seconds, and the save itself can never be the target.
