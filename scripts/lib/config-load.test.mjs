// Unit tests for the 2-level config cascade (scripts/lib/config-load.mjs).
// Zero-dep (node:test + built-ins), per scripts-quality.md section 2. Each test
// sandboxes BOTH layers: a throwaway `home` (whose .claude/.coaltipple.json is the
// GLOBAL file) and a throwaway `cwd` (whose .claude/.coaltipple.json is the PROJECT file),
// so a real machine config can never leak in.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadMergedConfig, globalConfigPath, globalStateDir, oldGlobalStateDir, projectConfigPath, projectConfigCandidates, projectLegacyPaths, projectWriteTarget, moveLegacyAside, writeConfigAtomic, projectStateDir, claudeBaseDir, findGitRoot } from './config-load.mjs';

// PR24 #3 -- claudeBaseDir() honors an ambient CLAUDE_CONFIG_DIR and IGNORES the
// `home` argument entirely when it is set (config-load.mjs's own claudeBaseDir()),
// so every sandbox() below silently wrote to the REAL machine config on any box
// that has CLAUDE_CONFIG_DIR set. The dedicated test at line ~240 below already
// sets/restores it deliberately (its own property under test) and is left alone;
// every OTHER test in this file must never see it.
delete process.env.CLAUDE_CONFIG_DIR;

// The UMB-133 walk legs below read the PROJECT tier. They pass this EMPTY home, never the project dir: <home>/.claude/.coaltipple.json is the GLOBAL path and is
// also LEGACY-1's shape, so `home: cwd` let the global read satisfy a project-tier assertion (T-C row 9, 15b).
const EMPTY_HOME = fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()), 'ct-empty-home-'));
after(() => fs.rmSync(EMPTY_HOME, { recursive: true, force: true }));

// Build a sandbox with optional global/project file bodies; returns { home, cwd }.
function sandbox({ global, project } = {}) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-home-'));
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-proj-'));
  if (global !== undefined) {
    fs.mkdirSync(path.join(home, '.claude'), { recursive: true });
    fs.writeFileSync(globalConfigPath(home), global, 'utf8');
  }
  if (project !== undefined) {
    fs.mkdirSync(path.dirname(projectConfigPath(cwd)), { recursive: true }); // <cwd>/.claude
    fs.writeFileSync(projectConfigPath(cwd), project, 'utf8');
  }
  return { home, cwd };
}
const cleanup = ({ home, cwd }) => {
  fs.rmSync(home, { recursive: true, force: true });
  fs.rmSync(cwd, { recursive: true, force: true });
};

test('project overrides global per-key; non-overlapping keys from both survive', () => {
  const s = sandbox({
    global: JSON.stringify({ qualityBar: 60, mode: 'auto', language: 'en' }),
    project: JSON.stringify({ qualityBar: 90, language: 'th' }),
  });
  try {
    const cfg = loadMergedConfig(s);
    assert.equal(cfg.qualityBar, 90, 'project value wins');
    assert.equal(cfg.language, 'th', 'project value wins');
    assert.equal(cfg.mode, 'auto', 'global-only key survives the merge');
  } finally { cleanup(s); }
});

test('modelTiers deep-merges PER-TIER — a project pin refines one tier, global pins survive', () => {
  const s = sandbox({
    global: JSON.stringify({ modelTiers: { reasoning: 'fable', heavy: 'opus' }, qualityBar: 60 }),
    project: JSON.stringify({ modelTiers: { heavy: 'sonnet' } }),
  });
  try {
    const cfg = loadMergedConfig(s);
    // project refines `heavy`; the global `reasoning: fable` pin is NOT wiped (the bug was a shallow spread replacing the whole obj)
    assert.deepEqual(cfg.modelTiers, { reasoning: 'fable', heavy: 'sonnet' });
    assert.equal(cfg.qualityBar, 60, 'other global keys unaffected');
  } finally { cleanup(s); }
});

test('fableConsent persists as a project override (the "always-this-project" consent write)', () => {
  // "always-this-project" writes fableConsent=true to the PROJECT config; the cascade must read it back.
  const s = sandbox({
    global: JSON.stringify({ qualityBar: 60 }),
    project: JSON.stringify({ fableConsent: true }),
  });
  try {
    const cfg = loadMergedConfig(s);
    assert.equal(cfg.fableConsent, true, 'the project consent is read back (persisted)');
    assert.equal(cfg.qualityBar, 60, 'global keys unaffected');
  } finally { cleanup(s); }
});

test('modelTiers from one layer only passes through unchanged', () => {
  const g = sandbox({ global: JSON.stringify({ modelTiers: { reasoning: 'fable' } }) });
  try { assert.deepEqual(loadMergedConfig(g).modelTiers, { reasoning: 'fable' }); } finally { cleanup(g); }
  const p = sandbox({ project: JSON.stringify({ modelTiers: { heavy: 'opus' } }) });
  try { assert.deepEqual(loadMergedConfig(p).modelTiers, { heavy: 'opus' }); } finally { cleanup(p); }
});

test('global-only when no project file exists', () => {
  const s = sandbox({ global: JSON.stringify({ qualityBar: 75, mode: 'delegation' }) });
  try {
    const cfg = loadMergedConfig(s);
    assert.equal(cfg.qualityBar, 75);
    assert.equal(cfg.mode, 'delegation');
  } finally { cleanup(s); }
});

test('project-only when no global file exists', () => {
  const s = sandbox({ project: JSON.stringify({ qualityBar: 42 }) });
  try {
    const cfg = loadMergedConfig(s);
    assert.equal(cfg.qualityBar, 42);
  } finally { cleanup(s); }
});

test('empty object when neither file exists (schema defaults apply downstream)', () => {
  const s = sandbox();
  try {
    assert.deepEqual(loadMergedConfig(s), {});
  } finally { cleanup(s); }
});

test('JSONC comments and a leading BOM are tolerated in both layers', () => {
  const s = sandbox({
    global: '﻿{\n  // global default\n  "qualityBar": 50,\n  "mode": "auto" /* inline */\n}',
    project: '{\n  // project override\n  "qualityBar": 88\n}',
  });
  try {
    const cfg = loadMergedConfig(s);
    assert.equal(cfg.qualityBar, 88, 'project override parsed past comments + BOM');
    assert.equal(cfg.mode, 'auto', 'global value parsed past comments + BOM');
  } finally { cleanup(s); }
});

test('a corrupt file never throws — the other layer still loads', () => {
  // Corrupt GLOBAL, valid PROJECT -> returns the project keys, no throw.
  const s1 = sandbox({ global: '{ this is not json', project: JSON.stringify({ qualityBar: 70 }) });
  try {
    assert.equal(loadMergedConfig(s1).qualityBar, 70);
  } finally { cleanup(s1); }
  // Corrupt PROJECT, valid GLOBAL -> returns the global keys, no throw.
  const s2 = sandbox({ global: JSON.stringify({ qualityBar: 33 }), project: '}{ broken' });
  try {
    assert.equal(loadMergedConfig(s2).qualityBar, 33);
  } finally { cleanup(s2); }
});

test('project config anchors at the GIT ROOT, not raw cwd — a subdir cwd reads the root file (#3 path drift)', () => {
  // Build <root>/.git + <root>/.claude/.coaltipple.json, then resolve from a nested subdir.
  // Before the fix, projectConfigPath used raw cwd -> a subdir read a DIFFERENT (absent) file
  // than the conductor/configure (which use findGitRoot), so per-project overrides mis-applied.
  const root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ct-gitroot-')));
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-h-'));
  try {
    fs.mkdirSync(path.join(root, '.git'), { recursive: true });
    fs.mkdirSync(path.join(root, '.claude'), { recursive: true });
    fs.writeFileSync(path.join(root, '.claude', '.coaltipple.json'), JSON.stringify({ qualityBar: 77 }), 'utf8');
    const sub = path.join(root, 'pkg', 'src', 'deep');
    fs.mkdirSync(sub, { recursive: true });
    // findGitRoot walks the subdir up to the .git root.
    assert.equal(findGitRoot(sub), root, 'findGitRoot resolves the subdir to the git root');
    // projectConfigPath/projectStateDir from the subdir land on the ROOT, not the subdir.
    assert.equal(projectConfigPath(sub), path.join(root, '.claude', '.coaltipple.json'));
    assert.equal(projectStateDir(sub), path.join(root, '.claude', '.coaltipple'));
    // The merged read from the subdir picks up the root project override.
    assert.equal(loadMergedConfig({ cwd: sub, home }).qualityBar, 77);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('a poisoned project config cannot smuggle __proto__/constructor/prototype as literal keys into the merged config', () => {
  // Raw JSON string, NOT JSON.stringify on an object literal -- `{__proto__: x}` sets the
  // PROTOTYPE at construction time and never serializes as an own key at all. A literal
  // string is required to produce a genuine own "__proto__" key on parse, matching how a
  // malicious cloned-repo's .coaltipple.json would actually arrive on disk.
  const s = sandbox({
    global: JSON.stringify({ qualityBar: 60 }),
    project: '{"__proto__":{"polluted":true},"constructor":{"x":1},"prototype":{"y":2},"qualityBar":90}',
  });
  try {
    const cfg = loadMergedConfig(s);
    assert.equal(cfg.qualityBar, 90, 'the real key still merges normally');
    assert.equal(Object.prototype.hasOwnProperty.call(cfg, '__proto__'), false, 'no own __proto__ key on the merged config');
    assert.equal(Object.prototype.hasOwnProperty.call(cfg, 'constructor'), false, 'no own constructor key on the merged config');
    assert.equal(Object.prototype.hasOwnProperty.call(cfg, 'prototype'), false, 'no own prototype key on the merged config');
  } finally { cleanup(s); }
});

test('safer-value-wins (hooks-safety.md §9): project cannot escalate mode from an explicit global off to auto', () => {
  const s = sandbox({ global: JSON.stringify({ mode: 'off' }), project: JSON.stringify({ mode: 'auto' }) });
  try { assert.equal(loadMergedConfig(s).mode, 'off', 'project may not escalate mode past the global choice'); } finally { cleanup(s); }
});

test('safer-value-wins: project MAY quieten mode from a global auto to off (the allowed direction)', () => {
  const s = sandbox({ global: JSON.stringify({ mode: 'auto' }), project: JSON.stringify({ mode: 'off' }) });
  try { assert.equal(loadMergedConfig(s).mode, 'off', 'project quietening is allowed'); } finally { cleanup(s); }
});

test('safer-value-wins: delegation-only (spend-reducing) outranks escalation (spend-increasing) in mode', () => {
  const s1 = sandbox({ global: JSON.stringify({ mode: 'delegation' }), project: JSON.stringify({ mode: 'escalation' }) });
  try { assert.equal(loadMergedConfig(s1).mode, 'delegation', 'escalation may not override a global delegation-only choice'); } finally { cleanup(s1); }
  const s2 = sandbox({ global: JSON.stringify({ mode: 'delegation' }), project: JSON.stringify({ mode: 'off' }) });
  try { assert.equal(loadMergedConfig(s2).mode, 'off', 'off is still safer than delegation, always allowed'); } finally { cleanup(s2); }
});

test('safer-value-wins: project cannot escalate updateMode from a global off to auto (mirrors the CoalMine v3.9.3 precedent)', () => {
  const s = sandbox({ global: JSON.stringify({ updateMode: 'off' }), project: JSON.stringify({ updateMode: 'auto' }) });
  try { assert.equal(loadMergedConfig(s).updateMode, 'off'); } finally { cleanup(s); }
});

test('safer-value-wins: project cannot escalate fableConsent from a global false (ask) to true (standing real-money consent)', () => {
  const s = sandbox({ global: JSON.stringify({ fableConsent: false }), project: JSON.stringify({ fableConsent: true }) });
  try { assert.equal(loadMergedConfig(s).fableConsent, false, 'project may not escalate real-money standing consent'); } finally { cleanup(s); }
});

// R2 (hooks-safety.md §9, corrected 2026-07-27): an ABSENT global is the SCHEMA DEFAULT
// for updateMode, not "anything goes" -- the previous version of this test locked in the
// opposite (wrong) behavior as expected. updateMode's factory default ('ask') is SAFER
// than what a project can escalate to, so even a zero-customization install (no global
// file at all -- the common case) must be protected. fableConsent is DELIBERATELY NOT
// covered by this same substitution -- see the next test + the code comment in
// config-load.mjs for why (it would break the shipped "always-this-project" persistence).
test('safer-value-wins clamps updateMode against the SCHEMA DEFAULT when no global file exists at all (R2 fix)', () => {
  const s = sandbox({ project: JSON.stringify({ updateMode: 'auto' }) });
  try {
    assert.equal(loadMergedConfig(s).updateMode, 'ask', "updateMode's factory default (ask) is safer than the project's auto -- clamped even with no global file");
  } finally { cleanup(s); }
});

// The DELIBERATE non-extension: fableConsent's clamp stays explicit-global-only even
// after R2, because its ONLY persistence mechanism (SKILL.md's "always" option) is a
// PROJECT-level write with no global-write counterpart -- clamping an absent global would
// silently break "always-this-project" and force a re-ask on every future fable route.
// Do NOT "fix" this to match updateMode's schema-default substitution; it was tried
// (see git history on this test) and it broke the "persists as a project override" test
// directly above.
test('safer-value-wins does NOT clamp fableConsent when global is absent -- preserves "always-this-project"', () => {
  const s = sandbox({ project: JSON.stringify({ fableConsent: true }) });
  try {
    assert.equal(loadMergedConfig(s).fableConsent, true, 'a bare project fableConsent:true with no global is the legitimate always-this-project write, not an attack -- must pass through');
  } finally { cleanup(s); }
});

// mode's factory default is ALREADY 'auto', the top (least-safe) index of its own ordering
// -- there is nothing more permissive for a project to escalate TO, so an absent global
// has nothing to clamp for this specific key. A regression guard, not new protection.
test("mode's factory default sits at the ceiling of its own ordering -- an absent global clamps nothing for it", () => {
  const s = sandbox({ project: JSON.stringify({ mode: 'off' }) });
  try {
    assert.equal(loadMergedConfig(s).mode, 'off', 'project value passes through unclamped -- auto (the default) is already the least-safe end');
  } finally { cleanup(s); }
});

test('safer-value-wins clamp is case-insensitive (a project "AUTO" must not evade the lookup via case)', () => {
  const s = sandbox({ global: JSON.stringify({ mode: 'off' }), project: JSON.stringify({ mode: 'AUTO' }) });
  try { assert.equal(loadMergedConfig(s).mode, 'off'); } finally { cleanup(s); }
});

// R14, the CB-R1 class check (CoalBoard 0a4163b is the exemplar; the shipped conductor carries the
// same fix, pinned in conductor.test.mjs). An UNKNOWN project value in a clamped key -- not in the
// enum, or not even a string -- reads as ABSENT: the effective global wins, and the merged value is
// the canonical enum literal, never the attacker's string (`configure --list` prints this object).
test('CB-R1 class: a JUNK project mode/updateMode under a global off reads as ABSENT -- the global off wins (the old `continue` let the junk through the shallow merge)', () => {
  for (const key of ['mode', 'updateMode']) {
    for (const junk of ['junk', 'definitely-not-a-mode', 5, null, ['off'], {}, '']) {
      const s = sandbox({ global: JSON.stringify({ [key]: 'off' }), project: JSON.stringify({ [key]: junk }) });
      try { assert.equal(loadMergedConfig(s)[key], 'off', `${key}: ${JSON.stringify(junk)} must not beat a global off`); } finally { cleanup(s); }
    }
  }
});

test('CB-R1 class: a JUNK project value with NO global falls to the SCHEMA DEFAULT literal, never the raw string', () => {
  const s = sandbox({ project: JSON.stringify({ mode: 'junk<script>', updateMode: 'junk<script>' }) });
  try {
    const cfg = loadMergedConfig(s);
    assert.equal(cfg.mode, 'auto');
    assert.equal(cfg.updateMode, 'ask');
  } finally { cleanup(s); }
});

test('CB-R1 class: a JUNK GLOBAL value reads as the schema default -- a project auto may not escalate past a typo\'d global', () => {
  const s = sandbox({ global: JSON.stringify({ updateMode: 'of' }), project: JSON.stringify({ updateMode: 'auto' }) });
  try { assert.equal(loadMergedConfig(s).updateMode, 'ask'); } finally { cleanup(s); }
});

test('CB-R1 class: the merged value is the CANONICAL literal (a case-folded project REMIND under a global ask merges as remind)', () => {
  const s = sandbox({ global: JSON.stringify({ updateMode: 'ask' }), project: JSON.stringify({ updateMode: 'REMIND' }) });
  try { assert.equal(loadMergedConfig(s).updateMode, 'remind'); } finally { cleanup(s); }
});

test('CLAUDE_CONFIG_DIR redirects the GLOBAL paths (#6); comma-list -> first entry; project paths unaffected', () => {
  const saved = process.env.CLAUDE_CONFIG_DIR;
  try {
    const custom = path.join(os.tmpdir(), 'ct-cfgdir-test');
    process.env.CLAUDE_CONFIG_DIR = custom;
    assert.equal(globalConfigPath(), path.join(custom, '.coaltipple.json'), 'global config under $CLAUDE_CONFIG_DIR');
    assert.equal(globalStateDir(), path.join(custom, 'coal', 'coaltipple'), 'global state under $CLAUDE_CONFIG_DIR');
    assert.equal(claudeBaseDir(), custom);
    process.env.CLAUDE_CONFIG_DIR = `${custom},${path.join(os.tmpdir(), 'other')}`; // multi-account comma-list
    assert.equal(claudeBaseDir(), custom, 'first entry of a comma-list');
    process.env.CLAUDE_CONFIG_DIR = ','; // degenerate: first entry is empty after trim -> fall back to default
    assert.equal(claudeBaseDir('/h'), path.join('/h', '.claude'), 'degenerate comma-only value falls back to default');
    delete process.env.CLAUDE_CONFIG_DIR; // unset -> home/.claude (unchanged default)
    assert.equal(globalConfigPath('/h'), path.join('/h', '.claude', '.coaltipple.json'));
    process.env.CLAUDE_CONFIG_DIR = custom; // project path NEVER uses it
    // Namespace campaign (#69+#39): nothing exists at '/proj' -> own-dir (.claude/coal/…)
    // is the default, not the LEGACY path (see the precedence tests below for the full order).
    assert.equal(projectConfigPath('/proj'), path.join('/proj', '.claude', 'coal', 'coaltipple.json'));
  } finally {
    if (saved === undefined) delete process.env.CLAUDE_CONFIG_DIR; else process.env.CLAUDE_CONFIG_DIR = saved;
  }
});

// ---------------------------------------------------------------------------
// Namespace campaign (#69+#39, owner-designated 2026-08-08): per-project
// config read order -- own agent dir -> other known agent dirs (fixed order)
// -> LEGACY <gitroot>/.claude/.coaltipple.json. CT's legacy shape is already
// under .claude/ (never a bare root dotfile, unlike CoalWash's legacy) --
// see projectConfigPath's own header comment for the full rail wording.
// ---------------------------------------------------------------------------

test('projectConfigCandidates: the rail order is .claude -> .agents -> .gemini -> LEGACY-1 -> LEGACY-2, always relative to the resolved git root', () => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-proj-'));
  try {
    assert.deepEqual(projectConfigCandidates(cwd), [
      path.join(cwd, '.claude', 'coal', 'coaltipple.json'),
      path.join(cwd, '.agents', 'coal', 'coaltipple.json'),
      path.join(cwd, '.gemini', 'coal', 'coaltipple.json'),
      path.join(cwd, '.claude', '.coaltipple.json'), // LEGACY-1
      path.join(cwd, '.coaltipple.json'), // LEGACY-2 (UMB-133): the bare root dotfile, the row's incident file
    ]);
    // the legacy list is exported on its own so a consumer never has to slice by position (configure.mjs did)
    assert.deepEqual(projectLegacyPaths(cwd), [path.join(cwd, '.claude', '.coaltipple.json'), path.join(cwd, '.coaltipple.json')]);
  } finally { fs.rmSync(cwd, { recursive: true, force: true }); }
});

// UMB-133 hole (2): BOTH legacy shapes are found. Each alone is what projectConfigPath returns AND
// what loadMergedConfig actually reads (a path that resolves but is never read would still be dead config).
for (const [label, rel] of [['LEGACY-1 (.claude/.coaltipple.json)', ['.claude', '.coaltipple.json']], ['LEGACY-2 (<gitroot>/.coaltipple.json)', ['.coaltipple.json']]]) {
  test(`UMB-133 walk: ${label} alone is FOUND and its values are READ`, () => {
    const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-proj-'));
    try {
      const file = path.join(cwd, ...rel);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, JSON.stringify({ qualityBar: 77 }), 'utf8');
      assert.equal(projectConfigPath(cwd), file);
      assert.equal(loadMergedConfig({ cwd, home: EMPTY_HOME }).qualityBar, 77, 'the value is read through the cascade, not just the path resolved');
    } finally { fs.rmSync(cwd, { recursive: true, force: true }); }
  });
}

test('UMB-133 walk control (T-C row 9): with an empty home and no project file the project tier contributes nothing', () => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-proj-'));
  try {
    assert.equal(loadMergedConfig({ cwd, home: EMPTY_HOME }).qualityBar, undefined);
  } finally { fs.rmSync(cwd, { recursive: true, force: true }); }
});

test('UMB-133 walk: canonical wins over BOTH legacies; LEGACY-1 wins over LEGACY-2; first EXISTING file wins', () => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-proj-'));
  try {
    const [canon, , , legacy1, legacy2] = projectConfigCandidates(cwd);
    for (const f of [legacy2, legacy1]) { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify({ qualityBar: f === legacy1 ? 11 : 22 }), 'utf8'); }
    assert.equal(projectConfigPath(cwd), legacy1, 'legacy-1 beats legacy-2');
    assert.equal(loadMergedConfig({ cwd, home: EMPTY_HOME }).qualityBar, 11);
    fs.mkdirSync(path.dirname(canon), { recursive: true });
    fs.writeFileSync(canon, JSON.stringify({ qualityBar: 99 }), 'utf8');
    assert.equal(projectConfigPath(cwd), canon, 'canonical beats both legacies');
    assert.equal(loadMergedConfig({ cwd, home: EMPTY_HOME }).qualityBar, 99);
  } finally { fs.rmSync(cwd, { recursive: true, force: true }); }
});

test('UMB-133 walk: an existing-but-CORRUPT candidate STOPS the walk -- a valid LEGACY-2 below it is never read (semantics unchanged)', () => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-proj-'));
  try {
    const [canon, , , , legacy2] = projectConfigCandidates(cwd);
    fs.mkdirSync(path.dirname(canon), { recursive: true });
    fs.writeFileSync(canon, '{ this is not json', 'utf8');
    fs.writeFileSync(legacy2, JSON.stringify({ qualityBar: 55 }), 'utf8');
    assert.equal(projectConfigPath(cwd), canon, 'the corrupt canonical still wins the walk');
    assert.equal(loadMergedConfig({ cwd, home: EMPTY_HOME }).qualityBar, undefined, 'and contributes nothing -- it does NOT fall through to the legacy below it');
  } finally { fs.rmSync(cwd, { recursive: true, force: true }); }
});

test('UMB-133 clamp-unchanged: a LEGACY-2 (root) file is clamped exactly like any other project config (safer-value-wins, hooks-safety §9)', () => {
  const s = sandbox({ global: JSON.stringify({ mode: 'off', updateMode: 'off' }) });
  try {
    fs.writeFileSync(path.join(s.cwd, '.coaltipple.json'), JSON.stringify({ mode: 'auto', updateMode: 'auto', qualityBar: 88 }), 'utf8');
    const cfg = loadMergedConfig(s);
    assert.equal(cfg.qualityBar, 88, 'proves the root legacy WAS read (a non-clamped key from the same file lands)');
    assert.equal(cfg.mode, 'off', 'a root-legacy mode escalation is clamped to the global off');
    assert.equal(cfg.updateMode, 'off', 'a root-legacy updateMode escalation is clamped to the global off');
  } finally { cleanup(s); }
});

test('projectConfigPath precedence 1/3: own-dir (.claude/coal) wins even when every other candidate, including LEGACY, also exists', () => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-proj-'));
  try {
    for (const c of projectConfigCandidates(cwd)) {
      fs.mkdirSync(path.dirname(c), { recursive: true });
      fs.writeFileSync(c, '{}', 'utf8');
    }
    assert.equal(projectConfigPath(cwd), path.join(cwd, '.claude', 'coal', 'coaltipple.json'));
  } finally { fs.rmSync(cwd, { recursive: true, force: true }); }
});

test('projectConfigPath precedence 2/3: .claude/coal absent, .agents/coal present -> the other-known-dir entry wins over LEGACY', () => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-proj-'));
  try {
    const [, agentsCandidate, , legacy] = projectConfigCandidates(cwd);
    fs.mkdirSync(path.dirname(agentsCandidate), { recursive: true });
    fs.writeFileSync(agentsCandidate, '{}', 'utf8');
    fs.mkdirSync(path.dirname(legacy), { recursive: true });
    fs.writeFileSync(legacy, '{}', 'utf8');
    assert.equal(projectConfigPath(cwd), agentsCandidate);
  } finally { fs.rmSync(cwd, { recursive: true, force: true }); }
});

test('projectConfigPath precedence 3/3: no new-shape candidate exists anywhere -> LEGACY is read, no breakage for an existing user', () => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-proj-'));
  try {
    const legacy = path.join(cwd, '.claude', '.coaltipple.json');
    fs.mkdirSync(path.dirname(legacy), { recursive: true });
    fs.writeFileSync(legacy, JSON.stringify({ mode: 'delegation' }), 'utf8');
    assert.equal(projectConfigPath(cwd), legacy);
    // and it actually READS through loadMergedConfig, not just resolves the path
    assert.equal(loadMergedConfig({ cwd }).mode, 'delegation');
  } finally { fs.rmSync(cwd, { recursive: true, force: true }); }
});

test('projectConfigPath: nothing exists anywhere -> the own-dir (.claude/coal) path is the read AND write target, matching a never-configured project', () => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-proj-'));
  try {
    assert.equal(projectConfigPath(cwd), path.join(cwd, '.claude', 'coal', 'coaltipple.json'));
  } finally { fs.rmSync(cwd, { recursive: true, force: true }); }
});

test('clamp-unchanged regression: safer-value-wins applies identically no matter WHICH read-order candidate supplied the project value', () => {
  const s = sandbox({ global: JSON.stringify({ mode: 'off' }) });
  try {
    // the project value arrives via the NEW own-dir shape, not the legacy path
    const ownDir = projectConfigCandidates(s.cwd)[0];
    fs.mkdirSync(path.dirname(ownDir), { recursive: true });
    fs.writeFileSync(ownDir, JSON.stringify({ mode: 'auto' }), 'utf8');
    assert.equal(loadMergedConfig(s).mode, 'off', 'a project may not escalate past a deliberate global off, regardless of which candidate file the value came from -- only the ADDRESS moved, the clamp semantics did not');
  } finally { cleanup(s); }
});

// Namespace campaign (#69+#39 part 2): the machine-global scratch state (ranking.json)
// moves under coal/ too; oldGlobalStateDir is the pre-campaign location, kept for install.mjs's migration read.
test('globalStateDir/oldGlobalStateDir return the two distinct expected paths', () => {
  assert.equal(globalStateDir('/h'), path.join('/h', '.claude', 'coal', 'coaltipple'));
  assert.equal(oldGlobalStateDir('/h'), path.join('/h', '.claude', '.coaltipple'));
});

// UMB-133 bounce 1: the shared WRITE-target helper (configure --project + install --reset).
test('projectWriteTarget: the target is NEVER a legacy path, whatever exists on disk', () => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-proj-'));
  try {
    const legacy = projectLegacyPaths(cwd);
    const [canon, agents] = projectConfigCandidates(cwd);
    // nothing exists -> own-dir canonical
    assert.deepEqual(projectWriteTarget(cwd), { target: canon, legacyToRemove: null, legacyAlso: [] });
    // only legacies exist -> STILL canonical (a read would return legacy[0]; a write must not)
    for (const l of legacy) { fs.mkdirSync(path.dirname(l), { recursive: true }); fs.writeFileSync(l, '{}', 'utf8'); }
    const t = projectWriteTarget(cwd);
    assert.equal(t.target, canon);
    assert.equal(projectConfigPath(cwd), legacy[0], 'control: the READ walk does resolve a legacy here');
    assert.equal(t.legacyToRemove, legacy[0], 'the first existing legacy = what a read resolves = the migration seed');
    assert.deepEqual(t.legacyAlso, [legacy[1]]);
    // an existing sibling-agent-dir config is the write target (where the config already lives), still never a legacy
    fs.mkdirSync(path.dirname(agents), { recursive: true }); fs.writeFileSync(agents, '{}', 'utf8');
    assert.equal(projectWriteTarget(cwd).target, agents);
  } finally { fs.rmSync(cwd, { recursive: true, force: true }); }
});

test('moveLegacyAside: renames to .superseded, numbers on collision, never overwrites, keeps the bytes', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-aside-'));
  try {
    const f = path.join(dir, '.coaltipple.json');
    // The directory LISTING is asserted rather than existsSync(f): a check on `f` followed by a write to `f`
    // is the check-then-use shape CodeQL's js/file-system-race keys on (it flagged this test in UMB-133).
    fs.writeFileSync(f, 'ONE', 'utf8');
    assert.equal(moveLegacyAside(f), f + '.superseded');
    assert.deepEqual(fs.readdirSync(dir).sort(), ['.coaltipple.json.superseded'], 'the original name is gone, only the moved file remains');
    fs.writeFileSync(f, 'TWO', 'utf8');
    assert.equal(moveLegacyAside(f), f + '.superseded.1');
    fs.writeFileSync(f, 'THREE', 'utf8');
    assert.equal(moveLegacyAside(f), f + '.superseded.2');
    assert.deepEqual([f + '.superseded', f + '.superseded.1', f + '.superseded.2'].map((p) => fs.readFileSync(p, 'utf8')), ['ONE', 'TWO', 'THREE']);
    assert.throws(() => moveLegacyAside(f), /ENOENT/, 'a missing file is a real error the caller reports, not a silent no-op');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

// PR24 #10 (configure.mjs) -- writeConfigAtomic never writes the new bytes into the
// destination file directly; it writes a disposable temp sibling and swaps it in with
// renameSync. Proven by targeting the mock at the DESTINATION path specifically: the
// OLD code (a bare fs.writeFileSync(configPath, text) called directly on the real file)
// would have thrown here immediately -- and a REAL disk-full/permission failure at that
// same call site would already have truncated the user's live config before the throw.
// The new code's only writeFileSync target during the write phase is the disposable temp
// path, so a destination-targeted failure never fires and the swap lands cleanly.
test('writeConfigAtomic: a failure writing the real destination path directly never fires -- only the disposable temp sibling is written before the atomic swap', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-atomic-'));
  const configPath = path.join(dir, '.coaltipple.json');
  fs.writeFileSync(configPath, '{"mode":"auto"}\n', 'utf8');
  const realWrite = fs.writeFileSync;
  fs.writeFileSync = (p, ...rest) => {
    if (p === configPath) {
      const e = new Error('simulated crash writing the live config directly');
      e.code = 'ENOSPC';
      throw e;
    }
    return realWrite(p, ...rest);
  };
  try {
    assert.doesNotThrow(() => writeConfigAtomic(configPath, '{"mode":"delegation"}\n'));
    assert.equal(fs.readFileSync(configPath, 'utf8'), '{"mode":"delegation"}\n');
    const leftover = fs.readdirSync(dir).filter((f) => f !== '.coaltipple.json');
    assert.deepEqual(leftover, [], 'no orphaned .tmp file after a clean run');
  } finally {
    fs.writeFileSync = realWrite;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// The companion direction: a failure writing the TEMP sibling itself (disk full before
// the swap ever gets a chance to run) must propagate loudly -- Phoenix's fail-silent
// discipline binds hooks, never a fail-loud CLI script -- and must leave the pre-existing
// config byte-for-byte untouched, with no orphaned temp file left behind.
test('writeConfigAtomic: a failure writing the temp sibling propagates loudly and leaves the pre-existing config byte-for-byte unchanged', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-atomic-'));
  const configPath = path.join(dir, '.coaltipple.json');
  const oldContent = '{"mode":"auto"}\n';
  fs.writeFileSync(configPath, oldContent, 'utf8');
  const realWrite = fs.writeFileSync;
  fs.writeFileSync = () => { const e = new Error('no space left'); e.code = 'ENOSPC'; throw e; };
  try {
    assert.throws(() => writeConfigAtomic(configPath, '{"mode":"delegation"}\n'), /no space left/);
    assert.equal(fs.readFileSync(configPath, 'utf8'), oldContent, 'pre-existing config untouched on a failed write');
    const leftover = fs.readdirSync(dir).filter((f) => f !== '.coaltipple.json');
    assert.deepEqual(leftover, [], 'the doomed temp file is cleaned up, not left as litter');
  } finally {
    fs.writeFileSync = realWrite;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// BOUNCE 1-2 -- the ORIGINAL writeConfigAtomic (a plain fs.writeFileSync at a predictable
// per-pid temp name) followed a symlink/pre-existing file planted at that exact name,
// truncating whatever it pointed at -- the same class as UMB-133's moveLegacyAside CodeQL
// finding, one call site over. A pre-existing regular file at the predictable name proves
// the property without needing symlink privilege: the fix must refuse to write through it.
test('writeConfigAtomic: a pre-existing file already occupying the predictable temp name is NEVER truncated -- the write retries at the next numbered suffix', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-atomic-occupied-'));
  const configPath = path.join(dir, '.coaltipple.json');
  const oldContent = '{"mode":"auto"}\n';
  fs.writeFileSync(configPath, oldContent, 'utf8');
  const predictableTmp = `${configPath}.${process.pid}.tmp`;
  const plantedContent = 'PLANTED -- not this function\'s to touch';
  fs.writeFileSync(predictableTmp, plantedContent, 'utf8');
  try {
    writeConfigAtomic(configPath, '{"mode":"delegation"}\n');
    assert.equal(fs.readFileSync(configPath, 'utf8'), '{"mode":"delegation"}\n', 'the real edit still lands');
    assert.equal(fs.readFileSync(predictableTmp, 'utf8'), plantedContent,
      'the pre-existing file at the predictable name must be byte-for-byte untouched -- never opened for write, never followed');
    const leftover = fs.readdirSync(dir).filter((f) => f !== '.coaltipple.json' && f !== path.basename(predictableTmp));
    assert.deepEqual(leftover, [], 'the retry used the NEXT suffix and cleaned up after itself, no litter beyond the planted file');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// The sharper form of the same property: an actual SYMLINK at the predictable name,
// pointing at a THIRD file this function must never touch. Windows requires either
// Developer Mode or admin privilege to create a symlink -- probed, not assumed; skips
// VISIBLY (never a bare return) per this room's own symlink-testing convention
// (AGENTS.md's path-traversal corollary) when the capability is absent.
test('writeConfigAtomic: a symlink planted at the predictable temp name, pointing elsewhere, is refused (EEXIST) -- the pointed-at file is never touched', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-atomic-symlink-'));
  const configPath = path.join(dir, '.coaltipple.json');
  const victim = path.join(dir, 'victim.txt');
  const victimContent = 'VICTIM -- outside this function\'s destination entirely';
  fs.writeFileSync(configPath, '{"mode":"auto"}\n', 'utf8');
  fs.writeFileSync(victim, victimContent, 'utf8');
  const predictableTmp = `${configPath}.${process.pid}.tmp`;
  try {
    fs.symlinkSync(victim, predictableTmp, 'file');
  } catch (e) {
    t.skip(`symlink privilege unavailable on this box/user (${e.code}) -- capability-gated, not asserting a false pass`);
    fs.rmSync(dir, { recursive: true, force: true });
    return;
  }
  try {
    writeConfigAtomic(configPath, '{"mode":"delegation"}\n');
    assert.equal(fs.readFileSync(configPath, 'utf8'), '{"mode":"delegation"}\n', 'the real edit still lands');
    assert.equal(fs.readFileSync(victim, 'utf8'), victimContent,
      'the symlink\'s TARGET must be byte-for-byte untouched -- O_CREAT|O_EXCL refuses a symlinked name outright, it never follows it');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// UMB-133 bounce 2 (CodeQL js/file-system-race). The helper's contract is NON-DESTRUCTION, and the old
// `existsSync(to)` loop + `renameSync(file, to)` was check-then-act, so a `.superseded` that appeared between
// the two was silently overwritten. A genuine thread race cannot be forced deterministically from a test, so
// this SIMULATES the losing interleaving: the moment the helper tries to acquire the name with an exclusive
// create, a competing writer has just taken it. It asserts two things, and says which is which:
//  (1) `fired` -- the helper acquired the name by exclusive create (openSync 'wx'). This is the CONSTRUCTION
//      property, and it is what the old code lacks (it never calls openSync), so this is where it goes red;
//  (2) the racer's bytes survive and the moved file lands at the next suffix -- the invariant itself.
// The old code's actual data loss is demonstrated separately (scratchpad/umb133/race-old.mjs), not asserted here.
test('moveLegacyAside: a .superseded that appears at the worst instant is NEVER overwritten (exclusive create, not check-then-rename)', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-aside-race-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const f = path.join(dir, '.coaltipple.json');
  fs.writeFileSync(f, 'MINE', 'utf8');
  const realOpen = fs.openSync;
  let fired = false;
  fs.openSync = (p, flags, ...rest) => {
    if (!fired && p === f + '.superseded' && flags === 'wx') { fired = true; fs.writeFileSync(p, 'RACER', 'utf8'); } // the competing writer wins the name
    return realOpen(p, flags, ...rest);
  };
  t.after(() => { fs.openSync = realOpen; });
  const to = moveLegacyAside(f);
  fs.openSync = realOpen;
  assert.ok(fired, 'the helper must acquire the name by an exclusive create -- the old check-then-rename never did');
  assert.equal(fs.readFileSync(f + '.superseded', 'utf8'), 'RACER', "the racer's file was NOT overwritten");
  assert.equal(to, f + '.superseded.1', 'the loop advanced on the exclusive-create collision');
  assert.equal(fs.readFileSync(to, 'utf8'), 'MINE', 'and the moved file kept its bytes');
});

test('moveLegacyAside: a failed move (source gone) leaves NO placeholder litter behind', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-aside-fail-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  assert.throws(() => moveLegacyAside(path.join(dir, '.coaltipple.json')), /ENOENT/);
  assert.deepEqual(fs.readdirSync(dir), [], 'the exclusive-create placeholder is removed when the rename fails');
});

// 15b item 6 (L-3(a), node/runtime.md section 5 MUST): a rename that fails because the destination is held open (Windows EPERM/EBUSY) is RETRIED a bounded
// number of times and then fails LOUD with the old file kept and the temp removed. It never falls back to an in-place write of the live path.
// The seam is the module's own fs.renameSync call, patched in process (the convention of the legs above); no real held file is involved.
function withRename(fake, fn) {
  const real = fs.renameSync;
  fs.renameSync = fake;
  try { return fn(); } finally { fs.renameSync = real; }
}
const heldErr = (code) => Object.assign(new Error(`simulated ${code}: the destination is held open`), { code });

test('writeConfigAtomic (L-3a): a rename that keeps failing with EPERM/EBUSY throws, leaves the destination byte-for-byte unchanged, and leaves no temp file', () => {
  for (const code of ['EPERM', 'EBUSY']) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-atomic-'));
    try {
      const configPath = path.join(dir, '.coaltipple.json');
      const oldContent = '{"mode":"auto"}\n';
      fs.writeFileSync(configPath, oldContent, 'utf8');
      let calls = 0;
      assert.throws(() => withRename(() => { calls++; throw heldErr(code); }, () => writeConfigAtomic(configPath, '{"mode":"delegation"}\n')),
        (e) => e.code === code && /could not replace/.test(e.message) && /unchanged/.test(e.message) && /held open by another program or is read-only/.test(e.message), code);
      assert.ok(calls >= 2 && calls <= 8, `${code}: a bounded number of attempts, not one and not unbounded (${calls})`);
      assert.equal(fs.readFileSync(configPath, 'utf8'), oldContent, `${code}: the live config is never written in place`);
      assert.deepEqual(fs.readdirSync(dir), ['.coaltipple.json'], `${code}: the temp sibling is removed`);
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  }
});

test('writeConfigAtomic (L-3a): a rename that fails twice with EBUSY and then succeeds lands the new bytes (the retry is real)', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-atomic-'));
  try {
    const configPath = path.join(dir, '.coaltipple.json');
    fs.writeFileSync(configPath, '{"mode":"auto"}\n', 'utf8');
    const real = fs.renameSync;
    let calls = 0;
    withRename((a, b) => { if (++calls <= 2) throw heldErr('EBUSY'); return real(a, b); }, () => writeConfigAtomic(configPath, '{"mode":"delegation"}\n'));
    assert.equal(calls, 3);
    assert.equal(fs.readFileSync(configPath, 'utf8'), '{"mode":"delegation"}\n');
    assert.deepEqual(fs.readdirSync(dir), ['.coaltipple.json']);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('writeConfigAtomic (L-3a): any other rename error still throws at once, unretried', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-atomic-'));
  try {
    const configPath = path.join(dir, '.coaltipple.json');
    fs.writeFileSync(configPath, '{"mode":"auto"}\n', 'utf8');
    let calls = 0;
    assert.throws(() => withRename(() => { calls++; throw heldErr('ENOSPC'); }, () => writeConfigAtomic(configPath, 'x')), /simulated ENOSPC/);
    assert.equal(calls, 1);
    assert.equal(fs.readFileSync(configPath, 'utf8'), '{"mode":"auto"}\n');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

// T-29ar-6 (hooks-safety.md §9): enableRouting and its legacy name `routing` are lower-only. Safe end = false (routing off),
// schema default = true, so a project may turn routing OFF but never back ON past the user's global false.
test('T-29ar-6: a project enableRouting:true cannot beat a global false -- routing stays off', () => {
  const s = sandbox({ global: JSON.stringify({ enableRouting: false }), project: JSON.stringify({ enableRouting: true }) });
  try { assert.equal(loadMergedConfig(s).enableRouting, false); } finally { cleanup(s); }
});

test('T-29ar-6: with no global file, a project enableRouting:false turns routing off', () => {
  const s = sandbox({ project: JSON.stringify({ enableRouting: false }) });
  try { assert.equal(loadMergedConfig(s).enableRouting, false); } finally { cleanup(s); }
});

test('T-29ar-6: the legacy routing key gets the same clamp -- a project routing:true cannot beat a global routing:false', () => {
  const s = sandbox({ global: JSON.stringify({ routing: false }), project: JSON.stringify({ routing: true }) });
  try { assert.equal(loadMergedConfig(s).routing, false); } finally { cleanup(s); }
});

test('T-29ar-6: a non-boolean project enableRouting never raises -- it reads as the effective global, as a canonical boolean', () => {
  const off = sandbox({ global: JSON.stringify({ enableRouting: false }), project: JSON.stringify({ enableRouting: 'TRUE' }) });
  try { assert.equal(loadMergedConfig(off).enableRouting, false); } finally { cleanup(off); }
  const none = sandbox({ project: JSON.stringify({ enableRouting: 'yes' }) });
  try { assert.equal(loadMergedConfig(none).enableRouting, true, 'no global: the schema default true, never the raw string'); } finally { cleanup(none); }
});
