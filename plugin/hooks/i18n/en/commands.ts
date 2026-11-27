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

// English strings for command replies, toasts and native fallback rows
// (register.tsx, menu.tsx, hop.ts, session-view.ts) and Doctor's row titles,
// fixes and toasts (doctor.ts). Doctor's detail lines stay English: they are
// diagnostics. Every key has its own comment: where it shows and what its
// placeholders hold. Commands typed by the person (/save, /savepoint setup)
// and the product name stay as they are.
import type { EnEntry } from '../en-types'

export const COMMANDS = {
  // ---- Doctor rows (Settings > About > Doctor): titles and fixes ----
  // Row title: the language check, when nothing is wrong.
  'doctor.lang.title': 'Language',
  // Row title: the picked language has no file. {pick}: the picked language code.
  'doctor.lang.noFile': 'No language file for {pick}',
  // Row title: language files with problems. {n}: how many files.
  'doctor.lang.problems': { plural: 'n', one: 'A language file has problems', other: '{n} language files have problems' },
  // Row title: some keys were missing while drawing, so English showed.
  'doctor.lang.someEnglish': 'Some text shows in English',
  // Row title: automatic saving is paused.
  'doctor.saving.paused': 'Automatic saving is paused',
  // Fix button: turn automatic saving back on.
  'doctor.saving.fix': 'Turn automatic saving on',
  // What the fix does, shown in its confirm.
  'doctor.saving.fixWhat': 'Turns automatic saving back on. No files change.',
  // Row title: automatic saving is on.
  'doctor.saving.on': 'Automatic saving is on',
  // Row title: the saves folder, not checked yet.
  'doctor.folder.title': 'Saves folder',
  // Row title: the saves folder path goes through a link.
  'doctor.folder.link': 'Saves folder goes through a link',
  // Row title: the saves folder is made at the first save.
  'doctor.folder.notMade': 'Saves folder not made yet',
  // Row title: the saves folder exists.
  'doctor.folder.ok': 'Saves folder can be found',
  // Row title: the run log, not checked.
  'doctor.runlog.title': 'Run log',
  // Row title: the run log file is broken.
  'doctor.runlog.bad': 'The run log cannot be read',
  // Fix button: move the broken run log to the Recycle Bin.
  'doctor.runlog.fix': 'Move the run log to the bin',
  // Row title: the run log reads fine.
  'doctor.runlog.ok': 'Run log can be read',
  // Row title: no run log yet; it starts after Claude's first reply.
  'doctor.runlog.later': 'Run log starts after the first reply',
  // What a move fix does, followed by the list of files. {n}: how many files.
  'doctor.fix.moveWhat': { plural: 'n', one: 'Moves this file to the bin:', other: 'Moves these files to the bin:' },
  // Row title: leftover files, not checked.
  'doctor.left.title': 'Leftover files',
  // Row title: old files left in the installed copy. {n}: how many.
  'doctor.left.some': { plural: 'n', one: 'An old file is left over', other: '{n} old files are left over' },
  // Fix button for leftover files. {n}: how many.
  'doctor.left.fix': { plural: 'n', one: 'Move it to the bin', other: 'Move them to the bin' },
  // Row title: no leftover files.
  'doctor.left.none': 'No leftover files',
  // Row title: the version, not compared.
  'doctor.version.title': 'Version',
  // Row title: the installed version differs from the running one.
  'doctor.version.restart': 'A restart is pending',
  // Row title: the running hooks match the installed version.
  'doctor.version.ok': 'Hooks match this version',
  // Row title: stored settings savepoint does not know. {n}: how many.
  'doctor.settings.bad': { plural: 'n', one: 'A setting has an unknown value', other: '{n} settings have unknown values' },
  // Fix button: store the default values.
  'doctor.settings.fix': 'Store the defaults',
  // One line of that fix's confirm. {key}: the setting id; {old} and {now}: its stored and default values.
  'doctor.settings.fixLine': '{key}: "{old}" becomes "{now}"',
  // Row title: every stored setting is valid.
  'doctor.settings.ok': 'Settings are valid',
  // Row title: some features send requests on their own.
  'doctor.spend.some': 'Some features send requests',
  // Row title: no feature sends extra requests.
  'doctor.spend.none': 'No extra requests',
  // Row title: the theme is kept dark in Look.
  'doctor.theme.dark': 'Theme kept dark',
  // Row title: the theme is kept light in Look.
  'doctor.theme.light': 'Theme kept light',
  // Row title: the theme, not checked yet.
  'doctor.theme.title': 'Theme',
  // Row title: the theme follows Claude Code.
  'doctor.theme.follows': 'Theme follows Claude Code',
  // ---- Doctor toasts ----
  // Toast after Run checks. {healthy} of {total} checks are healthy (plural on {total}); {at}: the time.
  'doctor.done': { plural: 'total', one: 'Checks done: {healthy} of {total} healthy · {at}', other: 'Checks done: {healthy} of {total} healthy · {at}' },
  // Toast after the saving fix.
  'doctor.fixed.saving': 'Automatic saving is on again.',
  // Toast: the settings could not be read for the fix.
  'doctor.fixed.noRead': 'savepoint could not read its settings. Nothing changed.',
  // Toast after the settings fix. {keys}: the setting ids, joined.
  'doctor.fixed.stored': 'Stored the default for {keys}.',
  // Toast: the settings could not be stored.
  'doctor.fixed.noStore': 'savepoint could not store the settings. Nothing changed.',
  // Toast after a move fix. {n}: how many files moved.
  'doctor.fixed.trashed': { plural: 'n', one: 'Moved to the Recycle Bin: {n} file. Restore from there if needed.', other: 'Moved to the Recycle Bin: {n} files. Restore from there if needed.' },
  // Toast: one file moved, some did not. {moved} is 1; {kept} counts the files not moved (plural on {kept}).
  'doctor.fixed.partly.oneMoved': { plural: 'kept', one: '{moved} moved to the Recycle Bin; {kept} not moved (no Recycle Bin there, or it failed). Nothing was deleted.', other: '{moved} moved to the Recycle Bin; {kept} not moved (no Recycle Bin there, or it failed). Nothing was deleted.' },
  // Toast: several files moved ({moved}), some did not; {kept} counts the files not moved (plural on {kept}).
  'doctor.fixed.partly.manyMoved': { plural: 'kept', one: '{moved} moved to the Recycle Bin; {kept} not moved (no Recycle Bin there, or it failed). Nothing was deleted.', other: '{moved} moved to the Recycle Bin; {kept} not moved (no Recycle Bin there, or it failed). Nothing was deleted.' },
  // ---- Command replies and toasts (register.tsx); commands stay as typed ----
  // Toast: a save came back into the chat. {name}: the save's file name.
  'cmd.restored': 'Restored from {name}.',
  // Why a manual compaction was held. {age}: how long ago the last change was, as the band says it (band.age.*: "12m ago", "just now").
  'cmd.compact.held': 'Held once: the last change, {age}, is not saved. /save first, or /compact again within 2 minutes to go anyway.',
  // Toast: the save a message named could not be read.
  'cmd.restore.unread': 'savepoint could not read the save named in your message.',
  // Toast after a model switch. {tokens}: the chat's size ("480k").
  'cmd.modelSwitch': 'Model switch: the next turn re-reads ~{tokens} tokens',
  // Toast after a cold resume. {tokens}: the chat's size.
  'cmd.resumedCold': 'Resumed cold: the first turn re-reads ~{tokens} tokens',
  // Toast: the history copy before a compaction failed.
  'cmd.compact.noHistory': 'The save could not be copied to history before this compaction. The save itself is unchanged.',
  // Toast: the compaction model failed. {model}: Haiku or Sonnet.
  'cmd.compact.modelFailed': '{model} could not write the summary. Claude Code compacts instead.',
  // /save reply. {name}: the save's file name.
  'cmd.save.into': 'Saving into {name}.',
  // /save-note reply: notes come only from the person.
  'cmd.note.onlyYou': 'Only you, typing at the prompt, can add save notes.',
  // /save-note reply, before the list of notes.
  'cmd.note.yours': 'Your notes (every save keeps them word for word):',
  // /save-note reply with no notes.
  'cmd.note.none': 'No notes yet. /save-note <text> adds one.',
  // Toast after a note.
  'cmd.note.noted': 'Noted. The next save keeps it word for word.',
  // /save-note reply. {name}: the notes file.
  'cmd.note.notedIn': 'Noted in {name}. The next save keeps it word for word.',
  // /savepoint settings reply.
  'cmd.settings.open': 'savepoint settings are open in the pane.',
  // /savepoint settings reply when the pane did not open.
  'cmd.settings.noPane': 'savepoint could not open its settings pane here. Restart Claude Code and try /savepoint settings again.',
  // /savepoint setup reply.
  'cmd.setup.welcome': 'The savepoint welcome is on the band: Set it up walks through seven steps in the settings dock; Use defaults keeps Save for me at 75% with keep warm off.',
  // /savepoint setup with an unknown word (the words stay English).
  'cmd.setup.usage': 'Use /savepoint setup, or /savepoint setup next, back, finish, done or defaults while the setup is open.',
  // /savepoint setup next when it is not open.
  'cmd.setup.notOpen': 'The setup is not open. Run /savepoint setup, then press Set it up.',
  // Reply: the setup closed.
  'cmd.setup.closed': 'Setup closed: the settings dock shows the settings tabs.',
  // Reply: the setup finished.
  'cmd.setup.done': 'Setup done: the summary is in the settings dock.',
  // Reply: the setup step shown. {n} of {total}.
  'cmd.setup.step': 'Setup: step {n} of {total} in the settings dock.',
  // /savepoint reply. {status}: the status line.
  'cmd.menu.bandBack': '{status} The band is back, with the menu open.',
  // /savepoint reply in a terminal. {status}: the status line.
  'cmd.menu.terminal': '{status} The terminal band has no menu. Use /save to save now, or open this session in the desktop app or VS Code for the menu and settings.',
  // /savepoint reply. {status}: the status line.
  'cmd.menu.open': '{status} The menu is open on the band.',
  // /savepoint jev-key: no key. {command}: the settings command.
  'cmd.jev.statusNone': 'No Jev key set. Add it in the Jev key setting: {command}',
  // /savepoint jev-key: the key is set. {command}: the settings command.
  'cmd.jev.statusSet': 'A Jev key is set, kept in secure storage. Change it in the Jev key setting: {command}',
  // Once, for people who kept the key in the old file. Never says the key.
  'cmd.jev.envNote': 'savepoint no longer reads ~/.config/jev/.env. Put your TypeSafe key in the Jev key setting: /plugin configure savepoint@savepoint. The file was left as it is.',
  // /savepoint jev-key with anything after it: nothing is taken. {command}: the settings command.
  'cmd.jev.notTaken': 'savepoint does not take or keep a key here. Set it in the Jev key setting: {command}',
  // /savepoint project-folder: the default.
  'cmd.folder.projectDefault': 'This project saves to its default folder, .claude/savepoints. /savepoint project-folder <path> sets one for every chat in this project.',
  // /savepoint project-folder: the folder set. {dir}: the folder.
  'cmd.folder.projectAt': 'This project saves to {dir}.',
  // Hint after it.
  'cmd.folder.projectResetHint': '/savepoint project-folder reset goes back to .claude/savepoints.',
  // Reply: the project folder was reset.
  'cmd.folder.projectReset': 'This project saves to .claude/savepoints again; earlier saves stay where they are.',
  // Reply: the project folder was set. {dir}: the folder.
  'cmd.folder.projectSet': 'Every chat in this project now saves to {dir}; earlier saves stay where they are. A folder set for one chat still wins.',
  // /savepoint folder: this session's folder. {dir}: the folder.
  'cmd.folder.sessionAt': "This session saves to {dir}. /savepoint folder reset goes back to the settings' folder.",
  // /savepoint folder: the settings' folder.
  'cmd.folder.sessionDefault': "This session saves to the settings' folder. /savepoint folder <path> picks one for this session.",
  // Reply: the session folder was reset.
  'cmd.folder.sessionReset': "This session saves to the settings' folder again.",
  // Reply: the session folder was set. {dir}: the folder.
  'cmd.folder.sessionSet': 'This session now saves to {dir}. Its continuations keep that folder.',
  // /savepoint review reply.
  'cmd.review.sent': "Review sent: Claude walks this session's history and checks the save.",
  // /savepoint review reply with no save.
  'cmd.review.notSent': 'No review sent: save first, then try again.',
  // /savepoint refresh reply.
  'cmd.refresh.started': 'Refresh started: save, double-check, keep the last 10 messages, compact.',
  // /savepoint reply. {status}: the status line.
  'cmd.status': '{status} /savepoint refresh saves, double-checks and compacts.',
  // ---- History > Session (session-view.ts) ----
  // Session row title: this chat was continued and has no save of its own yet.
  'cmd.session.unsaved': 'Not saved yet in this chat',
  // Timeline row for that chat, continued by clear and continue. {from}: the save it continues.
  'cmd.session.continuedHere.clear': 'continued here by clear and continue from {from} · not saved yet in this chat',
  // The same, continued as a new session.
  'cmd.session.continuedHere.new': 'continued here by new session from {from} · not saved yet in this chat',
  // The same, continued from a save named in the person's message.
  'cmd.session.continuedHere.restore': 'continued here by restore by wording from {from} · not saved yet in this chat',
  // The same, with a hand-written way of continuing taken from the save ({how}, English data, kept as written).
  'cmd.session.continuedHere.other': 'continued here by {how} from {from} · not saved yet in this chat',
  // The same, when how it was continued is not known.
  'cmd.session.continuedHere.unknown': 'continued here by a hop from {from} · not saved yet in this chat',
  // Session view title when there is no save at all.
  'cmd.session.noSave': 'No save yet',
  // ---- Continuing from a save (hop.ts) ----
  // The line sent, or left in the prompt, to start a cleared or compacted chat from its save.
  'cmd.hop.draft': 'Continue from my save.',
  // Toast: a message named a file outside the saves folders. {name}: the file name.
  'cmd.hop.notSaveFolder': "{name} is not in a savepoint saves folder, so it was not attached. Copy the line from a save in the settings' Saves list instead.",
  // Toast: the named save could not be read. {name}: the file name.
  'cmd.hop.noSaveAt': "No save at {name} (missing, empty or unreadable): nothing was attached. Check the path, or copy the line from the settings' Saves list.",
  // Toast: the named save is too large. {name}: the file name; {n}: its length in characters.
  'cmd.hop.tooLargeAttach': '{name} is too large to attach whole ({n} characters). Open it and paste what you need.',
  // Toast: the save file is empty.
  'cmd.hop.emptySave': 'The save file is empty or unreadable, so there is nothing to carry. Save again.',
  // Toast: the save is too large to carry. {n}: its length in characters.
  'cmd.hop.tooLarge': 'The save is too large to carry whole ({n} characters). Save again with less, or open it and paste what you need.',
  // Toast: the handoff could not be stored.
  'cmd.hop.noStore': 'savepoint could not prepare the handoff (its store refused the write). Nothing was cleared or opened.',
  // Toast: the running agents could not be checked.
  'cmd.hop.agentsUnknown': 'savepoint could not check for running agents, so it did not clear. Try again, or set Continue here by to Compacting (settings, Continue tab), which keeps them running.',
  // An agent with no name, in the next message.
  'cmd.hop.anAgent': 'an agent',
  // Toast: agents are still running. {n}: how many; {names}: up to two of their names.
  'cmd.hop.agentsBusy': { plural: 'n', one: '{n} agent is still running or waiting ({names}). Clearing could stop it: wait, or set Continue here by to Compacting (settings, Continue tab), which keeps it running.', other: '{n} agents are still running or waiting ({names}). Clearing could stop them: wait, or set Continue here by to Compacting (settings, Continue tab), which keeps them running.' },
  // Toast: the save changed between the two presses.
  'cmd.hop.saveChanged': 'The save changed since your first press. Press again to use the new one.',
  // Toast: the history copy failed before a clear.
  'cmd.hop.noHistoryClear': 'The save could not be copied to history, so the chat was not cleared.',
  // Toast: the chat could not be cleared.
  'cmd.hop.clearFailed': 'Could not clear this chat here. Use New session instead.',
  // Toast: a second New session press while one is opening.
  'cmd.hop.newOpening': 'A new session is already opening. Confirm the folder in Claude.',
  // Toast: the history copy failed before a new session.
  'cmd.hop.noHistoryNew': 'The save could not be copied to history, so no new session was opened.',
  // Toast: Claude refused the new session link.
  'cmd.hop.linkRefused': 'Claude did not open the new session link. The link is copied: paste it into your browser address bar, or press New session again.',
  // Toast: a new session is opening.
  'cmd.hop.opening': 'Opening a new session for this project. Confirm the folder, then press Enter: it starts from your save.',
  // Toast: the cleared chat could not take the handoff. {draft}: the line to send.
  'cmd.hop.notTaken': 'savepoint could not take the handoff here; send "{draft}" yourself.',
  // Toast: the clear landed too late. {line}: the line to send (stays English, it names the file).
  'cmd.hop.tooOld': 'This chat was cleared, but too long ago to carry the save on its own. Send: {line}',
  // Toast: the save changed or went before it was carried.
  'cmd.hop.gone': 'Your save is gone or changed since it was checked, so nothing was carried over. Save again, then continue.',
  // Toast: the line was sent on its own.
  'cmd.hop.continuing': 'Continuing from your save. To send it yourself next time: settings, Continue tab, Wait for me.',
  // Toast: the line waits in the prompt.
  'cmd.hop.ready': 'Ready. Your save goes with your next message.',
  // Toast: the line could not be filled in. {draft}: the line to type.
  'cmd.hop.readyType': 'Ready. Type "{draft}" and send it; your save goes with it.',
  // Toast: a save or refresh is running.
  'cmd.hop.busy': 'A save or a refresh is already running.',
  // Toast: a compaction is on its way.
  'cmd.hop.compactOnWay': 'A compaction is already on its way.',
  // Toast: Compact and continue failed.
  'cmd.hop.compactError': 'Compact and continue stopped on an error. Nothing was sent.',
  // Toast: the compaction did not run. {why}: Claude Code's reason, as it gave it.
  'cmd.hop.compactSkippedWhy': 'Compaction did not run: {why} Nothing was sent; press Compact and continue again when ready.',
  // Toast: Claude Code skipped the compaction.
  'cmd.hop.compactSkipped': 'Claude Code skipped the compaction. Nothing was sent; press Compact and continue again.',
  // ---- The native drawer and settings rows (menu.tsx), drawn only where the host cannot draw pictures ----
  // Settings tab.
  'native.tab.newChat': 'New chat',
  // Settings tab.
  'native.tab.warm': 'Keep warm',
  // Settings tab.
  'native.tab.models': 'Models',
  // All saves tab: this project's saves.
  'native.scope.project': 'This project',
  // All saves tab: every project's saves.
  'native.scope.all': 'All projects',
  // Option: off.
  'native.off': 'Off',
  // Its hint.
  'native.bankMode.hint': 'or only remind me with the button',
  // Option: save, then compact the chat.
  'native.bankMode.autoCompact': 'Save, then compact',
  // Its hint.
  'native.autoBankAt.hint': 'counted to where Claude compacts the chat',
  // Option. {pct}: a percentage ("75%").
  'native.opt.full': '{pct} full',
  // Setting name: who writes a save from a short or cold chat.
  'native.saveModel.label': 'Short or cold saves',
  // Its hint.
  'native.saveModel.hint': 'who writes the save when the chat is not warm',
  // Hint of Keep warm while idle.
  'native.keepWarm.hint': 'one small request just before the chat cools',
  // Option: keep warm for one hour.
  'native.keepWarm.1h': 'For 1 hour',
  // Option: keep warm for three hours.
  'native.keepWarm.3h': 'For 3 hours',
  // Option: keep warm for eight hours.
  'native.keepWarm.8h': 'For 8 hours',
  // Option: keep warm for a day.
  'native.keepWarm.24h': 'For a day',
  // Option: keep warm with no end.
  'native.keepWarm.inf': 'Until I stop it',
  // Its hint.
  'native.appearance.hint': "Match follows Claude's light or dark mode. Dark or Light keep one look.",
  // Its hint.
  'native.motion.hint': 'reduced: the art stays still',
  // Option: full motion.
  'native.motion.on': 'Full',
  // Option: reduced motion.
  'native.motion.off': 'Reduced',
  // Read-only row: where saves go.
  'native.info.where': 'Where saves go',
  // Its value.
  'native.info.auto': 'Auto',
  // Its hint (folder names stay as they are).
  'native.info.whereHint': "this project's .claude/savepoints, or ~/.claude/savepoints",
  // Read-only row: the New chat button.
  'native.info.newChat': 'New chat button',
  // Its value.
  'native.info.whenAdvised': 'When advised',
  // Its hint.
  'native.info.withJudge': 'arrives with the judge',
  // Read-only row: a command of your own for the handoff.
  'native.info.ownCommand': 'Your own command',
  // Its value.
  'native.info.none': 'None',
  // Its hint.
  'native.info.ownCommandHint': 'savepoint writes the save itself',
  // Read-only row: who judges.
  'native.info.whoJudges': 'Who judges',
  // Its hint.
  'native.info.whoJudgesHint': 'Haiku or Jev with your key; arrives later',
  // Read-only row: effort per message.
  'native.info.effort': 'Effort per message',
  // Hint: not built yet.
  'native.info.later': 'arrives later',
  // Read-only row: a quicker model.
  'native.info.quicker': 'Quicker model',
  // Its hint.
  'native.info.quickerHint': 'experimental; arrives later',
  // Notes view: how many notes are kept. {n}: the count.
  'native.note.kept': { plural: 'n', one: '{n} kept note · every save keeps them word for word', other: '{n} kept notes · every save keeps them word for word' },
  // Note field placeholder.
  'native.note.placeholder': 'A note every save keeps word for word',
  // Note field button.
  'native.note.keep': 'Keep note',
  // Where there is no note field (the command stays as typed).
  'native.note.typeCommand': 'Type /save-note and your note.',
  // Button: close the notes view.
  'native.done': 'Done',
  // Drawer button: compact and continue.
  'native.act.compact': 'Compact and continue',
  // Drawer button: clear and continue.
  'native.act.clear': 'Clear and continue',
  // Saves card summary. {n}: saves in this project.
  'native.card.savesSummaryN': '{n} in this project · newest 5, then all',
  // Saves card summary before the list loads.
  'native.card.savesSummary': 'newest 5, then all',
  // Settings card summary. {mode}: remind or auto; {pct}: the save point; {warm}: the keep-warm length (one of the native.card.warm.* words).
  'native.card.settingsSummary': '{mode} at {pct} · keep warm {warm}',
  // In the Settings card summary, the keep-warm length: keep warm is off. Short is fine.
  'native.card.warm.off': 'off',
  // In the Settings card summary, the keep-warm length: 1 hour. Short is fine.
  'native.card.warm.1h': '1h',
  // In the Settings card summary, the keep-warm length: 3 hours. Short is fine.
  'native.card.warm.3h': '3h',
  // In the Settings card summary, the keep-warm length: 8 hours. Short is fine.
  'native.card.warm.8h': '8h',
  // In the Settings card summary, the keep-warm length: 1 day. Short is fine.
  'native.card.warm.24h': '24h',
  // In the Settings card summary, the keep-warm length: 2 days. Short is fine.
  'native.card.warm.2d': '2d',
  // In the Settings card summary, the keep-warm length: 3 days. Short is fine.
  'native.card.warm.3d': '3d',
  // In the Settings card summary, the keep-warm length: 1 week. Short is fine.
  'native.card.warm.1w': '1w',
  // In the Settings card summary, the keep-warm length: until stopped. Short is fine.
  'native.card.warm.inf': 'inf',
  // In that summary: only reminds.
  'native.card.remind': 'remind',
  // In that summary: saves on its own.
  'native.card.auto': 'auto',
  // Back button to the Saves view.
  'native.back.saves': '‹ Saves',
  // Back button.
  'native.back': '‹ Back',
  // All saves meta. {n}: count; {size}: total size.
  'native.savesMeta': { plural: 'n', one: '{n} saves · {size}', other: '{n} saves · {size}' },
  // All projects, empty.
  'native.saves.noneIndexed': 'No saves indexed yet: every save from now on is listed here.',
  // This project, empty.
  'native.saves.none': 'No saves yet in this project.',
  // Pager button.
  'native.newer': '‹ Newer',
  // Pager button.
  'native.older': 'Older ›',
  // Saves foot. {n}: saves in this project; {size}: their size.
  'native.saves.inProject': { plural: 'n', one: '{n} saves in this project · {size}', other: '{n} saves in this project · {size}' },
  // Button: cancel.
  'native.cancel': 'Cancel',
  // About row.
  'native.about.version': 'Version',
  // Hint.
  'native.about.noRelease': 'no public release yet',
  // Hint.
  'native.about.logHint': 'every save, new chat and keep-warm ping, on this computer',
  // Hint, armed.
  'native.about.opensManager': 'opens the plugin manager; your saves stay',
  // Hint.
  'native.about.asksTwice': 'asks twice',
  // Tag after a changed setting.
  'native.applied': 'Applied',
  // Settings view meta.
  'native.settings.meta': 'changes apply right away',
  // ---- Drawer toasts (menu.tsx) ----
  // Toast: a setting could not be stored. {name}: the setting's name.
  'native.toast.notSaved': 'savepoint could not save "{name}". Nothing changed.',
  // Toast: no file for the picked language. {tag}: the language code.
  'native.toast.noLanguage': 'savepoint has no language file for "{tag}". The language stays as it was.',
  // Toast: the saves folder could not be read.
  'native.toast.savesUnread': 'savepoint could not read the saves folder just now; the list is unchanged.',
  // Toast: no run log path.
  'native.toast.noRunLog': 'No run log yet: savepoint keeps it in your home folder, which it could not find.',
  // Toast: a file not in the lists.
  'native.toast.onlyListed': 'savepoint opens only saves shown in its lists.',
  // Toast: a folder that is not local.
  'native.toast.onlyLocal': 'savepoint opens only a local saves folder, not a network or web path.',
  // Toast: the Continue setting changed between presses.
  'native.toast.continueChanged': 'Continue here by changed since your first press. Press again to use the new setting.',
  // Toast: the settings pane did not open.
  'native.toast.noPane': 'savepoint could not open its settings pane here. Try /savepoint settings, or widen the window.',
  // ---- Settle replies (menu.tsx) ----
  // Reply: no save yet.
  'native.settle.noSave': 'No save to settle yet.',
  // Reply: not recorded because the save could not be read.
  'native.settle.failedUnreadable': 'savepoint could not record the answer: the save could not be read. Nothing changed.',
  // Reply: not recorded because the save could not be written.
  'native.settle.failedUnwritten': 'savepoint could not record the answer: the save could not be written. Nothing changed.',
  // Reply: recorded. {qid}: the question id (Q3); {answer}: the answer as written into
  // the save, which stays in English (for example "newer wins on this point"): keep it as is.
  'native.settle.recorded': 'Recorded on {qid}: {answer}',
} as const satisfies Record<string, EnEntry>
