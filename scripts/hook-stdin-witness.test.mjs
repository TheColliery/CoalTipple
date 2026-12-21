// The stdin witness reports and never fails: it ends 0, prints one WITNESS line per hook copy and arm, kills the child it stalls on by its own pid, and removes its temp folder.
// Its last field, report=, says what SIGUSR2 gave: absent (no report file), empty-stack (a report file with no JavaScript frame) or frames; last_stdout_bytes says the hook printed.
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
const customLines = (stdout) => stdout.split(/\r?\n/).filter((l) => l.startsWith('WITNESS custom '));
const reportOf = (line) => (line.match(/ report=(.*)$/) || [])[1];

test('the witness ends 0 with one WITNESS line per hook copy and arm, no stall, a hook that printed, and its temp folder gone', (t) => {
  const { env } = rig(t);
  const r = run(['--rounds', '1', '--stall-ms', '5000'], env);
  assert.equal(r.status, 0, r.stderr);
  const lines = r.stdout.split(/\r?\n/).filter((l) => l.startsWith('WITNESS '));
  assert.equal(lines.length, 4, r.stdout);
  assert.deepEqual(lines.map((l) => l.split(' ').slice(1, 3).join(' ')), ['hooks pipe', 'hooks file', 'plugin/hooks pipe', 'plugin/hooks file']);
  for (const l of lines) {
    assert.match(l, / rounds=1 stalls=0 /, l);
    assert.match(l, /^WITNESS \S+ (pipe|file) node=v\d/, l);
    assert.match(l, / report=n\/a$/, 'no stall, no report: ' + l);
    const bytes = Number((l.match(/ last_stdout_bytes=(\d+) /) || [])[1]);
    assert.ok(bytes > 0, 'the hook printed its routing line on the last round (a witness feeding no stdin reads 0): ' + l);
  }
  // The same copy reads the same input through a pipe and through a file, so it prints the same bytes: an arm fed no stdin prints a shorter line (the hook also prints on an empty payload).
  const bytesOf = (l) => Number((l.match(/ last_stdout_bytes=(\d+) /) || [])[1]);
  assert.equal(bytesOf(lines[0]), bytesOf(lines[1]), 'hooks: pipe and file arm print the same bytes: ' + lines[0] + ' / ' + lines[1]);
  assert.equal(bytesOf(lines[2]), bytesOf(lines[3]), 'plugin/hooks: pipe and file arm print the same bytes: ' + lines[2] + ' / ' + lines[3]);
  const temp = tempOf(r.stderr);
  assert.ok(temp, 'the temp folder is named on stderr: ' + r.stderr);
  assert.equal(fs.existsSync(temp), false, 'the temp folder is gone');
});

// Fixture hooks that never read their stdin and write their own pid beside themselves: the stall path without the real hook.
// idle: the event loop sits in a timer, so no JavaScript is on the stack when a signal comes.
// blocked: the main thread sits in Atomics.wait for 60 s, so the signal meets a thread that is not running JavaScript at all.
function stallFixture(dir, kind) {
  const hook = path.join(dir, kind + '-never-reads.js');
  const pid = "require('fs').appendFileSync(require('path').join(__dirname, 'pids.txt'), process.pid + '\\n');\n";
  const body = kind === 'blocked' ? "Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 60000);\n" : "setTimeout(() => {}, 60000);\n";
  fs.writeFileSync(hook, pid + body);
  return hook;
}
const gone = (pid) => { try { process.kill(pid, 0); return false; } catch (e) { return e.code === 'ESRCH'; } };

async function stallRun(t, kind) {
  const { dir, env } = rig(t);
  const r = run(['--hook', stallFixture(dir, kind), '--rounds', '1', '--stall-ms', '2000'], env);
  assert.equal(r.status, 0, r.stderr);
  const lines = customLines(r.stdout);
  assert.equal(lines.length, 2, r.stdout);
  for (const l of lines) { assert.match(l, / rounds=1 stalls=1 /, l); assert.ok(reportOf(l), 'a report= field is present: ' + l); }
  const pids = fs.readFileSync(path.join(dir, 'pids.txt'), 'utf8').split(/\r?\n/).filter(Boolean).map(Number);
  assert.equal(pids.length, 2, 'one child per arm');
  for (const pid of pids) {
    for (let i = 0; i < 30 && !gone(pid); i++) await new Promise((res) => setTimeout(res, 100));
    assert.ok(gone(pid), `child ${pid} is gone`);
  }
  assert.equal(fs.existsSync(tempOf(r.stderr)), false, 'the temp folder is gone');
  return lines;
}

test('a child that does not exit is a stall: the witness still ends 0, says so, and the child is gone', async (t) => {
  const lines = await stallRun(t, 'idle');
  for (const l of lines) {
    if (HAS_SIGUSR2) assert.doesNotMatch(reportOf(l), /^skipped/, l); else assert.match(reportOf(l), /^skipped: no SIGUSR2 on /, l);
    assert.match(l, / last_stdout_bytes=0 /, 'a fixture that prints nothing reads 0: ' + l);
  }
  assert.match(lines[0], / parent_write_done_at_stall=(yes|no) /, 'the pipe arm says whether the parent finished its write');
  assert.match(lines[1], / parent_write_done_at_stall=n\/a /, 'the file arm has no parent write');
});

test('on a platform with SIGUSR2 an idle stalled child leaves a report file with an empty JavaScript stack', async (t) => {
  if (!HAS_SIGUSR2) { t.skip('no SIGUSR2 on ' + process.platform + ': the report is skipped visibly (the stall test above asserts that line)'); return; }
  const lines = await stallRun(t, 'idle');
  for (const l of lines) {
    assert.equal(reportOf(l), 'empty-stack', 'a report FILE was written and read, with no JavaScript frame: ' + l);
    assert.match(l, / child_stdin_handle_active=(yes|no) /, 'the handle answer comes from the report: ' + l);
  }
});

test('on a platform with SIGUSR2 a child blocked in a synchronous wait is killed and its report field is printed, whichever Node gives', async (t) => {
  if (!HAS_SIGUSR2) { t.skip('no SIGUSR2 on ' + process.platform + ': the report is skipped visibly (the stall test above asserts that line)'); return; }
  const lines = await stallRun(t, 'blocked');
  for (const l of lines) console.log('# blocked-thread diagnostic, not asserted: ' + l);
});

test('an unknown flag and --help never fail the run', () => {
  const env = { ...process.env };
  assert.equal(run(['--help'], env).status, 0);
  const bad = run(['--no-such-flag'], env);
  assert.equal(bad.status, 0);
  assert.match(bad.stderr, /unknown flag --no-such-flag/);
});
