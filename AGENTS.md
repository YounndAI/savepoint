# Working on savepoint

These instructions apply to this repository. Read [scope](SCOPE.md) and [CONTRIBUTING.md](CONTRIBUTING.md) before changing the mod or its documentation.

- [savepoint.source] The code in plugin/hooks/ owns behaviour. The design specs in docs/ (states, tokens, transitions, stagger, aura recipe) own how states look and move; `tests/state.test.ts` checks the state triggers. When code and a guide disagree, fix the guide; never describe planned behaviour as built.
- [savepoint.scope] Make the smallest complete selected change. Preserve the safeguards: automatic saves wait for 90 seconds of idle time, keep a 10-minute cooldown, check the save file before going on, and never act on another session's message; saves before the save point never compact, never take a turn in the chat and never re-read a cold chat.
- [savepoint.defaults] Keep warm, effort per message and Quicker model for simple messages stay off by default. Any feature that sends requests says what it sends where it is switched on and in docs/privacy.md.
- [savepoint.privacy] docs/privacy.md owns what savepoint reads, writes and sends. Change it in the same change as any code that adds a read, a write, a model call or a network call.
- [savepoint.docs] Guides describe what the current source does, in plain words, for any kind of work, not only code. Each fact lives in one owning doc; others link to it. No invented numbers, users or experience. docs/README.md lists every guide.
- [savepoint.installation] docs/installation.md owns install and update wording.
- [savepoint.verification] Run the checks in CONTRIBUTING.md for the actual candidate, render changed views at wide and narrow widths, and report failed or unrun checks. A desktop check by the maintainer is separate evidence.
- [savepoint.identity] LICENSE and NOTICE change only by decision of the maintainer. The logo artwork in plugin/assets/brand/ is reserved. Editing does not authorize a commit, a push, a release or outreach.

[Glossary](GLOSSARY.md) · [Guides](docs/README.md) · [Installation](docs/installation.md)
