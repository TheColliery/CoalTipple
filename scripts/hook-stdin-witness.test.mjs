// The stdin witness reports and never fails: it ends 0, prints one WITNESS line per hook copy and arm, kills the child it stalls on by its own pid, and removes its temp folder.
// Run: node --test scripts/hook-stdin-witness.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { sandboxEnv } from './lib/test-env.mjs';

const WITNESS = path.join(path.dirname(fileURLToPath(import.meta.url)), 'hook-stdin-witness.mjs');
const HAS_SIGUSR2 = os.constants.signals.SIGUSR2 !== undefined;

function rig(t) {
  const dir = fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()), 'ct-wtest-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));
  const env = sandboxEnv(dir);
  for (const k of Object.keys(env)) if (/^GIT_/i.test(k)) delete env[k];
  return { dir, env };
}
const run = (args, env) => spawnSync(process.execPath, ['--max-old-space-size=512', WITNESS, ...args], { env, encoding: 'utf8', timeout: 120000 });
const tempOf = (stderr) => (stderr.match(/^WITNESS TEMP (.+)$/m) || [])[1];

test('the witness ends 0 with one WITNESS line per hook copy and arm, no stall, and its temp folder gone', (t) => {
  const { env } = rig(t);
  const r = run(['--rounds', '1', '--stall-ms', '5000'], env);
  assert.equal(r.status, 0, r.stderr);
  const lines = r.stdout.split(/\r?\n/).filter((l) => l.startsWith('WITNESS '));
  assert.equal(lines.length, 4, r.stdout);
  assert.deepEqual(lines.map((l) => l.split(' ').slice(1, 3).join(' ')), ['hooks pipe', 'hooks file', 'plugin/hooks pipe', 'plugin/hooks file']);
  for (const l of lines) { assert.match(l, / rounds=1 stalls=0 /, l); assert.match(l, /^WITNESS \S+ (pipe|file) node=v\d/, l); }
  const temp = tempOf(r.stderr);
  assert.ok(temp, 'the temp folder is named on stderr: ' + r.stderr);
  assert.equal(fs.existsSync(temp), false, 'the temp folder is gone');
});

// A fixture hook that never reads its stdin and sleeps 60 s, and writes its own pid beside itself: the stall path without the real hook.
function stallFixture(dir) {
  const hook = path.join(dir, 'never-reads.js');
  fs.writeFileSync(hook, "require('fs').appendFileSync(require('path').join(__dirname, 'pids.txt'), process.pid + '\\n');\nsetTimeout(() => {}, 60000);\n");
  return hook;
}
const aliveNot = (pid) => { try { process.kill(pid, 0); return false; } catch (e) { return e.code === 'ESRCH'; } };

test('a child that does not exit is a stall: the witness still ends 0, says so, and the child is gone', async (t) => {
  const { dir, env } = rig(t);
  const hook = stallFixture(dir);
  const r = run(['--hook', hook, '--rounds', '1', '--stall-ms', '2000'], env);
  assert.equal(r.status, 0, r.stderr);
  const lines = r.stdout.split(/\r?\n/).filter((l) => l.startsWith('WITNESS custom '));
  assert.equal(lines.length, 2, r.stdout);
  for (const l of lines) {
    assert.match(l, / rounds=1 stalls=1 /, l);
    if (HAS_SIGUSR2) assert.doesNotMatch(l, /top=report skipped/, l); else assert.match(l, /top=report skipped: no SIGUSR2 on /, l);
  }
  assert.match(lines[0], / parent_write_done_at_stall=(yes|no) /, 'the pipe arm says whether the parent finished its write');
  assert.match(lines[1], / parent_write_done_at_stall=n\/a /, 'the file arm has no parent write');
  const pids = fs.readFileSync(path.join(dir, 'pids.txt'), 'utf8').split(/\r?\n/).filter(Boolean).map(Number);
  assert.equal(pids.length, 2, 'one child per arm');
  for (const pid of pids) {
    for (let i = 0; i < 30 && !aliveNot(pid); i++) await new Promise((res) => setTimeout(res, 100));
    assert.ok(aliveNot(pid), `child ${pid} is gone`);
  }
  assert.equal(fs.existsSync(tempOf(r.stderr)), false, 'the temp folder is gone');
});

test('on a platform with SIGUSR2 a stall leaves a diagnostic report: top= holds a frame', (t) => {
  if (!HAS_SIGUSR2) { t.skip('no SIGUSR2 on ' + process.platform + ': the report is skipped visibly (the stall test above asserts that line)'); return; }
  const { dir, env } = rig(t);
  const r = run(['--hook', stallFixture(dir), '--rounds', '1', '--stall-ms', '2000'], env);
  assert.equal(r.status, 0, r.stderr);
  for (const l of r.stdout.split(/\r?\n/).filter((x) => x.startsWith('WITNESS custom '))) assert.doesNotMatch(l, /top=none$/, l);
});

test('an unknown flag and --help never fail the run', () => {
  const env = { ...process.env };
  assert.equal(run(['--help'], env).status, 0);
  const bad = run(['--no-such-flag'], env);
  assert.equal(bad.status, 0);
  assert.match(bad.stderr, /unknown flag --no-such-flag/);
});
