---
description: CoalTipple self-update — check for a newer CoalTipple version and offer to apply it, or set how updates are handled
---

CoalTipple keeps itself current through the conductor (session start), gated by `.coaltipple.json` `updateMode` (ask | auto | remind | off, default ask) and throttled to once per `updateCheckDays` (default 14). Self-update runs only while routing is on: routing off (`enableRouting: false`, its deprecated name `routing: false`, `mode: "off"`, an own `mode` that, blanks and case aside, is not one of its four values, an own config file that is there and cannot be read, or `disableRouting: ["all"]`) silences the whole conductor, self-update included, and no stamp is written (one exception: an own `mode` or an own file that cannot be read is named once at session start); with routing on, its own off-switch is `updateMode: off`. This command is the agent procedure each mode triggers — and a manual entry point. Always answer in the user's language; offer choices via your question tool; never spend tokens or change config without a chosen option.

Before choosing a section below, read `updateMode` and the routing off-states named above (one in either file is enough) from both the global `.coaltipple.json` and the project one (at `<gitroot>`, the project folder SKILL.md's Config bullet defines): a project value may only lower `updateMode` below the global's (toward `off`: `auto`, `ask`, `remind`, `off`), or below `ask` when the global sets none, never raise it, and with none set the mode is **ask**, and a value of your own outside those four is **ask** too; a project file that is there and cannot be read counts as holding no keys; if a routing off-state holds (your own file that is there and cannot be read is one), routing is off and there is no update activity: say so and stop.

**ask** — present the 3-way choice via your question tool:
- **auto** — the agent web-checks on a ~`updateCheckDays` cadence and offers updates (~1-2K tokens/check).
- **remind** — a free periodic reminder; the user runs the update themselves.
- **off** — no reminders.

Save the pick (no forced check — the chosen mode drives future sessions):
set `updateMode` (`auto`, `remind` or `off`) directly in the GLOBAL config file `~/.claude/.coaltipple.json` (the one under `CLAUDE_CONFIG_DIR` if that is set) with your edit tool; an installed plugin has no `scripts/`. In a source checkout of CoalTipple, `node <clone>/scripts/configure.mjs --updateMode <auto|remind|off>` does the same, where `<clone>` is the full path of your clone of CoalTipple.

**auto** (the version CHECK — the only token spend, standing-consented):
1. Read the newest published version from the repository's GitHub releases page or API. If only git is at hand, change to your home folder first and, only if that worked, run `git ls-remote --refs --tags --sort=-v:refname https://github.com/TheColliery/CoalTipple.git` there, in the same shell call. Never run it from the folder of the project you are working in. The first line is the newest; parse its trailing `vX.Y.Z`.
2. Compare to the installed version in `.claude-plugin/plugin.json` (the plugin cache copy, or the repo copy if working from source).
3. If a newer tag exists → OFFER (don't auto-run): `claude plugin update coaltipple@coaltipple` then `/reload-plugins`. If current → "up to date."
4. **Graceful fallback (no-external-assumption):** if `git ls-remote` fails, git is missing, or there is no network, say "Can't check for updates offline — update manually with `claude plugin update coaltipple@coaltipple` when you're back online" and stop. Never crash, never assume a version.

**remind** — nothing for the agent to do; the conductor already surfaced the free reminder line. (If invoked manually, run the **auto** check above on request.)

**off** — no update activity.
