// Your own `mode` and `updateMode`: a value you wrote that is outside the key's set never reads as the branch that starts more.
// Spawns the REAL hook (both shipped copies) under a fixture home and reads the same fixture through loadMergedConfig and configure --list.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { loadMergedConfig } from './config-load.mjs';
import { sandboxEnv } from './test-env.mjs';

const ROOM = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const HOOKS = [['hooks', path.join(ROOM, 'hooks', 'coaltipple-conductor.js')], ['plugin/hooks', path.join(ROOM, 'plugin', 'hooks', 'coaltipple-conductor.js')]];
const CONFIGURE = path.join(ROOM, 'scripts', 'configure.mjs');
const EVENTS = ['UserPromptSubmit', 'SessionStart'];

// own, project: a config object, or undefined for no file.
function sandbox(t, own, project, name = '') {
  const base = fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()), 'ct-ownmode-'));
  t.after(() => fs.rmSync(base, { recursive: true, force: true, maxRetries: 5 }));
  const home = path.join(base, 'home' + name);
  const proj = path.join(home, 'proj');
  fs.mkdirSync(path.join(home, '.claude'), { recursive: true });
  fs.mkdirSync(path.join(proj, '.git'), { recursive: true });
  const globalPath = path.join(home, '.claude', '.coaltipple.json');
  if (own !== undefined) fs.writeFileSync(globalPath, JSON.stringify(own));
  if (project !== undefined) {
    fs.mkdirSync(path.join(proj, '.claude', 'coal'), { recursive: true });
    fs.writeFileSync(path.join(proj, '.claude', 'coal', 'coaltipple.json'), JSON.stringify(project));
  }
  return { home, proj, globalPath, env: sandboxEnv(home, { CLAUDE_PROJECT_DIR: proj }), stamp: path.join(home, '.claude', 'coal', 'coaltipple', 'update-check') };
}
function hookOut(hook, event, s) {
  const r = spawnSync(process.execPath, [hook], { input: JSON.stringify({ hook_event_name: event, prompt: 'hi', cwd: s.proj }), cwd: s.proj, env: s.env, encoding: 'utf8', timeout: 20000 });
  assert.equal(r.status, 0, String(r.error ?? r.stderr));
  assert.equal(r.stderr, '');
  return r.stdout;
}
const merged = (s) => {
  const before = process.env.CLAUDE_CONFIG_DIR;
  delete process.env.CLAUDE_CONFIG_DIR;
  try { return loadMergedConfig({ cwd: s.proj, home: s.home }); } finally { if (before !== undefined) process.env.CLAUDE_CONFIG_DIR = before; }
};
const isLine = (out, s) => {
  assert.ok(out.startsWith('[CoalTipple] Routing is OFF: "mode" in your own config file ' + JSON.stringify(s.globalPath) + ' '), out);
  assert.ok(out.includes('not auto, delegation, escalation or off, so it reads as off.'), out);
  assert.ok(!out.includes('\n'), 'one line only: ' + out);
  assert.ok(!/fable|self-update/i.test(out), out);
};
const routes = (out) => out.startsWith('[CoalTipple] Route this turn');

const UNREADABLE = ['of', 'none', 'disabled', 'delegaton', '', false, true, 0, null, [], ['off'], {}];

for (const [label, hook] of HOOKS) {
  test(`${label}: an own mode outside the four is off, silent on a prompt and named at session start`, (t) => {
    for (const v of UNREADABLE) {
      const s = sandbox(t, { mode: v });
      assert.equal(hookOut(hook, 'UserPromptSubmit', s), '', 'prompt, mode ' + JSON.stringify(v));
      isLine(hookOut(hook, 'SessionStart', s), s);
      assert.equal(merged(s).mode, 'off', 'loader, mode ' + JSON.stringify(v));
    }
  });
  test(`${label}: a path with U+2028 or DEL is escaped on the off line`, (t) => {
    const marks = [String.fromCharCode(0x2028), String.fromCharCode(0x7f)];
    const s = sandbox(t, { mode: 'of' }, undefined, marks.join(''));
    const out = hookOut(hook, 'SessionStart', s);
    assert.ok(out.startsWith('[CoalTipple] Routing is OFF: "mode"'), out);
    for (const m of marks) assert.ok(!out.includes(m), out);
  });
  test(`${label}: the value is never echoed and the off line writes no update stamp`, (t) => {
    const s = sandbox(t, { mode: 'zz-marker-zz' });
    const out = hookOut(hook, 'SessionStart', s);
    isLine(out, s);
    assert.ok(!out.includes('zz-marker-zz'), out);
    assert.ok(!fs.existsSync(s.stamp), 'no stamp');
  });
  test(`${label}: blanks and case are ignored on an own mode, and an absent key routes`, (t) => {
    for (const v of [' off ', ' off', 'off ', 'Off']) {
      const s = sandbox(t, { mode: v });
      for (const e of EVENTS) assert.equal(hookOut(hook, e, s), '', e + ' ' + JSON.stringify(v));
      assert.equal(merged(s).mode, 'off');
    }
    for (const [v, m] of [[' AUTO ', 'auto'], ['Delegation ', 'delegation'], [undefined, undefined]]) {
      const s = sandbox(t, v === undefined ? {} : { mode: v });
      assert.ok(routes(hookOut(hook, 'UserPromptSubmit', s)), 'routes ' + JSON.stringify(v));
      assert.equal(merged(s).mode, m);
    }
  });
  test(`${label}: own mode by project mode, the hook and the loader read alike`, (t) => {
    // [own, project, merged mode, 'line' | 'silent' | 'routes']
    const rows = [
      ['of', undefined, 'off', 'line'], ['of', 'auto', 'off', 'line'], ['of', 'delegation', 'off', 'line'], [null, 'junk', 'off', 'line'], ['of', ' off ', 'off', 'line'],
      ['of', 'off', 'off', 'silent'], [null, 'Off', 'off', 'silent'],
      [' Delegation ', undefined, 'delegation', 'routes'], [' Delegation ', 'auto', 'delegation', 'routes'], [' Delegation ', 'junk', 'delegation', 'routes'], [' Delegation ', 'escalation', 'delegation', 'routes'],
      ['off ', 'auto', 'off', 'silent'], ['off ', 'junk', 'off', 'silent'],
      [undefined, 'junk', 'auto', 'routes'], [undefined, null, 'auto', 'routes'], [undefined, ' off ', 'auto', 'routes'],
    ];
    for (const [own, project, mode, kind] of rows) {
      const s = sandbox(t, own === undefined ? {} : { mode: own }, { mode: project });
      if (project === undefined) fs.rmSync(path.join(s.proj, '.claude', 'coal', 'coaltipple.json'));
      const row = JSON.stringify([own, project]);
      assert.equal(merged(s).mode, mode, 'loader ' + row);
      const prompt = hookOut(hook, 'UserPromptSubmit', s);
      const session = hookOut(hook, 'SessionStart', s);
      if (kind === 'routes') assert.ok(routes(prompt), 'routes ' + row);
      else assert.equal(prompt, '', 'prompt ' + row);
      if (kind === 'line') isLine(session, s);
      if (kind === 'silent') assert.equal(session, '', 'session ' + row);
    }
  });
  test(`${label}: PIN (holds before this unit too) no off line when anything besides the own mode switches routing off`, (t) => {
    const also = [{ enableRouting: false }, { routing: false }, { disableRouting: ['all'] }];
    for (const extra of also) {
      for (const s of [sandbox(t, { mode: 'of', ...extra }), sandbox(t, { mode: 'of' }, extra)]) assert.equal(hookOut(hook, 'SessionStart', s), '', JSON.stringify(extra));
    }
    assert.equal(hookOut(hook, 'SessionStart', sandbox(t, { mode: 'of' }, { mode: 'off' })), '');
  });
  test(`${label}: an unreadable own mode prints no fable line under an own always`, (t) => {
    const s = sandbox(t, { mode: 'of', fableConsent: true });
    for (const e of EVENTS) assert.ok(!hookOut(hook, e, s).includes('fable:'), e);
  });
  test(`${label}: PIN (holds before this unit too) an unreadable own updateMode gets the ask question, never auto`, (t) => {
    for (const v of [' off', 'of', ' auto ', false, null, '', {}, ['off']]) {
      const out = hookOut(hook, 'SessionStart', sandbox(t, { updateMode: v }));
      assert.ok(out.includes('How should CoalTipple keep itself current?'), JSON.stringify(v));
      assert.ok(!out.includes('follow /coaltipple:update'), JSON.stringify(v));
    }
    const both = hookOut(hook, 'SessionStart', sandbox(t, { updateMode: ' auto ' }, { updateMode: 'auto' }));
    assert.ok(both.includes('How should CoalTipple keep itself current?'), 'a project file beside a padded own value');
  });
}

test('the loader reads an unreadable own updateMode as ask and a readable one as its literal', (t) => {
  for (const v of [' off', 'of', ' auto ', false, null, '', {}, ['off']]) assert.equal(merged(sandbox(t, { updateMode: v })).updateMode, 'ask', JSON.stringify(v));
  assert.equal(merged(sandbox(t, { updateMode: 'AUTO' })).updateMode, 'auto');
  assert.equal(merged(sandbox(t, { updateMode: 'of' }, { updateMode: 'auto' })).updateMode, 'ask');
});

test('configure --list shows off and says why, without the value', (t) => {
  const s = sandbox(t, { mode: 'zz-marker-zz', updateMode: 'yy-marker-yy' });
  const r = spawnSync(process.execPath, [CONFIGURE, '--list'], { cwd: s.proj, env: s.env, encoding: 'utf8', timeout: 30000 });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(r.stdout.includes('"mode" in your own config file holds a value that is not auto, delegation, escalation or off, so it reads as off.'), r.stdout);
  assert.ok(r.stdout.includes('"updateMode" in your own config file holds a value that is not ask, auto, remind or off, so it reads as ask.'), r.stdout);
  assert.match(r.stdout, /"mode": "off"/);
  assert.ok(!r.stdout.includes('marker'), r.stdout);
});

test('PIN (holds before this unit too) the three other ordered keys keep an own value as written', (t) => {
  const m = merged(sandbox(t, { gitRecoveryBoundary: 'junk', memoryOffer: 'junk', fastModeOnLatencyRequest: 'junk' }));
  assert.deepEqual([m.gitRecoveryBoundary, m.memoryOffer, m.fastModeOnLatencyRequest], ['junk', 'junk', 'junk']);
});
