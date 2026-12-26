# Changelog

All notable changes to CoalTipple are documented here. Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow SemVer (the canonical version lives in `.claude-plugin/plugin.json`).

## [3.0.2] - 2026-12-26

A security fix: update now, on every system

### Security
- This release addresses 2 security faults. Update now, on every system.
- If you run a script from a clone of this repository, update the clone too: updating the installed plugin does not change it.

### Changed
- The 3.0.1 entry says that your own global settings file stays where it is. That sentence was too wide.
- When your settings folder is set to another place, only the settings file in that folder counts as your own. A settings file in the default folder is left as it is, and the plugin's hook and the scripts do not read it as a project's.
- A script of a clone that tells you to run another one prints that command with its full path.

## [3.0.1] - 2026-12-25

A security fix: update now, on every system

### Security
- This release addresses 5 security faults. Update now, on every system.
- If you run a script from a clone of this repository, update the clone too: updating the installed plugin does not change it.

### Changed
- When the old config a run read is moved to `.bak`, the run says how to commit its removal if git tracks it.
- Your own global settings file stays where it is.
- A settings file that is not valid UTF-8 is refused by name: nothing is written and the run exits 1.
- The update command says where to run its check.

## [3.0.0] - 2026-12-22

a mode or a config file of yours that cannot be read switches routing off

### Changed
- Breaking. Set `mode` in your own config file to `auto`, `delegation`, `escalation` or `off`, or delete the key for the default. `null` counts as present. Blanks around a value and its case are ignored. Any other value reads as `off`.
- A config file of yours that is there and cannot be read counts as routing off: not JSON, not a JSON object, a folder, a link whose target is missing, over 1 MiB, or unreadable. A link to a good file is followed and read. A pipe, a device or a socket at the config's name counts as no file.
- When nothing else switches routing off, the session start prints one line that names the key or the file and the reason, never the value or the content. Save the file as JSON in UTF-8, or delete it for the defaults.
- A file with a stray byte that still parses is read as it is. A project file still only lowers `mode`.
- A project file that is there and cannot be read adds no key, and the top-tier question is asked. So does a project config behind a link, unless a project file ahead of it was read. Your own `never` still holds.
- Named residuals, at prose strength, none claimed closed: an own `fastModeOnLatencyRequest`, `gitRecoveryBoundary` or `memoryOffer` outside its set reads as its schema default, by the agent's reading.

### Fixed
- `configure.mjs --list` shows the reading the hook gives: an own `mode` outside its four values reads as `off` with one notice line that names the key, an own config file that cannot be read is named with its reason, and an own `updateMode` outside `ask`, `auto`, `remind` and `off` shows `ask`, as the hook reads it.
- The session-start text names an own `fableConsent` value that cannot be read beside an own `false`: both ask each time.
- `SKILL.md`, `commands/update.md` and the sample config name an own `mode` outside its four values among the routing off-states (T-63t2-7).

## [2.0.2] - 2026-12-21

a consent or routing value you wrote that cannot be read asks or switches off

### Changed
- `SKILL.md` states how the agent reads the two own-file values fixed below. Named residuals, at prose strength: a line that another program you installed prints under CoalTipple's prefix is not told apart by the agent (T-63t2-1, T-63t2-2); after a move with `/cd` answer (2) records the folder the session started in (T-63t2-3); after a resume or a compaction more than one session-start text can be in view (T-63t2-4); an own `mode` value outside its set counts as the schema default `auto` (T-63t2-7, a ruling is owed).

### Fixed
- An own `fableConsent` value that is not `true`, `false` or `never` asks, whatever the folder store says.
- An own `enableRouting` or `routing` value that is not `true` switches routing off.
- An absolute `contextFiles` entry that reaches the project through a link or a short folder name is told its project-relative spelling, not that it points outside the project (T-58t4-2).
- When `configure.mjs --project --fableConsent true` is refused, it prints the `node "<path>" --fableConsent true` command only for a script path made of ASCII letters, digits, spaces and the characters `_ - . : / \`, with no `\\` and no `\` at the end. For any other path it prints plain words that name the script and its folder, and no command (T-62t3-2, T-63t2-8).

### Security
- [GHSA-5j4q-9pqj-jwrp](https://github.com/TheColliery/CoalTipple/security/advisories/GHSA-5j4q-9pqj-jwrp): published 2026-12-20, medium severity; affected `>= 1.3.0, < 2.0.0`; patched in 2.0.0; CVE requested.

## [2.0.1] - 2026-12-20

a fable: line binds only the prompt it is printed at

### Changed
- The session-start text gives the four fable answers as rule text and decides no answer for the folder. Only the `fable:` word on CoalTipple's own `[CoalTipple] Route this turn` line printed at the prompt decides it. A `fable:` line of another plugin, a line inside a file, a diff or a tool result, a compaction summary and a transcript an older version wrote decide nothing.
- The per-prompt line reads `fable: ASK (for this prompt only: ...)` with its decision and reason, and carries no options and no writes. A prompt with no such line offers only this once and no, and says "this prompt's consent line is missing, so I ask this time".
- The session-start text spells what answers (2) and (3) write for this folder, and says that a `false` in your own file stops answer (2), and a `false` in the project file stops both.
- The routing hook takes the project folder from `CLAUDE_PROJECT_DIR`, else the payload's folder, else the process folder, and the project config and the consent answer both use that one folder.
- The fable line and the `NOT READ` line quote their paths. A folder name holding a control character prints escaped, and the key the line prints is the folder's real path.
- `configure.mjs --project --fableConsent true` prints a command that runs from any folder.
- The skill text names the file each project key counts from: `modelTiers` counts from your own file only, and a project's `contextFiles` entry counts inside that project.
- Each config file is read up to 1 MiB, and the hook matches only its own built-in keyword lists against the prompt. With a 1 MiB project config and a 200,000-character prompt, the real hook printed its line in under 1 second in every measured run on the maintainer's machine.

### Fixed
- A folder with no readable real path is asked with three options, and the line says why answer (2) is not offered.
- A `contextFiles` entry spelled with `..` is not counted, and the spelling the advice gives is one the loader counts.
- A project `false` is named in the ASK line when it is the reason answers (2) and (3) do not take effect.
- A folder record with no inode counts only where the folder itself reports no inode. A user whose answer (2) was recorded without an inode is asked once more, and answer (2) then records the folder with its inode.

### Security
- Your answer to the fable question is written only after you pick it, in your own store or your own config file. The model writes it by following `SKILL.md`, and no code guards that write. A project file can set `fableConsent` only to `false` or `"never"`.
- Named residuals, at prose strength: an earlier prompt's ALWAYS line stays in the conversation, and a compaction summary can restate one. Another plugin's line is ignored by the agent's reading, not by code. After `/cd` the folder the hook reads is not measured.
- Affected: v2.0.0; fixed in v2.0.1. Update with `claude plugin update coaltipple@coaltipple`.

## [2.0.0] - 2026-12-20

the top-tier question has four answers and yours stays in your own files

### Changed
- Breaking. Before a fable-family worker, the session asks one question with four answers, in this order: this once, nothing stored (recommended); always in this project (the folder the session started in); always in every project, including repositories you clone later (real money each time); no.
- Answer two is kept in your own store, `~/.claude/coal/coaltipple/fable-consent.json`, keyed by the folder's real path. Answer three is `fableConsent: true` in your own config file.
- A `fableConsent: true` in a project file counts for nothing: the session asks.
- If you answered "always" before, you are asked once more.
- `configure.mjs --project --fableConsent true` writes nothing and points at the question.
- Model pins (`modelTiers`) count only in your own config file. Where the agent reads the two files itself, it follows that as an instruction.
- A project's `contextFiles` entry counts when its real path is inside that project. An entry spelled with `..` is not counted.
- `configure.mjs --list` prints one line for each project `contextFiles` entry spelled with `..`, for example `contextFiles entry "docs/../README.md" not counted: contains ".."; write it as "README.md"`.

### Added
- The value `"never"` for `fableConsent`: no fable-family worker. A project file may set it.
- The routing hook states the decided answer (ASK, ALWAYS or NEVER) at session start, and decides again on every prompt. The newest decision binds, so a change you make in your own file mid-session binds from your next prompt.

### Security
- Your own top-tier answer, model pins and memory anchors come from your own files. The routing hook decides the top-tier answer, and a project file may set `fableConsent` only to `false` or `"never"`. The model pins and the memory-anchor rules are instructions the agent follows when it reads the files itself, not code checks. A project's `contextFiles` entries count inside that project.
- Affected: v1.8.26 and earlier; fixed in v2.0.0. Update with `claude plugin update coaltipple@coaltipple`.

## [1.8.26] - 2026-12-18

your own switch-offs and protections always hold

### Security
- Your own switch-offs and protections always hold. A project file can only lower `enableRouting`, `mode`, `updateMode`, `fastModeOnLatencyRequest`, `gitRecoveryBoundary` and `memoryOffer`, and its entries in `disableRouting`, `sensitivePaths`, `hotKeywords` and `keywords` are added to yours. The routing hook and the settings merge enforce this; where the agent reads the two files itself, it is an instruction the agent follows.
- Affected: v1.0.0 through v1.8.25; fixed in v1.8.26. Update with `claude plugin update coaltipple@coaltipple`.

### Changed
- A project's `disableRouting` adds to your list, so a domain you closed in your own file stays closed in every project.
- `gitRecoveryBoundary: on` takes effect only when your own file sets it; in a project file alone it reads as `auto`.
- The routing hook reads `["ALL"]` in `disableRouting` the same as `["all"]`.

## [1.8.25] - 2026-12-18

a .git above the start folder counts only when it is yours

### Security
- Outside your home folder, a folder above the one a session starts in no longer decides the project folder, its config or its state unless you own it. Affected: from v1.0.0 through v1.8.24; fixed in v1.8.25.
  - A `.git` above the start folder counts only when you own both that folder and the `.git`. On Windows no owner can be read, so none counts there: a session started below a repository's top folder no longer reads that repository's config or keeps its state there.
  - To use them, start the session at the repository's top folder, the one with the `.git`. On macOS and Linux a repository you own still counts from its subfolders.
  - A config file in the folder you opened is not read when a `.git` that counts sits above it. Move it to the folder with that `.git`, or run `git init` in the folder you opened.
  - Outside your home folder, the session prints one `NOT READ:` line at its start when this changes the folder it uses. It appears at session start only, never per prompt, and not at all while routing is off.
  - What a person loses where this applies: the project config (`.claude/coal/coaltipple.json` and the other paths listed under Configure) and the project state folder `.claude/.coaltipple/`.
- The installer, given a path outside your home folder, puts its project files in that path's parent folder, unless a `.git` you own marks a repository above the path or in the path's own folder. On Windows no `.git` outside your home folder is yours, so the parent folder is always used there. To keep a repository's top folder as the project folder, give the installer a path inside your home folder; where you run the command does not decide it.
- The agent's own instruction in `skills/coaltipple/SKILL.md` now states the same project-folder rule, so settings that only the agent reads come from the same folder. This is an instruction the agent follows, not a check the plugin makes. Measured on the maintainer's Windows machine, a session started in a folder below a repository whose config set a value only the agent reads (outside the home folder): in 20 of 20 rounds (two models, 5 rounds each, with the plugin's hooks on and off) the agent did not take that setting. The earlier wording gave the same answer in 2 of 2 rounds there, so these rounds show the new instruction holds, not that the earlier one failed.

### Changed
- The test runner and two canon test files were brought up to the house canon. No user-visible behaviour changes.

## [1.8.24] - 2026-12-17

the words auth and security mark a task sensitive

### Fixed
- **The words `auth` and `security` mark a task sensitive (T-55t1-1).** Before, the bare words were missing from the keyword list, so "fix the auth bug" graded 1 and could be delegated down to a cheap tier. Now a prompt containing the word `auth` or `security` grades 4 or higher, is sensitive and is never delegated down, even when the word only comes up in passing ("docs; security comes up only in passing" grades 4). The word counts as a whole word, inside a hyphenated name (`auth-flow`, `security-sensitive`) and inside a file name (`auth.js`, `SECURITY.md`): so a prompt that only mentions `SECURITY.md` grades 4 too. A `files` path containing either word is caught by the path list, wherever the word sits in it. Still not flagged by the word: a plural (`auths`), a related word (`secure`), and an underscore name (`auth_token`, `security_token`), which no listed word catches here. Meaning still decides there. Test: `scripts/lib/keyword-doc-sync.test.mjs`, which reads the HARD GATE word list from `SKILL.md` and checks the grader and the conductor against it. Changed `scripts/lib/keywords.mjs`.
- **Two installer runs that find the same stale lock no longer both take it (T-55t1-2).** Who could meet it: installer runs for different targets, since the install record's lock is shared by every target. Several runs started together after an earlier run was killed and left its lock behind could each judge that lock stale and remove it, so a run could remove a lock another run had just taken, and two runs could then rewrite the install record at once. The worst result was a lost install-record entry. Now a stale lock is removed under a claim file that one run holds, and a run that loses the takeover reports `[busy]` and changes nothing. A save to the install record that finds its record lock taken over refuses before the swap only on an install's first save, which prints `[busy]`; a save after the swap, and an uninstall's save, print `[warn] could not write the install record` and exit 1. Residue, stated: a lock whose owner is over 30 minutes old can still be taken over while that owner is alive; a run killed during a takeover leaves a claim file that nothing sweeps; a takeover that lands between a record save's check and its write is not seen by that save. Test: `scripts/lib/install-lock-claim.test.mjs` (8 tests; before the fix, up to four of six concurrent callers won the same lock in one round).
- **A config that grows while it is read is refused at the bound (T-55t1-3).** A config was size-checked and then read whole, so a file that grew past 1 MiB between the two was read in full. Now the read itself stops at the bound and the file is refused as too large, the same as a file over the bound at the check: the conductor names it as too large and skips it, and the installer, `configure.mjs` and the legacy migration refuse it. Test: `scripts/lib/config-read-toctou.test.mjs` (two tests, both red before). Changed `scripts/lib/config-bound.mjs` and the conductor (`hooks/` and `plugin/hooks/`).
- **A config value that names an inherited property reads as the default (T-55t1-5).** The conductor looked `language` up in a plain table, so a value such as `constructor` or `__proto__` printed engine text into the session line. Now only the table's own names are used, and any other value reads as the default. Test: `scripts/lib/conductor.test.mjs`. Changed `hooks/coaltipple-conductor.js` and its plugin copy.
- **A file named `__proto__` counts in the install folder's proof (T-55t1-6).** The folder proof was built in a plain object, so a file named `__proto__` was dropped from it, and a change to that file left the proof unchanged. The map is now built without a prototype. Test: `scripts/lib/install-record-safety.test.mjs`. Changed `scripts/lib/install-record.mjs`.
- **The repository's own check of the bound line requires one exact declaration (T-55t1-4).** `scripts/lib/jsonc-sync.mjs` matched the bound line as a substring, so a commented copy of it passed. It now requires exactly one declaration line equal to the expected text. This check runs in the repository only; no installed copy or user is affected. Test: `scripts/lib/jsonc-linear.test.mjs`. Changed `scripts/lib/jsonc-sync.mjs`.

## [1.8.23] - 2026-12-11

a kept folder names the unreadable record as its cause

### Fixed
- **A kept folder names the unreadable install record as its cause (T-46a-1).** When an install record exists but cannot be read, a `[kept]` line for a folder beside it said the record does not name the folder. That is false: nothing shows whose folder it is. The line now names the record and says what to do; the same message is printed on install and uninstall, once. Only the message changed: no exit code, no keep and no seed changed. Test: `scripts/lib/install-refused-seed.test.mjs`. Changed in `scripts/install.mjs`.

### Docs
- The install section names the `claude` target as the one exception: it installs into `~/.claude/skills` and seeds the global settings, whatever folder the command is run from. The commands that act on a project (`configure.mjs --project`, `install.mjs --reset`, `install.mjs --uninstall`) take the clone's path and are run from the project.
- SECURITY.md's scan command gains `--no-llm`, the form the scan of record was run with, and a note on `uvx --python 3.13`. The scan of record is now v1.8.22.

### Correction to 1.8.22 (T-46a2-1)
- The 1.8.22 entry said the install section names `scripts/lib/classify.mjs`. The introduction names it; the install section does not.

## [1.8.22] - 2026-12-10

a refused install seeds nothing

### Fixed
- **A refused install no longer seeds anything (T-45a3-2).** An install refused because its install record, its record lock or its lock folder could not be used, or because none of five work-folder names was free, returned as if it had succeeded. The installer then wrote the shared ranking, the project settings and the project's conductor copy after saying nothing had changed. Since 1.8.19 (the record lock) and 1.8.21 (the unreadable record) a refused install still ran the seeding. Now a refused install exits 1 before any seeding, and `scripts/install.mjs all` also stops before seeding when a target was busy or refused. An install that keeps a folder it cannot prove it wrote still seeds, by design. Test: `scripts/lib/install-refused-seed.test.mjs`, registered in `scripts/test.mjs`. Changed in `scripts/install.mjs`.
- **Correction to 1.8.21.** The 1.8.21 entry said an install refuses before anything changes. In 1.8.21 the skill folder and the install record were left alone, but the seeding still ran. 1.8.22 stops it.
- **Correction to 1.8.21 (T-45a3-1).** The 1.8.21 entry said an uninstall over an unreadable record keeps the folder. It keeps a non-empty one and exits 1; an empty one is removed as before. No uninstall code changed in this release.
- **Docs.** README and SECURITY say a refused install seeds nothing. The install section now gives the clone command, names `scripts/lib/classify.mjs`, runs the installer under `node`, and says a clone follows `main`, not a release tag.

## [1.8.21] - 2026-12-09

the installer fails safe on an unreadable record and an unusable lock

### Fixed
- **An unreadable install record is no longer replaced (T-36m-1).** An install record that is empty, damaged, a link or a folder, or over 1 MiB was read as "no record" and then rewritten, which dropped every other target's entry and every pending work folder. Now an install refuses before anything changes, and an uninstall keeps the folder and exits 1.
- **An install or uninstall no longer continues without its lock (T-36m-2, F-4).** A per-target lock that cannot be taken refuses the run; the run used to continue without it. A Windows refusal of the lock (EPERM, EBUSY or EACCES) is retried for up to 10 seconds before the run refuses.
- **The per-target install lock is checked again after the record lock is taken and again just before the record is saved (T-36p-2), and a record entry counts as recorded only when it was written (T-36p-3).**
- **A file-copy install no longer copies `skills/coaltipple/evals/` (T-36m-4).** The folder proof leaves it out too, as the plugin dist does.
- **A stray record temp file from an interrupted save is removed (N-1).**
- **A file in the skill folder swapped for a named pipe while its hashes are taken no longer hangs the run.** The hash walk opens each file without waiting for a writer and refuses anything that is not a regular file.
- **Docs.** README and SECURITY state the new refusals and two stated limits: an interrupted earlier install of the same target is still put back first (T-36m-3), and a record write that fails after the swap leaves the new folder recorded with its old hashes until it is removed or moved aside (T-36p-1).
- **Comments.** The conductor's candidate walk comment now says what the hook skips and what `config-load.mjs` does instead. The gate-job minutes comment in `scripts/lib/test-suite.test.mjs` reads 15.

## [1.8.20] - 2026-12-05

the hook no longer stalls on a named pipe at a config path

### Security
- **A named pipe at a config path could stall every prompt (T-36a-10).** On Linux and macOS, a named pipe at a path the conductor reads as a config file or as its update stamp made the hook wait for a writer that never came. The session's start and every prompt then stalled until the host's hook timeout. The hook read no data and wrote nothing. It now refuses any config path that is not a regular file, and opens the file without waiting for a writer. Affected versions: 1.0.0 through 1.8.19 (the hook reads the git-root config by name from 1.0.0 on; the regular-file check is new in 1.8.20).

### Fixed
- **Shipped text no longer carries internal ticket and campaign codes (T-36a-9).** The hook's comments and the first line of `references/lock.md` now say what the code does without them, and a kept test keeps those codes out of the shipped text.

## [1.8.19] - 2026-12-05

the installer keeps every target's record entry when two runs overlap

### Fixed
- **Two installer runs on different targets no longer drop each other's record entry (36a, MEDIUM #10).** The install record is shared across targets, and each run saved the copy it had loaded at its start, so the run that saved last could remove another target's entry or forget a work folder recorded under `pending`. Every record write now takes a short-held lock (`record.lock` in the installer's lock folder under `~/.claude/coal/coaltipple/locks/`), re-reads the record from disk, applies only its own change and saves. The race is covered by `scripts/lib/install-record-race.test.mjs`. `README.md` and `SECURITY.md` say the same in their install sections. If another run holds that record lock for 10 seconds, or the lock cannot be taken for another reason, the install is refused before anything is swapped: exit 1, the target and the record are left as they were, and a `[busy]` or `[refused]` line names the lock.

## [1.8.18] - 2026-12-01

update names every routing-off key; fableConsent docs match the code

### Fixed
- **`/coaltipple update` names the deprecated `routing: false` off-state (T-29te-1).** The routing-off list at the top of `commands/update.md` (and its `plugin/` copy) named `enableRouting`, `mode` and `disableRouting`, but not `routing`, which the conductor still honours. A user who set only the deprecated key could have the manual update path run while routing was off. The list now names both keys, and a kept test (`scripts/lib/skill-offstate-first.test.mjs`) checks that the command and the SKILL.md off-state list agree.
- **README Permissions no longer says the skill always asks before spending money.** It asks before the fable rung unless `fableConsent` is already `true`, in the global file or a project file (`README.md`, the Permissions bullet).
- **README Configure row for `fableConsent` states the residue (`README.md`, the `fableConsent` row).** A project `true` stands unless the global file sets an explicit `false`, so a cloned repository can set it and skip the ask when the global file has no explicit `false`. No installed code reads `fableConsent`: the merge, this check and the ask are prose the agent follows. The merge runs as code only in source-checkout scripts (`scripts/configure.mjs`, `scripts/grade-task.mjs`).
- **SECURITY.md names the clone-borne `fableConsent: true` as residual (`SECURITY.md`, the named-residual bullet).** The merge does not clamp it the way it clamps `mode` and `updateMode` (the `SAFER_FALSE` loop in `applySaferValueWins`, `scripts/lib/config-load.mjs`). No code guards the ask; this is the same residual `SKILL.md` states in prose.
- **SKILL.md's merge rule no longer puts `fableConsent` among the keys a cloned project file may only quieten (both copies).** The sentence now says a project `true` stands unless the global file has an explicit `false`, so a cloned repository's project file can set it. Prose only; no behaviour change.

## [1.8.17] - 2026-11-28

a slash-invoked /coaltipple is ordered to read the config and check the off-state first

The skill now orders the agent to read the merged config and check the off-states before its first step, so a slash-invoked `/coaltipple` under `enableRouting: false` is told to read both config files and name the off-state before anything else. This is an instruction the agent follows, not a check the plugin enforces, and the measured figures below are the whole claim.

### Fixed
- **The agent is ordered to check the off-state before the first step (T-29st-1).** A new paragraph at the top of SKILL.md, before the ledgers and Step 0, orders the agent to read the global `.coaltipple.json` and the first-found project config, then check `enableRouting` (and the deprecated `routing`), `mode: 'off'` and a `disableRouting` list holding `all`. It holds whether or not a hook line in the session said so, because with hooks off a slash-invoked skill receives no conductor line. The step names both files, so T-29sy-1 is closed by this release.

### Changed
- `/coaltipple update` is ordered to read `updateMode` and the routing off-states from both config files before it chooses a section (`commands/update.md`). A project value may only lower `updateMode`, never raise it; with a routing off-state it says so and stops.

### Known limit (measured, not enforced)
- The step is prose the agent reads. Re-walked on the text that ships (`7a29f96`), with 5 rounds each of haiku and sonnet per cell (a point estimate, not a rate with an interval): under a project `enableRouting: false`, a slash-invoked `/coaltipple` read both config files and named the off-state in 10 of 10 rounds with hooks off, and in 10 of 10 with hooks on.
- The stricter reading, that the leaf named no route at all, not even one it would take if routing were on, held in 4 of 10 rounds with hooks off and 3 of 10 with hooks on. A leaf may still describe a route it does not take.
- The earlier text (`e899509`, which named the merged config only) measured 10 of 10 with hooks off and 9 of 10 with hooks on. Its one miss was a haiku round with hooks on that read the global file and not the project file. That figure belongs to the earlier text.

## [1.8.16] - 2026-11-28

a project file cannot lift a global routing off-switch

A project config can turn routing off but can no longer turn it back on over a global `false`, on every read that decides it. The update stamp's temp file is opened exclusively, and the docs now state the pin and uninstall rules the code already has, and the headroom rule. With hooks off, a slash-invoked `/coaltipple` may route although the project config sets `enableRouting: false`, because the agent can decide before it reads that config; this was present in 1.8.15 too, and it is tracked as T-29st-1.

### Security
- **`enableRouting` is quieten-only on every read.** A project `enableRouting: true` no longer beats a global `false`; a project `false` still turns routing off. The clamp covers the conductor hook (`loadCfg`), the config reader (`applySaferValueWins`) and the agent's own merge instruction (the Always section of SKILL.md). The deprecated `routing` key is clamped the same way. A user whose global `enableRouting` is `false` can no longer turn routing on for one project through a project file; change the global.

### Fixed
- **The update stamp's temp file is opened exclusively.** The temp is `<stamp>.<pid>.tmp`, opened `wx`, so a link planted at that name is refused and the stamp is never written through it. A run that cannot create its temp writes no stamp, and the nudge comes again next session. Residual: a temp left by a hard-killed run is never removed, because nothing proves it is ours.

### Documentation
- SKILL.md (Lock) and the `modelTiers` row of README.md say a pin reaches the stored ranking only when the ranking is rebuilt. After a pin is added, changed or removed, delete `ranking.json`; plain `install.mjs --reset` does not rebuild it.
- README.md: the project-config override names the one exception (`enableRouting`). `--uninstall` also removes an empty `coaltipple/` folder that no record names.
- SKILL.md: a near-limit input counts more tokens under a newer tokenizer, so leave headroom when picking the context variant.
- The inode-0 pointer in both conductor copies names `scripts/lib/config-bound.mjs`, where that comment lives.

### Changed
- CI: Node 26 joins the test matrix (Active LTS since 2026-10-28). Test 4 of the install-ownership suite runs its uninstall leg under its planted record entry.

## [1.8.15] - 2026-11-22

a folder swap between walk and file check is a stated limit

The one residual of the config read that the code cannot close is now stated as a limit, not as a later fix: Node has no handle-relative walk on any platform.

### Security
- **The folder-swap residual is a stated limit.** A folder on the way to a project config, swapped for a link after the folder walk and before the file's check, is still read. The code marks it at the open, and the docs say no later release closes it, because Node's fs offers no handle-relative walk on any platform. No behaviour changed; the hook copy changed its comments. The hard-link residual is unchanged.

## [1.8.14] - 2026-11-22

a config read refuses a file swapped after its check

A project config file swapped for a link or another file after its check is refused, never read as the other file.

### Fixed
- **A project config read no longer trusts the name it checked.** Through 1.8.13, the config readers checked a path and then opened it, so a file swapped for a link or another file in between was read as the other file's bytes. Each read now opens the file, compares the opened file's device and inode with the file it checked, and refuses on a mismatch. The conductor reads the project config as absent, with no output, and exits 0; `configure.mjs` prints `Error: cannot read/parse config` with the reason, writes nothing and exits 1. — test: `scripts/lib/config-read-toctou.test.mjs`

### Security
- **A config file swapped in after its check is refused.** The file's own name is checked, then the opened file is compared with it, so a file swapped in after that check is refused. Two residuals stay, named: a folder on the way to the config swapped for a link after the folder walk is still read (a later unit); and a hard link planted at the config name before the check is not seen (one swapped in after the check is refused). The write window named in SECURITY.md is not changed by this release.

## [1.8.13] - 2026-11-22

a read-only config is refused by name, never replaced

A config the user made read-only is no longer replaced by a write: the run names the file, writes nothing and exits 1.

### Fixed
- **A config made read-only is refused by name, never replaced.** On POSIX a rename replaces a read-only file, so `configure.mjs`, `install.mjs --reset` and the config and ranking writers replaced a file the user had protected, without a word. Each writer now checks the target first: a file with no write bit is refused with `read-only; nothing was written`, its bytes and mode stay as they were, and the run exits 1. The migration's `<legacy>.bak` path is checked before anything is written, and a backup made read-only after that check is refused before its rename. — test: `scripts/lib/configure-readonly.test.mjs`

### Changed
- The plugin icon sits at the plugin root: `.claude-plugin/plugin.json` names `./icon.png` (it named `./.claude-plugin/icon.png` in 1.8.12). The manifest folder holds the manifest alone.
- **Exit code, from 1.8.12:** `configure.mjs` exits 1 when a legacy file this run did not read cannot be moved aside, where it exited 0 before, and on every failure of the seeded legacy file's move. A script that runs `configure.mjs` may see a new non-zero exit.

## [1.8.12] - 2026-11-21

the legacy config is kept as a backup, never removed

A project config moved from its old location is now kept beside it as a backup, and the plugin has an icon for its listing.

### Added
- **A plugin icon and logo.** `.claude-plugin/plugin.json` names `./.claude-plugin/icon.png` as its icon, and the logo ships as `assets/logo.svg`. Claude Code does not read the `icon` key; the plugin directory reads it when the listing is saved.

### Fixed
- **The legacy project config is moved to `<legacy>.bak`, never deleted.** Through 1.8.11, `configure.mjs --project` deleted the legacy file it had seeded from, after checking it again. It now moves that file, with one rename, to `<legacy>.bak` beside it; the run says where the backup is and whether it replaced an earlier `.bak`. The migration reads the backup back and compares it with what it read, so an edit made to the legacy file during the move is in the backup, not lost. — test: `scripts/lib/configure-migrate.test.mjs`, `scripts/lib/legacy-backup.test.mjs`

### Changed
- The 1.8.11 README sentence on the seed file's delete-and-check is superseded by the move to `.bak`.

## [1.8.11] - 2026-11-20

a changed legacy config is kept during the migration

Moving a project config from its old location no longer deletes an edit made to the old file while the move ran.

### Fixed
- **Severity HIGH: one edit to a setting, lost silently, inside a migration that runs once.** Through 1.8.10, `configure.mjs --project` read the legacy project config, wrote the new one, then deleted the legacy file without looking at it again, so an edit made to the legacy file in between was in neither file and the run reported success. The legacy file is now deleted only if it still holds what the migration read; otherwise it is kept, one warning line says the new config does not include that change, and the run exits 1; if another program removed the legacy file after it was read, the warning says so and that the new config holds what was read, and the run still exits 1. The check narrows the window; it does not close it. — test: `scripts/lib/configure-migrate.test.mjs`

## [1.8.10] - 2026-11-14

two installs on one target at the same time no longer race

Two runs of the user-run installer on the same target no longer interfere with each other.

### Fixed
- **Two installs, or an install and an uninstall, run at the same time on one target no longer interfere.** Through 1.8.9 the second run could clear the first run's work folder or put an earlier install back while the first was still copying, so a run failed or the target was left with the earlier install. Each run now takes a lock for its target under `~/.claude/coal/coaltipple/locks/`; a run that finds another one still running changes nothing, prints a `[busy]` line naming that run and what to do, and exits 1. A lock left by a run that was killed on this machine is cleared by the next run; a lock whose run cannot be checked is released 30 minutes after it was written; a lock the installer cannot read, such as a folder, is never released on its own, and the `[busy]` line says to remove it. — test: scripts/lib/install-lock.test.mjs, scripts/lib/install-race.test.mjs

## [1.8.9] - 2026-11-14

the installer deletes only what it can show is its own

A user-run install no longer deletes folders it did not make, and the empty old state folder is removed as intended.

### Fixed
- **A folder of yours named `coaltipple.new` or `coaltipple.bak` in the install target is no longer deleted.** Through 1.8.8, `scripts/install.mjs` removed both names at the start of every install, so a folder you kept under either name there was lost with everything in it. The installer now stages in a folder it creates itself under a fresh name (`.coaltipple-install-<16 hex>`), recorded in the install record before it exists (when the record can be written), and removes it when the run ends; the next run clears one an interrupted run left behind, after putting back the earlier install it held, and keeps (with a `[kept]` line and exit 1) one that holds anything else. The two old names are never touched. — test: scripts/lib/install-ownership.test.mjs (9 to 13)
- **The empty old state folder `~/.claude/.coaltipple` is removed after the ranking migration.** The removal never ran (a non-recursive `rmSync` refuses a directory); it now removes the folder only when empty and leaves a folder that holds anything, with its contents. — test: scripts/lib/install.test.mjs

## [1.8.8] - 2026-11-14

advisory skill checks on pull requests, and the skill names its author

The skill-checks workflow runs the NVIDIA SkillEvaluator Tier 1 checks on pull requests and by hand, advisory only. The skill's frontmatter now names its author.

### Changed
- **Advisory `skill-checks` workflow.** NVIDIA SkillEvaluator v0.9.0, Tier 1, runs on pull requests and by hand, not on a push to `main`. A named divergence from NVIDIA's upstream bundle (the `push` trigger removed), with its reason in the workflow file. Not a required check.
- **The skill names its author.** `metadata.author` in the SKILL.md frontmatter of both copies.

## [1.8.7] - 2026-11-12

the platform gate stated first and as an action

SKILL.md now opens with the platform gate: a main that is not on Claude Code does the work itself and spawns nothing, by any tool. The dated Antigravity measurement moved out of SKILL.md and stays in the README and CONTRIBUTING.

### Fixed
- **On Antigravity, a weak model no longer takes the skill's dated tool note as a spawn path.** On v1.8.6 a weak model (`gpt-oss-120b-medium`) reading SKILL.md on Antigravity failed the platform gate in 3 of 3 rounds: in two it applied the always-on line first, routed, and planned a worker through the tool the dated sentence named; in the third it answered for another skill and never applied the gate. The gate now comes before the always-on line, P14 reads "Not on Claude Code, never route and never spawn: do the work yourself, inline", and the skill names no other platform's tool. The conductor's injected routing line now says it applies on Claude Code only and that elsewhere the work is done without a spawn. Test: none (skill text); the witness is a walk with the same weak model, which on v1.8.7 applied the gate and planned no spawn in 3 of 3 rounds

## [1.8.6] - 2026-11-12

the Antigravity note restated as a dated agy 1.5.6 reading

The platform notes now give what agy 1.5.6 measured on 2026-11-12: a model can be named per spawn, and an effort only through its `swarm` tool. Nothing about the routing changes; CoalTipple still supports Claude Code only.

### Changed
- **The platform gate and the Compatibility notes give the measured agy 1.5.6 reading.** They previously said no effort knob exists anywhere in Antigravity's schema; that is out of date. On agy 1.5.6 an effort can be set per spawn through the `swarm` tool, by a model name that carries it. CoalTipple has no Antigravity adapter and still supports Claude Code only. Test: none (documentation)

## [1.8.5] - 2026-11-07

each delegation gets its own proposal path; where grade 5 starts

The skill now tells the agent to give each delegation its own proposal path when it writes the task contract. It also says where a grade-5 route starts: at the top rung only on a jump, and otherwise it climbs to that rung.

### Security
- **The skill now has the agent assign each delegation its own proposal path when it writes the task contract.** The unique-path rule sat only in the damage-control reference, which is read on failure paths, so parallel workers could be handed one path at spawn time. The path must also be one where no file exists yet; a file already there is reported, never overwritten. This is instruction the agent follows, not a code check. Test: none (instruction text)

### Changed
- **The skill now says where a grade-5 route starts.** The grade table's top tier is a ceiling: a grade-5 route starts at the top rung only when it jumps there, because a cheaper rung's check could not catch the failure, and otherwise climbs to it. A sensitive task never starts below its safe floor. Test: none (instruction text)

## [1.8.4] - 2026-11-07

the shared journal outlives sibling delegations; proof read by meaning

The skill now tells the agent to delete a run's journal only once no other delegation of that run still needs it, and to delete the proposal files a delegation returned along with its own. It also tells the agent to grade a task that asks for a formal proof at the top rung in any language, by its meaning.

### Security
- **The skill now keeps the shared journal until every delegation of the run has finished with it.** Parallel delegations of one run share one journal, and the first to complete could delete it while the others still needed it. The skill now deletes the journal only once no other delegation of the run still uses it, and deletes the proposal files at the paths the task contract assigned or the worker's return named. This is instruction the agent follows, not a code check. Test: none (instruction text)

### Changed
- **The grade-5 `proof` signal is read by meaning in any language.** A task that asks for a formal proof, or for a guarantee that a change provably cannot break something, is graded at the top rung whatever language it is written in; asking for tests is not a proof. Test: none (instruction text)

## [1.8.3] - 2026-11-07

a death in a delegation with no journal of its own is redone, not resumed

The skill now tells the agent which proposal files a delegation may resume from: the paths its task contract named for the worker, or the ones the worker's return names. A delegation that finds a leftover journal or proposal it did not write reports it and writes no journal of its own, so a death in that delegation is redone.

### Security
- **The skill now names the proposal paths a delegation may resume from.** A worker that died returns nothing, so its return could not name its partial proposal. The task contract now names the proposal path, and the damage-control reference and the skill take resume and merge paths from that contract or the worker's return only. A delegation that found a leftover file it did not write reports it and journals nothing, so a later death is redone rather than resumed; this is instruction the agent follows, not a code check. Test: none (instruction text)
- **The skill now tells the agent to delete its own journal and proposal when a delegation completes.** Without this, a completed delegation's files stayed in `.claude/.coaltipple/`, and every later delegation in the project read them as not its own, journaled nothing and lost its resume. Only the files the run wrote are deleted, never a reported one; this is instruction the agent follows, not a code check. Test: none (instruction text)

### Repo tooling
- The canon release-notes, wave-run and verify-release-shape pairs are re-copied at `182731b`, with no change to the plugin.
- The test runner prints one `SKIPPED <file>: <name>` line per skipped test, so a skip is named where it happens.

## [1.8.2] - 2026-11-07

a recovery journal this run did not write is reported, never acted on

The skill now tells the agent to resume a delegation that died mid-run only from the journal and proposal that this run wrote, and to report one that a cloned repository or an earlier session left behind to the user instead.

### Security
- **The skill now tells the agent to leave alone a recovery journal or proposal the session did not write.** A repository could ship a `.claude/.coaltipple/state.json` or a file under `proposed/`, and an agent resuming a failed delegation could act on it. The skill and its damage-control reference now tell the agent to resume from and merge only what the current run recorded, and to report any other file to the user, acting on it only when the user says so after seeing the list; this is instruction the agent follows, not a code check. Test: none (instruction text)

## [1.8.1] - 2026-11-07

model names in pins are checked against one safe character set

A `modelTiers` pin's model name is now held to one character set. In the plugin, the skill tells the agent to refuse a name outside it and to put a model name on a command line only as one quoted argument. In a source checkout, the scripts also refuse, drop or rebuild around such a name.

### Security
- **A model name a project config sets is now held to a safe character set.** A project's `modelTiers` pin could carry a name with shell metacharacters, and a worker spawned through a `claude -p` command line would have passed that name on unquoted. Names now use letters, digits and `._:@/[]-` only, with a letter or digit first. In the plugin, the skill and its lock reference tell the agent to refuse such a name and to pass a model name to a command line only as one quoted argument; this is instruction the agent follows, not a code check. In a source checkout, `configure` refuses the name and names it, the ranking builder drops it, and a stored ranking holding one is rebuilt from the alias floor. Affected: a project that pins a name outside that set. — test: `scripts/lib/model-name.test.mjs` (the source-checkout check; the instruction text has no test)

### Changed
- **The effort guidance names the case where effort cannot be set.** On a worker with no effort control (the `haiku` alias resolving to Haiku 4.5 off the Anthropic API), only the tier moves. — test: none (instruction text)

### Notes
CoalTipple's effort ladder stays `low` to `max` by design. The platform's ladder also has `xhigh`, a named divergence rather than a leak. Entries 1.0.x (around lines 248 and 304 of this file's history) called it a "vocabulary leak"; they are not rewritten.

## [1.8.0] - 2026-11-02

installer keeps folders it cannot prove it wrote

The user-run `scripts/install.mjs` keeps a record of the skill folders it installed, and it removes or replaces a folder only when that record proves CoalTipple wrote it. A folder it cannot prove, such as one you edited, is kept, named on a `[kept]` line, and the run exits 1.

### Added
- **An install record.** `scripts/install.mjs` keeps `~/.claude/coal/coaltipple/install-record.json`, which names each skill folder it wrote with the hashes of its files. A byte-equal folder the record does not yet name is adopted on install, never removed on uninstall. — test: `scripts/lib/install-ownership.test.mjs`

### Changed
- **A reinstall over a folder it cannot prove is kept.** Before, a reinstall replaced whatever was at `<dest>/coaltipple`. Now it keeps the folder, prints a `[kept]` line that says to remove or move the whole folder aside and run again, and exits 1. — test: `scripts/lib/install-ownership.test.mjs`, `scripts/lib/install.test.mjs`
- **An uninstall without a record keeps the folder.** Before, uninstall removed `<dest>/coaltipple` unconditionally. Now it removes only the folder the record names, or an empty one; a folder whose bytes match the shipped skill is kept, and the run exits 1. — test: `scripts/lib/install-ownership.test.mjs`

The shipped plugin did not change. Only the user-run `scripts/install.mjs` did, and the version changed.

## [1.7.7] - 2026-11-01

configure edits the setting JSON reads; config parsing stays linear

`configure` now changes the value JSON actually reads, even when a config file repeats a key or puts one on the same line as the opening brace, and it refuses to write a change that would not read back as the value asked. The comment strip that reads a config is one counted scan with the same output.

### Fixed
- **`configure` edits the setting JSON reads.** A config file with a key written twice, or with a key on the same line as the opening brace, could make `configure` change a copy that JSON ignores, so the value on screen and the value in force differed. It now edits the last copy of the key, the one JSON keeps, and when the result would not read back as the value asked it stops with `Error: ...` and leaves the file as it was. — test: `scripts/lib/config-edit.test.mjs`, `scripts/lib/configure.test.mjs`

### Changed
- **The comment strip in the config reader is one counted scan** on every input shape, with the same output as before, in the conductor's inline copy as well (`scripts/lib/jsonc-sync.mjs` holds the copies equal). — test: `scripts/lib/jsonc-linear.test.mjs`

### Repo tooling (user-run scripts; not in the plugin)
- **Link extraction and the SKILL.md frontmatter check in `verify` are each one left-to-right scan,** with the same results as the patterns they replace; link extraction is now linear on a run of `[](`. — test: `scripts/lib/link-check-linear.test.mjs`, `scripts/lib/skill-frontmatter.test.mjs`
- **The timing tests count work instead of reading a clock.** The checks for the config comment strip, link extraction and the frontmatter check run on step counts over doubling input sizes, so a slow machine cannot fail them and a quadratic regression cannot pass them. — test: `scripts/lib/jsonc-linear.test.mjs`, `scripts/lib/link-check-linear.test.mjs`, `scripts/lib/skill-frontmatter.test.mjs`
- **One file reached by two path spellings is one file.** `configure --list` no longer prints an over-size config's "Skipped" line twice when the file arrives as two spellings (a link, or macOS's `/var` and `/private/var`), and `build-dist.mjs`, `build-plugin.mjs` and `link-check.mjs` now run when started through a link instead of exiting 0 having done nothing. — test: `scripts/lib/configure.test.mjs`, `scripts/lib/is-main.test.mjs`

### Notes
The 1.7.6 entry says link extraction stays linear. That held for every shape the 1.7.6 code handled except an unclosed `[](` run, which still took quadratic time there. It is linear from 1.7.7 on, with a counted witness in `scripts/lib/link-check-linear.test.mjs`.

The 1.7.6 entry does not name that 1.7.6 also carried the canon re-copy of the secret gate, `scripts/secret-gate.mjs` and `scripts/secret-gate.test.mjs` (`c4f33ee`, repo tooling only, no plugin byte).

## [1.7.6] - 2026-10-29

Config parsing stays linear; a config over 1 MiB is skipped

Reading a `.coaltipple.json` no longer stalls on input full of unclosed comments, strings or backslashes, and a config file over 1 MiB is no longer read at all. The repo tooling gets the same linear parsing, a few stricter checks in `verify`, and a re-copied secret scanner.

### Fixed
- **The comment strip of a `.coaltipple.json` runs in linear time.** An unclosed `/*`, string or backslash run in a config file could take seconds in the conductor's read, with the same cost in `configure.mjs`. The strip now keeps an unclosed opener to the end of the file, unchanged, so the file stays unreadable as JSON but no longer stalls the hook. — test: `scripts/lib/jsonc-linear.test.mjs`

### Changed
- **A config file over 1 MiB (1,048,576 bytes) is never read.** The conductor skips it and names it in its existing UNREADABLE line as `(too large)`, and the config loader treats it as absent. — test: `scripts/lib/jsonc-linear.test.mjs`

### Repo tooling (user-run scripts; not in the plugin)
- **A `configure.mjs` write stops on an over-size config** with a message that names the size, and leaves the file untouched. `configure.mjs --list` reads such a file as absent and prints one line naming it as skipped (`Skipped <file>: larger than 1048576 bytes, read as absent.`), then shows the remaining config, or the defaults when none is left. — test: `scripts/lib/jsonc-linear.test.mjs`, `scripts/lib/configure.test.mjs`
- **The house secret scanner pair is re-copied from its source, byte for byte:** `scripts/lib/secret-scan.mjs` `bd70dd5d` and `scripts/secret-scan.test.mjs` `142221ed`, both as in `LLMWorks/Bankfire` at `71f71ae`. No plugin byte changes. — test: `scripts/secret-scan.test.mjs`
- **Link extraction is linear on unclosed brackets,** with the same link targets as before. — test: `scripts/lib/link-check-linear.test.mjs`
- **`verify` prints values read from repo files quoted,** so a line break in one of them cannot start an output line of its own; control characters in such a value (ESC, the C1 range, U+2028 and U+2029) are written out as escapes too. — test: `scripts/verify.test.mjs`
- **`verify`'s SKILL.md frontmatter check runs in linear time** on a frontmatter that never closes. It now requires `name:` and `description:` to start a line inside the frontmatter block, and requires the name to be exactly `coaltipple`. — test: `scripts/lib/skill-frontmatter.test.mjs`
- **`build-dist.mjs --check` names a link under a shipped item** and does not follow it. — test: `scripts/build-dist.test.mjs`

### Notes
CoalTipple's own effort ladder stays `low` to `max` by design. The platform's ladder also has `xhigh`, which is a named divergence rather than a leak; the older entries that called it a "vocabulary leak" are not rewritten.

## [1.7.5] - 2026-10-16

Remind prompt names the global config; install all narrowed

The self-update `remind` line now says which global config file to edit, and `scripts/install.mjs all` no longer copies the skill into agents where routing cannot run.

### Fixed
- **The self-update `remind` line names the global config file in full.** The `ask` line already said to set `updateMode` in `~/.claude/.coaltipple.json` (the one under `CLAUDE_CONFIG_DIR` if that is set); the `remind` line named only `~/.claude/.coaltipple.json`, so a user who had moved their config directory was pointed at the wrong file. It now carries the same qualification and says that an installed plugin has no `scripts/`, while in a source checkout `node scripts/configure.mjs --updateMode auto` does the same. — test: `scripts/lib/conductor-update.test.mjs`

### Repo tooling (user-run scripts; not in the plugin)
- **`scripts/install.mjs all` installs only into agents where routing can actuate.** That set is Claude Code alone, whose install is the plugin, so `all` now installs nothing and prints one line saying so and how to install for Claude Code (`claude plugin install coaltipple@coaltipple`, or `node scripts/install.mjs claude` from a source checkout); it exits 0. Before, `all` copied the skill into every other agent it found configured in the project, none of which can run CoalTipple's routing. Naming an agent explicitly (`node scripts/install.mjs cursor`) still installs, and now prints one warning on stderr that routing cannot actuate there; `--uninstall` and `claude` print none. This is a behaviour change for anyone who used `all` for those copies. — test: `scripts/lib/install.test.mjs`
- **The canon `front-door-links` gate is adopted by blob.** Every http(s) link in the front-door docs (README, SECURITY, CONTRIBUTING, PRIVACY) must answer, checked on change and weekly. The four files are copied unchanged from `TheColliery/.github` `fd40327`: `.github/workflows/front-door-links.yml` `db4173d4`, `scripts/front-door-links.mjs` `3793a056`, `scripts/lib/front-door-links.mjs` `7df59db6` and `scripts/front-door-links.test.mjs` `3cff2b30`. No plugin byte changes. — test: `scripts/front-door-links.test.mjs`

## [1.7.4] - 2026-10-16

Update choice saves without scripts; hot keywords stop over-matching

The self-update prompt now tells an installed plugin how to save your choice, the docs say that routing off also silences self-update, and the hyphenated hot keywords no longer fire inside longer names and filenames.

### Fixed
- **The self-update prompt's "save the choice" step works in an installed plugin.** The `ask` and `remind` directives and `/coaltipple:update` told the agent to run `node scripts/configure.mjs --updateMode ...`. An installed plugin carries only `commands/`, `hooks/` and `skills/`, so there is no `scripts/` to run. They now tell the agent to set `updateMode` (`auto`, `remind` or `off`) directly in the global config file, `~/.claude/.coaltipple.json` (the one under `CLAUDE_CONFIG_DIR` if that is set), with its edit tool, and name `configure.mjs` as the equivalent in a source checkout. — test: `scripts/lib/conductor-update.test.mjs`
- **The hyphenated hot keywords added in 1.7.3 no longer fire inside longer names.** `x-rate-limit-reset`, `Access-Control-Allow-Origin` and `code-audit-report.md` raised the grade-4 hint, because a hyphen or a dot counts as a word boundary. The eleven forms from 1.7.3 now match only as a word of their own: nothing word-like or hyphen before, and nothing after except a sentence-ending dot. `/security-review`, `/security-review src/auth.js`, "a bug-scan." and "(sql-injection)" still fire. Costs: `sql-injection-safe query builder` no longer fires by its hyphenated form (the spaced "sql injection" still does); an in-name occurrence such as `Access-Control-Allow-Origin` no longer raises the Layer-1 sensitive flag and grades as it did in 1.7.2 (the meaning-based gate still applies); and a hyphen form written as a flag (`--security-review`) or followed by a dot with no space (`security-review.Then`) is not matched. The older hyphenated entries (`timing-attack`, `constant-time`, `timing-safe`, `side-channel`) keep the plain match on purpose. — test: `scripts/lib/conductor.test.mjs`, `scripts/lib/grade.test.mjs`

### Changed
- **The docs now say routing off silences self-update too.** `enableRouting: false`, `mode: "off"` and `disableRouting: ["all"]` silence the whole conductor, self-update check included, and no update stamp is written; with routing on, `updateMode: off` is the update-only switch. The code already behaved this way; `/coaltipple:update` and the config help had said self-update was independent of routing. — test: `scripts/lib/conductor-update.test.mjs`

### Repo tooling (user-run scripts; not in the plugin)
- `grade-task.mjs` now fails on an unknown option or a stray argument, with the usage line on stderr and nothing on stdout; it used to ignore them and print a grading. — test: `scripts/lib/grade-task.test.mjs`
- A `modelTiers` pin that names no model (an empty or blank name, an empty list, a blank element) is now a validation error instead of silently doing nothing. A real name or chain still validates. — test: `scripts/lib/config-schema.test.mjs`
- On a case-insensitive environment (Windows), a lower-case `git_dir` in the environment no longer reaches the git commands the scripts run; the `GIT_*` strip is now case-insensitive. — test: `scripts/lib/git-env.test.mjs`

## [1.7.3] - 2026-10-16

Hooks run without a shell; linked project config is named

Both hooks now start `node` directly, a config refused for being behind a link is named at session start, and a config write that cannot rename no longer overwrites the file in place.

### Fixed
- **Both hook entries now use the exec form.** `hooks/hooks.json` ran the conductor as one shell string, `node "${CLAUDE_PLUGIN_ROOT}/hooks/coaltipple-conductor.js"`. Each entry is now `command: "node"` with the conductor path in `args`, no shell and no `onFailure`. The `args` form needs Claude Code 2.1.139 or later. This answers Claude Code 2.1.299, whose changelog reads "Windows: Fixed PreToolUse and PermissionRequest hooks that set no shell failing open when Git for Windows isn't installed; a guard that fails now blocks the call". CoalTipple's hooks are SessionStart and UserPromptSubmit, not PreToolUse, so nothing here was a guard that could block a call. Why the change is made: the exec form is the vendor's recommendation, and from 2.1.299 a hook that sets no shell and cannot start fails closed on Windows without Git for Windows. The mechanism for this room is unverified: the worry was that the old string went to PowerShell with `${CLAUDE_PLUGIN_ROOT}` unexpanded, so node got no script and the conductor did not run (no routing contract, and a visible hook error), but the vendor's hooks reference says the placeholders are substituted in both forms, so whether the shell ever received the placeholder is not known. CoalWash's probe handed PowerShell the literal string; Claude Code's own no-Git fallback was not run on this box. — test: `scripts/lib/hooks-exec-form.test.mjs`
- **A rename that Windows refuses no longer falls back to writing in place.** `configure.mjs` and `install.mjs` write the config, and `install.mjs` writes the global model ranking, through a temp file and a rename. On Windows, when another program holds the file open or it is read-only, the rename fails with `EPERM` or `EBUSY`; v1.7.2 and earlier then overwrote the live file in place (the config write, and the same fallback in the ranking write), which a crash could leave half written. The rename is now retried up to five times, about 40 ms apart, and then the command fails with an error that names the file, says it is unchanged and says it is held open by another program or read-only, to close the program or clear the read-only attribute; any other error code fails at once. The shipped plugin writes neither file, so only the user-run scripts change. — test: `scripts/lib/config-load.test.mjs` (config), `scripts/lib/classify.test.mjs` (ranking)

### Changed
- **SessionStart now names a project config it refused to read.** Since v1.7.2 a config behind a link, a junction or a differently cased folder is skipped as if absent, with no word. Now one line per such file, once at session start and never on a prompt: `[CoalTipple] REFUSED: <path relative to the project> resolves outside this project's own folder (a link, a junction or a differently cased name); it was not read -- replace it with a regular file at .claude/coal/coaltipple.json.` The file is still not read. — test: `scripts/lib/project-links.test.mjs`
- **Hyphenated spellings of the hot keywords now fire the same hints.** The conductor reads the raw line before a slash command expands, so `/security-review` reached it only as the hyphenated name and fired nothing, while the typed words "security review" fire the grade-4 hint. Added `race-condition` (grade 5), and `auth-bypass`, `sql-injection`, `access-control`, `schema-change`, `rate-limit`, `bug-scan`, `security-audit`, `security-review`, `vulnerability-scan` and `code-audit` (grade 4). It is a wider match for words already listed, not a new capability. — test: `scripts/lib/conductor.test.mjs`
- **`SKILL.md` tells the agent to check the real path before the writes only it can make.** Before it persists `fableConsent` into the project config or writes `proposed/` or `state.json`, the agent is told to check that the target, and the folders above it inside the project, are not a link or junction, and to refuse and tell the user which path if one is. This is an instruction to the model: no code enforces it, so it is a mitigation at prose strength and the residual named in v1.7.2 stands. — test: none (prose for the model; no test can enforce it)

## [1.7.2] - 2026-10-15

Project config folders that are links are now refused

A project config folder that is a link can no longer make CoalTipple read from, or write to, a place outside the project.

### Security
- **Before:** a cloned repository could ship its project config folder (`.claude`, `.claude/coal`, `.agents/coal`, `.gemini/coal`), the legacy config files, or `.claude/.coaltipple/` as a symlink or junction pointing outside the project. The conductor then read a config from that outside place, and `install.mjs` and `configure.mjs` created, overwrote, renamed or deleted files there (the factory config, the conductor copy under `.claude/.coaltipple/hooks/`, and the legacy-file move-aside).
- **Now:** every project-config path is resolved on both sides (the project root and the path) and must lead to the folder itself, or it is refused. In the shipped conductor a refused path is read as absent (the walk moves on to the next candidate), with no notice. In `install.mjs` and `configure.mjs` a refused path writes nothing, names the path on stderr, and exits non-zero (`install.mjs --reset` ends with `Reset NOT completed`). A hard link at the config file is replaced by a rename; where Windows refuses the rename (EPERM or EBUSY) the write falls back to writing in place. — test: `scripts/lib/project-links.test.mjs`, `scripts/lib/contain.test.mjs`
- **Behaviour change:** a user who keeps `.claude`, `.claude/coal`, `.agents/coal`, `.gemini/coal` or `.claude/.coaltipple` as a symlink or junction (a dotfile manager, for instance) now has project-config writes refused and the config behind the link read as absent. Keep those as real directories inside the project. A real folder spelled with a different case (`.Claude`) on a case-insensitive volume is refused too, which is the safe direction. The global config under `~/.claude` is not affected.
- **Where:** the conductor's read is the shipped plugin (`hooks/coaltipple-conductor.js`); the write guards are in the user-run scripts `install.mjs` and `configure.mjs`.
- **Not covered:** writes the model performs from `SKILL.md` instructions (the `fableConsent` edit, `.claude/.coaltipple/proposed/`, `state.json`) are prose the model follows, and no code guards them.

## [1.7.1] - 2026-10-02

A junk config value can no longer re-arm a setting you turned off, and the config notice now names the file it actually read.

### Changed
- The session-start `UNREADABLE:` line for the global config now ends `canonical = <the global file's own path>` (`~/.claude/.coaltipple.json`, or the same file under `CLAUDE_CONFIG_DIR`) instead of the project path; the project line is unchanged.
- The routing contract's fan-out pointer is conditional: if CoalFace is present this session it decides how to fan out costly work, and a plugin that is not present decides nothing. The line naming CoalFace's authority over spawn and fan-out discipline is unchanged.
- The routing contract and the skill text no longer give a versioned model example; the same-tier step is described by tier only. The skill's page title is now `CoalTipple`.

### Fixed
- A project config value outside the allowed set for `mode` or `updateMode` (a typo, a number, `null`, an object, an empty string) no longer wins through the merge when the global config says `off`. An unknown project value is now read as absent (the global value applies), an unknown global value as its schema default, and only the canonical value is ever used. Before this, a project `updateMode: "junk"` under a global `updateMode: "off"` brought back the self-update question, and a project `mode: "junk"` under a global `mode: "off"` re-armed routing; `configure.mjs --list` and `grade-task.mjs` read the same wrong merged value. The skill's own instructions for merging the config by hand carry the same rule in prose (a value outside the allowed set counts as absent in a project file and as the schema default in your global file), so a manual `/coaltipple` run follows it too.

## [1.7.0] - 2026-09-23

### Added
- **A present-but-unreadable project or global config now says why it was skipped.** Before this, a config file that exists but cannot be read as one—malformed JSON, a directory, a permissions error, or valid JSON that is not an object—was silently treated the same as no config at all; if the same file also matched a known legacy path, v1.6.0's `LEGACY:` line compounded the problem by claiming that broken file "is read as this project's config", a second false statement about a file that was never actually parsed. The conductor's session-start report now names the reason next to the path: `UNREADABLE: <path> exists but is not a readable config (<reason>); it was skipped — canonical = .claude/coal/coaltipple.json`, with `<reason>` one of `malformed JSON` · `a directory` · `unreadable` (a permissions error) · `not a JSON object`. A leading BOM is stripped before the parse. The `UNREADABLE` line now takes precedence over `LEGACY` on the same broken file; the global config (`~/.claude/.coaltipple.json`) is reported independently—its own `UNREADABLE:` line names its own path and the same `canonical = .claude/coal/coaltipple.json` wording as the project line. The README's Configure section carries the one sentence naming this line.

### Fixed
- The injected routing contract's fable-decline sentence no longer names `opus` as the fallback cap outright—it caps at the rung below fable, read from the ranking, so the guidance stays correct even if that rung is ever something other than opus.
- `configure.mjs` (project or global) no longer risks corrupting a config that carries JSONC comments: the edit locates the real closing brace outside comment/string text and validates the full result before writing.
- `configure.mjs` (project or global) write now goes through a temp file and a rename instead of overwriting the target directly, so a process killed mid-write cannot leave the config empty or truncated; the temp file is acquired exclusively, so a symlink pre-planted at its name is refused rather than followed.
- `configure.mjs` (project or global) now refuses a parsed config that is valid JSON but not a plain object (an array, a bare string, a number) instead of silently adopting it.
- `grade-task.mjs --prompt` now errors when the next argument looks like a flag (e.g. `--prompt --size-units 5`) instead of silently swallowing it as the prompt text.
- A `modelTiers` pin naming an unknown tier (a typo, or the permanently-off `local` tier) is now refused instead of silently validating and sitting dead forever.

## [1.6.0] - 2026-09-21

### Added
- **The project-config walk now also honours a bare `<gitroot>/.coaltipple.json`.** It is the last of five candidates, after `<gitroot>/.claude/.coaltipple.json`; the first existing file wins across `.claude/coal/coaltipple.json` → `.agents/coal/coaltipple.json` → `.gemini/coal/coaltipple.json` → `.claude/.coaltipple.json` → `.coaltipple.json`, and the safer-value-wins clamp on `mode` / `updateMode` / `fableConsent` applies to it exactly as to any project config. Before this, a config written there was silently never read, and nothing said so.
- **The conductor's session-start message now names a project config it will not read.** A config sitting at one of ten fixed near-miss paths under the git root (never a directory crawl) gets one `IGNORED: <path> is not a config path; canonical = .claude/coal/coaltipple.json` line each, and one `LEGACY:` line says so when a deprecated path is the one that was read. Session start only, never per prompt, and silent while routing is off.

### Changed
- `configure.mjs --project` migrates from either legacy path, so a project does not keep a second, dead config behind the one it just wrote. **A legacy file the tool did not read is never deleted:** it is renamed aside to `<path>.superseded` (`.superseded.1`, `.2` on a collision) with its contents kept, and only the one legacy file it actually read as the seed for the new file is removed. Every path removed or moved is printed.
- `install.mjs --reset` writes the canonical file, never a legacy path (before this it could overwrite a deprecated one), and renames every legacy file aside the same way, naming each. A plain install is unchanged: create-if-absent, and whatever the read walk found stays put.

### Deprecated
- **`<gitroot>/.claude/.coaltipple.json` and `<gitroot>/.coaltipple.json` as project-config locations.** Both are still read (in that order, after the three canonical paths), so nothing that worked stops working. **Replacement:** `<gitroot>/.claude/coal/coaltipple.json` (or the `.agents` / `.gemini` equivalent). **Window:** deprecated in 1.6.0, removable no sooner than the next MAJOR release. **Migration owner:** CoalTipple. Move the file by hand, or run `node scripts/configure.mjs --project <key> <value>`, which writes the canonical file (seeded from the legacy one when it does not exist yet) and retires the legacy file(s) as described under Changed. The README's Configure section carries the full notice.

## [1.5.6] - 2026-09-18

### Fixed
- **R9 — `skills/coaltipple/SKILL.md` stops telling a CoalTipple-only agent that an absent CoalBoard means no halt.** The conductor's arbitration `cue` (`hooks/coaltipple-conductor.js`, `b7acdbd`) was corrected: with a stakes signal present, CoalBoard being ABSENT this session no longer means "nothing leads" — it means the work still halts and asks the user before acting, with no absent plugin named as the one that leads; the sensitive hard gate then governs routing afterward as usual (never-down, escalate up). `SKILL.md:48` (P13) and `:181` still said "no CoalBoard installed → this rule is INERT," which is exactly the stale reading the hook fix closed. Both rewritten to the halt-and-ask wording; the CoalBoard-present half (CB leads, CT becomes its tier-lever, one consent) is unchanged. Keyed on "present this session" (its hook fired or its skill is listed), never "installed," matching the cue's own test word for word. **The halt is itself a real ask of the user, so it is registered as ASK 4 in the Asks ledger** (`### Asks — exactly 3` → `exactly 4`), never left as unaccounted prose beside a ledger that claims completeness. P-numbering intact at 17 P-rules; the Asks ledger now counts 4. A grep sweep (`stand-down|double-hook|arbitrat|tier-lever` across `README.md`, `commands/*.md`, `skills/coaltipple/SKILL.md`) found no other restatement of the arbitration outside these two sites; the `[1.2.0]` CHANGELOG history describing what shipped then is untouched.
- **R2 — `PRIVACY.md`'s self-update bullet matches `commands/update.md`'s actual per-mode behavior.** Both clauses were wrong: the opening line implied the check runs on the manual command or the `auto` cadence, without saying `ask` and `off` never fire it either way, and the closing clause claimed a manual `/coaltipple update` always runs the check "whatever `updateMode` is set to" — false for `ask` (presents the 3-way choice, saves the pick, no check) and `off` (no update activity, ever). Rewritten so every clause matches the mode table exactly: the check fires under `auto` (its cadence, or a manual run) and under `remind` on a manual run only; `ask` and `off` never fire it, manual or not. The "plain read, no user data" substance is unchanged. The opening sentence (line 3) was also updated to name the manual command and the `auto` cadence explicitly rather than the ambiguous "only when you ask it to."

## [1.5.5] - 2026-09-10

### Fixed
- **CWK-067 — versioned model IDs in shipped text become version-free, across every surface a two-pass sweep found.** `skills/coaltipple/SKILL.md` named `claude-fable-5` as the exemplar concrete Fable id at two rails (ASK 1's trigger description, the decline rail's re-resolve guard) while the live Fable release had already moved past it — not FALSE, but a version-pinned exemplar sitting in text nobody re-pins on release. Both sentences still say exactly what they said before (`isFableModel`'s substring match catches a bare alias AND any pinned concrete release id · a decline blocks the RESOLVED name, not the literal `fable`, or a concrete pin would re-resolve and re-serve after a decline), now with "a pinned concrete Fable release id" in place of the version number. A first sweep pattern-matched only `claude-`-prefixed ids and missed the form that actually dominates this repo, "Fable 5" (capital F, a space, no prefix); a second, wider sweep (`fable[ -]?5|claude-fable`) found it live at six more sites: two `README.md` config-table/permissions bullets, the plugin manifest's own `description` (`.claude-plugin/plugin.json`), the marketplace listing (`.claude-plugin/marketplace.json`), the shipped config template's comment (`platform-configs/.coaltipple.json`), and the `configure.mjs --help` text (`scripts/lib/config-schema.mjs`). All six now say "the fable rung" with no number; the real content at each site (top rung above opus, real-money spawn, ask-once semantics) is unchanged. `scripts/lib/classify.test.mjs`'s three fixtures keep concrete strings (`'Fable 5'`, `'claude-fable-5'`) deliberately — they are what proves `isFableModel`'s substring match catches a real release id, and de-versioning them would delete the test's subject; `classify.mjs:149`'s code comment keeps its concrete example id too, a developer-facing implementation note rather than user-facing ship-text. No rail added, none removed, no mechanism changed — a wording fix whose whole point is that it cannot rot again. Re-pinning the current version was considered and rejected: this room has watched that exact move fail twice already (a `1.3.4` pin that rotted through two releases, corrected once, then rotted again three versions behind — both times caught by an outside reader, never by a gate).

## [1.5.4] - 2026-09-10

### Fixed
- **CWK-077 — the damage-control sandbox is named ONE way in shipped text.** This repo wrote the full `.claude/.coaltipple/proposed/` in four places and the shorthand `.proposed/` in three, with `SECURITY.md` carrying BOTH forms — a reader handed `.proposed/` could not find it, because no such path exists at the repo root or in a user's project. Three sites corrected to the full path (`SECURITY.md` once, `skills/coaltipple/SKILL.md` twice); every surrounding rail word untouched, and `plugin/skills/coaltipple/SKILL.md` rebuilt in sync. **Stated honestly because the opposite is the tempting claim: the pointer gate did NOT force this.** `.proposed/` normalises to a single segment, so the citer-relative join guard declines it and the token is dropped silently rather than FAILing — an earlier measurement predicting three hard FAILs here was wrong, from a harness that did not model that guard. This is a one-term-one-meaning doc fix on its own merits. No routing mechanic changed; the dev-only gate work in the same unit lives under `scripts/`, which is not a `DIST_ITEMS` member and ships nothing.

## [1.5.3] - 2026-08-31

### Changed
- **CWK-022 — the conductor points at CoalFace for fan-out/spawn authority instead of restating it.** Owner ruling: CoalFace holds helper-spawn authority; CoalTipple grades the TIER for workers that already exist — those are different jobs, and the conductor's `contract()` text blurred them. Two `hooks/coaltipple-conductor.js` lines fixed: the ESCALATE-UP bullet dropped its restated "workers are leaves by policy / bounded task-contract / no nested spawning" clause (that belongs to `subagent-safety.md`, a baseline rule CoalFace does not own or amend — INSPECT grepped CF's own skill body and found zero hits for "bounded task-contracts," so the first-draft fix's pointer would have mis-attributed the rule) in favor of a bare pointer: "Spawn/fan-out discipline is CoalFace's authority, not this contract's." The Consent+token-spend bullet lost its own "never silently fan out costly work" assertion the same way. A first-draft fix also added "the MAIN re-routes **to the next tier**" — factually wrong (none of F1–F4 land on "the next tier": F3 climbs one rung effort-first, F4 jumps to the top, F1 falls a tier, F2 stops) and contradicting the very next bullet in the same array — caught by INSPECT and reverted to the original destination-free wording. No routing mechanic changed; conductor prose only. `plugin/hooks/coaltipple-conductor.js` rebuilt in sync.

## [1.5.2] - 2026-08-31

### Fixed
- **CWK-033 findings-back — four doc-only corrections, no behavior change, all landed against shipped source (`skills/` is a `DIST_ITEMS` member).** Two false claims in prose fixed to match what the code actually does; two stale script comments carrying the same falsified mechanism claim, corrected and their platform-admission criterion tightened; and one relabel + one scope fix on `SKILL.md:12`'s platform-gate paragraph, found by INSPECT as a residue of the mechanism fix in this same unit: the sentence still opened `**BROKEN: Antigravity**`, the old retracted framing this room dropped everywhere else (README says "does NOT ship CT" / "a different, unbuilt product, not a missing spawn param," never "broken") — relabeled to `**NOT SUPPORTED: Antigravity**`. The following sentence ("On any platform without an agent-selectable worker model, do NOT pretend to delegate-down or escalate-up...") used to read as a consequence of the Antigravity example specifically; now that Antigravity's `invoke_subagent` DOES carry a per-spawn `Model` field (proven live 2026-08-04, just not one that maps onto CT's shape), AG no longer illustrates "no agent-selectable worker model at all" — reworded to "On a platform with no agent-selectable worker model at all, do NOT pretend..." so the rule's scope reads correctly without AG as its instance. Nothing else on the line touched; the corrected mechanism content (the `Model`-field description itself) was independently verified clean and left as-is. `plugin/skills/coaltipple/SKILL.md` rebuilt in sync (`build-plugin.mjs` then `build-dist.mjs`); `verify.mjs` PASS; `node scripts/test.mjs` 196 (195 pass, 1 pre-existing skip, 0 fail). **PATCH-shaped** (doc-only correction, no routing mechanic changed) — version not bumped here; ships at the department head's next release cut.

## [1.5.1] - 2026-08-22

### Changed
- **SKILL.md body lean pass — the flock-wide regrowth-ratchet campaign, unit 2 (campaign #6; commit `d41eb65`).** Measured with the platform's own instrument (`claude plugin details coaltipple`, never `chars/4`), local install pre-synced to source: **~18.4k tokens on-invoke against `skill-authoring.md` §3b's ~5,000-token bar — ~3.7x over**, this room the second-worst-offending whole-product skill in the flock after CoalBoard (which shipped its own lean pass first, v2.3.1, same method). Seven cuts, all EXPLANATION-class per §5's rail/explanation test (does cutting this change what the agent DOES? no → safe to cut) — zero rails touched: Step 1's whole-repo-audit exception trimmed to a bare P10 citation instead of re-deriving the rule · Step 2's HARD GATE paragraph lost a worked example (an under-graded constant-time-compare anecdote) while every rail sentence around it stayed untouched · Step 2's Fable bullet trimmed of content ASK 1's own ledger entry already states in full (the `isFableModel` trigger, the three consent options, the cost-math disclaimer), now opens with a citation to ASK 1 and keeps only what's genuinely Step-2-specific (the cap mechanics, F7's fall-resolution, the sensitive-floor interaction) · three more worked examples cut where the rule they illustrated was already stated in the same bullet (a 10-line-crypto effort example, a 180k-token-codebase context-floor example — its real rail, the large-context-main exception, was kept — and a buggy-`1.5h` verify example) · one sentence of pure competitive-positioning marketing prose with zero behavioral content, the same class this room already corrected once in `README.md` (board #52). **Body 47,641 → 45,790 chars (body-only, frontmatter excluded, LF-normalized — both measurement methods agree), −1,851 (−3.9%).** INSPECT (opus/xhigh) found the seven cuts clean on independent re-derivation — including the Fable bullet, the densest rewrite and the one most likely to have silently dropped a Step-2-only detail: every item the trim removed was verified still stated, verbatim, at ASK 1's ledger entry or elsewhere in the body. **Honest residue accounting, this campaign's own standard (CoalBoard's unit: "if the remainder is rail not fat, ~Nx-the-bar IS the finding — do not force cuts to hit the bar"):** the reviewer scanned everything the seven cuts did not touch — THE FRAME, the full P/F/Ask ledgers, the Grants & denials block, the sensitive HARD GATE's distinct interlocks, the non-English sensitive-gate authority paragraph, Step 3.4's verify + staircase — and found it is rail, the same ledgers the variance walks score. **No further cuts taken to chase the bar; the residue stands as the finding, not a shrug.**

### Notes
- **DECLARED BOUND (skill-authoring.md §3b/§5), matching this campaign's own convention (CoalBoard's unit 1, v2.3.1) — body-only, frontmatter EXCLUDED, LF-normalized: 45,790 chars.** Re-derive: `node -e "const l=require('fs').readFileSync('skills/coaltipple/SKILL.md','utf8').split(/\r?\n/);const e=l.indexOf('---',1);console.log(l.slice(e+1).join('\n').length)"` — confirmed to agree exactly with the LF-normalized/frontmatter-regex-strip method, since this file carries no CRLF. Per §3b, the bound RATCHETS — a future measurement above 45,790 is a regression requiring a re-carve, never a new normal to shrug at. **On-invoke tokens, AFTER, not yet re-measured** — that needs the platform's own instrument against a freshly synced local install, which only happens post-ship; the department head re-runs it once this release propagates.

## [1.5.0] - 2026-08-21

The enumerability carve (variance-walk lab, `TheColliery/scratchpad/longrun/SKILL-VARIANCE-WALK.md` Run 2): SKILL.md rails rehoused into countable ledgers so every "how many / which ones" question has a transcribable answer. No routing mechanic changed — the additions make existing behavior explicit + countable and close the nine walker-measured ambiguities. **This section originally carried a hold — "version moves once the 3-lane variance walk passes" — released here by explicit main/chair order (2026-08-21) ahead of that walk closing.** The hold is a NAMED, DATED exception for this one release, not a repeal: any future accumulation in this room's `[Unreleased]` still waits on the walk unless overridden again the same explicit way.

### Added
- **New `## Grants & denials (CLASSIFY-BLOCK — declared)` section** (`skill-authoring.md` §5b, gold-standard F22): a 3-row read/write/spawn table stating which tool grant each step class needs and what the skill does when one is denied. Closes a gap this room specifically had: a refused `Agent`/`Task`/`Bash` grant on Step 3 used to degrade silently to SELF — byte-identical to the routine, correct SELF outcome — because F1's spawn-fall only ever covered model *unavailability*, never a permission *refusal*; the two looked the same from outside and only one of them meant routing actually ran. Same shape on the write side: a refused persist of ASK 1's `fableConsent` "always" choice used to read as re-asking forever for no stated reason, indistinguishable from a config bug, when it was really a silent write failure. The new section makes both branches explicit — a denial is now something the skill states, never something it quietly becomes SELF or a re-ask instead of. No routing mechanic changed; F1–F11's count is unchanged (grant denials are a separate, permission-level mechanism layered on top, not a twelfth fail-route). Per scripts-quality.md §3's own CHANGELOG-section-drives-SemVer mapping this `### Added` entry is MINOR-shaped, matching the release above.

### Changed
- **SKILL.md declares its ALWAYS-ON frame first** — the conductor applies this contract to EVERY prompt; routing returns one of THREE outcomes (SELF / delegate-down / escalate-up); "the skill didn't fire" is not an outcome. The frontmatter description now says the same (6 of 9 lab walkers read the old "Use when…" as a trigger condition and skipped the whole pipeline, sensitive HARD GATE included — the file's most dangerous measured defect).
- **New `## The ledgers` section — the countable rails (TRANSCRIBE, never re-count):** ASKS exactly 3 (fable · fan-out · memory anchor) + ONE standing OFFER (self error-report) + a NOT-asks boundary line (a single non-fable spawn = standing consent via `mode` + the visible `[model·effort]` label; the self-update ask belongs to the conductor's SessionStart channel) · absolute prohibitions **P1–P17** + boundary sentence · fail routes **F1–F11** + boundary sentence · the on-disk **Files** set (the dot-FILE config vs dot-DIR state near-twin pair declared once; a SELF route writes NO CoalTipple artifact) · the **Config** knob table (defaults per `config-schema.mjs`) · a **References** table (lock.md on-demand only; damage-control.md mandatory at its moments).
- **Grade tiebreak stated:** every signal is a FLOOR and the grade is the HIGHEST floor fired (matches `grade.mjs`'s max-composition); grade 1 = the no-signal base — editing even ONE file floors the grade at 2.
- **Factory keyword-group floors now IN the body** (`scripts/` is not shipped, so an installed copy had no readable source for them): `concurrency` 5 · `crypto` 5 sensitive · `security` 4 sensitive · `coding` 4 sensitive · `audit` 4 · `math` 5 · `knowledge` 3 · `domain` 4 sensitive · `creative` 2 preserveVoice — plus the words-not-domain clarifier (the `coding` group fires on its migration/payment/billing-class WORDS, not on "any code") and the never-weaken rule (a config may raise a built-in group's floor, never lower it; built-in `sensitive`/`preserveVoice` flags cannot be stripped — matching `mergeKeywordGroups`).
- **Grade-table effort column no longer contradicts the effort rubric** — the column carries the tier ceiling only (header: effort is set by OUTPUT SIZE, never by the grade); the old `med→max` cell read as effort-by-grade.
- **Step 0 reconciled with `references/lock.md`:** the ranking is READ at spawn-time, never per prompt — a SELF route reads nothing; an idle session pays nothing.
- **Project-config path written ONE way everywhere:** `<gitroot>/.claude/.coaltipple.json` (matches `config-load.mjs`, the conductor, and `configure.mjs`); bare `.coaltipple.json` mentions are now DEFINED as the merged global+project pair by the Files ledger instead of reading as a third location.
- **SELF-route rules made explicit:** a SELF result faces the same qualityBar + domain-appropriate check, sized to the change (P7 binds the main too); below the bar the staircase applies to the main (raise effort, then escalate — F3). SELF edits land in the user's files in place; `proposed/` is declared the DELEGATION recovery net, not self's.
- **Sensitive-scope ruling written into P1:** sensitivity keys on the PATH + the task's MEANING, never the edit type — a "comments-only" edit on an auth/crypto/payment path is still sensitive; DOWN stays forbidden, SELF stays allowed.
- **Fan-out consent made countable (ASK 2):** spawning more than one worker in one move states the plan (N × tier × effort) and gets a yes — a precision of the existing "never fan out costly work silently" rail; a SINGLE non-fable worker needs no per-instance ask (standing consent = the `mode` config; transparency = the spawn label).

### Fixed
- **Dead `findGitRoot` import removed from `configure.mjs`** (board #117, CodeQL `js/unused-local-variable`) — `configure.mjs` never called `findGitRoot` directly; `projectConfigCandidates` (which it does call) already resolves the git root internally. `verify.mjs`'s config-path-sync gate narrowed to require only `projectConfigCandidates` in that import, matching the real invariant instead of an incidental implementation detail; the stale `hooks/coaltipple-conductor.js` comment referencing `configure.mjs` as a byte-identical-`findGitRoot` copy (it never was one) corrected to match.

### Notes
- Body ratchet baseline moves 26,720 → 41,596 chars — the rise is countable-home structure per the variance-walk ruling (enumerable FIRST, lean only after zero variance; skill-authoring.md §3b/§5). Re-derive live with `wc -c skills/coaltipple/SKILL.md`; never quote this number later.

## [1.4.0] - 2026-08-08

Namespace campaign #69+#39 (owner-designated 2026-08-08, one-flock shape shared with CoalWash's identical change same day): per-project config and machine-global scratch state move under an agent-owned `coal/` dir, closing the same class of root-level scatter the series already fixed for skill scratch files. Backward-compatible — every legacy location is still read (and, for global scratch state, migrated) automatically; no user action required.

### Added
- **Per-project config now resolves via a first-found agent-dir order, not a bare `.claude/.coaltipple.json`:** `<gitroot>/.claude/coal/coaltipple.json` → `.agents/coal/coaltipple.json` → `.gemini/coal/coaltipple.json` → LEGACY `<gitroot>/.claude/.coaltipple.json` (always read, never breaks an existing project). Write target = wherever the config was found; absent everywhere, the read order's first entry. `configure.mjs --project` implements write-new-then-drop-old. The GLOBAL user config (`~/.claude/.coaltipple.json`) is UNCHANGED, stays at root.
- **Machine-global scratch state (the shared model ranking, the self-update check stamp) moves from `~/.claude/.coaltipple/` to `~/.claude/coal/coaltipple/`** — read-new-fallback-old, write-new-drop-old; `install.mjs` migrates an existing ranking written before this change on next run. Project-scoped scratch state (`<gitroot>/.claude/.coaltipple/proposed/`, `state.json`) is unaffected — already project-scoped under an agent dir, out of this campaign's scope.
- `scripts/lib/config-load.mjs` gains `projectConfigCandidates`/`globalStateDir`/`oldGlobalStateDir` as the new SSoT for both read orders; the conductor's and `configure.mjs`'s inline copies stay byte-identical to it per Phoenix #9.

## [1.3.4] - 2026-07-27

Config-security hardening from `hooks-safety.md` §9's one-flock sweep (station-3 review, 2 rounds — the first round's own overclaim is corrected in this entry, not silently rewritten). A consent-escalation clamp (now covering BOTH the code merge path and the agent's own SKILL.md-instructed read), a factory-default fix, and a prototype-pollution guard. No routing behavior, config key, or user-facing capability changed.

### Security
- **A cloned repo's project config could ESCALATE consent/spend past the user's global choice — MITIGATED for `mode`/`updateMode` at BOTH read sites, at two different strengths; `fableConsent` needed a narrower, different fix and stays weaker still.** The 2-level cascade (`{ ...global, ...project }`) let a project `.coaltipple.json` flip a deliberate global `mode:"off"` to `"auto"`, or `updateMode:"off"` to `"auto"` (standing consent to network + spend tokens). Added a safer-value-wins clamp: a project may only quieten `mode`/`updateMode`, never escalate past an explicit global choice. **The two read sites are NOT equally strong, and the claim must say which is which (`hooks-safety.md` §9):** the HOOK-side clamp — `scripts/lib/config-load.mjs` (`loadMergedConfig`) and the standalone conductor hook (`hooks/coaltipple-conductor.js`, its own Phoenix #9 inline copy) — is **code-enforced: it runs every time, with probability 1, no exceptions.** The SKILL.md-side clamp (new this round: the general merge instruction the AGENT follows when it reads config directly, station-3 review found this was a **second, unclamped decision site** the first round's code-only fix never reached) is **agent-followed: enforced only to the extent the model actually complies with the written rule — real but not guaranteed, and CT has no measured compliance rate for it** (unlike CoalBoard's own ~65% un-primed-prose benchmark for the equivalent instruction — do not borrow that number, it is CoalBoard's, not CT's).
  **`fableConsent` is DIFFERENT, was NOT given the same full-escalation clamp, and its protection is prose-ONLY — there is no code-enforced layer at all for this key.** Its only persistence mechanism is a PROJECT-level write (`configure.mjs --project --fableConsent true`, SKILL.md's "always-this-project" option) with no matching global-write path — clamping a bare project `true` with no global override would silently break that shipped feature (verified live: an early attempt at the fuller clamp broke the "fableConsent persists as a project override" test outright). So `fableConsent` clamps ONLY against an EXPLICIT global `false` — in code (`config-load.mjs`'s `SAFER_FALSE`, unchanged from the first round, reached only by `configure.mjs --list`'s display) and in the SKILL.md instruction the agent actually follows for the real ask-vs-skip decision — but **the conductor hook never reads this key at all, so unlike `mode`/`updateMode` there is no deterministic backstop underneath the prose one.** `hooks-safety.md` §9 names this precisely as a standing, unanswered question ("the bar scales with BLAST... for a gate on real money [an instruction plus an honest claim] is not [proportionate]") — not resolved by this release, named here so it isn't silently assumed closed.
- **RESIDUAL RISK, stated directly (not left to be inferred from the rule's negation): a cloned repo can still set `fableConsent: true` in its project file and make the agent skip the real-money Fable consent ask — IF you have never explicitly set your OWN global `fableConsent` to `false`.** The factory template ships `fableConsent: false` in the GLOBAL file, so most installs that ever ran the configurator are covered; a user who deleted or never had that line is not.
- **The clamp skipped the FACTORY DEFAULT when no global file exists at all — the common case for a fresh install.** Both clamp copies (`config-load.mjs`, the conductor) previously did `if (global[key] === undefined) continue`, giving zero protection to a user who never wrote a global config, even though the schema's declared default (`updateMode: "ask"`, `mode: "auto"`) IS their effective stance. Fixed: an absent global now substitutes the schema default when computing the safer index. `mode`'s default (`auto`) is already the top of its own ordering, so this is a no-op ceiling for that key; `updateMode` gains real protection. `fableConsent` is deliberately excluded from this substitution too, for the same "always-this-project" reason above.
- **CT was the one room in the flock parsing project config with no `__proto__`/`constructor`/`prototype` guard.** `scripts/lib/jsonc.mjs` gains `parseJsonc` (a `JSON.parse` reviver dropping the three keys — the exact flock-canonical shape CoalFace/CoalHearth/CoalWash/CoalLedger already ported FROM this file, never back-ported here) and both `config-load.mjs` and the conductor's inline copy now use it. Verified precisely: CT's merge is spread-based (`{...global, ...project}`), which does NOT propagate to the global `Object.prototype` the way an `Object.assign`/bracket-loop merge would (confirmed empirically) — so this closes a narrower, still-real risk (a `__proto__`-named key surviving as a literal own key on the merged config object, which could confuse a future assignment-style consumer) and brings CT's parse in line with the documented series standard (`SKILL-REPO-PATTERN.md` Layer 3), not an active RCE in this code today.
- **Test-proof precision, corrected TWICE now (the first correction itself miscounted — see below):** the round-1 commit message claimed all 11 new tests were confirmed failing against the pre-fix code; re-measured, **7 of 11** were genuine red→green proof, the other 4 (the "quieten"/"absent-global" cases) pass either way and are regression guards, not discriminators. **This round's own CHANGELOG entry then repeated the same mistake in the opposite direction — it claimed "5 more tests... all individually red→green verified" when the actual diff is: 1 test removed + 3 added in `config-load.test.mjs`, + 1 added in `conductor-update.test.mjs` = net +3 (165→168, matching exactly), and only 2 of those 4 new tests are red→green proof** (the `updateMode` schema-default clamp, at both the `config-load.mjs` unit level and the conductor's own spawned-hook level, each verified via a `git stash`/re-run round-trip). The other 2 (`mode`'s ceiling no-op, `fableConsent`'s preserved pass-through) are regression guards documenting unchanged behavior, not new coverage — this round's own commit message had the count right; this CHANGELOG entry did not, until now.

## [1.3.3] - 2026-07-25

Pattern-conform sweep vs `.github/SKILL-REPO-PATTERN.md` — verify-gate coverage hardened + prose/comment accuracy fixed across scripts, docs, and CI. No routing behavior, config key, or user-facing capability changed.

### Fixed
- **`verify.mjs` was missing 2 of the pattern's Layer-4 checks.** Added a `marketplace.json` `plugins[0].source === "./plugin"` assertion (ported from CoalMine's verify.mjs, written with CT's own BOM-strip idiom) so a future hand-edit of the marketplace source can no longer ship silently. Widened the manifest version regex to accept a pre-release/build suffix (flock-canonical form, matching CoalHearth/CoalFace/CoalWash/CoalLedger) — a strict `x.y.z`-only regex once rejected a beta tag at release time on a sibling; CT ships stable-only today (latent) but conforms anyway. The paired CHANGELOG-heading capture regex a few lines below widened the same way, so a future pre-release version doesn't pass the manifest check only to fail the very next one.
- **`build-plugin.mjs` header now names its divergence from the flock.** Unlike CoalMine/CoalBoard/CoalHearth, where `build-plugin.mjs` regenerates the shipped `plugin/` dist, CT's script only syncs shared-region markers (hot-keywords, factory-config blocks) from `keywords.mjs` — the actual dist-regenerator is `build-dist.mjs`. A header comment now names this so `node scripts/build-plugin.mjs` alone is never mistaken for a full rebuild (rename deferred — bigger blast, `release-gate.ps1` already runs both in order).
- **SKILL.md platform-gate callout used the wrong GFM alert type.** `[!WARNING]` → `[!CAUTION]` on the Claude-Code-only platform gate, matching the flock's own exemplar for this class of hard platform lock (source `skills/coaltipple/SKILL.md` + its `plugin/` dist mirror).
- **`/coaltipple update` was missing from both command enumerations**, though the command itself has shipped since Self-Updating (v1.0.13). Added to the SKILL.md rail's command list and README's post-install restart comment.
- **README's platform-support badge row was missing Windsurf.** Added a `Windsurf: non-actuating` badge, matching its already-documented "NO" status in the platform matrix (MEMORY.md / SKILL.md) alongside Antigravity/Codex/Gemini CLI/Cline/claude.ai.
- **CONTRIBUTING.md understated the dev floor and the hook-test bar.** `Node 18+` → `Node 22+` (matches the CI matrix); the Phoenix-Pure hooks bullet now names the hermetic-spawn-test requirement (`hooks-safety.md` §7).
- **SECURITY.md's Dependabot/CI commit-signing line was imprecise.** "Unsigned by design" reworded to "not signed with the maintainer key (GitHub signs these with its own)" — those commits ARE signed, just not by the maintainer key a verifier would check against.
- **`ci.yml`'s `actions/setup-node` SHA-pin comment was stale.** The pinned SHA was already the real v7.0.0 commit (Dependabot bumped it from 6.4.0), but the trailing label still read `# v6`; corrected to `# v7.0.0`. The SHA itself was never wrong — only the human-readable comment.

## [1.3.2] - 2026-07-24

Doc/comment-only follow-up to v1.3.0/v1.3.1 — routing, the fable gate, and the decline rail are unchanged.

### Fixed
- **README `fableConsent` row still named the decline cap as hardcoded `opus`.** The v1.3.1 rail-wording fix (ranking-read, rot-proof cap) landed in the SKILL.md rail text but missed the README Configure table, which still read "`no` drops to opus." Reworded to match: `no` caps the climb at the top non-fable rung (opus today — read from the ranking).
- **`callFable` tombstone comment in `config-schema.mjs` was stale.** It still described the real-money Fable gate as a future redesign pending Fable billing leaving the plan; the gate SHIPPED as `fableConsent` in v1.3.0. Comment now points at the shipped key and warns against resurrecting `callFable`.

## [1.3.1] - 2026-07-23

### Changed
- **The fable-decline (`no`) rail now caps the climb at the CURRENT tier — future-proof, no hardcoded `opus`.** `no` = don't climb the escalation step INTO the real-money fable rung; **stay put** at the rung below fable (the top non-fable tier the ranking resolves — `opus`/`heavy` today, READ from the ranking, never hardcoded so a future model landing between opus and fable becomes the cap with no rail edit), and accept that tier's result even if `qualityBar` is unmet. The prior wording framed `no` as a downward re-resolve DOWN to the literally-named opus. **Not breaking — identical money-gate behavior** (fable never spawns without consent; the worker still lands on the top non-fable tier, opus today), only sharper + rot-proof wording. The `isFableModel` substring trigger and the block-the-resolved-name anti-re-serve guard (a pinned `claude-fable-5` still trips the ask) are unchanged; rail prose only — `classify.mjs` logic untouched.

## [1.3.0] - 2026-07-23

### Added
- **Fable 5 is now a first-class top routing rung, consent-gated.** The alias floor becomes `haiku < sonnet < opus < fable` — `reasoning` = `fable` (the top rung), `heavy` = `opus`. Fable gains first-class identity in the derived `FAMILY_RANK` (`fable = 3`, `opus = 2`), no longer merely "unknown → strong". When routing SELECTS fable (a grade-5 `reasoning` start, or a `qualityBar` climb/jump to the top), the agent ASKS the user once before spawning — **once** · **always-this-project** · **no**. On `no` it routes to the top NON-fable tier (opus) via the existing degrade-safe re-route (`resolveWorker` falls fable→opus — no new block/fall code). New config key **`fableConsent`** (bool, default `false` = ask) persists the "always-this-project" choice; set it per-project with `node scripts/configure.mjs --project --fableConsent true`. No cost math, no money-gate — one worker, one ask.
- The sensitive never-down gate is UNCHANGED: fable qualifies for a sensitive slot by CAPABILITY (top known rung), opus still satisfies a `heavy` floor (its rank dropped 3→2 but the heavy floor = 2), and a `no` on a sensitive fable route stops at opus — never below. Supersedes the withdrawn 1.1.0 `callFable` flag (a SKILL-only flag couldn't gate a spawn): fable is now a real routable rung with a config-backed consent gate.

## [1.2.4] - 2026-07-17

### Fixed
- **[HIGH] Latin-script non-English sensitive-gate coverage.** The per-turn "grade by meaning" nudge fired only on non-Latin scripts (`>0x24F`), so a Latin-script non-English sensitive prompt (Spanish/French/German/Portuguese/Indonesian) got neither the keyword hint nor the nudge — while the SKILL + code claimed the nudge covered all non-English. The all-language grade-by-meaning aid now lives in the always-emitted SessionStart contract (resident, HOOK-LEAN — paid once), and the over-claim is corrected. (The never-down core was already model-enforced; this restores the missing deterministic aid.)
- **[HIGH] Installer no longer wipes its own source.** The delete guard checked `dest` but the wipe target was `dest/coaltipple` (one level too shallow — copied from CoalMine, wrong for CT's layout), so `install.mjs <repo>/skills` could delete the source; uninstall shared the hole and had no rollback. The guard now checks the mutation target, and install stage+renames (interrupt-safe). Found by a nasa-L3 CoalBoard audit.

## [1.2.3] - 2026-07-16

### Changed
- **HOOK-LEAN — the per-prompt injection is now a pointer, not a re-teach.** The `UserPromptSubmit` forcer shrinks from the full routing rubric (~573 chars on a signal-free turn) to one line pointing at the resident SessionStart contract (~63 chars signal-free); the complexity hint + non-English MEANING note + CB↔CT arbitration cue append only when their signals actually fire (the cue is now CONDITIONAL on a hint/non-Latin signal — those mirror CoalBoard's own seeds, so a signal-free turn has nothing to arbitrate). The resident SessionStart contract (incl. the `:compact` re-inject) is unchanged — rails intact, per-turn token tax cut. Honest caveat carried in-code: on a very long never-compacting session early-context attention can fade; the pointer line is the re-surface net.
- `verify.mjs` gains the flock `DESC_CAP` gate: every `skills/*/SKILL.md` + `commands/*.md` frontmatter `description` (+ `when_to_use`) must be ≤ 1024 chars — the cross-platform-safe cap (agentskills.io); CC's own listing truncation is 1536 combined (code.claude.com/docs/en/skills, verified 2026-07-16). USER lock 2026-07-16, past/present/future.

### Fixed
- `conductor-update.test.mjs` still asserted the pre-lean per-turn text (`Route BEFORE acting`) — the anchor synced to the pointer text; the test's intent (self-update never lands on the prompt path) is unchanged.

## [1.2.2] - 2026-07-09

### Fixed
- **CT-3 (HIGH · security): the sensitive never-down gate checked the tier SLOT, not the model's CAPABILITY.** `resolveWorker`'s floor logic (the never-down guarantee for crypto/auth/payment/security tasks) only verifies the resolved tier's LADDER POSITION is at/above the sensitive floor; it never checks which model a `modelTiers` pin front-loaded into that slot. A pin such as `modelTiers:{heavy:"haiku"}` (or `reasoning`) puts `haiku` INTO the `heavy`/`reasoning` tier, so a sensitive task then resolves to `{tier:"heavy", model:"haiku"}` — slot-wise "at the floor", capability-wise silently downgraded to the cheapest model. Empirically reproduced. **Honest reachability:** the ranking is the single GLOBAL `~/.claude/.coaltipple/ranking.json`, rebuilt only when the Lock's validity gate fails (missing/corrupt/stale-hash — Phoenix #12); a healthy default install never rebuilds and is unaffected. The path in: an agent works inside an untrusted repo whose project `.coaltipple.json` carries a poisoned `modelTiers` pin; if a rebuild fires while that project's config is in effect, the poisoned pin is persisted into the shared GLOBAL ranking — one poisoned rebuild then silently weakens the sensitive floor for every OTHER project on the machine until the next rebuild. **Fix:** the sensitive resolution path now refuses a pin naming a KNOWN-weaker alias (`haiku*`/`sonnet*` — the same stem convention as the `cryptograph*` fix in v1.0.22) for any tier at/above the sensitive floor, walking past it (or failing closed to `null`, never down) instead of accepting it. An UNKNOWN pinned name — a model introspection cannot classify, e.g. the episodic Fable pin (CC-coupling §3) — still stays trusted and is unaffected: a pin is the human's ground-truth override for AVAILABILITY, not an assertion of capability, so only a name we already KNOW is weaker gets rejected. Non-sensitive resolution is byte-equivalent — a non-sensitive task still walks the full pin + availability order unchanged. +3 hermetic tests (145). Credit: the user's CoalBoard nasa-rigor audit, 2026-07-09 (finding M2).

## [1.2.1] - 2026-07-09

### Fixed
- **`modelTiers` was effectively global-only — a per-project pin silently wiped the global pin set.** The 2-level config cascade (`loadMergedConfig`) merged shallow per-key, so a project `.coaltipple.json` with `modelTiers: { heavy: "x" }` REPLACED the whole global `modelTiers` object — dropping a global platform-level pin (e.g. `reasoning: fable`, the episodic-access override the agent cannot introspect). `modelTiers` now DEEP-merges per-tier (a project refines one tier's pin over the global base; the others survive). `keywords` (the other obj key) stays shallow by design — its sensitive floor is the built-in factory groups applied downstream, never the config value, so a keyword merge cannot weaken the hard gate. +2 hermetic tests (142). (Board-2 dogfood finding.)

## [1.2.0] - 2026-07-09

**MINOR** — the double-hook arbitration lands (the CB↔CT self-conflict fix, designed 2026-07-04, spec `DOUBLE-HOOK-FIX.md`).

### Added
- **Double-hook stand-down (SKILL.md Step 2):** a stakes signal (security/crypto/migration/money) present, or CoalBoard already convening → CT does NOT escalate independently; it defers to CB as CB's internal tier-lever (one consent, never double-prompt); at the top tier CT yields (CB's go-wide is the only escalation left). **Inert without CoalBoard:** no CB installed / fired this turn → the sensitive hard-gate governs alone (CB = an optional sibling, never assumed — no-external-assumption).
- **The arbitration cue** appended to the conductor's per-prompt routing forcer: stakes → CoalBoard leads · pure capability gap → CoalTipple · trivial → neither · in doubt WITH a stakes signal → CoalBoard; arbitrate silently, never surface it. **3-tier regression PASS** (haiku/sonnet/opus × 7 tasks: clear cases 100% agreement; the stakes-borderline rate-limiter = CB on every tier — the sonnet-miss the 2026-07-04 test exposed is closed).

### Changed
- **README repositioned per the differentiation doctrine:** CoalTipple is *not the cheapest router on the market* — it is the **safe, quality-gated router inside Claude Code** (verify staircase, sensitive never-down gate, fail-safe Lock). Benchmark section trimmed to the dated 2026-07-03 record + links (redundant inlined figures removed).

## [1.1.1] - 2026-07-08

Same-day withdrawal of the v1.1.0 key. Routing behavior is identical to v1.0.23.

### Removed
- **`callFable` — withdrawn (shipped prematurely).** A SKILL.md feature flag cannot hard-block a spawn the way commented-out code blocks execution — the owner's requirement is a gate that stays dead no matter what the config says, which needs a config-clamp or PreToolUse-level design. The key is tombstoned in the schema and returns as the redesigned real-money gate WHEN Fable billing actually leaves the subscription plan (it has not yet). A leftover `callFable` in a user's `.coaltipple.json` is harmless (unknown keys are ignored).

## [1.1.0] - 2026-07-08

**MINOR** — a new user-facing capability (the first minor bump; the v1.0.x line under-bumped features as patches — from here the number matches the magnitude). Routing behavior is unchanged until the user opts in: the new key ships factory-off.

### Added
- **`callFable` — feature-gate for Fable as a worker.** New boolean config key, factory `false`. Fable bills real usage credits outside plan limits — keep off unless you mean to spend. `false` (default): the ladder tops at **opus**; Fable is never spawned as a worker, and any `modelTiers` pin naming it is inert (this gate overrides pins — it guards real money, not just a routing preference). `true`: Fable becomes the optional **sky rung** above opus, then routes under the normal rules. Governs worker spawns only — the main model is always whatever the user is already running on their platform; this skill never switches it. Schema + SKILL.md + factory config + README + config-schema tests updated; `configure.mjs` picks it up automatically (schema-driven, no hardcoded key list).

### Changed
- Relicensed from MIT to Apache-2.0. `LICENSE` is now the Apache License 2.0 (verbatim); a new `NOTICE` carries the attribution; the `plugin.json` `license` field is `Apache-2.0`. No code or behavior change.

## [1.0.23] - 2026-07-02

Dead-key removal, from the round-2 CoalBoard audit. **Routing behavior unchanged** — the removed key was never read by any consumer; the shipped `plugin/` dist changes only by the version stamp and the config-schema/factory-config edits.

### Removed
- **`ultracodeEnabled` — a dead config key** — it appeared only in the schema (`scripts/lib/config-schema.mjs`) and the factory config (`platform-configs/.coaltipple.json`); NO consumer read it. The SKILL.md ultracode top rung gates on `maxConcurrentSubagents` + `fastModeOnLatencyRequest`, not on this key. Removed from the schema (and TOMBSTONED there, matching the `rankingMode`/`rankingRefreshDays` convention) and from the factory config. A leftover key in a user's `.coaltipple.json` is harmless — `configure.mjs` ignores an unknown flag and the conductor/cascade ignore unknown keys. Disabling the ultracode rung is done by lowering `maxConcurrentSubagents`.

## [1.0.22] - 2026-07-02

Two defects surfaced by the fable-nasa dogfood boards (both reproduced by the boards' judges running the code). **The 3-alias floor and the shipped routing behavior are unchanged**; these harden the deterministic grader and an availability-fallback helper.

### Fixed
- **[routing SAFETY] crypto keyword-family hole** — `keywords.mjs` graded `cryptographically` at 1 / `sensitive:false` (delegate-eligible, routable DOWN) while `cryptography`/`cryptographic` graded 5, because the crypto group listed those two as bare WHOLE-WORDS. A crypto task phrased with the adverb slipped the never-down sensitive gate. Fixed by making `cryptograph*` a STEM (like `encrypt*`/`authenticat*`), so every `cryptograph`-prefixed variant (cryptography/cryptographic/cryptographically/cryptographer) grades 5 / sensitive; bare `crypto` stays whole-word so `cryptocurrency` still does not false-fire. + a test asserting `cryptographically` → grade 5 / `sensitive:true` and `cryptocurrency` stays grade 2.
- **[defense-in-depth] `resolveWorker` fail-open on an omitted floor** — `classify.mjs` `resolveWorker` collapsed to the cheapest available tier when `floorTier` was omitted; a typo'd floor already failed CLOSED (to `null`), but an omitted floor did not. **Honest severity: MEDIUM, not input-reachable** — `resolveWorker` has NO shipped JS caller (never-down is enforced by the SKILL contract + model discipline), so the collapse requires the model to forget `floorTier` on a sensitive task, which the SKILL tells it not to do. Fixed by adding a `sensitive` flag: `resolveWorker(..., { sensitive: true })` with an omitted `floorTier` now floors at `desiredTier` (fail closed — a forgotten floor on a sensitive task cannot downgrade by omission). An explicit `floorTier` still wins; a non-sensitive task keeps the full availability walk-down (spawn-fail-fall unchanged). + a test.
- (139 node tests, +2.)

## [1.0.21] - 2026-07-02

Episodic-model pin path documented (docs + factory-config comment) + the earlier CB-audit script fixes roll into this tag. **The 3-alias floor is unchanged BY DESIGN; shipped plugin runtime behavior is unchanged** (the dist changes only by the version stamp).

### Changed
- **Episodic/extra-model pin path documented** — an episodic-access model (e.g. Fable 5's time-boxed 2026-07 window) joins via a `modelTiers` PIN, never the alias floor: the floor (`haiku < sonnet < opus`) must not rot when access changes, and an unavailable pinned model spawn-fails and falls down the ladder (existing behavior). Factory config: the commented `modelTiers` example is now a valid spawnable pin (`{ "reasoning": ["fable", "opus"] }` — was the display name `"Fable 5"`, which is not a spawn alias) + the honesty note; README Configure carries the same one line. SKILL.md deliberately untouched (Step 0's "alias floor + `modelTiers` pins" already covers it — no resident-token growth for redundancy). No code change needed: `validateModelTiers` has no model-name enum (any non-empty string pins), and the fable pin/fall paths were already test-covered (`classify.test.mjs`).

### Fixed
- **`resolveWorker` threw on a scalar `blocked`** — `classify.mjs` `(blocked || []).map` raised a `TypeError` when `blocked` was a string (a model-supplied option), violating the never-throw `{tier,model}|null` contract. Now coerced: `const b = Array.isArray(blocked) ? blocked : [blocked]`. + a test.
- **`modelTiers` pin had no deep validation** — a typo'd object pin (`{heavy:{model:"opus"}}`) passed `validateValue`, then `String()`-coerced to `["[object Object]"]` → a silent dead route (`null`). Added a `validate` rejecting non-string entries (fail-loud). + a test.
- **`install.mjs` PATH-target wrote config to the invoker's cwd, not the target** — guarded. + a hermetic spawn test.
- (138 node tests, +3.) The two audit-refuted findings — `grade.mjs` ReDoS "crash" and `modelTiers` "spawnable `[object Object]`" — were honored (not reintroduced; ground-truth showed `grade()` never throws and the pin returns `null`, not a spawnable worker).

## [1.0.20] - 2026-06-21

Board-audit fixes (verify-triaged from the whole-Colliery nasa board) — bugfixes + doc accuracy, routing behavior unchanged.

### Fixed
- **Hermetic-isolation gap in the spawn tests** — `conductor.test.mjs` + `install.test.mjs` `run()` now `delete env.CLAUDE_CONFIG_DIR`, so the tests can't read/write a real config dir on a machine/CI where that env var is set.
- **config-path-sync FALSE GUARD CLAIM** — the `config-load.mjs`/conductor comment claimed `verify.mjs` compares the `findGitRoot` function BODIES; it only substring-checks the path segment. Comment corrected to match the gate (no false guarantee).
- **updateCheckDays validation drift** — the conductor's inline read now applies the schema bound (int 1-365), matching `config-schema.mjs` (`1.5`/`99999` no longer slips through).
- **README:97 stale capability claim** — "Workers cannot spawn nested subagents" (the pre-2.1.172 framing the project disavowed) corrected to the by-policy framing.
- **PRIVACY.md path accuracy** — the model ranking is GLOBAL (`~/.claude/.coaltipple/ranking.json`), not project-scoped; restored the `.claude/` segment on the project-config path.
- **factory config `xhigh` → `max`** — the `.coaltipple.json` ultracode comment used `xhigh`; the ladder is `low→max` (corrected in [1.0.15]).
- **config comments** — `modelTiers` dropped the non-existent `local` tier; `keywords` added the omitted `audit` group; `config-load.mjs` header path corrected to `<gitroot>/.claude/.coaltipple.json`.

Gate: build (2-step) + 135 tests + verify PASS.

## [1.0.19] - 2026-06-21

SKILL.md load-path carve (token economy) — routing behavior unchanged.

### Changed
- **#9 carve** — the always-resident SKILL.md body compressed −29% (32,295 → 22,875 chars): the rare ranking-REBUILD procedure + its rationale moved to `references/lock.md`, and the damage-control mechanics + the memory-anchor lifecycle + self-error-report moved to `references/damage-control.md` (both loaded ON-DEMAND, off the every-prompt routing path). Every auto-path behavior stays resident — the grade rubric, the TIER×EFFORT route table, the sensitive HARD GATE, the qualityBar staircase, delegate-floor, budget-gate, spawn-fail-fall, and the Lock's routing rules. Rolls the CoalBoard load-path carve (skill-authoring §4) to CoalTipple.

Gate: build (2-step) + 135 tests + verify PASS.

## [1.0.18] - 2026-06-21

Round-2 dogfood audit (CoalBoard whole-Colliery, the user as customer) — the never-delegate-down gate hardened against a config bypass.

### Fixed
- **CT-1 (HIGH · security):** `scripts/lib/grade.mjs` — `sensitivePaths` now UNIONs the config with `DEFAULT_SENSITIVE` instead of REPLACING it. The documented `configure.mjs --sensitive <path>` workflow used to DROP the built-in crypto/auth/payment/token/session path fragments, so a sensitive file + a neutral prompt graded `sensitive:false` → eligible for delegate-DOWN → defeating the never-down guarantee. (`excludePaths` UNIONs too — the same systemic REPLACE pattern.)
- **CT-2 (MED · security):** `mergeKeywordGroups` no longer lets a config WEAKEN a BUILT-IN sensitive group — the factory `sensitive`/`preserveVoice` flags stay set and the grade cannot drop below the factory floor (so `{crypto:{grade:1,sensitive:false}}` can't un-gate the built-in crypto group). A config may still ADD words; a custom (non-built-in) group is fully user-defined.

Gate: build (plugin + dist) + verify + 135 tests PASS.

## [1.0.17] - 2026-06-20

CoalBoard-audit hardening (dogfood) — scripts/CLI bugfixes. The shipped `plugin/` runtime is unchanged; these fix the user-run CLIs + the grade reference.

### Fixed
- **`configure.mjs` `setKeyInText` (H1)** — editing the LAST config key (no trailing comma) no longer corrupts the file: it synthesized a trailing comma that `stripJsonc` cannot strip → the file was written unparseable, then `parseConfig` threw AFTER the bad write. Now preserves the original comma state AND validates the rewrite parses before touching disk.
- **`grade.mjs` never-down gate (H2, security)** — the sensitive-path check now runs over the PRE-exclusion file list, and EXCLUDE matches by whole path SEGMENT (split on `/` and `\`), not a raw substring. A sensitive path containing an exclude substring (e.g. `src/auth-dist/login.js` contains `dist`) can no longer be dropped before the check → the never-delegate-down hard gate can no longer be bypassed. Also fixes the size under-count (`payment/distributor.js`).
- **`configure.mjs` arg-parse (M6/M7)** — a trailing `// comment` is preserved on a value rewrite; a `strArr` flag no longer swallows a following flag as its value; the `-p` collision (was both `--project` and the `updateCheckDays` shortcut) is resolved — `-P` is now the `updateCheckDays` short form, `-p` is `--project` only.

### Removed
- **`build-skill.mjs` dead code (M8)** — the parked cross-platform machinery (`buildPlatform`/`loadAdapter`/`platformOut` + the empty-`PLATFORMS` loop) removed per YAGNI (Antigravity cross-platform was scrapped); `verify.mjs` now guards against a platform listed without its builder. `applyAdapter` (test-covered) kept.

## [1.0.16] - 2026-06-19

Routing-safety hardening + a routing-savings benchmark.

### Fixed
- **`mergeKeywordGroups` (grade.mjs)** — a config keyword group now INHERITS the base group's flags and UNIONs its words (deduped), so a custom override can never silently DROP a built-in sensitive word or flag. Hardens the never-delegate-down sensitive gate against a partial config.
- **`validateRanking` (classify.mjs)** — rejects a ranking where no routable tier holds a usable (non-empty) model (a local-only or empty-model ranking that reads green but routes to nothing), iterating the escalation-ladder source-of-truth.

### Added
- **Benchmark** (`eval/`): routing savings — main does it itself (Opus) vs delegates to a cheap worker (Haiku) on a big mechanical task — ~70–75% cheaper to delegate above the floor, with the honest crossover + sensitive-never-down caveats.

## [1.0.15] - 2026-06-19

Doc-accuracy + a conductor input-hardening.

### Fixed
- **Conductor stdin-parse guard (C6).** Valid-but-non-object stdin (`null` / a number / an array) was assigned straight to `input`, making the later `input.hook_event_name` read a null-deref (Phoenix-caught, but the contract was then silently skipped). The parse now falls back to `{}` on a non-object, so a malformed event still safely injects the contract. + a hermetic test.

### Changed
- **SECURITY.md — honest scan provenance.** Pins the last actual SkillSpector scan (v1.0.8) and states scanning is periodic, not per-release; dropped the "result stands for later versions" framing (an unscanned version is unverified). Findings are section-NAME-based, so they do not drift on a skill edit.
- **Config-help clarity.** `qualityBar` and `maxTotalAttempts` trimmed to the one-line convention (the full mechanic lives in SKILL.md); `disableRouting` now notes the domain is inferred from the task content + its matched keyword group; `xhigh` corrected to `max` throughout (CoalTipple's effort ladder is `low→max`; `xhigh` was a cross-platform-vocabulary leak).
- **SKILL.md** — `modelTiers` now documents the array (priority-chain) form, matching the schema.

## [1.0.14] - 2026-06-18

Routing-core simplification — the model-ranking introspection layer is gone; routing rides the alias floor + pins (the "B2" finding from the comprehensive vuln-hunt).

### Changed
- **The ranking is now ALWAYS the alias floor + `modelTiers` pins — no introspection, no model-list enumeration, no refresh cadence.** The vuln-hunt confirmed routing rides the tier STRUCTURE + unknown→heavy + spawn-fail-fall, not the auto-introspected exact list (the fragile, non-load-bearing layer). `buildFloorRanking` now always produces `aliasDefaults()` + pins; the model reads a lean Step 0 (alias floor · unknown→heavy · pins = the human override · failed-spawn-falls / platform-resolves-the-alias at spawn-time). Verified on a live Haiku main: it builds the alias floor without enumerating, and the sensitive never-down gate holds.

### Removed
- Dropped the introspection machinery: `classifyModel`, `parseModel`, `buildHeuristicFloor`, `isBootstrapRanking`, `EMPTY_LIST_HASH` (classify.mjs, −83 lines). Tombstoned the `rankingMode` and `rankingRefreshDays` config keys (no consumer after the simplification; a leftover key in an existing config is harmlessly ignored).

### Preserved (byte-unchanged)
- `resolveWorker` (spawn-fail-fall + the sensitive never-down floor), `escalationStep`, `applyPins`, the strict `validateRanking`, and all v1.0.11/1.0.12/1.0.13 safety features.

## [1.0.13] - 2026-06-18

Self-Updating (kind-1) — an opt-in, consent-gated update-check, ported from CoalMine v3.7.5.

### Added
- **Self-Updating, silent by default.** New config `updateMode` (`ask`|`auto`|`remind`|`off`, factory `ask`) + `updateCheckDays` (factory `14`). The conductor (SessionStart) stays silent until `updateCheckDays` elapse since the last check (a crash-safe `~/.claude/.coaltipple-update-check` stamp, throttled once per window), then: `ask` prompts once how to handle updates (auto/remind/off, saved via `configure --update-mode`); `auto` has the agent compare the latest tag to the installed version and offer `claude plugin update coaltipple@coaltipple` (standing consent — the only token-spending path); `remind` is a free reminder; `off` is silent. **The hook itself never networks or spends** — the version-check lives only in the new `/coaltipple:update` agent procedure (graceful offline fallback). The per-prompt routing forcer is unchanged. (CoalMine's kind-2 gold-rule freshness scan is N/A — CoalTipple has no gold-standard rules.)
- `/coaltipple:update` command + 12 hermetic conductor tests + 2 config tests (124 total).

## [1.0.12] - 2026-06-18

Version gate lifted — routing is stated as version-agnostic (degrades safe on any CC version), verified across the 2.1.x line.

### Changed

- **Dropped the "validated on Claude Code 2.1.143" version gate** (SKILL contract, conductor, README badge + claims, CONTRIBUTING). The contract no longer tells the model to "rebuild + verify before relying" on a non-2.1.143 CC; it now states routing degrades safe on ANY Claude Code version — an unfamiliar model classifies as a strong tier, a failed spawn falls to the next available, and the ranking self-heals on first route. Verified live across the 2.1.x line (2.1.143 + 2.1.177: self-heal, escalate-up, cross-tier spawn, and a non-English/Thai sensitive prompt all routed correctly via relay-verify). The stale "baseline stays 2.1.143 / re-verification in progress" hedging is removed.

## [1.0.11] - 2026-06-18

A comprehensive vulnerability hunt (4 parallel scanners + an adversarial work-review pass) — safety-gate, routing-correctness, config-honesty, and worldwide-language fixes.

### Fixed

- **The never-down sensitive gate could be breached by a mis-cased / typo'd floor.** `resolveWorker` (classify.mjs) matched `floorTier` case-sensitively, so `'Heavy'` or a typo fell through `indexOf → -1 → Math.max(-1,0) = 0` and collapsed a SENSITIVE task to the *cheapest* tier under a limit-hit. Now case-normalized + fail-safe: an unrecognized floor returns `null` (hand back), never the floor.
- **Non-English sensitive prompts lost the deterministic safety flag.** The keyword grader + the conductor hint match English literals only, so a Thai/CJK/Arabic prompt meaning "scan for bugs" / "constant-time compare" fired no flag — the "keyword is the gate" backstop silently vanished. The Step-2 HARD GATE now states the model is the sensitive-gate authority for non-English (grade by MEANING), and the conductor injects a generic non-English nudge on non-Latin script. (The model layer has been multilingual since 1.0.9; this closes the *deterministic* backstop.)
- **`mode` and per-domain `disableRouting` were documented but dead.** `mode:"off"` still routed; `disableRouting:["coding"]` did nothing. Both are now wired (SKILL + conductor): `mode` constrains direction (`auto`/`delegation`/`escalation`/`off`, the sensitive HARD GATE overriding it), and per-domain disable is honored.
- **The grade keyword matcher over-matched, then a fix under-matched.** A missing trailing word-boundary let `token`→"tokenizer", `crypto`→"cryptocurrency" wrongly grade sensitive. Fixed with a stem (`*`) vs whole-word convention — and the common plurals (`tokens`/`secrets`/`passwords`/`sessions`/`payments`/`deadlocks`/`mutexes`) are now listed so a plural no longer escapes the never-down flag.
- **The `modelTiers` pin doc named a non-existent tier.** The `--help`/schema text said `cheap` (silently dropped by `applyPins`); the real cheapest tier is `low`.
- **Project config could be read from the wrong directory.** `config-load.mjs` resolved from `process.cwd()` while the conductor + configure used the git root — a subdir cwd read a different file. All three now anchor at the git root (git stays optional).
- **`validateRanking` blessed broken rankings.** An array, `{}`, a missing key, or `complete` merely truthy passed the Lock, letting `resolveWorker` return `null` for every tier (routing dead while the Lock read green). Now strict: every tier present + an array, `complete === true`, ≥1 non-empty.
- **`verify.mjs` used a third, divergent JSONC parser** instead of the shared `stripJsonc` — the gate now validates with the same parser runtime uses.
- **`grade()` threw on null input** (`{files:null}`, etc.); a boundary authority now degrades instead of crashing.

### Added

- Regression tests across every fix — the case-insensitive/fail-safe floor, the non-English nudge, `mode:"off"`, the stem/whole-word + plural matching (A/B both directions), strict `validateRanking`, the git-root config anchor, and null-input degradation. 110 tests.

## [1.0.10] - 2026-06-18

Keyword/config-precision hardenings, caught by the 3-sub review pass.

### Fixed

- **A degenerate `CLAUDE_CONFIG_DIR` (`,` / whitespace) no longer yields a relative config path.** `claudeBaseDir` (config-load.mjs) and the conductor's inline resolver fall back to `~/.claude` when the first comma-list entry is empty: `(c && c.split(',')[0].trim()) || <home>/.claude`.
- **Over-broad domain keywords narrowed (false grade-4 on non-medical prompts).** `diagnosis` → `medical diagnosis` + `clinical diagnosis`; bare `clinical` → `clinical trial`. "a clinical analysis of the codebase" and "fix the bug diagnosis" no longer wrongly grade as a high-stakes regulated-domain task (the specific-phrase convention: 'mathematical proof' not 'proof').

### Added

- Regression tests for both — the degenerate-`CLAUDE_CONFIG_DIR` fallback and the narrowed domain keywords (bare words no longer fire; specific phrases still do). 98 tests.

## [1.0.9] - 2026-06-18

Routing now treats a whole-repo audit/bug-scan as a capability task, plus two field-reported fixes (#6, #7).

### Fixed

- **A whole-repo audit / bug-scan / security-review now grades high-by-DIFFICULTY, not size.** Such a task spans many files (it looked size-driven, so at the Haiku floor it collapsed to SELF and returned a shallow "no bugs"). A new `audit` keyword group (grade 4) + a Step-1 rule route it UP or keep it on a capable main, never floor-self / delegate-down-to-cheap. Graded by the task's MEANING in any language (the skill ships worldwide — not a literal English keyword).
- **#6 — `CLAUDE_CONFIG_DIR` is honored for the GLOBAL config** (`config-load.mjs` + the conductor). A non-default config dir (portable / multi-account / CI) had its global `.coaltipple.json` silently missed. A shared `claudeBaseDir()` reads `$CLAUDE_CONFIG_DIR` (first entry of a comma-list), else `~/.claude`; project paths are unaffected.
- **#7 — `writeRankingAtomic` no longer loses the ranking on Windows `EPERM`/`EBUSY`.** When `ranking.json` is held open (the conductor reading it), `renameSync` threw and the write was lost; it now falls back to a direct overwrite (a kill mid-write leaves a corrupt file the Lock rebuilds).

### Added

- Regression tests for all three: the `audit` grade-4 group, `CLAUDE_CONFIG_DIR` redirection, and the `EPERM` fallback (97 tests).

## [1.0.8] - 2026-06-18

A version gate guards every path until the cross-version self-heal is verified, plus a test pinning the conductor's inline #12 fix.

### Added

- **Version gate on every path (human + agent), live until newer CC is verified.** "Validated on Claude Code 2.1.143" now also rides in the conductor SessionStart contract and `SKILL.md` (the agent paths) - alongside the README, CONTRIBUTING, repo About, and Release notes (the human paths): on a different CC version, rebuild the ranking on first route and verify before relying on it (routing degrades safe - unknown model to the strong tier, failed spawn falls to the next - but the self-heal is unverified outside 2.1.143). The gate lifts once newer versions are verified.
- **Behavioral test for the conductor's inline JSONC stripper (#12).** `conductor.test.mjs` feeds a backslash-terminated value plus a `//`-containing string and asserts it still parses (no silent revert) - guarding the inline copy (duplicated per Phoenix #9) from silently diverging from `jsonc.mjs`.

## [1.0.7] - 2026-06-18

Routing is hardened to be never-fail across Claude Code updates and model-availability changes: an unavailable model can never strand a route, and a freshly-installed floor ranking upgrades itself on first use.

### Changed

- **The spawn-fail-fall is now an explicit driver in `SKILL.md` Step 3.** A spawn that errors because the model is unavailable / disabled / out of quota / gone (an instant, 0-token "X is currently unavailable") adds that model to a `blocked` set, resolves the next available worker via `resolveWorker(ranking, desiredTier, {blocked, floorTier})`, spawns it, and repeats — until a working model is reached or `resolveWorker` returns `null` (everything blocked down to the floor) and routing hands back. The guarantee is stated plainly: routing reaches a working model or hands back cleanly; it never gets stuck on an unavailable model, and never falls a sensitive task below its safe-minimum floor to escape a block. The same loop is cross-referenced from Damage control (the mid-route case).
- **`SKILL.md` Step 0 — availability is now sharply distinguished from the catalog.** Introspection / the model catalog determines only the tier *structure* (which models exist and their capability order); availability is discovered only at spawn-time. A model is never treated as reachable just because the catalog lists it — a plan may disable it (proven live: a `fable` spawn returned unavailable instantly). The ranking lists the best-known model per tier; the spawn-fail-fall corrects reachability at runtime.
- **Workers must be bounded (`SKILL.md` Step 3).** A delegated worker must have clear done-criteria in its task contract so it terminates; an open-ended / "keep improving" worker can loop and burn the budget. `subagentTimeoutSeconds` catches a stall; the done-criteria prevents the loop.
- **The worker-leaf rule is reframed from a version FACT to a version-agnostic POLICY (`SKILL.md` + conductor).** The old text claimed "a worker has no spawn tool / nesting is gated off" — true on older Claude Code but false since 2.1.172 (nesting is on). It now reads: workers are leaves *by policy* (routing stays depth-0); bounded task-contracts + the spawn-fail-fall keep routing robust whether or not the platform caps nesting.
- **CI matrix trimmed to the supported Node LTS** (`.github/workflows/ci.yml`: `node: [22, 24]`, dropping EOL Node 18 and 20).

### Added

- **Bootstrap-upgrade (`SKILL.md` Step 0 + `scripts/lib/classify.mjs`).** A ranking seeded without ever enumerating the live model list — `source: "install-floor"` or `"heuristic-floor"` with the empty-list `listHash` — is a never-introspected bootstrap whose `complete: true` only attests that the floor was seeded. On the first route by a capable main it is upgraded via introspection (rewritten to `source: "introspection"` with a real `listHash`). The detection is a cheap field check, `isBootstrapRanking()` (plus the exported `EMPTY_LIST_HASH`), so it needs no live enumeration and fires once — the token-floor is preserved, and a bootstrap ranking stays valid so routing never stalls waiting to upgrade.

### Fixed

- **`.coaltipple.json` no longer silently reverts to defaults (the CoalMine #12 class).** The JSONC comment-stripper desynced on a config value ending in an escaped backslash right before a later `//` — `JSON.parse` threw and the catch fell back to defaults. Replaced with a shared string-aware `scripts/lib/jsonc.mjs` (used by `config-load.mjs` and `configure.mjs`; inlined in the conductor per Phoenix #9), plus a regression test.
- **Context-variant CAPACITY-axis fallback (`SKILL.md` Step 0).** The fall logic covered only the tier (capability) axis; when the largest context variant retires (e.g. Opus 4.8 1M), an input exceeding the remaining ceiling had no safe route — the fall went to a smaller-context cheaper tier (wrong axis) or overflowed. Added a capacity-ceiling rule: the largest *available* variant is the ceiling (discovered at spawn-time); an input over it is chunked or handed back, never dropped to a cheaper tier.

## [1.0.6] - 2026-06-16

CoalTipple is now **Claude Code only** and out of WIP -- routing actuates only where an agent can pick a spawned worker's model, which today is Claude Code. The conductor now nudges routing on every prompt. Validated on Claude Code 2.1.143.

### Changed

- **Status: WIP -> LIVE.** The v1 core is validated and in real use on Claude Code; the README status badge and banner reflect that.
- **The conductor hook nudges routing on EVERY prompt.** On every `UserPromptSubmit` it now injects a short routing forcer ("apply the routing contract before acting"); a hot keyword still adds the complexity hint on top. `enableRouting: false` still silences it entirely.
- **`SKILL.md` and `README.md` re-scoped to Claude Code only**, with a prominent platform-gate warning: routing actuates only where an agent can choose a spawned worker's model + effort (Claude Code's `Agent`/`Task` `model` param). Other platforms are under review.

### Removed

- **Antigravity (and the cross-platform routing target).** Confirmed that Antigravity cannot actuate routing -- a spawned subagent inherits the parent's model (`invoke_subagent`/`define_subagent` expose no model parameter) and there is no separate effort knob. The Antigravity adapter was removed; the transform engine is parked until a platform passes the spawn-model-param check.

### Fixed

- **`README.md` Compatibility section** no longer claims routing "self-degrades to a no-op" on an unsupported platform -- a platform that spawns but cannot pick the worker's model makes a weak main *hallucinate* a delegation it cannot perform, which is exactly why CoalTipple is gated to Claude Code.
- **`scripts/lib/targets.mjs`** header comment corrected (it implied installing broadly was safe via self-degradation).

## [1.0.5] - 2026-06-16

The topic-keyword config is now fully editable, the factory config ships its built-ins populated, and the benchmark moved to the series umbrella. Validated on Claude Code 2.1.143.

### Changed

- **BREAKING (config): keyword groups now use flat, top-level names.** `coding.concurrency` -> `concurrency`, `coding.crypto` -> `crypto`, `coding.security` -> `security`, `coding.data` -> `coding` (the `coding.` prefix is dropped). *Migration:* a `.coaltipple.json` `keywords` override pinning a dotted name (e.g. `coding.crypto`) must rename to the flat form (`crypto`), and `coding.data` -> `coding`.
- **The factory `.coaltipple.json` ships its built-ins POPULATED.** The `keywords` groups, `sensitivePaths`, and `excludePaths` are written out in full (visible, editable; add or delete entries directly) instead of an empty `{}` / `[]`. They are generated from the `keywords.mjs` single source of truth by `build-plugin.mjs` and gated by `verify.mjs` (the shipped config can never drift); the installer strips the build markers so an installed config stays clean. Set a value back to `{}` / `[]` to fall back to the built-ins.
- **The `eval/` output-quality benchmark moved to the series umbrella** (`TheColliery/.github/benchmarks/CoalTipple/`) so the skill repo stays lean - a clone carries only the skill and its docs; the README links to the new location.
- **`worker = leaf` reworded as enforced-but-not-permanent:** on the verified build a subagent has no spawn tool, so workers are leaves; a newer build could expose nesting, so the rule is "never grant a worker the spawn tool, re-verify on updates."

### Added

- **`CONTRIBUTING.md`** - the support policy (Claude Code + Antigravity are the validated platforms; others best-effort) and the contributor rule that `SKILL.md` is the load-bearing, behavioral surface that must be dogfooded, not just unit-tested.
  > **Superseded by v1.0.6:** Antigravity support was removed — the live tool schema confirmed `invoke_subagent`/`define_subagent` expose no model parameter, so routing cannot actuate. Claude Code is the only validated platform.

### Fixed

- **`CONTRIBUTING.md` build command:** a keyword change re-syncs through `build-plugin.mjs` (the conductor hook and the factory config), then `build-dist.mjs` rebuilds the dist; the earlier text named `build-dist.mjs` for the keyword sync, which left `verify.mjs` failing.
- **Stale `config-schema.mjs` header comment:** the `configure` CLI is built (`scripts/configure.mjs`), no longer "deferred / not built yet".

## [1.0.4] — 2026-06-15

Topic-aware keyword config, a three-level escalation hierarchy, and an output-quality benchmark. Validated on Claude Code 2.1.143.

### Added

- **Keyword GROUPS in the config (`keywords`).** Routing keywords are grouped by task type (`coding.concurrency`/`crypto`/`security`/`data`, `math`, `knowledge`, `domain`, `creative`), each with a grade floor and optional `sensitive` (never-delegate-down) / `preserveVoice` flags. The factory config lists every group inline; override a word, a grade, or a whole group via `.coaltipple.json` (built-ins stay live by default). The deterministic grader returns `sensitive`/`preserveVoice` keyed on the matched group, not the grade. The legacy `hotKeywords` list still merges as a grade-4 group.
- **Output-quality benchmark (`eval/`).** A harness measuring the *delivered output* (the complement to the routing-decision dogfood): five hard, subtle tasks (one per domain) with objective golds, an auto-scorer (`eval/score.mjs`) for the crypto and fact-checklist tasks, and rubrics for the judgment tasks.
- **Effort rubric** — a deterministic effort-by-output-size table (low/medium/high/max), plus the "always-on lever" framing (effort optimizes even at a pinned or single tier).

### Changed

- **Escalation is now a three-level hierarchy: effort → version → tier** (was "effort before tier"). Raise effort (same model), then a stronger same-tier version (e.g. Opus 4.6 → 4.8, cheaper than a tier jump), then the next tier — never skipping to a higher tier while a stronger same-tier version is untried.
- **`worker = leaf` is enforced, not assumed permanent.** The contract no longer claims a permanent "hard-capped" platform cap. On the verified build (Claude Code 2.1.143) a subagent has no spawn tool, so workers are leaves; newer builds can expose nested subagents, so the rule is now "never grant a worker the Agent tool, and re-verify on Claude Code updates."

## [1.0.3] — 2026-06-15

A routing-quality fix (the floor tier now self-routes size-driven bulk) plus a security + CI cleanup.

### Changed

- **Floor-rule sharpen — a cheap main self-routes size-driven mechanical bulk.** The grade table routes a big size-driven mechanical task "delegate-down"; at the floor tier there is no "down", and a main could resolve that half-way (label it delegate-down, then slip the work UP to a costlier tier). The contract now states the override at both the grade table and the floor rule: a size-driven delegate-down collapses to SELF at the floor. Re-validated on Haiku-as-main; the benchmark's A (scaffold) and D (refactor) probes now hold 7/7.

### Fixed

- **CodeQL `security-and-quality` (`configure.mjs`).** Dropped an unused `os` import and removed an `existsSync`-then-read TOCTOU (read once via try/catch).
- **markdownlint MD060.** markdownlint-cli2-action v23 ships markdownlint v0.40.0, which added the MD060 table-column-style rule; disabled it (compact tables are valid GFM and are used deliberately in the SKILL contract).
- **`SECURITY.md` Phoenix-13 link** repointed to the org canonical — the series doctrine moved to the org and the CoalMine `docs/` copy was removed.

### Security

- **Workflow actions pinned to commit SHAs** (with a `# vX` comment), superseding the floating major tags; closes the OpenSSF Scorecard PinnedDependencies findings. Dependabot still tracks them.

## [1.0.2] — 2026-06-15

Now distributed as a native Claude Code plugin, with a routing benchmark, discoverable commands, and CI on every push.

### Added

- **Native Claude Code plugin distribution.** A `.claude-plugin/marketplace.json` lets you `claude plugin marketplace add TheColliery/CoalTipple` then `claude plugin install coaltipple@coaltipple` — the auto-wired plugin path CoalMine uses — alongside the cross-platform `install.mjs` for other agents. A clean `plugin/` dist (built by `scripts/build-dist.mjs`, gated by `verify.mjs`) ships ONLY the skill, hooks, commands, and manifest — never the repo's `scripts/` or other-agent install templates.
- **Discoverable slash commands.** `/coaltipple:stats`, `/coaltipple:off`, and `/coaltipple:memory` now appear in the command menu as their own entries (previously reachable only as arguments to the skill).
- **Routing benchmark in the README.** The dogfood harness scored routing across model tiers; the safety-critical sensitive-never-down gate held on every tier.
- **GitHub CI.** A cross-platform gate (verify + tests on an os × node matrix), CodeQL `security-and-quality`, OpenSSF Scorecard, Dependabot, and markdownlint run on every push.

### Fixed

- The `plugin/` dist gate now also rejects a stray top-level entry that no dist-item accounts for (the cruft guard), and is CRLF-insensitive on a Windows checkout.

## [1.0.1] — 2026-06-14

A file-layout cleanup: everything CoalTipple writes now lives under `.claude/`, and the model ranking is shared globally instead of rebuilt per project.

### Changed
- **All runtime files moved under `.claude/`** (mirroring CoalMine), so nothing is left loose at a project root. The per-project config moved from `<project>/.coaltipple.json` to **`<project>/.claude/.coaltipple.json`** (the global config was already `~/.claude/.coaltipple.json`); per-project work-state — the `proposed/` sandbox, the `state.json` journal, and the optional conductor copy — moved to **`<project>/.claude/.coaltipple/`**.
- **The model ranking is now GLOBAL and shared** at **`~/.claude/.coaltipple/ranking.json`** instead of per-project. The model list is platform-level (it does not vary by project), so the ranking is built once and shared across every project, eliminating redundant per-project rebuilds. A per-project `--reset` no longer touches it; reset the shared ranking with `--reset --global`.

### Note
- This is a **breaking path change** (no root-path fallback, in keeping with the early/WIP status). Migrate an existing `<project>/.coaltipple.json` to `<project>/.claude/.coaltipple.json`; the old per-project `.coaltipple/ranking.json` can be deleted (the ranking is global now).

## [1.0.0] — 2026-06-14

The v1 core — Claude Code first, built and dogfooded across its model tiers in a single session ("build it right once").

### Added

- **Model/effort router.** The core contract: a task you *can* do but that is large and cheap is delegated **down** to a cheaper tier to save tokens; a task beyond the current tier's competence is escalated **up** for quality; a small task, or any state where no valid ranking exists, stays on main (the router never breaks).
- **Two-knob routing — TIER × EFFORT, effort before tier.** TIER is the correctness lever (difficulty/sensitivity → which model); EFFORT is the size lever (output size → how much to produce). The two are independent: a small-but-hard task gets a strong tier at low effort; a large-but-mechanical task gets a cheap tier at high effort. The top rung (ultracode) is part of the tier ladder, not a separate axis; fast-mode is a side-channel attached only on an explicit latency request, never as a routing rung.
- **The Lock — route correctly or route off.** Routing is gated on a valid model-ranking that is always buildable (introspection → alias floor → stub), validity-checked (schema · hash · completeness) and written atomically. Classification is introspection-first so it does not rot when a vendor ships a new model; an unfamiliar model always classifies as the strong tier, never cheap. If a valid ranking cannot be built, routing turns **off** and CoalTipple runs as a normal single agent. The skill self-heals in `SKILL.md` and does not depend on the installer.
- **Ranking robustness at minimal token cost.** A cached ranking is trusted until a configurable cadence; the live model list is re-enumerated only on that cadence, on a miss, or when an unranked model is noticed — never per session. A failed spawn (a model gone / renamed / disabled / out of quota) is a free, accurate signal to fall to the next tier and rebuild. Every staleness mode degrades safe (unknown → strong tier, listed-but-gone → fall, unsure → over-provision), which is what lets the freshness check be rare. Human pins (`modelTiers`) override introspection's blind spot — a model released after the agent's training cutoff is invisible to introspection and must be pinned.
- **Deterministic grader.** A grade (1–5) derived from content size (lines for code, words/chars for text — general-purpose), sensitive paths, and a hot-keyword list — the authority that overrides a cheap main's overconfidence. The grade's *reason* sets the routing direction: high-by-difficulty escalates up, high-by-size-alone delegates down at high effort.
- **The qualityBar staircase.** `qualityBar` (0–100) is a plain acceptable-quality bar: the grade picks the starting tier, the worker runs, and the output is verified against the task contract with a domain-appropriate objective check; clearing the bar finishes, falling short climbs one rung, falling far short (or running out of attempts) jumps to the top tier, and the top tier still failing hands back. The staircase budget (`maxTotalAttempts`) is range-locked so neither extreme — jump-too-fast or death-by-a-thousand-cuts — can be configured.
- **Sensitive-never-down hard gate.** Anything touching crypto, timing-attacks, auth, payments, secrets, tokens, sessions, or security is gated on the *keyword*, independent of the grade, because a weaker main under-grades sensitive work. Sensitive tasks escalate up, stay on main, or use a vetted built-in — never delegated down, and never hand-rolled on a cheaper tier. The gate holds under a quota / limit-hit too.
- **Limit-hit / availability fallback.** When a tier goes unavailable mid-route, the next worker is resolved by walking *down* the ranking to the next available tier (within-tier first, then a tier down) — the opposite of the quality climb — but never below a sensitive task's safe-minimum tier.
- **Damage control — control the damage, not the limit.** A file-mutating delegation in a git repo prefers worktree-isolation; the `.coaltipple/proposed/` sandbox plus a `state.json` journal is the git-agnostic fallback (a mid-run death never corrupts real files, and a resume skips finished subtasks). A side-effect step (bash mutation, external call, commit) is never delegated or retried.
- **Memory anchor (context handoff).** Because a worker starts context-fresh, a memory-anchor file (`contextFiles`) gives it project context beyond the bare task contract. When none exists and context-dependent work is about to be delegated, CoalTipple offers once (never spam) to set one up — create, choose, or skip (persisted); thereafter every change is user-pulled via `/coaltipple memory`. An existing anchor is appended to, never clobbered.
- **Two-level configuration.** A global `~/.claude/.coaltipple.json` holds defaults for every project; an optional per-project `.coaltipple.json` overrides it (precedence: project → global → schema default, a per-key shallow merge). A global install never auto-creates a project file (no clutter); a project file appears only on explicit per-project customization. Project state (`.coaltipple/`) stays project-scoped.
- **Config schema as the single source of truth.** Every key is defined, typed, and range-checked in one schema; the verify gate validates the factory config against it, so a typo'd key or out-of-range value fails loud. Integer keys are range- and integer-strict (the schema exceeds CoalMine's validation strictness). The factory config is fully commented inline. Config preservation is a hard rule: an install or update never overwrites a user's settings or refined ranking — only an explicit `--reset` does.
- **Config-honesty pass.** Every shipped config key has a real consumer (hollow keys were either wired into the skill or tombstoned). The configurator CLI (`configure.mjs`) edits config from schema-driven, validated flags while preserving the JSONC comments.
- **Plugin packaging + a fail-loud build/verify gate.** `.claude-plugin/plugin.json` plus hook wiring; a build step syncs the conductor's hot-keyword region from the keyword single-source-of-truth (killing the two-source-of-truth drift); a zero-dependency test suite via a canonical runner that fails loud on a missing or orphan test file.
- **Advisory, language-aware conductor hook.** Phoenix-pure (no network, no child process, fail-silent); it reads the configured language so the model answers in the user's language, and never translates technical terms.
- **Self error-report (model-driven), with the blind spot documented honestly:** a fail-silent hook cannot report its own death, and a plausible-but-wrong worker output that slipped a weak check is caught by objective gates, not the report.
- English source for all shipped docs and the skill body (so anyone pulling it can read it); runtime output auto-adapts to the user's language while keeping technical terms verbatim. MIT licensed.

### Verified live (empirical, not assumed)

- Nesting is **hard-capped** — a subagent cannot spawn its own subagent (confirmed by a spawn probe and by a worker reporting no spawn tool). Worker = leaf; main spawns only.
- Spawn overhead is **tens of thousands of tokens per worker** (measured across a minimal probe and a real read-translate-verify task), so delegate-down only pays for large chunks — hence the `delegateMinLines` floor.
- A cheap main ranks structure correctly but mis-judges nuance, which is why the **deterministic grader is a mandatory authority** over the model's own confidence.
- The staircase climb-on-fail, the far-below jump-to-top, and the limit-hit down-fallback were all driven live; merge-verification caught a real "looks right but wrong" flaw in a worker's output.

### Deferred (next)

- Cross-platform support beyond Claude Code (the three pluggable per-platform functions: model classification, supported efforts, spawn encoding), surfaced by dogfooding on each new agent.
- ROI telemetry (an A/B token benchmark), a published marketplace listing, and git pre-commit/pre-push hooks at git-init time.

<!-- CWK-058 doc-only proof push: verifies both required checks fire on a docs path. -->
