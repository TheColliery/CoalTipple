// A config file that is there and cannot be read: your own file switches routing off, a project file counts as no keys and fable is at most asked.
// Spawns the REAL hook (both shipped copies) under a fixture home and reads the same fixture through loadMergedConfig and configure --list.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { loadMergedConfig } from './config-load.mjs';
import { decideFable } from './fable-consent.mjs';
import { sandboxEnv } from './test-env.mjs';

const ROOM = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const HOOKS = [['hooks', path.join(ROOM, 'hooks', 'coaltipple-conductor.js')], ['plugin/hooks', path.join(ROOM, 'plugin', 'hooks', 'coaltipple-conductor.js')]];
const CONFIGURE = path.join(ROOM, 'scripts', 'configure.mjs');
const MARK = String.fromCharCode(0xfeff);
const OVER = () => '{"a": "' + 'x'.repeat(1024 * 1024) + '"}';
// form name -> how the file is made. Every one is there and cannot be read.
const FORMS = {
  'UTF-16 with a mark': (p) => fs.writeFileSync(p, Buffer.from(MARK + '{"zz-marker": 1}', 'utf16le')),
  empty: (p) => fs.writeFileSync(p, ''),
  malformed: (p) => fs.writeFileSync(p, '{"zz-marker": '),
  'a JSON list': (p) => fs.writeFileSync(p, '["zz-marker"]'),
  'over the bound': (p) => fs.writeFileSync(p, OVER()),
  'a folder': (p) => fs.mkdirSync(p),
};

// own, project: a config object, a FORMS maker, a Buffer, or undefined for no file.
function sandbox(t, own, project, { record = false, name = '' } = {}) {
  const base = fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()), 'ct-unread-'));
  t.after(() => fs.rmSync(base, { recursive: true, force: true, maxRetries: 5 }));
  const home = path.join(base, 'home' + name);
  const proj = path.join(home, 'proj');
  const state = path.join(home, '.claude', 'coal', 'coaltipple');
  fs.mkdirSync(path.join(home, '.claude'), { recursive: true });
  fs.mkdirSync(path.join(proj, '.git'), { recursive: true });
  const globalPath = path.join(home, '.claude', '.coaltipple.json');
  const projectPath = path.join(proj, '.claude', 'coal', 'coaltipple.json');
  const make = (p, v) => (typeof v === 'function' ? v(p) : fs.writeFileSync(p, Buffer.isBuffer(v) ? v : JSON.stringify(v)));
  if (own !== undefined) make(globalPath, own);
  if (project !== undefined) { fs.mkdirSync(path.dirname(projectPath), { recursive: true }); make(projectPath, project); }
  if (record) {
    fs.mkdirSync(state, { recursive: true });
    const real = fs.realpathSync.native(proj);
    const ino = fs.statSync(real, { bigint: true }).ino;
    fs.writeFileSync(path.join(state, 'fable-consent.json'), JSON.stringify({ schema: 1, folders: { [real]: { ino: ino === 0n ? null : String(ino) } } }));
  }
  return { base, home, proj, globalPath, projectPath, env: sandboxEnv(home, { CLAUDE_PROJECT_DIR: proj }), stamp: path.join(state, 'update-check') };
}
function hookOut(hook, event, s) {
  const r = spawnSync(process.execPath, [hook], { input: JSON.stringify({ hook_event_name: event, prompt: 'hi', cwd: s.proj }), cwd: s.proj, env: s.env, encoding: 'utf8', timeout: 20000 });
  assert.equal(r.status, 0, String(r.error ?? r.stderr));
  assert.equal(r.stderr, '');
  return r.stdout;
}
function load(s) {
  const before = process.env.CLAUDE_CONFIG_DIR;
  delete process.env.CLAUDE_CONFIG_DIR;
  const notices = [];
  try { return { merged: loadMergedConfig({ cwd: s.proj, home: s.home, notices }), notices }; } finally { if (before !== undefined) process.env.CLAUDE_CONFIG_DIR = before; }
}
const list = (s) => {
  const r = spawnSync(process.execPath, [CONFIGURE, '--list'], { cwd: s.proj, env: s.env, encoding: 'utf8', timeout: 20000 });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout;
};
const esc = (p) => JSON.stringify(p).replace(/[\x7f-\x9f\u2028\u2029]/g, (c) => String.fromCharCode(92) + 'u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
const line = (s, reason) => `[CoalTipple] Routing is OFF: your own config file ${esc(s.globalPath)} is there but cannot be read (${reason}), so it counts as off. Do the work yourself: no route, no grade, no spawn. Tell the user once, in their language: save it as JSON in UTF-8, or delete it for the defaults.`;
const REASON = { 'UTF-16 with a mark': 'malformed JSON', empty: 'malformed JSON', malformed: 'malformed JSON', 'a JSON list': 'not a JSON object', 'over the bound': 'too large', 'a folder': 'a directory' };

for (const [label, hook] of HOOKS) {
  test(`${label}: your own file that cannot be read is off, named once at session start, silent on a prompt, no stamp`, (t) => {
    for (const [form, make] of Object.entries(FORMS)) {
      const s = sandbox(t, make);
      assert.equal(hookOut(hook, 'SessionStart', s), line(s, REASON[form]), form);
      assert.equal(hookOut(hook, 'UserPromptSubmit', s), '', form);
      assert.ok(!fs.existsSync(s.stamp), 'no stamp: ' + form);
    }
  });
  test(`${label}: your own unread file beside an always answer never says ALWAYS`, (t) => {
    for (const s of [sandbox(t, FORMS.malformed, undefined, { record: true }), sandbox(t, FORMS.malformed, { fableConsent: true })]) {
      assert.equal(hookOut(hook, 'SessionStart', s), line(s, 'malformed JSON'));
      assert.equal(hookOut(hook, 'UserPromptSubmit', s), '');
    }
  });
  test(`${label}: PIN (holds before this unit too) your own unread file beside a project switch-off is silent`, (t) => {
    for (const p of [{ mode: 'off' }, { enableRouting: false }, { disableRouting: ['all'] }]) {
      const s = sandbox(t, FORMS.malformed, p);
      assert.equal(hookOut(hook, 'SessionStart', s), '', JSON.stringify(p));
    }
  });
  test(`${label}: a path with U+2028 or DEL is quoted on one line`, (t) => {
    const s = sandbox(t, FORMS.malformed, undefined, { name: String.fromCharCode(0x2028, 0x7f) });
    const out = hookOut(hook, 'SessionStart', s);
    assert.equal(out, line(s, 'malformed JSON'));
    assert.ok(!out.includes(String.fromCharCode(0x2028)) && !out.includes(String.fromCharCode(0x7f)), out);
  });
  test(`${label}: a project file that cannot be read makes fable at most ASK, and routing stays on`, (t) => {
    for (const form of ['UTF-16 with a mark', 'over the bound', 'a folder']) {
      for (const s of [sandbox(t, { fableConsent: true }, FORMS[form]), sandbox(t, {}, FORMS[form], { record: true })]) {
        const out = hookOut(hook, 'UserPromptSubmit', s);
        assert.ok(out.startsWith('[CoalTipple] Route this turn'), form + ' ' + out);
        assert.ok(out.includes('fable: ASK (for this prompt only: this project file cannot be read)'), form + ' ' + out);
      }
      assert.ok(hookOut(hook, 'UserPromptSubmit', sandbox(t, { fableConsent: 'never' }, FORMS[form])).includes('fable: NEVER'), form);
    }
  });
  test(`${label}: a project candidate behind a link counts as a project file that cannot be read`, (t) => {
    const s = sandbox(t, { fableConsent: true });
    const outside = path.join(s.base, 'outside');
    fs.mkdirSync(path.join(outside, 'coal'), { recursive: true });
    fs.writeFileSync(path.join(outside, 'coal', 'coaltipple.json'), '{}');
    fs.symlinkSync(outside, path.join(s.proj, '.claude'), 'junction');
    assert.ok(hookOut(hook, 'UserPromptSubmit', s).includes('fable: ASK (for this prompt only: this project file cannot be read)'));
    assert.notEqual(load(s).merged.fableConsent, true);
  });
  test(`${label}: PIN absent files route, and a UTF-8 file with a mark or a stray byte is read`, (t) => {
    assert.ok(hookOut(hook, 'UserPromptSubmit', sandbox(t)).startsWith('[CoalTipple] Route this turn'));
    const marked = sandbox(t, Buffer.from(MARK + '{"mode": "off"}', 'utf8'));
    const stray = sandbox(t, Buffer.concat([Buffer.from('{"mode": "off", "x": "'), Buffer.from([0xe9]), Buffer.from('"}')]));
    for (const s of [marked, stray]) {
      assert.equal(hookOut(hook, 'SessionStart', s), '');
      assert.equal(load(s).merged.mode, 'off');
    }
  });
}

test('the decision: an unread file is ASK before any true or folder record, and never stays NEVER', () => {
  const store = { schema: 1, folders: { '/p': { ino: '7' } } };
  const yes = { fableConsent: true };
  assert.equal(decideFable(yes, null, '/p', '7', store).answer, 'always');
  assert.equal(decideFable(yes, null, '/p', '7', store, { project: true }).answer, 'ask');
  assert.equal(decideFable(null, null, '/p', '7', store, { own: true }).answer, 'ask');
  assert.equal(decideFable({ fableConsent: 'never' }, null, '/p', '7', store, { project: true }).answer, 'never');
});

test('the loader and --list read your own unread file as off, never as absent or factory defaults', (t) => {
  for (const [form, make] of Object.entries(FORMS)) {
    const s = sandbox(t, make);
    const { merged, notices } = load(s);
    assert.equal(merged.mode, 'off', form);
    assert.ok(notices.some((n) => n.includes('cannot be read') && n.includes(REASON[form])), form + ' ' + notices);
    const out = list(s);
    const said = form === 'over the bound' ? out.includes('bytes, so your own file counts as off') : out.includes('cannot be read'); // over the bound, the Skipped line is the one line
    assert.ok(said && out.includes('"mode": "off"'), form + ' ' + out);
    assert.ok(!/factory defaults|read as absent/.test(out), form + ' ' + out);
    assert.ok(!out.includes('zz-marker'), form + ' ' + out);
  }
});

test('the loader and --list: a project file that cannot be read gives no consent true and says so', (t) => {
  for (const [form, make] of Object.entries(FORMS)) {
    const s = sandbox(t, { fableConsent: true }, make);
    const { merged, notices } = load(s);
    assert.equal(merged.fableConsent, false, form);
    assert.ok(notices.some((n) => n.includes('project') && n.includes('cannot be read')), form + ' ' + notices);
  }
  const s = sandbox(t, { fableConsent: true }, FORMS.malformed);
  assert.ok(list(s).includes('cannot be read'));
});

// A link whose target is missing: the name is there, so the file is there and unread. A junction needs no privilege on Windows and may point at nothing.
const DANGLING = (p) => fs.symlinkSync(`${p}.gone`, p, 'junction');
const linkDir = (s, name, to) => { fs.mkdirSync(path.join(to, 'coal'), { recursive: true }); fs.writeFileSync(path.join(to, 'coal', 'coaltipple.json'), '{}'); fs.symlinkSync(to, path.join(s.proj, name), 'junction'); };
const ALWAYS = 'fable: ALWAYS';
const ASK_UNREAD = 'fable: ASK (for this prompt only: this project file cannot be read)';

// Just before the real call the reader makes on CT_SWAP, the name is swapped once: 'changed' puts another file there before the open, 'link' puts a link there before the lstat.
const SWAP = `const fs = require('fs'); const path = require('path');
const target = process.env.CT_SWAP, how = process.env.CT_HOW; let done = false;
const hit = (p) => !done && typeof p === 'string' && path.resolve(p) === target;
const { openSync, lstatSync } = fs;
if (how === 'changed') fs.openSync = (p, ...rest) => { if (hit(p)) { done = true; fs.renameSync(target, target + '.was'); fs.writeFileSync(target, '{}'); } return openSync(p, ...rest); };
if (how === 'link') fs.lstatSync = (p, o) => { if (o && o.bigint && hit(p)) { done = true; fs.renameSync(target, target + '.was'); fs.mkdirSync(target + '.dir'); fs.symlinkSync(target + '.dir', target, 'junction'); } return lstatSync(p, o); };
`;
function swapped(s, script, how, target, args = [], input) {
  const preload = path.join(s.base, 'swap.cjs');
  fs.writeFileSync(preload, SWAP);
  const r = spawnSync(process.execPath, ['--require', preload, script, ...args], { input, cwd: s.proj, env: { ...s.env, CT_SWAP: target, CT_HOW: how }, encoding: 'utf8', timeout: 20000 });
  assert.equal(r.status, 0, String(r.error ?? r.stderr));
  return r.stdout;
}
const prompted = (s) => JSON.stringify({ hook_event_name: 'UserPromptSubmit', prompt: 'hi', cwd: s.proj });

// Takes the read permission away and proves it: null where this box or user cannot.
function denyRead(p) {
  const user = process.env.USERNAME || process.env.USER;
  const icacls = (args) => spawnSync('icacls', [p, ...args], { encoding: 'utf8', timeout: 20000 });
  const undo = process.platform === 'win32' ? () => icacls(['/reset']) : () => fs.chmodSync(p, 0o600);
  if (process.platform === 'win32') icacls(['/deny', `${user}:(R)`]); else fs.chmodSync(p, 0o000);
  try { fs.readFileSync(p); } catch { return undo; }
  undo();
  return null;
}

for (const [label, hook] of HOOKS) {
  test(`${label}: your own file that is a link whose target is missing is there and unread`, (t) => {
    const s = sandbox(t, DANGLING, undefined, { record: true });
    assert.equal(hookOut(hook, 'SessionStart', s), line(s, 'a link whose target is missing'));
    assert.equal(hookOut(hook, 'UserPromptSubmit', s), '');
    assert.equal(load(s).merged.mode, 'off');
  });
  test(`${label}: with the helper file missing, the project file counts as unread for the consent`, (t) => {
    const s = sandbox(t, { fableConsent: true }, { fableConsent: 'never' });
    const alone = path.join(s.base, 'alone.js');
    fs.copyFileSync(hook, alone);
    assert.ok(hookOut(alone, 'UserPromptSubmit', s).includes(ASK_UNREAD));
  });
  test(`${label}: a refused candidate below the file that was read changes nothing, one above it asks`, (t) => {
    const below = sandbox(t, { fableConsent: true }, { qualityBar: 97 });
    linkDir(below, '.agents', path.join(below.base, 'outside'));
    assert.ok(hookOut(hook, 'UserPromptSubmit', below).includes(ALWAYS));
    assert.equal(load(below).merged.fableConsent, true);
    const above = sandbox(t, { fableConsent: true });
    linkDir(above, '.claude', path.join(above.base, 'outside'));
    fs.mkdirSync(path.join(above.proj, '.agents', 'coal'), { recursive: true });
    fs.writeFileSync(path.join(above.proj, '.agents', 'coal', 'coaltipple.json'), '{}');
    assert.ok(hookOut(hook, 'UserPromptSubmit', above).includes(ASK_UNREAD));
    assert.notEqual(load(above).merged.fableConsent, true);
  });
  test(`${label}: a file swapped at the open is unread, yours is off and a project one asks`, (t) => {
    const own = sandbox(t, {});
    assert.equal(swapped(own, hook, 'changed', own.globalPath, [], JSON.stringify({ hook_event_name: 'SessionStart', cwd: own.proj })), line(own, 'changed while it was read'));
    for (const how of ['changed', 'link']) {
      const s = sandbox(t, { fableConsent: true }, {});
      assert.ok(swapped(s, hook, how, s.projectPath, [], prompted(s)).includes(ASK_UNREAD), how);
    }
  });
}

test('the loader reads a file swapped at the open as unread', (t) => {
  const own = sandbox(t, {});
  assert.ok(swapped(own, CONFIGURE, 'changed', own.globalPath, ['--list']).includes('(changed while it was read), so it counts as off'));
  for (const [how, why] of [['changed', 'changed while it was read'], ['link', 'a link']]) {
    const s = sandbox(t, { fableConsent: true }, {});
    const out = swapped(s, CONFIGURE, how, s.projectPath, ['--list']);
    assert.ok(out.includes(`(${why}), so its keys count as absent`) && out.includes('"fableConsent": false'), how + ' ' + out);
  }
});

test('a file this user has no permission to read is unread, in both hook copies and the loader', (t) => {
  const own = sandbox(t, {});
  const theirs = sandbox(t, { fableConsent: true }, {});
  const undoOwn = denyRead(own.globalPath);
  if (undoOwn === null) { t.skip('cannot take the read permission away here (an owner or elevated user bypasses it)'); return; }
  const undoTheirs = denyRead(theirs.projectPath);
  try {
    for (const [, hook] of HOOKS) {
      assert.equal(hookOut(hook, 'SessionStart', own), line(own, 'unreadable'));
      assert.ok(hookOut(hook, 'UserPromptSubmit', theirs).includes(ASK_UNREAD));
    }
    assert.equal(load(own).merged.mode, 'off');
    assert.equal(load(theirs).merged.fableConsent, false);
  } finally { undoOwn(); undoTheirs?.(); }
});

test('--list shows and names a project file that was read, whatever other candidate is refused', (t) => {
  const s = sandbox(t, undefined, { qualityBar: 97 });
  linkDir(s, '.agents', path.join(s.base, 'outside'));
  const out = list(s);
  assert.ok(out.includes('"qualityBar": 97') && out.includes(`from project ${s.projectPath}`) && !/factory defaults/.test(out), out);
});

test('--list says one line for your own file over the bound, and never calls it the project config file', (t) => {
  const s = sandbox(t, FORMS['over the bound']);
  for (const [cwd, env] of [[s.proj, s.env], [s.home, sandboxEnv(s.home)]]) {
    const r = spawnSync(process.execPath, [CONFIGURE, '--list'], { cwd, env, encoding: 'utf8', timeout: 20000 });
    assert.equal(r.stdout.split('counts as off').length - 1, r.stdout.includes('your own file, which counts as off') ? 2 : 1, r.stdout);
    assert.ok(!r.stdout.includes('the project config file'), r.stdout);
  }
});

test('configure refusing to edit your own file it cannot parse says how to mend it and quotes none of it', (t) => {
  for (const form of ['UTF-16 with a mark', 'malformed']) {
    const s = sandbox(t, FORMS[form]);
    const r = spawnSync(process.execPath, [CONFIGURE, '--mode', 'off'], { cwd: s.proj, env: s.env, encoding: 'utf8', timeout: 20000 });
    assert.equal(r.status, 1, r.stdout);
    assert.ok(r.stderr.includes('save it as JSON in UTF-8, or delete it'), r.stderr);
    assert.ok(!r.stderr.includes('zz') && !r.stderr.includes('{'), r.stderr);
  }
});
