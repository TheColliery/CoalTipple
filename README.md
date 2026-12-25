<div align="center">

# 🚂 CoalTipple

> A *tipple* is the sorting-and-rail-switching station of a coal mine—this one switches rails for prompts across models.

**A model/effort router for Claude Code**—delegate a task you *can* do but that is large and cheap *down* to a cheaper tier to save tokens, and hand a task beyond your reach *up* to a stronger tier for quality.

Not the cheapest router by claimed savings—a cross-provider or empirical router can point to a bigger number on someone else's benchmark. The real difference is MECHANISM, not degree: CoalTipple's `qualityBar` staircase is **inspectable and local**—the contract lives in `skills/coaltipple/SKILL.md`, the tier ladder and fall logic in `scripts/lib/classify.mjs`, the config in your own file, all readable in this repo—not an **empirical claim** measured on someone else's workload that you have to trust. Newer entrants like Not Diamond Code (announced 2026-08-04) report large self-measured savings (their own figure: 20–65%) on their own benchmarks; we make no comparable claim, and place no number beside theirs. One mechanism difference that IS verifiable by reading this repo: CoalTipple's routing decision runs entirely in the agent's own context on local files—zero external network calls for the decision itself—unlike Not Diamond Code's own-documented architecture, where a local proxy sends per-step derived metadata to a remote optimization service for every routing call. That is a property of HOW the decision is made, not a claim about which result is better.

![version](https://img.shields.io/github/v/tag/TheColliery/CoalTipple?label=version&color=blue)
![license](https://img.shields.io/badge/license-Apache_2.0-blue)
![status](https://img.shields.io/badge/status-live-brightgreen)
![SKILL.md](https://img.shields.io/badge/SKILL.md-open_standard-success)
![CodeRabbit Pull Request Reviews](https://img.shields.io/coderabbit/prs/github/TheColliery/CoalTipple?utm_source=oss&utm_medium=github&utm_campaign=TheColliery%2FCoalTipple&labelColor=171717&color=FF570A&link=https%3A%2F%2Fcoderabbit.ai&label=CodeRabbit+Reviews)

![Claude Code](https://img.shields.io/badge/Claude_Code-validated-brightgreen)
![Antigravity](https://img.shields.io/badge/Antigravity-non--actuating-lightgrey)
![Cursor](https://img.shields.io/badge/Cursor-candidate-orange)
![Codex](https://img.shields.io/badge/Codex-non--actuating-lightgrey)
![Gemini CLI](https://img.shields.io/badge/Gemini_CLI-non--actuating-lightgrey)
![Cline](https://img.shields.io/badge/Cline-non--actuating-lightgrey)
![Windsurf](https://img.shields.io/badge/Windsurf-non--actuating-lightgrey)
![Copilot CLI](https://img.shields.io/badge/Copilot_CLI-candidate-orange)
![claude.ai](https://img.shields.io/badge/claude.ai-non--actuating-lightgrey)

*Tier key: **non-actuating**—the platform cannot run CT's routing AS SHIPPED (most have no per-worker model-pick at all; on Antigravity, measured on agy 1.5.6 on 2026-11-12, a model can be named per spawn and an effort only through its `swarm` tool, but CoalTipple has no adapter for it—see the caution below) · **candidate**—a worker model-pick is documented but unverified live (monthly review, not a supported install). Further candidates (Zed · OpenCode · Devin · Kiro) are listed in [Install](#-install).*

[Benchmark](https://github.com/TheColliery/.github/tree/main/benchmarks/CoalTipple) · [Contributing](CONTRIBUTING.md) · [Changelog](CHANGELOG.md) · [Security](SECURITY.md) · [Privacy](PRIVACY.md) · [Releases](https://github.com/TheColliery/CoalTipple/releases)

**Docs:** [docs.thecolliery.org/tools/coaltipple](https://docs.thecolliery.org/tools/coaltipple)

**Part of [TheColliery](https://github.com/TheColliery)**—siblings: **[CoalMine](https://github.com/TheColliery/CoalMine)** (quality canaries) · **[CoalBoard](https://github.com/TheColliery/CoalBoard)** (consensus & debate board) · **[CoalHearth](https://github.com/TheColliery/CoalHearth)** (session warm-resume) · **[CoalFace](https://github.com/TheColliery/CoalFace)** (fan-out discipline) · **[CoalWash](https://github.com/TheColliery/CoalWash)** (memory defrag) · **[CoalLedger](https://github.com/TheColliery/CoalLedger)** (docs health) · **[CoalGob](https://github.com/TheColliery/CoalGob)** (OS-trash delete guard, PUBLIC BETA v0.1.0-beta.1).

</div>

---

> [!CAUTION]
> **Claude Code only.** CoalTipple's routing only actuates where an agent can pick a spawned worker's model + effort. Today that is **Claude Code**. **Antigravity does NOT ship CT.** Measured on agy 1.5.6 on 2026-11-12: a model can be named per spawn; an effort can be set per spawn only through its `swarm` tool, by a model name that carries the effort; `invoke_subagent` has no effort field. CoalTipple has no Antigravity adapter. Other platforms (Codex, Cursor, ...) are under monthly review.

---

## 🚂 What it is

A *tipple* is the sorting-and-rail-switching station of a coal mine. This tool switches rails for **prompts across models** (alongside [CoalMine](https://github.com/TheColliery/CoalMine)).

You are **main**. CoalTipple decides, per task, whether to:

| Direction | When | Why |
|---|---|---|
| **delegate-DOWN** | Task is mechanical and large | A cheaper tier does the bulk → **saves tokens** |
| **escalate-UP** | Task is beyond the current tier's competence | A stronger tier does it right → protects **quality** |
| **stay (route OFF)** | Task is small / no valid ranking | Bypasses routing to prevent overhead |

*Routing logic lives inside `SKILL.md`—the model reads and routes natively. No background daemon.*

---

## 🤖 Compatibility

* **Claude Code (validated live across the 2.1.x line):** Built Claude-Code-first and run end-to-end across all model tiers (Haiku, Sonnet, Opus). Routing degrades safe on any CC version—an unfamiliar model classifies strong, a failed spawn falls, and the platform resolves each alias to its current best model at spawn-time (the ranking is the alias floor + pins—nothing to enumerate).
* **Routing actuates on Claude Code only:** CT needs a platform where an *agent* can pick a spawned worker's model + effort. CC's Agent/Task tool takes a `model` param -- that is the requirement.
* **Subagent-capable != qualifies:** a platform must let the agent set a worker's model and effort, and CoalTipple must ship an adapter for it. On **Antigravity**, measured on agy 1.5.6 on 2026-11-12, a model can be named per spawn; an effort can be set per spawn only through its `swarm` tool, by a model name that carries the effort; `invoke_subagent` has no effort field. CoalTipple has no Antigravity adapter, so CT is gated to CC. Other platforms (Cursor · Zed · OpenCode · Devin · Kiro · Copilot CLI, …) are under monthly review—see Install → Other platforms for the current matrix.

### Surfaces

CoalTipple is **Claude-Code-only, by product judgement, not oversight**—the design needs a platform where an *agent* can pick a spawned worker's model *and* effort, and that is the requirement every surface below is checked against:

* **Claude Code (validated)**—the surface this room is built and dogfooded on; see the line above.
* **Cowork** runs a plugin's hooks and sub-agents, but this room has **not verified** it here: whether Cowork's own agent-spawn surface accepts a worker `model` parameter—the one thing routing needs—is unknown from this repo. Not claimed to work; not claimed to fail. Unverified, stated plainly rather than left silent.
* **claude.ai (chat)** loads only the skill's prose—there is no Agent/Task tool at all on that surface, so CoalTipple's routing has nothing to actuate through. See [Other platforms](#other-platforms--no-supported-install-routing-cannot-actuate) below for the full reasoning.

---

## 🚀 Install

CoalTipple installs on **Claude Code only**—routing actuates only where an agent can pick a spawned worker's model + effort, and Claude Code's `Agent`/`Task` tool is the one that takes a `model` parameter.

### Claude Code — plugin

```bash
claude plugin marketplace add TheColliery/CoalTipple
claude plugin install coaltipple@coaltipple
# Restart Claude Code to load the /coaltipple commands (stats | off | memory | update)
```

Optional per-project config override, first-found wins: `<project>/.claude/coal/coaltipple.json` → `.agents/coal/coaltipple.json` → `.gemini/coal/coaltipple.json` → two deprecated legacy paths (`.claude/.coaltipple.json`, then `.coaltipple.json` at `<gitroot>`, unless the path is your own global config file, the one in force or the one in the default settings folder; see Configure below).

### Other platforms — no supported install (routing cannot actuate)

To use the file-copy installer, clone the repository anywhere: `git clone https://github.com/TheColliery/CoalTipple`. A named agent's files land under the folder the command is run from, so run the installer from your own project, by the clone's path: `node <clone>/scripts/install.mjs <agent>`. The one exception is `claude`, which installs into `~/.claude/skills` and seeds the global settings whatever folder the command is run from (`scripts/lib/targets.mjs`). Given a path outside your home folder, the installer puts its project files in that path's parent folder, unless a `.git` you own marks a repository above the path or in the path's own folder. On Windows no `.git` outside your home folder is yours, so the parent folder is always used there. To keep a repository's top folder as the project folder, give the installer a path inside your home folder; where you run the command does not decide it.

No other agent is a supported install. `node <clone>/scripts/install.mjs <agent>` can copy the skill into another agent's skills folder (the `TARGETS` map in `scripts/lib/targets.mjs`), but routing cannot actuate there: most have no worker model-pick at all, and on Antigravity, measured on agy 1.5.6 on 2026-11-12, an effort can be set per spawn only through its `swarm` tool and CoalTipple has no adapter for it (see [Compatibility](#-compatibility)). A copy installed there will not route, and a weak model may claim a delegation it cannot perform. For that reason `scripts/install.mjs all` installs only into agents where routing can actuate, which today is none besides Claude Code (whose install is the plugin), so it installs nothing and says so; naming another agent explicitly still copies the skill but prints a warning on stderr that routing cannot actuate there.

Two `TARGETS` keys are not named elsewhere in this README: `amp` and `goose`. Both copy into `<cwd>/.agents/skills`, the folder `codex` uses. A name that is not a `TARGETS` key, such as Antigravity, Zed, OpenCode, Devin or Kiro, is not an error: `install.mjs <name>` takes it as a path, copies the skill to `<cwd>/<name>/coaltipple`, seeds the project files at the git root above that folder or, with no git root, in the current folder, prints no warning about routing, and exits 0. Naming one of those agents therefore installs a folder of that name under the current directory.

A file-copy install (any target above, not the plugin) has no updater. The update check, `/coaltipple:update`, belongs to the Claude Code plugin. To update a file-copy install, pull the clone, then from your project run `node <clone>/scripts/install.mjs <target>` again. A clone follows `main`, not a release tag: pulling brings whatever `main` holds, which can be ahead of the latest release; that run replaces the installed folder only under the rule in "Reinstall and uninstall keep what they cannot prove" below.

**Reinstall and uninstall keep what they cannot prove.** The installer records each skill folder it wrote in `~/.claude/coal/coaltipple/install-record.json`. A reinstall replaces `<dest>/coaltipple` only when that record proves CoalTipple wrote it, or when the folder's files are byte-equal to the shipped skill and the record does not yet name that folder. Any other folder, such as one you edited, is kept: a `[kept]` line names it, says to remove the whole folder or move it aside and run again, and the run exits 1. `--uninstall` removes only the folder the record names, or an empty one; a byte-equal folder the record does not name is kept, with the same exit 1. To hand a kept folder back to the installer, remove or move the whole folder, then run the command again. An install works in a folder it creates itself, `<dest>/.coaltipple-install-<16 hex>`, and removes it when the run ends; a folder that an interrupted run left behind is cleared by the next run, which first puts back the earlier install if that run had moved it aside. When the install record cannot be written, the work folder is still removed at the end of the run, but one that an interrupted run leaves behind stays, because nothing then proves it is the installer's. Since 1.8.9 it never touches a folder of yours named `coaltipple.new` or `coaltipple.bak`. Two of your runs on the same target do not overlap (the stale-lock residue below is the exception): each takes a lock under `~/.claude/coal/coaltipple/locks/` first, and a run that finds another one still running changes nothing, prints a `[busy]` line and exits 1; a lock left by a run that was killed is cleared by the next run. If that lock cannot be taken, the run refuses: a `[refused]` line names the lock folder, the run exits 1 and changes nothing. A lock that a Windows volume refuses for a transient reason (EPERM, EBUSY or EACCES) is retried for up to 10 seconds before the run refuses; a lock another live run holds refuses at once. Since 1.8.19 every write to the install record re-reads it under a short-held `record.lock` in that same folder and changes only the entry or work folder that run owns, so two runs on different targets cannot drop each other's record entry. The stale-lock takeover has a stated residue: a lock whose owner is over 30 minutes old can be taken over while that owner is still alive; a run killed during a takeover leaves a claim file that nothing sweeps; and a takeover that lands between a record save's check and its write is not seen by that save, which can then lose its entry. If another run holds that lock for 10 seconds, or the lock cannot be taken for another reason, an install is refused before anything is swapped: the target and the record stay as they were, and the run prints a `[busy]` or `[refused]` line and exits 1. That refusal covers the install's first record save; a save made after the swap, and an uninstall's save, print a `[warn] could not write the install record` line and exit 1 instead, and the stated limit below covers the folder they leave. The same refusal applies when the install record exists but cannot be read (empty, damaged, a link or a folder, or over 1 MiB): an install stops before anything changes, because writing a new record over it would forget every other target; move that file aside and the next run starts a new record. A refused install seeds nothing either: no global config, shared ranking, project settings or conductor copy is written. This holds when the record cannot be read and no folder of this skill is there, or the folder is byte-equal to the shipped skill. When the folder's files differ, the keep path answers first (a `[kept]` line, exit 1) and the run still seeds, by design. When the record cannot be read, an uninstall keeps a non-empty folder and exits 1; an empty folder is removed as before. The one exception to "stay as they were" is an interrupted earlier install of the same target: its work folder is still put back first, so the target can already hold that earlier install before the refused run changes nothing else. A record write that fails after the swap leaves the new folder recorded with the old hashes; the next install or uninstall then reports `[kept]` for it until the folder is removed or moved aside (a stated limit, not yet fixed). A file-copy install no longer copies `skills/coaltipple/evals/`, the same as the plugin dist, and its folder proof leaves that folder out too.

* **Antigravity**—**does not ship CT.** Measured on agy 1.5.6 on 2026-11-12, by reading the live tool schema in three rounds and running one spawn: a model can be named per spawn (`invoke_subagent`'s `Model` tier: `inherit`, `flash_lite`, `flash`, `pro`; the `swarm` tool's named model); an effort can be set per spawn only through `swarm`, by a model name that carries the effort (such as `gemini-3.8-flash-low`); `invoke_subagent` has no effort field. CoalTipple has no Antigravity adapter, so a copy installed there does not route.
* **Codex · Gemini CLI · Cline · Windsurf**—no worker model-pick → not supported.
* **Cursor**—reports a worker `model` param but it is **unverified**; a monitored candidate under monthly review (verify the spawn schema first), not a supported install today.
* **Zed · OpenCode · Devin · Kiro · Copilot CLI**—**candidates—docs-verified 2026-07-13; a live spawn-schema verify on a real install is REQUIRED before any adapter** (the Antigravity burn rule: docs-claimed ≠ actuating). What the docs show: Zed `agent.subagent_model` · OpenCode per-agent `model` (`provider/model-id`) · Devin subagent `model` frontmatter (+ an Adaptive auto-router) · Kiro a subagent model attribute · Copilot CLI **partial** (a profile pin works, but the Task-tool `model` param has an open upstream bug and a cost-guard silently downgrades sub models).
* **Adapter design, locked ahead of any verify:** pre-provisioned pins—define per-tier pinned subagents (the Codex pattern: per-agent config files carrying a pinned model), so routing = picking the agent, no per-spawn model param needed; it ships only after a live schema verify on a real install.
* **claude.ai**—see [Surfaces](#surfaces) above: no Agent/Task tool exists on that surface, so a routing skill has nothing to actuate through.

### Verify (from clone)

Run these from the top folder of your own clone of CoalTipple.

```bash
node scripts/verify.mjs   # validates config, schemas, plugin files
node scripts/test.mjs     # runs zero-dependency unit tests
```

---

## 🎛️ The Two Knobs

Routing adjusts **two independent knobs** (always raise effort before tier):

| Knob | Axis | Scale |
|---|---|---|
| **TIER** | *correctness*—which model | Coarse (`low < mid < heavy < reasoning`) |
| **EFFORT** | *size*—output volume / iteration | Fine-grained (`low → max`) |

* TIER tracks **difficulty/sensitivity**; EFFORT tracks **output size**. A short cryptographic function wants a high tier but low effort. A large mechanical template wants a cheap tier but high effort.

### The qualityBar Staircase

`qualityBar` (0–100, default **60**) defines the acceptable quality threshold:
1. The task's **grade** picks the starting tier (cheapest possible).
2. The worker runs, and output is verified against the task contract.
3. **Passes → done. Fails → climb one rung.** Out of attempts/fails hard → jump to top tier.
* Tune `qualityBar` by risk: raise (~85) for critical logic; lower (~45) for quick drafts.
* This is the inspectable, local mechanism named above—the contract and the code that implements it live in this repo, not a benchmark number you have to trust.

---

## 🛡️ Routing the Work Safely

* **No Down-Delegation for Sensitive Tasks:** Cryptography, auth, payments, and security paths, and a prompt containing the word `auth` or `security`, also inside a hyphenated name or a file name, are forced to the `heavy` tier based on keywords. They never fall to cheap tiers, even under quota limits—and a `modelTiers` pin naming a known-weaker model (e.g. `haiku`) can never satisfy that floor either.
* **Overhead Floor:** Tasks below `delegateMinLines` (default 120) stay on main to avoid spawn overhead.
* **Prose Preservation:** User-facing writing and translation stay on main to protect voice.
* **Verify, Do Not Eyeball:** Output merges require passing objective checks (`qaOnMerge`: strict/standard/off).
* **Workers are Leaves:** By policy a worker is given a bounded task contract and returns to main rather than spawning its own workers—routing stays depth-0 whether or not the platform allows nesting.

### Damage Control

* **Isolation:** Uses git worktree-isolation (or local `.claude/.coaltipple/proposed/` sandbox with `state.json` journaling) to protect files from mid-run failures.
* **Rate Limits:** Automatically falls back to the next available tier on limit-hits, but never below a sensitive task's minimum tier.
* **Side Effects:** Commands with external side-effects (e.g. bash mutations, commits) are never delegated.

---

## 🔒 The Lock — Safe Routing States

The Lock guarantees CoalTipple is only ever in one of two states: *routing correctly* or *routing off*.
* **Always Buildable:** The ranking is the alias floor `haiku < sonnet < opus < fable` (→ `low/mid/heavy/reasoning`; `reasoning` = `fable`, the top rung above opus—a real-money spawn that is consent-gated, see `fableConsent`) overlaid with your `modelTiers` pins—a constant, no enumeration. Unknown models default to `heavy`.
* **Validity-Gated:** Checks ranking schema, hash, and completeness before writing.
* **Fails Safe:** Bypasses routing if the model ranking is broken.
* **Spawn-Time Resolution:** The platform resolves each alias to its current best model at spawn-time, and a failed spawn falls to the next available tier—so the floor never goes stale and there is no refresh cadence.

---

## 🧠 Memory Anchor

Workers start context-fresh. A **memory anchor** file gives a fresh worker project context.
* If `contextFiles` is empty, CoalTipple auto-loads `CLAUDE.md` / `AGENTS.md`. Your own `contextFiles` entries always count; a project's entry counts only when its real path is inside that project. An entry spelled with `..` is not counted. Where the agent reads the two files itself, it follows these rules as instructions.
* Offers once to set up an anchor on new projects. Manage manually via `/coaltipple memory`.

---

## Commands

| Command | What it does |
|---|---|
| `/coaltipple` | Manually load the routing contract for this turn (routing is normally automatic via the hook; useful after `/coaltipple off`) |
| `/coaltipple stats` | Approximate token savings + delegate-down / escalate-up activity this session |
| `/coaltipple off` | Turn routing off for this session—work as a normal single agent |
| `/coaltipple memory [on\|off\|set <file>]` | Set up or change the memory anchor a fresh worker reads |
| `/coaltipple update` | Check for a newer CoalTipple version and offer to apply it, or set how updates are handled |

---

## 🧪 Try it

Three real prompts, put through the shipped grader so nothing below is invented—`node <clone>/scripts/grade-task.mjs --prompt "<text>" [--size-units N]` prints `grade()`'s own verdict as JSON, plus the `suggestedModel`/`modelSource` metadata read from the local ranking—advisory-only, and never touches effort or a routing decision. Run these from the top folder of your own clone of CoalTipple, where `<clone>` is that folder's full path:

| Prompt | Command | Output |
|---|---|---|
| **delegate-down** (mechanical bulk) | `node <clone>/scripts/grade-task.mjs --prompt "Rename the userId field to accountId across the codebase and update every call site" --size-units 400` | `{"grade":2,"tier":"low","reasons":["content: 400 units"],"sensitive":false,...}` |
| **escalate-up** (real difficulty) | `node <clone>/scripts/grade-task.mjs --prompt "Prove this numerical algorithm converges by working through the formal mathematical proof step by step"` | `{"grade":5,"tier":"reasoning","reasons":["keyword math(5):mathematical proof"],"sensitive":false,...}` |
| **sensitive, never-down** | `node <clone>/scripts/grade-task.mjs --prompt "Write the function that verifies an auth token signature before granting access"` | `{"grade":4,"tier":"heavy","reasons":["keyword security(4):auth"],"sensitive":true,...}` |

The grader only decides the *starting* tier from the prompt text—everything past that point is `SKILL.md`'s behavior, not something this table observed: a delegate-down grade like the first row routes the mechanical bulk to a cheaper worker; the sensitive third row can still climb the staircase but never falls below its graded `heavy` start; and a climb that reaches the fable rung is told by the skill to stop at a consent ask before it spends real money (an instruction the agent follows, not a machine gate)—unless you answered always (answer three in your own config file, or answer two for this folder).

**Turn it off:** `/coaltipple off` disables routing for this session only. `enableRouting: false` in this project's `.coaltipple.json` disables it for the whole project. The skill is ordered to read the merged config and check these off-states before its first step, including when you run `/coaltipple` yourself; that is an instruction the agent follows, not a plugin check (see the 1.8.17 entry in CHANGELOG.md for the measured figures).

---

## ⚙️ Configure

Everything is tunable in `.coaltipple.json`—a global `~/.claude/.coaltipple.json` overlaid per key by the first-found project config (`<gitroot>/.claude/coal/coaltipple.json` → `.agents/coal/coaltipple.json` → `.gemini/coal/coaltipple.json` → deprecated `.claude/.coaltipple.json` → deprecated `.coaltipple.json`; project wins per key, except that your own switch-offs and protections hold: a project file can only lower `enableRouting`, `mode`, `updateMode`, `fastModeOnLatencyRequest`, `gitRecoveryBoundary` and `memoryOffer`, and its entries in `disableRouting`, `sensitivePaths`, `hotKeywords` and `keywords` are added to yours), so you can **tune or shut off a globally-installed skill per project** (off-switch: `enableRouting: false`)—a skill you don't need in a given project stops loading (and burning tokens) there. Ships zero-config with optimal defaults. The high-impact keys:

| Key | Default | What it does |
|---|---|---|
| `enableRouting` | `true` | Master routing switch |
| `mode` | `auto` | Direction: `delegation` (down) \| `escalation` (up) \| `auto` \| `off`. A value of your own outside these four reads as `off`, and the session start says so. |
| `qualityBar` | `60` | Quality threshold (0–100) for the staircase—raise (~85) for critical logic, lower (~45) for quick drafts |
| `delegateMinLines` | `120` | Minimum task size below which down-delegation is skipped (spawn-overhead floor) |
| `fableConsent` | `false` | The top-tier (fable rung, real money) consent. `false` (the default) = the session asks before a fable-family worker. At a prompt where the routing hook prints a `fable:` line that says ASK, the four answers are: this once, nothing stored (recommended); always in this project; always in every project, including repositories you clone later (real money each time); no. Where the folder's real path cannot be read, answer two is left out. Where that prompt has no such line (hooks off, another platform, a hook that printed nothing), the session offers only this once and no, and writes nothing. "This project" is the folder the session started in; after a move to another folder with `/cd`, the folder the hook reads is not measured. Answer two is kept in your own store, `~/.claude/coal/coaltipple/fable-consent.json`, keyed by the folder's real path; answer three is `fableConsent: true` in your own config file. `"never"` = no fable-family worker; the route stays at the rung below fable. A project file may set only `false` or `"never"`: a `true` there counts for nothing, so what decides is your own config file and your answer for this folder, and with neither the session asks. `configure.mjs --project --fableConsent true` writes nothing and refuses. The session-start text decides nothing: it states the four answers as rule text, and the line printed at each prompt decides alone. Each prompt reads only its own line. Earlier ALWAYS lines stay in the conversation and are read as prose only; a compaction summary can restate one as prose; another plugin's line is ignored by the agent's reading, not by a machine. Each config file is read up to 1 MiB, and the hook matches only its own built-in keyword lists against the prompt. With a 1 MiB project config and a 200,000-character prompt, the real hook printed its line in under 1 second in every measured run on the maintainer's machine. The question is the agent's to ask: a hook that fails silent leaves the question as the default, and no machine gate stands on the spawn. A project file that cannot be read adds no key and the question is asked, your own `never` still holding. To be asked every time, write `"fableConsent": false` in your own file (`~/.claude/.coaltipple.json`). |
| `modelTiers` | unset | Optional pins overlaying the alias floor, read from your own config file only (a project file's pins are not counted; where the agent reads the two files itself, it follows that as an instruction) (e.g. `{ "reasoning": ["future-top-model"] }`)—the one human override for a model the agent cannot see; an unavailable pin falls safely down the ladder at spawn-fail. A vendor can retire a pinned model: its spawn then fails and the route falls to the next model in that tier or below, one failed spawn per route. A pin takes effect, or stops, only when the ranking is next built, so after you add, change or remove a pin, delete `~/.claude/coal/coaltipple/ranking.json` (under `CLAUDE_CONFIG_DIR` when set); the next route that spawns rebuilds it from the alias floor and your current pins. A name may use letters, digits and `._:@/[]-` only (first character a letter or digit); any other name is refused |

Full key reference: every key + default lives in [`scripts/lib/config-schema.mjs`](scripts/lib/config-schema.mjs) and the commented template [`platform-configs/.coaltipple.json`](platform-configs/.coaltipple.json)—or run `node <clone>/scripts/configure.mjs --help`. A config file over 1 MiB (1,048,576 bytes), or one that grows past that size while it is being read, is never read in full: the conductor names it as `(too large)` in its UNREADABLE line and skips it, a `configure.mjs` write stops without touching it, and `configure.mjs --list` prints `Skipped <file>: larger than 1048576 bytes, read as absent.` For your own file it prints `so your own file counts as off` instead, and the session start names it (routing off, never its content).

**`<gitroot>`** is the session's start folder, or the nearest folder above it that holds a `.git`. A search that starts inside your home folder never goes above it. Inside it, the nearest `.git` counts. Outside it, a `.git` above the start folder counts only when you own it: you must own both that folder and its `.git`. The start folder's own `.git` always counts. If your home folder is the top folder of a disk, every folder counts as outside it. On Windows no owner can be read, so outside your home folder only the start folder's own `.git` counts. To use a repository's config, start the session at its top folder, the one with the `.git`.

**Deprecated project-config paths.** `<gitroot>/.claude/.coaltipple.json` and `<gitroot>/.coaltipple.json` are read (in that order, after the three canonical paths, unless the path is your own global config file, the one in force or the one in the default settings folder), so nothing that worked stops working, but both are deprecated. Move the file to `<gitroot>/.claude/coal/coaltipple.json`, or run `node <clone>/scripts/configure.mjs --project <key> <value>` from the project, which writes the canonical file (seeded from the legacy one when it does not exist yet). **A legacy file the tool did not read is never deleted:** it is renamed aside to `<path>.superseded` (numbered on a collision) with its contents kept, so a mistake costs a rename, not a file, and only the one legacy file it read as the seed is moved aside too, to `<path>.bak` beside it, never deleted; each path moved is printed, and a `.superseded` file is yours to keep or delete. The run says where that `.bak` is and whether it replaced an earlier one. The backup is yours to keep or delete; nothing sweeps it. The migration reads the backup back and compares it with what it read: if the legacy file changed after that read, the change is in the backup, one warning line says the new config does not include it, and the run exits 1. A write made after that read-back is not seen by the run, though its bytes are still in the backup. If the move is refused, the run says whether the legacy file is still there (unchanged, exit 1), is gone because another program removed it after it was read (no backup, exit 1), or could not be checked (nothing is claimed about it, exit 1). If the backup cannot be read back, for example a directory or a link at its name, or a file over 1 MiB, the run warns that it could not compare the backup and exits 1; nothing is deleted. After the legacy file it read is moved to `.bak`, the run prints one line that begins `If git tracks`, telling you to commit its removal if git tracks it. Your own global settings file is never taken for a project's old one, and it stays where it is. A settings file that is not valid UTF-8 is refused by name: `configure.mjs` writes nothing and exits 1. A config, or a `.bak` path, that is read-only (no write bit) is refused by name before anything is written: the run prints `read-only; nothing was written`, leaves the bytes and mode as they were, and exits 1. `node <clone>/scripts/install.mjs --reset`, run from the project, likewise writes the canonical file, never a legacy path, and renames every legacy file aside. **Window:** deprecated as of 1.6.0 (a MINOR release), removable no sooner than the next MAJOR release, never on a calendar. **Owner of the migration:** this repo (CoalTipple). **Where you are told:** here and in the [CHANGELOG](CHANGELOG.md)'s `### Deprecated` entry, plus one runtime line: when a legacy file is the one that was read, the conductor's session-start message carries a single `LEGACY:` note, and a config sitting at a path CoalTipple never reads (ten fixed near-miss spots under the git root, no directory crawl) is named with an `IGNORED:` line instead of being silently skipped. **A candidate that exists but cannot be read as a config at all**—malformed JSON, a directory, a permissions error, or valid JSON that is not an object—gets a third line naming why: `UNREADABLE: <path> exists but is not a readable config (<reason>); it was skipped — canonical = .claude/coal/coaltipple.json`. A config file of your own that is there and cannot be read is not this line: routing is off, and the session start prints the OFF line in its place, naming the file and the reason, never its content. Save it as JSON in UTF-8, or delete it for the defaults. A project file that is there and cannot be read adds no key, and the top-tier question is asked; your own `never` still holds. **All three lines—`LEGACY`, `IGNORED`, `UNREADABLE`—appear at session start only, never per prompt, and not at all while routing is off.** **No louder warning is coming:** the hook may speak only through three sanctioned surfaces (Phoenix Commandment #13), and the session-start context is one of them; a stderr warning or console nag is not, so it does not exist.

**Project config folders must be real directories.** If `.claude`, `.claude/coal`, `.agents/coal`, `.gemini/coal` or `.claude/.coaltipple` (or the config file itself) inside the project is a symlink or junction, the conductor reads that project config as absent, and the top-tier question is asked unless a project file ahead of it in the order was read (your own `never` still holds, and a deprecated-path file or folder that leads to your own global settings file counts as no project file), and `install.mjs` and `configure.mjs` refuse to write through it (a message on stderr, a non-zero exit, nothing written). Keep those folders real directories inside the project (a dotfile manager that links them will hit this). A real folder spelled with a different case (`.Claude`) on a case-insensitive volume is refused too, which is the safe direction. The global `~/.claude` config is not affected. A project config file swapped for a link or another file after its check is refused the same way (since 1.8.14): the conductor reads it as absent, and the top-tier question is asked, and `configure.mjs` prints `Error: cannot read/parse config` with the reason and exits 1, writing nothing. A folder on the way to the config swapped for a link after the folder check is a named residual (SECURITY.md).

---

## 🔧 Troubleshooting

* **First check:** is routing running at all? `enableRouting: false` (global or project) turns it off entirely; `/coaltipple off` turns it off for just this session.
* **State lives in files you can read** (same paths [Privacy](PRIVACY.md) documents): the config—`~/.claude/.coaltipple.json`, overlaid by the first-found of `<gitroot>/.claude/coal/coaltipple.json` → `.agents/coal/coaltipple.json` → `.gemini/coal/coaltipple.json` → the two deprecated legacy paths (see Configure)—and the model ranking at `~/.claude/coal/coaltipple/ranking.json`. A missing or broken ranking is rebuilt on the spot from the alias floor; only if it genuinely cannot be built does routing go off (see [The Lock](#-the-lock--safe-routing-states)).
* **A worker spawn failing** falls to the next available tier on its own (see [Damage Control](#damage-control))—no action needed unless every tier is unavailable, in which case the route hands back.

## Known issues

* **Upgrading from v1.8.26 or earlier.** If you answered "always" before, the session asks once more, and your answer is now kept in your own store or your own config file. A `fableConsent: true` in a project file counts for nothing.

## 🗑️ Uninstall

Removing the **plugin** (`claude plugin uninstall coaltipple@coaltipple`) removes the skill, the conductor hook, and the four `/coaltipple` commands—the platform's own plugin-cache install, gone in one step.

Removing a **file-copy install** by deleting its `coaltipple/` skill directory removes only the skill. `node <clone>/scripts/install.mjs --uninstall <agent>`, run from the project, removes that directory when the install record names it, or when the folder is empty whether or not a record names it; a folder that holds files no record names is kept and the command exits 1 (see Install). The conductor hook and its helper it seeded at `<gitroot>/.claude/.coaltipple/hooks/`, `coaltipple-conductor.js` and `project-root.cjs`, are separate files outside that directory and are not touched—delete them by hand too if you wired the conductor into your own settings.

Neither path removes, and neither ever has removed, your state—by design, so a reinstall recovers exactly where you left off:

* the config files (`~/.claude/.coaltipple.json` and any per-project override)
* the model ranking (`~/.claude/coal/coaltipple/ranking.json`)
* the self-update stamp (`~/.claude/coal/coaltipple/update-check`)
* the per-project `<gitroot>/.claude/.coaltipple/` directory (`proposed/` sandbox, `state.json` journal, and—for a file-copy install—the `hooks/coaltipple-conductor.js` and `hooks/project-root.cjs` copies named above)

Delete these by hand if you want a clean slate—they are plain files under `.claude/`, nothing hidden.

## More

[Privacy](PRIVACY.md) · [Security](SECURITY.md) · [Issues](https://github.com/TheColliery/CoalTipple/issues)

---

## Permissions

* **Reads** its own config/ranking and your project; **writes** only its own scratch state (a ranking cache, an update-check stamp)—never a target file.
* **The one defining right:** picking the model a spawned worker runs at—the whole mechanism. A worker gets strictly LESS: a bounded task contract, no re-spawning, no shell/network of its own.
* **Never** network, exec, or delete by itself; **is told to ask before spending real money** on the fable rung (an instruction the agent follows) unless you answered always, in your own config file or for this folder (a project file's `fableConsent` cannot answer it; see the Configure table), and it asks before anything else beyond read+scratch—you, main, execute it on your own tools.

Full series matrix + the must-fail set: [Permission Matrix](https://github.com/TheColliery/.github/blob/main/PERMISSION-MATRIX.md)

---

## 📊 Benchmark

We evaluate the **final output correctness** after the main escalates one rung, and the **token savings** of delegating mechanical bulk down—each dated, on small honest samples, in the linked record so a copied number cannot drift.

* **ON-vs-OFF (paired, 2026-07-03, v1.0.23):** the same 4 tasks at every tier (36 runs, K=3, Haiku 4.5/Sonnet 5/Opus 4.8)—**routing ON scored 4/4 task quality on both baselines; OFF scored 3/4 on both, failing a DIFFERENT task each** (an Opus main fails the boring spec's letter; a Sonnet main fails the sensitive legal nuance). From an Opus main ON is also **~23% cheaper** (cost = mean `subagent_tokens` × representative output rates of $5/$15/$25 per MTok, fetched 2026-06-19/30, not metered billing; ON and OFF are derived from the routing table over the same 36 worker runs); from a Sonnet main it is cost-neutral and removes a liability-shifting translation error.

Full harnesses, per-task scoring, the quality-vs-tier matrix, routing-savings history, and every honest-scope caveat live in the series umbrella: [`TheColliery/.github/benchmarks/CoalTipple`](https://github.com/TheColliery/.github/tree/main/benchmarks/CoalTipple) ([RESULTS.md](https://github.com/TheColliery/.github/blob/main/benchmarks/CoalTipple/RESULTS.md) · [ROUTING-SAVINGS.md](https://github.com/TheColliery/.github/blob/main/benchmarks/CoalTipple/ROUTING-SAVINGS.md)).

---

## 🧭 Part of TheColliery

CoalTipple is the series' model/effort router, and it shares its engineering doctrine with seven siblings:

* [CoalMine](https://github.com/TheColliery/CoalMine)—quality canaries
* [CoalBoard](https://github.com/TheColliery/CoalBoard)—consensus & debate board
* [CoalHearth](https://github.com/TheColliery/CoalHearth)—session warm-resume
* [CoalFace](https://github.com/TheColliery/CoalFace)—fan-out discipline
* [CoalWash](https://github.com/TheColliery/CoalWash)—memory defrag
* [CoalLedger](https://github.com/TheColliery/CoalLedger)—docs health
* [CoalGob](https://github.com/TheColliery/CoalGob)—OS-trash delete guard (PUBLIC BETA v0.1.0-beta.1)

Install one, it stands alone; install all, they compose without conflict.

That doctrine: Phoenix-13 hooks (zero-dependency, no network, fail-silent, no child processes, deterministic), single-source-of-truth config schemas, and a strict no-overkill discipline—full series at [TheColliery](https://github.com/TheColliery).

Zero-dependency, offline by default, no API keys—"by default" because the consent-gated self-update check (`/coaltipple:update`) goes online; the hook never does.

## 📄 License

Apache License 2.0. See [LICENSE](LICENSE) for details.
