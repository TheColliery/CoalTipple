// Which folder is the project, as this repository's own programs see it: the hook from each shipped copy, configure.mjs, install.mjs.
// Outside home a .git above the start folder counts only when it is yours; inside home the walk stops at home.
// Every home and project here is made up, under the OS temp folder. Run: node --test project-root-room.test.mjs
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { sandboxEnv } from './test-env.mjs';
import { findGitRoot } from './config-load.mjs';

const { preloadOptions, withOptions } = createRequire(import.meta.url)('./owner-stand-in.cjs');
const ROOM = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const HOOKS = [path.join(ROOM, 'hooks', 'coaltipple-conductor.js'), path.join(ROOM, 'plugin', 'hooks', 'coaltipple-conductor.js')];
const CANON = path.join('.claude', 'coal', 'coaltipple.json');
const OTHER = 2000;
// One config file per level, each of which the SessionStart report names differently when it is read.
const OUTER_CFG = ['.coaltipple.json', '{}', 'LEGACY: .coaltipple.json is read'];
const MID_CFG = [path.join('.gemini', 'coal', 'coaltipple.json'), '[', 'UNREADABLE: .gemini/coal/coaltipple.json'];
const START_CFG = [path.join('.claude', '.coaltipple.json'), '{}', 'LEGACY: .claude/.coaltipple.json is read'];
const HAS_UID = typeof process.getuid === 'function';

const fwd = (p) => p.split('\\').join('/');
function mkdir(...parts) { const d = path.join(...parts); fs.mkdirSync(d, { recursive: true }); return d; }
function cfg(dir, [rel, text]) { mkdir(path.dirname(path.join(dir, rel))); fs.writeFileSync(path.join(dir, rel), text); }
function sandbox(t, parent = os.tmpdir()) {
  const base = fs.realpathSync.native(fs.mkdtempSync(path.join(parent, 'ct-root-')));
  t.after(() => fs.rmSync(base, { recursive: true, force: true, maxRetries: 5 }));
  return base;
}
// base/home is the made-up home; base/outer/mid/start is outside it.
function outside(t, { git, midName = 'mid' } = {}) {
  const base = sandbox(t);
  const home = mkdir(base, 'home');
  const outer = mkdir(base, 'outer');
  const mid = mkdir(outer, midName);
  const start = mkdir(mid, 'start');
  if (git === 'mid') mkdir(mid, '.git');
  return { base, home, outer, mid, start };
}
function envFor(base, home, uids) {
  const env = sandboxEnv(home);
  if (!uids) return env;
  return withOptions(env, preloadOptions(mkdir(base, 'preload'), { uids }));
}
const theirs = (dir) => ({ [fwd(dir)]: OTHER, [fwd(path.join(dir, '.git'))]: OTHER });
function run(args, cwd, env, input) {
  const r = spawnSync(process.execPath, args, { cwd, env, input, encoding: 'utf8', timeout: 30000 });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout;
}
const session = (hook, cwd, env, event = 'SessionStart') => run([hook], cwd, env, JSON.stringify({ hook_event_name: event, prompt: 'hello' }));
// Where `configure --project` writes, when no level holds a config yet.
function configuredAt(cwd, env, candidates) {
  run([path.join(ROOM, 'scripts', 'configure.mjs'), '--project', '--mode', 'delegation'], cwd, env);
  const hit = candidates.filter((d) => fs.existsSync(path.join(d, CANON)));
  for (const d of hit) fs.rmSync(path.join(d, CANON));
  return hit;
}

test('outside home, a config above the start folder with no .git is not read; the start folder\'s is', (t) => {
  const { base, home, outer, mid, start } = outside(t);
  const env = envFor(base, home);
  assert.deepEqual(configuredAt(start, env, [outer, mid, start]), [start]);
  cfg(outer, OUTER_CFG);
  cfg(start, START_CFG);
  for (const hook of HOOKS) {
    const out = session(hook, start, env);
    assert.ok(out.includes(START_CFG[2]), hook);
    assert.ok(!out.includes(OUTER_CFG[2]) && !out.includes('NOT READ'), hook);
  }
});

test('outside home, your own .git below a config is the project folder, and nothing new is said', (t) => {
  const { base, home, outer, mid, start } = outside(t, { git: 'mid' });
  const env = envFor(base, home, {});
  assert.deepEqual(configuredAt(start, env, [outer, mid, start]), [mid]);
  cfg(outer, OUTER_CFG);
  cfg(mid, MID_CFG);
  for (const hook of HOOKS) {
    const out = session(hook, start, env);
    assert.ok(out.includes(MID_CFG[2]), hook);
    assert.ok(!out.includes(OUTER_CFG[2]) && !out.includes('NOT READ'), hook);
  }
});

function passedOver(t, uidsFor) {
  const layout = outside(t, { git: 'mid', midName: 'mid' + String.fromCharCode(0x2028) + 'x' });
  const { base, home, outer, mid, start } = layout;
  const env = envFor(base, home, uidsFor && uidsFor(layout));
  assert.deepEqual(configuredAt(start, env, [outer, mid, start]), [start]);
  cfg(mid, MID_CFG);
  cfg(start, START_CFG);
  for (const hook of HOOKS) {
    const out = session(hook, start, env);
    assert.ok(out.includes(START_CFG[2]) && !out.includes(MID_CFG[2]), hook);
    const notices = out.split('\n').filter((l) => l.includes('NOT READ:'));
    assert.equal(notices.length, 1, hook);
    const printed = JSON.stringify(start).split(String.fromCharCode(0x2028)).join('\\u2028'); // the path, JSON-quoted, the separator written as an escape
    assert.ok(notices[0].includes('has a .git but could not be confirmed as yours') && notices[0].includes(`the project folder is now ${printed}.`), notices[0]);
    assert.ok(/NOT READ: "/.test(notices[0]) && notices[0].includes(' has a .git but could not be confirmed as yours'), 'the first path is quoted');
    assert.ok(!out.includes(String.fromCharCode(0x2028)), 'a folder name stays on one line');
    const turn = session(hook, start, env, 'UserPromptSubmit');
    assert.ok(turn.includes('[CoalTipple] Route this turn') && !turn.includes('NOT READ'), 'said at session start only');
  }
}

test('outside home, a .git above the start folder that is not yours does not mark the project, and the session says so', (t) => {
  passedOver(t, ({ mid }) => theirs(mid));
});

test('where no owner can be read, a .git above the start folder does not mark the project (no stand-in)', { skip: HAS_UID && 'this platform reports a file owner' }, (t) => {
  passedOver(t, null);
});

// base/.git and base/.coaltipple.json sit ABOVE home.
function aboveHome(t, homeName = 'home') {
  const base = sandbox(t);
  const home = mkdir(base, homeName);
  mkdir(base, '.git');
  cfg(base, OUTER_CFG);
  return { base, home };
}

test('inside home, a .git of yours above home does not mark the project, and the config there is not read', (t) => {
  const { base, home } = aboveHome(t);
  const start = mkdir(home, 'sub');
  const env = envFor(base, home, {});
  assert.deepEqual(configuredAt(start, env, [base, home, start]), [start]);
  for (const hook of HOOKS) {
    const out = session(hook, start, env);
    assert.ok(out.includes('[CoalTipple]') && !out.includes(OUTER_CFG[2]) && !out.includes('NOT READ'), hook);
  }
});

test('a session started AT home reads home\'s config, never one above it', (t) => {
  const { base, home } = aboveHome(t);
  cfg(home, MID_CFG); // not START_CFG: at home, .claude/.coaltipple.json is your own global file, never a project's (own-global-legacy.test.mjs)
  const env = envFor(base, home, {});
  for (const hook of HOOKS) {
    const out = session(hook, home, env);
    assert.ok(out.includes(MID_CFG[2]) && !out.includes(OUTER_CFG[2]) && !out.includes('NOT READ'), hook);
  }
});

// HOME spelled another way still counts as home: inside it a .git marks with no owner read, and nothing above it is read.
function otherSpelling(t, { base, home }, alias) {
  mkdir(home, 'proj', '.git');
  cfg(path.join(home, 'proj'), START_CFG);
  const inProject = mkdir(home, 'proj', 'sub');
  const loose = mkdir(home, 'loose');
  const env = envFor(base, alias);
  for (const hook of HOOKS) {
    assert.ok(session(hook, inProject, env).includes(START_CFG[2]), hook);
    const out = session(hook, loose, env);
    assert.ok(out.includes('[CoalTipple]') && !out.includes(OUTER_CFG[2]), hook);
  }
}

test('home reached through a junction or link is still home', (t) => {
  const layout = aboveHome(t);
  const link = path.join(layout.base, 'home-link');
  try { fs.symlinkSync(layout.home, link, 'junction'); } catch (e) { t.skip('no link can be made on this volume: ' + e.code); return; }
  otherSpelling(t, layout, link);
});

function shortName(dir) {
  if (process.platform !== 'win32') return null;
  const r = spawnSync('cmd', ['/d', '/c', `for %A in ("${dir}") do @echo %~sA`], { encoding: 'utf8', timeout: 15000, windowsVerbatimArguments: true });
  const short = (r.stdout || '').trim();
  return short && short.toLowerCase() !== dir.toLowerCase() && fs.existsSync(short) ? short : null;
}

test('home given by its 8.3 name is still home', (t) => {
  const layout = aboveHome(t, 'home-with-a-long-folder-name');
  const short = shortName(layout.home);
  if (!short) { t.skip('this volume gives no 8.3 name'); return; }
  otherSpelling(t, layout, short);
});

test('a start on another drive than home follows the outside-home rule', (t) => {
  const own = path.parse(fs.realpathSync.native(os.tmpdir())).root.toUpperCase();
  let other = null;
  for (const letter of 'DEFGHIJKLMNOPQRSTUVWXYZ') {
    const root = `${letter}:\\`;
    if (process.platform !== 'win32' || root === own) continue;
    try { other = sandbox(t, root); break; } catch { /* no such drive, or not writable */ }
  }
  if (!other) { t.skip('no second writable drive'); return; }
  const base = sandbox(t);
  const home = mkdir(base, 'home');
  mkdir(other, '.git');
  cfg(other, OUTER_CFG);
  const start = mkdir(other, 'start');
  cfg(start, START_CFG);
  for (const hook of HOOKS) {
    const out = session(hook, start, envFor(base, home));
    assert.ok(out.includes(START_CFG[2]) && !out.includes(OUTER_CFG[2]), hook);
  }
});

test('a project folder found by walking up is returned in its real spelling under an 8.3 start', (t) => {
  const base = sandbox(t);
  const home = mkdir(base, 'home');
  const proj = mkdir(home, 'a-project-with-a-long-name');
  mkdir(proj, '.git');
  const start = mkdir(proj, 'a-subfolder-with-a-long-name');
  const short = shortName(start);
  if (!short) { t.skip('this volume gives no 8.3 name'); return; }
  assert.equal(findGitRoot(short, home), proj);
});

test('each shipped copy of the walk loads under a "type": "module" project', (t) => {
  for (const dir of [['hooks'], ['plugin', 'hooks'], ['scripts', 'lib']]) {
    const proj = sandbox(t);
    fs.writeFileSync(path.join(proj, 'package.json'), '{"type":"module"}');
    const copy = path.join(proj, 'project-root.cjs');
    fs.copyFileSync(path.join(ROOM, ...dir, 'project-root.cjs'), copy);
    const out = run(['-e', 'console.log(typeof require(process.argv[1]).findMarkedRoot)', copy], proj, sandboxEnv(proj));
    assert.equal(out.trim(), 'function', dir.join('/'));
  }
});

test('install into a folder: a .git there that is not yours does not anchor the project files to it, and the hook copy it seeds runs', (t) => {
  const base = sandbox(t);
  const home = mkdir(base, 'home');
  const target = mkdir(base, 'target');
  const dest = mkdir(target, 'skills');
  mkdir(dest, '.git');
  const env = envFor(base, home, theirs(dest));
  const out = run([path.join(ROOM, 'scripts', 'install.mjs'), dest], base, env);
  assert.ok(out.includes(`anchored at the target root: ${target}\n`), out);
  const hooks = path.join(target, '.claude', '.coaltipple', 'hooks');
  assert.ok(fs.existsSync(path.join(hooks, 'project-root.cjs')), 'the hook copy has the file it loads');
  assert.ok(session(path.join(hooks, 'coaltipple-conductor.js'), target, env).includes('[CoalTipple]'));
});
