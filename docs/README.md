# savepoint guides

These guides explain what savepoint does, when it helps, what it uses and where its limits are. Read a guide first, then the code in `plugin/hooks/` if you want the full behaviour. To install or update savepoint, see [installation](installation.md). To see what it touches, start with [privacy](privacy.md).

For shared terms and boundaries, see the [glossary](../GLOSSARY.md) and [scope](../SCOPE.md).

## Using savepoint

| Guide | Read it when | What it covers |
|---|---|---|
| [States](guide-states.md) | You want to know what the band is telling you | Every state and variant: all three lines, the narrow form, what it means, what to do, what clears it |
| [Saving and continuing](guide-saving-and-handoff.md) | You want to know what a save is and how continuing works | Save contents, files, who writes it, when it saves, Clear, Compact and New session |
| [History and sharing](guide-history.md) | You want to look back, bring something back or share a save | Saves, snapshots, sessions, Bring back, Settle conflicts, Share |
| [Keep warm](guide-keep-warm.md) | You step away from chats and come back | How keep warm works, when it stops, the usage prompt |
| [Settings](guide-settings.md) | You want to change how savepoint behaves | Every page and setting with its choices and default |
| [Onboarding](guide-onboarding.md) | You are loading it for the first time | The setup steps and their defaults |
| [Judge](guide-judge.md) | You want to know who judges effort | Effort and routing, Haiku, the optional Jev judge and its key card |
| [Commands](commands.md) | You prefer typing, or use the terminal | Every slash command |
| [Doctor](guide-doctor.md) | Something looks wrong | The health checks and their fixes |
| [Save protocol](protocol.md) | You want to know how a save is written and checked | Ids, marks, the draft instructions, the restore wrapper, the agent tools |

## Trust and help

| Guide | What it covers |
|---|---|
| [Installation and updates](installation.md) | Each route, what works where, updating, uninstalling |
| [Privacy](privacy.md) | What it reads, writes and sends, and how the Jev key is kept |
| [Accessibility](accessibility.md) | Reduced motion, cues beyond colour, contrast |
| [FAQ](faq.md) | Short answers to common questions |
| [Troubleshooting](troubleshooting.md) | Symptoms and what to try |
| [Security](../SECURITY.md) | How to report a problem, what a mod can access |

## Design specs

For building the mod, adding a state or making material about it.

| Doc | What it covers |
|---|---|
| [Design system](design-system.md) | Summary: tokens, motion rules, stagger, aura recipe, how to add a state |
| [States spec](states.md) | The state machine: snapshot, priority, triggers, transitions |
| [Tokens](tokens.md) | The single colour table and light theme rule |
| [Transitions](transitions.md) | How each state's art enters |
| [Stagger](stagger.md) | The order and timing of aura entry |
| [Aura recipe](aura-recipe.md) | How the aura art is layered |
| [Design boards](../design/README.md) | The generated boards and how to render them |
| [Plugin folder](../plugin/README.md) | The short readme that ships with the plugin |

[README](../README.md) · [Changelog](../CHANGELOG.md) · [Contributing](../CONTRIBUTING.md) · [Agents](../AGENTS.md)

[License](../LICENSE) · [Notice](../NOTICE)
