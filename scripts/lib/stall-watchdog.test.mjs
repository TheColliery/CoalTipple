// The stall watchdog reads and reports and never acts on a process: it writes one line about a hook child that has run too long, it never kills that child, it signals no other
// process, and it always exits 0. Run: node --test scripts/lib/stall-watchdog.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { sandboxEnv } from './test-env.mjs';
import { etimeMs, parsePs, newestReportOf, sideOf, reporterSkipReason } from './stall-watchdog.mjs';

const WATCHDOG = path.join(path.dirname(fileURLToPath(import.meta.url)), 'stall-watchdog.mjs');
const SKIP = reporterSkipReason();

function rig(t) {
  const dir = fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()), 'ct-wdtest-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));
  const env = sandboxEnv(dir);
  for (const k of Object.keys(env)) if (/^GIT_/i.test(k)) delete env[k];
  return { dir, env };
}
const runWatchdog = (args, env) => spawnSync(process.execPath, ['--max-old-space-size=128', WATCHDOG, ...args], { env, encoding: 'utf8', timeout: 60000 });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const gone = (pid) => { try { process.kill(pid, 0); return false; } catch (e) { return e.code === 'ESRCH'; } };

test('an unknown flag, a missing argument and a parent that does not exist each end 0, print nothing and write no file', async (t) => {
  const { dir, env } = rig(t);
  const out = path.join(dir, 'line.json');
  const dead = spawn(process.execPath, ['-e', '0'], { stdio: 'ignore' });
  await new Promise((r) => dead.on('exit', r));
  const base = ['--match', 'x.js', '--after-ms', '0', '--out', out, '--deadline-ms', '5000', '--report-dir', dir];
  for (const args of [['--no-such-flag'], [], ['--parent', String(process.pid)], ['--parent', String(dead.pid), ...base], ['--parent', String(process.pid), ...base, '--oops']]) {
    const r = runWatchdog(args, env);
    assert.equal(r.status, 0, `${JSON.stringify(args)}: ${r.stderr}`);
    assert.equal(r.stdout + r.stderr, '', `${JSON.stringify(args)} prints nothing`);
    assert.equal(fs.existsSync(out), false, `${JSON.stringify(args)} writes no file`);
  }
});

test('the readers: etime, ps rows, a report file named for a pid as a whole field, and the side from what was captured', (t) => {
  assert.equal(etimeMs('00:20'), 20000);
  assert.equal(etimeMs('01:02:03'), 3723000);
  assert.equal(etimeMs('2-00:00:01'), 172801000);
  assert.ok(Number.isNaN(etimeMs('soon')));
  const rows = parsePs('  101    1 Ss   00:05 /usr/bin/node a.js\n  102  101 S    00:21 /usr/bin/node --max-old-space-size=256 /x/hook.js\n');
  assert.equal(rows.length, 2);
  assert.deepEqual([rows[1].pid, rows[1].ppid, rows[1].stat, rows[1].etime], [102, 101, 'S', '00:21']);
  assert.ok(rows[1].command.endsWith('/x/hook.js'));
  const { dir } = rig(t);
  for (const n of ['report.20261221.101010.4321.0.001.json', 'report.20261221.101010.43210.0.001.json', 'report.20261221.101010.9.0.001.json']) fs.writeFileSync(path.join(dir, n), '{}');
  assert.equal(path.basename(newestReportOf(dir, 4321)), 'report.20261221.101010.4321.0.001.json', 'pid 4321 does not take the report of pid 43210');
  assert.equal(newestReportOf(dir, 432), null, 'pid 432 is a substring of two names and a whole field of none');
  assert.equal(sideOf({ stat: 'Z+', frames: [], fd0Open: false, parentEndOpen: 'unknown' }), 'child-exited-unreaped');
  assert.equal(sideOf({ stat: 'S', frames: ['at readStdin (/x/hook.js:548:3)'], fd0Open: false, parentEndOpen: 'unknown' }), 'child-reading-no-eof');
  assert.equal(sideOf({ stat: 'R', frames: ['at hintFor (/x/hook.js:481:9)'], fd0Open: true, parentEndOpen: 'yes' }), 'child-busy');
  assert.equal(sideOf({ stat: 'S', frames: [], fd0Open: true, parentEndOpen: 'yes' }), 'child-reading-no-eof');
  assert.equal(sideOf({ stat: 'S', frames: [], fd0Open: true, parentEndOpen: 'no' }), 'unknown');
  assert.equal(sideOf({ stat: 'S', frames: [], fd0Open: false, parentEndOpen: 'unknown' }), 'unknown');
});

test('a hook child that has run past --after-ms gets one line about it, and the watchdog leaves that child alive', async (t) => {
  if (SKIP) { t.skip(`reporter skipped: ${SKIP}`); return; }
  const { dir, env } = rig(t);
  const hook = path.join(dir, 'never-reads-stdin.js');
  fs.writeFileSync(hook, 'setTimeout(() => {}, 120000);\n');
  const out = path.join(dir, 'line.json');
  const watchdog = spawn(process.execPath, ['--max-old-space-size=128', WATCHDOG, '--parent', String(process.pid), '--match', hook, '--after-ms', '2000', '--out', out, '--deadline-ms', '60000', '--report-dir', dir], { stdio: 'ignore', env });
  const child = spawn(process.execPath, ['--report-on-signal', '--report-signal=SIGUSR2', `--report-directory=${dir}`, hook], { stdio: ['pipe', 'ignore', 'ignore'], env, cwd: dir });
  t.after(async () => {
    // each process this test started is stopped by its own handle, and waited for
    for (const p of [child, watchdog]) { if (p.exitCode === null && p.signalCode === null) { const ended = new Promise((r) => p.on('exit', r)); try { p.kill('SIGKILL'); } catch { /* gone */ } await Promise.race([ended, sleep(5000)]); } }
  });
  let line = null;
  for (let i = 0; i < 200 && !line; i++) { await sleep(100); try { line = JSON.parse(fs.readFileSync(out, 'utf8')); } catch { line = null; } }
  assert.ok(line, 'the watchdog wrote its line');
  assert.equal(line.pid, child.pid, 'the line is about the hook child');
  assert.match(line.ps, new RegExp(`^${child.pid} `), 'the ps row of the child');
  assert.ok(typeof line.report === 'string' && line.report.length > 0, 'a report= answer is present: ' + JSON.stringify(line));
  assert.match(line.side, /^(child-reading-no-eof|child-exited-unreaped|child-busy|unknown)$/, line.side);
  assert.ok(typeof line.stdin === 'string' && line.stdin.length > 0, 'the stdin field says known or unknown');
  assert.ok(Array.isArray(line.load) && line.load.length === 3, 'the load');
  assert.equal(line.signal, 'SIGUSR2');
  await sleep(1500);
  assert.equal(gone(child.pid), false, 'the child is still alive after the line was written: the watchdog never kills it');
  assert.equal(child.signalCode, null, 'the child received no kill from the watchdog');
  assert.equal(watchdog.exitCode, null, 'the watchdog keeps checking its parent until its deadline');
});
