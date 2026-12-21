// hook-stdin-witness.mjs: where does a stalled routing-hook child wait? A test-side witness, zero dependencies, and it NEVER fails a run (it always exits 0).
// It spawns each hook copy on the one input of the point-5 cell that once did not return on macOS CI (a 1 MiB hotKeywords project config and a 100,000-pair
// prompt), one child at a time, in two arms: `pipe` (stdin is a pipe the parent writes, as the test does) and `file` (stdin is a file opened by the parent).
// A round that does not end within --stall-ms is a STALL: the child gets SIGUSR2 (a Node diagnostic report: its JavaScript stack and its libuv handles),
// then SIGKILL, both by that child's own pid. Where the platform has no SIGUSR2 the report is skipped, visibly.
// The line's last field says what the signal gave: report=absent (no report file for that pid after 2 s: the main thread may be inside a syscall),
// report=empty-stack (a report file was written and its JavaScript stack is empty: an idle event loop), or report=<frame | frame ...> (a report with frames).
// last_stdout_bytes is the stdout size of the last round of that copy and arm: 0 means the hook printed nothing.
// Usage: node --max-old-space-size=512 scripts/hook-stdin-witness.mjs [--rounds N] [--stall-ms N] [--deadline-ms N] [--hook <script>] [-h]
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOM = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const USAGE = 'Usage: node --max-old-space-size=512 scripts/hook-stdin-witness.mjs [--rounds N] [--stall-ms N] [--deadline-ms N] [-h]';
const HELP = `${USAGE}
Spawns each hook copy (hooks/ and plugin/hooks/) on the 1 MiB hotKeywords config + prompt 0 input of the point-5 cell, one child at a time, in two arms
(pipe: stdin is a pipe the parent writes; file: stdin is a file), --rounds times each (default 30). A round with no exit after --stall-ms (default 20000) is a
stall: SIGUSR2 for a diagnostic report (skipped on a platform with no SIGUSR2), then SIGKILL, each by that child's own pid. --deadline-ms (default 180000)
bounds the whole run. One WITNESS line per copy and arm goes to stdout; the temp folder's path goes to stderr as WITNESS TEMP <path>.
last_stdout_bytes= is the stdout size of the last round (0: the hook printed nothing). The last field, report=, is n/a with no stall, skipped where the
platform has no SIGUSR2, absent when no report file appeared for the stalled child, empty-stack when a report came with no JavaScript frame, else its top frames.
It reports and never fails: the exit code is always 0, an unknown flag included.
  --hook <script>   TEST ONLY: run this one script as the single copy named "custom" instead of the two shipped copies.`;

function parse(argv) {
  const o = { rounds: 30, stallMs: 20000, deadlineMs: 180000, hook: null, help: false, bad: null };
  const num = (v) => (Number.isInteger(Number(v)) && Number(v) > 0 ? Number(v) : null);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h' || a === '--help') o.help = true;
    else if (a === '--rounds' || a === '--stall-ms' || a === '--deadline-ms') {
      const n = num(argv[++i]);
      if (n === null) { o.bad = `${a} needs a positive whole number`; break; }
      if (a === '--rounds') o.rounds = n; else if (a === '--stall-ms') o.stallMs = n; else o.deadlineMs = n;
    } else if (a === '--hook') { o.hook = argv[++i]; if (!o.hook) { o.bad = '--hook needs a path'; break; } }
    else { o.bad = `unknown flag ${a}`; break; }
  }
  return o;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// A timer the round clears when it ends, so no timer outlives its round and holds the process open.
const timer = (ms, value) => { let id; const p = new Promise((r) => { id = setTimeout(() => r(value), ms); }); return { p, clear: () => clearTimeout(id) }; };
const HAS_SIGUSR2 = os.constants.signals.SIGUSR2 !== undefined;

// The fixture of the point-5 cell for this one input, in one mkdtemp folder: a sandboxed home, a project with a .git and the 1 MiB hotKeywords config.
function buildFixture() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-witness-'));
  const home = path.join(base, 'home');
  const proj = path.join(home, 'proj');
  for (const d of [path.join(home, '.claude', 'coal', 'coaltipple'), path.join(proj, '.git'), path.join(proj, '.claude', 'coal'), path.join(base, 'reports')]) fs.mkdirSync(d, { recursive: true });
  const MAX = 1024 * 1024;
  const parts = [];
  for (let i = 0, n = 0; ; i++) { const p = '"k' + i + '"'; if (n + p.length > MAX - 400) break; parts.push(p); n += p.length + 1; }
  fs.writeFileSync(path.join(proj, '.claude', 'coal', 'coaltipple.json'), '{"hotKeywords": [' + parts.join(',') + ']}');
  const payload = JSON.stringify({ hook_event_name: 'UserPromptSubmit', prompt: 'a '.repeat(100000) });
  const payloadFile = path.join(base, 'payload.json');
  fs.writeFileSync(payloadFile, payload);
  const env = {};
  for (const k of ['PATH', 'SystemRoot', 'ComSpec', 'PATHEXT']) if (process.env[k] !== undefined) env[k] = process.env[k];
  Object.assign(env, { HOME: home, USERPROFILE: home, TEMP: home, TMP: home, TMPDIR: home, CLAUDE_PROJECT_DIR: proj });
  return { base, proj, env, payload, payloadFile, reports: path.join(base, 'reports') };
}

// A stalled child's newest diagnostic report (by its pid in the file name): the top frames, and whether a pipe, tty or poll handle is active.
function readReport(reportsDir, pid) {
  let files = [];
  try { files = fs.readdirSync(reportsDir).filter((f) => f.endsWith('.json') && f.includes(`.${pid}.`)); } catch { /* none */ }
  if (!files.length) return null;
  files.sort((a, b) => fs.statSync(path.join(reportsDir, b)).mtimeMs - fs.statSync(path.join(reportsDir, a)).mtimeMs);
  try {
    const r = JSON.parse(fs.readFileSync(path.join(reportsDir, files[0]), 'utf8'));
    const raw = Array.isArray(r.javascriptStack && r.javascriptStack.stack) ? r.javascriptStack.stack : [];
    const stack = raw.map((s) => String(s).trim()).filter((s) => s && s !== 'Unavailable.').slice(0, 6);
    const handles = Array.isArray(r.libuv) ? r.libuv : [];
    const active = handles.some((h) => ['pipe', 'tty', 'poll', 'fs_poll'].includes(h.type) && h.is_active);
    return { stack, active };
  } catch { return null; }
}

// One round: spawn the child, feed it its stdin by `arm`, wait for exit; on a stall record, signal, read the report, kill. Returns the round's facts.
async function round(hook, arm, fx, o, ctx) {
  const args = ['--max-old-space-size=256'];
  if (HAS_SIGUSR2) args.push('--report-on-signal', '--report-signal=SIGUSR2', `--report-directory=${fx.reports}`);
  args.push(hook);
  let fd = null;
  const stdio = [arm === 'file' ? (fd = fs.openSync(fx.payloadFile, 'r')) : 'pipe', 'pipe', 'pipe'];
  const child = spawn(process.execPath, args, { stdio, env: fx.env, cwd: fx.proj });
  ctx.live.add(child);
  if (fd !== null) fs.closeSync(fd);
  const t0 = process.hrtime.bigint();
  let exited = false;
  const done = new Promise((resolve) => child.on('exit', () => { exited = true; resolve(); }));
  child.on('error', () => { exited = true; });
  let outBytes = 0;
  child.stdout.on('data', (b) => { outBytes += b.length; });
  const closed = new Promise((r) => child.on('close', r));
  child.stderr.resume();
  let writeDone = arm === 'pipe' ? false : null;
  if (arm === 'pipe') {
    child.stdin.on('error', () => {});
    child.stdin.write(fx.payload, () => { writeDone = true; });
    child.stdin.end();
  }
  const out = { ms: 0, stalled: false, deadline: false, parentWriteDone: 'n/a', stdinActive: 'n/a', report: 'n/a', stdoutBytes: 0 };
  const stallTimer = timer(o.stallMs, 'stall');
  const deadlineTimer = timer(Math.max(1, ctx.deadlineAt - Date.now()), 'deadline');
  const first = await Promise.race([done.then(() => 'exit'), stallTimer.p, deadlineTimer.p]);
  stallTimer.clear();
  deadlineTimer.clear();
  if (first === 'stall' || first === 'deadline') {
    out.stalled = first === 'stall';
    out.deadline = first === 'deadline';
    if (out.stalled) {
      if (arm === 'pipe') out.parentWriteDone = writeDone ? 'yes' : 'no';
      if (HAS_SIGUSR2) {
        try { child.kill('SIGUSR2'); } catch { /* gone */ }
        await Promise.race([done, sleep(2000)]);
        const rep = readReport(fx.reports, child.pid);
        if (rep) { out.report = rep.stack.length ? rep.stack.join(' | ') : 'empty-stack'; out.stdinActive = rep.active ? 'yes' : 'no'; } else { out.report = 'absent'; }
      } else {
        out.report = `skipped: no SIGUSR2 on ${process.platform}`;
        out.stdinActive = 'skipped';
      }
    }
    if (!exited) { try { child.kill('SIGKILL'); } catch { /* gone */ } await Promise.race([done, sleep(5000)]); }
  }
  out.ms = Number((process.hrtime.bigint() - t0) / 1000000n);
  await Promise.race([closed, sleep(2000)]); // stdout can still hold data after the exit event
  out.stdoutBytes = outBytes;
  ctx.live.delete(child);
  return out;
}

async function main() {
  const o = parse(process.argv.slice(2));
  if (o.help) { console.log(HELP); return; }
  if (o.bad) { console.error(`${o.bad}\n${USAGE}`); return; }
  const copies = o.hook ? [['custom', path.resolve(o.hook)]] : [['hooks', path.join(ROOM, 'hooks', 'coaltipple-conductor.js')], ['plugin/hooks', path.join(ROOM, 'plugin', 'hooks', 'coaltipple-conductor.js')]];
  const ctx = { live: new Set(), deadlineAt: Date.now() + o.deadlineMs };
  let fx = null;
  const lines = [];
  let deadlineHit = false;
  let rounds = 0;
  try {
    fx = buildFixture();
    console.error(`WITNESS TEMP ${fx.base}`);
    outer: for (const [label, hook] of copies) {
      for (const arm of ['pipe', 'file']) {
        const stat = { n: 0, stalls: 0, longest: 0, first: null, lastBytes: 0 };
        for (let i = 0; i < o.rounds; i++) {
          if (Date.now() >= ctx.deadlineAt) { deadlineHit = true; break; }
          const r = await round(hook, arm, fx, o, ctx);
          if (r.deadline) { deadlineHit = true; break; }
          stat.n++; rounds++;
          stat.longest = Math.max(stat.longest, r.ms);
          stat.lastBytes = r.stdoutBytes;
          if (r.stalled) { stat.stalls++; if (!stat.first) stat.first = r; }
        }
        const f = stat.first;
        lines.push(`WITNESS ${label} ${arm} node=${process.version} platform=${process.platform}-${os.arch()} rounds=${stat.n} stalls=${stat.stalls} longest_ms=${stat.longest} last_stdout_bytes=${stat.lastBytes} parent_write_done_at_stall=${f ? f.parentWriteDone : 'n/a'} child_stdin_handle_active=${f ? f.stdinActive : 'n/a'} report=${f ? f.report : 'n/a'}`);
        if (deadlineHit) break outer;
      }
    }
  } finally {
    for (const c of ctx.live) { try { if (c.exitCode === null) c.kill('SIGKILL'); } catch { /* gone */ } }
    await sleep(300);
    if (fx) {
      try {
        const real = fs.realpathSync.native(fx.base);
        if (real.startsWith(fs.realpathSync.native(os.tmpdir()) + path.sep)) fs.rmSync(fx.base, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
        else console.error(`WITNESS TEMP not removed: ${real} is not under the temp root`);
      } catch (e) { console.error(`WITNESS TEMP not removed: ${e.message}`); }
    }
  }
  for (const l of lines) console.log(l);
  if (deadlineHit) console.log(`WITNESS DEADLINE after ${rounds} rounds`);
}

process.exitCode = 0;
main().catch((e) => { console.log(`WITNESS ERROR ${e && e.message ? e.message : e}`); process.exitCode = 0; });
