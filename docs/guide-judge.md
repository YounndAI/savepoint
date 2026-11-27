# Judge

When Effort per message or Model routing is on, the judge reads each message you send. Settings, Judge shows what it may decide for you, then who judges.

## What the judge decides

Each is a row with its own switch, both off by default. With both off, the judge makes no calls.

- **Effort per message** (Off · Auto): the judge picks low, medium or high effort for each message. It works only on Opus 5.5 and Sonnet 5.5, and while on it replaces your own effort setting. The row's sentence names the judge in use.
- **Model routing** (Off · Haiku, experimental): a message judged simple is answered by Haiku, regardless of which judge is active, and Haiku reads the whole chat to answer. This happens only early in a chat, while it is under 150k tokens, whether or not Haiku answered recently; the first message of a new chat qualifies. If Haiku is refused, your model answers.

While a switch is on, its row shows its own count for this session: the effort levels the judge picked ("Picked low 3 · medium 1 · high 0"), or the messages Haiku answered. The counts are what the judge picked, not the effort sent, so routing alone still counts its picks. The bottom of the card says how many messages were judged in this session, even with both switches off, and includes **Open run log**, where each pick is one row. Counts only, never money.

After a change, **Applied** and **Undo** appear in that row for a few seconds or until you press Undo.

## Who judges

- **Haiku** (default): uses your Claude login.
- **Jev (TypeSafe)**: quicker. Uses your own TypeSafe key and sends your message text to TypeSafe. If Jev is unsure, slow or refused, Haiku decides.

`/savepoint judge test` sends one test call to the judge in use and reports the answer.

## The Jev key

While Jev is picked, its choice holds the key:

1. The key lives only in the plugin's Jev key setting, which Claude Code keeps in secure storage. **Open setting** opens it (the same as `/plugin configure savepoint@savepoint`). Without a key, a link to typesafe.ai shows where to get one.
2. A chip shows "Key set" or "No key", with the line "Kept in secure storage." The Judge page never shows any part of the key.
3. To replace or remove the key, change the setting.

`/savepoint jev-key` says whether a key is set and points to the setting. It takes no key: anything typed after it is not kept. savepoint no longer reads, writes or removes `~/.config/jev/.env`. If that file exists, savepoint shows a note once, asking you to move the key into the setting, and leaves the file as it is. How the key is stored and read is in [Privacy](privacy.md#sensitive-values).
