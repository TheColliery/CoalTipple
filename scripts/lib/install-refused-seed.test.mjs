// 46a (T-45a3-2): an install that is refused seeds nothing. It used to exit 1, say it changed nothing, and then still write the shared ranking, the
// settings and the conductor copy, because the refusal returned from installSkillLocked and withTargetLock answered 'ok'.
// Spawn tests of the real scripts/install.mjs. Two rows force a path no input reaches (five taken work-folder names, a target whose real path does not
// resolve) with a --require preload written into the test's own folder; shipped code has no seam for them. The `all` loop has no row: no agent is
// auto-detected today (targets.mjs: the only actuating agent, claude, is excluded from `all`), so its install body cannot run.
// Zero-dep (node:test + built-ins); each temp folder's cleanup is registered the line after it is made. Assertions are on files and exit codes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { sandboxEnv } from './test-env.mjs';
import { gitEnv } from './git-env.mjs';

const INSTALL = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'install.mjs');
const { preloadOptions, withOptions } = createRequire(import.meta.url)('./owner-stand-in.cjs');
const TRUNCATED = '{"stateSchema":1,"targets":{ TRUNCATED';
const OTHER = '// a conductor copy of other bytes\n';

function sandbox(t) {
  const root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ct-refseed-')));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const home = path.join(root, 'home');
  const proj = path.join(root, 'project');
  const dest = path.join(proj, '.agentx', 'skills');
  for (const d of [home, path.join(proj, '.git'), dest]) fs.mkdirSync(d, { recursive: true });
  const state = path.join(home, '.claude', 'coal', 'coaltipple');
  return {
    root, home, proj, dest,
    record: path.join(state, 'install-record.json'),
    locks: path.join(state, 'locks'),
    ranking: path.join(state, 'ranking.json'),
    globalConfig: path.join(home, '.claude', '.coaltipple.json'),
    settings: path.join(proj, '.claude', 'coal', 'coaltipple.json'),
    conductor: path.join(proj, '.claude', '.coaltipple', 'hooks', 'coaltipple-conductor.js'),
  };
}
// Outside the made-up home a .git above the start folder counts only when the runner owns it, and Windows reports no owner: the cells that seed at that root stand one in.
const ownedEnv = (sb) => ({ NODE_OPTIONS: withOptions(process.env, preloadOptions(sb.root)).NODE_OPTIONS });
const put = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); };

function run(sb, args, { preload, env = {} } = {}) {
  const base = gitEnv(sb.root);
  const clean = sandboxEnv(sb.home, env);
  for (const k of Object.keys(clean)) if (/^GIT_/i.test(k)) delete clean[k];
  clean.GIT_CEILING_DIRECTORIES = base.GIT_CEILING_DIRECTORIES;
  const pre = [];
  if (preload) { const f = path.join(sb.root, 'preload.cjs'); fs.writeFileSync(f, preload); pre.push('--require', f); }
  return spawnSync(process.execPath, ['--max-old-space-size=512', ...pre, INSTALL, ...args], { cwd: sb.proj, env: clean, encoding: 'utf8', timeout: 60000, killSignal: 'SIGKILL' });
}

function assertNothingSeeded(sb, r) {
  const out = `${r.stdout}${r.stderr}`;
  assert.equal(r.status, 1, `exit 1: ${out}`);
  const written = [sb.ranking, sb.globalConfig, sb.settings, sb.conductor].filter((f) => fs.existsSync(f));
  assert.deepEqual(written, [], `a refused install writes no seed: ${out}`);
}

test('a truncated install record refuses a PATH install and seeds nothing', (t) => {
  const sb = sandbox(t);
  put(sb.record, TRUNCATED);
  const r = run(sb, [sb.dest]);
  assert.match(r.stderr, /\[refused\]/);
  assertNothingSeeded(sb, r);
  assert.equal(fs.existsSync(path.join(sb.dest, 'coaltipple')), false);
});

test('a refused install leaves an existing conductor copy byte for byte', (t) => {
  const sb = sandbox(t);
  put(sb.record, TRUNCATED);
  put(sb.conductor, OTHER);
  const r = run(sb, [sb.dest]);
  assert.equal(r.status, 1, `${r.stdout}${r.stderr}`);
  assert.ok(fs.readFileSync(sb.conductor, 'utf8') === OTHER, 'the conductor copy was rewritten');
  assert.equal(fs.existsSync(sb.settings), false);
  assert.equal(fs.existsSync(sb.ranking), false);
});

test('a held record.lock refuses the install and seeds nothing', (t) => {
  const sb = sandbox(t);
  put(path.join(sb.locks, 'record.lock'), JSON.stringify({ pid: process.pid, host: os.hostname(), token: 'foreign0123456789', startedAt: new Date().toISOString() }) + '\n');
  const r = run(sb, [sb.dest]);
  assert.match(r.stderr, /\[busy\].*record lock/);
  assertNothingSeeded(sb, r);
});

test('a refused GLOBAL install (claude) seeds nothing', (t) => {
  const sb = sandbox(t);
  put(sb.record, TRUNCATED);
  const r = run(sb, ['claude']);
  assert.match(r.stderr, /\[refused\]/);
  assertNothingSeeded(sb, r);
});

test('five taken work-folder names install nothing and seed nothing', (t) => {
  const sb = sandbox(t);
  const preload = `const fs = require('node:fs'); const real = fs.mkdirSync;
fs.mkdirSync = (p, ...a) => { if (/\\.coaltipple-install-[0-9a-f]{16}$/.test(String(p))) { throw Object.assign(new Error('taken'), { code: 'EEXIST' }); } return real(p, ...a); };
`;
  const r = run(sb, [sb.dest], { preload });
  assert.match(r.stderr, /five names were all taken/);
  assertNothingSeeded(sb, r);
});

test('a refusal on the unlocked path (the target real path does not resolve once) seeds nothing', (t) => {
  const sb = sandbox(t);
  put(sb.record, TRUNCATED);
  // armed by installSkill's own mkdirSync(dest), so the next realpathSync.native(dest), the one in withTargetLock, throws
  const preload = `const fs = require('node:fs'); const mk = fs.mkdirSync; const rp = fs.realpathSync.native; let armed = false;
fs.mkdirSync = (p, ...a) => { const out = mk(p, ...a); if (String(p) === process.env.CT_TEST_DEST) armed = true; return out; };
fs.realpathSync.native = (p, ...a) => { if (armed && String(p) === process.env.CT_TEST_DEST) { armed = false; process.stderr.write('preload: fired\\n'); throw Object.assign(new Error('gone'), { code: 'ENOENT' }); } return rp(p, ...a); };
`;
  const r = run(sb, [sb.dest], { preload, env: { CT_TEST_DEST: sb.dest } });
  assert.match(r.stderr, /preload: fired/);
  assertNothingSeeded(sb, r);
});

test('a folder kept beside an UNREADABLE record names that record as the cause, once, on install and uninstall (47a: T-46a-1)', (t) => {
  const sb = sandbox(t);
  put(path.join(sb.dest, 'coaltipple', 'mine.txt'), 'my own file\n');
  put(sb.record, TRUNCATED);
  for (const args of [[sb.dest], ['--uninstall', sb.dest]]) {
    const r = run(sb, args, { env: ownedEnv(sb) });
    assert.equal(r.status, 1, `${r.stdout}${r.stderr}`);
    assert.match(r.stderr, /\[kept\]/);
    assert.ok(r.stderr.includes(sb.record), `the record path is named: ${r.stderr}`);
    assert.equal(r.stderr.split('cannot read it').length - 1, 1, `the cause is said once: ${r.stderr}`);
    assert.match(r.stderr, /Move that file aside/);
    assert.ok(!r.stderr.includes('does not name'), `nobody read the record: ${r.stderr}`);
  }
  for (const f of [sb.ranking, sb.settings, sb.conductor]) assert.equal(fs.existsSync(f), true, `${path.basename(f)} is seeded on the keep path`);
});

test('a READABLE record that does not name a kept folder keeps its words (47a)', (t) => {
  const sb = sandbox(t);
  assert.equal(run(sb, [path.join(sb.proj, 'other', 'skills')]).status, 0);
  put(path.join(sb.dest, 'coaltipple', 'mine.txt'), 'my own file\n');
  const r = run(sb, [sb.dest]);
  assert.equal(r.status, 1, `${r.stdout}${r.stderr}`);
  assert.match(r.stderr, /because the record does not name it, and its contents are not the shipped files\./);
});

test('KEEP path: a folder CoalTipple cannot prove it wrote is kept, exits 1, and the run STILL SEEDS (by design)', (t) => {
  const sb = sandbox(t);
  const mine = path.join(sb.dest, 'coaltipple', 'mine.txt');
  put(mine, 'my own file\n');
  const r = run(sb, [sb.dest], { env: ownedEnv(sb) });
  assert.equal(r.status, 1, `${r.stdout}${r.stderr}`);
  assert.match(r.stderr, /\[kept\]/);
  assert.equal(fs.readFileSync(mine, 'utf8'), 'my own file\n');
  for (const f of [sb.ranking, sb.settings, sb.conductor]) assert.equal(fs.existsSync(f), true, `${path.basename(f)} is seeded on the keep path`);
});
