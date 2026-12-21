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

// An ABSOLUTE entry with ".." is judged against the project root, lexically (the entry is refused before any resolve): inside gets the project-relative spelling, outside keeps the outside wording.
test('contextFiles: an absolute entry with ".." that lands inside the project is told its project-relative spelling', (t) => {
  const s = sandbox(t, null, { contextFiles: [] });
  const p = s.proj;
  const entry = p + '/docs/../a.md';
  fs.writeFileSync(path.join(p, '.claude', 'coal', 'coaltipple.json'), JSON.stringify({ contextFiles: [entry, p + '/sub/../docs/a.md'] }));
  const { cfg, notices } = load(s);
  assert.deepEqual(cfg.contextFiles, [], 'not counted');
  assert.deepEqual(notices, [line(entry, 'write it as "a.md"'), line(p + '/sub/../docs/a.md', 'write it as "docs/a.md"')]);
});
test('contextFiles: the backslash form of an absolute entry that lands inside is told its project-relative spelling (Windows)', (t) => {
  if (process.platform !== 'win32') { t.skip('a backslash path is absolute only where the platform reads it so (Windows)'); return; }
  const s = sandbox(t, null, null);
  const entry = s.proj + '\\docs\\..\\a.md';
  fs.writeFileSync(path.join(s.proj, '.claude', 'coal', 'coaltipple.json'), JSON.stringify({ contextFiles: [entry] }));
  assert.deepEqual(load(s).notices, [line(entry, 'write it as "a.md"')]);
});
test('contextFiles: an absolute entry that normalizes outside the project, onto its root, or into a sibling sharing its prefix gets the outside wording', (t) => {
  const s = sandbox(t, null, null);
  const p = s.proj;
  const sibling = p + '/../' + path.basename(p) + '2/docs/../a.md'; // normalizes to <root>2/a.md
  const entries = [p + '/../outside.md', p + '/docs/..', sibling, '/definitely/not/here/../x.md'];
  fs.writeFileSync(path.join(p, '.claude', 'coal', 'coaltipple.json'), JSON.stringify({ contextFiles: entries }));
  const { cfg, notices } = load(s);
  assert.deepEqual(cfg.contextFiles, []);
  assert.deepEqual(notices, entries.map((e) => line(e, 'it points outside the project')));
});
// T-58t4-2: an absolute entry spelled through a link, a \\?\ prefix or an 8.3 name of a folder inside the project is told its project-relative spelling, never "outside".
test('contextFiles: an absolute entry reaching the project through a link is told its project-relative spelling, not "outside"', (t) => {
  const s = sandbox(t, null, null);
  const lnk = path.join(s.base, 'lnk');
  try { fs.symlinkSync(s.proj, lnk, 'junction'); } catch (e) { t.skip('no link can be made here: ' + e.code); return; }
  const entries = [lnk + path.sep + 'docs' + path.sep + '..' + path.sep + 'a.md', lnk + '/sub/../docs/a.md', lnk + '/docs/../not-yet.md']; // the last names a file that does not exist yet
  fs.writeFileSync(path.join(s.proj, '.claude', 'coal', 'coaltipple.json'), JSON.stringify({ contextFiles: entries }));
  const { cfg, notices } = load(s);
  assert.deepEqual(cfg.contextFiles, []);
  assert.deepEqual(notices, [line(entries[0], 'write it as "a.md"'), line(entries[1], 'write it as "docs/a.md"'), line(entries[2], 'write it as "not-yet.md"')]);
});
test('contextFiles: a \\?\ spelling of a folder inside the project is told its project-relative spelling (Windows only)', (t) => {
  if (process.platform !== 'win32') { t.skip('the \\?\ form exists on Windows only; CI covers it on the windows leg'); return; }
  const s = sandbox(t, null, null);
  const e = '\\\\?\\' + s.proj + '\\docs\\..\\a.md';
  fs.writeFileSync(path.join(s.proj, '.claude', 'coal', 'coaltipple.json'), JSON.stringify({ contextFiles: [e] }));
  assert.deepEqual(load(s).notices, [line(e, 'write it as "a.md"')]);
});

test('contextFiles: a drive form (another drive, a drive-relative path) gets the outside wording on every platform', (t) => {
  const s = sandbox(t, null, null);
  const entries = ['Q:\\zz\\docs\\..\\a.md', 'Q:a/../b.md']; // a drive that is not the project's; a drive-relative path has no project-relative reading
  fs.writeFileSync(path.join(s.proj, '.claude', 'coal', 'coaltipple.json'), JSON.stringify({ contextFiles: entries }));
  assert.deepEqual(load(s).notices, entries.map((e) => line(e, 'it points outside the project')));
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
    const dc = fs.readFileSync(path.join(ROOM, ...base, 'coaltipple', 'references', 'damage-control.md'), 'utf8');
    assert.ok(dc.includes('Say each `..` refusal once in your reply'), `${base.join('/')} damage-control.md says each \`..\` refusal`);
    assert.ok(dc.includes('an absolute path inside the project is written as its project-relative spelling'), `${base.join('/')} damage-control.md names the inside spelling`);
  }
  for (const base of [['skills'], ['plugin', 'skills']]) {
    const skill = fs.readFileSync(path.join(ROOM, ...base, 'coaltipple', 'SKILL.md'), 'utf8');
    const dc = fs.readFileSync(path.join(ROOM, ...base, 'coaltipple', 'references', 'damage-control.md'), 'utf8');
    assert.match(skill, /spelled with `\.\.`[^.\n]*not counted/, `${base.join('/')} SKILL.md`);
    assert.match(dc, /spelled with `\.\.`[^.\n]*not counted/, `${base.join('/')} damage-control.md`);
    assert.ok(dc.includes('contextFiles entry "docs/../README.md" not counted: contains ".."; write it as "README.md"'), `${base.join('/')} damage-control.md carries the line form`);
    assert.ok(dc.includes('; it points outside the project'), `${base.join('/')} damage-control.md names the outside form`);
  }
});

// Every "write it as X" line is fed back through the loader's own text check: an X the loader refuses again is the defect (T-58t4-1).
test('contextFiles: the spelling a refusal line advises is never refused again', (t) => {
  const s = sandbox(t, null, null);
  const ent = ['sub/../a.md', 'sub\\..\\a.md', 'docs/../docs/a.md', './a.md/../a.md', '~/x/../y.md', s.proj + path.sep + 'sub' + path.sep + '..' + path.sep + 'a.md', s.proj + path.sep + 'a\\..\\b.md', s.proj.replaceAll('\\', '/') + '/sub/../a.md', 'C:a/../b.md', 'a\\../b.md'];
  fs.writeFileSync(path.join(s.proj, '.claude', 'coal', 'coaltipple.json'), JSON.stringify({ contextFiles: ent }));
  const { notices } = load(s);
  assert.equal(notices.length, ent.length);
  let advised = 0;
  for (const n of notices) {
    const m = n.match(/write it as ("(?:[^"\\]|\\.)*")$/);
    if (!m) continue;
    advised += 1;
    const x = JSON.parse(m[1]);
    const file = path.join(s.proj, ...x.split('/'));
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, 'x');
    fs.writeFileSync(path.join(s.proj, '.claude', 'coal', 'coaltipple.json'), JSON.stringify({ contextFiles: [x] }));
    const again = load(s);
    assert.deepEqual(again.notices, [], `the advised spelling ${m[1]} draws no refusal`);
    assert.equal(again.cfg.contextFiles.length, 1, `the advised spelling ${m[1]} is counted, a real file inside the project`);
  }
  assert.ok(advised >= 3, 'the battery holds entries that are advised a spelling');
  const unspellable = notices.filter((n) => !/write it as|points outside/.test(n));
  for (const n of unspellable) assert.ok(n.includes('no straight spelling of it is counted either'), n);
});
