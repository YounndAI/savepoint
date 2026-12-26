# savepoint save protocol (save format 2.1)

`protocol.yon` is the canonical copy of the mechanics: steps, ids, marks, caps, restore rules and invariants. This file explains them and holds the two texts the model reads: the draft instructions and the restore wrapper. Caps and mark words are not repeated here; read them in `protocol.yon`.

## 1. The format in one paragraph

A save is one Markdown file per session with everything a person or a fresh chat needs to resume the work. The model drafts the body; code owns everything mechanical: the ids, the ledger, the frontmatter, the session line, Facts, Notes and the list of changes. Every ruling, dropped idea, lesson and open question gets a stable id (`[R12]`, `[D7]`, `[L3]`, `[Q4]`) and a row in an append-only ledger, so nothing the person decided is lost or reworded between saves. A ruling the draft leaves out stays, word for word; only an explicit mark closes one. When two rulings disagree, the newer holds on the shared point until the person settles it. The format is for any long work: writing, planning, research or building. Fields that only apply to code (branch, tests) appear only when their source returns a value.

## 2. Ids

An id belongs to one whole top-level bullet, with its nested lines. Code assigns the id. The model only copies it.

- **Form:** `[R12]` at the start of a top-level bullet, followed by one space. R for rulings, D for dropped, L for learned, Q for open questions. No leading zero, at most 6 digits.
- **Where it is read:** only at the start of a bullet under Rulings, Dropped, Learned or Open questions, or inside a mark. "D7" in a plan step, "Phase N", or `[conflict]` in prose are never ids. This keeps plan labels from colliding.
- **Never before "(":** `[R12](…)` is a Markdown link. The renderer always puts a space after the id and the check rejects `](`.
- **New items:** the model writes `[new]`. Code mints the next number from the lineage counter.
- **Input and output differ:** the save prompt shows the full ledger text of every active entry, once. The previous save goes in without the entries that show an item as any of its ledger rows had it, so a line older than its ledger never looks edited by hand; a line a person added or edited stays in. The model writes only what changes: a new item in full, a mark as the id and the mark alone. Everything it leaves out stays as it is. Code also expands id-only bullets from the ledger.
- **Risk:** a model that forgets to mark R4 superseded leaves it as it was. The ledger keeps R4 active, which errs on the safe side; a later save or the person can still mark it.
- **Invented or wrong-kind ids:** stripped; the bullet becomes `[new]`; logged.
- **Text drift:** for Rulings and Dropped the ledger text wins, because those are the person's words. If the draft adds a quote the ledger lacks, it becomes a new item and an open question names both ids.
- **Same or new:** a new item reuses an id only when the words match apart from spacing and letter case. For lessons and questions, quote marks and the punctuation at the end may differ too. A new ruling or dropped item that differs only in signs or symbols, such as +5% and -5%, is kept beside the old one, and an open question names both.
- **No ledger row:** when a line of the previous save has an id the ledger cannot show, because its row is damaged, the line is carried over as it is. A line cut short with "…" is never made a ruling of its own.
- **Never reused:** counters are the max of the ledger and `meta.ids`, so archiving or merging never frees a number. Counters travel in frontmatter across hops; the new session writes to the same ledger, named by the lineage's first session.
- **Refresh double-pass:** the second guard pass matches `[new]` bullets by key against items minted earlier in the same save id and reuses them. Nothing is minted twice.

## 3. The ledger

One append-only JSONL file per lineage: `<save folder>/ledger/<lineage>.jsonl`. A row per event:

```json
{"id":"R21","kind":"R","text":"…first words, verbatim…","date":"2026-11-24","status":"active","location":"save","by":"person","session":"a1b2c3d4","updated":"2026-11-24T04:10:00+02:00","hash":"9f2c…"}
```

Rows may also carry `save` (the save that wrote the row), `key` (a flag key), `target` (a mark target), `mark` (an overlap, `kept` for a finished-looking ruling the model was asked about and kept, or the note of a done mark, such as `(done, PR #24)`) and `scope` (a ruling's scope after an overlap answer, preserved on later rows). Statuses and locations are listed in `protocol.yon`. The first row of an id is never edited; changes append rows.

**Lineage.** A lineage id is the first session's 8-hex id, or a safe slug of letters, digits and dashes; any other value causes savepoint to refuse the save, so it never becomes part of a path. When a session moves to another save folder, the lineage's ledger rows are copied into the new folder's ledger first. Counters are the max of the ledger, every source save's `meta.ids` and every id a source save shows. If a save has ids but no ledger, savepoint refuses the save instead of starting a fresh ledger that would reuse those ids. Saves take turns, across windows too, through a lock file in the save folder (a lock older than 30 seconds counts as free): each re-reads the ledger inside its turn, appends only rows the ledger lacks, and mints again if another writer took one of its new ids. The ledger is the source for restoring omitted items and for the restore's full Dropped list.

**Folding.** The host reads and writes at most 4 MiB at a time, so the ledger cannot grow forever. When an append would take it past 2.5 MB and folding would shrink it by at least 15%, savepoint copies the whole ledger, unchanged, to the next free `<lineage>.part-<n>.jsonl` beside it. Then it rewrites the ledger as each item's first row, its rows carrying an answer key or a kept answer, and one row with its current state. Every reader of the ledger alone, older versions included, still sees every item's current state; the part files keep the full history and are not read back. If a ledger is still over 4 MB after folding, the save is refused and logged.

## 4. Marks

Marks are fixed English tokens in every language (`protocol.yon`, map `Marks`). They are read only at the end of a bullet, one after another: a mark inside the words, such as a ruling that quotes "(done)", is the person's text. One full stop, comma or semicolon may follow a mark. A mark that names an id is applied only when the target exists, has the right kind, is not the item itself and creates no cycle. Otherwise the mark is dropped, the item stays active, and the save log says why. Every applied supersede, lift, reinstate or answer adds one line to **Changed since last save**, for example: `R4 superseded by R22`. `(superseded by [new])` names the nearest new ruling above it, or the first one when none is above.

- **On a new item**, only the marks its kind uses are read. Any other mark at its end, such as `(scope: the yearly plan only)`, stays in its words. A new ruling with `(done, PR #12)` keeps the note and stays open; a plain `(done)` closes it.
- **Brackets inside** an answer or a scope are read when they pair up. A question never takes its own answer, or a mark with words after it, as its new words; the log says when a mark was not read.

### Closing finished rulings

A ruling leaves the save only through an explicit mark. Leaving it out of a draft never closes it.

- **What counts as done:** `(done)`, or `(done …)` whose note is nothing but commit ids, PR numbers or dates, such as `(done, PR #12)`. The Archive line keeps the note. "(done, not sent yet)" and "(done in 2027)" stay open.
- **Only new marks count.** A mark is new when removing it leaves exactly the ledger's own words, or when the bullet is the id and the mark alone. Settle and Bring back pass the whole file through the guard again, so a mark that was already part of a ruling's words must not fire there.
- **Refused:** `(done)` on a ruling that an active scope, an overlap (one in the same draft too) or an open overlap question names. It stays open and the log says what names it.
- **Asked once:** older rulings can say done in their own words and still be open. Each save asks the model about at most 80 of them, oldest first. `- [R12] (done)` closes one. `- [R12]` alone keeps it, and the ledger remembers the answer, also after an overlap is settled or the ledger is folded. No answer changes nothing. Haiku is never asked.
- **Easy to undo:** for 24 hours the draft prompt and the text sent to the next chat list what was closed as done. `- [R12] (reinstated)` brings one back with its first words.

### Conflicting active rulings

1. The model marks the newer ruling `(overlaps [R4])`.
2. Code keeps both active. The newer wins on the shared point; the older still holds elsewhere.
3. Code opens one question: `- [Q9] [conflict] R22 and R4 overlap; R22 holds on the overlap until you decide. Waiting on: you.`
4. At the first chance the agent runs the overlap procedure below, once.
5. The answer is recorded as `(answered: …)` on Q9, and code applies the matching ruling marks.

**Overlap procedure** (built into savepoint; needs no other skill; `proc:overlap-*` in `protocol.yon`):
1. Show both rulings word for word from the ledger, with ids, dates and who made them.
2. Offer four answers: newer wins on this point · older wins · both hold, with the split scope in one line · new wording that replaces both.
3. Recommend one, with a one-sentence reason from the work.
4. Ask the person once, in one message, at the first chance. If passed over, mark `(passed over)` and do not ask again on your own.
5. Record `(answered: <option and wording>)`. Code applies: newer wins → the newer holds on the shared point and the older stays active with `(scope: holds except where [newer] overlaps; [newer] wins there)`; older wins → the newer stays active with the same scope naming the older; split → both active, the split line becomes the newer ruling's `(scope: …)`; new wording → a new ruling, both old ones superseded. The `(overlaps …)` mark is removed once the question is answered. Code writes the scope and preserves it on every later row.

A question about two rulings that read alike takes the same four answers with the same effect. For two dropped items: newer or older wins → the other one is closed as `merged` into it; split → both stay dropped; new wording → one new dropped item, both old ones merged into it. An answer that cannot be applied, such as a split without words, leaves the question open.

Until answered, the newer holds on the shared point. The agent never picks silently.

### Dropped revivals

This is the only contradiction code flags. It has two triggers: the model writes `(revives [D7])` on a bullet, or a bullet's key equals an active Dropped key exactly. Code never deletes or rewrites the bullet. It opens `[Q] [conflict] … may bring back D7 …`, keyed on (D7, bullet hash). Once answered, that key never fires again. When the marked bullet is itself an open question, code keeps the person's words and only adds the [conflict] tag and the D id to it, so no second question appears.

## 5. Draft instructions (sent to the model)

```text
A fresh agent, or the person, resumes this work from this file alone. Write only what changes what they do next. Write every part below in full, except items with ids that stay as they are.

Ids: every active item is shown to you in full with its id, like [R12]. An item you leave out stays exactly as it is, so write only the items that change. Write full text only for an item you add ("- [new] …") or a lesson or question you correct. To change a mark, write the id and the mark alone, with nothing after it: "- [R12] (done)". Never invent an id. Never write an id directly before "(".
Marks, written in English exactly: (done) · (superseded by [R#]) · (reinstated by [R#]) · (reinstated) · (lifted by [R#]) · (overlaps [R#]) · (revives [D#]) · (answered: <answer>, with no round brackets inside) · (passed over). A new item can be the target as [new].

Write these parts, in this order. Leave out a section that would be empty; never write "none". Never point to an earlier save for the details.
State, Next, Rules and Where hold only what a fresh agent still needs. Keep, even when nothing changed: what is open, running, unchecked, blocked, owed or forbidden, and how the work is done here. Remove finished work that nothing depends on, older results, what the person was already told, and anything said twice. savepoint keeps every line you remove, word for word, in the session history beside the save. If a line you remove holds a decision or a limit from the person that still holds and is not under Rulings, add it there as [new], in the person's own words. When a document this chat has read or written already holds the details, give its path and one line instead of the details.

# <what this work is about, 3 to 7 words>
Tags: 3 to 8 short lowercase tags separated by " · ", most important first.
> **Now:** one sentence: where the work stands and the next concrete step, or who it waits on.

## Intent
The goal in at most 3 lines: why, for whom, what good looks like. Mark what you inferred (inferred).

## State
Under these labels, each only when it has items: Done: · Checked: (and how) · Not checked: · Blocked: (on what).

## Next
Numbered steps in the order they must happen. Put anything a step needs before that step. A step that waits on someone starts "Waiting on <who>:" and names the question id. Leave Next out when nothing is pending.

## Rulings
Standing decisions, in the words of whoever made them (the person, an editor, a client), quoted, dated, newest first. If a new ruling replaces an older one, mark the older (superseded by [R#]). If it conflicts only in part, mark the newer (overlaps [R#]). Write only bullets, no closing remark.
(done) closes a ruling: it leaves the save, and only the Archive keeps it. Ask: would a fresh agent do anything differently because of this line? Close it only when the answer is no, as for a request, approval or go-ahead already carried out, like "yes, send it" or "show me both versions". Never close a rule, a limit, a preference, a wording, a "not now", something still owed, or a choice later work must respect, even when the first work it led to is finished. If a finished ruling also holds something lasting, add that part as [new] in the same words and mark the old one (superseded by [new]) on the next line. When unsure, leave it open.

## Dropped
What was ruled out, quoted and dated, one line each. Never bring a dropped item back in another section. If a bullet anywhere would bring one back, keep it and mark it (revives [D#]).

## Rules
How the work is done here, and short dos and don'ts, each with its reason after "because".

## Learned
At most 5 lessons: what was tried and what happened, dated.

## Open questions
Questions only. Tag a contradiction [conflict], a choice the person may have missed [decide]. At most 3 [decide]. Mark (answered: …) or (passed over) when that happened.

## Where
A table: place | what. Files, folders, links, documents, people or contacts.

State each fact once. Bold only the one fact per section that matters most. No em dashes, no filler.
Do not write frontmatter, the session line, Facts, Notes or Changed since last save; code writes them.
Short work (fewer than 12 messages from the person): write Now, Intent, State, Next and Where, plus any item that changes.
```

Facts are passed as read-only context. The instructions do not name coding at all: a field that has no source never appears, so nothing tells a writer's save to talk about tests.

## 6. Guard, in order

1. Strip code-owned sections the model echoed (frontmatter, session line, Facts, Notes, Changed).
2. Resolve ids: known, id-only, `[new]`, invented, wrong kind, drifted.
3. Apply marks with the validity check; log each change.
4. Keep every active ledger item the draft left out, word for word. A draft that leaves out the whole Rules section gets the previous save's Rules back word for word; this is listed in Changed since last save. For the first save of a continued chat, the previous save is the one it continues from.
5. Mint ids for `[new]` (idempotent per save id).
6. Open questions for overlaps and revivals; skip answered keys.
7. Caps: Dropped stubs past 30, Learned 5, `[decide]` 3; overflow goes to the Archive with its id.
8. Drop empty sections; keep unknown headings before Where.
9. Keep the lines that left State, Next, Rules, Where and Intent in the session history (below), and name that file in Facts. Name open lines that vanished in Changed since last save.
10. Run the `@CHECK` invariants; an ABORT keeps the previous living save and writes nothing over it.

**Session history.** State, Next, Rules and Where have no ids and no ledger. Code compares the previous save with the new one. A line, with the label and heading it stood under, that is not in the new save word for word is added whole, with the day it first left, to `history/<lineage>.md` before the save is written: Rules and Where under "Still useful", State and Next under "Earlier states and steps". A line that only moved within its part is not added; a reworded one is, and so is one that went to another part. Code and paths between backticks are compared letter by letter; elsewhere spacing and bold do not count. Table rows are compared cell by cell. A changed label changes every line under it, even when only a number or a time in it is different. Under Rulings, Dropped, Learned and Open questions only words that the ledger does not hold are added: items typed by hand that have no id yet, and words the person changed or added in an item. An item typed under a label is added with that label. These, lines of Intent and lines above the first heading go under Rules, and sections of the person's own under Where, with their heading. A line of Next, or one under Not checked, Blocked or Running, that left is also named in Changed since last save (at most 8, 140 characters each), so that the next save can put it back if it is still open and not dropped, unless a line the new save adds holds nearly all its words, numbers and names included. The save names the file and its counts in Facts, the session note links to it, and the restore tells the new chat when to search it; the file itself is not sent, and a shared copy does not name it. If it cannot be read or written, the lines go back into the save under a `###` heading: "Removed or reworded lines, not open unless said above. Kept here because the session history could not be written." When a chat moves to another save folder, its history and parts are copied there; when that folder already has one, the lines it lacks are added. Anything the person writes in it stays. Past 500,000 characters the whole file is copied to `history/<lineage>.part-<n>.md`, and the current one goes on with the newest useful lines, the lines of State and Next that left in this save, and a link to that part.

**Sizes.** When a part of the current save is over its target (State 8,000 characters, Next 5,000, Rules 8,000, Where 5,000), the request shows the writer all four sizes and asks for shorter parts. Code never cuts these parts in the file, and it shortens a ruling there only past 1,000,000 characters.

**Short lines.** In the text that is sent, when it would pass the limit in section 9, in a file only past 1,000,000 characters because the host cannot write much more, and only for as many rulings as needed, code shows the oldest rulings as one line: an exact start of the first line, at most 160 characters, then 100, then 60, followed by " …". A ruling with an overlap or a scope, one that holds a code fence, or one named in another section, stays whole. A line counts as short only when it is exactly what these widths give; an ellipsis of the person's own never does. A line at the top of Rulings says that short lines still hold and which ledger file has the full words. Only the view is shortened: the ledger keeps every word. Version 1.2.0 also wrote short lines into files over 80,000 characters; continuing, sharing or saving puts the full words back.

## 7. File layout

```yaml
---
title, created, modified, tags, purpose, topic, mesh-visibility, weight,
meta: {map, session, carried-from, hop, <foreign keys>, session_note, lineage, ids}
format: 2
save: N
---
# <title>                                                      model
`Session <id8> · saved <local time> · save N · <M> messages · <folder>`   code
Session: [[…]] · Map: [[…]] · Timeline: [[…#Timeline]] · Archive: N    code
Reading: ids are stable; marks decide status; Dropped stays dropped; Archive is history.   code
> **Now:** …                                                   model
## Facts                                                       code, only with a non-basic field
## Intent … ## Where                                           model, guarded
## Changed since last save                                     code mark log + model lines
## Notes                                                       code, only when notes exist
```

The body `Tags:` line is lifted into frontmatter by code and not kept in the body. The frontmatter keys `topic`, `mesh-visibility` and `weight` follow the YON / YounndAI note conventions, so notes tools that read them can index saves.

## 8. Write order

Session history, ledger, Archive (session note), then the save. `$.fs` has no rename or delete, so each file is staged: the text goes to `<save folder>/.staging/<file>` (a ledger to `.staging/ledger/<file>`) with a hash trailer and is read back whole; then the target is written and read back; only then is the staged copy emptied. A crash before the target is touched leaves the old file; a crash after leaves a complete staged copy, which the next save restores (any complete `<file>.tmp` left by an older version is also restored). A `<staged>.base` file beside the staged copy also records a fingerprint of the file as it was before the write, so recovery puts it back only when the file still matches that fingerprint or is a cut-off start of the staged text; any other content is an edit made since, and is kept. Readers, the map, session views and restore never read `.staging`. The ledger is re-read and merged, never rewritten from memory. A failed first save never writes an empty file, and savepoint never deletes a save. Every save also queues for the Archive any item archived in the ledger that is not yet in the session note. Ledger rows ahead of the save are harmless because counters take the max. The turn fallback writes `<path>.draft.md`, never the living file.

## 9. Restore wrapper (sent with a restore, not stored)

Code strips frontmatter in memory, leaves out items the ledger has closed since the save, sends Dropped once (in full, from the ledger, in place of the save's Dropped section), puts the full words of short lines back (anything typed after the "…" stays behind them), takes overlap marks and scopes from the ledger, lists active rulings and open questions the ledger has and the save lacks (after a crash between the two writes), adds the words of a closed ruling that an active scope still names, and lists what was closed as done in the last 24 hours. When the ledger cannot be read it warns that Dropped and the latest status are missing, and that rulings ending in "…" are missing words. When only some rows are damaged, it names the items it could not complete. A shared copy says its rulings are shortened and names no file.

The limit is 100,000 characters for the whole text, notes included once, because the host shows only the start of a longer block. Over it, long lines of Where, State and Rules are shortened first, with a line that says the save file holds them whole. Then Dropped goes to one line each; if that is not enough, the line that names the session history is left out, though the file still has it; and last the oldest rulings go to short lines. Next is never shortened, and nothing is cut off the end. Continuing is refused only when the text that would be sent is still too long, whatever the size of the file. The size is checked again when a new or cleared chat takes the save, and before Refresh compacts. The last messages kept by Refresh are a block of their own: at most 98,000 characters, newest first and whole, with a line saying how many were left out.

**With an older version.** Older versions read the save as before and ignore the session history. 1.1.0 refuses to continue from a file over its own limit.

The copied handoff line is `Continue from my save: <path>`, so it goes through the same restore. Then it sends only the lines whose section exists:

```text
You are resuming from a savepoint save. Read it as the current truth.
- Ids like [R12] are stable. A marked item's status is final until a newer mark changes it.
- [if overlaps] Where two rulings overlap, the newer holds on that point and the older holds elsewhere. Ask each overlap question once at the first chance: show both rulings word for word, offer newer wins / older wins / both hold with a split scope / new wording, recommend one with a reason, ask once, then call the savepoint settle tool (mcp__savepoint__settle) with the question id, the choice and any words; only if that tool is missing or fails, record (answered: …) on the question.
- [if Dropped] Dropped stays dropped. Never bring one back unless it is marked (lifted by …). The full list follows this save.
- [if Facts] Facts were written by code at save time; re-check what may have changed.
- History (snapshots, earlier sessions, the Archive) is read-only. Ask once, naming the snapshot, only when the current task needs an item. Never raise archived items on your own.
- [if Facts names a session history] The session history named in Facts is different: search it whenever the work touches it.
- [if Notes] Notes are the person's own words. Follow them as written.
```

## 10. Agent tools

savepoint registers two tools for the model. Both are mechanical steps run in code, so the model never writes savepoint's files itself.

| Tool | When the model calls it | What savepoint does |
|---|---|---|
| `save_draft` | once, when savepoint asks for a save, with the whole Markdown draft | checks ids, rulings and Dropped, restores an omitted Rules section, writes the save file and answers with the result |
| `settle` | only after the person has answered an open conflict question | records the choice (newer, older, split or reword) on that question in the ledger |

Both serve the main conversation only; a call from a subagent is refused. Neither ever carries a password, key or token: a save names where a secret is kept, never its value. If `save_draft` could not be registered, the model writes the draft to `<save>.draft.md`, never to the save itself; when the turn ends, code takes that draft only if it is non-empty and newer than the request, guards it and writes it through the same save path.
