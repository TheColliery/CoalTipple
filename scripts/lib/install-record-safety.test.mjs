// 44b (the installer unit, reviewer 44b-rv-b1): the install record and its locks fail SAFE, never open.
//   S1  unusable is not missing (T-36m-1): a record that exists and cannot be used (truncated, empty) is never replaced by a fresh one; an install refuses before the swap
//   S2  no unlocked run (T-36m-2, F-4): a target lock that cannot be taken refuses an UNINSTALL too, and the folder stays
//   S3  folderHashes opens like openChecked (the open LOW at install-record.mjs:72): a handle that is not a regular file makes the folder unprovable, and where the
//       platform has O_NONBLOCK the open carries it; a FIFO leg skips visibly where mkfifo cannot run
//   S4  the shipped hashes and the copy skip DIST_SKIP from ONE home (T-36m-4): an install no longer lists evals
//   S5  a stray install-record temp whose pid is dead is removed, and nothing else (N-1)
//   S6  the record lock is taken, THEN the target lock is checked again before the save (T-36p-2)
// T-36p-3 (`recorded` is add.ok && add.changed) has no observable effect without a failed rollback: it is recorded as a DRY witness in the return, not tested here.
// Zero-dep (node:test + built-ins); every child carries a heap cap and a timeout that kills it; each temp folder's cleanup is registered the line after it is made.
// Word checks never scan the printed home path (CW-095): they assert exit codes, bytes and file names.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { sandboxEnv } from './test-env.mjs';
import { lockPathFor, lockDir } from './install-lock.mjs';
import { folderHashes, sameHashes, removeStrayRecordTemps, recordDir } from './install-record.mjs';
import { DIST_SKIP as SHARED_SKIP } from './dist-skip.mjs';
import { DIST_SKIP as BUILD_SKIP } from '../build-dist.mjs';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const INSTALL = path.join(REPO, 'scripts', 'install.mjs');
const ARGS = ['--max-old-space-size=512', INSTALL];

function sandbox(t) {
  const root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ct-recsafe-')));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const home = path.join(root, 'home');
  const cwd = path.join(root, 'project');
  const pauses = path.join(root, 'pauses');
  for (const d of [home, pauses, path.join(cwd, '.git')]) fs.mkdirSync(d, { recursive: true });
  const target = (name) => { const d = path.join(root, name); fs.mkdirSync(d, { recursive: true }); return fs.realpathSync.native(d); };
  return { root, home, cwd, pauses, target };
}
const recordPath = (sb) => path.join(sb.home, '.claude', 'coal', 'coaltipple', 'install-record.json');
const run = (sb, ...a) => spawnSync(process.execPath, [...ARGS, ...a], { cwd: sb.cwd, env: sandboxEnv(sb.home), encoding: 'utf8', timeout: 60000, killSignal: 'SIGKILL' });
const workDirs = (dest) => fs.readdirSync(dest).filter((n) => n.startsWith('.coaltipple-install-'));
const noStack = (s) => assert.doesNotMatch(s, /\n\s+at /, 'no stack frame in a user-facing message');

// ---------- S1 ----------
for (const [leg, bytes] of [['a truncated record', '{"stateSchema":1,"targets":{ TRUNCATED'], ['an empty record (a power cut can leave one)', '']]) {
  test(`S1. ${leg} is never replaced: an install on another target refuses before the swap, names the record file and leaves its bytes`, (t) => {
    const sb = sandbox(t);
    const d1 = sb.target('skills');
    const d2 = sb.target('skills2');
    assert.equal(run(sb, d1).status, 0);
    fs.writeFileSync(recordPath(sb), bytes);
    const r = run(sb, d2);
    assert.notEqual(r.status, 0, `a refusal exits non-zero: ${r.stdout}${r.stderr}`);
    assert.equal(fs.readFileSync(recordPath(sb), 'utf8'), bytes, 'the record is byte for byte what it was');
    assert.equal(fs.existsSync(path.join(d2, 'coaltipple')), false, 'nothing was installed on the other target');
    assert.deepEqual(workDirs(d2), [], 'no work folder was made');
    assert.match(r.stderr, /install-record\.json/, 'the message names the record file');
    assert.match(r.stderr, /\[refused\]/, 'the refusal is a visible [refused] line');
    noStack(r.stderr);
  });
}

// ---------- S2 ----------
test('S2. a lock folder that is a FILE refuses an uninstall too: the skill folder stays, the record is untouched', (t) => {
  const sb = sandbox(t);
  const d1 = sb.target('skills');
  assert.equal(run(sb, d1).status, 0);
  const locks = lockDir(sb.home);
  fs.rmSync(locks, { recursive: true, force: true });
  fs.writeFileSync(locks, 'not a folder');
  const before = fs.readFileSync(recordPath(sb), 'utf8');
  const r = run(sb, '--uninstall', d1);
  assert.notEqual(r.status, 0, `a refusal exits non-zero: ${r.stdout}${r.stderr}`);
  assert.equal(fs.existsSync(path.join(d1, 'coaltipple', 'SKILL.md')), true, 'the skill folder is still there');
  assert.equal(fs.readFileSync(recordPath(sb), 'utf8'), before, 'the record is untouched');
  assert.match(r.stderr, /\[refused\]/, 'the refusal is a visible [refused] line');
  assert.doesNotMatch(r.stderr, /Continuing without it/, 'never "continue without the lock"');
  noStack(r.stderr);
});

test('S2b. an uninstall over an unusable record keeps the folder AND says why: the record exists but cannot be read, move it aside (44h: F-A)', (t) => {
  const sb = sandbox(t);
  const d1 = sb.target('skills');
  assert.equal(run(sb, d1).status, 0);
  const bytes = '{"stateSchema":1,"targets":{ TRUNCATED';
  fs.writeFileSync(recordPath(sb), bytes);
  const r = run(sb, '--uninstall', d1);
  assert.notEqual(r.status, 0, `the exit code stays non-zero: ${r.stdout}${r.stderr}`);
  assert.equal(fs.existsSync(path.join(d1, 'coaltipple', 'SKILL.md')), true, 'the skill folder is still there');
  assert.equal(fs.readFileSync(recordPath(sb), 'utf8'), bytes, 'the record is byte for byte what it was');
  assert.match(r.stderr, /install-record\.json/, 'the message names the record file');
  assert.match(r.stderr, /exists but CoalTipple cannot read it/, 'the message says the record exists and cannot be read');
  assert.match(r.stderr, /Move that file aside/, 'the message names the next step');
  noStack(r.stderr);
});

// ---------- S3 ----------
function withFsPatch(t, name, wrap) {
  const orig = fs[name];
  fs[name] = wrap(orig);
  t.after(() => { fs[name] = orig; });
}
function oneFileDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-fh-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, 'a.txt'), 'hello\n');
  return dir;
}
test('S3a. folderHashes: an opened handle that is not a regular file makes the folder unprovable (null)', (t) => {
  const dir = oneFileDir(t);
  assert.ok(folderHashes(dir), 'control: the plain folder is provable');
  withFsPatch(t, 'fstatSync', (orig) => (fd, o) => { const real = orig(fd, o); return new Proxy(real, { get: (x, k) => (k === 'isFile' ? () => false : Reflect.get(x, k)) }); });
  assert.equal(folderHashes(dir), null);
});
test('S3b. folderHashes opens read-only and NON-BLOCKING where the platform has O_NONBLOCK', { skip: fs.constants.O_NONBLOCK === undefined && 'O_NONBLOCK is absent on this platform (POSIX CI runs this leg)' }, (t) => {
  const dir = oneFileDir(t);
  const seen = [];
  withFsPatch(t, 'openSync', (orig) => (p, flags, ...rest) => { if (String(p).endsWith('a.txt')) seen.push(flags); return orig(p, flags, ...rest); });
  assert.ok(folderHashes(dir));
  assert.equal(seen.length, 1);
  assert.notEqual(seen[0] & fs.constants.O_NONBLOCK, 0, 'the open carries O_NONBLOCK');
});
// the capability is PROBED by what it made: Git Bash on Windows has a mkfifo that exits 0 and leaves no FIFO
function mkfifoCan(p) { const r = spawnSync('mkfifo', [p], { timeout: 5000 }); if (r.status !== 0) return false; try { return fs.lstatSync(p).isFIFO(); } catch { return false; } }
test('S3c. folderHashes: a FIFO that passes the lstat and is opened never blocks and reads as unprovable (POSIX)', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-fifo-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const fifo = path.join(dir, 'pipe');
  if (!mkfifoCan(fifo)) { t.skip('mkfifo cannot run here (it runs on POSIX CI)'); return; }
  const real = path.join(dir, 'real.txt');
  fs.writeFileSync(real, 'x');
  // a constant source: the paths arrive as arguments after the script (process.argv), never spliced into code
  const script = [
    'import fs from "node:fs";',
    'const [, moduleUrl, real, dir] = process.argv;',
    'const { folderHashes } = await import(moduleUrl);',
    'const lst = fs.lstatSync;',
    'const realStat = lst(real, { bigint: true });',
    // the swap window: the name read as a regular file at the lstat, a FIFO at the open
    'fs.lstatSync = (p, o) => (String(p).endsWith("pipe") ? realStat : lst(p, o));',
    'const out = folderHashes(dir);',
    'process.stdout.write(out === null ? "NULL" : "HASHED");',
  ].join('\n');
  const moduleUrl = pathToFileURL(path.join(REPO, 'scripts', 'lib', 'install-record.mjs')).href;
  const r = spawnSync(process.execPath, ['--max-old-space-size=256', '--input-type=module', '-e', script, moduleUrl, real, dir], { encoding: 'utf8', timeout: 15000, killSignal: 'SIGKILL' });
  assert.equal(r.error, undefined, `the call must not block: ${r.error && r.error.code}`);
  assert.equal(r.stdout, 'NULL');
});

// ---------- S4 ----------
test('S4. the shipped hashes and the copy skip DIST_SKIP from one home: an install lists no evals, and a re-install is still owned', (t) => {
  assert.deepEqual(SHARED_SKIP, BUILD_SKIP, 'build-dist re-exports the shared list');
  const sb = sandbox(t);
  const d1 = sb.target('skills');
  assert.equal(fs.existsSync(path.join(REPO, 'skills', 'coaltipple', 'evals')), true, 'control: the source holds an evals folder');
  assert.equal(run(sb, d1).status, 0);
  assert.equal(fs.existsSync(path.join(d1, 'coaltipple', 'evals')), false, 'evals was not copied');
  const rec = JSON.parse(fs.readFileSync(recordPath(sb), 'utf8'));
  const keys = Object.keys(Object.values(rec.targets)[0].skills.coaltipple);
  assert.ok(keys.length > 0 && keys.every((k) => !k.startsWith('evals/')), 'no recorded hash names evals');
  const again = run(sb, d1);
  assert.equal(again.status, 0, `a re-install is owned by its record: ${again.stdout}${again.stderr}`);
});

// ---------- S5 ----------
test('S5a. removeStrayRecordTemps removes an install-record temp whose pid is dead, and nothing else', (t) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-stray-'));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const dir = recordDir(home);
  fs.mkdirSync(dir, { recursive: true });
  const make = (n) => fs.writeFileSync(path.join(dir, n), 'x');
  ['install-record.json.111.tmp', 'install-record.json.111.tmp.2', 'install-record.json.222.tmp', 'install-record.json', 'install-record.json.bak', 'install-record.json.333.tmp.bak', 'notes.111.tmp', 'ranking.json.111.tmp'].forEach(make);
  fs.mkdirSync(path.join(dir, 'install-record.json.444.tmp')); // a folder of that name is not ours to remove
  const kill = (pid) => { if (pid === 222) return true; const e = new Error('no such process'); e.code = 'ESRCH'; throw e; }; // 222 is alive
  const gone = removeStrayRecordTemps(home, kill).sort();
  assert.deepEqual(gone, ['install-record.json.111.tmp', 'install-record.json.111.tmp.2']);
  assert.deepEqual(fs.readdirSync(dir).sort(), ['install-record.json', 'install-record.json.222.tmp', 'install-record.json.333.tmp.bak', 'install-record.json.444.tmp', 'install-record.json.bak', 'notes.111.tmp', 'ranking.json.111.tmp']);
});
test('S5b. an install clears a stray temp left by a run that is gone', (t) => {
  const sb = sandbox(t);
  const gonePid = spawnSync(process.execPath, ['-e', '0'], { timeout: 20000 }).pid;
  assert.ok(Number.isInteger(gonePid));
  const d1 = sb.target('skills');
  assert.equal(run(sb, d1).status, 0);
  const stray = path.join(path.dirname(recordPath(sb)), `install-record.json.${gonePid}.tmp`);
  fs.writeFileSync(stray, 'half a record');
  const d2 = sb.target('skills2');
  assert.equal(run(sb, d2).status, 0);
  assert.equal(fs.existsSync(stray), false, 'the stray temp is gone');
});

// ---------- S6 ----------
test('S6. a run whose target lock is taken over WHILE it holds the record lock stops before it saves: the record is not rewritten', async (t) => {
  const sb = sandbox(t);
  const d1 = sb.target('skills');
  const d2 = sb.target('skills2');
  assert.equal(run(sb, d1).status, 0);
  const before = fs.readFileSync(recordPath(sb), 'utf8');
  const child = spawn(process.execPath, [...ARGS, d2], { cwd: sb.cwd, env: sandboxEnv(sb.home, { COALTIPPLE_INSTALL_TEST_PAUSE: `record-locked:${sb.pauses}` }), timeout: 90000, killSignal: 'SIGKILL' });
  let err = '';
  let out = '';
  child.stdout.on('data', (d) => { out += d; });
  child.stderr.on('data', (d) => { err += d; });
  const done = new Promise((resolve) => child.on('close', (code) => resolve(code)));
  const marker = path.join(sb.pauses, 'record-locked.reached');
  for (let i = 0; i < 1500 && !fs.existsSync(marker); i++) {
    const first = await Promise.race([done.then(() => 'exited'), new Promise((r) => setTimeout(() => r('tick'), 20))]);
    assert.notEqual(first, 'exited', `the child exited before it reached record-locked: ${out}${err}`);
  }
  assert.equal(fs.existsSync(marker), true, 'the child reached record-locked');
  const foreign = JSON.stringify({ pid: process.pid, host: os.hostname(), token: 'foreign0123456789', startedAt: new Date().toISOString() }) + '\n';
  fs.writeFileSync(lockPathFor(sb.home, d2), foreign, 'utf8'); // the target lock is taken over while the record lock is held
  fs.writeFileSync(path.join(sb.pauses, 'record-locked.go'), '');
  const code = await done;
  assert.notEqual(code, 0, `a stopped run exits non-zero: ${out}${err}`);
  assert.equal(fs.readFileSync(recordPath(sb), 'utf8'), before, 'the record is byte for byte what it was');
  assert.equal(fs.readFileSync(lockPathFor(sb.home, d2), 'utf8'), foreign, 'the foreign lock is untouched');
  assert.match(err, /\[busy\].*taken over/, 'the taken-over [busy] line');
  noStack(err);
});

test('a file named __proto__ is part of the folder proof (56t1: T-55t1-6)', (t) => {
  const dir = oneFileDir(t);
  const without = folderHashes(dir);
  fs.writeFileSync(path.join(dir, '__proto__'), 'planted\n');
  const withIt = folderHashes(dir);
  assert.equal(Object.hasOwn(withIt, '__proto__'), true, 'the file has its own key');
  assert.equal(sameHashes(withIt, without), false, 'a folder edited by adding it is not the same folder');
});
