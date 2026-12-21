// A stall reporter for a test that spawns a hook with spawnSync: spawnSync blocks its caller's event loop, so a watcher has to be a process of its own.
// The watchdog polls the children of a parent pid with ps (a reading, never a stop). For the first child whose command holds the hook path and that has run longer
// than --after-ms, it records ONCE: the child's ps row, lsof of the child and of the parent where lsof exists, the load, and a Node diagnostic report taken by
// SIGUSR2 sent to THAT child's own pid. It writes one JSON line to --out (temp, then rename) and keeps checking the parent until --deadline-ms or until the parent is gone.
// It signals no process but that one child, never kills it, and ALWAYS exits 0 (a top-level catch; no process.exit()). Where there is no SIGUSR2 or no ps (Windows) it
// writes nothing and ends at once; a caller says "reporter skipped" itself, through reporterSkipReason().
// Usage: node stall-watchdog.mjs --parent <pid> --match <hook path> --after-ms 20000 --out <file> --deadline-ms <n> --report-dir <dir>
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMainModule } from './is-main.mjs';

// One -o per column: on macOS (BSD ps) the text after an = runs to the end of the argument, so a comma list would make one column. wchan is read apart (it can be blank, which would shift the columns).
const PS_ARGS = ['-ww', '-A', '-o', 'pid=', '-o', 'ppid=', '-o', 'stat=', '-o', 'etime=', '-o', 'command='];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// null where a reporter can run, else the reason it cannot (said by the caller as "reporter skipped: <reason>").
export function reporterSkipReason() {
  if (os.constants.signals.SIGUSR2 === undefined) return `no SIGUSR2 on ${process.platform}`;
  try { execFileSync('ps', ['-ww', '-A', '-o', 'pid='], { timeout: 5000, stdio: 'ignore' }); } catch { return 'no ps on this platform'; }
  return null;
}

// "[[dd-]hh:]mm:ss" to milliseconds; NaN where it cannot be read.
export function etimeMs(s) {
  const m = /^(?:(\d+)-)?(?:(\d+):)?(\d+):(\d+)$/.exec(String(s).trim());
  if (!m) return NaN;
  return ((Number(m[1] || 0) * 24 + Number(m[2] || 0)) * 60 + Number(m[3])) * 60000 + Number(m[4]) * 1000;
}

export function parsePs(text) {
  const rows = [];
  for (const line of String(text).split(/\r?\n/)) {
    const m = /^\s*(\d+)\s+(\d+)\s+(\S+)\s+(\S+)\s+(.*)$/.exec(line);
    if (m) rows.push({ pid: Number(m[1]), ppid: Number(m[2]), stat: m[3], etime: m[4], command: m[5], row: line.trim() });
  }
  return rows;
}

// A report file of this pid: the pid is a WHOLE dot-separated field of the name (report.<date>.<time>.<pid>.<n>.<n>.json), never a substring of one.
export function newestReportOf(dir, pid) {
  let names = [];
  try { names = fs.readdirSync(dir).filter((f) => f.startsWith('report.') && f.endsWith('.json') && f.split('.').includes(String(pid))); } catch { return null; }
  let best = null;
  for (const f of names) {
    try { const mt = fs.statSync(path.join(dir, f)).mtimeMs; if (!best || mt > best.mt) best = { f, mt }; } catch { /* gone */ }
  }
  return best ? path.join(dir, best.f) : null;
}

export function readReport(file) {
  try {
    const r = JSON.parse(fs.readFileSync(file, 'utf8'));
    const raw = Array.isArray(r.javascriptStack && r.javascriptStack.stack) ? r.javascriptStack.stack : [];
    const frames = raw.map((x) => String(x).trim()).filter((x) => x && x !== 'Unavailable.').slice(0, 6);
    const libuv = Array.isArray(r.libuv) ? r.libuv : [];
    // The stdin handle is named only when the report carries an fd field: an entry whose fd is 0. Else it is unknown, and says why.
    const withFd = libuv.filter((h) => h && h.fd !== undefined);
    const fd0 = withFd.find((h) => Number(h.fd) === 0);
    let stdin;
    if (fd0) stdin = `fd0 ${fd0.type || '?'} ${fd0.is_active ? 'active' : 'inactive'}`;
    else if (withFd.length) stdin = 'unknown: the report names other fds but not fd 0';
    else stdin = 'unknown: the report carries no fd field';
    return { report: frames.length ? frames.join(' | ') : 'empty-stack', frames, stdin };
  } catch { return null; }
}

function lsofOf(pid) {
  try { return { ok: true, text: execFileSync('lsof', ['-n', '-p', String(pid)], { timeout: 5000, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 8 * 1024 * 1024 }) }; } catch (e) { return { ok: false, absent: e && e.code === 'ENOENT' }; }
}

// The lines of an lsof listing for fd 0, 1 and 2 (the FD column is the fourth).
function stdFds(text) {
  return text.split(/\r?\n/).filter((l) => /^\S+\s+\d+\s+\S+\s+[012][urw]?\s/.test(l)).map((l) => l.trim().replace(/\s+/g, ' ').slice(0, 200));
}

// The SIDE, from what was captured only:
//   child-exited-unreaped  the child's ps stat starts with Z (it ended; its parent has not collected it)
//   child-reading-no-eof   the child is not a zombie and either its report's stack holds readStdin, readFileSync or readSync, or (no usable stack) its fd 0 is still open
//                          in lsof and the parent still holds the other end of that socket or pipe
//   child-busy             a report with a JavaScript stack that holds no stdin read
//   unknown                anything else, including every case where the capture is missing
export function sideOf({ stat, frames, fd0Open, parentEndOpen }) {
  if (/^Z/.test(stat)) return 'child-exited-unreaped';
  const stack = Array.isArray(frames) ? frames : [];
  if (stack.length) return stack.some((f) => /readStdin|readFileSync|readSync/.test(f)) ? 'child-reading-no-eof' : 'child-busy';
  if (fd0Open && parentEndOpen === 'yes') return 'child-reading-no-eof';
  return 'unknown';
}

function parseArgs(argv) {
  const o = { parent: NaN, match: '', afterMs: 20000, out: '', deadlineMs: 0, reportDir: '' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]; const v = argv[i + 1];
    if (a === '--parent') { o.parent = Number(v); i++; }
    else if (a === '--match') { o.match = String(v || ''); i++; }
    else if (a === '--after-ms') { o.afterMs = Number(v); i++; }
    else if (a === '--out') { o.out = String(v || ''); i++; }
    else if (a === '--deadline-ms') { o.deadlineMs = Number(v); i++; }
    else if (a === '--report-dir') { o.reportDir = String(v || ''); i++; }
    else return null;
  }
  if (!Number.isInteger(o.parent) || o.parent < 1 || !o.match || !o.out || !o.reportDir) return null;
  if (!Number.isFinite(o.afterMs) || o.afterMs < 0 || !Number.isFinite(o.deadlineMs) || o.deadlineMs < 1) return null;
  return o;
}

const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e && e.code === 'EPERM'; } };

async function capture(o, child) {
  let wchan = 'unknown';
  try { wchan = execFileSync('ps', ['-o', 'wchan=', '-p', String(child.pid)], { timeout: 5000, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() || 'blank'; } catch { /* the child may have ended */ }
  const out = { pid: child.pid, ps: child.row, wchan, signal: 'SIGUSR2', load: os.loadavg().map((x) => Math.round(x * 100) / 100) };
  const cl = lsofOf(child.pid); const pl = lsofOf(o.parent);
  out.lsof = cl.ok || pl.ok ? 'lsof read' : 'lsof absent';
  out.childFds = cl.ok ? stdFds(cl.text) : [];
  out.parentFds = pl.ok ? stdFds(pl.text) : [];
  // The child's fd 0 is a unix socket or a pipe: its peer's address is named in the child's line (->0x...). The parent holds the other end while a line of its own lsof names that address.
  const fd0 = out.childFds.find((l) => /^\S+ \d+ \S+ 0[urw]? /.test(l));
  let parentEnd = 'unknown';
  if (fd0 && pl.ok) {
    const tokens = fd0.replaceAll('->', ' ').split(' ').filter((w) => w.startsWith('0x') && w.length > 2);
    // A match proves the parent holds the other end; no match proves nothing (Linux lsof names no peer for a socketpair), so it stays unknown, never no.
    parentEnd = tokens.length && pl.text.split(/\r?\n/).some((l) => tokens.some((t) => l.includes(t))) ? 'yes' : 'unknown';
  }
  out.parentWriteEnd = parentEnd;
  try { process.kill(child.pid, 'SIGUSR2'); } catch { out.signal = 'SIGUSR2 not delivered'; }
  await sleep(2000);
  const file = newestReportOf(o.reportDir, child.pid);
  const rep = file ? readReport(file) : null;
  out.report = rep ? rep.report : 'absent';
  out.stdin = rep ? rep.stdin : 'unknown: no report';
  out.side = sideOf({ stat: child.stat, frames: rep ? rep.frames : [], fd0Open: Boolean(fd0), parentEndOpen: parentEnd });
  return out;
}

export async function runWatchdog(argv) {
  const o = parseArgs(argv);
  if (!o || reporterSkipReason()) return;
  const stop = Date.now() + o.deadlineMs;
  let done = false;
  while (Date.now() < stop && alive(o.parent)) {
    if (!done) {
      let rows = [];
      try { rows = parsePs(execFileSync('ps', PS_ARGS, { timeout: 5000, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 16 * 1024 * 1024 })); } catch { rows = []; }
      const hit = rows.find((r) => r.ppid === o.parent && r.pid !== process.pid && r.command.includes(o.match) && etimeMs(r.etime) >= o.afterMs);
      if (hit) {
        const line = JSON.stringify(await capture(o, hit));
        const tmp = `${o.out}.${process.pid}.tmp`;
        try { fs.writeFileSync(tmp, line + '\n'); fs.renameSync(tmp, o.out); } catch { try { fs.rmSync(tmp, { force: true }); } catch { /* none */ } }
        done = true;
      }
    }
    await sleep(1000);
  }
}

// What a caller (the point-5 cell) needs: the node flags that make a hook child answer SIGUSR2 with a report, the line the watchdog wrote, and the stop.
export function startStallReporter(opts) {
  // Whatever fails while starting, the caller's test runs as it did: the reporter is skipped, saying why.
  try { return startReporter(opts); } catch (e) { const why = `could not start: ${e && e.message}`; return { skipped: why, hookArgs: [], describe: () => `reporter skipped: ${why}`, stop: async () => {} }; }
}

function startReporter({ hook, deadlineMs, afterMs = 20000 }) {
  const reason = reporterSkipReason();
  if (reason) return { skipped: reason, hookArgs: [], describe: () => `reporter skipped: ${reason}`, stop: async () => {} };
  const dir = fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()), 'ct-stallrep-'));
  const outFile = path.join(dir, 'stall-line.json');
  const watchdog = spawn(process.execPath, ['--max-old-space-size=128', fileURLToPath(import.meta.url), '--parent', String(process.pid), '--match', hook, '--after-ms', String(afterMs), '--out', outFile, '--deadline-ms', String(deadlineMs), '--report-dir', dir], { stdio: 'ignore', detached: false });
  const ended = new Promise((r) => { watchdog.on('exit', r); watchdog.on('error', r); });
  return {
    skipped: null,
    hookArgs: ['--report-on-signal', '--report-signal=SIGUSR2', `--report-directory=${dir}`],
    describe: () => {
      try { return `reporter: ${fs.readFileSync(outFile, 'utf8').trim()}`; } catch { return `reporter: no stall seen at ${afterMs / 1000} s`; }
    },
    // Stops its own watchdog by its own handle (never by pattern), waits a bound, then removes the folder it made after reading its realpath under the temp root.
    stop: async () => {
      if (watchdog.exitCode === null && watchdog.signalCode === null) { try { watchdog.kill(); } catch { /* gone */ } }
      await Promise.race([ended, sleep(5000)]);
      if (watchdog.exitCode === null && watchdog.signalCode === null) { try { watchdog.kill('SIGKILL'); } catch { /* gone */ } await Promise.race([ended, sleep(5000)]); }
      try {
        const real = fs.realpathSync.native(dir);
        if (real.startsWith(fs.realpathSync.native(os.tmpdir()) + path.sep)) fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
      } catch { /* nothing to remove */ }
    },
  };
}

// Run as a program, it always ends 0; imported, it sets nothing on the importer.
if (isMainModule(import.meta.url)) { process.exitCode = 0; runWatchdog(process.argv.slice(2)).catch(() => {}); }
