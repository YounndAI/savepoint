# States

The band above the prompt tells you where this chat stands. It shows one state at a time. This guide lists every live state: what you see, what it means, what to do and what clears it. For how the band picks a state, see the [states spec](states.md).

## How to read the band

- **Line 1** starts with the state word in bold, then one sentence that says what is true now.
- **Line 2** holds the facts behind it, split by a dot: how full the chat is ("Chat 50% full"), changes not yet saved, files not committed, the time before replies slow down, and the step of a job in progress.
- **Line 3** appears only when something you cannot see would stop you: folders not checked before compacting, the way past a held compaction, or how long a long run has lasted.
- **Narrow band.** When the band is narrow, each line has a shorter form. Line 3 shows only on a wide band. A change count on line 2, including the short "16 unsaved", is never repeated on another line.
- **At most one button.** When a state has something to press, the button sits at the end of the band.
- When several states are true at once, the most urgent one wins. From most to least urgent: a failure, work in progress, a guard, a restore, unsaved work, background work, a chat going cold, then rest.

The examples below use sample values: a chat 50% full, a save point of 75%, a save 14 minutes old, 16 changes (4 from agents), and 3 files not committed.

## Getting started

### Welcome
- **You see:** a first-run picture, "Welcome to savepoint: keep your chat through compaction", with **Set it up** and **Use defaults**. Where pictures cannot be drawn, as in the terminal, the same title and one paragraph show as text.
- **Means:** savepoint has just been installed.
- **Do:** **Set it up** opens onboarding; **Use defaults** keeps the defaults.
- **Clears:** either button.

### Ready, new chat
- **You see:** **Ready** Nothing to keep yet; saving starts with your first change. / Chat 8% full
- **Narrow:** **Ready** Saves from your first change. / 8%
- **Means:** a new chat with nothing to keep yet.
- **Do:** work as usual.
- **Clears:** your first change turns it into Unsaved.
- **When to save is Off:** line 1 reads "Nothing to keep yet." at every width.
- **Without Save as you go**, or with Remind me, line 2 of the Ready, Restored and first Unsaved states also says where the next save is: "saves at 75%", or "next save at 75%" after a restore.

### Ready, size not known yet
- **You see:** **Ready** Watching this chat; its size shows after the next reply.
- **Narrow:** **Ready** Size shows after the next reply.
- **Means:** the chat has not had a reply yet, so its size is unknown.
- **Do:** nothing.
- **Clears:** the next reply.

### Ready after a restore
- **You see:** **Ready** Continuing from your save of 2h ago. / Chat 8% full
- **Narrow:** **Ready** From your save of 2h ago. / 8%
- **Button:** Open save
- **Means:** this chat began from an earlier save and nothing has changed since.
- **Do:** press Open save to read it, or carry on.
- **Clears:** your first change.

### Restored
- **You see:** **Restored** Back where you left off, from your save of 2h ago. / Chat 31% full
- **Narrow:** **Restored** Back, from your save of 2h ago. / 31%
- **Button:** Open save
- **Means:** a save was just brought into this chat. If the save's age is not known, the sentence reads "Back where you left off, from your save."
- **Do:** carry on.
- **Clears:** on its own after a few seconds.

## Calm

### Saved
- **You see:** **Saved** Everything so far is kept, as of 14m ago. / replies slow in 22m · Chat 50% full
- **Narrow:** **Saved** All kept, as of 14m ago. / replies slow in 22m · 50%
- **Means:** nothing has changed since the last save.
- **Do:** nothing.
- **Clears:** your next change, or the chat going cold.

### Saved, with folders not checked
- **You see:** **Saved** Everything so far is kept, as of 3m ago. / replies slow in 22m · Chat 78% full / Before compacting: 2 project folders not checked
- **Narrow:** **Saved** All kept, as of 3m ago. / slow in 22m · 78%
- **Means:** your work is saved, but savepoint could not check two project folders for changes not yet committed.
- **Do:** look at those folders before you compact.
- **Clears:** when the folders can be checked again.

## Unsaved and due

### Unsaved, your changes
- **You see:** **Unsaved** 12 changes since your save 14m ago. / 3 files not committed · Chat 50% full
- **Narrow:** **Unsaved** 12 changes in 14m. / 3 not committed · 50%
- **Button:** Save
- **Means:** you have changes that are not in the last save.
- **Do:** press Save, or keep working; savepoint saves on its own at the save point, or at an earlier pause with [Save as you go](guide-saving-and-handoff.md#save-as-you-go).
- **Clears:** a save.

### Unsaved, agent changes only
- **You see:** **Unsaved** Agents made 4 changes since your save 14m ago. / Chat 50% full · replies slow in 22m
- **Narrow:** **Unsaved** Agents made 4 changes. / 50% · replies slow in 22m
- **Button:** Save
- **Means:** helper agents changed things; you did not.
- **Do:** as above.
- **Clears:** a save.

### Unsaved, both
- **You see:** **Unsaved** 16 changes since your save 14m ago, 4 by agents. / 3 files not committed · Chat 50% full
- **Narrow:** **Unsaved** 16 changes, 4 by agents. / 3 not committed · 50%
- **Button:** Save
- **Means:** you and helper agents both made changes.
- **Do:** as above.
- **Clears:** a save.

### Unsaved, before the first save
- **You see:** **Unsaved** 2 changes to keep in your first save. / Chat 18% full
- **Narrow:** **Unsaved** 2 changes for your first save. / 18%
- **Button:** Save
- **Means:** this chat has changes and no save yet.
- **Do:** press Save. With Save for me or Save + compact, savepoint also saves on its own past the save point, and with Save as you go at earlier pauses.
- **Clears:** the first save.

Counts above 99 show as "99+".

### Save due
- **You see:** **Save due** 78% full, past your 75% save point. / 16 changes unsaved · 3 files not committed · saves once idle
- **Narrow:** **Save due** 78% full, past your 75%. / 16 unsaved · saves once idle
- **Button:** Save now
- **Means:** the chat passed your save point with unsaved changes. Exactly at the save point, line 1 reads "At your 75% save point."
- **Do:** press Save now, or pause; savepoint saves when the chat goes idle.
- **Clears:** a save.

### Save due, reminders only
- **You see:** **Save due** 78% full, past your 75% save point; press Save now. / 16 changes unsaved · 3 files not committed
- **Narrow:** **Save due** 78% full: press Save now. / 16 unsaved · 3 not committed
- **Button:** Save now
- **Means:** as above, but savepoint is set to remind you instead of saving on its own. With When to save set to Off there is no Save due: the band stays at Unsaved.
- **Do:** press Save now.
- **Clears:** a save.

### Save due, talk moved on
- **You see:** **Save due** 78% full, and the talk has moved on since your save. / saved 42m ago · saves once idle
- **Narrow:** **Save due** 78% full, talk moved on. / saved 42m ago
- **Button:** Save now
- **Means:** nothing changed in your folders, but the conversation grew well past the last save. A chat with no save yet reads "78% full, and nothing is saved yet." (narrow: "78% full, not saved yet.").
- **Do:** press Save now, or wait for idle.
- **Clears:** a save.

## Busy

These states have no button. They end on their own. Steps show as "step 2 of 5".

### Saving
- **You see:** **Saving** Writing down where the work stands. / step 1 of 5 · 16 changes going in
- **Narrow:** **Saving** Writing down where you are. / 1 of 5 · 16 changes
- **Means:** a save is being written. You can keep working.

### Saving, quiet chat
- **You see:** **Saving** The chat went quiet, so a lighter model writes the save. / 16 changes going in
- **Narrow:** **Saving** Quiet chat: lighter model writes. / 16 changes
- **Means:** the cache has under 2 minutes left, or its time left is not known (for a Save as you go save, more than 3 minutes after the last request when the cache's lifetime is not known), so the quick-save model (Sonnet or Haiku, as set in Settings) writes the save from the transcript instead of a fork of the chat. Idle time only decides when an automatic save starts, not who writes it.

### Saving, short chat
- **You see:** **Saving** Short chat, so a lighter model writes the save. / 2 changes going in
- **Narrow:** **Saving** Short chat: lighter model writes. / 2 changes
- **Means:** the chat is short, so the quick-save model (Sonnet or Haiku) writes the save from the transcript instead of a fork of the chat.

### Saving, in this chat
- **You see:** **Saving** Claude writes the save here, in this chat. / your next message waits for it · 16 changes going in
- **Narrow:** **Saving** Claude writes the save here. / next message waits
- **Means:** Claude writes the save itself. Your next message waits until it is done.

### Saving, queued
- **You see:** **Saving** Starts when Claude finishes this reply. / 16 changes to keep
- **Narrow:** **Saving** Starts after this reply. / 16 changes to keep
- **Means:** the save waits for the current reply to end.

### Checking
- **You see:** **Checking** Making sure the save matches the chat. / step 2 of 5 · your earlier save stays until this passes
- **Narrow:** **Checking** Matching the save to the chat. / 2 of 5 · earlier save kept
- **Means:** the new save is compared with the chat before it replaces the old one.

### Compacting, recent messages
- **You see:** **Compacting** Keeping the last messages word for word. / step 3 of 5 · up to 10 messages
- **Narrow:** **Compacting** Keeping the last messages. / 3 of 5 · up to 10
- **Means:** the latest messages are kept as written before the rest is shortened.

### Compacting
- **You see:** **Compacting** Shortening 480k so there is room to keep going. / step 4 of 5 · the next reply starts light
- **Narrow:** **Compacting** Shortening 480k to make room. / 4 of 5 · next reply light
- **Means:** the chat is being shortened. When the size is not known, the sentence reads "Shortening the chat so there is room to keep going."

### Handing off
- **You see:** **Handing off** Opening a fresh chat that starts from your save. / step 1 of 2 · saved 1m ago
- **Narrow:** **Handing off** Fresh chat, from your save. / 1 of 2 · saved 1m ago
- **Means:** a new chat is being opened from your save.

## Guards

### Held
- **You see:** **Held** Compaction waits until 16 changes are saved. / 3 files not committed · Chat 78% full / /compact again to go anyway
- **Narrow:** **Held** Waits until 16 changes are saved. / 3 not committed · 78%
- **Button:** Save
- **Means:** you asked to compact with unsaved changes, so savepoint stopped it to keep them safe.
- **Do:** press Save, or type /compact again within 2 minutes to compact anyway.
- **Clears:** a save, or compacting anyway.

### Paused
- **You see:** **Paused** Automatic saves are off: still 82% full after compacting. / back on below 75% · 16 changes unsaved
- **Narrow:** **Paused** Still 82% after compacting. / back below 75% · 16 unsaved
- **Button:** Resume
- **Means:** compacting did not bring the chat below the save point, so automatic saves stop to avoid saving over and over.
- **Do:** press Resume, start a new chat from your save, or carry on.
- **Clears:** the chat dropping below the save point, or Resume.

## Background work

Claude can start work that keeps running after its reply: a shell command or an agent. The band shows how many are still running. Watchers (monitors that wait for something else to change) are not counted.

### Working
- **You see:** **Working** 2 background tasks still running. / Chat 50% full
- **Narrow:** **Working** 2 tasks running. / 50% full
- **One task:** **Working** 1 background task still running.
- **Button:** Open save, only when this chat began from a restore or a save carried in from another chat (same as Saved). No Save now and no Compact while the work runs.
- **Means:** the background tasks Claude started are still running. A faint dot grid shimmers on the right, with a rare bright spark; it looks the same for any number of tasks.
- **Do:** nothing; you can keep typing. Keep warm keeps the chat warm in the meantime.
- **Line 2:** only live facts: how full the chat is, and "cools in 4m" when the chat is cooling (the last 6 minutes of a 1 h cache, 75 seconds of a 5 min one).
- **Clears:** the last task finishing, or a new turn that lists none.
- **Under Unsaved and Save due:** those win the word and the button; line 2 adds the work, for example **Unsaved** 3 changes since your save 14m ago. / Chat 50% full · 2 tasks running. That fact is the first dropped on a narrow band.

### Working, one just finished
- **You see:** **Working** 2 still running, 1 ended. / Chat 50% full
- **Narrow:** **Working** 2 still running, 1 ended. / 50% full
- **Means:** tasks left the list (done, failed or stopped) while others still run; the ended count keeps adding up as long as each task ends within 90 seconds of the last. The art stays the same shimmer; only the words change.

## Chat going cold

After a quiet spell, the next reply has to read the whole chat again, which is slower. These states tell you when that happens.

### Warming
- **You see:** **Warming** Keeping the next reply quick for another 30m. / Chat 50% full
- **Narrow:** **Warming** Quick for another 30m. / 50% full
- **Means:** keep warm is holding the chat ready while you are away. It shows for as long as keep warm holds, including between refreshes, not only while one runs. Your Keep warm setting ("Kept warm up to 3 h") is in the drawer and Settings, not on the band: the band shows only what changes.
- **Clears:** your next message, keep warm reaching its limit, or keep warm being paused. See [Keep warm](guide-keep-warm.md).
- **Under another state:** a more urgent state still wins the word (Unsaved, Save due, Held, Paused and the rest). While keep warm holds, the band keeps the warm glow at its edge under any word.

### Cooling
- **You see:** **Cooling** In 5m the next reply re-reads all 480k. / Chat 50% full · saved 14m ago
- **Narrow:** **Cooling** In 5m: next reply re-reads 480k. / 50% · saved 14m ago
- **Button:** Keep warm
- **Means:** the chat goes cold soon. When the size is not known, it reads "re-reads the whole chat".
- **Do:** press Keep warm, send a message, or let it go.
- **Clears:** a reply or keep warm; otherwise it becomes Asleep.

### Asleep
- **You see:** **Asleep** The next reply re-reads all 480k. / saved 14m ago · Chat 50% full
- **Narrow:** **Asleep** The next reply re-reads 480k. / saved 14m ago · 50%
- **Button:** Compact
- **Means:** the chat has gone cold. Shown only once a chat is at least 30% full.
- **Do:** press Compact to make the next reply light, or just carry on.
- **Clears:** the next reply.

Variants of Asleep keep line 1 and change line 2:
- **Size not known:** "The next reply re-reads the whole chat." / saved 14m ago · Chat 50% full
- **Automatic saves paused:** line 2 reads "Automatic saves paused · Chat 50% full" (narrow: "Automatic saves paused · 50%").
- **Keep warm paused:** line 2 reads "keep warm off until 16:40 · Chat 50% full" (narrow: "keep warm off until 16:40").

## Failures

Every failure shows a **Retry** button. Line 1 says what went wrong and what is still safe; line 2 holds only facts. Retry runs a failed save and compact again in full, and saves again after any other failure. Your unsaved changes stay in the chat. Failure states clear after a successful retry, a later successful save, or 10 minutes.

| What happened | Line 1 | Line 1, narrow | Line 2 |
|---|---|---|---|
| The earlier save could not be set aside | **Save failed** Your earlier save could not be copied aside, so it stays as it was. | Earlier save kept as it was. | 16 changes unsaved |
| The new save was not finished | **Save failed** The new save could not be finished; your earlier save is unchanged. | Earlier save unchanged. | 16 changes unsaved |
| The save never started | **Save failed** The save never started; your work is still in the chat. | The save never started. | 16 changes unsaved |
| Nothing was written | **Save failed** The save ended before anything was written down. | Ended with nothing written. | 16 changes unsaved |
| Written but not stored | **Save failed** The save was written but not stored. | Written, but not stored. | 16 changes unsaved |
| Stopped part way | **Save failed** The save stopped before it finished. | Stopped before it finished. | last good save 14m ago |
| Save and compact: the save did not write | **Save failed** The save did not write, so nothing was compacted. | Not written, not compacted. | step 1 of 5 · the chat is whole |
| Save and compact: the checked save did not write | **Save failed** The checked save did not write, so nothing was compacted. | Checked save not written. | step 2 of 5 · the chat is whole |
| Save and compact stopped with an error | **Save failed** The save and compact stopped with an error. | Stopped with an error. | last good save 14m ago |
| Reason not known | **Save failed** The save could not be confirmed; a retry is safe. | Not confirmed; retry safe. | last good save 14m ago |

Narrow line 2 shortens to "16 unsaved", "saved 14m ago" or "chat whole".

### Compact failed
- **You see:** **Compact failed** Your save is kept, but compaction was skipped. / saved 1m ago · Chat 78% full
- **Narrow:** **Compact failed** Save kept, not compacted. / saved 1m ago · 78%
- **Button:** Retry
- **Means:** the save worked; only the shortening did not happen.
- **Do:** press Retry, or compact later.
- **Clears:** a compaction that succeeds.

## Usage prompt

When your plan's usage nears its limit, a row shows under the band with its own buttons. It shows no percentages.

- **Close to the limit:** Close to your limit. Resets at 16:40. Buttons: Pause keep warm (when keep warm is on), Save now, close. On a narrow band the buttons stay: their short forms appear first, then the reset time moves under the lead text, and only then is the reset time dropped.
- **Nearly at the limit:** Save soon. Resets at 16:40. Buttons: Save now, close.
- The row is one line; the band's own lines above it stay as they were.
- **Do:** save now so your place is kept if replies stop; keep warm can pause until the reset.
- **Clears:** the reset time.

## Extras

### Effort on line 2
When the judge is on, line 2 adds its pick, for example "replies slow in 22m · Chat 50% full · effort high" (narrow: "replies slow in 22m · effort high"). When Quicker model for simple messages sends a reply to Haiku, the pick reads "Haiku". See [Judge](guide-judge.md).

### Drawer open
With the drawer open, the band keeps only line 1, for example **Saved** Everything so far is kept, as of 14m ago. The drawer holds the facts, and line 2 never repeats the save point or the last save's age.

### Long run
On a wide band, once the work has hops, line 3 adds the long run, for example "session a1b2c3d4 · day 3 of this work · 2 sessions, 1 hop · 4 saves".

## Motion

The art behind each state keeps moving while Claude replies. In Settings, Look, **Motion** Off keeps everything still and **Background art** Off draws a plain band. See [Accessibility](accessibility.md). In the terminal the band is plain text rows with a mark per state and no menu.
