// CoalTipple config cascade — the 2-level merge that every config reader uses.
//
//   GLOBAL  = <home>/.claude/.coaltipple.json   the user's defaults for ALL projects
//   PROJECT = optional per-project OVERRIDE, now resolved under an agent dir (namespace
//             campaign #69+#39, owner-designated 2026-08-08) — see `projectConfigPath`'s
//             own header for the full read order and the LEGACY fallback it still honors.
//
// Precedence (shallow, per-key): PROJECT value > GLOBAL value > schema default.
// A project file is created ONLY when the user customizes per-project (no-clutter):
// absent project file = the global defaults (and schema defaults) apply unchanged.
//
// State dirs (NOT part of the config merge):
//   GLOBAL  <home>/.claude/.coaltipple/  the model RANKING (platform-level, shared)
//   PROJECT <gitroot>/.claude/.coaltipple/   per-project work-state (proposed/, state.json)
// Everything CoalTipple writes lives UNDER .claude/, mirroring CoalMine's layout:
// global under ~/.claude, project under <project>/.claude, nothing loose at the root.
//
// Pure + node built-ins only (fs, path, os). Every read is wrapped so a missing or
// corrupt file NEVER throws — it contributes no keys and the merge proceeds with
// whatever else loaded (your own file that is there and cannot be read also reads as mode off). Both files are JSONC (// and /* */ comments + a leading BOM
// are tolerated, matching the conductor's and configure's existing parser).
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { parseJsonc } from './jsonc.mjs';
import { readConfigBounded } from './config-bound.mjs';
import { containedPath, physical, resolveAsOpened } from './contain.mjs';
import { fableValue, startFolder } from './fable-consent.mjs';
import { refuseIfReadOnly } from './readonly-refusal.mjs'; // T-29mj-2: a target with no write bit is refused by name before any temp file exists
import { findMarkedRoot } from './project-root.cjs';
import { renameWithRetry } from './rename-retry.mjs'; // the one bounded rename retry (also used by classify.mjs writeRankingAtomic)

// Read one JSONC file into an object. Its cfg is {} for any failure mode
// (missing file, unreadable, over the byte bound, malformed JSON, non-object top-level) — never throws.
// An over-size file is never read whole: readConfigBounded refuses it before any content is read (config-bound.mjs).
// parseJsonc drops __proto__/constructor/prototype at parse (proto-pollution guard,
// SKILL-REPO-PATTERN.md Layer 3 — flock-canonical; this file was the one room missing it).
// 29nn (T): a PROJECT file is read with its project root, so a link swapped in after the containment check is refused at the open (ECHANGED/ELINK) and
// is refused here; the global file passes no root (config-bound.mjs).
// Returns { cfg, unread }: unread names why a file that is there cannot be read, and is null for a file that was read and for an absent one (ENOENT, ENOTDIR,
// and a pipe, device or socket, which is never opened to wait on). The same reading as the conductor's readCfgFile.
const UNREAD_WHY = { ECONFIGSIZE: 'too large', EISDIR: 'a directory', ELINK: 'a link', ECHANGED: 'changed while it was read' };
function readState(file, root) {
  let content;
  try { content = readConfigBounded(file, root); } catch (e) {
    if (e.code === 'ENOENT' || e.code === 'ENOTDIR') { // absent, unless the name is a link: then a file is named and cannot be reached
      let link = false;
      try { link = fs.lstatSync(file).isSymbolicLink(); } catch { /* no entry at all */ }
      return { cfg: {}, unread: link ? 'a link whose target is missing' : null };
    }
    return { cfg: {}, unread: e.code === 'ENOTREG' ? null : UNREAD_WHY[e.code] ?? 'unreadable' };
  }
  if (content.charCodeAt(0) === 0xfeff) content = content.slice(1); // BOM-safe
  let parsed;
  try { parsed = parseJsonc(content); } catch { return { cfg: {}, unread: 'malformed JSON' }; }
  return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? { cfg: parsed, unread: null } : { cfg: {}, unread: 'not a JSON object' };
}

// The canonical paths, exported so other readers (configure/install/conductor) agree.
// Everything lives under .claude/ — global at ~/.claude (or $CLAUDE_CONFIG_DIR), project at <cwd>/.claude.
// CLAUDE_CONFIG_DIR (#6) redirects the GLOBAL .claude dir (portable / multi-account / CI installs);
// it may be a comma-list (multi-account) — use the first entry. Project paths are NOT affected.
export function claudeBaseDir(home = os.homedir()) {
  const c = process.env.CLAUDE_CONFIG_DIR;
  return (c && c.split(',')[0].trim()) || path.join(home, '.claude');
}
export function globalConfigPath(home = os.homedir()) {
  return path.join(claudeBaseDir(home), '.coaltipple.json');
}

// Where the session started: CLAUDE_PROJECT_DIR where the host sets it, else the payload's cwd where a hook names one, else the working folder.
// The same chain the consent's folder begins from (fable-consent.mjs's startFolder): the project file and the consent never name two folders.
export const sessionStart = (payloadCwd) => startFolder(payloadCwd);

// The project root, from the one shared walk (project-root.cjs): inside home the nearest .git, stopping at home; outside home
// only a .git of the start folder, or one above it that is yours. Nothing found: the start folder itself. git is OPTIONAL.
// The conductor inlines this same pair over its own copy of the walk (verify.mjs holds the copies byte-equal).
const hasGit = (dir) => fs.existsSync(path.join(dir, '.git'));
export function findGitRoot(startDir = sessionStart(), home = os.homedir()) {
  return findMarkedRoot(startDir, home, hasGit) || startDir;
}
// Namespace campaign (#69+#39, owner-designated 2026-08-08). Per-project config
// lives under an agent dir, never bare at the project root. THE READ ORDER IS A
// RAIL — identical wording in every room's readCfg comment and README Configure
// section, one flock:
//   1. <project>/.<the running agent's OWN dir>/coal/coaltipple.json — the dir of
//      the agent actually executing. CoalTipple activates ONLY through Claude
//      Code's own hook system (`hooks/hooks.json`); it has no other running-agent
//      identity to branch on, so for THIS room "own dir" is always `.claude` and
//      collapses onto the first entry of step 2 below rather than needing a
//      separate check.
//   2. Other known agent dirs, fixed order: `.claude` -> `.agents` -> `.gemini`
//      (first FOUND wins).
//   3. LEGACY-1: <project>/.claude/.coaltipple.json — CT's own CURRENT shape as of
//      this campaign (never a bare root dotfile, unlike CoalWash's legacy) —
//      read normally, no breakage for an existing user.
//   4. LEGACY-2 (UMB-133): <project>/.coaltipple.json — the bare root dotfile every
//      sibling room's legacy list carries. First EXISTING file wins across all five.
// WRITE target = where the config was found; absent everywhere, the running
// agent's own dir. Hooks never perform this move on a READ (Phoenix #5, no side
// effects) — CT DOES have a project-config writer (`configure.mjs`, including the
// project-side keys), so unlike CoalWash the
// write side is real: `configure.mjs` implements write-new-then-drop-old via its
// own `projectWriteTarget` helper, which reuses `projectConfigCandidates` below.
// Exported (CWK-077) so the pointer gate can derive its agent-home holdout from this SAME
// list rather than a hand-copied second one -- a hand-copied list is the exact drift class
// this ticket exists to remove.
export const AGENT_DIR_ORDER = ['.claude', '.agents', '.gemini'];
// The LEGACY shapes, in read order, exported on their own (UMB-133) so a consumer never has to
// infer "legacy = the tail of projectConfigCandidates" by position -- configure.mjs's
// projectWriteTarget did exactly that, and growing the walk by one entry would have turned
// LEGACY-1 into a write target. projectConfigCandidates below is built FROM this list.
// Your own global settings file is never taken for a project's old config, although an old shape can spell its path (the home folder, or ~/.claude, as the
// project root). Two files are yours: the one in the settings folder in force, and the one in the default folder <home>/.claude, which is counted only for an
// absolute home. Each side is compared two ways: the file as it resolves, and its resolved folder with its own name (your file may be a link). A side that
// cannot be resolved is compared as written. The current coal/coaltipple.json paths are always candidates.
function twoNames(file) {
  const at = path.resolve(file);
  return [physical(at) ?? at, path.join(physical(path.dirname(at)) ?? path.dirname(at), path.basename(at))];
}
export function projectLegacyPaths(cwd = sessionStart(), home = os.homedir()) {
  const root = findGitRoot(cwd);
  const own = twoNames(globalConfigPath(home));
  if (path.isAbsolute(home)) own.push(...twoNames(path.join(home, '.claude', '.coaltipple.json')));
  return [
    path.join(root, '.claude', '.coaltipple.json'), // LEGACY-1: CT's own pre-campaign shape
    path.join(root, '.coaltipple.json'), // LEGACY-2 (UMB-133): the bare root dotfile -- what a user reasonably writes; never a candidate until now
  ].filter((c) => !twoNames(c).some((n) => own.includes(n)));
}
export function projectConfigCandidates(cwd = sessionStart(), home = os.homedir()) {
  const root = findGitRoot(cwd);
  const candidates = AGENT_DIR_ORDER.map((d) => path.join(root, d, 'coal', 'coaltipple.json'));
  return candidates.concat(projectLegacyPaths(cwd, home)); // LEGACY, always last
}
// E2-4 class (14a, hooks-safety.md section 10): the project's tool-owned paths arrive with a CLONED repo, so a link anywhere between the project root
// and a candidate can point OUTSIDE the project. A candidate is used only when containedPath proves no link redirects it; a refused candidate is read as
// ABSENT (the walk moves on, nothing is read) and is listed in `refused` so a CLI can say so. `path` is the LEXICAL candidate (callers and tests compare it).
export function containedProjectPath(cwd, target) {
  return containedPath(findGitRoot(cwd), target);
}
export function resolveProjectConfig(cwd = sessionStart(), home = os.homedir()) {
  const root = findGitRoot(cwd);
  const refused = [];
  for (const c of projectConfigCandidates(cwd, home)) {
    if (containedPath(root, c) === null) { refused.push(c); continue; }
    if (fs.existsSync(c)) return { path: c, refused };
  }
  return { path: null, refused };
}
// The path a READ resolves, else the own-dir default (the read AND write target) when nothing exists. null = nothing readable AND the default itself is
// refused (a link redirects it): there is no safe path to hand back, and no caller may invent one.
export function projectConfigPath(cwd = sessionStart()) {
  const found = resolveProjectConfig(cwd).path;
  if (found) return found;
  const own = projectConfigCandidates(cwd)[0];
  return containedProjectPath(cwd, own) === null ? null : own;
}
// WHERE A PROJECT CONFIG IS WRITTEN (UMB-133 bounce 1). A READ walks every candidate, so
// projectConfigPath may legitimately return a LEGACY file; a WRITE must never go there -- it
// lands on the first EXISTING new-shape candidate, else the own-dir canonical, and the legacy
// files are reported separately so the caller can migrate them. One helper, two writers
// (configure.mjs --project, install.mjs --reset): the target rule was fixed in configure and
// missed in install once already, which is exactly what a shared function prevents.
//   target        the canonical write path
//   legacyToRemove  the legacy a READ would have resolved (first existing) -- the migration SEED
//   legacyAlso      any further existing legacy
export function projectWriteTarget(cwd = sessionStart()) {
  const legacy = projectLegacyPaths(cwd);
  const newCandidates = projectConfigCandidates(cwd).filter((c) => !legacy.includes(c));
  // lstat, not existsSync: a dangling link IS an entry a write would follow, so it counts as existing here and the writer then REFUSES it (containedProjectPath)
  const lexists = (p) => { try { fs.lstatSync(p); return true; } catch { return false; } };
  const existingLegacy = legacy.filter(lexists);
  const target = newCandidates.find(lexists) || newCandidates[0];
  return { target, legacyToRemove: existingLegacy[0] || null, legacyAlso: existingLegacy.slice(1) };
}
// Retire a legacy config the tool did NOT read this run: rename it to <path>.superseded
// (numbered on collision, never overwriting an earlier one) instead of deleting it. The tool
// cannot claim the contents of a file it never opened are superseded -- it knows only that the
// PATH is no longer a candidate, and moving it aside satisfies that. Returns the new path.
//
// "Never overwrite an earlier .superseded" is made true BY CONSTRUCTION, not by checking first
// (UMB-133 bounce 2, CodeQL js/file-system-race): the previous `existsSync(to)` loop followed by
// `renameSync(file, to)` was check-then-act -- a path free at time T could be taken by T+1, and
// the rename would silently overwrite whatever appeared, which is exactly the guarantee the
// function exists to give. Now the NAME is acquired with an exclusive create (`wx` = O_CREAT|O_EXCL:
// the kernel fails EEXIST if anything, a file or even a dangling symlink, already holds it), the
// loop advances only on that EEXIST, and the rename then replaces OUR OWN empty placeholder. A
// crash between the two steps leaves an empty `.superseded` litter file and the original untouched
// -- never a lost byte. (An exclusive create rather than link+unlink: hard links are unsupported
// on FAT/exFAT and some network shares, where this would throw on a config a user can legitimately have.)
export function moveLegacyAside(file) {
  for (let n = 0; ; n++) {
    const to = n === 0 ? `${file}.superseded` : `${file}.superseded.${n}`;
    let fd;
    try { fd = fs.openSync(to, 'wx'); } catch (e) {
      if (e.code === 'EEXIST') continue; // someone (or an earlier run) holds this name -> next suffix
      throw e;
    }
    fs.closeSync(fd);
    try { fs.renameSync(file, to); } catch (e) {
      try { fs.rmSync(to, { force: true }); } catch { /* best effort: the placeholder is ours and empty */ }
      throw e; // e.g. ENOENT when `file` is gone: a real error the caller reports, and no litter is left
    }
    return to;
  }
}

// PR24 #10 (configure.mjs) -- atomic write (temp sibling + rename), same idiom and the same bounded rename retry (rename-retry.mjs) as
// CoalTipple's own classify.mjs writeRankingAtomic; the conductor's writeUpdateStamp keeps its own copy of the idiom:
// a plain writeFileSync truncates the destination before writing the new bytes, so a
// kill mid-write (a crash, Ctrl-C, disk-full) leaves the user's config file EMPTY or
// half-written -- worse than the read failure it replaced, because there is no longer a
// config to fall back to. Writing to a per-pid temp name first means a killed run leaves
// only an orphaned .tmp file; the real config is untouched until the rename lands.
//
// BOUNCE 1-2 -- the FIRST version of this function opened the temp name with a plain
// writeFileSync (the default 'w' flag), which FOLLOWS a symlink at the destination and
// truncates whatever it points at. `--project` mode's configPath lives inside a CLONED
// repo (<gitroot>/.claude/coal/coaltipple.json) -- the repo's own author controls that
// tree, and the temp name (`${configPath}.${pid}.tmp`) is fully predictable (pids are
// small and guessable, or simply sprayed). A symlink PLANTED at that name before the run
// turned `configure --project` into an arbitrary-file overwrite carrying the user's own
// config text -- the same class CodeQL's js/file-system-race already flagged twice on
// UMB-133's moveLegacyAside. Fixed with the SAME idiom that function already uses:
// acquire the name with an EXCLUSIVE create (`wx` = O_CREAT|O_EXCL) -- POSIX open(2) is
// explicit that O_EXCL+O_CREAT on a path that names a symlink fails EEXIST regardless of
// what the symlink points to, so a planted link is refused, never followed -- then write
// through the returned FD (not the path again, closing the TOCTOU between open and
// write), then rename. A same-name collision (another run, or the attacker's link) loops
// to the next numbered suffix, mirroring moveLegacyAside's own collision handling.
//
// The ranking file (classify.mjs's writeRankingAtomic) was checked for the identical
// exposure and does NOT carry it: its destination is globalStateDir() = a machine-global
// path under the user's own ~/.claude, never inside a cloned/attacker-controlled repo --
// planting a symlink there already requires local write access to the user's own home,
// a materially different threat model. No fix applied there; left as designed.
//
// Lives here (not inlined in configure.mjs's main()) so it can be unit-tested directly
// by monkey-patching fs.renameSync/fs.writeFileSync/fs.openSync, without spawning
// configure.mjs as a child process and without its own main() running against test argv.
export function writeConfigAtomic(configPath, text) {
  refuseIfReadOnly(configPath); // 29mr: FIRST, before the temp file exists; throws EREADONLY or EINSPECT (see readonly-refusal.mjs for the residual window)
  let tmpConfigPath;
  let fd;
  for (let n = 0; ; n++) {
    tmpConfigPath = n === 0 ? `${configPath}.${process.pid}.tmp` : `${configPath}.${process.pid}.tmp.${n}`;
    try { fd = fs.openSync(tmpConfigPath, 'wx'); break; }
    catch (e) {
      if (e.code === 'EEXIST') continue; // someone (or an attacker's planted link) holds this name -> next suffix
      throw e;
    }
  }
  try {
    fs.writeFileSync(fd, text, 'utf8'); // through the FD we hold -- never re-opens the path
    fs.closeSync(fd);
    fd = undefined;
    renameWithRetry(tmpConfigPath, configPath);
  } finally {
    if (fd !== undefined) { try { fs.closeSync(fd); } catch {} }
    // Phoenix #1 (zero-garbage): a failed write/rename never leaves a stray temp file.
    // On the success path the rename already consumed tmpConfigPath, so this is a no-op.
    try { if (fs.existsSync(tmpConfigPath)) fs.unlinkSync(tmpConfigPath); } catch {}
  }
}

// State dirs — hold the ranking / work-state, NOT config. The GLOBAL state dir holds
// the shared platform model-ranking; the PROJECT state dir holds per-project
// work-state (proposed/, state.json) and the optional project conductor copy.
// Namespace campaign (#69+#39 part 2, owner-designated 2026-08-08): the machine-global
// scratch state moves under coal/ too. This dir holds ONLY ranking.json for this room
// (verified: `globalStateDir(` has exactly two consumers outside tests, both building
// `path.join(globalStateDir(), 'ranking.json')` -- install.mjs). oldGlobalStateDir is the
// pre-campaign location, kept only so install.mjs's migration can find + move a ranking
// written before this change.
export function globalStateDir(home = os.homedir()) {
  return path.join(claudeBaseDir(home), 'coal', 'coaltipple');
}
export function oldGlobalStateDir(home = os.homedir()) {
  return path.join(claudeBaseDir(home), '.coaltipple');
}
export function projectStateDir(cwd = sessionStart()) {
  return path.join(findGitRoot(cwd), '.claude', '.coaltipple');
}

function isPlainObj(v) {
  return v && typeof v === 'object' && !Array.isArray(v);
}

// SAFER-VALUE-WINS (hooks-safety.md §9, "Config-cascade clamp"): a project
// .coaltipple.json arrives WITH A CLONED REPO — untrusted. A plain project-wins overlay
// would let it ESCALATE a consent/spend-bearing key past what the user chose globally
// (e.g. flip a global `mode:'off'` to `'auto'`, or `updateMode:'off'` to `'auto'` —
// standing consent to network + spend tokens nobody agreed to for THIS project). The
// project layer may only QUIETEN a value toward the safe end, never escalate past it.
// Every other key stays plain project-wins (unchanged).
// Index 0 = SAFEST. `updateMode` mirrors CoalMine's v3.9.3 precedent verbatim. `mode`
// has no direct sibling precedent (CT-only key) — ordered by the axis this rule actually
// cares about (spend), not routing quality: off = no routing at all (safest) ->
// delegation = DOWN-only (spend-REDUCING, still safe) -> escalation = UP-only
// (spend-INCREASING, up to a real-money Fable ask) -> auto = both directions.
const SAFER_ENUM = {
  mode: ['off', 'delegation', 'escalation', 'auto'],
  updateMode: ['off', 'remind', 'ask', 'auto'],
  gitRecoveryBoundary: ['off', 'auto', 'on'], // off = no git recovery commits; auto = only inside a git repository; on = always
  memoryOffer: ['off', 'auto'], // off = the offer you declined stays declined
};
// R2 (hooks-safety.md §9, corrected 2026-07-27): the FACTORY DEFAULT is the user's
// effective stance even with NO global file (the common case) — matches platform-configs/
// .coaltipple.json (the shipped factory template) + config-schema.mjs's documented
// defaults. `mode`'s default ('auto') is already the top/least-safe index of its own
// ordering, so it substitutes as a no-op ceiling; `updateMode` genuinely gains protection
// an absent global previously left wide open.
const SCHEMA_DEFAULT_ENUM = { mode: 'auto', updateMode: 'ask', gitRecoveryBoundary: 'auto', memoryOffer: 'auto' };
// T-29ar-6: the routing master switch and its legacy name (the conductor honors `routing: false`) are LOWER-ONLY.
// Safe end = false (routing off), schema default = true, so a project false always wins and anything else (true, or a
// non-boolean) reads as the effective global, a canonical boolean: false only when the global is an explicit false.
// SKILL.md, the commands and the conductor never write a project `true` (commands/off.md and README name a project `false`); a project `true` is
// written only by hand, with configure.mjs --project --enableRouting, and reads as the effective global. Keep in sync with the conductor's SAFER_LOWER_ONLY.
// fastModeOnLatencyRequest is lower-only the same way (false = never attach the dearer mode); the conductor reads only the two routing switches.
const SAFER_LOWER_ONLY = ['enableRouting', 'routing', 'fastModeOnLatencyRequest'];
// A list key whose entries are the user's switch-offs or protections: the merged list always holds every entry of the user's own file, a project may add its
// own, and a project value that is not a list adds nothing. Keep in sync with the conductor's merge of disableRouting (the conductor reads only that one of these).
const SAFER_UNION = ['disableRouting', 'sensitivePaths', 'hotKeywords'];
const listOf = (v) => (Array.isArray(v) ? v : []);
const gradesOf = (...xs) => xs.filter((x) => x != null && x !== '').map(Number).filter(Number.isFinite);
// `keywords`, group by group: every group of the user's own file stays, a project may add groups and words, a flag the user set stays set, a grade is never lower.
// The user's side is read the way the grader reads it: a truthy flag, and a grade through Number().
function clampKeywords(global, project) {
  if (!isPlainObj(global)) return project;
  const out = isPlainObj(project) ? { ...project } : {};
  for (const [name, mine] of Object.entries(global)) {
    if (name === '__proto__' || name === 'constructor' || name === 'prototype' || !isPlainObj(mine)) continue;
    const theirs = out[name];
    if (!isPlainObj(theirs)) { out[name] = mine; continue; }
    const group = { ...theirs, words: [...new Set([...listOf(mine.words), ...listOf(theirs.words)])] };
    for (const flag of ['sensitive', 'preserveVoice']) if (mine[flag]) group[flag] = true;
    const grades = gradesOf(mine.grade, theirs.grade);
    if (grades.length) group.grade = Math.max(...grades);
    out[name] = group;
  }
  return out;
}

// CB-R1 class (R14; CoalBoard 0a4163b is the exemplar, the shipped conductor carries the same
// fix): an UNKNOWN value -- not in the key's enum, or not even a string -- reads as ABSENT inside
// the clamp (a project's falls to the effective global; your own updateMode to ask, your own mode to off, ownMode below), and
// the merged value is the CANONICAL enum literal, never the config string. The old `continue`
// left the raw junk as the shallow-merge result and trusted "the schema clamps it downstream",
// but the schema validates WRITES (configure.mjs); a READ of the merged object (configure --list,
// any caller) got the junk, which beat a global off. Case-fold: the schema's enum validation is
// case-insensitive, so a project 'AUTO'/'Off' must not evade the lookup via case.
function enumLiteral(order, v) {
  if (typeof v !== 'string') return null;
  const i = order.indexOf(v.toLowerCase());
  return i === -1 ? null : order[i];
}
// Your own `mode`, read before any merge: absent is the default, one of the four (blanks and case ignored) is that value, anything else you wrote reads as off.
// The trim lives here only: inside enumLiteral it would also turn an updateMode of " auto " into standing consent.
function ownMode(v) {
  if (v === undefined) return { mode: null, unreadable: false };
  const m = typeof v === 'string' ? v.trim().toLowerCase() : '';
  return SAFER_ENUM.mode.includes(m) ? { mode: m, unreadable: false } : { mode: 'off', unreadable: true };
}
function applySaferValueWins(merged, global, project, root, notices) {
  // Your own mode and updateMode are read before any project value, with or without a project file.
  const mine = ownMode(global.mode);
  if (global.mode !== undefined) merged.mode = mine.mode;
  if (mine.unreadable) notices?.push('"mode" in your own config file holds a value that is not auto, delegation, escalation or off, so it reads as off.');
  if (global.updateMode !== undefined) {
    const u = enumLiteral(SAFER_ENUM.updateMode, global.updateMode);
    merged.updateMode = u ?? 'ask';
    if (u === null) notices?.push('"updateMode" in your own config file holds a value that is not ask, auto, remind or off, so it reads as ask.');
  }
  for (const [key, order] of Object.entries(SAFER_ENUM)) {
    if (project[key] === undefined) continue;
    const g = key === 'mode' ? mine.mode : enumLiteral(order, global[key]);
    const effectiveGlobal = g !== null ? g : SCHEMA_DEFAULT_ENUM[key];
    const p = enumLiteral(order, project[key]);
    merged[key] = p !== null && order.indexOf(p) <= order.indexOf(effectiveGlobal) ? p : effectiveGlobal; // project may not move PAST the effective global toward the weaker end
  }
  if (global.fableConsent !== undefined || project.fableConsent !== undefined) { // the top-tier consent: only your own file can say true; a project file can only lower it
    const u = fableValue(global.fableConsent);
    const p = fableValue(project.fableConsent);
    merged.fableConsent = u === 'never' || p === 'never' ? 'never' : u === true && p !== false;
  }
  for (const key of SAFER_LOWER_ONLY) {
    if (project[key] === undefined) continue;
    const globalOff = key === 'fastModeOnLatencyRequest' ? global[key] === false : global[key] !== undefined && global[key] !== true; // the two routing switches: your own value present and not true is off
    merged[key] = !(project[key] === false || globalOff); // either file may turn the switch off; a project value never turns it back on
  }
  for (const key of ['enableRouting', 'routing']) if (merged[key] !== undefined && merged[key] !== true) merged[key] = false; // your own value (a project one was merged above) present and not true is off, as the conductor reads it
  for (const key of SAFER_UNION) {
    if (project[key] === undefined) continue;
    merged[key] = [...new Set([...listOf(global[key]), ...listOf(project[key])])]; // the user's entries stay; a project adds its own
  }
  if (project.contextFiles !== undefined) merged.contextFiles = clampContextFiles(global, project, root, notices);
  if (project.keywords !== undefined) merged.keywords = clampKeywords(global.keywords, project.keywords);
  return merged;
}

// `contextFiles`: your own entries always count, as written. A project entry counts only when the path the OS opens for it (resolveAsOpened: each link followed before the next `..`,
// relative entries read from the project root) lies strictly inside that project; the entry is then KEPT as that resolved absolute path, so the path that was checked is the path that is used.
// Anything that does not resolve, or sits outside, is dropped; an entry with a ".." segment is dropped on its text (hasDotDot) before any resolve.
// The text check every project entry passes before any resolve (an entry with a ".." segment is judged on its text and never resolved; a drive-letter path that this platform does not read as absolute is
// never project-relative). The "write it as" advice below is fed back through this same check, so it never names a spelling the loader refuses again.
const textRefused = (e) => typeof e !== 'string' || !e.trim() || hasDotDot(e) || e.startsWith('~') || (/^[A-Za-z]:/.test(e) && !path.isAbsolute(e));
function projectEntryResolved(root, entry) {
  if (textRefused(entry)) return null;
  let realRoot;
  try { realRoot = fs.realpathSync.native(root); } catch { return null; }
  const real = resolveAsOpened(root, entry);
  if (real === null) return null;
  const rel = path.relative(realRoot, real);
  return rel !== '' && rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel) ? real : null;
}
// A project entry holding a ".." segment (split on / and \) is not counted. Its notice is one line that quotes the entry and its straight spelling with JSON.stringify, so a newline or a
// control character in an entry cannot start a second line. The caller prints the lines (config-load itself stays silent): loadMergedConfig({ notices }) fills the array the caller passes.
const hasDotDot = (entry) => typeof entry === 'string' && entry.split(/[\\/]/).includes('..');
// An ABSOLUTE entry is also judged against the project root, lexically (it is refused before any resolve): normalized with this platform's rules, segment-wise through path.relative (so a root of /p
// does not take /p2/a.md), against the root as the loader has it and its real path. Strictly inside (not the root itself) it is told its project-relative spelling, with / separators; anywhere else
// it points outside. A drive form this platform does not read as absolute (a drive-relative C:a.md; any C:\\ form on POSIX) has no project-relative reading and is told outside; on Windows another
// drive makes path.relative return an absolute path, which is outside too. Decided: ANY entry that starts with a drive letter and a colon and is not read as absolute here is told outside, on every platform
// (the loader itself refuses such an entry, projectEntryResolved), so C:a/../b.md never gets a project-relative spelling.
function insideSpelling(entry, root) {
  if (root === undefined || !path.isAbsolute(entry)) return null;
  const roots = [path.resolve(root)];
  try { roots.push(fs.realpathSync.native(root)); } catch { /* the lexical root alone */ }
  const norm = path.normalize(entry);
  // The entry as written first; then with its deepest existing folder resolved (a link, a \\?\ prefix or an 8.3 name of a folder inside the project is the same folder).
  for (const cand of [norm, viaRealPath(norm)]) {
    if (cand === null) continue;
    for (const r of roots) {
      const rel = path.relative(r, cand);
      if (rel !== '' && rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel)) return rel.split(path.sep).join('/');
    }
  }
  return null;
}
function viaRealPath(abs) {
  const tail = [];
  for (let head = abs; ;) {
    try { return path.join(fs.realpathSync.native(head), ...tail.reverse()); } catch { /* this folder does not exist yet: resolve its parent */ }
    const up = path.dirname(head);
    if (up === head) return null;
    tail.push(path.basename(head));
    head = up;
  }
}
export function contextFilesNotice(entry, root) {
  let straight = path.posix.normalize(entry.replace(/\\/g, '/'));
  if (straight.length > 1 && straight.endsWith('/')) straight = straight.slice(0, -1);
  const inside = insideSpelling(entry, root);
  if (inside !== null) straight = inside;
  const outside = inside === null && (straight === '..' || straight.startsWith('../') || path.posix.isAbsolute(straight) || /^[A-Za-z]:/.test(entry));
  return `contextFiles entry ${JSON.stringify(entry)} not counted: contains ".."; ${outside ? 'it points outside the project' : textRefused(straight) ? 'no straight spelling of it is counted either; write a path without ".." segments, "~" or a drive letter' : `write it as ${JSON.stringify(straight)}`}`;
}
function clampContextFiles(global, project, root, notices) {
  const mine = Array.isArray(global.contextFiles) ? global.contextFiles : [];
  if (Array.isArray(notices) && Array.isArray(project.contextFiles)) for (const e of project.contextFiles) if (hasDotDot(e)) notices.push(contextFilesNotice(e, root));
  const theirs = Array.isArray(project.contextFiles) ? project.contextFiles.map((e) => projectEntryResolved(root, e)).filter((p) => p !== null) : [];
  return [...new Set([...mine, ...theirs])];
}

// Load + merge the cascade. Shallow per-key (project keys overwrite global keys),
// EXCEPT the keys applySaferValueWins clamps, and `modelTiers`: model pins count only
// from your own file (a project pin adds nothing). Keys absent from both are
// simply absent (the schema default applies downstream). Returns {} when neither
// file exists.
//
// `keywords` (the other obj key) merges group by group (clampKeywords above): the
// built-in FACTORY groups (crypto/auth/…) stay the security FLOOR, applied downstream by
// mergeKeywordGroups, and the groups the user wrote in their own file stay too.
//
// A file that is there and cannot be read: your own one reads as mode off; either one leaves no consent true. `unread`, when the caller passes an object, is
// filled with { own, project, projectRead }: each reason or null, and whether the project file the walk chose was read.
export function loadMergedConfig({ cwd = sessionStart(), home = os.homedir(), notices, unread } = {}) {
  const ownPath = globalConfigPath(home);
  const own = readState(ownPath);
  const global = own.cfg;
  const root = findGitRoot(cwd);
  const { path: projectFile, refused: above } = resolveProjectConfig(cwd, home); // refused: only the candidates before the one that is read
  const theirs = projectFile ? readState(projectFile, root) : { cfg: {}, unread: null };
  const project = theirs.cfg;
  // a candidate before it that exists and that the containment check refuses is a project file that cannot be read too
  const exists = (c) => { try { fs.lstatSync(c); return true; } catch { return false; } };
  const refused = above.find(exists);
  const projectUnread = theirs.unread ?? (refused ? 'a link or a path outside the project' : null);
  if (own.unread) notices?.push(`your own config file ${JSON.stringify(ownPath)} is there but cannot be read (${own.unread}), so it counts as off.`);
  // Run from the home folder one file can be both: it is named once, as your own. The folder is resolved, so two spellings of it match.
  const key = (p) => { try { return path.join(fs.realpathSync.native(path.dirname(p)), path.basename(p)); } catch { return path.resolve(p); } };
  if (projectUnread && key(theirs.unread ? projectFile : refused) !== key(ownPath)) notices?.push(`the project config file ${JSON.stringify(theirs.unread ? projectFile : refused)} is there but cannot be read (${projectUnread}), so its keys count as absent and fable is at most asked.`);
  if (unread) Object.assign(unread, { own: own.unread, project: projectUnread, projectRead: projectFile !== null && theirs.unread === null });
  const merged = { ...global, ...project };
  if (isPlainObj(global.modelTiers)) merged.modelTiers = global.modelTiers; // model pins count only from your own file
  else delete merged.modelTiers;
  const out = applySaferValueWins(merged, global, project, root, notices);
  if (own.unread) out.mode = 'off';
  if (projectUnread && out.fableConsent === true) out.fableConsent = false;
  return out;
}
