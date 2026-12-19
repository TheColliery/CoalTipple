// A project's contextFiles entry with a ".." segment is not counted, and each one is named on its own line; configure.mjs --list prints those lines on stdout.
// Everything runs in made-up homes under the OS temp folder. Run: node --test contextfiles-dotdot.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
delete process.env.CLAUDE_CONFIG_DIR; // it would redirect the made-up user file to the real one
import { loadMergedConfig } from './config-load.mjs';
import { sandboxEnv } from './test-env.mjs';

const ROOM = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CONFIGURE = path.join(ROOM, 'scripts', 'configure.mjs');

function sandbox(t, userCfg, projectCfg) {
  const base = fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()), 'ct-dotdot-'));
  t.after(() => fs.rmSync(base, { recursive: true, force: true, maxRetries: 5 }));
  const home = path.join(base, 'home');
  const proj = path.join(home, 'proj');
  for (const d of [path.join(home, '.claude'), path.join(proj, '.git'), path.join(proj, '.claude', 'coal'), path.join(proj, 'sub'), path.join(proj, 'docs')]) fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(proj, 'a.md'), 'a');
  fs.writeFileSync(path.join(proj, 'docs', 'a.md'), 'a');
  if (userCfg !== null) fs.writeFileSync(path.join(home, '.claude', '.coaltipple.json'), JSON.stringify(userCfg));
  if (projectCfg !== null) fs.writeFileSync(path.join(proj, '.claude', 'coal', 'coaltipple.json'), JSON.stringify(projectCfg));
  return { base, home, proj };
}
const load = (s) => { const notices = []; const cfg = loadMergedConfig({ cwd: s.proj, home: s.home, notices }); return { cfg, notices }; };
const line = (entry, tail) => `contextFiles entry ${JSON.stringify(entry)} not counted: contains ".."; ${tail}`;

test('contextFiles: each project entry with a ".." segment is not counted and gets its own line, byte for byte', (t) => {
  const s = sandbox(t, null, { contextFiles: ['nope/../link/secret.md', 'link/../secret.md', 'sub/../a.md', 'sub\\..\\a.md'] });
  const { cfg, notices } = load(s);
  assert.deepEqual(cfg.contextFiles, []);
  assert.deepEqual(notices, [
    line('nope/../link/secret.md', 'write it as "link/secret.md"'),
    line('link/../secret.md', 'write it as "secret.md"'),
    line('sub/../a.md', 'write it as "a.md"'),
    line('sub\\..\\a.md', 'write it as "a.md"'),
  ]);
});
test('contextFiles: an entry through a link to an outside folder is refused (the link case is its own test, so a runner without links still reports the rest)', (t) => {
  const s = sandbox(t, null, { contextFiles: ['nope/../link/secret.md', 'link/../secret.md', 'link/x.md'] });
  const outside = path.join(s.home, 'outside');
  fs.mkdirSync(path.join(outside, 'child'), { recursive: true });
  fs.writeFileSync(path.join(outside, 'secret.md'), 'outside');
  try { fs.symlinkSync(path.join(outside, 'child'), path.join(s.proj, 'link'), process.platform === 'win32' ? 'junction' : 'dir'); } catch (e) { t.skip(`a link cannot be made here: ${e.code}`); return; }
  const { cfg, notices } = load(s);
  assert.deepEqual(cfg.contextFiles, []);
  assert.equal(notices.length, 2, 'the two entries with ".." are named; link/x.md is refused by its resolved path and is not a ".." entry');
});
test('contextFiles: docs/a.md, a real file inside, is still counted and draws no line', (t) => {
  const s = sandbox(t, null, { contextFiles: ['docs/a.md', 'sub/../a.md'] });
  const { cfg, notices } = load(s);
  assert.deepEqual(cfg.contextFiles, [path.join(fs.realpathSync.native(s.proj), 'docs', 'a.md')]);
  assert.deepEqual(notices, [line('sub/../a.md', 'write it as "a.md"')]);
});
test('contextFiles: your own entry with ".." stays as written and draws no line', (t) => {
  const s = sandbox(t, { contextFiles: ['../x.md'] }, { contextFiles: ['docs/a.md'] });
  const { cfg, notices } = load(s);
  assert.deepEqual(cfg.contextFiles, ['../x.md', path.join(fs.realpathSync.native(s.proj), 'docs', 'a.md')]);
  assert.deepEqual(notices, []);
});
test('contextFiles: an entry that normalizes outside the project gets the "points outside" line', (t) => {
  const s = sandbox(t, null, { contextFiles: ['../outside.md', 'a/../../b.md', 'sub/../..'] });
  const { cfg, notices } = load(s);
  assert.deepEqual(cfg.contextFiles, []);
  assert.deepEqual(notices, ['../outside.md', 'a/../../b.md', 'sub/../..'].map((e) => line(e, 'it points outside the project')));
});
test('contextFiles: a newline or control character in an entry is escaped, one line per entry', (t) => {
  const evil = 'x\n/../y\u0007';
  const s = sandbox(t, null, { contextFiles: [evil] });
  const { notices } = load(s);
  assert.equal(notices.length, 1);
  assert.ok(!/[\n\r\u0007]/.test(notices[0]), 'no raw newline or control character in the line');
  assert.equal(notices[0], line(evil, 'write it as "y\\u0007"'));
});
test('contextFiles: a repeated entry gives one line each time it appears', (t) => {
  const s = sandbox(t, null, { contextFiles: ['sub/../a.md', 'sub/../a.md'] });
  assert.equal(load(s).notices.length, 2);
});

test('configure.mjs --list prints each refused entry on stdout, before the Effective config header', (t) => {
  const s = sandbox(t, null, { contextFiles: ['docs/../README.md', 'docs/a.md'] });
  const r = spawnSync(process.execPath, [CONFIGURE, '--list'], { cwd: s.proj, env: { ...sandboxEnv(s.home), CLAUDE_PROJECT_DIR: s.proj }, encoding: 'utf8', timeout: 60000 });
  assert.equal(r.status, 0, r.stderr);
  const lines = r.stdout.split(/\r?\n/);
  const at = lines.indexOf(line('docs/../README.md', 'write it as "README.md"'));
  const header = lines.findIndex((l) => l.startsWith('Effective config'));
  assert.ok(at >= 0, `the line is on stdout: ${r.stdout}`);
  assert.ok(header > at, 'the line comes before the Effective config header');
  assert.ok(!r.stderr.includes('not counted'), 'nothing on stderr');
});

test('SKILL.md and references/damage-control.md (both copies) carry the rule and the line form', () => {
  for (const base of [['skills'], ['plugin', 'skills']]) {
    const skill = fs.readFileSync(path.join(ROOM, ...base, 'coaltipple', 'SKILL.md'), 'utf8');
    const dc = fs.readFileSync(path.join(ROOM, ...base, 'coaltipple', 'references', 'damage-control.md'), 'utf8');
    assert.match(skill, /spelled with `\.\.`[^.\n]*not counted/, `${base.join('/')} SKILL.md`);
    assert.match(dc, /spelled with `\.\.`[^.\n]*not counted/, `${base.join('/')} damage-control.md`);
    assert.ok(dc.includes('contextFiles entry "docs/../README.md" not counted: contains ".."; write it as "README.md"'), `${base.join('/')} damage-control.md carries the line form`);
    assert.ok(dc.includes('; it points outside the project'), `${base.join('/')} damage-control.md names the outside form`);
  }
});
