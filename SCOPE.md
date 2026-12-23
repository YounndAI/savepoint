# Scope

savepoint is a Claude Code mod for one job: keeping your place in long work, whether that is writing, planning, research or building. It shows where the chat stands, saves it before it fills, lets the work continue from that save, and can keep the prompt cache warm. People should be able to use it without knowing what a context window or a prompt cache is.

A feature earns its place when it helps keep or recover the state of the work, or makes a chat's use of your plan visible, and when its reach can be stated plainly.

Defaults: automatic saving and the usage prompt are on, because they protect your work; each save uses one model request, plus a fallback turn in the current chat if a background save at the save point fails while you are away. Save as you go, on with automatic saving, also saves at earlier pauses with new work; those saves never compact and never take a turn. Keep warm, effort per message and Quicker model for simple messages are off by default and say what they send. Automatic saving waits until the chat is idle, keeps a cooldown, and checks its result before going on; keep warm and judging run on their own timing.

savepoint does not manage projects, commit code, sync files or send anything to its author. Saves are plain files. You choose where to keep them.

Not built: saves shared between people or machines, and retention or cleanup of old saves. Two tiles in the settings are marked **Coming soon**: Continue on the band and Your own command. A deferred feature can be revisited; deferring it does not mean it has no value.

Jev, a TypeSafe service, is an optional judge; see the [judge guide](docs/guide-judge.md).

To report a problem, see [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md).
