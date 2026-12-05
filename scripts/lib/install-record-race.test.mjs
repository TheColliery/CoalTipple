// 36a (U-B1, the review's MEDIUM #10 and its `pending` sibling): two installer runs on DIFFERENT targets share one install record
// (`~/.claude/coal/coaltipple/install-record.json`) and no lock, and each used to save the copy it loaded at the start of its run, so the run that saved
// last dropped the other's `targets` entry or `pending` work folder. The witness: REAL installer children, paused at named points through the test-only seam
// (COALTIPPLE_INSTALL_TEST_PAUSE=<point>:<folder>, scripts/install.mjs), with every other run completing in between.
//   R1  targets  : A (T1) paused before-swap; B (T2) runs whole; A released. The record must name BOTH targets.
//   R2  pending  : B (T2) paused after-load (record loaded, nothing saved yet); A (T1) paused before-swap (its work folder is in `pending`); B released and
//                  saves. A's work folder must still be in `pending`, and A must finish clean.
//   R3  uninstall: uninstall of T1 paused at record-write; a fresh install of T3 completes; uninstall released. T3 must stay and T1 must be gone.
//   R4  rounds   : unpaused concurrent installs on two targets, several rounds: both are always recorded (the race with no seam, the case a missing lock loses).
// Zero-dep (node:test + built-ins); every child carries a heap cap and a timeout that kills it; every temp folder's cleanup is registered the line after it is made.
// The word checks avoid the printed home path (CW-095 WORDS way-in): they assert exit codes and record contents, never `doesNotMatch` over output.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sandboxEnv } from './test-env.mjs';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const INSTALL = path.join(REPO, 'scripts', 'install.mjs');
const ARGS = ['--max-old-space-size=512', INSTALL];
const ROUNDS = Math.max(1, Number.parseInt(process.env.CT_RACE_ROUNDS ?? '10', 10) || 10);

function sandbox(t) {
  const root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ct-recrace-')));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const home = path.join(root, 'home');
  const cwd = path.join(root, 'project');
  for (const d of [home, path.join(cwd, '.git')]) fs.mkdirSync(d, { recursive: true });
  const pauseDir = (name) => { const d = path.join(root, `pauses-${name}`); fs.mkdirSync(d, { recursive: true }); return d; };
  const target = (name) => { const d = path.join(root, name); fs.mkdirSync(d, { recursive: true }); return fs.realpathSync.native(d); };
  return { root, home, cwd, pauseDir, target };
}
const recordPath = (sb) => path.join(sb.home, '.claude', 'coal', 'coaltipple', 'install-record.json');
const readRecord = (sb) => JSON.parse(fs.readFileSync(recordPath(sb), 'utf8'));
const runOnce = (sb, ...a) => spawnSync(process.execPath, [...ARGS, ...a], { cwd: sb.cwd, env: sandboxEnv(sb.home), encoding: 'utf8', timeout: 60000, killSignal: 'SIGKILL' });
// A child paused at `point` (folder `dir`): { done } resolves { code, out, err } when it exits.
function startPaused(sb, point, dir, ...a) {
  const child = spawn(process.execPath, [...ARGS, ...a], {
    cwd: sb.cwd, env: sandboxEnv(sb.home, { COALTIPPLE_INSTALL_TEST_PAUSE: `${point}:${dir}` }), timeout: 90000, killSignal: 'SIGKILL',
  });
  let out = '';
  let err = '';
  child.stdout.on('data', (d) => { out += d; });
  child.stderr.on('data', (d) => { err += d; });
  const done = new Promise((resolve) => child.on('close', (code) => resolve({ code, out, err })));
  return { done };
}
async function untilReached(dir, point, done) {
  const marker = path.join(dir, `${point}.reached`);
  for (let i = 0; i < 1500; i++) { // 30 s
    if (fs.existsSync(marker)) return;
    const first = await Promise.race([done.then(() => 'exited'), new Promise((r) => setTimeout(() => r('tick'), 20))]);
    assert.notEqual(first, 'exited', `the child exited before it reached ${point}`);
  }
  assert.fail(`the child did not reach ${point} within 30 s`);
}
const release = (dir, point) => fs.writeFileSync(path.join(dir, `${point}.go`), '');
const targetKeys = (rec) => Object.keys(rec.targets).sort();
const pendingOf = (rec) => (Array.isArray(rec.pending) ? rec.pending : []);

test('R1. an install that saves last does not drop the other target\'s entry: the record names both targets', async (t) => {
  const sb = sandbox(t);
  const t1 = sb.target('skills-1');
  const t2 = sb.target('skills-2');
  const pa = sb.pauseDir('a');
  const a = startPaused(sb, 'before-swap', pa, t1);
  await untilReached(pa, 'before-swap', a.done);
  const b = runOnce(sb, t2);
  assert.equal(b.status, 0, `B exits 0: ${b.stdout}${b.stderr}`);
  release(pa, 'before-swap');
  const r = await a.done;
  assert.equal(r.code, 0, `A exits 0: ${r.out}${r.err}`);
  const rec = readRecord(sb);
  assert.deepEqual(targetKeys(rec), [t1, t2].sort(), 'the record holds both realpath keys');
  assert.deepEqual(pendingOf(rec), [], 'no work folder is left recorded');
});

test('R2. an install that saves from an earlier read does not drop the other run\'s recorded work folder', async (t) => {
  const sb = sandbox(t);
  const t1 = sb.target('skills-1');
  const t2 = sb.target('skills-2');
  const pa = sb.pauseDir('a');
  const pb = sb.pauseDir('b');
  const b = startPaused(sb, 'after-load', pb, t2);
  await untilReached(pb, 'after-load', b.done); // B has loaded the record (empty) and saved nothing
  const a = startPaused(sb, 'before-swap', pa, t1);
  await untilReached(pa, 'before-swap', a.done); // A has saved its work folder into `pending`
  const aWork = pendingOf(readRecord(sb)).filter((p) => path.dirname(p) === t1);
  assert.equal(aWork.length, 1, 'A\'s work folder is recorded while A is paused');
  release(pb, 'after-load');
  const rb = await b.done;
  assert.equal(rb.code, 0, `B exits 0: ${rb.out}${rb.err}`);
  assert.deepEqual(pendingOf(readRecord(sb)).filter((p) => path.dirname(p) === t1), aWork, 'A\'s work folder is still recorded after B saved');
  assert.ok(fs.existsSync(aWork[0]), 'A\'s work folder is still on disk, paused');
  release(pa, 'before-swap');
  const ra = await a.done;
  assert.equal(ra.code, 0, `A exits 0: ${ra.out}${ra.err}`);
  const rec = readRecord(sb);
  assert.deepEqual(targetKeys(rec), [t1, t2].sort(), 'both targets are recorded');
  assert.deepEqual(pendingOf(rec), [], 'both runs dropped their own entry, nothing else');
});

test('R3. an uninstall that saves from an earlier read does not drop a target installed meanwhile', async (t) => {
  const sb = sandbox(t);
  const t1 = sb.target('skills-1');
  const t2 = sb.target('skills-2');
  const t3 = sb.target('skills-3');
  assert.equal(runOnce(sb, t1).status, 0);
  assert.equal(runOnce(sb, t2).status, 0);
  assert.deepEqual(targetKeys(readRecord(sb)), [t1, t2].sort());
  const pa = sb.pauseDir('a');
  const u = startPaused(sb, 'record-write', pa, '--uninstall', t1);
  await untilReached(pa, 'record-write', u.done);
  const i3 = runOnce(sb, t3);
  assert.equal(i3.status, 0, `the install of T3 exits 0: ${i3.stdout}${i3.stderr}`);
  release(pa, 'record-write');
  const ru = await u.done;
  assert.equal(ru.code, 0, `the uninstall exits 0: ${ru.out}${ru.err}`);
  assert.deepEqual(targetKeys(readRecord(sb)), [t2, t3].sort(), 'T1 is gone, T2 stays, T3 (installed during the pause) stays');
  assert.ok(!fs.existsSync(path.join(t1, 'coaltipple')), 'the uninstalled folder is gone');
});

test(`R4. unpaused concurrent installs on two targets are both recorded, ${ROUNDS} rounds`, async (t) => {
  const lost = [];
  for (let i = 0; i < ROUNDS; i++) {
    const sb = sandbox(t);
    // each target under its own project folder: a PATH target seeds its project files at its parent, and two runs seeding ONE parent race on the conductor copy (a different record, not this unit's)
    const t1 = sb.target('p1/skills');
    const t2 = sb.target('p2/skills');
    const a = startPaused(sb, 'no-such-point', sb.pauseDir('x'), t1);
    const b = startPaused(sb, 'no-such-point', sb.pauseDir('y'), t2);
    const [ra, rb] = await Promise.all([a.done, b.done]);
    assert.equal(ra.code, 0, `A exits 0: ${ra.out}${ra.err}`);
    assert.equal(rb.code, 0, `B exits 0: ${rb.out}${rb.err}`);
    const rec = readRecord(sb);
    if (JSON.stringify(targetKeys(rec)) !== JSON.stringify([t1, t2].sort()) || pendingOf(rec).length !== 0) lost.push(i + 1);
  }
  assert.deepEqual(lost, [], 'rounds where a target or a pending entry was lost');
});

// 36m (F-1 and F-2 of the INSPECT): when the FIRST record write of an install (the pending save) cannot take `record.lock`, the install is REFUSED before the swap:
// the target is as it was, no work folder, the record unchanged, exit 1, and the message says which kind it was. The old code swapped the new copy in with no record
// entry, and the next uninstall then refused its own install. Each leg first installs T0 so a record exists to compare.
const recordLockDir = (sb) => path.join(sb.home, '.claude', 'coal', 'coaltipple', 'locks');
function refusedInstallState(sb, t1) {
  return { dirents: fs.readdirSync(t1), record: fs.readFileSync(recordPath(sb), 'utf8') };
}

test('R5. a live-looking record.lock refuses the install before the swap, says it is held, and changes nothing', (t) => {
  const sb = sandbox(t);
  const t0 = sb.target('p0/skills');
  const t1 = sb.target('p1/skills');
  assert.equal(runOnce(sb, t0).status, 0);
  const before = fs.readFileSync(recordPath(sb), 'utf8');
  const lock = path.join(recordLockDir(sb), 'record.lock');
  fs.writeFileSync(lock, JSON.stringify({ pid: process.pid, host: os.hostname(), token: 'foreign0123456789', startedAt: new Date().toISOString() }) + '\n', 'utf8');
  const r = runOnce(sb, t1);
  assert.equal(r.status, 1, `exit 1: ${r.stdout}${r.stderr}`);
  assert.deepEqual(refusedInstallState(sb, t1).dirents, [], 'the target is as it was: no coaltipple folder and no work folder');
  assert.equal(fs.readFileSync(recordPath(sb), 'utf8'), before, 'the record is byte for byte what it was');
  assert.equal(fs.existsSync(lock), true, 'the foreign lock was not removed');
  assert.match(r.stderr, /\[busy\].*record lock/, 'the message says the record lock is held by another run');
  assert.ok(r.stderr.includes(lock), 'the message names the lock file to delete');
});

test('R6. a lock folder that cannot be used refuses the install before the swap, says so, and changes nothing', (t) => {
  const sb = sandbox(t);
  const t0 = sb.target('p0/skills');
  const t1 = sb.target('p1/skills');
  assert.equal(runOnce(sb, t0).status, 0);
  const before = fs.readFileSync(recordPath(sb), 'utf8');
  const dir = recordLockDir(sb);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.writeFileSync(dir, 'a file where the lock folder belongs\n', 'utf8');
  const r = runOnce(sb, t1);
  assert.equal(r.status, 1, `exit 1: ${r.stdout}${r.stderr}`);
  assert.deepEqual(refusedInstallState(sb, t1).dirents, [], 'the target is as it was: no coaltipple folder and no work folder');
  assert.equal(fs.readFileSync(recordPath(sb), 'utf8'), before, 'the record is byte for byte what it was');
  assert.match(r.stderr, /\[refused\].*cannot be used/, 'the message says the lock folder cannot be used');
  assert.ok(r.stderr.includes(dir), 'the message names the lock folder');
  assert.doesNotMatch(r.stderr, /\[busy\].*record lock/, 'it is not reported as a held lock');
});
