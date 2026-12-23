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

// English strings for the settings dock (pane-scenes.ts, pane.tsx): page
// names, settings, hints, cards, tooltips and the dock's toasts. Every key has
// its own comment: where it shows and what its placeholders hold. Option
// names inside a setting (Remind me, Haiku, 30 min) come from the shared
// settings table (menu-scenes.ts, slice 2c), not from here. Doctor
// diagnostics and run-log lines stay English; Doctor row titles and fixes
// come from doctor.ts.
import type { EnEntry } from '../en-types'

export const SETTINGS = {
  // ---- shared parts ----
  // The toast after a setting changed: {what} names the change ("Save point 80%").
  'settings.toast.applied': 'Applied · {what}',
  // The toast's button (and a row's link) that puts the last setting back.
  'settings.undo': 'Undo',
  // Beside a setting's name for a moment after it changed.
  'settings.applied': 'Applied',
  // The word beside an On/Off switch, and an On/Off option.
  'settings.on': 'On',
  // The word beside an On/Off switch when off, and an On/Off option.
  'settings.off': 'Off',
  // Pill on an experimental setting.
  'settings.experimental': 'Experimental',
  // Button: cancels an action that asks twice.
  'settings.cancel': 'Cancel',

  // ---- page names (ids stay English: Saving, Continue, History, Cost, Judge, Look, About) ----
  // Page: saving settings.
  'settings.tab.saving': 'Saving',
  // Page: continue from a save.
  'settings.tab.continue': 'Continue',
  // Page: this session's history and every save.
  'settings.tab.history': 'History',
  // Page: background requests (id Cost).
  'settings.tab.requests': 'Requests',
  // Page: the per-message judge.
  'settings.tab.judge': 'Judge',
  // Page: theme, language and the band.
  'settings.tab.look': 'Look',
  // Page: about savepoint.
  'settings.tab.about': 'About',
  // Rail and strip group over Saving, Continue and History (shown in capitals).
  'settings.group.work': 'Work',
  // Rail and strip group over Requests and Judge (shown in capitals).
  'settings.group.activity': 'Activity',

  // ---- header ----
  // Under the title: {author} is the author's name, drawn underlined as a link.
  'settings.by': 'by {author}',
  // The master switch's word while automatic saving is on.
  'settings.master.on': 'Automatic saving',
  // The master switch's word while automatic saving is paused.
  'settings.master.off': 'Paused',
  // The strip under the header while paused.
  'settings.master.pausedLead': 'Paused · Save now and keep warm still work.',
  // Button in that strip: turns automatic saving back on.
  'settings.master.turnOn': 'Turn on',

  // ---- long hints (what each setting does) ----
  // Hint for When to save; names its three options.
  'settings.hint.bankMode': 'Remind me shows a Save now button at your save point. Save for me saves on its own past the save point, once you are idle. Save + compact also compacts the chat after the save, when Claude allows it.',
  // Hint for Save point.
  'settings.hint.autoBankAt': 'How full the chat may get before savepoint saves or reminds you, counted up to the point where Claude would compact it.',
  // Hint for Save as you go: the three moments it saves at.
  'settings.hint.saveAhead': 'Also saves when you pause: after 10 edits or messages, after two hours, or before the chat goes cold.',
  // Hint for Quick saves (Sonnet and Haiku are model names).
  'settings.hint.saveModel': 'When the chat is short or has gone cold, a small model writes the save from the chat record instead of the chat itself. Sonnet is thorough; Haiku is quicker.',
  // Hint for Keep warm while idle.
  'settings.hint.keepWarm': 'While you are away, one tiny request just before the chat cools keeps your next reply fast.',
  // Hint for Compaction model ("Same as chat" is an option name).
  'settings.hint.compactModel': "When Claude compacts the chat, this model writes the summary. Same as chat keeps Claude Code's own behaviour.",
  // Hint for Start from the save; the quoted line is the localized continue line.
  'settings.hint.hopContinue': 'On its own sends "Continue from my save." for you, once, so work picks up at once. Wait for me leaves it in the prompt box to send yourself. New session always waits for your Enter: a new session starts with its first message.',
  // Hint for Usage prompt.
  'settings.hint.usagePrompt': 'Offer to save when you are close to your usage limit.',
  // Hint for Motion.
  'settings.hint.motion': "The band's art and the spinner move while this is on. Off keeps everything still.",
  // Hint for Second line.
  'settings.hint.bandDetail': 'The dim line under the state: the age of the last save and how full the chat is.',
  // Hint for Ready to compact.
  'settings.hint.bandVerdict': 'Whether compacting is safe right now, shown as a short word on the band.',
  // Hint for Not committed count.
  'settings.hint.bandUncommitted': 'Files not committed in the repos this chat edited.',
  // Hint for Background art.
  'settings.hint.bandArt': "The picture behind the band, drawn in the state's colour.",
  // Hint for Theme ("Match Claude Code", "Light", "Dark" are its options).
  'settings.hint.appearance': "Match Claude Code follows the app's light or dark Appearance. Light or Dark keep one look.",
  // Hint for Language.
  'settings.hint.language': "Auto follows Claude Code's language setting, else English. Pick one to keep savepoint in it.",

  // ---- language ----
  // The Language setting's name.
  'settings.lang.label': 'Language',
  // The Language setting's short hint (the Undo toast and menus).
  'settings.lang.hint': 'the language savepoint speaks',
  // A picked language with no file loaded: {tag} is the tag as typed.
  'settings.lang.noFile': '{tag} (no file)',

  // ---- Saving page ----
  // Saving page title.
  'settings.saving.title': 'Saving',
  // Saving page intro.
  'settings.saving.intro': 'savepoint writes a save file of the chat before it fills, so nothing is lost when Claude compacts or you start fresh.',
  // Saving status line: {last} is .lastAt or .noneYet, {quick} is .quickBy.
  'settings.saving.status': '{last} · {quick}',
  // In the Saving status: {when} is a clock time today, else a date.
  'settings.saving.lastAt': 'Last save {when}',
  // In the Saving status: {model} is the quick save model's option name.
  'settings.saving.quickBy': '{model} writes quick saves',
  // The Saving echo pill when saving is by hand.
  'settings.saving.byHand': 'Off · by hand',
  // Tile caption: the last save.
  'settings.saving.last': 'Last save',
  // The last save tile's value when none exists.
  'settings.saving.lastNone': 'None yet',
  // The last save tile's text: {name} is the save's file name.
  'settings.saving.lastNamed': '{name} in the folder in use. Open it from Saves.',
  // The last save tile's text when the name is not known.
  'settings.saving.lastOpen': 'Open it from Saves.',
  // The last save tile's text when there is no save.
  'settings.saving.lastFirst': 'Save now in the band menu makes the first one.',
  // Tile caption: how full this chat is.
  'settings.saving.chat': 'This chat',
  // This chat's value with no reading (drawn large).
  'settings.saving.noReading': 'No reading yet',
  // How far to Claude's compact point: {pct} is drawn large, the rest small.
  'settings.saving.ofWay': '{pct} of the way to compact',
  // Under the fill bar: {pct} is the save point.
  'settings.saving.vizPoint': 'save point {pct}',
  // The fill bar's right end: Claude's compact point.
  'settings.saving.vizCompact': 'compact',
  // Setting: when to save.
  'settings.saving.when': 'When to save',
  // Setting: the save point.
  'settings.saving.point': 'Save point',
  // Setting: saving before the save point too, a switch.
  'settings.saving.ahead': 'Save as you go',
  // Setting: the quick save model.
  'settings.saving.quick': 'Quick saves',
  // Setting: where saves go.
  'settings.saving.where': 'Where saves go',
  // Hint for Where saves go.
  'settings.saving.whereHint': "Plain Markdown on this computer. By default in this project's .claude/savepoints folder (or ~/.claude/savepoints outside a project).",
  // Button: opens the saves folder.
  'settings.openFolder': 'Open folder',
  // Card: the usage prompt switch.
  'settings.usage.title': 'Usage prompt',
  // The usage card's hint.
  'settings.usage.hint': 'Near your usage limit, the band offers once to save the chat.',
  // Caption over the preview while on (shown in capitals).
  'settings.usage.inBand': 'In the band',
  // Caption over the preview while off (shown in capitals).
  'settings.usage.never': 'Off: never shown',

  // ---- Requests page (id Cost) ----
  // Requests page title.
  'settings.cost.title': 'Requests',
  // Requests page intro.
  'settings.cost.intro': 'What savepoint does in the background: keeps an idle chat warm and picks the model for the compaction summary.',
  // Requests page status line.
  'settings.cost.status': 'Counts from the run log',
  // Section caption.
  'settings.cost.warm': 'Warm chat',
  // Section caption text.
  'settings.cost.warmText': 'How long the next reply starts fast, and what keeps it warm while you are away.',
  // Setting: keep warm while idle.
  'settings.cost.keepWarm': 'Keep warm while idle',
  // Tile caption: keep-warm requests counted today.
  'settings.cost.pings': 'Keep-warm requests',
  // Keep-warm requests today: {value} is the count, drawn large, the rest small.
  'settings.cost.today': '{value} today',
  // Under the count while keep warm is off.
  'settings.cost.pingsOff': 'Off now. Each request it makes is one row in the Run log.',
  // Under the count while keep warm is on.
  'settings.cost.pingsOn': 'Each request is one row in the Run log.',
  // Under the count once keep warm read the cache today, in place of the two lines above: {tokens} the largest chat size a request kept warm (480k, 1.2M).
  'settings.cost.pingsKept': 'Kept a chat of up to {tokens} tokens warm.',
  // Under the hour bars, left.
  'settings.cost.last12': 'last 12 h',
  // Under the hour bars, right; also the tick on the warm timeline.
  'settings.now': 'now',
  // Section caption.
  'settings.cost.summaries': 'Summaries',
  // Section caption text.
  'settings.cost.summariesText': 'Which model writes the summary when Claude compacts the chat.',
  // Setting: the compaction model.
  'settings.cost.compactModel': 'Compaction model',

  // ---- the warm clock ----
  // Tile caption (shown in capitals).
  'settings.clock.title': 'Warm clock',
  // Badge: the chat stays warm one hour.
  'settings.clock.life1h': '1 h warm',
  // Badge: {n} minutes warm.
  'settings.clock.lifeMin': { plural: 'n', one: '{n} min warm', other: '{n} min warm' },
  // Under the ring with no reply yet.
  'settings.clock.noReply': 'no reply',
  // Under the minutes in the ring; n is the number in the ring (not repeated here).
  'settings.clock.minLeft': { plural: 'n', one: 'min left', other: 'min left' },
  // The state word: unknown.
  'settings.clock.unknown': 'Unknown',
  // The state word: warm.
  'settings.clock.warm': 'Warm',
  // The state word: cooling.
  'settings.clock.cooling': 'Cooling',
  // The state word: cold.
  'settings.clock.cold': 'Cold',
  // Beside Unknown.
  'settings.clock.thisChat': 'this chat',
  // Beside Cold.
  'settings.clock.cooled': 'the chat has cooled',
  // Beside Cold, where room is short.
  'settings.clock.cooledShort': 'cooled',
  // Beside Warm or Cooling: {time} is a clock time.
  'settings.clock.coolsAt': 'cools at {time}',
  // Timeline left end after a keep-warm ping: {time} is a clock time.
  'settings.clock.keptWarm': 'kept warm {time}',
  // Timeline left end: {time} is a clock time.
  'settings.clock.lastReply': 'last reply {time}',
  // Timeline right end: {time} is a clock time.
  'settings.clock.cools': 'cools {time}',
  // With no reply yet, in place of the buttons.
  'settings.clock.nothing': 'Nothing to show yet.',
  // Pill beside Save now while keep warm is on (its length is the setting below).
  'settings.clock.keptOn': 'Kept warm',
  // Pill while a keep-warm request runs.
  'settings.clock.warming': 'Warming now',
  // Button: one keep-warm request now.
  'settings.clock.warmNow': 'Keep warm now',
  // Button: save now.
  'settings.clock.saveNow': 'Save now',
  // The clock's text with no reply yet.
  'settings.clock.sub.none': "The clock starts with Claude's first reply.",
  // The clock's text when cold: {model} is Haiku or Sonnet.
  'settings.clock.sub.cold': 'The next reply re-reads the whole chat, and a save now is written by {model} from the conversation.',
  // The clock's text when cooling and a save can read the warm chat.
  'settings.clock.sub.cooling.fork': 'The chat cools soon. One small request now keeps it warm; a save now reads it too, which is quicker.',
  // The clock's text when cooling and the chat is short: {model} is Haiku or Sonnet.
  'settings.clock.sub.cooling.short': 'The chat cools soon. One small request now keeps it warm; the chat is short, so a save now is written by {model} from the conversation.',
  // The clock's text when cooling, a model writes the save: {model} is Haiku or Sonnet.
  'settings.clock.sub.cooling.model': 'The chat cools soon. One small request now keeps it warm; a save now is written by {model} from the conversation.',
  // The clock's text when warm and a save can read the warm chat.
  'settings.clock.sub.warm.fork': 'The next reply starts from the warm chat, and a save now reads it too, which is quicker.',
  // The clock's text when warm and the chat is short: {model} is Haiku or Sonnet.
  'settings.clock.sub.warm.short': 'The next reply starts from the warm, short chat, so a save now is written by {model} from the chat.',
  // The clock's text when warm, a model writes the save: {model} is Haiku or Sonnet.
  'settings.clock.sub.warm.model': 'The next reply starts from the warm chat, and a save now is written by {model} from the chat.',

  // The link while there is no key.
  'settings.jev.get': 'Get a key at typesafe.ai',
  // The chip with no key.
  'settings.jev.none': 'No key',
  // The chip when the Jev key option is set.
  'settings.jev.stored': 'Key set',
  // Under a set key.
  'settings.jev.env': 'Kept in secure storage.',
  // Button: opens savepoint's settings, where the key is set.
  'settings.jev.configure': 'Open setting',

  // ---- Judge page ----
  // Judge page title.
  'settings.judge.title': 'Judge',
  // Judge page intro.
  'settings.judge.intro': 'When Effort per message or Model routing is on, the judge reads each message you send. Turn on what it may decide for you.',
  // Row: effort per message.
  'settings.judge.effort': 'Effort per message',
  // Effort row text when Haiku judges.
  'settings.judge.effortTextHaiku': 'Haiku picks low, medium or high effort for each message. It works only on Opus 5.5 and Sonnet 5.5, and while on it replaces your own effort setting.',
  // Effort row text when Jev judges.
  'settings.judge.effortTextJev': 'Jev picks low, medium or high effort for each message. It works only on Opus 5.5 and Sonnet 5.5, and while on it replaces your own effort setting.',
  // Row: model routing.
  'settings.judge.route': 'Model routing',
  // Routing row text.
  'settings.judge.routeText': 'A message judged simple is answered by the Haiku model, whoever judges, and Haiku reads the whole chat to answer. This happens only early in a chat, while it is short, and never once it grows long. If Haiku is refused, your model answers.',
  // Under the Jev choice.
  'settings.judge.jevFallback': 'If Jev is unsure, slow or refused, Haiku decides.',
  // Card: who judges.
  'settings.judge.who': 'Who judges',
  // Choice: Haiku.
  'settings.judge.haiku': 'Haiku',
  // Text under Haiku.
  'settings.judge.haikuText': 'Uses your Claude login.',
  // Choice: Jev, a TypeSafe service.
  'settings.judge.jev': 'Jev (TypeSafe)',
  // Text under Jev.
  'settings.judge.jevText': 'Quicker. Uses your own TypeSafe key and sends your message text to TypeSafe.',
  // Count under the effort row: {low}, {medium}, {high} are counts.
  'settings.judge.effortCount': 'Picked low {low} · medium {medium} · high {high}',
  // Count under the routing row.
  'settings.judge.routeCount': { plural: 'n', one: '{n} message answered by Haiku', other: '{n} messages answered by Haiku' },
  // The card's foot: messages judged this session.
  'settings.judge.total': { plural: 'n', zero: 'No messages judged yet in this session.', one: '{n} message judged in this session.', other: '{n} messages judged in this session.' },
  // Button: opens the run log.
  'settings.runLog.open': 'Open run log',

  // ---- Continue page ----
  // Continue page title.
  'settings.cont.title': 'Continue',
  // Continue page intro.
  'settings.cont.intro': 'Two ways to carry on from your last save, both in the menu above the prompt. Save first if you have new edits.',
  // Info tile caption (shown in capitals).
  'settings.cont.inMenu': 'In the menu',
  // Info tile title: the menu item.
  'settings.cont.clear': 'Clear and continue',
  // Info tile text.
  'settings.cont.clearText': 'Empties this chat and picks up here from your save. Compact and continue keeps the session instead (set below).',
  // Info tile title: the menu item.
  'settings.cont.new': 'New session',
  // Info tile text.
  'settings.cont.newText': 'Opens a new session for this project with its first message filled in. Confirm the folder, press Enter, and it starts from your save.',
  // Choice card: continue here by.
  'settings.cont.by': 'Continue here by',
  // Its hint.
  'settings.cont.byHint': 'Clearing the chat, or compacting it and keeping the session.',
  // Choice: clearing.
  'settings.cont.clearing': 'Clearing',
  // Its text.
  'settings.cont.clearingText': 'Empties this chat and starts it from your save: a fresh start, and the context is only your save. Refuses while subagents are still working; background shells are not visible to savepoint.',
  // Choice: compacting.
  'settings.cont.compacting': 'Compacting',
  // Its text.
  'settings.cont.compactingText': 'Keeps this session (Remote Control, background agents, a model set mid-chat) with the summary Claude writes, the last 10 messages and your save.',
  // Choice card: start from the save.
  'settings.cont.send': 'Start from the save',
  // Its hint.
  'settings.cont.sendHint': 'Whether Clear or Compact and continue sends the first line itself.',
  // Choice: sends the first line.
  'settings.cont.auto': 'On its own',
  // Its text; the quoted line is the localized continue line.
  'settings.cont.autoText': 'Sends "Continue from my save." for you, once, so work picks up at once.',
  // Choice: waits.
  'settings.cont.wait': 'Wait for me',
  // Its text.
  'settings.cont.waitText': 'Leaves it in the prompt box to send yourself.',
  // Section caption.
  'settings.cont.soon': 'Coming soon',
  // Section text.
  'settings.cont.soonText': 'Not built yet. Shown so you know what is planned.',
  // Planned setting.
  'settings.cont.band': 'Continue on the band',
  // Its hint.
  'settings.cont.bandHint': 'A button on the band when the judge advises a fresh start, or always if you prefer.',
  // Its value.
  'settings.cont.whenAdvised': 'When advised',
  // Planned setting.
  'settings.cont.own': 'Your own command',
  // Its hint.
  'settings.cont.ownHint': "Runs your own handoff command instead of savepoint's save. Nothing runs on its own.",
  // Its value.
  'settings.cont.none': 'None',

  // ---- Look page ----
  // Look page title.
  'settings.look.title': 'Look',
  // Look page intro.
  'settings.look.intro': 'Theme and language first, then the band: its art, motion and what each line shows.',
  // Look echo: {theme} is the theme option, {lang} the language name.
  'settings.look.echo': '{theme} · {lang}',
  // Setting: theme.
  'settings.look.theme': 'Theme',
  // Theme option: follow Claude Code.
  'settings.look.match': 'Match Claude Code',
  // Theme option.
  'settings.look.light': 'Light',
  // Theme option.
  'settings.look.dark': 'Dark',
  // Setting: motion.
  'settings.look.motion': 'Motion',
  // Setting: background art.
  'settings.look.art': 'Background art',
  // Section caption.
  'settings.look.band': 'Band',
  // Section text.
  'settings.look.bandText': 'What the band above the prompt shows. Each part can show always, only when it matters, or not at all.',
  // Caption over the band preview (shown in capitals).
  'settings.look.preview': 'Preview',
  // Beside the caption.
  'settings.look.follows': 'follows the settings below',
  // The preview's state word.
  'settings.look.saved': 'Saved',
  // The preview's line 1.
  'settings.look.nothingNew': 'Nothing new since.',
  // The preview's line 2.
  'settings.look.detail': '12 min ago · 42% of compact',
  // The preview's line 2 with the verdict shown.
  'settings.look.detailVerdict': '12 min ago · 42% of compact · ready to compact',
  // The preview's badge.
  'settings.look.badge': '3 not committed',
  // Setting: the second line.
  'settings.look.second': 'Second line',
  // Setting: the ready-to-compact word.
  'settings.look.verdict': 'Ready to compact',
  // Setting: the not-committed count.
  'settings.look.uncommitted': 'Not committed count',

  // ---- Lyt page (a YounndAI tool that pairs with savepoint; brand names, commands and URLs stay literal) ----
  // Lyt hero heading, drawn with {rest} in Lyt's green: {rest} is settings.lyt.headRest.
  'settings.lyt.head': 'Stop re-explaining yourself {rest}',
  // The green end of the Lyt hero heading.
  'settings.lyt.headRest': 'to every new chat.',
  // Lyt hero line under the heading: why Lyt matters to someone who keeps saves.
  'settings.lyt.body': 'Your saves are already Markdown notes. Lyt lets your agents find them again, in any chat.',
  // Lyt hero pill (opens the install part of linkyourthink.com); also the install card's eyebrow.
  'settings.lyt.get': 'Get Lyt',
  // Lyt hero outline pill: opens linkyourthink.com/how-it-works.
  'settings.lyt.how': 'How Lyt works',
  // Eyebrow over the latest save's frontmatter, shown as a Lyt note.
  'settings.lyt.noteEyebrow': 'Your latest save, as a Lyt note',
  // The note's title when there is no save yet.
  'settings.lyt.noteNone': 'Your first save',
  // Under the note: what the mesh-visibility field means.
  'settings.lyt.noteLocal': '"local" keeps it on this machine until you share it.',
  // Eyebrow of the Lyt model section.
  'settings.lyt.whatEyebrow': 'What Lyt is',
  // Heading of the Lyt model section.
  'settings.lyt.whatTitle': 'Your knowledge, in files you own',
  // Lyt term: a vault (card title).
  'settings.lyt.vault': 'Vault',
  // What a vault is.
  'settings.lyt.vaultLine': 'A folder of Markdown files with a name of its own, usually one per subject: work notes, research, a team handbook.',
  // Lyt term: a mesh (card title).
  'settings.lyt.mesh': 'Mesh',
  // What a mesh is.
  'settings.lyt.meshLine': 'Named groups of vaults, and how they connect.',
  // Lyt term: a pod (card title).
  'settings.lyt.pod': 'Pod',
  // What a pod is.
  'settings.lyt.podLine': 'Everything this machine can reach: your own vaults, the ones shared with you and the ones you follow, searched as one.',
  // Eyebrow of the use-case section; also the link chip to linkyourthink.com/use-cases.
  'settings.lyt.useEyebrow': 'Use cases',
  // Heading of the use-case section.
  'settings.lyt.useTitle': 'What people build on Lyt',
  // Use case card title (the card opens its page).
  'settings.lyt.uc.brief': 'Brief your agent',
  // Use case line.
  'settings.lyt.uc.briefLine': 'Your notes stay Markdown in a vault; your agent searches the reachable pod instead of starting blind.',
  // Use case card title.
  'settings.lyt.uc.decision': 'Decision log',
  // Use case line.
  'settings.lyt.uc.decisionLine': 'A captured decision is one Markdown file an agent can quote back with its path, not paraphrase from memory.',
  // Use case card title.
  'settings.lyt.uc.research': 'Revisit research',
  // Use case line.
  'settings.lyt.uc.researchLine': 'Ranked search brings an old conclusion back with its wording, its date, and the file it lives in.',
  // Use case card title.
  'settings.lyt.uc.adopt': 'Adopt what you have',
  // Use case line.
  'settings.lyt.uc.adoptLine': 'Adopting an existing Obsidian vault or plain folder is additive: files, folder names, and links stay as they were.',
  // Use case card title.
  'settings.lyt.uc.rebuild': 'Rebuild a machine',
  // Use case line.
  'settings.lyt.uc.rebuildLine': 'Vaults are Git repositories, so a new machine rebuilds from them and indexes locally.',
  // Under the install command: what it needs.
  'settings.lyt.getFoot': 'Node.js 20.9 or later. No quotas, ever.',
  // Button: copies a command.
  'settings.lyt.copy': 'Copy',
  // Eyebrow of the ask-your-agent card.
  'settings.lyt.askEyebrow': 'Ask your agent',
  // Chip beside it: the prompt asks the agent for nothing that needs a yes.
  'settings.lyt.askChip': 'Nothing to confirm',
  // The prompt to paste, paragraph 1.
  'settings.lyt.ask1': 'Set up Lyt on this machine. Lyt is the npm package @younndai/lyt, already installed globally.',
  // The prompt, paragraph 2: {cmd} is the command, kept literal.
  'settings.lyt.ask2': 'Run: {cmd}',
  // The prompt, paragraph 3.
  'settings.lyt.ask3': 'Then tell me what it changed or created, and say so if it made no changes. Do not create, publish, push, or sync any Git repository. If Lyt says it needs remote access, stop and ask me first.',
  // Button: copies the whole prompt.
  'settings.lyt.copyPrompt': 'Copy prompt',
  // Label over the command the prompt runs.
  'settings.lyt.under': 'The command underneath',
  // Link chip: linkyourthink.com/guides/quickstart.
  'settings.lyt.quickstart': 'Quickstart',

  // ---- YounndAI page (brand names stay literal) ----
  // Eyebrow: the YounndAI tagline.
  'settings.yai.eyebrow': 'You and AI, unified',
  // Hero heading: {build} is settings.yai.build, drawn in the accent.
  'settings.yai.head': "You're using a {build}",
  // The accent end of the hero heading.
  'settings.yai.build': 'YounndAI build.',
  // What YounndAI is, in its own words (younndai.com).
  'settings.yai.what': 'YounndAI is a philosophy of structure, the Quiet Law beneath the architecture. The law comes first; the tools follow.',
  // Eyebrow of the principles section (a YounndAI name).
  'settings.yai.lawEyebrow': 'The Quiet Law',
  // Under the four principles: savepoint was built to them.
  'settings.yai.built': 'savepoint was built following them.',
  // Principle name (canon, younndai.com/way).
  'settings.yai.p1': 'Discipline with Flow',
  // Principle name.
  'settings.yai.p2': 'Human before Machine',
  // Principle name.
  'settings.yai.p3': 'Structure before Scale',
  // Principle name.
  'settings.yai.p4': 'Continuity before Chaos',
  // Eyebrow over the Lyt and YON cards.
  'settings.yai.next': 'Next steps',
  // Lyt card line.
  'settings.yai.lytLine': 'Your saves are already Markdown notes. Lyt lets your agents find them again, in any chat.',
  // Lyt card footer: opens the Lyt page.
  'settings.yai.lytGo': 'Open the Lyt tab',
  // YON card line: the tie to savepoint.
  'settings.yai.yonLine': "savepoint's save protocol is written in it.",
  // YON card footer: opens github.com/YounndAI/yon.
  'settings.yai.yonGo': 'View on GitHub',
  // Solid pill: opens github.com/sponsors/YounndAI.
  'settings.yai.sponsor': 'Sponsor',
  // Under the pills: the reason to sponsor.
  'settings.yai.sponsorWhy': 'Sponsorship helps these tools grow and evolve.',

  // ---- About page ----
  // About page title.
  'settings.about.title': 'About',
  // About page intro.
  'settings.about.intro': 'savepoint saves your chat before it fills and hands it to a fresh one. Open source, Apache 2.0; the logo is not part of the licence.',
  // About row title: the maker; {name} is his name, never translated.
  'settings.about.madeBy': 'Made by {name}',
  // Under it.
  'settings.about.madeByHint': 'Designed and built savepoint. Founder of YounndAI.',
  // About row title: the family; {brand} is YounndAI™, kept literal.
  'settings.about.part': 'Part of {brand}',
  // Under it.
  'settings.about.partHint': 'One of its open tools, beside Lyt and YON.',
  // Setting: setup.
  'settings.about.setup': 'Setup',
  // Its hint.
  'settings.about.setupHint': 'Walk through the setup steps again. Each change applies as you make it.',
  // Button.
  'settings.about.runSetup': 'Run setup',
  // Section caption.
  'settings.about.links': 'Links',
  // Section text.
  'settings.about.linksText': 'Where savepoint lives, and how to reach it.',
  // Setting: GitHub (a site name).
  'settings.about.github': 'GitHub',
  // Its hint.
  'settings.about.githubHint': 'The source code and the releases.',
  // Button.
  'settings.about.openGithub': 'Open GitHub',
  // Setting and button: report a bug.
  'settings.about.bug': 'Report a bug',
  // The Report a bug card's button.
  'settings.about.bugButton': 'Report a bug',
  // Its hint.
  'settings.about.bugHint': 'Opens a new issue on GitHub.',
  // Setting: updates.
  'settings.about.updates': 'Updates',
  // Its hint.
  'settings.about.updatesHint': 'Opens the releases page on GitHub.',
  // Button.
  'settings.about.checkUpdates': 'Check for updates',
  // Setting: run log.
  'settings.about.runLog': 'Run log',
  // Its hint.
  'settings.about.runLogHint': 'Every save, new chat and keep-warm request, with model and time, kept on this computer.',
  // Section caption.
  'settings.about.remove': 'Remove',
  // Section text.
  'settings.about.removeText': 'Take savepoint out of Claude Code.',
  // Setting and button: uninstall.
  'settings.about.uninstall': 'Uninstall',
  // Hint before the first press.
  'settings.about.unHint': 'Asks twice before anything happens. Your save files stay where they are.',
  // Hint after the first press.
  'settings.about.unArmed': "Opens Claude Code's plugin manager to remove savepoint. Your save files stay where they are.",
  // Button after the first press.
  'settings.about.unAgain': { full: 'Press again to open the plugin manager', short: 'Open plugin manager' },

  // ---- Doctor ----
  // Doctor title.
  'settings.doc.title': 'Doctor',
  // Doctor description.
  'settings.doc.desc': 'A health check for savepoint. Read-only until you approve a fix.',
  // About tile text after a run with problems: {healthy}, {total} counts, {needs} the count needing you.
  'settings.doc.tileNeeds': { plural: 'needs', one: '{healthy} of {total} healthy · {needs} needs you.', other: '{healthy} of {total} healthy · {needs} need you.' },
  // About tile text after a clean run.
  'settings.doc.tileOk': '{healthy} of {total} healthy. Nothing needs you.',
  // Button.
  'settings.doc.open': 'Open Doctor',
  // Under Run checks before any run.
  'settings.doc.notRun': 'Not run yet.',
  // After a run: {time} the clock time, {checks} the settings.doc.checks phrase.
  'settings.doc.lastRun': 'Last run {time} · {checks}',
  // After a run with problems: {needs} the count needing you.
  'settings.doc.lastRunNeeds': { plural: 'needs', one: 'Last run {time} · {checks} · {needs} needs you', other: 'Last run {time} · {checks} · {needs} need you' },
  // The check count in the Last run line.
  'settings.doc.checks': { plural: 'n', one: '{n} check', other: '{n} checks' },
  // In the ring: {healthy} of {total}.
  'settings.doc.ring': '{healthy} of {total}',
  // Under the ring.
  'settings.doc.healthy': 'healthy',
  // Button.
  'settings.doc.run': 'Run checks',
  // The button while running.
  'settings.doc.running': 'Checking…',
  // Button.
  'settings.doc.back': 'Back to About',
  // List title before any run.
  'settings.doc.none': 'No checks yet',
  // List text before any run.
  'settings.doc.empty': 'Run checks reads savepoint’s files and settings.',
  // Group heading with its count {n} (shown in capitals).
  'settings.doc.group.needs': 'Needs you · {n}',
  // Group heading (shown in capitals).
  'settings.doc.group.notes': 'Notes · {n}',
  // Group heading (shown in capitals).
  'settings.doc.group.ok': 'Healthy · {n}',
  // Group heading (shown in capitals).
  'settings.doc.group.skip': 'Not checked · {n}',
  // Button on a row that has a fix.
  'settings.doc.fix': 'Fix',
  // The confirm's title: {fix} is the fix's name.
  'settings.doc.fixTitle': 'Fix: {fix}',
  // Under the files a fix moves.
  'settings.doc.restore': 'You can restore them from the bin.',
  // Confirm button.
  'settings.doc.yes': 'Yes, fix',
  // Dismiss button.
  'settings.doc.no': 'Not now',

  // ---- History: counted nouns, used inside the messages below ----
  // {n} saves.
  'settings.n.saves': { plural: 'n', one: '{n} save', other: '{n} saves' },
  // {n} sessions.
  'settings.n.sessions': { plural: 'n', one: '{n} session', other: '{n} sessions' },
  // {n} snapshots.
  'settings.n.snapshots': { plural: 'n', one: '{n} snapshot', other: '{n} snapshots' },
  // {n} snapshots, short (the echo pill and session rows).
  'settings.n.snaps': { plural: 'n', one: '{n} snap', other: '{n} snaps' },
  // {n} hops (a hop: a chat continued in a new session).
  'settings.n.hops': { plural: 'n', one: '{n} hop', other: '{n} hops' },
  // {n} timeline events.
  'settings.n.events': { plural: 'n', one: '{n} event', other: '{n} events' },
  // A pager's range: {from} to {to} of {total}.
  'settings.pager.range': '{from} to {to} of {total}',

  // ---- History switch and Share or settle ----
  // History switch: this session.
  'settings.hist.session': 'This session',
  // History switch: every save.
  'settings.hist.saves': 'Saves',
  // Setting: share or settle.
  'settings.hist.ways': 'Share or settle',
  // Its hint.
  'settings.hist.waysHint': 'Share a save with the parts you pick, or settle a conflict between two rulings.',
  // Button.
  'settings.hist.share': 'Share this save',
  // Button.
  'settings.hist.settle': 'Settle a conflict',

  // ---- History > Saves ----
  // Saves title.
  'settings.saves.title': 'Saves',
  // Status, no saves, by place.
  'settings.saves.none.all': 'No saves across all projects yet',
  // As above.
  'settings.saves.none.session': 'No saves from this session yet',
  // As above.
  'settings.saves.none.global': 'No saves in Global yet',
  // As above.
  'settings.saves.none.custom': 'No saves in Custom yet',
  // As above.
  'settings.saves.none.project': 'No saves in this project yet',
  // Status, no saves in this session: {n} is the project's count.
  'settings.saves.none.sessionProject': 'No saves from this session yet · {n} in this project',
  // Status, all projects: {n} saves, {size} a file size, {newest} a time or date.
  'settings.saves.some.all': { plural: 'n', one: '{n} save across all projects · {size} · newest {newest}', other: '{n} saves across all projects · {size} · newest {newest}' },
  // Status, this session: {n}, {size} and {newest} as in settings.saves.some.all.
  'settings.saves.some.session': { plural: 'n', one: '{n} save from this session · {size} · newest {newest}', other: '{n} saves from this session · {size} · newest {newest}' },
  // Status, the Global folder: {n}, {size} and {newest} as in settings.saves.some.all.
  'settings.saves.some.global': { plural: 'n', one: '{n} save in Global · {size} · newest {newest}', other: '{n} saves in Global · {size} · newest {newest}' },
  // Status, a Custom folder: {n}, {size} and {newest} as in settings.saves.some.all.
  'settings.saves.some.custom': { plural: 'n', one: '{n} save in Custom · {size} · newest {newest}', other: '{n} saves in Custom · {size} · newest {newest}' },
  // Status, this project: {n}, {size} and {newest} as in settings.saves.some.all.
  'settings.saves.some.project': { plural: 'n', one: '{n} save in this project · {size} · newest {newest}', other: '{n} saves in this project · {size} · newest {newest}' },
  // Status when the folder cannot be read.
  'settings.saves.unreadable': 'This folder could not be read',
  // Badge and echo when the folder cannot be read.
  'settings.saves.cannotRead': 'Cannot read',
  // Under an unreadable folder's path.
  'settings.saves.unreadWarn': 'savepoint could not read this folder. Open it to check.',
  // Badge on the folder in use.
  'settings.saves.inUse': 'In use',
  // Caption over the place switch (shown in capitals).
  'settings.saves.showFrom': 'Show saves from',
  // Beside that caption.
  'settings.saves.countsPer': 'counts per place',
  // A place option with its count: {place} is the place, {n} its count.
  'settings.saves.placeCount': '{place} {n}',
  // Folder tile title, by place.
  'settings.saves.folder.session': 'Folder in use',
  // As above.
  'settings.saves.folder.project': 'Project folder',
  // As above.
  'settings.saves.folder.global': 'Global folder',
  // As above.
  'settings.saves.folder.custom': 'Custom folder',
  // As above; also the info tile caption.
  'settings.saves.folder.all': 'All projects',
  // In place of a folder path.
  'settings.saves.noFolder': 'No folder yet',
  // Button: back to the default folder.
  'settings.saves.reset': 'Reset',
  // Button: save this session to that folder.
  'settings.saves.useHere': 'Use here',
  // Button: change the project folder.
  'settings.saves.change': 'Change',
  // Button: set a project folder.
  'settings.saves.setFolder': 'Set folder',
  // Button: the project's default folder.
  'settings.saves.default': 'Default',
  // Button: copy a path.
  'settings.saves.copyPath': 'Copy path',
  // Info tile title.
  'settings.saves.every': 'Every save you made',
  // Info tile text: {n} is the number of projects.
  'settings.saves.across': { plural: 'n', one: 'Across {n} project.', other: 'Across {n} projects.' },
  // Tile caption.
  'settings.saves.here': 'Saves here',
  // Under it: {time} newest today, {oldest} a date.
  'settings.saves.rangeToday': 'Newest {time} today, oldest {oldest}.',
  // Under it: {time} and {day} newest, {oldest} a date.
  'settings.saves.range': 'Newest {time} {day}, oldest {oldest}.',
  // Chart caption (shown in capitals): {n} days.
  'settings.saves.perDay': { plural: 'n', one: 'Saves per day · last {n} day', other: 'Saves per day · last {n} days' },
  // The picked day: {day} the day, {saves} settings.n.saves.
  'settings.saves.dayCount': '{day} · {saves}',
  // Under the chart caption.
  'settings.saves.pressDay': 'Press a day to show only its saves.',
  // The chart's right end.
  'settings.saves.today': 'today',
  // Button: find.
  'settings.saves.find': 'Find',
  // Beside the per-page switch.
  'settings.saves.perPage': 'Per page',
  // Before the tag chips.
  'settings.saves.tags': 'Tags',
  // Chip: back to the first tags.
  'settings.saves.top': 'Top',
  // Button, narrow.
  'settings.saves.clear': 'Clear',
  // Button.
  'settings.saves.clearFilters': 'Clear filters',
  // Filter chip: {words} the find words.
  'settings.saves.findChip': 'find "{words}"',
  // Filter chip: {day} the day.
  'settings.saves.dayChip': 'day {day}',
  // Match count: {n} of {total}; n chooses the verb's form.
  'settings.saves.matchOf': { plural: 'n', one: '{n} of {total} match', other: '{n} of {total} match' },
  // Match count, narrow.
  'settings.saves.of': '{n} of {total}',
  // Delete's second press.
  'settings.saves.confirm': 'Confirm',
  // Under an armed Delete.
  'settings.saves.delNote': 'Press Confirm within 20 s to move this save to the Recycle Bin.',
  // Empty list: unreadable folder.
  'settings.saves.emptyUnread': 'No saves to show',
  // Its text.
  'settings.saves.emptyUnreadText': 'The list stays empty until savepoint can read the folder. Check that it exists and that this account can open it, then press Retry.',
  // Button.
  'settings.saves.retry': 'Retry',
  // Empty list: filters.
  'settings.saves.emptyMatch': 'No saves match',
  // Its text: {n} all saves.
  'settings.saves.emptyMatchText': { plural: 'n', one: 'Clear filters to see the only save.', other: 'Clear filters to see all {n}.' },
  // Empty list: this session.
  'settings.saves.emptySession': 'No saves from this session yet',
  // Its text.
  'settings.saves.emptySessionText': 'Saves from this chat land in the folder in use. Save now in the band menu makes the first one.',
  // Its text when this project has saves: {n} their count.
  'settings.saves.emptySessionTextProject': { plural: 'n', one: 'Saves from this chat land in the folder in use. Save now in the band menu makes the first one, or switch to This project to see the {n} save there.', other: 'Saves from this chat land in the folder in use. Save now in the band menu makes the first one, or switch to This project to see the {n} saves there.' },
  // Button.
  'settings.saves.showProject': 'Show This project',
  // Empty list.
  'settings.saves.emptyHere': 'No saves yet here',
  // A row's time with its day: {day} {time}.
  'settings.saves.rowTime': '{day} {time}',
  // A day heading's facts: {saves} settings.n.saves, {size} a size.
  'settings.saves.dayRest': '{saves} · {size}',
  // As above with its sessions: {ids} the session ids.
  'settings.saves.dayRestSess': { plural: 'm', one: '{saves} · {size} · session {ids}', other: '{saves} · {size} · sessions {ids}' },
  // Button: open a save.
  'settings.saves.open': 'Open',

  // ---- History > This session ----
  // Title (the switch above already says This session).
  'settings.sess.title': 'Timeline',
  // Intro.
  'settings.sess.intro': 'How this work evolved across sessions: every snapshot and hop, what was archived and what was dropped.',
  // Status and setting when there is no save.
  'settings.sess.noSave': 'No save yet in this session',
  // Hint when there is no save.
  'settings.sess.noSaveHint': 'Use Save now in the band menu.',
  // Button.
  'settings.sess.savingSettings': 'Saving settings',
  // Status: {sessions}, {snaps}, {hops} are counted phrases.
  'settings.sess.status': '{sessions} in this work · {snaps} · {hops}',
  // Setting.
  'settings.sess.review': 'Review this session',
  // Its hint.
  'settings.sess.reviewHint': 'Asks Claude to walk this history across sessions and check that the save still matches what was decided.',
  // Button.
  'settings.sess.reviewBtn': 'Review',
  // Stat tile (shown in capitals).
  'settings.sess.timeline': 'Timeline',
  // Its text.
  'settings.sess.timelineText': 'Snapshots and hops',
  // Stat tile (shown in capitals).
  'settings.sess.archive': 'Archive',
  // Its text.
  'settings.sess.archiveText': 'Done, superseded, lifted',
  // Stat tile (shown in capitals).
  'settings.sess.dropped': 'Dropped',
  // Its text.
  'settings.sess.droppedText': 'Left out of the save',
  // Filter option.
  'settings.sess.all': 'All',
  // Filter option.
  'settings.sess.snapshots': 'Snapshots',
  // Filter option.
  'settings.sess.hops': 'Hops',
  // Archive filter option: {kind} the kind, {n} its count.
  'settings.sess.kindCount': '{kind} {n}',
  // Archive kind.
  'settings.sess.kind.done': 'Done',
  // Archive kind.
  'settings.sess.kind.superseded': 'Superseded',
  // Archive kind.
  'settings.sess.kind.lifted': 'Lifted',
  // Archive kind.
  'settings.sess.kind.question': 'Questions',
  // Archive badge.
  'settings.sess.badge.done': 'done',
  // Archive badge.
  'settings.sess.badge.superseded': 'superseded',
  // Archive badge.
  'settings.sess.badge.lifted': 'lifted',
  // Archive badge.
  'settings.sess.badge.question': 'question',
  // Archive badge.
  'settings.sess.badge.other': 'archived',
  // Button.
  'settings.sess.openSave': 'Open save',
  // Button.
  'settings.sess.note': 'Session note',
  // Under the title: {id} this chat's id, {from} the session it continues.
  'settings.sess.continues': 'This chat ({id}) continues session {from} · not saved yet here',
  // Under the title: {n} sessions.
  'settings.sess.inWork': { plural: 'n', one: '{n} session in this work', other: '{n} sessions in this work' },
  // Under the title.
  'settings.sess.one': 'One session so far',
  // The save's Now line: {text} its words.
  'settings.sess.now': 'Now: {text}',
  // Order option.
  'settings.sess.newest': 'Newest',
  // Order option.
  'settings.sess.oldest': 'Oldest',
  // Button.
  'settings.sess.copyAll': 'Copy all ids',
  // Caption (shown in capitals).
  'settings.sess.sessions': 'Sessions in this work',
  // Note under the sessions.
  'settings.sess.noteSessions': 'Press a row to show only that session below. Copy all ids gives one line per session: id, date, title.',
  // Chip: {id} the picked session.
  'settings.sess.pickChip': 'session {id}',
  // Beside it.
  'settings.sess.onlyThis': 'only this session',
  // Timeline pager: {from}, {to}, {total}.
  'settings.sess.events': 'Events {from} to {to} of {total}',
  // Empty timeline, hops only.
  'settings.sess.noHops': 'No hops yet: Clear and continue or New session adds one.',
  // Empty timeline.
  'settings.sess.noEvents': 'Nothing yet: snapshots appear here before a compaction, a clear, a new session or a new day.',
  // A snapshot's reason when none was written.
  'settings.sess.reasonDefault': 'change',
  // A hop's kind when none was written.
  'settings.sess.hopDefault': 'Hop',
  // A hop row: {time} and {how}.
  'settings.sess.hopLine': '{time} {how}',
  // A hop's ids: {from} to {to}.
  'settings.sess.hopIds': '{from} to {to}',
  // A snapshot's Now line: {text}.
  'settings.sess.nowThen': 'Now then: {text}',
  // A snapshot with no Now line.
  'settings.sess.snapshot': 'snapshot',
  // A timeline day's facts: {events}, {sessions}.
  'settings.sess.dayStats': '{events} · {sessions}',
  // Empty archive.
  'settings.sess.noArchive': 'Nothing archived yet: done, superseded and lifted items and passed-over questions land here.',
  // An archive day heading with no date (shown in capitals).
  'settings.sess.undated': 'Undated',
  // Button.
  'settings.sess.bringBack': 'Bring back',
  // Badge on a dropped item.
  'settings.sess.droppedBadge': 'dropped',
  // Empty dropped list.
  'settings.sess.noDropped': 'Nothing dropped in this save.',
  // Note under the dropped list.
  'settings.sess.noteDropped': 'Press Bring back twice to restore a dropped item as a new ruling.',

  // ---- tooltips ----
  // Tip: copies a session id.
  'settings.tip.copyId': 'Copy the session id',
  // Tip after the copy: {id} is the id.
  'settings.tip.copiedId': 'Copied {id}',
  // Tip after the copy.
  'settings.tip.copiedSessionId': 'Copied the session id',
  // Tip: copies the new session's id.
  'settings.tip.copyNewId': 'Copy the new session id',
  // Tip on a timeline row.
  'settings.tip.openSnapshot': 'Open this snapshot',
  // Tip on a session row.
  'settings.tip.onlySession': 'Show only this session below',
  // Tip on a day bar: {day} is the day.
  'settings.tip.onlyDay': 'Only {day}',
  // Tip on Find in a narrow dock.
  'settings.tip.find': 'Find: type words in the prompt box',
  // Tip on Open in a narrow dock.
  'settings.tip.openSave': 'Open save',
  // Tip on Set folder.
  'settings.tip.projectSet': 'Pick a folder for every chat in this project: type its path in the prompt box; it is checked first',
  // Tip on Default (folder).
  'settings.tip.projectReset': "Back to this project's .claude/savepoints folder; earlier saves stay",
  // Tip on a folder button.
  'settings.tip.openFolder': 'Open the folder',
  // Tip on Copy path.
  'settings.tip.copyPath': 'Copy the path',
  // Tip after Copy path.
  'settings.tip.copiedPath': 'Copied the path',
  // Tip on Copy (continue line).
  'settings.tip.copyCont': 'Copy the line that continues from it',
  // Tip after that copy.
  'settings.tip.copiedCont': 'Copied the continue line',
  // Tip on Share.
  'settings.tip.share': 'Share a copy of this save',
  // Tip on Delete.
  'settings.tip.delete': 'Delete (asks again; goes to the Recycle Bin)',
  // Tip on Delete after the first press.
  'settings.tip.deleteArmed': 'Press again: move it to the Recycle Bin',
  // Tip on the master switch.
  'settings.tip.paused': 'Off pauses automatic saves; Save now and keep warm still work.',
  // Tip on Keep warm now.
  'settings.tip.warm': 'One small request now keeps the chat warm; it is a row in the Run log.',
  // Tip on Save now.
  'settings.tip.save': 'Write a save file of this chat now.',
  // Tip on the get-a-key link.
  'settings.tip.jevGet': 'Open typesafe.ai to get a TypeSafe key',
  // Tooltip on the Open setting button.
  'settings.tip.jevConfigure': 'Set the key in savepoint\'s settings',
  // Tip on Open Doctor.
  'settings.tip.doctor': 'Open the Doctor: read-only checks, fixes only on your yes',
  // Tip on Run setup.
  'settings.tip.setup': 'Run the setup steps again from the first one',
  // Tip on Back to About.
  'settings.tip.back': 'Back to About',
  // Tip on Share this save.
  'settings.tip.export': 'Open Share this save: pick what goes in, then copy or save a file',
  // Tip on Settle a conflict.
  'settings.tip.settle': 'Open Settle a conflict; an example shows when nothing is waiting',
  // Tip on Run checks.
  'settings.tip.docRun': 'Run every check again.',
  // Tip on Not now.
  'settings.tip.docNo': 'Close this fix; nothing changes',
  // Tip on the History switch: this session.
  'settings.tip.histSession': 'This session: its timeline, archive and dropped items',
  // Tip on the History switch: saves.
  'settings.tip.histSaves': 'Saves: every save by session, project or everywhere',
  // Tip on the motion switch.
  'settings.tip.motion': "Move or still the band's art and the spinner",
  // Tip on Motion On.
  'settings.tip.motionOn': "Motion: the band's art and the spinner move",
  // Tip on Motion Off.
  'settings.tip.motionOff': 'Motion: everything stays still',
  // Tip on the art switch.
  'settings.tip.art': 'Show or hide the picture behind the band',
  // Tip on GitHub.
  'settings.tip.github': 'The source code and the releases',
  // Tip on Report a bug.
  'settings.tip.bug': 'Opens a new issue on GitHub',
  // Tip on Check for updates.
  'settings.tip.updates': 'Opens the releases page on GitHub',
  // Tip on Open run log.
  'settings.tip.runlog': 'Every save, new chat and keep-warm request, on this computer',
  // Tip on Uninstall.
  'settings.tip.uninstall': 'Asks twice; your save files stay',
  // Tip on Cancel (uninstall).
  'settings.tip.cancel': 'Keep savepoint installed',
  // Tip on Undo.
  'settings.tip.undo': 'Put the last setting back',
  // Tip on Open folder.
  'settings.tip.folder': 'Open the saves folder',
  // Tip on Turn on.
  'settings.tip.turnOn': 'Turn automatic saving back on',
  // Tip on Review.
  'settings.tip.review': 'Ask Claude to walk this history and check the save',
  // Tip on a page link: {page} is the page name.
  'settings.tip.openTab': 'Open {page}',
  // Tip: the Lyt page's Copy beside a command.
  'settings.tip.copyCmd': 'Copy the command',
  // Tip: the Lyt page's Copy prompt.
  'settings.tip.copyPrompt': 'Copy the prompt for your agent',
  // Tip on an option: {what} is the setting (settings.tip.field.*), {value} the option.
  'settings.tip.set': '{what}: {value}',
  // In settings.tip.set for a setting with no name of its own.
  'settings.tip.field.other': 'Set',
  // In settings.tip.set.
  'settings.tip.field.bankMode': 'When savepoint saves',
  // In settings.tip.set.
  'settings.tip.field.autoBankAt': 'How full the chat gets before it saves',
  // In settings.tip.set.
  'settings.tip.field.saveModel': 'Which model writes quick saves',
  // In settings.tip.set.
  'settings.tip.field.keepWarm': 'How long keep warm runs while you are away',
  // In settings.tip.set.
  'settings.tip.field.compactModel': 'Which model writes the compaction summary',
  // In settings.tip.set.
  'settings.tip.field.continueBy': 'Continue here by clearing or compacting',
  // In settings.tip.set.
  'settings.tip.field.hopContinue': 'Whether the first line is sent for you',
  // In settings.tip.set.
  'settings.tip.field.judge': 'Who judges your messages',
  // In settings.tip.set.
  'settings.tip.field.effortMode': 'Off keeps your effort. Auto lets the judge pick per message.',
  // In settings.tip.set.
  'settings.tip.field.routeMode': 'Off, or Haiku answers messages judged simple',
  // In settings.tip.set.
  'settings.tip.field.appearance': 'Match Claude Code, Light or Dark',
  // In settings.tip.set.
  'settings.tip.field.bandDetail': 'When the dim second line shows',
  // In settings.tip.set.
  'settings.tip.field.bandVerdict': 'When the ready-to-compact word shows',
  // In settings.tip.set.
  'settings.tip.field.bandUncommitted': 'When the not-committed count shows',
  // In settings.tip.set.
  'settings.tip.field.savesPerPage': 'Saves per page',
  // Tip on any switch.
  'settings.tip.toggle': 'Turn on or off',
  // Tip on Fix.
  'settings.tip.docFix': 'Show what this fix changes; nothing happens until Yes, fix',
  // Tip on Yes, fix.
  'settings.tip.docYes': 'Apply this fix now',
  // Tip on a save's Open.
  'settings.tip.open': 'Open this save',
  // Tip on Use here.
  'settings.tip.use': 'Save this session here',
  // Tip on the saves list's filters and pages.
  'settings.tip.saves': 'Narrow or page the saves list',
  // Tip on the history's filters and pages.
  'settings.tip.sess': 'Filter or page this history',
  // Tip on setup's close button.
  'settings.tip.obClose': 'Close setup: back to the settings',
  // Tip on a setup step.
  'settings.tip.obStep': 'Go to this step',
  // Tip on a Done tile.
  'settings.tip.obEdit': 'Change this on its step',

  // ---- toasts and replies from the dock (pane.tsx) ----
  // Toast when the clipboard refused.
  'settings.say.copyFailed': 'savepoint could not copy to the clipboard here.',
  // Toast after bringing an item back.
  'settings.say.broughtBack': 'Brought back as a new ruling.',
  // Toast when bringing back failed because the save could not be read.
  'settings.say.bringFailed.unread': 'savepoint could not bring it back: the save could not be read. Nothing changed.',
  // Toast when bringing back failed because the item left the save.
  'settings.say.bringFailed.missing': 'savepoint could not bring it back: the item is not in the save any more. Nothing changed.',
  // Toast when bringing back failed because the save could not be written.
  'settings.say.bringFailed.unwritten': 'savepoint could not bring it back: the save could not be written. Nothing changed.',
  // Toast when a file to open is gone.
  'settings.say.gone': 'That file is gone (deleted or moved).',
  // Toast for Review with no save.
  'settings.say.reviewNoSave': 'No save yet in this session: save first, then review.',
  // Toast when the review could not be sent; the command stays English.
  'settings.say.reviewFailed': 'savepoint could not send the review. Type /savepoint review to try again.',
  // Reply when the dock could not open for setup; the command stays English.
  'settings.say.setupFailed': 'savepoint could not open its settings here. Restart Claude Code and run /savepoint setup.',
  // Reply after Use defaults: {pct} is the default save point.
  'settings.say.defaults': 'savepoint uses its defaults: Save for me at {pct}, keep warm off.',
  // Reply when the chat already uses the project folder.
  'settings.say.folderSame': 'This chat already saves to the folder shown below.',
  // Reply after switching back to the project folder.
  'settings.say.folderProject': "This chat saves to the project's folder again; earlier saves stay where they are.",
  // Reply after the prompt box got the folder command; the command stays English.
  'settings.say.folderFill': 'Type the folder path after /savepoint folder, then press Enter. It applies to this chat.',
  // Reply when the prompt box could not be filled; the command stays English.
  'settings.say.folderFillFailed': 'savepoint could not fill the prompt box here. Type /savepoint folder and a full folder path.',
  // Reply after an empty find.
  'settings.say.findCleared': 'Find cleared: History, Saves shows every save again.',
  // Reply after a find: {n} the matches, {words} the words searched.
  'settings.say.found': { plural: 'n', one: '{n} save matches "{words}" in History, Saves.', other: '{n} saves match "{words}" in History, Saves.' },
  // Toast when a saves scope could not be read.
  'settings.say.scopeFailed': 'savepoint could not read those saves just now; the list is unchanged.',
  // Toast when the prompt box could not be filled; the command stays English.
  'settings.say.findFillFailed': 'savepoint could not fill the prompt box here. Type /savepoint find and your words.',
  // Toast after the prompt box got the find command; the command stays English.
  'settings.say.findFill': 'Type the words after /savepoint find in the prompt box, then press Enter.',
  // In place of the dock outside the desktop app.
  'settings.say.desktopOnly': 'savepoint settings draw in the Claude Code desktop app; open them there.',
  // In place of the dock when its click layer failed.
  'settings.say.drawFailed': 'savepoint could not draw its settings here; restart Claude Code to try again.',
  // The dock picture's alt text.
  'settings.alt': 'savepoint settings',
  // Toast when the dock could not open.
  'settings.say.dockFailed': 'savepoint could not open its settings dock here. Restart Claude Code and try again.',
  // Toast: the settings command was put in the prompt box.
  'settings.say.configureFilled': 'Press Enter to open the Jev key setting.',
  // Toast: the settings command could not be run or filled.
  'settings.say.configureType': 'Type /plugin configure savepoint@savepoint to set the key.',
  // Toast: a save on a drive with no Recycle Bin was kept.
  'settings.say.noBin': 'This save is on a drive without a Recycle Bin (network or removable), so savepoint did not delete it. Delete it yourself if you mean to.',
  // Toast: a save went to the Recycle Bin: {name} is its file name.
  'settings.say.binned': 'Moved to the Recycle Bin: {name}.',
  // Toast: the save could not go to the Recycle Bin.
  'settings.say.notBinned': 'savepoint could not move that save to the Recycle Bin. Nothing was deleted.',
  // Toast after the prompt box got the project folder command; the command stays English.
  'settings.say.projectFill': 'Type the folder path after /savepoint project-folder, then press Enter. savepoint checks it before using it.',
  // Toast when the prompt box could not be filled; the command stays English.
  'settings.say.projectFillFailed': 'savepoint could not fill the prompt box here. Type /savepoint project-folder and a full folder path.',
  // Toast: the project folder is the default again (.claude/savepoints is a folder name).
  'settings.say.projectReset': 'This project saves to .claude/savepoints again; earlier saves stay where they are.',
  // Toast: this session uses the settings' folder again.
  'settings.say.sessionSettings': "This session saves to the settings' folder again; earlier saves stay where they are.",
  // Toast: this session uses a new folder: {path} is the folder.
  'settings.say.sessionFolder': 'This session now saves to {path}; earlier saves stay where they are.',
  // Toast: the folder is still unreadable after Retry.
  'settings.say.stillUnread': 'savepoint still cannot read that folder. Open it to check.',
  // Toast when the plugin manager could not open; the command stays English.
  'settings.say.uninstallFallback': 'Open /plugin to uninstall savepoint.',
  // The Export view's picture alt text.
  'settings.alt.export': 'savepoint export',
  // The Settle view's picture alt text.
  'settings.alt.settle': 'savepoint settle',
  // Language picker option: follow Claude Code's language setting, else English.
  'lang.auto': 'Auto',
} as const satisfies Record<string, EnEntry>
