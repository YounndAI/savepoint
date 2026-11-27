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

// English strings for the drawer under the band (menu-scenes.ts, menu.tsx),
// the option names every setting shares (the drawer, the settings dock and
// onboarding read them from segOf), the in-place confirmations (flashes) and
// the Saves and Session views' pure words (views.ts). Every key has its own
// comment: where it shows and what its placeholders hold. Model names
// (Haiku, Sonnet, Jev) are product names and stay as they are.
import type { EnEntry } from '../en-types'

export const DRAWER = {
  // ---- options shared by every settings surface (segOf) ----
  // Setting name: when savepoint writes a save.
  'opt.bankMode.label': 'When to save',
  // Its one-line explanation.
  'opt.bankMode.hint': 'Save for me writes the save on its own at the save point',
  // Option: only remind with the button.
  'opt.bankMode.remind': 'Remind me',
  // Option: write the save on its own.
  'opt.bankMode.auto': 'Save for me',
  // Option: write the save, then compact the chat.
  'opt.bankMode.autoCompact': 'Save + compact',
  // Setting name: how many saves one page of the list shows.
  'opt.savesPerPage.label': 'Per page',
  // Its explanation.
  'opt.savesPerPage.hint': 'saves shown on one page of the list',
  // Setting name: how full the chat is when savepoint saves.
  'opt.autoBankAt.label': 'Save point',
  // Its explanation.
  'opt.autoBankAt.hint': 'how full the chat is, counted to where Claude compacts',
  // Setting name: who writes a save when the chat cannot be read warm.
  'opt.saveModel.label': 'Quick saves',
  // Its explanation.
  'opt.saveModel.hint': 'who writes a save from a short or cold chat',
  // Setting name: how long savepoint keeps the chat warm.
  'opt.keepWarm.label': 'Keep warm while idle',
  // Its explanation.
  'opt.keepWarm.hint': 'how long to keep the chat warm after your last message',
  // Option: keep warm for one hour (short unit).
  'opt.keepWarm.1h': '1 h',
  // Option: keep warm for three hours.
  'opt.keepWarm.3h': '3 h',
  // Option: keep warm for eight hours.
  'opt.keepWarm.8h': '8 h',
  // Option: keep warm for a whole day.
  'opt.keepWarm.24h': '1 day',
  // Option: keep warm with no end.
  'opt.keepWarm.inf': 'Always',
  // Setting name: how Clear and continue clears the chat.
  'opt.continueBy.label': 'Continue here by',
  // Its explanation.
  'opt.continueBy.hint': 'clearing the chat, or compacting it and keeping the session',
  // Option: continue by clearing the chat.
  'opt.continueBy.clear': 'Clearing',
  // Option: continue by compacting the chat.
  'opt.continueBy.compact': 'Compacting',
  // Setting name: whether the first line is sent on its own.
  'opt.hopContinue.label': 'Start from the save',
  // Its explanation.
  'opt.hopContinue.hint': 'whether Clear or Compact and continue sends the first line itself',
  // Option: send the first line on its own.
  'opt.hopContinue.auto': 'On its own',
  // Option: leave the first line for the person to send.
  'opt.hopContinue.wait': 'Wait for me',
  // Setting name: who writes the summary when Claude compacts.
  'opt.compactModel.label': 'Compaction model',
  // Its explanation.
  'opt.compactModel.hint': 'who writes the summary when Claude compacts',
  // Option: the same model as the chat.
  'opt.compactModel.same': 'Same as chat',
  // Setting name: effort chosen per message.
  'opt.effortMode.label': 'Effort per message',
  // Its explanation.
  'opt.effortMode.hint': 'low for small questions, high for hard work; Opus and Sonnet only',
  // Option: effort picked for each message.
  'opt.effortMode.auto': 'Auto',
  // Setting name: send simple messages to a quicker model.
  'opt.routeMode.label': 'Quicker model',
  // Its explanation.
  'opt.routeMode.hint': 'Model routing: sends simple messages in short chats to Haiku.',
  // Setting name: who judges each message.
  'opt.judge.label': 'Who judges',
  // Its explanation.
  'opt.judge.hint': 'Haiku through your Claude login, or Jev with your own TypeSafe key',
  // Setting name: the prompt near the usage limit.
  'opt.usagePrompt.label': 'Usage prompt',
  // Its explanation.
  'opt.usagePrompt.hint': 'offer to save near your usage limit',
  // Setting name: the band art and menu motion.
  'opt.motion.label': 'Motion',
  // Its explanation.
  'opt.motion.hint': 'off keeps the band art and the menu still',
  // Setting name: the band's second line.
  'opt.bandDetail.label': 'Second line',
  // Its explanation.
  'opt.bandDetail.hint': 'the dim line under the state',
  // Option: always shown.
  'opt.show.always': 'Always',
  // Option: shown only when it says something new.
  'opt.show.needed': 'When needed',
  // Option: never shown.
  'opt.show.hidden': 'Hidden',
  // Setting name: the "ready to compact" part of the band.
  'opt.bandVerdict.label': 'Ready to compact',
  // Its explanation.
  'opt.bandVerdict.hint': 'whether compacting is safe right now',
  // Setting name: the count of files not committed.
  'opt.bandUncommitted.label': 'Not committed count',
  // Its explanation.
  'opt.bandUncommitted.hint': 'files not committed in repos this chat edited',
  // Setting name: the picture behind the band.
  'opt.bandArt.label': 'Background art',
  // Its explanation.
  'opt.bandArt.hint': 'the picture behind the band',
  // Setting name: dark or light.
  'opt.appearance.label': 'Appearance',
  // Its explanation.
  'opt.appearance.hint': 'dark or light',
  // Option: follow the app's own look.
  'opt.appearance.auto': 'Match Claude Code',
  // Option: always dark.
  'opt.appearance.dark': 'Dark',
  // Option: always light.
  'opt.appearance.light': 'Light',

  // ---- the drawer ----
  // Save now's live line when the cache is not known: what it does.
  'drawer.saveHint.writes': 'Writes the save file',
  // Save now's live line: the save reads the chat while it is warm.
  'drawer.saveHint.warm': 'Reads the warm chat',
  // Save now's live line: {model} is Haiku or Sonnet.
  'drawer.saveHint.by': 'Written by {model}',
  // Action: add a note every save keeps.
  'drawer.act.note': 'Add a note',
  // Action: clear the chat, then continue from the save; short form for narrow rows.
  'drawer.act.clear': { full: 'Clear and continue', short: 'Clear' },
  // Action: compact the chat, then continue from the save; short form for narrow rows.
  'drawer.act.compact': { full: 'Compact and continue', short: 'Compact' },
  // Action: open a new session from the save.
  'drawer.act.newsession': 'New session',
  // An armed action's label and its flash: the second press acts. Short form for the narrow tiles.
  'drawer.armed': { full: 'Press again to confirm', short: 'Press again' },
  // Under an armed action: how long the second press counts. {secs} is a number.
  'drawer.armWithin': { plural: 'secs', one: 'within {secs} s', other: 'within {secs} s' },
  // Tile title: savepoint's settings.
  'drawer.settings': 'Settings',
  // Tile title: the automatic saving switch. About 120 px at 12.5 px bold
  // beside the switch. Short form: when the full one does not fit (one word if
  // the language has one).
  'drawer.auto': { full: 'Automatic saving', short: 'Auto-save' },
  // The same tile's title while automatic saves are paused.
  'drawer.paused': 'Paused',
  // The paused tile's line.
  'drawer.paused.line': 'Save now still works',
  // The paused tile's line in the narrowest tile.
  'drawer.paused.short': 'Save by hand',
  // Automatic saving line: reminds at {pct} (a percent, "75%"). Short form: the tile's narrow line.
  'drawer.auto.remind': { full: 'Reminds you at {pct}', short: 'Asks at {pct}' },
  // Automatic saving line when savepoint only keeps warm. Short form: narrow.
  'drawer.auto.off': { full: 'Keep-warm only; you save', short: 'By hand' },
  // Automatic saving line when automatic saving and keep warm are both off. Short form: narrow.
  'drawer.auto.byHand': { full: 'Save by hand', short: 'By hand' },
  // Automatic saving line: saves then compacts at {pct}. Short form: narrow.
  'drawer.auto.compact': { full: 'Saves and compacts at {pct}', short: 'Saves at {pct}' },
  // Automatic saving line: saves at {pct}. Short form: the narrow tile's
  // line beside the switch, about 64 px.
  'drawer.auto.save': { full: 'Saves at {pct}', short: 'At {pct}' },
  // The chat's cache has gone cold.
  'drawer.cold': 'Cold now',
  // The chat cools in {n} whole minutes.
  'drawer.coolsIn': { plural: 'n', one: 'Cools in {n} min', other: 'Cools in {n} min' },
  // Keep warm is switched off.
  'drawer.kept.off': 'Keep warm off',
  // Keep warm has no end.
  'drawer.kept.always': 'Kept warm always',
  // Keep warm holds the chat up to a span, one whole sentence per option.
  // About 168 px in the wide Settings tile. Short form: when the full one
  // does not fit there.
  'drawer.kept.upTo.1h': { full: 'Kept warm up to 1 h', short: 'Warm up to 1 h' },
  'drawer.kept.upTo.3h': { full: 'Kept warm up to 3 h', short: 'Warm up to 3 h' },
  'drawer.kept.upTo.8h': { full: 'Kept warm up to 8 h', short: 'Warm up to 8 h' },
  'drawer.kept.upTo.24h': { full: 'Kept warm up to 1 day', short: 'Warm up to 1 day' },
  // Any other span (an older setting): {span} as stored ("2d"). Short form as above.
  'drawer.kept.upTo.other': { full: 'Kept warm up to {span}', short: 'Warm up to {span}' },
  // Two facts on one tile line: {a} and {b}.
  'drawer.pair': '{a} · {b}',
  // Narrow tile title: the saves; also the wide saves tile's caption, in
  // capitals, beside Share and All (about 40 px there). Short form: when the
  // full one does not fit.
  'drawer.saves': 'Saves',
  // Saves tile line when the folder could not be read; short form for narrow.
  // "Unread" means "cannot be read", not "not yet read".
  'drawer.saves.unreadable': { full: 'Not readable', short: 'Unread' },
  // Saves tile line when there are none.
  'drawer.saves.none': 'None yet',
  // Saves tile line: {n} saves, {newest} the newest save's time or day.
  'drawer.saves.countNewest': { plural: 'n', one: '{n} · newest {newest}', other: '{n} · newest {newest}' },
  // Saves tile line, shorter: {n} saves.
  'drawer.saves.count': { plural: 'n', one: '{n} save', other: '{n} saves' },
  // Saves tile line before the list is read.
  'drawer.saves.open': 'Open the list',
  // Wide saves tile button: every save, {n} of them.
  'drawer.all.count': { plural: 'n', one: 'All {n}', other: 'All {n}' },
  // Wide saves tile button: every save.
  'drawer.all': 'All',
  // Open conflicts in the save, {n} of them. Short form: the narrow tile.
  'drawer.settleN': { plural: 'n', one: { full: 'Settle {n} conflict', short: 'Settle {n}' }, other: { full: 'Settle {n} conflicts', short: 'Settle {n}' } },
  // Wide saves tile when the folder could not be read.
  'drawer.saves.unreadableLong': 'The saves folder could not be read.',
  // Wide saves tile when there are no saves yet.
  'drawer.saves.noneLong': 'No saves yet. Save now writes the first one.',
  // Wide saves tile before the list is read.
  'drawer.saves.soon': 'Your newest saves show here.',
  // Cache line: the chat is cold. Short form: tight room.
  'drawer.cache.cold': { full: 'Chat cold', short: 'Cold' },
  // Cache line: {n} minutes left before it cools.
  'drawer.cache.left': { plural: 'n', one: '{n} min left', other: '{n} min left' },
  // Cache line in the tightest room: {n} minutes.
  'drawer.cache.leftShort': { plural: 'n', one: '{n}m', other: '{n}m' },

  // ---- Undo banners (made when drawn) ----
  // A setting was changed: {name} the setting's name, {value} the option now picked.
  'drawer.undo.setting': '{name}: {value}',
  // A note was removed: {note} is the note's first line, quoted as written.
  'drawer.undo.removed': 'Removed: {note}',

  // ---- ages and sizes ----
  // The when.* forms sit in a fixed column of the saves list (about 80 px at
  // 11.5 px): keep them as short as the language allows.
  // A save's age under a minute.
  'drawer.when.now': 'just now',
  // A save's age in whole minutes.
  'drawer.when.minutes': { plural: 'n', one: '{n} min ago', other: '{n} min ago' },
  // A save's age in whole hours.
  'drawer.when.hours': { plural: 'n', one: '{n} h ago', other: '{n} h ago' },
  // A save's age in whole days.
  'drawer.when.days': { plural: 'n', one: '{n} d ago', other: '{n} d ago' },
  // A file size in megabytes; {n} is a number with one decimal.
  'drawer.size.mb': '{n} MB',
  // A file size in kilobytes; {n} is a whole number.
  'drawer.size.kb': '{n} KB',

  // ---- tooltips (the band text line; full first, short when room is tight) ----
  // Tip: Save now.
  'drawer.tip.save': 'Write a save file of this chat now.',
  // Tips: Save now with its live line, one whole sentence per line.
  'drawer.tip.saveWith.writes': 'Write a save file of this chat now. Writes the save file.',
  'drawer.tip.saveWith.warm': 'Write a save file of this chat now. Reads the warm chat.',
  // {model} is Haiku or Sonnet (product names, as written).
  'drawer.tip.saveWith.by': 'Write a save file of this chat now. Written by {model}.',
  // Tip: Add a note.
  'drawer.tip.note': { full: 'Keep a note that every save carries word for word.', short: 'Notes ride along in every save.' },
  // Tip: Clear and continue, sending the first line on its own. The quoted line is the continue line savepoint sends, in its own translation (the same words as the localized "Continue from my save.").
  'drawer.tip.hop': { full: 'Clear this chat, then it sends “Continue from my save.” Press twice.', short: 'Clear and continue from your save. Press twice.' },
  // Tip: Clear and continue, waiting for the person. The quoted line is the continue line savepoint sends, in its own translation (the same words as the localized "Continue from my save.").
  'drawer.tip.hopWait': { full: 'Clear this chat; “Continue from my save.” waits for you. Press twice.', short: 'Clear and continue from your save. Press twice.' },
  // Tip: Compact and continue, sending the first line on its own. The quoted line is the continue line savepoint sends, in its own translation (the same words as the localized "Continue from my save.").
  'drawer.tip.hopCompact': { full: 'Compact this chat, then it sends “Continue from my save.” Press twice.', short: 'Compact and continue from your save. Press twice.' },
  // Tip: Compact and continue, waiting for the person. The quoted line is the continue line savepoint sends, in its own translation (the same words as the localized "Continue from my save.").
  'drawer.tip.hopCompactWait': { full: 'Compact this chat; “Continue from my save.” waits for you. Press twice.', short: 'Compact and continue from your save. Press twice.' },
  // Tip: New session.
  'drawer.tip.newsession': { full: 'Open a new session from your last save; this chat stays.', short: 'A new session from your last save.' },
  // Tip: the saves tile.
  'drawer.tip.saves': 'The saves in this project, newest first.',
  // Tip: All saves.
  'drawer.tip.all': { full: 'Every save in this project, page by page.', short: 'Every save, page by page.' },
  // Tip: the Settings tile.
  'drawer.tip.settings': { full: 'A warm chat answers faster. savepoint keeps it warm while you are away.', short: "Open savepoint's settings." },
  // Tip: the automatic saving switch while on.
  'drawer.tip.pause': { full: 'Pause automatic saves; Save now and keep warm still work.', short: 'Pause automatic saves.' },
  // Tip: the automatic saving switch while paused.
  'drawer.tip.resume': 'Turn automatic saves back on.',
  // Tip: hide the band. /savepoint is a command and stays as written.
  'drawer.tip.hideBand': 'Hide the band; /savepoint brings it back.',
  // Tip: the project page.
  'drawer.tip.github': 'The savepoint project on GitHub.',
  // Tip: the author link (the author's name stays as written); the short form is the site.
  'drawer.tip.madeby': { full: 'savepoint is made by Alexandru Mareș: allemaar.com', short: 'allemaar.com' },
  // Tip: open one save.
  'drawer.tip.open': 'Open this save.',
  // Tip: open the saves folder.
  'drawer.tip.folder': 'Open the saves folder.',
  // Tip: open the notes file.
  'drawer.tip.notesfile': 'Open the notes file.',
  // Tip: the note writer box. /save-note is a command and stays as written.
  'drawer.tip.noteWrite': 'Puts /save-note in the prompt box; type the note there.',
  // Tip: the newer page of saves.
  'drawer.tip.newer': 'Newer saves',
  // Tip: the older page of saves.
  'drawer.tip.older': 'Older saves',
  // Tip: the newer page of notes.
  'drawer.tip.notesNewer': 'Newer notes',
  // Tip: the older page of notes.
  'drawer.tip.notesOlder': 'Older notes',
  // Tip: remove a note.
  'drawer.tip.remove': 'Remove this note; Undo brings it back.',
  // Tip: back.
  'drawer.tip.back': 'Back',
  // Tip: settle conflicts.
  'drawer.tip.settle': { full: 'Two rulings disagree; pick which one holds.', short: 'Settle the conflicts in this save.' },
  // Tip: share the save.
  'drawer.tip.export': { full: 'Share a copy of this save; you pick what goes in.', short: 'Share a copy of this save.' },
  // Tip: ask about a conflict in chat.
  'drawer.tip.settleAsk': { full: 'Puts this one question in the prompt box, so Claude asks you in chat.', short: 'Ask about it in chat.' },
  // Tip: record the answer.
  'drawer.tip.settleRecord': { full: "Writes your answer into the save as a ruling with today's date.", short: 'Record your answer.' },
  // Tip: record an answer in the person's own words.
  'drawer.tip.settleRecordWords': { full: 'Puts the answer in the prompt box; type your words after the colon, then Enter.', short: 'Type your words in the prompt box.' },
  // Tip: leave the conflict for later.
  'drawer.tip.settleLater': { full: 'Leave it open for now; the save keeps asking.', short: 'Leave it for later.' },
  // Tip: show a made-up conflict.
  'drawer.tip.settleExample': { full: 'Shows a made-up conflict, labelled as an example. Nothing is written to a save.', short: 'Show a made-up example.' },
  // Tip (short form only): hide private parts of the export.
  'drawer.tip.exportHide': 'Hide private paths and names.',
  // Tip: copy the export.
  'drawer.tip.exportCopy': 'Copy the export text to the clipboard.',
  // Tip: save the export as a file.
  'drawer.tip.exportFile': { full: 'Puts /save-export and a file name in the prompt box; edit it, then Enter.', short: 'Save the export as a file.' },

  // ---- section views: notes, saves ----
  // Section header button and save row button: open.
  'drawer.open': 'Open',
  // Notes header line: {n} notes kept.
  'drawer.notes.meta': { plural: 'n', one: '{n} kept · every save keeps them word for word', other: '{n} kept · every save keeps them word for word' },
  // Notes header link.
  'drawer.notes.openFile': 'Open notes file',
  // Notes writer helper while the prompt box holds /save-note.
  'drawer.notes.helperWriting': 'It starts with /save-note. Press Enter there to keep it; it shows up here.',
  // Notes writer helper.
  'drawer.notes.helper': 'Click: the prompt box below gets /save-note and you type the note there.',
  // Notes bar line while writing.
  'drawer.notes.footWriting': 'Type your note after /save-note in the prompt box, then press Enter.',
  // Notes bar line.
  'drawer.notes.foot': 'Notes are typed in the prompt box: it holds long notes and keeps your draft.',
  // Notes list when empty.
  'drawer.notes.empty': 'No notes yet. Every save copies the notes you keep here, word for word.',
  // Notes section title.
  'drawer.notes.title': 'Notes',
  // Notes writer title while writing.
  'drawer.notes.writing': 'Writing in the prompt box below',
  // Notes writer title.
  'drawer.notes.write': 'Write a note',
  // Pager: items {from} to {to} of {total}.
  'drawer.range': '{from}–{to} of {total}',
  // Note row button: remove it.
  'drawer.remove': 'Remove',
  // Scope option: saves of this project. One half of a 220 px switch, about
  // 96 px. Short form: when the full one does not fit.
  'drawer.scope.project': { full: 'This project', short: 'Project' },
  // Scope option: saves of every project. Same room. Short form: "All".
  'drawer.scope.all': { full: 'All projects', short: 'All' },
  // Saves list when the scope is all projects and there are none.
  'drawer.saves.emptyAll': 'No saves listed yet: every save from now on shows up here.',
  // Saves list when the folder could not be read.
  'drawer.saves.emptyUnread': 'savepoint could not read the saves folder. Open folder to check it.',
  // Saves list when this project has none.
  'drawer.saves.emptyProject': 'No saves yet in this project. Save now writes the first one.',
  // All saves header line: {n} saves and their total {size}.
  'drawer.saves.metaAll': { plural: 'n', one: '{n} save · {size}', other: '{n} saves · {size}' },
  // Saves header line.
  'drawer.saves.metaProject': 'this project · newest 5',
  // Saves header button.
  'drawer.allSaves': 'All saves',
  // Saves footer button.
  'drawer.openFolder': 'Open folder',
  // All saves footer: items {from} to {to} of {total}, page {page} of {pages}.
  'drawer.saves.pages': '{from}–{to} of {total} · page {page} of {pages}',
  // Saves footer: {n} saves in this project, {size} in all.
  'drawer.saves.footProject': { plural: 'n', one: '{n} save in this project · {size}', other: '{n} saves in this project · {size}' },

  // ---- settle and export headers (their content comes from settle.ts and export.ts) ----
  // Settle header line while the save is read.
  'drawer.settle.reading': 'reading the save…',
  // Settle header line when nothing waits.
  'drawer.settle.nothing': 'nothing waiting',
  // Settle title.
  'drawer.settle.title': 'Settle a conflict',
  // Settle empty card title.
  'drawer.settle.emptyTitle': 'Nothing to settle',
  // Settle empty card line.
  'drawer.settle.emptyHint': 'Rulings and dropped items agree.',
  // Settle button: show a made-up conflict.
  'drawer.settle.example': 'Show an example',
  // Settle header line for the example: {topic} is the conflict's topic.
  'drawer.settle.metaExample': 'Example · {topic} · nothing is recorded',
  // Settle header line: conflict {i} of {n}, about {topic}.
  'drawer.settle.meta': '{i} of {n} · {topic} · nothing changes until you answer',
  // Settle button: ask in chat.
  'drawer.settle.ask': 'Ask me in chat',
  // Quote label: the older words.
  'drawer.settle.older': 'Older',
  // Quote label: the newer words.
  'drawer.settle.newer': 'Newer',
  // Quote label: the open question.
  'drawer.settle.question': 'Question',
  // Quote meta: a dropped item from {date}.
  'drawer.settle.dropped': 'Dropped, {date}',
  // Quote meta: a ruling from {date}.
  'drawer.settle.ruling': 'Ruling, {date}',
  // Quote meta: new words from {date}.
  'drawer.settle.newWords': 'New words, {date}',
  // Tag on the recommended answer.
  'drawer.settle.recommended': 'Recommended',
  // Caption over the quotes.
  'drawer.settle.wordForWord': 'Word for word',
  // Caption over the answers.
  'drawer.settle.answer': 'Your answer',
  // The reason box's label (bold, before the reason).
  'drawer.settle.why': 'Why:',
  // Settle footer when the answer needs the person's words.
  'drawer.settle.footWords': 'Record answer puts it in the prompt box for your words.',
  // Settle footer.
  'drawer.settle.foot': "Recorded as a ruling with today's date.",
  // Settle button: record.
  'drawer.settle.record': 'Record answer',
  // Settle footer: the example records nothing.
  'drawer.settle.flash.example': 'This is an example: nothing is recorded.',
  // Settle footer: the question was placed in the prompt box.
  'drawer.settle.flash.asked': 'The question is in the prompt box. Press Enter to ask.',
  // Settle footer: the prompt box could not be filled.
  'drawer.settle.flash.noPrompt': 'Could not fill the prompt box.',
  // Settle footer: type the answer's words in the prompt box.
  'drawer.settle.flash.words': 'Type your words after the colon in the prompt box, then press Enter.',
  // Settle footer: the answer is being written.
  'drawer.settle.flash.recording': 'Recording…',
  // Settle footer: not written because the save could not be read.
  'drawer.settle.flash.notRecordedUnreadable': 'Not recorded: the save could not be read. Nothing changed.',
  // Settle footer: not written because the save could not be written.
  'drawer.settle.flash.notRecordedUnwritten': 'Not recorded: the save could not be written. Nothing changed.',
  // Settle footer: written; {qid} is the question id ("Q3").
  'drawer.settle.flash.recorded': 'Recorded on {qid}.',
  // Settle button: later.
  'drawer.settle.later': 'Later',
  // Export header line for a save other than the latest: {which} names it.
  'drawer.export.metaWhich': 'Sharing {which}. The save stays as it is.',
  // Export header line.
  'drawer.export.meta': 'Make a copy you can share. Your save stays as it is.',
  // Export title.
  'drawer.export.title': 'Share this save',
  // Export empty card title.
  'drawer.export.emptyTitle': 'No save to share yet',
  // Export empty card line.
  'drawer.export.emptyHint': 'Save now writes the first one; then you can share it from here.',
  // Export switch title.
  'drawer.export.hide': 'Hide private paths and names',
  // Export switch line. [hidden] is the literal token put in the text and stays as written.
  'drawer.export.hideHint': 'Replaces them with [hidden] in what you send',
  // Caption over the parts.
  'drawer.export.parts': 'What goes in',
  // Tag on a private part.
  'drawer.export.private': 'private',
  // Caption over the preview.
  'drawer.export.preview': 'Preview · what they get',
  // Preview label before the save's one-line "where it stands" (preview only;
  // the shared text keeps its own heading).
  'drawer.export.now': 'Now:',
  // Chips: one part of the save is held back, one whole sentence per part.
  'drawer.export.hidden.summary': 'Summary and goal hidden',
  'drawer.export.hidden.next': 'Next steps hidden',
  'drawer.export.hidden.decisions': 'Decisions hidden',
  'drawer.export.hidden.notes': 'Notes hidden',
  'drawer.export.hidden.facts': 'Facts hidden',
  'drawer.export.hidden.where': 'Where hidden',
  // Export footer: about {n} pages long.
  'drawer.export.pagesN': { plural: 'n', one: 'About {n} page', other: 'About {n} pages' },
  // Export footer: {n} private items hidden.
  'drawer.export.privateN': { plural: 'n', one: '{n} private item hidden', other: '{n} private items hidden' },
  // Export button: copy.
  'drawer.export.copy': 'Copy text',
  // Export button: save as a file.
  'drawer.export.file': 'Save as file',

  // ---- confirmations shown in place (flashes) ----
  // A running save.
  'flash.saving': 'Saving…',
  // A language switch in progress.
  'flash.switching': 'Switching…',
  // A language with no file.
  'flash.notAvailable': 'Not available',
  // A setting that could not be written.
  'flash.couldNotSave': 'Could not save',
  // The saves folder opened (a folder).
  'flash.openedFolder': 'Opened',
  // The releases page opened (a web page).
  'flash.openedPage': 'Opened',
  // A save file opened (a save).
  'flash.openedSave': 'Opened',
  // The notes file opened (a file).
  'flash.openedFile': 'Opened',
  // A new session opened (a session).
  'flash.openedSession': 'Opened',
  // It did not open.
  'flash.couldNotOpen': 'Could not open',
  // A new session did not open.
  'flash.notOpened': 'Not opened',
  // A new session is opening.
  'flash.opening': 'Opening…',
  // A note could not be removed.
  'flash.couldNotRemove': 'Could not remove it',
  // Copied to the clipboard.
  'flash.copied': 'Copied',
  // Not copied to the clipboard.
  'flash.notCopied': 'Not copied',
  // The clipboard copy failed (export).
  'flash.couldNotCopy': 'Could not copy',
  // A save is needed first.
  'flash.saveFirst': 'Save first',
  // Agents are running, so the chat cannot be cleared.
  'flash.agents': 'Agents working',
  // A note with no text.
  'flash.typeFirst': 'Type a note first',
  // A note was kept.
  'flash.kept': 'Kept for every save',
  // How to add a note without the note view.
  'flash.typeNote': 'Type /save-note and your note in the prompt',
  // A command was placed in the prompt box.
  'flash.inPrompt': 'In the prompt box',
  // The prompt box could not be filled.
  'flash.noPrompt': 'Could not fill the prompt box',
  // Written to a file.
  'flash.saved': 'Saved',
  // Save now finished: {time} is the save's time ("14:49").
  'flash.savedAt': 'Saved {time}',
  // First press of Bring back.
  'flash.pressBringBack': 'Press again to bring back',
  // A dropped item was brought back.
  'flash.broughtBack': 'Brought back',
  // A dropped item was not brought back.
  'flash.notBroughtBack': 'Not brought back',
  // A message was sent to Claude.
  'flash.sent': 'Sent',
  // A message was not sent.
  'flash.notSent': 'Not sent',

  // ---- views.ts: the Saves and Session tabs ----
  // Sort: newest first.
  'views.sort.newest': 'Newest',
  // Sort: oldest first.
  'views.sort.oldest': 'Oldest',
  // Sort: largest first; short form for narrow.
  'views.sort.largest': { full: 'Largest', short: 'Size' },
  // Sort: by title.
  'views.sort.az': 'A to Z',
  // Scope: this session; short form for narrow.
  'views.scope.session': { full: 'This session', short: 'Session' },
  // Scope: this project; short form for narrow.
  'views.scope.project': { full: 'This project', short: 'Project' },
  // Scope: the global folder.
  'views.scope.global': 'Global',
  // Scope: a folder the person chose.
  'views.scope.custom': 'Custom',
  // Scope: every project; short form for narrow.
  'views.scope.all': { full: 'All projects', short: 'All' },
  // Session chip: the current session; short form on a narrow pane.
  'views.kind.here': { full: 'this session', short: 'this' },
  // Session chip: began by clear and continue; short form narrow.
  'views.kind.clear': { full: 'clear and continue', short: 'clear' },
  // Session chip: began as a new session; short form narrow.
  'views.kind.new': { full: 'new session', short: 'new' },
  // History timeline label of a hop: the chat was cleared and continued from the save.
  'views.hopLabel.clear': 'Clear and continue',
  // History timeline label of a hop: a new session continued from the save.
  'views.hopLabel.new': 'New session',
  // History timeline label of a hop: a save named in the person's message was put back.
  'views.hopLabel.restore': 'Restore by wording',
  // Session chip: began by restoring.
  'views.kind.restored': 'restored',
  // Session chip: the first session.
  'views.kind.first': 'first',
  // Session range: {day} and {time} it began, still running.
  'views.range.toNow': '{day} {time} to now',
  // Session range within one day: {day}, {from} to {to}.
  'views.range.sameDay': '{day} {from} to {to}',
  // Session range over days: {from} to {to} (days).
  'views.range.days': '{from} to {to}',
  // Session range, short: {day} {time}.
  'views.range.start': '{day} {time}',
  // The long-run line: {id} session id, {day} days into the work, then counts.
  'views.longRun': 'session {id} · day {day} of this work · {sessions}, {hops} · {saves}',
  // Count in the long-run line.
  'views.n.sessions': { plural: 'n', one: '{n} session', other: '{n} sessions' },
  // Count in the long-run line.
  'views.n.hops': { plural: 'n', one: '{n} hop', other: '{n} hops' },
  // Count in the long-run line.
  'views.n.saves': { plural: 'n', one: '{n} save', other: '{n} saves' },
  // Drawer button: save now; short form where the row is narrow.
  'action.saveNow': { full: 'Save now', short: 'Save' },
} as const satisfies Record<string, EnEntry>
