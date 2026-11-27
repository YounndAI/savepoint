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

// English strings for messages a person reads outside the drawn views: toasts
// from saving, keep warm, folders, handoff and export, command replies
// (/can-compact, /save-settle, /save-export, /savepoint folder, handoff), the
// Judge test line and the Jev key refusals, and the Settle and Export words
// the drawer shows (choices, the example, part names). Every key has its own
// comment: where it shows and what its placeholders hold. Text sent to the
// model, the run log and the save file format stay English and are not here.
// Model names (Haiku, Sonnet, Jev) are product names and stay as they are.
import type { EnEntry } from '../en-types'

export const MESSAGES = {
  // ---- saving (save.ts) ----
  // Toast: a pressed Save waits because Claude is still answering.
  'msg.save.queued': 'Queued until Claude finishes this turn.',
  // Toast: Save pressed while another save is being written.
  'msg.save.running': 'A save is already running.',
  // Toast: a save started that a model writes from the conversation (slow).
  'msg.save.startCold': 'Saving from the conversation. About a minute.',
  // Toast: a save started for a short chat (fast).
  'msg.save.startShort': 'Saving. A few seconds.',
  // Toast: a save started from the warm chat.
  'msg.save.startFork': 'Saving. About half a minute.',
  // Toast: automatic saving paused after a compaction left the chat long.
  'msg.save.autoPaused': 'Auto-save paused: the chat is still long after compacting. It resumes once the chat is shorter.',
  // Toast: the save worked, but its draft file could not be emptied.
  'msg.save.draftNotEmptied': 'Saved, but the draft file could not be emptied. Delete it before the next save.',
  // Toast: the save worked, the compaction after it did not start.
  'msg.save.noAutoCompact': 'Saved. Auto-compact did not start: run /compact.',
  // Part of the save toast: who wrote the save (a model read the conversation).
  'msg.save.how.conversation': 'written from the conversation',
  // Part of the save toast: Haiku wrote the save.
  'msg.save.how.haiku': 'written by Haiku',
  // Part of the save toast: Sonnet wrote the save.
  'msg.save.how.sonnet': 'written by Sonnet',
  // Part of the save toast: Claude wrote the save in this chat.
  'msg.save.how.chat': 'written in this chat',
  // Toast after a save: {time} clock time, {n} lines in the save, {how} one of msg.save.how.*.
  'msg.save.toast': { plural: 'n', one: 'Saved at {time} · {n} line · {how}.', other: 'Saved at {time} · {n} lines · {how}.' },
  // The same toast when the save carried the earlier rules forward.
  'msg.save.toastCarried': { plural: 'n', one: 'Saved at {time} · {n} line · {how}. Rules carried forward.', other: 'Saved at {time} · {n} lines · {how}. Rules carried forward.' },

  // ---- /can-compact reply (save.ts canCompactText) ----
  // First line when nothing blocks a compaction.
  'msg.can.safe': 'Safe to compact.',
  // First line when something blocks: {list} the names of the blocking rows.
  'msg.can.notYet': 'Not yet: {list}.',
  // Row name: the save.
  'msg.can.row.save': 'save',
  // Mark at the start of a row that does not block. A short status word, at most 3 characters wide in English.
  'msg.can.mark.ok': 'ok',
  // Mark at the start of a row that blocks.
  'msg.can.mark.no': 'no',
  // Save row: a save is being written; {age} how long ago it started (45s, 12m).
  'msg.can.bank.pending': 'saving, started {age} ago',
  // Save row: a save is being written and there is unsaved work; "/save" is the command, keep it as is.
  'msg.can.bank.pendingUnsaved': 'saving, started {age} ago -> /save',
  // Save row: nothing has changed in this chat yet.
  'msg.can.bank.none': 'no changes yet',
  // Save row: saved; {age} how long ago (45s, 12m).
  'msg.can.bank.saved': 'saved {age} ago',
  // Save row: the last change is not saved; {age} how long ago; "/save" is the command, keep it as is.
  'msg.can.bank.unsaved': 'not saved: last change {age} ago -> /save',
  // Row name: Claude's turn.
  'msg.can.row.turn': 'turn',
  // Row name: the git repositories this session edited.
  'msg.can.row.repos': 'repos',
  // Row name: how full the chat is.
  'msg.can.row.context': 'context',
  // Row name: the save put back after compaction.
  'msg.can.row.reprime': 're-prime',
  // Turn row: Claude is not answering.
  'msg.can.idle': 'idle',
  // Turn row: Claude is still answering.
  'msg.can.running': 'still running',
  // Repos row: no repository was edited.
  'msg.can.noRepos': 'none edited',
  // Repos row: every edited repository is committed.
  'msg.can.clean': 'clean (repos this session edited)',
  // Repos row: one repo ({unchecked} is 1) could not be checked, of {n} edited (plural on {n}).
  'msg.can.unchecked.one': { plural: 'n', one: '{unchecked} of {n} edited repo could not be checked', other: '{unchecked} of {n} edited repos could not be checked' },
  // Repos row: {unchecked} repos (more than one) could not be checked, of {n} edited (plural on {n}).
  'msg.can.unchecked.many': { plural: 'n', one: '{unchecked} of {n} edited repo could not be checked', other: '{unchecked} of {n} edited repos could not be checked' },
  // Repos row, one edited repo that could not be checked and uncommitted work: {dirty}
  // counts files not committed (plural on {dirty}); {n} is 1.
  'msg.can.uncheckedDirty.oneRepo': { plural: 'dirty', one: '{unchecked} of {n} edited repo could not be checked; {dirty} not committed', other: '{unchecked} of {n} edited repo could not be checked; {dirty} not committed' },
  // Repos row, the same with several edited repos ({n} of them): {dirty} counts files
  // not committed (plural on {dirty}).
  'msg.can.uncheckedDirty.repos': { plural: 'dirty', one: '{unchecked} of {n} edited repos could not be checked; {dirty} not committed', other: '{unchecked} of {n} edited repos could not be checked; {dirty} not committed' },
  // Repos row: {dirty} counts files not committed (plural on {dirty}), in the one edited repo ({n} is 1).
  'msg.can.dirty.oneRepo': { plural: 'dirty', one: '{dirty} not committed in {n} edited repo', other: '{dirty} not committed in {n} edited repo' },
  // Repos row: {dirty} counts files not committed (plural on {dirty}), across {n} edited repos.
  'msg.can.dirty.repos': { plural: 'dirty', one: '{dirty} not committed in {n} edited repos', other: '{dirty} not committed in {n} edited repos' },
  // Context row: the share is not known.
  'msg.can.unknown': 'unknown',
  // Context row: {share} percent of the point where Claude compacts.
  'msg.can.share': '{share}% of the compact point',
  // Context row when the compact point is not known: {share} percent.
  'msg.can.shareBare': '{share}%',
  // Re-prime row: saving is off.
  'msg.can.off': 'off',
  // Re-prime row: {name} the save file name, put back after compaction.
  'msg.can.reprime': '{name} is injected after compaction',

  // ---- opening files and links (open.ts) ----
  // Toast: the browser did not start; the link was copied instead. {url} is the full link.
  'msg.open.browserFailed': 'Could not open the browser; link copied: {url}',
  // Toast: the file or folder did not open; its path was copied. {name} is the file or folder name.
  'msg.open.pathFailed': 'Could not open it; path copied: {name}',
  // ---- keep warm (warm.ts) ----
  // Toast: Keep warm pressed while Claude is answering.
  'msg.warm.waits': 'Keep warm waits for Claude to finish.',
  // Toast: Keep warm pressed after the chat went cold.
  'msg.warm.cooled': 'The chat has already gone cold; the next reply re-reads it.',
  // Toast: Keep warm worked.
  'msg.warm.kept': 'Kept warm: your next reply stays quick.',
  // Toast: the keep-warm check found the chat already cold and stopped.
  'msg.warm.lapsed': 'Keep warm: the chat had already gone cold; stopped until your next turn.',
  // Toast: the keep-warm check failed.
  'msg.warm.failed': 'Keep warm did not run.',

  // ---- folders (folders.ts) ----
  // Refusal: the folder typed is not a full local path.
  'msg.folder.needFull': 'Give a full local folder path, such as D:\\work\\saves.',
  // Refusal: the session id is not known yet.
  'msg.folder.noSession': 'savepoint does not know this session yet; try again after the first answer.',
  // Refusal: the folder could not be stored.
  'msg.folder.notStored': 'savepoint could not store the folder.',
  // Refusal: this chat has no project folder.
  'msg.folder.noProject': 'This chat is not in a project folder, so there is no project folder to set.',
  // Refusal: the folder failed its check.
  'msg.folder.failedCheck': 'The folder did not pass the check; nothing changed.',
  // Toast: a continued save keeps its own folder; {dir} the folder.
  'msg.folder.adopted': 'This session saves to {dir}, like the save it continues.',
  // Path problem: nothing typed.
  'msg.folder.p.empty': 'No folder given.',
  // Path problem: not a full path.
  'msg.folder.p.notFull': 'Not a full path: start with a drive or a slash, such as D:\\work\\saves.',
  // Path problem: not a local folder.
  'msg.folder.p.notLocal': 'Not a local folder: links, shares and ".." are refused.',
  // Path problem: a file name was typed.
  'msg.folder.p.isFile': 'This names a file; give the folder that holds the saves.',
  // Folder check line, a failed rule: {why} one of msg.folder.p.*.
  'msg.folder.c.fail': 'Fail: {why}',
  // Folder check line: the path is full and local.
  'msg.folder.c.fullPath': 'Pass: a full local path.',
  // Folder check line: the folder is a link.
  'msg.folder.c.isLink': 'Fail: the folder is a link; savepoint writes only to a real folder.',
  // Folder check line: the path is a file.
  'msg.folder.c.isFile': 'Fail: the path is a file, not a folder.',
  // Folder check line: the folder exists.
  'msg.folder.c.exists': 'Pass: the folder exists.',
  // Folder check line: neither the folder nor its parent exists.
  'msg.folder.c.noParent': 'Fail: neither the folder nor its parent exists.',
  // The same, naming the parent: {parent} its path.
  'msg.folder.c.noParentAt': 'Fail: neither the folder nor its parent ({parent}) exists.',
  // Folder check line: the parent is a link.
  'msg.folder.c.parentLink': 'Fail: the parent folder is a link.',
  // Folder check line: the folder is new; the first save makes it.
  'msg.folder.c.new': 'Pass: the folder does not exist yet; the first save creates it.',
  // Folder check line: {link} a folder above that is a link.
  'msg.folder.c.chainLink': 'Fail: {link} is a link; savepoint writes only below real folders.',
  // Folder check line: {repo} the git repository the folder is in.
  'msg.folder.c.inRepo': 'Warn: the folder is inside the git repo {repo}; savepoint adds a .gitignore there so saves are not committed by accident.',
  // Folder check line: what is not checked.
  'msg.folder.c.noWrite': 'Not checked: write access, which the first save shows.',
  // Row name in Where saves go: this session's own folder.
  'msg.folder.row.session': 'This session',
  // Row name: the folder set in the settings.
  'msg.folder.row.custom': 'Settings folder',
  // Row name: this project's folder.
  'msg.folder.row.project': 'This project',
  // Row name: this project's folder, set by hand.
  'msg.folder.row.projectCustom': 'This project (custom)',
  // Row name: the folder every project shares.
  'msg.folder.row.global': 'Global',

  // ---- handoff (handoff.ts) ----
  // Refusal: the save is not current.
  'msg.handoff.saveFirst': 'Save first: there are changes since the last save.',
  // Refusal: {name} the save file, gone.
  'msg.handoff.missing': 'The save file is missing: {name}.',
  // Refusal: {name} the save file, changed after the save.
  'msg.handoff.changed': '{name} changed after the save. Save again.',
  // Reply and toast: the resume line was copied.
  'msg.handoff.copied': 'Copied. Open a new chat and paste it: the new chat resumes from your save.',
  // Reply: the copy failed; {text} the line to paste.
  'msg.handoff.copyFailed': 'Copy failed. Paste this into a new chat: {text}',
  // Toast: the copy failed.
  'msg.handoff.copyFailedToast': 'Copy failed: the prompt is in /savepoint handoff.',
  // Reply to /savepoint handoff skills when none is installed.
  'msg.handoff.noSkills': 'No handoff skills found. savepoint\'s own save is the handoff.',
  // Heading of the list of handoff skills.
  'msg.handoff.skillsHead': 'Handoff skills you could pick (settings will store the choice; none runs on its own):',

  // ---- settle (settle.ts) ----
  // Choice name.
  'msg.settle.newer.label': 'Newer wins on this point',
  // What the choice does.
  'msg.settle.newer.effect': 'The newer holds here; the older holds everywhere else',
  // Hover tip.
  'msg.settle.newer.tip': 'Newer wins on this point: the older ruling still holds everywhere the two do not meet.',
  // Choice name.
  'msg.settle.older.label': 'Older wins',
  // What the choice does.
  'msg.settle.older.effect': 'The older holds, including on this point',
  // Hover tip.
  'msg.settle.older.tip': 'Older wins: the newer ruling gives way where the two meet.',
  // Choice name.
  'msg.settle.split.label': 'Both hold, split scope',
  // What the choice does.
  'msg.settle.split.effect': 'Each covers a different part; you name the split',
  // Hover tip.
  'msg.settle.split.tip': 'Both hold, split scope: each ruling keeps its own part, for example a friendly tone in welcome emails and a formal one everywhere else. You type the split in the prompt box.',
  // Choice name.
  'msg.settle.reword.label': 'New wording',
  // What the choice does.
  'msg.settle.reword.effect': 'One ruling in your words replaces both',
  // Hover tip.
  'msg.settle.reword.tip': 'New wording: you type one ruling in the prompt box; it replaces both.',
  // Why the recommended choice is recommended.
  'msg.settle.why': 'The newer ruling is your latest word on this point, and the older one still holds everywhere else.',
  // The made-up example: the question.
  'msg.settle.example.question': 'R2 and R1 overlap on the writing tone.',
  // The made-up example: the newer ruling.
  'msg.settle.example.newer': 'Use a friendly tone in the welcome email',
  // The made-up example: the older ruling.
  'msg.settle.example.older': 'Keep every email formal',
  // /save-settle reply: how to use it. The words after Q3 (newer wins on this point,
  // older wins, both hold, split scope:, new wording:) are typed command words: keep
  // them in English exactly as written. The command also accepts the translated choice
  // names (msg.settle.*.label), so you may add them in brackets, but do not replace them.
  'msg.settle.usage': 'Usage: /save-settle Q3 newer wins on this point (or: older wins; both hold, split scope: \u2026; new wording: \u2026)',
  // /save-settle reply: the words after the colon are missing.
  'msg.settle.needWords': 'Type your words after the colon, then press Enter.',
  // /save-settle reply: the answer does not start with a choice. The listed words are
  // typed command words: keep them in English exactly as written (the translated choice
  // names are accepted too).
  'msg.settle.badStart': 'Start the answer with one of: newer wins on this point; older wins; both hold, split scope: \u2026; new wording: \u2026',

  // ---- export (export.ts) ----
  // Part name.
  'msg.export.summary.label': 'Summary and goal',
  // Part hint: the save sections it holds.
  'msg.export.summary.hint': 'Now, Intent and State',
  // Hover tip.
  'msg.export.summary.tip': 'The Now line, what the work is for, and where it stands.',
  // Part name.
  'msg.export.next.label': 'Next steps',
  // Part hint.
  'msg.export.next.hint': 'What is left to do, in order',
  // Hover tip.
  'msg.export.next.tip': 'The steps still to do, in order.',
  // Part name.
  'msg.export.decisions.label': 'Decisions',
  // Part hint.
  'msg.export.decisions.hint': 'Rulings and what was dropped',
  // Hover tip.
  'msg.export.decisions.tip': 'The rulings word for word, and what was dropped.',
  // Part name.
  'msg.export.notes.label': 'Notes',
  // Part hint.
  'msg.export.notes.hint': 'Your own notes in the save',
  // Hover tip.
  'msg.export.notes.tip': 'The notes you kept with /save-note.',
  // Part name.
  'msg.export.facts.label': 'Facts',
  // Part hint.
  'msg.export.facts.hint': 'Folders, files, branch',
  // Hover tip.
  'msg.export.facts.tip': 'Private: the working folder, changed files, branch and tests. Off at the start.',
  // Part name.
  'msg.export.where.label': 'Where',
  // Part hint.
  'msg.export.where.hint': 'Paths and links table',
  // Hover tip.
  'msg.export.where.tip': 'Private: the table of paths and links. Off at the start.',
  // Hover tip of the hide switch.
  'msg.export.hideTip': 'Replaces folder paths, your user name and email addresses with [hidden] in what you send.',
  // Summary under the checklist: {n} parts picked, {pages} msg.export.pages, {privacy} one msg.export.priv.*.
  'msg.export.summaryLine': { plural: 'n', one: '{n} part, {pages}. {privacy}', other: '{n} parts, {pages}. {privacy}' },
  // Length of the export: {n} pages.
  'msg.export.pages': { plural: 'n', one: 'about {n} page', other: 'about {n} pages' },
  // Privacy: private parts in, hidden.
  'msg.export.priv.hidden': 'Private parts in, paths and names hidden.',
  // Privacy: private parts in, shown.
  'msg.export.priv.included': 'Private parts included.',
  // Privacy: no private part.
  'msg.export.priv.none': 'Nothing private included.',
  // /save-export reply: no save yet.
  'msg.export.noSave': 'No save to export yet.',
  // /save-export reply: the name is not a .md or .txt file.
  'msg.export.badName': 'Name a .md or .txt file, for example /save-export C:/Users/me/Desktop/trip.md',
  // /save-export reply: the name is the save itself.
  'msg.export.isSave': 'That is the save itself. Pick another file name.',
  // /save-export reply: {path} exists; the same command again replaces it.
  'msg.export.exists': '{path} already exists. Run the same command again within 20 seconds to replace it.',
  // /save-export reply: {path} could not be written; {why} the system's reason.
  'msg.export.failed': 'savepoint could not write {path}: {why}',
  // /save-export reply: {path} replaced.
  'msg.export.replaced': 'Replaced {path}',
  // /save-export reply: {path} written.
  'msg.export.saved': 'Saved the export to {path}',

  // Judge test: Jev answered; {effort} its pick (a msg.judge.level.* word), {ms} milliseconds (a formatted number).
  'msg.judge.jevWorks': 'Jev works: it picked {effort} in {ms} ms.',
  // Judge test: Haiku answered; {effort} its pick.
  'msg.judge.haikuWorks': 'Haiku works: it picked {effort}.',
  // In the Judge test result, the effort level the judge picked: low.
  'msg.judge.level.low': 'low',
  // The same: medium.
  'msg.judge.level.medium': 'medium',
  // The same: high.
  'msg.judge.level.high': 'high',
  // Judge test: Haiku gave nothing usable.
  'msg.judge.haikuFailed': 'Haiku gave no usable answer.',
  // Judge test: no TypeSafe key was found; where to add one.
  'msg.jev.noKey': 'No TypeSafe key set (the Jev key setting: /plugin configure savepoint@savepoint)',
  // Judge test line when the Jev test failed. Each is one whole sentence; Haiku
  // (the fallback model) picks the effort until Jev answers.
  // Jev did not answer in time.
  'msg.judge.jevFailed.timeout': 'Jev did not answer in time. Haiku decides meanwhile.',
  // Jev could not be reached.
  'msg.judge.jevFailed.unreachable': 'Jev could not be reached. Haiku decides meanwhile.',
  // No key was found when the test ran.
  'msg.judge.jevFailed.noKey': 'No TypeSafe key set (the Jev key setting: /plugin configure savepoint@savepoint). Haiku decides meanwhile.',
  // Jev was unsure.
  'msg.judge.jevFailed.unsure': 'Jev was unsure. Haiku decides meanwhile.',
  // Jev's answer was not usable.
  'msg.judge.jevFailed.unusable': 'Jev gave no usable answer. Haiku decides meanwhile.',
  // The key was refused; {status} is the HTTP status (401 or 403).
  'msg.judge.jevFailed.rejected': 'Jev rejected the key ({status}). Haiku decides meanwhile.',
  // The account refused the request; {status} is the HTTP status (402). No money words.
  'msg.judge.jevFailed.account': 'Jev refused the request: check your TypeSafe account ({status}). Haiku decides meanwhile.',
  // Too many requests; {status} is the HTTP status (429).
  'msg.judge.jevFailed.rateLimited': 'Jev is rate limited ({status}). Haiku decides meanwhile.',
  // Any other HTTP failure; {status} is the HTTP status.
  'msg.judge.jevFailed.other': 'Jev failed ({status}). Haiku decides meanwhile.',
} as const satisfies Record<string, EnEntry>
