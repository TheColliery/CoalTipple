// Your own global settings file is never taken for a project's old config, even where its path is one of the two old project shapes
// (<root>/.claude/.coaltipple.json with the home folder as the root, <root>/.coaltipple.json with ~/.claude as the root). configure.mjs --project,
// install.mjs --reset and both shipped copies of the hook leave it where it is; a real project's old file is still found, named and migrated.
// Zero-dep: node:test. Every case lives in its own mkdtemp folder with its own HOME, USERPROFILE and CLAUDE_CONFIG_DIR.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { sandboxEnv } from './test-env.mjs';

const ROOM = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CONFIGURE = path.join(ROOM, 'scripts', 'configure.mjs');
const INSTALL = path.join(ROOM, 'scripts', 'install.mjs');
const HOOKS = [['hooks'], ['plugin', 'hooks']].map((d) => path.join(ROOM, ...d, 'coaltipple-conductor.js'));
const PREFIX = 'ct-65s2-og-';

const write = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); };
const inoOf = (folder) => { const i = fs.statSync(folder, { bigint: true }).ino; return i === 0n ? null : String(i); };

function makeHome(t) {
  const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), PREFIX)));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));
  const home = path.join(dir, 'home');
  fs.mkdirSync(home);
  return { dir, home, base: path.join(home, '.claude') };
}

function run(s, cwd, args, input) {
  const env = sandboxEnv(s.home, { CLAUDE_CONFIG_DIR: s.base, CLAUDE_PROJECT_DIR: cwd });
  for (const k of Object.keys(env)) if (/^GIT_/i.test(k)) delete env[k];
  return spawnSync(process.execPath, args, { cwd, env, input, encoding: 'utf8', timeout: 60000 });
}

function hookSays(s, cwd, hook) {
  const say = (payload) => {
    const r = run(s, cwd, [hook], JSON.stringify({ cwd, ...payload }));
    assert.equal(r.status, 0, r.stderr);
    return r.stdout;
  };
  return { session: say({ hook_event_name: 'SessionStart' }), prompt: say({ hook_event_name: 'UserPromptSubmit', prompt: 'rename a variable' }) };
}

// Where a session can start so that an old project shape names your own file. Each returns the start folder; null = the link cannot be made here.
const LAYOUTS = {
  'from the home folder': (s) => s.home,
  'from ~/.claude': (s) => { fs.mkdirSync(s.base, { recursive: true }); return s.base; },
  'from below a home that is a repository top': (s) => {
    fs.mkdirSync(path.join(s.home, '.git'));
    fs.mkdirSync(path.join(s.home, 'sub'));
    return path.join(s.home, 'sub');
  },
  'from the home folder, ~/.claude being a junction': (s) => (link(s) ? s.home : null),
  'from the folder a junction ~/.claude points at': (s) => (link(s) ? path.join(s.dir, 'linked') : null),
};
function link(s) {
  const target = path.join(s.dir, 'linked');
  fs.mkdirSync(target);
  try { fs.symlinkSync(target, s.base, 'junction'); return true; } catch { return false; }
}

const ACTIONS = {
  'configure.mjs --project': (s, cwd) => [run(s, cwd, [CONFIGURE, '--project', '--qualityBar', '85'])],
  'install.mjs --reset': (s, cwd) => [run(s, cwd, [INSTALL, '--reset'])],
};

for (const [layout, make] of Object.entries(LAYOUTS)) {
  const linked = layout.includes('junction');
  for (const [action, act] of Object.entries(ACTIONS)) {
    test(`${action} ${layout} leaves your own settings file where it is, with nothing beside it`, (t) => {
      const s = makeHome(t);
      const cwd = make(s);
      if (cwd === null) { t.skip('a junction cannot be made on this volume'); return; }
      const own = path.join(s.base, '.coaltipple.json');
      const text = '{ "qualityBar": 70, "fableConsent": "never" }\n';
      write(own, text);
      const [r] = act(s, cwd);
      assert.equal(r.error, undefined, `spawn failed: ${r.error && r.error.code}`);
      if (!linked) assert.equal(r.status, 0, `${r.stdout}${r.stderr}`); // behind a link the project write itself is refused; only your file is judged there
      assert.equal(fs.readFileSync(own, 'utf8'), text, `${r.stdout}${r.stderr}`);
      assert.deepEqual(fs.readdirSync(s.base).filter((n) => n.startsWith('.coaltipple.json.')), [], `${r.stdout}${r.stderr}`);
    });
  }
  for (const hook of HOOKS) {
    const copy = path.relative(ROOM, hook).split(path.sep)[0] === 'plugin' ? 'the plugin hook' : 'the hook';
    test(`${copy} ${layout} reads your own file as yours only: no old-config line, your never holds`, (t) => {
      const s = makeHome(t);
      const cwd = make(s);
      if (cwd === null) { t.skip('a junction cannot be made on this volume'); return; }
      write(path.join(s.base, '.coaltipple.json'), '{ "fableConsent": "never" }\n');
      const out = hookSays(s, cwd, hook);
      assert.doesNotMatch(out.session, /LEGACY:|REFUSED:/);
      assert.match(out.prompt, /fable: NEVER\b/);
    });
    test(`${copy} ${layout}: your false asks although your store holds an always for this folder`, (t) => {
      const s = makeHome(t);
      const cwd = make(s);
      if (cwd === null) { t.skip('a junction cannot be made on this volume'); return; }
      write(path.join(s.base, 'coal', 'coaltipple', 'fable-consent.json'), JSON.stringify({ schema: 1, folders: { [cwd]: { ino: inoOf(cwd), at: '2026-12-25' } } }));
      write(path.join(s.base, '.coaltipple.json'), '{}\n');
      assert.match(hookSays(s, cwd, hook).prompt, /fable: ALWAYS\b/, 'control: the store entry is read');
      write(path.join(s.base, '.coaltipple.json'), '{ "fableConsent": false }\n');
      assert.match(hookSays(s, cwd, hook).prompt, /fable: ASK\b/);
    });
  }
}

// ---- controls: an old file that is a project's stays found, named and migrated ----
const CONTROLS = {
  'a project under the home folder': (s) => { const p = path.join(s.home, 'proj'); fs.mkdirSync(path.join(p, '.git'), { recursive: true }); return p; },
  'a project outside the home folder': (s) => { const p = path.join(s.dir, 'proj'); fs.mkdirSync(path.join(p, '.git'), { recursive: true }); return p; },
  'the home folder while CLAUDE_CONFIG_DIR names another one': (s) => { s.base = path.join(s.dir, 'cfg'); fs.mkdirSync(s.base); return s.home; },
};
// The home folder while another settings folder is in force: the default folder's own file is yours there, so only the bare dotfile is a project's.
const YOURS_TOO = 'the home folder while CLAUDE_CONFIG_DIR names another one';
for (const [control, make] of Object.entries(CONTROLS)) {
  for (const rel of [['.claude', '.coaltipple.json'], ['.coaltipple.json']]) {
    if (control === YOURS_TOO && rel[0] === '.claude') continue;
    test(`control: ${rel.join('/')} in ${control} is found, named and migrated`, (t) => {
      const s = makeHome(t);
      const cwd = make(s);
      const own = path.join(s.base, '.coaltipple.json');
      write(own, '{ "fableConsent": "never" }\n');
      const old = path.join(cwd, ...rel);
      write(old, '{ "qualityBar": 70 }\n');
      for (const hook of HOOKS) assert.ok(hookSays(s, cwd, hook).session.includes(`LEGACY: ${rel.join('/')} `), `${hook} names it`);
      const r = run(s, cwd, [CONFIGURE, '--project', '--qualityBar', '85']);
      assert.equal(r.status, 0, `${r.stdout}${r.stderr}`);
      assert.ok(fs.existsSync(`${old}.bak`) && !fs.existsSync(old), `${r.stdout}${r.stderr}`);
      assert.equal(fs.readFileSync(own, 'utf8'), '{ "fableConsent": "never" }\n');
    });
  }
}

// ---- your own file in the default folder stays yours while CLAUDE_CONFIG_DIR names another settings folder ----
const OTHER_FOLDER = {
  'from the home folder': (s) => ({ cwd: s.home, base: path.join(s.dir, 'cfg') }),
  'from ~/.claude': (s) => ({ cwd: path.join(s.home, '.claude'), base: path.join(s.dir, 'cfg') }),
  'from below a home that is a repository top': (s) => {
    fs.mkdirSync(path.join(s.home, '.git'));
    fs.mkdirSync(path.join(s.home, 'sub'));
    return { cwd: path.join(s.home, 'sub'), base: path.join(s.home, 'alt') };
  },
  'from the home folder, ~/.claude being a junction': (s) => (link(s) ? { cwd: s.home, base: path.join(s.dir, 'cfg') } : null),
  'from the folder a junction ~/.claude points at': (s) => (link(s) ? { cwd: path.join(s.dir, 'linked'), base: path.join(s.dir, 'cfg') } : null),
};
for (const [layout, make] of Object.entries(OTHER_FOLDER)) {
  test(`another settings folder, ${layout}: both own files stay byte for byte, nothing beside them, neither hook copy names one`, (t) => {
    const s = makeHome(t);
    const usual = s.base;
    const at = make(s);
    if (at === null) { t.skip('a junction cannot be made on this volume'); return; }
    s.base = at.base;
    fs.mkdirSync(usual, { recursive: true });
    const files = [[usual, '{ "qualityBar": 70, "fableConsent": "never" }\n'], [s.base, '{ "qualityBar": 65 }\n']];
    for (const [dir, text] of files) write(path.join(dir, '.coaltipple.json'), text);
    for (const hook of HOOKS) assert.doesNotMatch(hookSays(s, at.cwd, hook).session, /LEGACY:|REFUSED:/, hook);
    for (const [action, act] of Object.entries(ACTIONS)) {
      const [r] = act(s, at.cwd);
      assert.equal(r.error, undefined, `${action}: spawn failed: ${r.error && r.error.code}`);
      for (const [dir, text] of files) {
        assert.equal(fs.readFileSync(path.join(dir, '.coaltipple.json'), 'utf8'), text, `${action}: ${r.stdout}${r.stderr}`);
        assert.deepEqual(fs.readdirSync(dir).filter((n) => n.startsWith('.coaltipple.json.')), [], `${action}: ${r.stdout}${r.stderr}`);
      }
    }
  });
}

// ---- a home that is not an absolute path names no default folder: a project's old file is not hidden by one ----
// './.' is the relative spelling the operating system hands on to a program on every platform (a home under three characters reads as empty on Windows).
test(`control: with a relative HOME, a project's old .claude/.coaltipple.json is still found, named and migrated`, (t) => {
  const s = makeHome(t);
  s.base = path.join(s.dir, 'cfg');
  const cwd = CONTROLS['a project outside the home folder'](s);
  write(path.join(s.base, '.coaltipple.json'), '{}\n');
  const old = path.join(cwd, '.claude', '.coaltipple.json');
  write(old, '{ "qualityBar": 70 }\n');
  s.home = './.';
  for (const hook of HOOKS) assert.ok(hookSays(s, cwd, hook).session.includes('LEGACY: .claude/.coaltipple.json '), `${hook} names it`);
  const r = run(s, cwd, [CONFIGURE, '--project', '--qualityBar', '85']);
  assert.equal(r.status, 0, `${r.stdout}${r.stderr}`);
  assert.ok(fs.existsSync(`${old}.bak`) && !fs.existsSync(old), `${r.stdout}${r.stderr}`);
});

test("control: an empty or relative home given to the reader hides no project's old file", (t) => {
  const s = makeHome(t);
  const cwd = CONTROLS['a project outside the home folder'](s);
  const old = path.join(cwd, '.claude', '.coaltipple.json');
  write(old, '{}\n');
  const code = `import(${JSON.stringify(pathToFileURL(path.join(ROOM, 'scripts', 'lib', 'config-load.mjs')).href)}).then((m) => process.stdout.write(JSON.stringify(['', '.', './.'].map((h) => m.projectLegacyPaths(process.cwd(), h)))))`;
  s.base = path.join(s.dir, 'cfg');
  const r = run(s, cwd, ['-e', code]);
  assert.equal(r.status, 0, r.stderr);
  for (const found of JSON.parse(r.stdout)) assert.ok(found.includes(old), r.stdout);
});
