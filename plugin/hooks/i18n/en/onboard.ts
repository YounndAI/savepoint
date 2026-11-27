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

// English strings for onboarding: the first-run welcome in the band and the
// seven setup steps in the settings dock. Every key has its own comment:
// where it shows and what its placeholders hold. Option names inside a
// setting (Remind me, Haiku, 30 min) come from the shared settings table
// (menu-scenes.ts, slice 2c), not from here.
import type { EnEntry } from '../en-types'

export const ONBOARD = {
  // ---- the welcome in the band ----
  // Under the savepoint name on the welcome: {version} is the version ("1.0.0").
  'onboard.welcome.version': 'Welcome · {version}',
  // The welcome's promise, one sentence: drawn in two balanced lines where
  // there is room, else wrapped (and cut only at the end) beside the buttons.
  'onboard.welcome.promise': 'Keep your chat through compaction.',
  // The sentence under the promise on the wide welcome.
  'onboard.welcome.lede': 'Saves before context fills, then brings the chat back for you.',
  // The welcome's primary button: opens the setup steps.
  'onboard.welcome.setup': 'Set it up',
  // The welcome's second button: applies the defaults and closes the welcome.
  'onboard.welcome.defaults': 'Use defaults',
  // Feature tile: savepoint writes the chat to a file.
  'onboard.feat.save.label': 'Saves the chat',
  // Feature tile hint, wide welcome.
  'onboard.feat.save.hint': 'To a Markdown file, before context fills.',
  // Feature tile hint, narrow welcome (one short line).
  'onboard.feat.save.narrow': 'Before context fills',
  // Feature tile: savepoint puts the save back into a chat.
  'onboard.feat.restore.label': 'Brings it back',
  // Feature tile hint, wide welcome.
  'onboard.feat.restore.hint': 'In a fresh chat or after a compaction.',
  // Feature tile hint, narrow welcome.
  'onboard.feat.restore.narrow': 'In a fresh chat',
  // Feature tile: keep warm.
  'onboard.feat.warm.label': 'Keeps chats warm',
  // Feature tile hint, wide welcome.
  'onboard.feat.warm.hint': 'Pings an idle chat so replies stay fast.',
  // Feature tile hint, narrow welcome.
  'onboard.feat.warm.narrow': 'Next reply stays fast',
  // Feature tile: the per-message model and effort savers.
  'onboard.feat.judge.label': 'Model and effort',
  // Feature tile hint, wide welcome.
  'onboard.feat.judge.hint': 'Easy messages get a quicker model.',
  // Feature tile hint, narrow welcome.
  'onboard.feat.judge.narrow': 'Optional, off by default',
  // A small pill on a feature or step that is optional.
  'onboard.pill.optional': 'Optional',
  // Feature tile: the session timeline.
  'onboard.feat.timeline.label': 'Session timeline',
  // Feature tile hint, wide welcome.
  'onboard.feat.timeline.hint': 'Every save in order; reopen any of them.',
  // Feature tile hint, narrow welcome.
  'onboard.feat.timeline.narrow': 'Reopen any save',
  // Feature tile: notes and decisions kept in the save.
  'onboard.feat.notes.label': 'Notes and decisions',
  // Feature tile hint, wide welcome.
  'onboard.feat.notes.hint': 'Notes word for word, decisions archived.',
  // Feature tile hint, narrow welcome.
  'onboard.feat.notes.narrow': 'Kept word for word',

  // ---- the setup dock: header, steps, footer ----
  // The setup dock's title.
  'onboard.title': 'Set up savepoint',
  // The header caption on a step: {n} is this step's number, {total} the step count (7).
  'onboard.stepOf': 'Step {n} of {total}',
  // The header caption on the Done page.
  'onboard.allSet': 'All set',
  // Step name in the stepper and the rail: the language.
  'onboard.step.language': 'Language',
  // Step name: where saves go.
  'onboard.step.where': 'Where',
  // Step name: when to save.
  'onboard.step.when': 'When',
  // Step name: which model writes the save.
  'onboard.step.who': 'Who writes',
  // Step name: keep warm.
  'onboard.step.warm': 'Keep warm',
  // Step name: the usage prompt.
  'onboard.step.usage': 'Usage',
  // Step name: the per-message savers.
  'onboard.step.per': 'Per message',
  // Rail group over the first two steps (shown in capitals).
  'onboard.rail.basics': 'Basics',
  // Rail group over the saving steps (shown in capitals).
  'onboard.rail.saving': 'Saving',
  // Rail group over the usage and per-message steps (shown in capitals).
  'onboard.rail.limits': 'Limits',
  // Rail group over the Done row (shown in capitals).
  'onboard.rail.finish': 'Finish',
  // The rail's last row, and the footer button on the Done page.
  'onboard.done': 'Done',
  // Footer button: applies the defaults (quiet, beside Back and Next).
  'onboard.footer.defaults': 'Use defaults',
  // Footer button on the last step: finishes setup.
  'onboard.footer.finish': 'Finish',
  // Footer button: the next step.
  'onboard.footer.next': 'Next',
  // Footer button: the step before.
  'onboard.footer.back': 'Back',

  // ---- step: language ----
  // The language step's title.
  'onboard.language.title': 'Language',
  // The language step's intro.
  'onboard.language.intro': "Pick the language savepoint speaks. Auto follows Claude Code's language setting, else English.",

  // ---- step: where ----
  // The where step's title.
  'onboard.where.title': 'Where saves go',
  // The where step's intro.
  'onboard.where.intro': 'Pick the folder savepoint writes to.',
  // Card title when the settings name a folder whose name cannot be read.
  'onboard.where.setFolder': 'Settings folder',
  // Card text for the folder set in the settings.
  'onboard.where.setDesc': 'The folder set in the settings. Saves go there.',
  // Pill on the settings folder card.
  'onboard.where.setPill': 'Settings',
  // Card title: saves go in this project.
  'onboard.where.project': 'This project',
  // Card text for This project.
  'onboard.where.projectDesc': 'Saves sit with the project they belong to.',
  // Pill on the default choice of a step.
  'onboard.pill.default': 'Default',
  // Card title: a folder of the user's own.
  'onboard.where.other': 'Another folder',
  // Card text for Another folder.
  'onboard.where.otherDesc': "Keep this chat's saves elsewhere, such as a notes vault.",
  // Caption over the folder in use (shown in capitals).
  'onboard.where.folder': 'Folder',
  // Button beside the folder: the prompt box takes a new path.
  'onboard.where.change': 'Change',
  // Beside the folder path: the folder is in this project.
  'onboard.where.inProject': 'in this project',
  // Beside the folder path: the folder is the user-wide one.
  'onboard.where.outside': 'outside a project',
  // Beside the folder path: this chat has its own folder.
  'onboard.where.chatOnly': 'this chat only',
  // Beside the folder path: a folder set by hand.
  'onboard.where.custom': 'custom folder',
  // Caption over the example save (shown in capitals).
  'onboard.where.example': 'What a save looks like',
  // The example save's title line; the headings under it stay English.
  'onboard.where.mockTitle': "# Your chat's title",
  // Beside the example save, first sentence.
  'onboard.where.plain': 'Plain Markdown you can read and edit in any editor.',
  // Beside the example save, second sentence.
  'onboard.where.readBack': 'savepoint reads it back when you continue in a fresh chat.',

  // ---- step: when ----
  // The when step's title.
  'onboard.when.title': 'When to save',
  // The when step's intro.
  'onboard.when.intro': 'Context fills as you work. savepoint acts at the save point, before Claude compacts the chat on its own.',
  // Card: the band reminds you.
  'onboard.when.remind': 'Remind me',
  // Card text for Remind me.
  'onboard.when.remindDesc': 'At your save point the band asks you to save; press Save now when it suits you.',
  // Card: savepoint saves on its own.
  'onboard.when.auto': 'Save for me',
  // Card text for Save for me.
  'onboard.when.autoDesc': 'Saves on its own at the save point.',
  // Card: save, then compact.
  'onboard.when.autoCompact': 'Save + compact',
  // Card text for Save + compact.
  'onboard.when.autoCompactDesc': 'Saves, then compacts and carries on from the save.',
  // Card: automatic saving off.
  'onboard.when.off': 'Off',
  // Card text for Off.
  'onboard.when.offDesc': 'Never reminds you and never saves on its own.',
  // Caption over the save point slider (shown in capitals).
  'onboard.savePoint.cap': 'Save point',
  // Under the save point caption.
  'onboard.savePoint.text': "How full the chat gets before savepoint acts, counted up to Claude's compact point.",
  // Beside a caption for a moment after a change took effect.
  'onboard.applied': 'Applied',

  // ---- step: who writes ----
  // The who step's title.
  'onboard.who.title': 'Who writes the save',
  // The who step's intro.
  'onboard.who.intro': 'A model reads the chat and writes the save.',
  // Setting: the model for quick saves.
  'onboard.who.quick': 'Quick saves',
  // Hint for Quick saves.
  'onboard.who.quickHint': 'Writes the save when the chat is short or has gone cold.',
  // Setting: the model for the compaction summary.
  'onboard.who.compact': 'Compaction',
  // Hint for Compaction.
  'onboard.who.compactHint': 'The summary Claude continues from after a compact.',
  // Note under the models, first sentence (Haiku and Sonnet are model names).
  'onboard.who.note': 'Haiku is quickest and Sonnet keeps more detail.',
  // Note under the models, second sentence ("Same as chat" is an option name).
  'onboard.who.noteSame': 'Same as chat uses the model you are chatting with.',

  // ---- step: keep warm ----
  // The keep warm step's title.
  'onboard.warm.title': 'Keep warm',
  // The keep warm step's intro.
  'onboard.warm.intro': 'An idle chat goes cold and the next reply is slower. savepoint keeps it warm for as long as you pick.',
  // Setting: how long keep warm runs; the options are times.
  'onboard.warm.for': 'Keep an idle chat warm for',
  // Hint for the keep warm setting.
  'onboard.warm.forHint': 'Each ping is one small request.',
  // Bold lead of the note on the keep warm step.
  'onboard.warm.why': 'Why it helps',
  // Text of that note.
  'onboard.warm.whyText': 'Claude keeps a recent chat warm for a short time. A tiny ping before it cools lets the next reply start fast.',
  // Setting: motion of the band's art.
  'onboard.warm.motion': 'Motion',
  // Hint for Motion.
  'onboard.warm.motionHint': "The band's art moves gently. Off keeps it still.",

  // ---- step: usage ----
  // The usage step's title.
  'onboard.usage.title': 'Usage prompt',
  // The usage step's intro.
  'onboard.usage.intro': 'Near your usage limit, the band can offer once to save the chat first.',
  // Card: offer to save near the limit.
  'onboard.usage.on': 'Offer to save',
  // Card text for Offer to save.
  'onboard.usage.onDesc': 'One prompt per usage window, then it stays out of the way.',
  // Card: never ask.
  'onboard.usage.off': 'Never ask',
  // Card text for Never ask.
  'onboard.usage.offDesc': 'No prompt. Save now in the band still works.',
  // Caption over the usage prompt preview (shown in capitals).
  'onboard.usage.preview': 'What it looks like',

  // ---- step: per message ----
  // The per-message step's title.
  'onboard.per.title': 'Per message',
  // The per-message step's intro.
  'onboard.per.intro': 'Two optional savers that act on each message you send. Both stay off until you turn them on.',
  // Setting: effort per message.
  'onboard.per.effort': 'Effort per message',
  // Hint for Effort per message.
  'onboard.per.effortHint': 'Auto lowers effort for simple messages.',
  // Setting: the quicker model.
  'onboard.per.route': 'Quicker model',
  // Hint for Quicker model.
  'onboard.per.routeHint': 'Sends simple messages in short chats to Haiku.',
  // Pill on Quicker model.
  'onboard.per.experimental': 'Experimental',
  // The line under the two settings.
  'onboard.per.later': 'You can change both later in Settings.',

  // ---- the Done page ----
  // The Done page's title.
  'onboard.ready.title': 'savepoint is ready',
  // The Done page's intro: {later} is onboard.ready.later.
  'onboard.ready.intro': '{later}',
  // The last sentence of the Done intro.
  'onboard.ready.later': 'Change any of this later in Settings.',
  // Done tile caption: the language (shown in capitals).
  'onboard.sum.language': 'Language',
  // Done tile caption: the save folder.
  'onboard.sum.folder': 'Saves go to',
  // Done tile caption: when to save.
  'onboard.sum.when': 'When to save',
  // Done tile caption: the quick save model.
  'onboard.sum.quick': 'Quick saves',
  // Done tile caption: the compaction model.
  'onboard.sum.compact': 'Compaction',
  // Done tile caption: keep warm.
  'onboard.sum.warm': 'Keep warm',
  // Done tile caption: the usage prompt.
  'onboard.sum.usage': 'Usage prompt',
  // Done tile caption: the per-message savers.
  'onboard.sum.per': 'Per message',
  // Done tile value: saving by hand.
  'onboard.sum.whenOff': 'Off · by hand',
  // Done tile value: {mode} is the save mode in short (onboard.sum.mode.*), {pct} the save point.
  'onboard.sum.whenAt': '{mode} at {pct}',
  // {mode} for Remind me, in the Done summary ("Remind at 75%").
  'onboard.sum.mode.remind': 'Reminds',
  // {mode} for Save for me ("Saves at 75%").
  'onboard.sum.mode.auto': 'Auto-saves',
  // {mode} for Save + compact ("Auto-saves + compacts at 75%").
  'onboard.sum.mode.autoCompact': 'Auto-saves + compacts',
  // Done tile value: {time} is the keep warm option, motion on.
  'onboard.sum.warmMotionOn': '{time} · motion on',
  // Done tile value: {time} is the keep warm option, motion off.
  'onboard.sum.warmMotionOff': '{time} · motion off',
  // Done tile value: a switch is off.
  'onboard.sum.off': 'Off',
  // Done tile value: the usage prompt is on.
  'onboard.sum.on': 'On',
  // Done tile value: effort auto and the quicker model on.
  'onboard.sum.perBoth': 'Effort auto · Haiku on',
  // Done tile value: effort auto only.
  'onboard.sum.perEffort': 'Effort auto',
  // Done tile value: the quicker model only.
  'onboard.sum.perHaiku': 'Haiku on',
} as const satisfies Record<string, EnEntry>
