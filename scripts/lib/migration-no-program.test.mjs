// The legacy-config migration of scripts/configure.mjs is file work only: it starts no program, and after the move it says once what to commit
// if git tracks the old file. A preload wraps every starter of node:child_process, syncs the named exports and records each call; a control
// shows the same preload records a named import. Zero-dep: node:test; every case lives in its own mkdtemp folder with its own home.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CONFIGURE = path.join(HERE, '..', 'configure.mjs');
const PREFIX = 'ct-65s2-np-';
const PRELOAD = `import cp from 'node:child_process';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
for (const name of ['spawn', 'spawnSync', 'exec', 'execSync', 'execFile', 'execFileSync', 'fork']) {
  const real = cp[name];
  cp[name] = function (...args) { fs.appendFileSync(process.env.CT_STARTS_LOG, name + ' ' + String(args[0]) + '\\n'); return real.apply(this, args); };
}
syncBuiltinESMExports();
`;

function makeCase(t) {
  const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), PREFIX)));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const home = path.join(dir, 'home');
  const proj = path.join(dir, 'proj');
  for (const d of [path.join(home, '.claude'), proj]) fs.mkdirSync(d, { recursive: true });
  const preload = path.join(dir, 'record-starts.mjs');
  const log = path.join(dir, 'starts.log');
  fs.writeFileSync(preload, PRELOAD);
  fs.writeFileSync(log, '');
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k)));
  Object.assign(env, { HOME: home, USERPROFILE: home, CLAUDE_CONFIG_DIR: path.join(home, '.claude'), CLAUDE_PROJECT_DIR: proj, CT_STARTS_LOG: log });
  const run = (args) => spawnSync(process.execPath, ['--import', pathToFileURL(preload).href, ...args], { cwd: proj, env, encoding: 'utf8', timeout: 60000 });
  return { dir, proj, log, run, starts: () => fs.readFileSync(log, 'utf8').split('\n').filter(Boolean) };
}

test('control: the preload records a program started through a named import', (t) => {
  const c = makeCase(t);
  const script = path.join(c.dir, 'starts-one.mjs');
  fs.writeFileSync(script, "import { spawnSync } from 'node:child_process';\nspawnSync(process.execPath, ['-e', ''], { timeout: 30000 });\n");
  const r = c.run([script]);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(c.starts().length, 1, 'the one start is recorded');
  assert.match(c.starts()[0], /^spawnSync /);
});

for (const [shape, rel] of [['.claude/.coaltipple.json', ['.claude', '.coaltipple.json']], ['.coaltipple.json', ['.coaltipple.json']]]) {
  test(`migrating a project's ${shape} starts no program and says once to commit its removal if git tracks it`, (t) => {
    const c = makeCase(t);
    const legacy = path.join(c.proj, ...rel);
    fs.mkdirSync(path.dirname(legacy), { recursive: true });
    fs.writeFileSync(legacy, '{ "qualityBar": 70 }\n');
    const r = c.run([CONFIGURE, '--project', '--qualityBar', '85']);
    assert.equal(r.status, 0, r.stderr);
    assert.ok(fs.existsSync(`${legacy}.bak`), 'the old file is moved to .bak');
    assert.deepEqual(c.starts(), [], 'no program is started');
    const line = `If git tracks ${legacy}, commit its removal (git add -A -- ${legacy}).`;
    assert.equal(`${r.stdout}${r.stderr}`.split(/\r?\n/).filter((l) => l === line).length, 1, `exactly once: ${line}\ngot:\n${r.stdout}${r.stderr}`);
  });
}
