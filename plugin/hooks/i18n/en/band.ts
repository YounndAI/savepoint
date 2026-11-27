/*
 * Copyright 2026 MARLINK TRADING SRL (YounndAI)
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// English strings for the band: state words, lines, facts, blockers, the
// band buttons, the usage row, the footer button and the failure toasts.
// Every key has its own comment: where it shows and what its placeholders
// hold. Line 1 is the state word plus what or why; line 2 holds facts only;
// line 3 only blockers not seen elsewhere. A message that says an age has
// one whole message per unit (.now, .minutes, .hours, .days), so a language
// can shape each one.
import type { EnEntry } from '../en-types'

export const BAND = {
  // Between facts on line 2 (and between hover tip parts).
  'sep.facts': ' · ',
  // Between blockers after "Before compacting:" on line 3.
  'sep.list': ', ',
  // Between "Before compacting:" (band.verdict.head) and the first blocker:
  // a space in English; empty after a full-width colon.
  'sep.head': ' ',
  // A count past its cap, inside a longer message: {max} is the cap (99).
  'band.count.over': '{max}+',

  // ---- ages, inside messages that also count changes ----
  // A save's age under a minute, as {age} in band.unsaved.* and band.unsavedAgents.l1 / band.unsavedBoth.l1.
  'band.age.now': 'just now',
  // A save's age in whole minutes ({n}), as {age} in the same messages.
  'band.age.minutes': { plural: 'n', one: '{n}m ago', other: '{n}m ago' },
  // A save's age in whole hours ({n}), as above.
  'band.age.hours': { plural: 'n', one: '{n}h ago', other: '{n}h ago' },
  // A save's age in whole days ({n}), as above.
  'band.age.days': { plural: 'n', one: '{n}d ago', other: '{n}d ago' },

  // ---- state words (bold, after the state icon) ----
  // A new chat with nothing to keep yet.
  'band.word.ready': 'Ready',
  // For 8 s after a save was put back into the chat.
  'band.word.restored': 'Restored',
  // Everything is saved.
  'band.word.saved': 'Saved',
  // Changes since the last save.
  'band.word.unsaved': 'Unsaved',
  // Past the save point with changes.
  'band.word.saveDue': 'Save due',
  // A save is being written.
  'band.word.saving': 'Saving',
  // A save and compact checks the save against the chat.
  'band.word.checking': 'Checking',
  // The chat is being compacted (shortened).
  'band.word.compacting': 'Compacting',
  // A fresh chat is being opened from the save.
  'band.word.handingOff': 'Handing off',
  // Advice to start a fresh chat.
  'band.word.freshStart': 'Fresh start',
  // A compaction waits until the changes are saved.
  'band.word.held': 'Held',
  // Automatic saves are paused.
  'band.word.paused': 'Paused',
  // Background tasks Claude started are still running after its turn.
  'band.word.working': 'Working',
  // Keep warm is refreshing the chat.
  'band.word.warming': 'Warming',
  // The next reply turns slow in a few minutes.
  'band.word.cooling': 'Cooling',
  // The next reply re-reads the whole chat.
  'band.word.asleep': 'Asleep',
  // A save did not finish.
  'band.word.saveFailed': 'Save failed',
  // A save and compact kept the save but did not compact.
  'band.word.compactFailed': 'Compact failed',

  // ---- line 2 facts ----
  // How full the chat is: {pct} is a percent ("50%").
  'band.fact.share': 'Chat {pct} full',
  // How full the chat is, narrow bands: {pct} as above.
  'band.fact.shareShort': '{pct} full',
  // How full the chat is, the bare percent ({pct}), where room is short.
  'band.fact.pct': '{pct}',
  // The save point: {pct} is a percent.
  'band.fact.savesAt': 'saves at {pct}',
  // The save point after a restore: {pct} is a percent.
  'band.fact.nextSaveAt': 'next save at {pct}',
  // The last save's age, under a minute.
  'band.fact.saved.now': 'saved just now',
  // The last save's age in whole minutes: {n}.
  'band.fact.saved.minutes': { plural: 'n', one: 'saved {n}m ago', other: 'saved {n}m ago' },
  // The last save's age in whole hours: {n}.
  'band.fact.saved.hours': { plural: 'n', one: 'saved {n}h ago', other: 'saved {n}h ago' },
  // The last save's age in whole days: {n}.
  'band.fact.saved.days': { plural: 'n', one: 'saved {n}d ago', other: 'saved {n}d ago' },
  // After a failure: the last save that worked, under a minute ago.
  'band.fact.lastGood.now': 'last good save just now',
  // After a failure: the last save that worked, {n} whole minutes ago.
  'band.fact.lastGood.minutes': { plural: 'n', one: 'last good save {n}m ago', other: 'last good save {n}m ago' },
  // After a failure: the last save that worked, {n} whole hours ago.
  'band.fact.lastGood.hours': { plural: 'n', one: 'last good save {n}h ago', other: 'last good save {n}h ago' },
  // After a failure: the last save that worked, {n} whole days ago.
  'band.fact.lastGood.days': { plural: 'n', one: 'last good save {n}d ago', other: 'last good save {n}d ago' },
  // Changes since the save: {n}, capped at 99 (then {max}+).
  'band.fact.changes': { plural: 'n', cap: 99, one: '{n} change', other: '{n} changes', over: '{max}+ changes' },
  // Save due and failures: {n} changes not saved, capped at 99.
  'band.fact.unsaved': { plural: 'n', cap: 99, one: '{n} change unsaved', other: '{n} changes unsaved', over: '{max}+ changes unsaved' },
  // The same, narrow bands: {n}, capped at 99.
  'band.fact.unsavedShort': { plural: 'n', cap: 99, one: '{n} unsaved', other: '{n} unsaved', over: '{max}+ unsaved' },
  // While saving: {n} changes the save takes in, capped at 99.
  'band.fact.goingIn': { plural: 'n', cap: 99, one: '{n} change going in', other: '{n} changes going in', over: '{max}+ changes going in' },
  // While a save waits for Claude's reply: {n} changes it will keep, capped at 99.
  'band.fact.toKeep': { plural: 'n', cap: 99, one: '{n} change to keep', other: '{n} changes to keep', over: '{max}+ changes to keep' },
  // Files with changes not committed in git: {n}, capped at 99.
  'band.fact.uncommitted': { plural: 'n', cap: 99, one: '{n} file not committed', other: '{n} files not committed', over: '{max}+ files not committed' },
  // The same, narrow bands: {n}, capped at 99.
  'band.fact.uncommittedShort': { plural: 'n', cap: 99, one: '{n} not committed', other: '{n} not committed', over: '{max}+ not committed' },
  // Save and compact progress: step {i} of {n}.
  'band.fact.step': 'step {i} of {n}',
  // The same, narrow bands: {i} of {n}.
  'band.fact.stepShort': '{i} of {n}',
  // Keep warm paused from the usage row: {time} is a clock time.
  'band.fact.warmOff': 'keep warm off until {time}',
  // Save due with automatic saves on: it saves by itself once the chat is idle.
  'band.fact.idle': 'saves once idle',
  // Saving here (a reply in this chat): the next message waits. Full and short.
  'band.fact.nextWaits': { full: 'your next message waits for it', short: 'next message waits' },
  // Checking: the earlier save is kept until the check passes. Full and short.
  'band.fact.earlierKept': { full: 'your earlier save stays until this passes', short: 'earlier save kept' },
  // Compacting the tail: {n} is how many messages are kept word for word.
  'band.fact.tail': 'up to {n} messages',
  // The same, narrow bands: {n} as above.
  'band.fact.tailShort': 'up to {n}',
  // Compacting: the next reply is light. Full and short.
  'band.fact.light': { full: 'the next reply starts light', short: 'next reply light' },
  // Paused: automatic saves come back below {pct} (a percent).
  'band.fact.backOn': 'back on below {pct}',
  // The same, narrow bands: {pct} as above.
  'band.fact.backOnShort': 'back below {pct}',
  // After a failed save and compact: nothing was cut. Full and short.
  'band.fact.whole': { full: 'the chat is whole', short: 'chat whole' },
  // The cache fact: the next reply re-reads the whole chat.
  'band.fact.cacheCold': 'next reply slow',
  // The cache fact: replies turn slow in {mins} (dur.minutes, "12m").
  'band.fact.cacheSlowIn': 'replies slow in {mins}',
  // Working's live cache fact: the chat cools in {mins} (dur.minutes, "4m").
  'band.fact.coolsIn': 'cools in {mins}',
  // Under Unsaved and Save due: {n} background tasks still running.
  'band.fact.tasksRunning': { plural: 'n', one: '{n} task running', other: '{n} tasks running' },
  // Line 2 lead while automatic saves are paused and another state shows.
  'band.fact.pausedPrefix': 'Automatic saves paused',
  // The effort picked for this prompt: low.
  'band.fact.effort.low': 'effort low',
  // The effort picked for this prompt: medium.
  'band.fact.effort.medium': 'effort medium',
  // The effort picked for this prompt: high.
  'band.fact.effort.high': 'effort high',

  // ---- line 3: the compact verdict and blockers ----
  // Nothing blocks compacting (drawn dim).
  'band.verdict.ready': 'Ready to compact',
  // Leads the blockers on line 3, followed by a space and the list (sep.list).
  'band.verdict.head': 'Before compacting:',
  // Blocker: a save is being written.
  'band.blocker.saving': 'a save is running',
  // Blocker: the chat's own changes are not saved.
  'band.blocker.unsaved': 'work not saved',
  // Blocker: background agents' changes are not saved.
  'band.blocker.agentUnsaved': 'agent work not saved',
  // Blocker: Claude's turn is still running.
  'band.blocker.working': 'Claude is still working',
  // Blocker: {n} files not committed in git, capped at 99.
  'band.blocker.uncommitted': { plural: 'n', cap: 99, one: '{n} file not committed', other: '{n} files not committed', over: '{max}+ files not committed' },
  // Blocker: files not committed, the count hidden (band setting).
  'band.blocker.uncommittedHidden': 'changes not committed',
  // Blocker: {n} project folders whose git check failed, capped at 99.
  'band.blocker.unchecked': { plural: 'n', cap: 99, one: '{n} project folder not checked', other: '{n} project folders not checked', over: '{max}+ project folders not checked' },
  // Held's line 3: the way to compact anyway (the command stays English).
  'band.held.hint': '/compact again to go anyway',

  // ---- line 1 per state (full, and short for narrow bands) ----
  // Ready, saving on: nothing to keep yet.
  'band.ready.l1': 'Nothing to keep yet; saving starts with your first change.',
  // Ready, saving on, narrow.
  'band.ready.short': 'Saves from your first change.',
  // Ready, When to save Off.
  'band.ready.off.l1': 'Nothing to keep yet.',
  // Ready before the first reply gives the chat a size.
  'band.readyNoSize.l1': 'Watching this chat; its size shows after the next reply.',
  // The same, narrow.
  'band.readyNoSize.short': 'Size shows after the next reply.',
  // Continued from a save written under a minute ago.
  'band.readyRestored.l1.now': 'Continuing from your save of just now.',
  // Continued from a save {n} whole minutes old.
  'band.readyRestored.l1.minutes': { plural: 'n', one: 'Continuing from your save of {n}m ago.', other: 'Continuing from your save of {n}m ago.' },
  // Continued from a save {n} whole hours old.
  'band.readyRestored.l1.hours': { plural: 'n', one: 'Continuing from your save of {n}h ago.', other: 'Continuing from your save of {n}h ago.' },
  // Continued from a save {n} whole days old.
  'band.readyRestored.l1.days': { plural: 'n', one: 'Continuing from your save of {n}d ago.', other: 'Continuing from your save of {n}d ago.' },
  // The same four, narrow: under a minute.
  'band.readyRestored.short.now': 'From your save of just now.',
  // Narrow: {n} whole minutes.
  'band.readyRestored.short.minutes': { plural: 'n', one: 'From your save of {n}m ago.', other: 'From your save of {n}m ago.' },
  // Narrow: {n} whole hours.
  'band.readyRestored.short.hours': { plural: 'n', one: 'From your save of {n}h ago.', other: 'From your save of {n}h ago.' },
  // Narrow: {n} whole days.
  'band.readyRestored.short.days': { plural: 'n', one: 'From your save of {n}d ago.', other: 'From your save of {n}d ago.' },
  // Continued from a save whose age is unknown.
  'band.readyRestored.noAge.l1': 'Continuing from your save.',
  // The same, narrow.
  'band.readyRestored.noAge.short': 'From your save.',
  // For 8 s after a restore: the save is under a minute old.
  'band.restored.l1.now': 'Back where you left off, from your save of just now.',
  // After a restore: the save is {n} whole minutes old.
  'band.restored.l1.minutes': { plural: 'n', one: 'Back where you left off, from your save of {n}m ago.', other: 'Back where you left off, from your save of {n}m ago.' },
  // After a restore: the save is {n} whole hours old.
  'band.restored.l1.hours': { plural: 'n', one: 'Back where you left off, from your save of {n}h ago.', other: 'Back where you left off, from your save of {n}h ago.' },
  // After a restore: the save is {n} whole days old.
  'band.restored.l1.days': { plural: 'n', one: 'Back where you left off, from your save of {n}d ago.', other: 'Back where you left off, from your save of {n}d ago.' },
  // The same four, narrow: under a minute.
  'band.restored.short.now': 'Back, from your save of just now.',
  // Narrow: {n} whole minutes.
  'band.restored.short.minutes': { plural: 'n', one: 'Back, from your save of {n}m ago.', other: 'Back, from your save of {n}m ago.' },
  // Narrow: {n} whole hours.
  'band.restored.short.hours': { plural: 'n', one: 'Back, from your save of {n}h ago.', other: 'Back, from your save of {n}h ago.' },
  // Narrow: {n} whole days.
  'band.restored.short.days': { plural: 'n', one: 'Back, from your save of {n}d ago.', other: 'Back, from your save of {n}d ago.' },
  // After a restore, the save's age unknown.
  'band.restored.noAge.l1': 'Back where you left off, from your save.',
  // The same, narrow.
  'band.restored.noAge.short': 'Back, from your save.',
  // Saved: the last save is under a minute old.
  'band.saved.l1.now': 'Everything so far is kept, as of just now.',
  // Saved: the last save is {n} whole minutes old.
  'band.saved.l1.minutes': { plural: 'n', one: 'Everything so far is kept, as of {n}m ago.', other: 'Everything so far is kept, as of {n}m ago.' },
  // Saved: the last save is {n} whole hours old.
  'band.saved.l1.hours': { plural: 'n', one: 'Everything so far is kept, as of {n}h ago.', other: 'Everything so far is kept, as of {n}h ago.' },
  // Saved: the last save is {n} whole days old.
  'band.saved.l1.days': { plural: 'n', one: 'Everything so far is kept, as of {n}d ago.', other: 'Everything so far is kept, as of {n}d ago.' },
  // The same four, narrow: under a minute.
  'band.saved.short.now': 'All kept, as of just now.',
  // Narrow: {n} whole minutes.
  'band.saved.short.minutes': { plural: 'n', one: 'All kept, as of {n}m ago.', other: 'All kept, as of {n}m ago.' },
  // Narrow: {n} whole hours.
  'band.saved.short.hours': { plural: 'n', one: 'All kept, as of {n}h ago.', other: 'All kept, as of {n}h ago.' },
  // Narrow: {n} whole days.
  'band.saved.short.days': { plural: 'n', one: 'All kept, as of {n}d ago.', other: 'All kept, as of {n}d ago.' },
  // Unsaved: {n} changes (capped at 99), {age} the save's age (band.age.*).
  'band.unsaved.l1': { plural: 'n', cap: 99, one: '{n} change since your save {age}.', other: '{n} changes since your save {age}.', over: '{max}+ changes since your save {age}.' },
  // The same, narrow: {n} as above; {age} the time since the save, without "ago" (dur.*: 45s, 14m, 1h05).
  'band.unsaved.short': { plural: 'n', cap: 99, one: '{n} change in {age}.', other: '{n} changes in {age}.', over: '{max}+ changes in {age}.' },
  // Unsaved with no save yet (line 1 and narrow): {n} changes (capped at 99).
  'band.unsaved.noSave': { plural: 'n', cap: 99, one: '{n} change, not saved yet.', other: '{n} changes, not saved yet.', over: '{max}+ changes, not saved yet.' },
  // Only agents changed things: {n} changes (capped at 99), {age} as above.
  'band.unsavedAgents.l1': { plural: 'n', cap: 99, one: 'Agents made {n} change since your save {age}.', other: 'Agents made {n} changes since your save {age}.', over: 'Agents made {max}+ changes since your save {age}.' },
  // The same, narrow: {n} as above.
  'band.unsavedAgents.short': { plural: 'n', cap: 99, one: 'Agents made {n} change.', other: 'Agents made {n} changes.', over: 'Agents made {max}+ changes.' },
  // Both: {n} changes in all, {agents} of them by agents (already capped text), {age} as above.
  'band.unsavedBoth.l1': { plural: 'n', cap: 99, one: '{n} change since your save {age}, {agents} by agents.', other: '{n} changes since your save {age}, {agents} by agents.', over: '{max}+ changes since your save {age}, {agents} by agents.' },
  // The same, narrow: {n} and {agents} as above.
  'band.unsavedBoth.short': { plural: 'n', cap: 99, one: '{n} change, {agents} by agents.', other: '{n} changes, {agents} by agents.', over: '{max}+ changes, {agents} by agents.' },
  // Changes and no save yet: {n}, capped at 99.
  'band.unsavedFirst.l1': { plural: 'n', cap: 99, one: '{n} change to keep in your first save.', other: '{n} changes to keep in your first save.', over: '{max}+ changes to keep in your first save.' },
  // The same, narrow.
  'band.unsavedFirst.short': { plural: 'n', cap: 99, one: '{n} change for your first save.', other: '{n} changes for your first save.', over: '{max}+ changes for your first save.' },
  // Save due, past the save point: {pct} the share, {point} the save point (both percents).
  'band.saveDue.past.l1': '{pct} full, past your {point} save point.',
  // The same, narrow.
  'band.saveDue.past.short': '{pct} full, past your {point}.',
  // Save due, at the save point: {point} a percent (full and narrow).
  'band.saveDue.at.l1': 'At your {point} save point.',
  // Save due on Remind me, past the save point: {pct} and {point} as above.
  'band.saveDue.remind.past.l1': '{pct} full, past your {point} save point; press Save now.',
  // Save due on Remind me, at the save point: {point} as above.
  'band.saveDue.remind.at.l1': 'At your {point} save point; press Save now.',
  // Save due on Remind me, past the save point, narrow: {pct} the share.
  'band.saveDue.remind.pastShort': '{pct} full: press Save now.',
  // Save due on Remind me, at the save point, narrow: {point} the save point.
  'band.saveDue.remind.atShort': 'At {point}: press Save now.',
  // Save due by the chat's growth, no save yet: {pct} the share.
  'band.saveDueChat.first.l1': '{pct} full, and nothing is saved yet.',
  // The same, narrow.
  'band.saveDueChat.first.short': '{pct} full, not saved yet.',
  // Save due by the chat's growth since the save: {pct} the share.
  'band.saveDueChat.l1': '{pct} full, and the talk has moved on since your save.',
  // The same, narrow.
  'band.saveDueChat.short': '{pct} full, talk moved on.',
  // Saving from the cache.
  'band.saving.l1': 'Writing down where the work stands.',
  // The same, narrow.
  'band.saving.short': 'Writing down where you are.',
  // Saving with a lighter model, the chat gone quiet.
  'band.savingQuiet.l1': 'The chat went quiet, so a lighter model writes the save.',
  // The same, narrow.
  'band.savingQuiet.short': 'Quiet chat: lighter model writes.',
  // Saving with a lighter model, the chat short.
  'band.savingShort.l1': 'Short chat, so a lighter model writes the save.',
  // The same, narrow.
  'band.savingShort.short': 'Short chat: lighter model writes.',
  // Claude writes the save as a reply in this chat.
  'band.savingHere.l1': 'Claude writes the save here, in this chat.',
  // The same, narrow.
  'band.savingHere.short': 'Claude writes the save here.',
  // The save waits for Claude's current reply.
  'band.savingQueued.l1': 'Starts when Claude finishes this reply.',
  // The same, narrow.
  'band.savingQueued.short': 'Starts after this reply.',
  // Checking the save against the chat.
  'band.checking.l1': 'Making sure the save matches the chat.',
  // The same, narrow.
  'band.checking.short': 'Matching the save to the chat.',
  // Keeping the last messages before compacting.
  'band.compactingTail.l1': 'Keeping the last messages word for word.',
  // The same, narrow.
  'band.compactingTail.short': 'Keeping the last messages.',
  // Compacting: {size} is the chat's tokens ("480k").
  'band.compacting.l1': 'Shortening {size} so there is room to keep going.',
  // The same, narrow: {size} as above.
  'band.compacting.short': 'Shortening {size} to make room.',
  // Compacting before the chat has a size.
  'band.compactingNoSize.l1': 'Shortening the chat so there is room to keep going.',
  // The same, narrow.
  'band.compactingNoSize.short': 'Shortening the chat.',
  // Opening a fresh chat from the save.
  'band.handingOff.l1': 'Opening a fresh chat that starts from your save.',
  // The same, narrow.
  'band.handingOff.short': 'Fresh chat, from your save.',
  // Fresh start advice: {size} is the chat's tokens.
  'band.suggestFresh.l1': 'Each reply re-reads {size}; a new chat starts from your save.',
  // The same, narrow: {size} as above.
  'band.suggestFresh.short': 'Each reply re-reads {size}.',
  // Fresh start advice before the chat has a size.
  'band.suggestFresh.noSize.l1': 'Each reply re-reads the whole chat; a new chat starts from your save.',
  // The same, narrow.
  'band.suggestFresh.noSize.short': 'Each reply re-reads the chat.',
  // Held: {n} changes that must be saved first, capped at 99.
  'band.held.l1': { plural: 'n', cap: 99, one: 'Compaction waits until {n} change is saved.', other: 'Compaction waits until {n} changes are saved.', over: 'Compaction waits until {max}+ changes are saved.' },
  // The same, narrow: {n} as above.
  'band.held.short': { plural: 'n', cap: 99, one: 'Waits until {n} change is saved.', other: 'Waits until {n} changes are saved.', over: 'Waits until {max}+ changes are saved.' },
  // Paused: {pct} the share after compacting.
  'band.paused.l1': 'Automatic saves are off: still {pct} full after compacting.',
  // The same, narrow: {pct} as above.
  'band.paused.short': 'Still {pct} after compacting.',
  // Working: {n} background tasks (shells, agents) still running
  // after Claude's turn.
  'band.working.l1': { plural: 'n', one: '{n} background task still running.', other: '{n} background tasks still running.' },
  // The same, narrow: {n} as above.
  'band.working.short': { plural: 'n', one: '{n} task running.', other: '{n} tasks running.' },
  // Working, a moment after a task left the list (done, failed or stopped): {n} still running, {ended} tasks ended in the last 90 s.
  'band.working.finished.l1': { plural: 'ended', one: '{n} still running, {ended} ended.', other: '{n} still running, {ended} ended.' },
  // Warming: {mins} left (dur.minutes).
  'band.warming.l1': 'Keeping the next reply quick for another {mins}.',
  // The same, narrow: {mins} as above.
  'band.warming.short': 'Quick for another {mins}.',
  // Warming, no time shown (full and narrow).
  'band.warming.noTime': 'Keeping the next reply quick.',
  // Cooling: in {mins} the next reply re-reads {size} tokens.
  'band.cooling.l1': 'In {mins} the next reply re-reads all {size}.',
  // The same, narrow: {mins} and {size} as above.
  'band.cooling.short': 'In {mins}: next reply re-reads {size}.',
  // Cooling before the chat has a size: {mins} as above.
  'band.coolingNoSize.l1': 'In {mins} the next reply re-reads the whole chat.',
  // The same, narrow.
  'band.coolingNoSize.short': 'In {mins}: re-reads the whole chat.',
  // Asleep: the next reply re-reads {size} tokens.
  'band.asleep.l1': 'The next reply re-reads all {size}.',
  // The same, narrow: {size} as above.
  'band.asleep.short': 'The next reply re-reads {size}.',
  // Asleep before the chat has a size.
  'band.asleepNoSize.l1': 'The next reply re-reads the whole chat.',
  // The same, narrow.
  'band.asleepNoSize.short': 'Next reply re-reads the chat.',
  // Failure: the earlier save could not be copied aside (hooks/state.ts FailKey history-copy).
  'band.fail.historyCopy.l1': 'Your earlier save could not be copied aside, so it stays as it was.',
  // The same, narrow.
  'band.fail.historyCopy.short': 'Earlier save kept as it was.',
  // Failure: the new save did not finish (not-finished).
  'band.fail.notFinished.l1': 'The new save could not be finished; your earlier save is unchanged.',
  // The same, narrow.
  'band.fail.notFinished.short': 'Earlier save unchanged.',
  // Failure: the save reply never started (no-start).
  'band.fail.noStart.l1': 'The save never started; your work is still in the chat.',
  // The same, narrow.
  'band.fail.noStart.short': 'The save never started.',
  // Failure: the save reply ended with nothing written (nothing-handed).
  'band.fail.nothingHanded.l1': 'The save ended before anything was written down.',
  // The same, narrow.
  'band.fail.nothingHanded.short': 'Ended with nothing written.',
  // Failure: written but not stored (not-stored).
  'band.fail.notStored.l1': 'The save was written but not stored.',
  // The same, narrow.
  'band.fail.notStored.short': 'Written, but not stored.',
  // Failure: the save stopped before it finished (could-not-finish).
  'band.fail.couldNotFinish.l1': 'The save stopped before it finished.',
  // The same, narrow.
  'band.fail.couldNotFinish.short': 'Stopped before it finished.',
  // Failure: save and compact, the first save did not write (refresh-first).
  'band.fail.refreshFirst.l1': 'The save did not write, so nothing was compacted.',
  // The same, narrow.
  'band.fail.refreshFirst.short': 'Not written, not compacted.',
  // Failure: save and compact, the checked save did not write (refresh-checked).
  'band.fail.refreshChecked.l1': 'The checked save did not write, so nothing was compacted.',
  // The same, narrow.
  'band.fail.refreshChecked.short': 'Checked save not written.',
  // Failure: save and compact kept the save, compaction skipped (compact-skipped).
  'band.fail.compactSkipped.l1': 'Your save is kept, but compaction was skipped.',
  // The same, narrow.
  'band.fail.compactSkipped.short': 'Save kept, not compacted.',
  // Failure: save and compact stopped on an error (refresh-error).
  'band.fail.refreshError.l1': 'The save and compact stopped with an error.',
  // The same, narrow.
  'band.fail.refreshError.short': 'Stopped with an error.',
  // Failure: any other reason (unknown).
  'band.fail.unknown.l1': 'The save could not be confirmed; a retry is safe.',
  // The same, narrow.
  'band.fail.unknown.short': 'Not confirmed; retry safe.',

  // ---- toasts when a save fails (hooks/save.ts) ----
  // An earlier day's save could not be copied to history first.
  'band.failToast.historyCopy': "Yesterday's save could not be copied to history, so it was not overwritten.",
  // The new save could not be checked and written.
  'band.failToast.notFinished': 'The save could not be finished; the previous save is unchanged.',
  // The save reply was refused before it started.
  'band.failToast.noStart': 'Save did not start.',
  // The save reply ended without calling the save tool.
  'band.failToast.nothingHanded': 'The save turn ended before Claude handed over the save. Not saved.',
  // The save reply ended without writing the draft file.
  'band.failToast.notStored': 'The save turn ended without writing the save. Not saved.',
  // The draft was written but could not be turned into the save.
  'band.failToast.couldNotFinish': 'The save was written but could not be finished. Save again before compacting.',

  // ---- toasts from save and compact (hooks/refresh.ts); {i} and {n}: step {i} of {n} ----
  // A save and compact or a save already runs.
  'refresh.toast.busy': 'A refresh or a save is already running.',
  // The chat has gone cold, so Refresh cannot copy it yet.
  'refresh.toast.cold': 'Refresh needs a warm chat. Send a message, then refresh.',
  // Claude's turn is still running.
  'refresh.toast.turn': 'Refresh waits for the turn to end.',
  // Step {i} of {n}: the save.
  'refresh.toast.saving': 'Refresh {i}/{n}: saving.',
  // The first save did not write.
  'refresh.toast.firstFailed': 'Refresh stopped: the save did not write. Nothing was compacted.',
  // Step {i} of {n}: the double-check.
  'refresh.toast.checking': 'Refresh {i}/{n}: double-checking the save against the conversation.',
  // The double-checked save did not write.
  'refresh.toast.checkFailed': 'Refresh stopped: the double-checked save did not write. Nothing was compacted.',
  // The double-check changed nothing.
  'refresh.toast.noChange': 'Double-check made no change; going on with the saved file.',
  // The last messages could not be written.
  'refresh.toast.tailFailed': 'Refresh stopped: the last messages did not write. Nothing was compacted.',
  // Step {i} of {n}: compacting.
  'refresh.toast.compacting': 'Refresh {i}/{n}: compacting.',
  // Step {i} of {n}: compacting through the /compact command (kept English).
  'refresh.toast.compactingSlash': 'Refresh {i}/{n}: compacting through /compact. The save comes back with your next message.',
  // Compaction did not run: {why} is the host's reason, cut to 120 characters.
  'refresh.toast.compactSkipped': 'Refresh stopped at compaction: {why}',
  // Done: step {n} of {n}; the next message carries the save.
  'refresh.toast.done': 'Refresh {n}/{n}: done. Your next message carries the save.',
  // Done, with the last messages kept: {count} messages.
  'refresh.toast.doneTail': 'Refresh {n}/{n}: done. Your next message carries the save and the last {count} messages.',
  // Stopped on an error: {why} the error, cut to 100 characters.
  'refresh.toast.stopped': 'Refresh stopped: {why}',

  // ---- the state's action (native button label; drawn buttons show an icon) ----
  // Unsaved and Held: save now.
  'band.action.save': 'Save',
  // Save due: save now.
  'band.action.saveNow': 'Save now',
  // Saved, Restored, Ready after a hop: open the save file.
  'band.action.openSave': 'Open save',
  // Fresh start advice: copy a prompt for a fresh chat.
  'band.action.freshStart': 'Fresh start',
  // Cooling: keep the cache warm.
  'band.action.keepWarm': 'Keep warm',
  // Asleep: compact now.
  'band.action.compact': 'Compact',
  // Paused: resume automatic saves.
  'band.action.resume': 'Resume',
  // A failure: try again.
  'band.action.retry': 'Retry',
  // A press waiting for Claude's turn to end: {label} the button label.
  'band.action.queued': '{label} (queued)',
  // The native Menu button, the drawer closed.
  'band.action.menu': 'Menu',
  // The native Menu button, the drawer open.
  'band.action.close': 'Close',

  // ---- band button tips (shown in the band text line on hover) ----
  // The Save button.
  'band.tip.save': 'Save now',
  // The Resume button.
  'band.tip.resume': 'Resume automatic saves',
  // The Open save button.
  'band.tip.openSave': 'Open the save file',
  // The Fresh start button.
  'band.tip.freshStart': 'Copy a prompt for a fresh chat',
  // The Keep warm button.
  'band.tip.keepWarm': 'Keep the next reply quick',
  // The Compact button.
  'band.tip.compact': 'Compact now',
  // The Retry button.
  'band.tip.retry': 'Retry the save',
  // The hide button (drawer open); /savepoint stays English.
  'band.tip.hide': 'Hide the band; /savepoint brings it back',
  // The GitHub button (drawer open).
  'band.tip.github': 'The savepoint project on GitHub',
  // The close button (drawer open).
  'band.tip.close': 'Close the menu',
  // The menu button (drawer closed).
  'band.tip.menu': 'Menu: settings and saves',
  // A tip while the press is queued: {tip} the tip above.
  'band.tip.queued': '{tip} (queued)',

  // ---- toasts from the band ----
  // Resume pressed.
  'band.toast.resumed': 'Automatic saves resumed.',
  // Compact did not run: {why} is the host's reason, cut to 120 characters.
  'band.toast.compactSkipped': 'Compaction skipped: {why}',
  // A press waits for Claude's turn to end.
  'band.toast.queued': 'Queued until Claude finishes this turn.',
  // Pause keep warm pressed in the usage row.
  'band.toast.warmPaused': 'Keep warm paused until this usage window resets.',

  // ---- picture descriptions (alt text) ----
  // The art behind the band: {word} the state word.
  'band.alt.art': '{word}: state art',
  // The height ruler of /savepoint show ruler.
  'band.alt.ruler': 'height ruler',
  // The drawn buttons: {tips} the button tips, joined with sep.list.
  'band.alt.buttons': 'savepoint buttons: {tips}',
  // The shadow under a native button.
  'band.alt.shadow': 'button shadow',
  // The first-run welcome picture.
  'band.alt.welcome': 'Welcome to savepoint: keep your chat through compaction',
  // The usage row near the limit: its two lines as one description.
  'usage.alt.near': "Close to your limit. Save while there's room.",
  // The usage row very near the limit: its two lines as one description.
  'usage.alt.soon': 'Save soon. Your usage limit is near.',

  // ---- the welcome, where pictures cannot be drawn (terminal) ----
  // The welcome's title.
  'band.welcome.title': 'Welcome to savepoint',
  // The welcome's one paragraph.
  'band.welcome.body': 'Keep your chat through compaction: savepoint saves before context fills, then gives Claude the save so you pick up where you left off.',
  // The welcome's primary button: start the setup.
  'band.welcome.setup': 'Set it up',
  // The welcome's second button: keep the defaults.
  'band.welcome.defaults': 'Use defaults',

  // ---- a drawer view that failed to draw ----
  // The way back from a view that failed to draw.
  'band.fail.back': '‹ Back',
  // {why} the first line of the error.
  'band.fail.draw': 'This view could not be drawn: {why}',

  // ---- /savepoint status ----
  // No facts: {word} the state word, {sentence} line 1, {file} the save file name.
  'band.status': 'savepoint: {word}. {sentence} Save file: {file}.',
  // With facts: {facts} line 2, the rest as above.
  'band.status.facts': 'savepoint: {word}. {sentence} {facts}. Save file: {file}.',

  // ---- /savepoint show (the band preview) ----
  // The ruler preview's state word.
  'band.ruler.word': 'Ruler',
  // The ruler preview's line 1.
  'band.ruler.l1': 'The last number at the bottom is the band height.',
  // The same, narrow.
  'band.ruler.short': 'Band height at the bottom.',
  // The ruler preview's line 2. Full and short.
  'band.ruler.facts': { full: 'px from the band top', short: 'px from the top' },
  // Reply to /savepoint show ruler.
  'band.preview.ruler': 'Ruler on: the last number visible at the bottom of the band is its height in pixels. /savepoint show off ends it.',
  // Reply to /savepoint show off.
  'band.preview.off': 'Preview off: the band shows the live state.',
  // {states} the state ids, joined with sep.list (typed words, kept English).
  'band.preview.unknown': 'Unknown state. One of: {states}, next, off.',
  // {state} the state id previewed.
  'band.preview.on': 'Previewing {state} (sample numbers; presses still act on the live session). /savepoint show next, or /savepoint show off.',

  // ---- the usage row (under the band near a usage limit) ----
  // Its first words near the limit.
  'usage.head.near': 'Close to your limit.',
  // Its first words very near the limit.
  'usage.head.soon': 'Save soon.',
  // Its rest near the limit, when no reset time is known.
  'usage.rest.near': "Save while there's room.",
  // Its rest very near the limit, when no reset time is known.
  'usage.rest.soon': 'Your usage limit is near.',
  // The window resets today: {time} a clock time.
  'usage.resets.today': 'Resets at {time}.',
  // The window resets another day: {day} a short weekday, {time} a clock time.
  'usage.resets.day': 'Resets {day} {time}.',
  // Its Save now button.
  'usage.action.save': 'Save now',
  // Its Pause keep warm button.
  'usage.action.pause': 'Pause keep warm',
  // Tip for its Save now button.
  'usage.tip.save': 'Write a save file of this chat now.',
  // Tip for its Pause keep warm button.
  'usage.tip.pause': 'Stop the keep-warm pings until the window resets.',
  // Tip for its close button.
  'usage.tip.close': 'Hide this until the next usage window.',

  // ---- the footer button and its toasts (hooks/footer.tsx) ----
  // The footer button, savepoint on.
  'footer.label.on': 'savepoint',
  // The footer button, automatic saves paused.
  'footer.label.off': 'savepoint off',
  // The footer button, the band hidden.
  'footer.label.hidden': 'savepoint (hidden)',
  // Paused from the footer.
  'footer.toast.paused': 'Automatic saves paused. Save now and keep warm still work.',
  // Paused, but the choice could not be stored.
  'footer.toast.pausedNotKept': 'Automatic saves paused. Save now and keep warm still work. This could not be stored, so it lasts until Claude Code restarts.',
  // On again from the footer.
  'footer.toast.on': 'savepoint is on again.',
  // On again, but the choice could not be stored.
  'footer.toast.onNotKept': 'savepoint is on again. This could not be stored, so it lasts until Claude Code restarts.',
  // The band hidden; /savepoint stays English.
  'footer.toast.hidden': 'Band hidden. Type /savepoint to bring it back.',
  // The band hidden, but the choice could not be stored.
  'footer.toast.hiddenNotKept': 'Band hidden. Type /savepoint to bring it back. This could not be stored, so the band returns when Claude Code restarts.',
  // Spans of time for duration(): 45s, 12m, 1h05 ({mm} is two digits).
  'dur.seconds': { plural: 'n', one: '{n}s', other: '{n}s' },
  // Minutes, as above.
  'dur.minutes': { plural: 'n', one: '{n}m', other: '{n}m' },
  // Hours and minutes, as above.
  'dur.hours': { plural: 'h', one: '{h}h{mm}', other: '{h}h{mm}' },
} as const satisfies Record<string, EnEntry>
