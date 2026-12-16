// 56t1 (T-55t1-2): a stale-lock takeover is won by ONE caller, a crash between its steps never wedges the lock, and a run whose record lock
// was taken over does not save. Children carry a heap cap and a kill-timeout; each temp folder's cleanup is registered the line after it is made.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { sandboxEnv } from './test-env.mjs';
import { takeLock, lockDir, LOCK_STALE_MS } from './install-lock.mjs';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const INSTALL = path.join(REPO, 'scripts', 'install.mjs');
const LOCK_URL = pathToFileURL(path.join(REPO, 'scripts', 'lib', 'install-lock.mjs')).href;
const DEAD = 2147483646; // the planted holder's pid; only this one is reported gone

function tmp(t) {
  const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ct-claim-')));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dir, '.git')); // the project walk stops here, even with the temp folder inside a git tree (56t1: L-4)
  return dir;
}
const owner = (pid, token) => JSON.stringify({ pid, host: os.hostname(), token, startedAt: new Date().toISOString() }) + '\n';
const claimOf = (lockPath, raw) => `${lockPath}.claim-${createHash('sha256').update(raw).digest('hex').slice(0, 16)}`;
const gone = (pid) => { if (pid === DEAD) throw Object.assign(new Error('gone'), { code: 'ESRCH' }); };
const claims = (dir) => fs.readdirSync(dir).filter((n) => n.includes('.claim-'));

// A transient (an exclusive create over a delete still pending on Windows) is retried, as install.mjs takeLockBounded does.
const CHILD = `
const [url, lockPath, startAt] = process.argv.slice(1);
const { takeLock } = await import(url);
const cell = new Int32Array(new SharedArrayBuffer(4));
while (Date.now() < Number(startAt)) Atomics.wait(cell, 0, 0, 1);
const kill = (pid) => { if (pid === ${DEAD}) throw Object.assign(new Error('gone'), { code: 'ESRCH' }); };
let r;
for (let i = 0; i < 200; i++) {
  try { r = takeLock(lockPath, { kill }); break; }
  catch (e) { if (!['EPERM', 'EBUSY', 'EACCES'].includes(e.code)) throw e; Atomics.wait(cell, 0, 0, 10); }
}
process.stdout.write(r && r.ok ? 'ok' : 'busy');
Atomics.wait(cell, 0, 0, 1500);
`;

test('six callers over one stale lock at one start: exactly one takes it, five rounds', async (t) => {
  const file = path.join(tmp(t), 'record.lock');
  const counts = [];
  for (let round = 0; round < 5; round++) {
    fs.writeFileSync(file, owner(DEAD, `stale${round}`));
    const startAt = Date.now() + 1500;
    const out = await Promise.all(Array.from({ length: 6 }, () => new Promise((resolve) => {
      const c = spawn(process.execPath, ['--max-old-space-size=256', '--input-type=module', '-e', CHILD, LOCK_URL, file, String(startAt)], { stdio: ['ignore', 'pipe', 'pipe'], timeout: 60000, killSignal: 'SIGKILL' });
      let text = '';
      c.stdout.on('data', (d) => { text += d; });
      c.stderr.on('data', (d) => { text += d; });
      c.on('close', () => resolve(text));
    })));
    assert.deepEqual(out.filter((s) => s !== 'ok' && s !== 'busy'), [], 'every caller answered');
    counts.push(out.filter((s) => s === 'ok').length);
    fs.rmSync(file, { force: true });
  }
  assert.deepEqual(counts, [1, 1, 1, 1, 1], 'winners per round');
});

test('a live claim on the judged bytes refuses a second takeover and leaves the stale lock', (t) => {
  const file = path.join(tmp(t), 'record.lock');
  const raw = owner(DEAD, 'stale');
  fs.writeFileSync(file, raw);
  fs.writeFileSync(claimOf(file, raw), owner(process.pid, 'claimant'));
  assert.equal(takeLock(file, { kill: gone }).ok, false);
  assert.equal(fs.readFileSync(file, 'utf8'), raw);
});

test('crash after the claim, before the removal: a dead claim does not hold the lock, and none is left behind', (t) => {
  const dir = tmp(t);
  const file = path.join(dir, 'record.lock');
  const raw = owner(DEAD, 'stale');
  fs.writeFileSync(file, raw);
  fs.writeFileSync(claimOf(file, raw), owner(DEAD, 'dead-claimant'));
  assert.equal(takeLock(file, { kill: gone }).ok, true);
  assert.deepEqual(claims(dir), []);
});

test('crash after the removal, before the create: a leftover claim does not hold the lock', (t) => {
  const dir = tmp(t);
  const file = path.join(dir, 'record.lock');
  fs.writeFileSync(claimOf(file, owner(DEAD, 'stale')), owner(DEAD, 'dead-claimant'));
  assert.equal(takeLock(file, { kill: gone }).ok, true);
});

test('crash while writing the claim: an empty claim holds until it is over-age, then the lock is taken', (t) => {
  const file = path.join(tmp(t), 'record.lock');
  const raw = owner(DEAD, 'stale');
  fs.writeFileSync(file, raw);
  fs.writeFileSync(claimOf(file, raw), '');
  assert.equal(takeLock(file, { kill: gone }).ok, false, 'a young empty claim is judged live');
  assert.equal(takeLock(file, { kill: gone, now: () => Date.now() + LOCK_STALE_MS + 60000 }).ok, true);
});

test('dead claims stacked past the depth bound never wedge the lock', (t) => {
  const file = path.join(tmp(t), 'record.lock');
  let target = file;
  let raw = owner(DEAD, 'stale');
  fs.writeFileSync(file, raw);
  for (let i = 0; i < 6; i++) {
    target = claimOf(target, raw);
    raw = owner(DEAD, `dead${i}`);
    fs.writeFileSync(target, raw);
  }
  assert.equal(takeLock(file, { kill: gone }).ok, true);
});

test('a run whose RECORD lock is taken over before it saves does not rewrite the record', async (t) => {
  const root = tmp(t);
  const home = path.join(root, 'home');
  const cwd = path.join(root, 'project');
  const pauses = path.join(root, 'pauses');
  const d1 = path.join(root, 'skills');
  const d2 = path.join(root, 'skills2');
  for (const d of [home, pauses, path.join(cwd, '.git'), d1, d2]) fs.mkdirSync(d, { recursive: true });
  const args = ['--max-old-space-size=512', INSTALL];
  assert.equal(spawnSync(process.execPath, [...args, d1], { cwd, env: sandboxEnv(home), timeout: 60000, killSignal: 'SIGKILL' }).status, 0);
  const record = path.join(home, '.claude', 'coal', 'coaltipple', 'install-record.json');
  const before = fs.readFileSync(record, 'utf8');
  const child = spawn(process.execPath, [...args, d2], { cwd, env: sandboxEnv(home, { COALTIPPLE_INSTALL_TEST_PAUSE: `record-locked:${pauses}` }), timeout: 90000, killSignal: 'SIGKILL' });
  let text = '';
  child.stdout.on('data', (d) => { text += d; });
  child.stderr.on('data', (d) => { text += d; });
  const done = new Promise((resolve) => child.on('close', resolve));
  const marker = path.join(pauses, 'record-locked.reached');
  for (let i = 0; i < 1500 && !fs.existsSync(marker); i++) await new Promise((r) => setTimeout(r, 20));
  assert.equal(fs.existsSync(marker), true, `the child reached record-locked: ${text}`);
  const lock = path.join(lockDir(home), 'record.lock');
  const foreign = owner(process.pid, 'foreign0123456789');
  fs.writeFileSync(lock, foreign);
  fs.writeFileSync(path.join(pauses, 'record-locked.go'), '');
  const code = await done;
  assert.notEqual(code, 0, `a run that could not record exits non-zero: ${text}`);
  assert.equal(fs.readFileSync(record, 'utf8'), before, 'the record is byte for byte what it was');
  assert.equal(fs.readFileSync(lock, 'utf8'), foreign, 'the foreign lock is untouched');
  assert.match(text, /\[busy\].*record lock/, 'the refusal says the record lock is held');
  assert.equal(fs.existsSync(path.join(d2, 'coaltipple')), false, 'nothing was swapped in');
});

test('a fresh empty lock that replaced the judged one is left alone (56t1: L-2)', (t) => {
  const file = path.join(tmp(t), 'record.lock');
  fs.writeFileSync(file, '');
  const old = new Date(Date.now() - LOCK_STALE_MS - 60000);
  fs.utimesSync(file, old, old);
  const open = fs.openSync;
  t.after(() => { fs.openSync = open; });
  let swapped = false;
  fs.openSync = (p, ...a) => { // as the claim is created: the old lock goes, a new one is still being written
    if (!swapped && a[0] === 'wx' && String(p).includes('.claim-')) { swapped = true; fs.unlinkSync(file); fs.writeFileSync(file, ''); }
    return open(p, ...a);
  };
  assert.equal(takeLock(file, { token: 'mine' }).ok, false);
  assert.equal(swapped, true, 'the takeover reached its claim');
  assert.equal(fs.readFileSync(file, 'utf8'), '', 'the fresh lock is still there, untouched');
});
