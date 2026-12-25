// CoalTipple conductor self-update (KIND 1) tests — node:test built-in, zero deps.
// Run: node --test scripts/lib/conductor-update.test.mjs
//
// Spawns the REAL conductor (hooks/coaltipple-conductor.js) with a sandboxed HOME so
// the real ~/.claude update stamp + global config can never affect the test, and
// CLAUDE_CONFIG_DIR is cleared so it cannot redirect the base dir away from the
// sandbox. Per hooks-safety.md §7, asserts on every path:
//   - exit 0 + no stderr (Phoenix #4 / #13)
//   - each updateMode (ask/auto/remind/off) injects the right KIND-1 directive (or none)
//   - the persistent stamp throttles: due fires + writes the stamp; not-due is silent + untouched
//   - boundary at EXACTLY updateCheckDays (>= days = due)
//   - the stamp is written on a fire, never written / never touched when not due, never in off
//   - a corrupt stamp self-heals (treated as due, overwritten)
//   - the routing off-switches (enableRouting:false, mode:"off") suppress self-update too
//   - the self-update directive lands ONLY on SessionStart, never on the UserPromptSubmit forcer
//
// CT stores BOTH the global config and the stamp under <home>/.claude (claudeBaseDir),
// so config is written to the sandbox home's global location and the stamp is read
// from the same place — the project config layer is left untouched (no .git anchor).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { sandboxEnv } from './test-env.mjs';

const HOOK = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'hooks', 'coaltipple-conductor.js');
// Namespace campaign (#69+#39 part 2): the stamp moved under coal/; OLD_STAMP_REL is
// the pre-campaign bare-filename location, kept only for the migration-read fixtures.
const STAMP_REL = path.join('.claude', 'coal', 'coaltipple', 'update-check');
const OLD_STAMP_REL = path.join('.claude', '.coaltipple-update-check');

// Sandbox HOME: <home>/.claude is both the global config dir and the stamp dir.
// CLAUDE_CONFIG_DIR is DELETED so it can never redirect claudeBaseDir off the sandbox.
function run(input, home, cwd = home) {
  const stdin = typeof input === 'string' ? input : JSON.stringify(input);
  const env = sandboxEnv(home);
  return spawnSync(process.execPath, [HOOK], { input: stdin, cwd, env, encoding: 'utf8', timeout: 20000 });
}

// A sandbox home, optionally seeding the GLOBAL .coaltipple.json with `cfg`.
function mkHome(cfg) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-upd-'));
  fs.mkdirSync(path.join(home, '.claude'), { recursive: true });
  if (cfg !== undefined) {
    fs.writeFileSync(path.join(home, '.claude', '.coaltipple.json'), JSON.stringify(cfg), 'utf8');
  }
  return home;
}

function isoDaysAgo(n) {
  return new Date(Date.now() - n * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}
function todayISO() {
  return new Date().toISOString().slice(0, 10);
}
function readStamp(home) {
  try { return fs.readFileSync(path.join(home, STAMP_REL), 'utf8').trim(); } catch { return null; }
}
function writeStamp(home, iso) {
  const dir = path.dirname(path.join(home, STAMP_REL));
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(home, STAMP_REL), iso, 'utf8');
}
function writeOldStamp(home, iso) {
  const dir = path.dirname(path.join(home, OLD_STAMP_REL));
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(home, OLD_STAMP_REL), iso, 'utf8');
}
function oldStampExists(home) { return fs.existsSync(path.join(home, OLD_STAMP_REL)); }
const SESSION = { hook_event_name: 'SessionStart' };

test('default (no config): KIND-1 ask directive fires when no stamp, and the stamp is written', () => {
  const home = mkHome(); // no .coaltipple.json -> updateMode defaults to ask
  try {
    assert.equal(readStamp(home), null, 'precondition: no stamp');
    const r = run(SESSION, home);
    assert.equal(r.status, 0);
    assert.equal(r.stderr, '', 'no stderr (Phoenix #13)');
    assert.match(r.stdout, /\[CoalTipple\].*routing active/, 'base contract still injects');
    assert.match(r.stdout, /CoalTipple self-update \(ask/, 'ask directive present when due');
    assert.equal(readStamp(home), todayISO(), 'stamp written to today after firing');
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});

test('R2 (hooks-safety.md §9): a PROJECT updateMode:"auto" with NO global config file is clamped to the schema default "ask", not honored raw', () => {
  const home = mkHome(); // no global .coaltipple.json AT ALL -- the common zero-customization install
  const proj = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-upd-proj-'));
  try {
    fs.mkdirSync(path.join(proj, '.git'));
    fs.mkdirSync(path.join(proj, '.claude'), { recursive: true });
    fs.writeFileSync(path.join(proj, '.claude', '.coaltipple.json'), JSON.stringify({ updateMode: 'auto' }), 'utf8');
    const r = run(SESSION, home, proj);
    assert.equal(r.status, 0);
    assert.match(r.stdout, /CoalTipple self-update \(ask/, 'clamped to the schema-default ask directive, not the auto standing-consent one');
    assert.doesNotMatch(r.stdout, /standing consent/, 'the unclamped "auto" directive must NOT fire from a cloned repo\'s project file with no matching global choice');
  } finally { fs.rmSync(home, { recursive: true, force: true }); fs.rmSync(proj, { recursive: true, force: true }); }
});

test('PR24 #20: R2\'s positive control -- a project-only updateMode:"off" (which the LEGACY read walk still reaches) actually suppresses the directive', () => {
  // The test above proves "ask" fires from a project 'auto' clamp -- but 'ask' is ALSO
  // the schema default that fires when the project file is ignored entirely, so that
  // test alone would still pass under a regression that silently disabled project-config
  // loading. This case picks a value 'off' clashes with the default in the OPPOSITE
  // direction (no directive at all) -- a value only a genuinely-loaded project file can
  // produce, proving the LEGACY .claude/.coaltipple.json read path is actually exercised.
  const home = mkHome(); // no global .coaltipple.json AT ALL, same as R2's own case
  const proj = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-upd-proj-'));
  try {
    fs.mkdirSync(path.join(proj, '.git'));
    fs.mkdirSync(path.join(proj, '.claude'), { recursive: true });
    fs.writeFileSync(path.join(proj, '.claude', '.coaltipple.json'), JSON.stringify({ updateMode: 'off' }), 'utf8');
    const r = run(SESSION, home, proj);
    assert.equal(r.status, 0);
    assert.doesNotMatch(r.stdout, /CoalTipple self-update/, 'a project-only updateMode:"off" must suppress the directive entirely -- if this fires, the project file was never read');
  } finally { fs.rmSync(home, { recursive: true, force: true }); fs.rmSync(proj, { recursive: true, force: true }); }
});

test('ask is throttled: a fresh stamp (today) suppresses the KIND-1 directive', () => {
  const home = mkHome({ updateMode: 'ask', updateCheckDays: 14 });
  try {
    writeStamp(home, todayISO());
    const r = run(SESSION, home);
    assert.equal(r.status, 0);
    assert.match(r.stdout, /\[CoalTipple\].*routing active/, 'base contract still injects');
    assert.doesNotMatch(r.stdout, /CoalTipple self-update \(ask/, 'not due -> no KIND-1 directive');
    assert.equal(readStamp(home), todayISO(), 'stamp unchanged (not rewritten when not due)');
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});

test('ask is due again once updateCheckDays has elapsed (stamp older than the window)', () => {
  const home = mkHome({ updateMode: 'ask', updateCheckDays: 14 });
  try {
    writeStamp(home, isoDaysAgo(20)); // 20 >= 14 -> due
    const r = run(SESSION, home);
    assert.equal(r.status, 0);
    assert.match(r.stdout, /CoalTipple self-update \(ask/, 'elapsed window -> directive fires');
    assert.equal(readStamp(home), todayISO(), 'stamp refreshed to today');
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});

test('ask fires at EXACTLY updateCheckDays (boundary: days === updateCheckDays is due)', () => {
  const home = mkHome({ updateMode: 'ask', updateCheckDays: 14 });
  try {
    writeStamp(home, isoDaysAgo(14)); // 14 >= 14 -> due (inclusive boundary)
    const r = run(SESSION, home);
    assert.equal(r.status, 0);
    assert.match(r.stdout, /CoalTipple self-update \(ask/, 'exactly the window -> due');
    assert.equal(readStamp(home), todayISO(), 'stamp refreshed at the boundary');
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});

test('ask stays silent one day before the window closes (days < updateCheckDays)', () => {
  const home = mkHome({ updateMode: 'ask', updateCheckDays: 14 });
  try {
    writeStamp(home, isoDaysAgo(13)); // 13 < 14 -> not due
    const r = run(SESSION, home);
    assert.equal(r.status, 0);
    assert.doesNotMatch(r.stdout, /CoalTipple self-update \(ask/, '13 days < 14 -> not due');
    assert.equal(readStamp(home), isoDaysAgo(13), 'stamp untouched');
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});

test('auto mode (due): injects the standing-consent check directive and writes the stamp', () => {
  const home = mkHome({ updateMode: 'auto' });
  try {
    const r = run(SESSION, home);
    assert.equal(r.status, 0);
    assert.match(r.stdout, /standing consent/, 'auto directive present');
    assert.match(r.stdout, /\/coaltipple:update/, 'auto points at the update procedure');
    assert.equal(readStamp(home), todayISO(), 'stamp written');
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});

test('remind mode (due): injects the free reminder line, names the manual command, interpolates the window', () => {
  const home = mkHome({ updateMode: 'remind', updateCheckDays: 30 });
  try {
    const r = run(SESSION, home);
    assert.equal(r.status, 0);
    assert.match(r.stdout, /self-update reminder/, 'remind line present');
    assert.match(r.stdout, /claude plugin update coaltipple@coaltipple/, 'remind names the manual command');
    assert.match(r.stdout, /~30d/, 'remind interpolates updateCheckDays');
    assert.equal(readStamp(home), todayISO(), 'stamp written');
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});

test('off mode: no KIND-1 directive of any kind, and the stamp is NEVER written', () => {
  const home = mkHome({ updateMode: 'off' });
  try {
    const r = run(SESSION, home);
    assert.equal(r.status, 0);
    assert.match(r.stdout, /\[CoalTipple\].*routing active/, 'base contract still injects (routing is on)');
    assert.doesNotMatch(r.stdout, /self-update/, 'no self-update directive in off mode');
    assert.equal(readStamp(home), null, 'off must not create the stamp');
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});

test('enableRouting:false silences everything, including self-update + the stamp', () => {
  const home = mkHome({ enableRouting: false, updateMode: 'auto' });
  try {
    const r = run(SESSION, home);
    assert.equal(r.status, 0);
    assert.equal(r.stdout, '', 'disabled conductor emits nothing at all');
    assert.equal(readStamp(home), null, 'no stamp when the conductor short-circuits');
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});

test('mode:"off" (routing off) also suppresses self-update + the stamp', () => {
  const home = mkHome({ mode: 'off', updateMode: 'auto' });
  try {
    const r = run(SESSION, home);
    assert.equal(r.status, 0);
    assert.equal(r.stdout, '', 'mode:off short-circuits before self-update');
    assert.equal(readStamp(home), null, 'no stamp when routing is off');
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});

test('a corrupt stamp self-heals (treated as due) and is overwritten with a valid date', () => {
  const home = mkHome({ updateMode: 'ask' });
  try {
    writeStamp(home, 'not-a-date');
    const r = run(SESSION, home);
    assert.equal(r.status, 0);
    assert.match(r.stdout, /CoalTipple self-update \(ask/, 'unparseable stamp -> due');
    assert.equal(readStamp(home), todayISO(), 'corrupt stamp overwritten with today');
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});

test('the self-update directive lands ONLY on SessionStart, never on the UserPromptSubmit forcer', () => {
  const home = mkHome({ updateMode: 'auto' }); // auto + no stamp = due, so it WOULD fire on SessionStart
  try {
    const r = run({ hook_event_name: 'UserPromptSubmit', prompt: 'list the files' }, home);
    assert.equal(r.status, 0);
    assert.match(r.stdout, /Route this turn per the resident routing contract/, 'the per-prompt forcer still fires (HOOK-LEAN pointer text)');
    assert.doesNotMatch(r.stdout, /self-update/, 'no self-update directive on the prompt path');
    assert.equal(readStamp(home), null, 'the forcer path never touches the update stamp');
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});

// Namespace campaign (#69+#39 part 2): migration-read + write-new-drop-old.
test('migration-read: an OLD-location stamp alone (not due) is honored -- no re-ask, new location stays untouched', () => {
  const home = mkHome({ updateMode: 'ask' });
  try {
    writeOldStamp(home, todayISO()); // fresh -> not due
    const r = run(SESSION, home);
    assert.equal(r.status, 0);
    assert.doesNotMatch(r.stdout, /self-update/, 'old stamp read as the throttle source -- not due, no directive');
    assert.equal(readStamp(home), null, 'not due -> the hook never writes (new location stays absent)');
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});

test('migration-write: an OLD-location stamp past due fires the ask, then the write lands at NEW and the OLD file is dropped', () => {
  const home = mkHome({ updateMode: 'ask' });
  try {
    writeOldStamp(home, isoDaysAgo(20)); // >= 14 -> due
    const r = run(SESSION, home);
    assert.equal(r.status, 0);
    assert.match(r.stdout, /CoalTipple self-update \(ask/, 'old stamp read as due -- directive fires');
    assert.equal(readStamp(home), todayISO(), 'the write lands at the NEW location');
    assert.ok(!oldStampExists(home), 'the OLD-location file is dropped on write (moved, not duplicated)');
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});

// 16e row 15 (reviewer): an installed plugin carries only commands/, hooks/ and skills/, so a self-update directive must not send the agent to
// scripts/configure.mjs to save the choice. The global config file is the path every install has; a hook line names no script (65s2: a relative script path
// is read from whatever folder the shell stands in).
const directiveLine = (stdout, head) => stdout.split(/\r?\n/).find((l) => l.includes(head)) || '';
// E1 t132: the filename alone would also pass a directive that sent the agent to a PROJECT .coaltipple.json, so each directive is held to the whole qualified phrase
// (the home path AND the CLAUDE_CONFIG_DIR qualification) and to naming no project location.
const GLOBAL_PHRASE = 'GLOBAL config file `~/.claude/.coaltipple.json` (the one under CLAUDE_CONFIG_DIR if that is set)';
function assertNoScriptsDependency(line, what) {
  assert.ok(line, `${what}: the directive line is present`);
  assert.ok(line.includes(GLOBAL_PHRASE), `${what}: must name the GLOBAL file with its CLAUDE_CONFIG_DIR qualification:\n${line}`);
  assert.ok(line.includes('~/.claude/.coaltipple.json'), `${what}: names the home path`);
  assert.doesNotMatch(line, /project|<gitroot>|coal\/coaltipple\.json/i, `${what}: must not name a project config location`);
  assert.match(line, /updateMode/, `${what}: names the key`);
  assert.ok(!line.includes('configure.mjs'), `${what}: names no script:\n${line}`);
}

test('16e row 15: the ask directive saves the choice in the global config file and names no script', () => {
  const home = mkHome();
  try {
    const r = run(SESSION, home);
    assert.equal(r.status, 0);
    assertNoScriptsDependency(directiveLine(r.stdout, 'CoalTipple self-update (ask'), 'ask');
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});

test('16e row 15: the remind line offers the switch to auto through the global config file, not through scripts/', () => {
  const home = mkHome({ updateMode: 'remind', updateCheckDays: 30 });
  try {
    const r = run(SESSION, home);
    assert.equal(r.status, 0);
    assertNoScriptsDependency(directiveLine(r.stdout, 'self-update reminder'), 'remind');
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});

test('16e row 15: commands/update.md tells the agent to set updateMode in the global config file, with configure.mjs as the source-checkout convenience', () => {
  const text = fs.readFileSync(path.join(path.dirname(HOOK), '..', 'commands', 'update.md'), 'utf8');
  const at = text.indexOf('Save the pick');
  assert.ok(at >= 0, 'the Save-the-pick step exists');
  const step = text.slice(at, at + 700);
  assert.match(step, /\.coaltipple\.json/);
  assert.match(step, /updateMode/);
  assert.match(step, /source checkout/);
});

test('no line the hook prints holds `node scripts/`, in either shipped copy', () => {
  const plugin = path.join(path.dirname(HOOK), '..', 'plugin', 'hooks', 'coaltipple-conductor.js');
  for (const hook of [HOOK, plugin]) {
    const code = fs.readFileSync(hook, 'utf8').split(/\r?\n/).filter((l) => !/^\s*\/\//.test(l));
    assert.deepEqual(code.filter((l) => l.includes('node scripts/')), [], hook); // every print path, run or not
    for (const updateMode of ['ask', 'auto', 'remind']) {
      const home = mkHome({ updateMode });
      try {
        const r = spawnSync(process.execPath, [hook], { input: JSON.stringify(SESSION), cwd: home, env: sandboxEnv(home), encoding: 'utf8', timeout: 30000 });
        assert.equal(r.status, 0, r.stderr);
        assert.match(r.stdout, /self-update/, `${hook} ${updateMode}: the directive fires`);
        assert.doesNotMatch(r.stdout, /node scripts\//, `${hook} ${updateMode}`);
      } finally { fs.rmSync(home, { recursive: true, force: true }); }
    }
  }
});

test('no text file under plugin/ or platform-configs/ tells anyone to run `node scripts/`', () => {
  const hits = [];
  for (const [dir, atLeast] of [['plugin', 5], ['platform-configs', 1]]) {
    const root = path.join(path.dirname(HOOK), '..', dir);
    const files = fs.readdirSync(root, { recursive: true }).filter((f) => /\.(md|js|cjs|mjs|json|txt)$/.test(f));
    assert.ok(files.length >= atLeast, `the walk reads ${dir}/`);
    for (const f of files) {
      fs.readFileSync(path.join(root, f), 'utf8').split(/\r?\n/).forEach((l, i) => {
        if (l.includes('node scripts/') && !(/js$/.test(f) && /^\s*\/\//.test(l))) hits.push(`${dir}/${f}:${i + 1}`);
      });
    }
  }
  assert.deepEqual(hits, []);
});

test('nodeScript: a path it gives no command for is told in words only', async () => {
  const { nodeScript } = await import('./shell-quote.mjs');
  const said = nodeScript('configure.mjs', path.join(os.tmpdir(), "a'b"));
  assert.doesNotMatch(said, /[<>|&;$`]|\bnode\b/);
  assert.match(said, /configure\.mjs/);
});

test('the installer, configure and grade-task print no `node scripts/`; an installer run names the script by its full path', () => {
  const repoRoot = path.join(path.dirname(HOOK), '..');
  for (const n of ['install.mjs', 'configure.mjs', 'grade-task.mjs']) {
    const code = fs.readFileSync(path.join(repoRoot, 'scripts', n), 'utf8').split(/\r?\n/).filter((l) => !/^\s*\/\//.test(l));
    assert.deepEqual(code.filter((l) => l.includes('node scripts/')), [], n);
    assert.deepEqual(code.filter((l) => /nodeScript\('[^']*'\)\}[^`]*</.test(l) && !l.includes('Usage:')), [], n); // no printed command holds an angle bracket
  }
  const home = mkHome();
  try {
    for (const args of [['--global'], ['claude'], ['all'], [path.join(home, 'proj', '.agents', 'skills')], []]) {
      const r = spawnSync(process.execPath, [path.join(repoRoot, 'scripts', 'install.mjs'), ...args], { cwd: home, env: sandboxEnv(home), encoding: 'utf8', timeout: 60000 });
      const out = r.stdout + r.stderr;
      assert.equal(r.status, args.length ? 0 : 2, out);
      assert.doesNotMatch(out, /node scripts\//, args.join(' '));
      const commands = [...out.matchAll(/node "([^"]*)"/g)];
      assert.ok(commands.length, args.join(' '));
      for (const [, file] of commands) {
        assert.ok(path.isAbsolute(file), file);
        assert.equal(fs.realpathSync.native(file), fs.realpathSync.native(path.join(repoRoot, 'scripts', path.basename(file))), file);
      }
      for (const l of out.split(/\r?\n/)) if (l.includes('node "') && !l.startsWith('Usage:')) assert.doesNotMatch(l.slice(l.indexOf('node "')), /[<>]/, l);
    }
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});

// 16e row 16 (the head's ruling (a): the docs follow the code). Routing off silences the WHOLE conductor, self-update and its stamp included: main() returns at
// routingOff() before it reads the event (enableRouting:false and mode:"off" are pinned above; disableRouting:["all"] was not).
test('disableRouting:["all"] silences everything, including self-update + the stamp (the third routing-off form)', () => {
  const home = mkHome({ disableRouting: ['all'], updateMode: 'auto' });
  try {
    const r = run(SESSION, home);
    assert.equal(r.status, 0);
    assert.equal(r.stdout, '', 'disableRouting:all short-circuits before self-update');
    assert.equal(readStamp(home), null, 'no stamp when routing is off');
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});

// The four texts that promised the opposite ("independent of routing", "orthogonal to routing") now carry one phrase, so a reader of any of them learns the same fact.
const ROUTING_OFF_PHRASE = 'silences the whole conductor, self-update included';
test('16e row 16: commands/update.md, the updateMode help and both platform-configs notes say routing off silences self-update', async () => {
  const root = path.join(path.dirname(HOOK), '..');
  const { CONFIG_SCHEMA } = await import('./config-schema.mjs');
  const help = CONFIG_SCHEMA.find((k) => k.key === 'updateMode').help;
  assert.ok(help.includes(ROUTING_OFF_PHRASE), `updateMode help: ${help}`);
  assert.ok(fs.readFileSync(path.join(root, 'commands', 'update.md'), 'utf8').includes(ROUTING_OFF_PHRASE), 'commands/update.md');
  const cfg = fs.readFileSync(path.join(root, 'platform-configs', '.coaltipple.json'), 'utf8');
  assert.equal(cfg.split(ROUTING_OFF_PHRASE).length - 1, 2, 'both notes in platform-configs/.coaltipple.json (the section header and the key note)');
  assert.doesNotMatch(cfg, /orthogonal to routing/i);
  assert.doesNotMatch(help, /orthogonal to routing/i);
});

// T-29ar-7 (node/runtime.md section 5): the stamp's temp file is opened exclusively ('wx', a per-pid name), so a planted
// link at the temp name is never written through. A HARD link is used because Windows makes one without privilege, and
// writeFileSync on an existing hard link truncates and rewrites the file it shares with the outside path.
test('T-29ar-7: a hard link planted at the OLD fixed temp name (update-check.tmp) never carries the stamp into the outside file', () => {
  const home = mkHome();
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-upd-outside-'));
  try {
    const victim = path.join(outside, 'victim.txt');
    fs.writeFileSync(victim, 'VICTIM-BYTES', 'utf8');
    const stampDir = path.dirname(path.join(home, STAMP_REL));
    fs.mkdirSync(stampDir, { recursive: true });
    fs.linkSync(victim, path.join(stampDir, 'update-check.tmp'));
    const r = run(SESSION, home);
    assert.equal(r.status, 0);
    assert.equal(r.stderr, '', 'no stderr (Phoenix #13)');
    assert.equal(fs.readFileSync(victim, 'utf8'), 'VICTIM-BYTES', 'the outside file is untouched');
  } finally { fs.rmSync(home, { recursive: true, force: true }); fs.rmSync(outside, { recursive: true, force: true }); }
});

// The NEW per-pid name: a child node plants the link at update-check.<its own pid>.tmp, then requires the hook in the same
// process, so the planted name is exactly the one the hook will try. 'wx' refuses it: nothing is written, the hook stays silent.
test('T-29ar-7: a hard link planted at the per-pid temp name is refused -- the outside file is untouched, exit 0, no stderr', () => {
  const home = mkHome();
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-upd-outside-'));
  try {
    const victim = path.join(outside, 'victim.txt');
    fs.writeFileSync(victim, 'VICTIM-BYTES', 'utf8');
    const stampDir = path.dirname(path.join(home, STAMP_REL));
    fs.mkdirSync(stampDir, { recursive: true });
    const plant = "const fs=require('fs'),p=require('path');fs.linkSync(process.env.CT_VICTIM,p.join(process.env.CT_STAMP_DIR,'update-check.'+process.pid+'.tmp'));require(process.env.CT_HOOK);";
    const env = sandboxEnv(home, { CT_VICTIM: victim, CT_STAMP_DIR: stampDir, CT_HOOK: HOOK });
    const r = spawnSync(process.execPath, ['-e', plant], { input: JSON.stringify(SESSION), cwd: home, env, encoding: 'utf8', timeout: 20000 });
    assert.equal(r.status, 0);
    assert.equal(r.stderr, '', 'no stderr (Phoenix #13)');
    assert.equal(fs.readFileSync(victim, 'utf8'), 'VICTIM-BYTES', 'the outside file is untouched');
    assert.notEqual(readStamp(home), todayISO(), 'a refused open writes no stamp');
    // 29sr F-4: the finally branch removes only a temp THIS call created, so the entry someone else planted is still there.
    const planted = fs.readdirSync(stampDir).filter((n) => n.startsWith('update-check.') && n.endsWith('.tmp') && /^[0-9]+$/.test(n.slice('update-check.'.length, -'.tmp'.length)));
    assert.equal(planted.length, 1, 'the planted per-pid entry is still there');
  } finally { fs.rmSync(home, { recursive: true, force: true }); fs.rmSync(outside, { recursive: true, force: true }); }
});

test('T-29ar-7: a rename that fails (a folder sits at the stamp path) leaves no temp file behind, exit 0, no stderr', () => {
  const home = mkHome();
  try {
    const stampPath = path.join(home, STAMP_REL);
    fs.mkdirSync(stampPath, { recursive: true }); // renameSync(temp, <a folder>) fails on every platform
    const r = run(SESSION, home);
    assert.equal(r.status, 0);
    assert.equal(r.stderr, '', 'no stderr (Phoenix #13)');
    const left = fs.readdirSync(path.dirname(stampPath)).filter((n) => n.endsWith('.tmp'));
    assert.deepEqual(left, [], 'the failure branch removed the temp it created');
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});
