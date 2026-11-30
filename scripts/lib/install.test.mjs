// Install integration test — spawns the real installer into a sandbox.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { sandboxEnv, namesPath } from './test-env.mjs';

const INSTALL = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'install.mjs');
// Sandbox HOME too: a throwaway home so the GLOBAL-config code path (the ~/.claude
// global-dest check AND the shared ranking) can never read or write the real config.
function mkHome() { return fs.realpathSync.native(fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()), 'ct-install-home-'))); }
const run = (cwd, home, ...a) =>
  spawnSync(process.execPath, [INSTALL, ...a],
    { cwd, env: sandboxEnv(home), encoding: 'utf8', timeout: 30000 });

// Canonical NEW paths (everything under .claude): the project config + state live at
// <cwd>/.claude; the SHARED model ranking lives at <home>/.claude/.coaltipple/.
// Namespace campaign (#69+#39): on a fresh target (nothing on disk yet), the project
// config seeds at the own-dir NEW shape, not the LEGACY .claude/.coaltipple.json --
// install.mjs already delegates to config-load.mjs's projectConfigPath (line 155),
// so its OWN source needed no edit; only this test's fixture path did.
const projCfg = (tmp) => path.join(tmp, '.claude', 'coal', 'coaltipple.json');
const projState = (tmp) => path.join(tmp, '.claude', '.coaltipple');
// Namespace campaign (#69+#39 part 2): the shared ranking home moved too.
const globalRanking = (home) => path.join(home, '.claude', 'coal', 'coaltipple', 'ranking.json');
const oldGlobalRanking = (home) => path.join(home, '.claude', '.coaltipple', 'ranking.json');
const globalCfg = (home) => path.join(home, '.claude', '.coaltipple.json');

// A minimal SANDBOX copy of the repo so the destructive-path tests (H10) run — and their
// red-proofs (neutralize the fix -> the source IS deleted) — WITHOUT ever touching the REAL
// source skill. install.mjs derives skillSrc from its own location, so we spawn a COPY of the
// installer whose source is the sandbox's own skills/coaltipple.
const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
function mkSandboxRepo() {
  // The root is taken through realpath.native: the spawned installer and configure print the REAL path (macOS: /private/var/..., not the /var/... that
  // os.tmpdir() hands out), so a test comparing a printed path with one built from this root must start from the same spelling (30a, CI red on macOS).
  const sb = fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()), 'ct-sbrepo-'));
  for (const d of ['scripts', 'platform-configs', 'hooks']) fs.cpSync(path.join(REPO, d), path.join(sb, d), { recursive: true });
  fs.mkdirSync(path.join(sb, 'skills', 'coaltipple'), { recursive: true });
  fs.writeFileSync(path.join(sb, 'skills', 'coaltipple', 'SKILL.md'), '# sandbox source skill\n', 'utf8');
  return sb;
}
const runSandbox = (sb, home, ...a) =>
  spawnSync(process.execPath, [path.join(sb, 'scripts', 'install.mjs'), ...a],
    { cwd: sb, env: sandboxEnv(home), encoding: 'utf8', timeout: 30000 });

test('install to a PATH: copies skill, seeds project config + conductor + the shared global ranking', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-install-'));
  const home = mkHome();
  const dest = path.join(tmp, 'skills');
  try {
    const r = run(tmp, home, dest);
    assert.equal(r.status, 0, `install must pass:\n${r.stdout}${r.stderr}`);
    assert.ok(fs.existsSync(path.join(dest, 'coaltipple', 'SKILL.md')), 'SKILL.md installed');
    assert.ok(fs.existsSync(projCfg(tmp)), 'project config seeded under <cwd>/.claude');
    // Seeds the POPULATED factory keywords (visible + editable), with repo-build markers/comment stripped.
    const seeded = fs.readFileSync(projCfg(tmp), 'utf8');
    assert.match(seeded, /"concurrency":/, 'seeded config ships the populated keyword groups');
    assert.doesNotMatch(seeded, /coaltipple-shared:/, 'no repo-build markers leak into a user config');
    assert.doesNotMatch(seeded, /GENERATED from keywords\.mjs/, 'no build-machinery comment leaks into a user config');
    // The ranking is GLOBAL (platform-level, shared) — any install seeds it under ~/.claude.
    const ranking = JSON.parse(fs.readFileSync(globalRanking(home), 'utf8'));
    assert.equal(ranking.complete, true, 'ranking is complete');
    assert.ok(ranking.tiers.low.includes('haiku'), 'alias floor: low=haiku');
    assert.ok(ranking.tiers.heavy.includes('opus'), 'alias floor: heavy=opus');
    assert.ok(fs.existsSync(path.join(projState(tmp), 'hooks', 'coaltipple-conductor.js')), 'conductor copied under <cwd>/.claude');
    // A PATH install seeds the shared ranking but must NOT seed the global CONFIG.
    assert.ok(!fs.existsSync(globalCfg(home)), 'PATH install leaves the global config alone');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); fs.rmSync(home, { recursive: true, force: true }); }
});

test('PATH target: project config + conductor land AT THE TARGET root, not in the invoker cwd (the PATH-target footgun)', () => {
  // The skill installs into <target>/skills/coaltipple. The project config + conductor must
  // anchor on the TARGET (its skills-dir parent), NOT silently in the unrelated invoker cwd.
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-pathcwd-'));   // where the user runs the installer
  const target = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-pathtgt-')); // an unrelated project to configure
  const home = mkHome();
  const dest = path.join(target, 'skills');
  try {
    const r = run(cwd, home, dest);
    assert.equal(r.status, 0, `install must pass:\n${r.stdout}${r.stderr}`);
    assert.ok(fs.existsSync(path.join(dest, 'coaltipple', 'SKILL.md')), 'SKILL.md installed at the target');
    // Config + conductor land under the TARGET root (skills-dir parent), no .git present.
    assert.ok(fs.existsSync(projCfg(target)), 'project config seeded under the TARGET root/.claude');
    assert.ok(fs.existsSync(path.join(projState(target), 'hooks', 'coaltipple-conductor.js')), 'conductor under the TARGET root/.claude');
    // The invoker cwd is left untouched — no stray .claude there (the footgun fixed).
    assert.ok(!fs.existsSync(projCfg(cwd)), 'no stray project config in the invoker cwd');
    assert.ok(!fs.existsSync(path.join(cwd, '.claude')), 'no stray .claude in the invoker cwd');
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true });
    fs.rmSync(target, { recursive: true, force: true });
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('GLOBAL install (--global): seeds the global config + shared ranking, NO project files', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-global-'));
  const home = mkHome();
  try {
    const r = run(tmp, home, '--global', path.join(home, '.claude', 'skills'));
    assert.equal(r.status, 0, `global install must pass:\n${r.stdout}${r.stderr}`);
    assert.ok(fs.existsSync(globalCfg(home)), 'global config seeded under ~/.claude');
    assert.ok(fs.existsSync(globalRanking(home)), 'shared ranking seeded under ~/.claude/.coaltipple');
    // No-clutter: a global install must NOT create any project file (config / ranking).
    assert.ok(!fs.existsSync(projCfg(tmp)), 'no project config from a global install');
    assert.ok(!fs.existsSync(path.join(projState(tmp), 'ranking.json')), 'no project ranking from a global install');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); fs.rmSync(home, { recursive: true, force: true }); }
});

// Namespace campaign (#69+#39 part 2): the shared ranking home moved under coal/.
test('ranking migration: an OLD-location ranking is moved to the NEW location on install, and the old file is gone', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-global-'));
  const home = mkHome();
  try {
    fs.mkdirSync(path.dirname(oldGlobalRanking(home)), { recursive: true });
    const oldRanking = { schemaVer: 1, complete: true, listHash: 'x', tiers: { local: [], low: ['haiku'], mid: ['sonnet'], heavy: ['opus'], reasoning: ['fable'] }, source: 'old-format' };
    fs.writeFileSync(oldGlobalRanking(home), JSON.stringify(oldRanking), 'utf8');
    const r = run(tmp, home, '--global', path.join(home, '.claude', 'skills'));
    assert.equal(r.status, 0, `global install must pass:\n${r.stdout}${r.stderr}`);
    assert.ok(fs.existsSync(globalRanking(home)), 'new-location ranking must exist after migration');
    const migrated = JSON.parse(fs.readFileSync(globalRanking(home), 'utf8'));
    assert.equal(migrated.source, 'old-format', 'migrated content matches the OLD ranking, not a fresh floor');
    assert.ok(!fs.existsSync(oldGlobalRanking(home)), 'the OLD ranking file must be gone after migration');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); fs.rmSync(home, { recursive: true, force: true }); }
});

test('ranking migration: a CORRUPT old-location ranking is dropped (never stranded), not carried forward or left behind', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-global-'));
  const home = mkHome();
  try {
    fs.mkdirSync(path.dirname(oldGlobalRanking(home)), { recursive: true });
    fs.writeFileSync(oldGlobalRanking(home), '{ not valid json', 'utf8');
    const r = run(tmp, home, '--global', path.join(home, '.claude', 'skills'));
    assert.equal(r.status, 0, `global install must pass:\n${r.stdout}${r.stderr}`);
    assert.ok(fs.existsSync(globalRanking(home)), 'a fresh valid ranking must exist at the new location');
    const fresh = JSON.parse(fs.readFileSync(globalRanking(home), 'utf8'));
    assert.equal(fresh.source, 'install-floor', 'a corrupt old ranking must fall through to a fresh floor-seed, not fabricate content');
    assert.ok(!fs.existsSync(oldGlobalRanking(home)), 'the corrupt OLD ranking file must be gone, not stranded forever (INSPECT Finding 4)');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); fs.rmSync(home, { recursive: true, force: true }); }
});

test('ranking migration: a NEW-location ranking already present is left untouched, and an old one (if present too) is left alone', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-global-'));
  const home = mkHome();
  try {
    fs.mkdirSync(path.dirname(globalRanking(home)), { recursive: true });
    fs.writeFileSync(globalRanking(home), JSON.stringify({ listHash: 'new', tiers: {}, source: 'already-migrated' }), 'utf8');
    fs.mkdirSync(path.dirname(oldGlobalRanking(home)), { recursive: true });
    fs.writeFileSync(oldGlobalRanking(home), JSON.stringify({ listHash: 'old', tiers: {}, source: 'old-format' }), 'utf8');
    const r = run(tmp, home, '--global', path.join(home, '.claude', 'skills'));
    assert.equal(r.status, 0, `global install must pass:\n${r.stdout}${r.stderr}`);
    const kept = JSON.parse(fs.readFileSync(globalRanking(home), 'utf8'));
    assert.equal(kept.source, 'already-migrated', 'an existing new-location ranking must be preserved, not overwritten');
    assert.ok(fs.existsSync(oldGlobalRanking(home)), 'migration only fires when the new location is ABSENT -- an already-migrated setup leaves the old file alone');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); fs.rmSync(home, { recursive: true, force: true }); }
});

// 29gi: the old state folder is removed only when the migration left it EMPTY; anything else in it stays, byte for byte.
const oldRankingBody = () => JSON.stringify({ schemaVer: 1, complete: true, listHash: 'x', tiers: { local: [], low: ['haiku'], mid: ['sonnet'], heavy: ['opus'], reasoning: ['fable'] }, source: 'old-format' });

test('ranking migration: the OLD state folder is removed once the migration leaves it empty', (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-global-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const home = mkHome();
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const oldDir = path.dirname(oldGlobalRanking(home));
  fs.mkdirSync(oldDir, { recursive: true });
  fs.writeFileSync(oldGlobalRanking(home), oldRankingBody(), 'utf8');
  const r = run(tmp, home, '--global', path.join(home, '.claude', 'skills'));
  assert.equal(r.status, 0, `global install must pass:\n${r.stdout}${r.stderr}`);
  assert.equal(JSON.parse(fs.readFileSync(globalRanking(home), 'utf8')).source, 'old-format', 'the migration ran');
  assert.ok(!fs.existsSync(oldDir), 'the emptied OLD state folder is gone');
});

test('ranking migration: the OLD state folder stays with a file of the user\'s in it, which is untouched', (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-global-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const home = mkHome();
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const oldDir = path.dirname(oldGlobalRanking(home));
  fs.mkdirSync(oldDir, { recursive: true });
  fs.writeFileSync(oldGlobalRanking(home), oldRankingBody(), 'utf8');
  fs.writeFileSync(path.join(oldDir, 'mine.txt'), 'not CoalTipple\'s\n', 'utf8');
  const r = run(tmp, home, '--global', path.join(home, '.claude', 'skills'));
  assert.equal(r.status, 0, `global install must pass:\n${r.stdout}${r.stderr}`);
  assert.equal(JSON.parse(fs.readFileSync(globalRanking(home), 'utf8')).source, 'old-format', 'the migration ran');
  assert.ok(!fs.existsSync(oldGlobalRanking(home)), 'the migrated old ranking file is gone');
  assert.equal(fs.readFileSync(path.join(oldDir, 'mine.txt'), 'utf8'), 'not CoalTipple\'s\n', 'the user file remains, byte for byte');
});

test('GLOBAL config preservation: reinstall keeps a customized global config; --reset --global restores factory', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-gpreserve-'));
  const home = mkHome();
  const gcfg = globalCfg(home);
  try {
    run(tmp, home, '--global');                          // first: seed factory global config
    fs.writeFileSync(gcfg, '{ "qualityBar": 77 }', 'utf8'); // user customizes the global config
    run(tmp, home, '--global');                          // re-run -> must PRESERVE
    assert.match(fs.readFileSync(gcfg, 'utf8'), /77/, 'reinstall PRESERVES the global config');
    const reset = run(tmp, home, '--reset', '--global'); // explicit global reset
    assert.equal(reset.status, 0, `reset must pass:\n${reset.stdout}${reset.stderr}`);
    assert.doesNotMatch(fs.readFileSync(gcfg, 'utf8'), /"qualityBar": 77/, 'reset --global OVERWRITES to factory');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); fs.rmSync(home, { recursive: true, force: true }); }
});

test('a changed skill folder is kept, not wiped, by reinstall (29ah); removing the change lets reinstall and uninstall run clean', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-reinstall-'));
  const home = mkHome();
  const dest = path.join(tmp, 'skills');
  try {
    run(tmp, home, dest);
    fs.writeFileSync(path.join(dest, 'coaltipple', 'STALE.md'), 'old', 'utf8');
    const kept = run(tmp, home, dest);
    assert.equal(kept.status, 1, 'the recorded folder no longer matches its record, so it is kept');
    assert.ok(fs.existsSync(path.join(dest, 'coaltipple', 'STALE.md')), 'the extra file survives: nothing is wiped on a guess');
    assert.ok(fs.existsSync(path.join(dest, 'coaltipple', 'SKILL.md')), 'skill still present');
    assert.ok(/\[kept\] .*coaltipple: not removed or overwritten/.test(kept.stderr), kept.stderr);

    fs.rmSync(path.join(dest, 'coaltipple', 'STALE.md'));
    const clean = run(tmp, home, dest);
    assert.equal(clean.status, 0, clean.stderr);

    const un = run(tmp, home, '--uninstall', dest);
    assert.equal(un.status, 0);
    assert.ok(!fs.existsSync(path.join(dest, 'coaltipple')), 'skill removed on uninstall');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); fs.rmSync(home, { recursive: true, force: true }); }
});

test('project config preservation: reinstall never overwrites it; a project --reset does, but leaves the shared ranking alone', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-preserve-'));
  const home = mkHome();
  const dest = path.join(tmp, 'skills');
  const cfg = projCfg(tmp);
  const rp = globalRanking(home); // the ranking is shared / global now
  try {
    run(tmp, home, dest);                                    // first install -> project config + shared ranking
    fs.writeFileSync(cfg, '{ "qualityBar": 95 }', 'utf8');   // user customizes their project config
    const r0 = JSON.parse(fs.readFileSync(rp, 'utf8'));
    r0.source = 'user-refined';                              // mark the shared ranking as user-refined (e.g. pinned)
    fs.writeFileSync(rp, JSON.stringify(r0), 'utf8');

    run(tmp, home, dest);                                    // REINSTALL (a skill update)
    assert.match(fs.readFileSync(cfg, 'utf8'), /95/, 'reinstall PRESERVES the project config');
    assert.equal(JSON.parse(fs.readFileSync(rp, 'utf8')).source, 'user-refined', 'reinstall PRESERVES the shared ranking');

    const reset = run(tmp, home, '--reset');                 // project-scoped reset (config only)
    assert.equal(reset.status, 0, `reset must pass:\n${reset.stdout}${reset.stderr}`);
    assert.doesNotMatch(fs.readFileSync(cfg, 'utf8'), /"qualityBar": 95/, 'project --reset OVERWRITES the project config to factory');
    assert.equal(JSON.parse(fs.readFileSync(rp, 'utf8')).source, 'user-refined', 'a project --reset leaves the GLOBAL ranking alone (reset it with --reset --global)');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); fs.rmSync(home, { recursive: true, force: true }); }
});

test('H10: install AND uninstall REFUSE a target whose <dir>/coaltipple IS the source skill (no silent source-wipe)', () => {
  const sb = mkSandboxRepo();
  const home = mkHome();
  try {
    const srcSkill = path.join(sb, 'skills', 'coaltipple', 'SKILL.md');
    assert.ok(fs.existsSync(srcSkill), 'precondition: sandbox source skill present');
    // dest = <sb>/skills -> the mutation target <sb>/skills/coaltipple == the source skill.
    // The old `dest === skillSrc` guard was one level too shallow and let this through.
    const ri = runSandbox(sb, home, path.join(sb, 'skills'));
    assert.notEqual(ri.status, 0, `install must REFUSE the self-target:\n${ri.stdout}${ri.stderr}`);
    assert.ok(fs.existsSync(srcSkill), 'source intact after a refused install');
    // uninstall has NO stage+rename — the guard is its SOLE protection, so this is the
    // clean red-proof surface: revert the guard and this rm's the source outright.
    const ru = runSandbox(sb, home, '--uninstall', path.join(sb, 'skills'));
    assert.notEqual(ru.status, 0, `uninstall must REFUSE the self-target:\n${ru.stdout}${ru.stderr}`);
    assert.ok(fs.existsSync(srcSkill), 'source intact after a refused uninstall (the guard, not stage+rename, protects here)');
  } finally { fs.rmSync(sb, { recursive: true, force: true }); fs.rmSync(home, { recursive: true, force: true }); }
});

test('H10: a self-target reached THROUGH a symlink/junction is refused too (the macOS /private evasion)', (t) => {
  // The macOS-only CI failure this guards: install.mjs derives skillSrc from a realpath'd
  // import.meta.url but dest from a LEXICAL resolve of argv, so a self-target under a symlinked
  // path (macOS /var -> /private/var tmpdirs) compares DIFFERENT lexically and slips past the
  // guard -> silent source-wipe. Reproduce the asymmetry on ANY OS with a dir junction/symlink:
  // spawn + target BOTH through the link (entry gets realpath'd to the real dir, arg stays lexical)
  // -> the exact resolved-source vs unresolved-target split. The guard must realpath both sides.
  const sb = mkSandboxRepo();
  const home = mkHome();
  const link = path.join(path.dirname(sb), path.basename(sb) + '-link');
  try {
    try { fs.symlinkSync(sb, link, process.platform === 'win32' ? 'junction' : 'dir'); }
    catch { t.skip('dir symlink/junction not permitted here (needs the privilege on Windows)'); return; }
    const srcSkill = path.join(sb, 'skills', 'coaltipple', 'SKILL.md');
    const env = sandboxEnv(home);
    const linkInstall = path.join(link, 'scripts', 'install.mjs');
    const ri = spawnSync(process.execPath, [linkInstall, path.join(link, 'skills')],
      { cwd: sb, env, encoding: 'utf8', timeout: 30000 });
    assert.notEqual(ri.status, 0, `install must REFUSE a symlinked self-target:\n${ri.stdout}${ri.stderr}`);
    assert.ok(fs.existsSync(srcSkill), 'source intact after a refused symlinked install');
    const ru = spawnSync(process.execPath, [linkInstall, '--uninstall', path.join(link, 'skills')],
      { cwd: sb, env, encoding: 'utf8', timeout: 30000 });
    assert.notEqual(ru.status, 0, `uninstall must REFUSE a symlinked self-target:\n${ru.stdout}${ru.stderr}`);
    assert.ok(fs.existsSync(srcSkill), 'source intact after a refused symlinked uninstall');
  } finally {
    fs.rmSync(sb, { recursive: true, force: true });          // real dir first -> the link now dangles
    try { fs.unlinkSync(link); } catch { try { fs.rmdirSync(link); } catch { /* dangling link */ } }
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('H10: a failed reinstall (unreadable source) leaves the existing install intact — stage-first, not delete-then-write', (t) => {
  // chmod 000 only denies reads for a non-root POSIX user; Windows ignores the mode and root
  // bypasses it, so the copy would not fail there. Visible skip per the capability-gate lesson.
  if (process.platform === 'win32' || typeof process.getuid !== 'function' || process.getuid() === 0) {
    t.skip('POSIX non-root only (chmod 000 must actually deny reads)');
    return;
  }
  const sb = mkSandboxRepo();
  const home = mkHome();
  const dest = path.join(sb, 'target-skills');
  try {
    const r1 = runSandbox(sb, home, dest);                       // 1. a clean install = the "existing install"
    assert.equal(r1.status, 0, `first install must pass:\n${r1.stdout}${r1.stderr}`);
    const installed = path.join(dest, 'coaltipple', 'SKILL.md');
    assert.ok(fs.existsSync(installed), 'precondition: existing install present');
    const before = fs.readFileSync(installed, 'utf8');
    const srcFile = path.join(sb, 'skills', 'coaltipple', 'SKILL.md');
    fs.chmodSync(srcFile, 0o000);                                // 2. break the SOURCE -> the reinstall copy fails
    const r2 = runSandbox(sb, home, dest);
    fs.chmodSync(srcFile, 0o644);                                //    restore so cleanup can rm the tree
    assert.notEqual(r2.status, 0, 'a failed copy must surface a non-zero exit');
    // 3. stage-first: the existing install is UNTOUCHED (delete-then-write would have wiped it first)
    assert.ok(fs.existsSync(installed), 'existing install survives a failed reinstall');
    assert.equal(fs.readFileSync(installed, 'utf8'), before, 'existing install content unchanged');
    assert.ok(!fs.existsSync(path.join(dest, 'coaltipple.new')), 'no staging litter left behind');
  } finally { fs.rmSync(sb, { recursive: true, force: true }); fs.rmSync(home, { recursive: true, force: true }); }
});

// ---------------------------------------------------------------------------
// UMB-133 BOUNCE 1, MEDIUM-2 (INSPECT): <gitroot>/.coaltipple.json became a CANDIDATE, so
// projectConfigPath can return it and `--reset` wrote the factory template INTO the path the
// release deprecates, while printing "OVERWRITES .claude/.coaltipple.json" (false in 3 of 4
// layouts). Ruling: --reset NEVER targets a legacy path -- it resolves to the canonical path
// (the same target configure --project migrates to), moves any existing legacy aside (never
// deletes it), and prints the RESOLVED path.
// ---------------------------------------------------------------------------
function mkResetProject(layout) {
  // 29mj (T-29lv-1): the project is taken by its REAL path. install.mjs prints paths from its own cwd, which is the real spelling (macOS spells the temp
  // folder /var/... and its real path is /private/var/...), and the legs below compare those printed paths with these.
  const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()), 'ct-reset-')));
  fs.mkdirSync(path.join(tmp, '.git')); // findGitRoot anchor
  for (const [rel, body] of Object.entries(layout)) {
    const f = path.join(tmp, ...rel.split('/'));
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, body, 'utf8');
  }
  return tmp;
}
const CANON_REL = ['.claude', 'coal', 'coaltipple.json'];
for (const [label, rel, canonAlso] of [
  ['LEGACY-2 (<gitroot>/.coaltipple.json)', ['.coaltipple.json'], false],
  ['LEGACY-1 (.claude/.coaltipple.json)', ['.claude', '.coaltipple.json'], false],
  ['LEGACY-1 + canonical both present', ['.claude', '.coaltipple.json'], true],
]) {
  test(`UMB-133 B1 M2: --reset with ${label} -> factory lands at CANONICAL, the legacy is moved aside intact, and the printed line names the canonical path`, () => {
    const layout = { [rel.join('/')]: '{ "qualityBar": 42, "userOnly": "KEEP-ME" }' };
    if (canonAlso) layout[CANON_REL.join('/')] = '{ "qualityBar": 43 }';
    const tmp = mkResetProject(layout);
    const home = mkHome();
    try {
      const legacy = path.join(tmp, ...rel);
      const canon = path.join(tmp, ...CANON_REL);
      const r = run(tmp, home, '--reset');
      assert.equal(r.status, 0, `reset must pass:\n${r.stdout}${r.stderr}`);
      assert.match(fs.readFileSync(canon, 'utf8'), /"concurrency":/, 'the factory template is at the CANONICAL path');
      assert.ok(!fs.existsSync(legacy), '--reset must NEVER leave the factory template at (or keep) a deprecated path');
      assert.equal(fs.readFileSync(legacy + '.superseded', 'utf8'), '{ "qualityBar": 42, "userOnly": "KEEP-ME" }', 'the legacy is moved aside byte-for-byte, never deleted');
      assert.ok(namesPath(r.stdout, canon), `stdout names the canonical path actually written:\n${r.stdout}`);
      assert.doesNotMatch(r.stdout, /OVERWRITES \.claude\/\.coaltipple\.json/, 'the hard-coded legacy path is gone from the printed line');
      assert.ok(namesPath(r.stdout, legacy), 'the moved-aside legacy is named too');
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); fs.rmSync(home, { recursive: true, force: true }); }
  });
}

test('UMB-133 B1 M2: --reset on a fresh project and on a canonical-only project prints the canonical path and creates no .superseded litter', () => {
  for (const layout of [{}, { '.claude/coal/coaltipple.json': '{ "qualityBar": 43 }' }]) {
    const tmp = mkResetProject(layout);
    const home = mkHome();
    try {
      const canon = path.join(tmp, ...CANON_REL);
      const r = run(tmp, home, '--reset');
      assert.equal(r.status, 0, r.stderr);
      assert.match(fs.readFileSync(canon, 'utf8'), /"concurrency":/);
      assert.ok(namesPath(r.stdout, canon));
      assert.doesNotMatch(r.stdout, /OVERWRITES \.claude\/\.coaltipple\.json/);
      const litter = fs.readdirSync(tmp, { recursive: true }).filter((n) => String(n).includes('.superseded'));
      assert.deepEqual(litter, [], 'nothing to move aside -> nothing moved');
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); fs.rmSync(home, { recursive: true, force: true }); }
  }
});

test('UMB-133 B1 M2 (over-reach guard): a plain (non-reset) install with only LEGACY-2 PRESERVES it untouched -- no migration, no move-aside, no factory seed beside it', () => {
  const tmp = mkResetProject({ '.coaltipple.json': '{ "qualityBar": 42 }' });
  const home = mkHome();
  try {
    const r = run(tmp, home, path.join(tmp, 'skills'));
    assert.equal(r.status, 0, r.stderr);
    assert.equal(fs.readFileSync(path.join(tmp, '.coaltipple.json'), 'utf8'), '{ "qualityBar": 42 }', 'create-if-absent: a config found anywhere on the walk is kept as-is');
    assert.ok(!fs.existsSync(path.join(tmp, '.claude', 'coal', 'coaltipple.json')), 'a plain install never seeds a second config beside the one it found');
    assert.ok(!fs.existsSync(path.join(tmp, '.coaltipple.json.superseded')));
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); fs.rmSync(home, { recursive: true, force: true }); }
});

// 16f (CWK2-045, the chief's option (c)): CoalTipple routes only where the agent's spawn tool takes a same-vendor worker model + effort. `install.mjs all` installs only into
// actuating targets (today that is claude alone, and `all` already skips claude), and an explicitly named non-actuating target still installs but warns on stderr.
import * as TARGETS_LIB from './targets.mjs';

const SKILLS_SUFFIX = { copilot: ['.github', 'skills'], codex: ['.agents', 'skills'], cursor: ['.cursor', 'skills'], windsurf: ['.windsurf', 'skills'], cline: ['.claude', 'skills'], amp: ['.agents', 'skills'], goose: ['.agents', 'skills'], gemini: ['.gemini', 'skills'] };
const skillDirOf = (sb, home, key) => (key === 'claude' ? path.join(home, '.claude', 'skills', 'coaltipple') : path.join(sb, ...SKILLS_SUFFIX[key], 'coaltipple'));
const withAllAgentHomes = (sb) => { for (const d of ['.github', '.agents', '.cursor', '.windsurf', '.claude', '.gemini']) fs.mkdirSync(path.join(sb, d), { recursive: true }); };
const cleanSb = (...dirs) => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); };

test('16f: the actuating set is defined once in targets.mjs, is exactly claude today, and names only real targets', () => {
  assert.ok(TARGETS_LIB.ACTUATING instanceof Set, 'targets.mjs exports ACTUATING');
  assert.deepEqual([...TARGETS_LIB.ACTUATING], ['claude'], 'widen this set only with README Compatibility evidence that the agent spawn tool takes a worker model and effort');
  for (const k of TARGETS_LIB.ACTUATING) assert.ok(k in TARGETS_LIB.TARGETS, `${k} must be a real target`);
});

for (const key of Object.keys(TARGETS_LIB.TARGETS)) {
  const actuating = () => TARGETS_LIB.ACTUATING instanceof Set && TARGETS_LIB.ACTUATING.has(key);

  test(`16f all: ${key} is ${key === 'claude' ? 'skipped (the plugin install, the double-fire guard)' : 'skipped (not an actuating agent)'} even when its config home exists`, () => {
    const sb = mkSandboxRepo();
    const home = mkHome();
    try {
      withAllAgentHomes(sb);
      const r = runSandbox(sb, home, 'all');
      assert.equal(r.status, 0, `${r.stdout}${r.stderr}`);
      const reachable = actuating() && key !== 'claude' && key !== 'cline'; // 'all' never auto-detects claude or cline (ambiguous dirs), whatever the set says
      assert.equal(fs.existsSync(skillDirOf(sb, home, key)), reachable, `${key}: installed by 'all' must equal "actuating and auto-detectable"\n${r.stdout}`);
      assert.match(r.stdout, /claude plugin install coaltipple@coaltipple/, "the one line says why and names the Claude Code install");
    } finally { cleanSb(sb, home); }
  });

  if (key !== 'claude') {
    test(`16f named: install.mjs ${key} still installs, and prints one WARNING on stderr naming that routing cannot actuate there (exit code unchanged)`, () => {
      const sb = mkSandboxRepo();
      const home = mkHome();
      try {
        const r = runSandbox(sb, home, key);
        assert.equal(r.status, 0, `${r.stdout}${r.stderr}`);
        assert.ok(fs.existsSync(skillDirOf(sb, home, key)), `${key}: a named install still copies the skill`);
        const warnings = r.stderr.split(/\r?\n/).filter((l) => /^WARNING/.test(l));
        assert.equal(warnings.length, 1, `exactly one WARNING line on stderr:\n${r.stderr}`);
        assert.ok(warnings[0].includes(key), `the WARNING names ${key}: ${warnings[0]}`);
        assert.match(warnings[0], /cannot actuate/);
      } finally { cleanSb(sb, home); }
    });
  }
}

test('16f named: the actuating target claude installs with NO warning', () => {
  const sb = mkSandboxRepo();
  const home = mkHome();
  try {
    const r = runSandbox(sb, home, 'claude');
    assert.equal(r.status, 0, `${r.stdout}${r.stderr}`);
    assert.doesNotMatch(r.stderr, /WARNING/);
  } finally { cleanSb(sb, home); }
});

test('16f named: --uninstall of a non-actuating target prints no WARNING (it only removes)', () => {
  const sb = mkSandboxRepo();
  const home = mkHome();
  try {
    assert.equal(runSandbox(sb, home, 'cursor').status, 0);
    const r = runSandbox(sb, home, '--uninstall', 'cursor');
    assert.equal(r.status, 0, `${r.stdout}${r.stderr}`);
    assert.doesNotMatch(r.stderr, /WARNING/);
    assert.ok(!fs.existsSync(skillDirOf(sb, home, 'cursor')), 'uninstalled');
  } finally { cleanSb(sb, home); }
});

// 30a (class iv): the best-effort drop of the OLD-location ranking names the codes it keeps quiet (ENOENT: nothing there; ENOTEMPTY/EEXIST: other
// files live in that folder and nothing inside a non-empty folder is ever deleted); every other code warns naming the path and exits 1.
test('--reset --global: an old-location ranking that cannot be removed warns naming it and exits 1, never a silent stale copy (30a, class iv)', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-oldrank-'));
  const home = mkHome();
  try {
    const old = oldGlobalRanking(home);
    fs.mkdirSync(path.join(old, 'inner'), { recursive: true }); // a DIRECTORY where the old ranking file would be: rmSync without recursive throws ERR_FS_EISDIR
    const r = run(tmp, home, '--reset', '--global');
    assert.equal(r.status, 1, `a failed removal must exit 1:\n${r.stdout}${r.stderr}`);
    assert.ok(namesPath(r.stdout + r.stderr, old), `the warning must name ${old}:\n${r.stdout}${r.stderr}`);
    assert.match(r.stdout + r.stderr, /\[warn\] .*old-location ranking/, 'the warning says what was kept');
    assert.ok(fs.existsSync(path.join(old, 'inner')), 'nothing inside it was deleted');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); fs.rmSync(home, { recursive: true, force: true }); }
});

test('--reset --global: no old folder (ENOENT) and an old folder holding other files (ENOTEMPTY) stay silent, exit 0, the other files kept (30a, class iv)', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-oldrank-quiet-'));
  const home = mkHome();
  try {
    const none = run(tmp, home, '--reset', '--global');
    assert.equal(none.status, 0, `${none.stdout}${none.stderr}`);
    assert.doesNotMatch(none.stdout + none.stderr, /old-location ranking/);
    const oldDir = path.dirname(oldGlobalRanking(home));
    fs.mkdirSync(oldDir, { recursive: true });
    fs.writeFileSync(path.join(oldDir, 'keep.txt'), 'not ours to delete', 'utf8');
    const some = run(tmp, home, '--reset', '--global');
    assert.equal(some.status, 0, `${some.stdout}${some.stderr}`);
    assert.doesNotMatch(some.stdout + some.stderr, /old-location ranking/);
    assert.equal(fs.readFileSync(path.join(oldDir, 'keep.txt'), 'utf8'), 'not ours to delete');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); fs.rmSync(home, { recursive: true, force: true }); }
});

// 30a (class iv): `configure --list` with no config prints the loader's defaults under "showing factory defaults"; when the factory file itself
// cannot be read (here: over the byte bound) that is said, naming the file.
test('configure --list with no config and an unreadable factory file says the factory file is unreadable (30a, class iv)', () => {
  const sb = mkSandboxRepo();
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-cfglist-'));
  const home = mkHome();
  try {
    const factory = path.join(sb, 'platform-configs', '.coaltipple.json');
    fs.writeFileSync(factory, ' '.repeat(1024 * 1024 + 1), 'utf8');
    const r = spawnSync(process.execPath, [path.join(sb, 'scripts', 'configure.mjs'), '--list'], { cwd, env: sandboxEnv(home), encoding: 'utf8', timeout: 30000 });
    assert.equal(r.status, 0, `${r.stdout}${r.stderr}`);
    assert.match(r.stdout, /factory file .* is unreadable/, r.stdout);
    assert.ok(namesPath(r.stdout, factory), `the note must name ${factory}:\n${r.stdout}`);
  } finally { for (const d of [sb, cwd, home]) fs.rmSync(d, { recursive: true, force: true }); }
});

// 30a (R-034): the source-wipe guard compares physical paths; a plain realpath keeps a Windows 8.3 alias as typed, so a target spelled by the alias of
// the source tree read as "a different folder" and the guard passed. Windows only (8.3 names are a volume property): probed, a visible skip where the
// volume made no alias.
test('H10 (R-034): a self-target spelled by the 8.3 alias of the source tree is refused, the source untouched (30a)', (t) => {
  if (process.platform !== 'win32') { t.skip('8.3 short names are a Windows volume property'); return; }
  const sb = mkSandboxRepo();
  const home = mkHome();
  t.after(() => { fs.rmSync(sb, { recursive: true, force: true }); fs.rmSync(home, { recursive: true, force: true }); });
  const long = fs.realpathSync.native(sb);
  const ps = spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', '(New-Object -ComObject Scripting.FileSystemObject).GetFolder($env:CT_LONG).ShortPath'],
    { env: { ...process.env, CT_LONG: long }, encoding: 'utf8', timeout: 30000 });
  const short = (ps.stdout || '').trim();
  if (!short || short.toLowerCase() === long.toLowerCase()) { t.skip(`this volume made no 8.3 alias for ${long}`); return; }
  const srcSkill = path.join(sb, 'skills', 'coaltipple');
  const ri = runSandbox(sb, home, path.join(short, 'skills'));
  assert.notEqual(ri.status, 0, `install must REFUSE a target spelled by the 8.3 alias (${short}) of the source tree:\n${ri.stdout}${ri.stderr}`);
  assert.match(ri.stderr, /overlaps the source skill dir/, ri.stderr);
  assert.equal(fs.readFileSync(path.join(srcSkill, 'SKILL.md'), 'utf8'), '# sandbox source skill\n', 'the source skill is untouched');
});
