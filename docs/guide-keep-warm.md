# Keep warm

Keep warm keeps the prompt cache alive while you step away, so your next reply comes back quickly and does not re-read the whole chat. It is off by default.

## What the cache is

When Claude reads your chat, it keeps a short-lived copy, the prompt cache. Your next message reads from that copy instead of the whole chat. The copy lapses after a while without messages: 5 minutes or 1 hour, depending on your setup. savepoint takes the lifetime from Claude Code; until it is known, it assumes 1 hour for what it shows. After that the next reply re-reads everything, which takes longer and uses more of your plan.

## What the band shows

- **Cooling**: the cache is about to lapse. Cooling starts 6 minutes before a 1-hour cache lapses, or 75 seconds before a 5-minute one. The facts line reads "cools in 4m", in whole minutes. **Keep warm** sends one ping now, whatever the setting.
- **Warming**: a ping is running. "Keeping the next reply quick for another 4m.", or "Keeping the next reply quick." when the time is not shown.
- **Asleep**: the cache has lapsed on a long chat; the next reply re-reads the whole chat. **Compact** shrinks it first.

The cache minutes also appear on the facts line in the last half of the cache's life.

## The setting

Settings, Requests, **Keep warm while idle**: Off (default), 1 h, 3 h, 8 h, 1 day or Always. The time counts from your last message.

When it is on, savepoint sends one small ping when the cache reaches the Cooling point, which restarts the cache timer. It does not ping:

- while Claude is replying or waiting for you to answer a prompt;
- within 30 seconds of you typing;
- once the time you chose has passed since you went idle;
- on a 5-minute cache, once about 45 minutes (12 pings) have passed, whatever time you chose; the next pause starts again;
- once the cache has already lapsed;
- while keep warm is paused from the usage prompt, until that usage window resets;
- while a save reads the chat. A save that Sonnet or Haiku writes from the transcript does not hold a ping back.

A save that read most of the chat from the cache restarts the timer as a ping does. With [Save as you go](guide-saving-and-handoff.md#save-as-you-go) on, unsaved work on a 1-hour cache is saved shortly before the Cooling point, and that save takes the place of the ping.

## What it uses

Each ping is a small request on the cached chat. It counts toward your plan limits like any other request and is one row in the run log. A 5-minute cache needs a ping about every 4 minutes, a 1-hour cache about one an hour. On a 5-minute cache, about 12 pings use as much as one full re-read of the chat, so savepoint stops there: the drawer then says "Kept warm up to 45m", and the run log notes the stop. Settings, Requests shows **Keep-warm requests** today and the Cache clock. Once keep warm has read the cache today, the tile says how large a chat it kept warm ("Kept a chat of up to 480k tokens warm.").

## The usage prompt

Near your five-hour or weekly usage limit, a row under the band offers once per usage window to save the chat:

- at 80%: **Save now**, **Pause keep warm** (only while keep warm is on), or close;
- at 95%: the offer, if still shown, reads "Save soon". Closing it at either level hides it until that usage window resets.

No numbers are shown; Claude Code already shows your usage. **Pause keep warm** stops the pings until the window resets, across reloads. Switch the prompt off in Settings, Saving, **Usage prompt**.
