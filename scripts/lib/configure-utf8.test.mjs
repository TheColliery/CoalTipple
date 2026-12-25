// configure.mjs refuses a settings file that is not valid UTF-8: it names the file, says to save it as UTF-8, exits 1 and writes, moves and
// backs up nothing. It holds for your global file, a project's file and a project's old file. Valid Thai text and a byte order mark pass.
// Zero-dep: node:test. Every case lives in its own mkdtemp folder with its own HOME, USERPROFILE and CLAUDE_CONFIG_DIR.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { sandboxEnv } from './test-env.mjs';

const ROOM = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CONFIGURE = path.join(ROOM, 'scripts', 'configure.mjs');

function makeCase(t) {
  const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ct-65s2-u8-')));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));
  const home = path.join(dir, 'home');
  const proj = path.join(dir, 'proj');
  for (const d of [path.join(home, '.claude'), path.join(proj, '.git')]) fs.mkdirSync(d, { recursive: true });
  const env = sandboxEnv(home, { CLAUDE_CONFIG_DIR: path.join(home, '.claude'), CLAUDE_PROJECT_DIR: proj });
  for (const k of Object.keys(env)) if (/^GIT_/i.test(k)) delete env[k];
  const files = {
    'your global file': { file: path.join(home, '.claude', '.coaltipple.json'), args: [] },
    "a project's file": { file: path.join(proj, '.claude', 'coal', 'coaltipple.json'), args: ['--project'] },
    "a project's old file": { file: path.join(proj, '.coaltipple.json'), args: ['--project'] },
  };
  const run = (args) => spawnSync(process.execPath, [CONFIGURE, ...args, '--qualityBar', '85'], { cwd: proj, env, encoding: 'utf8', timeout: 60000 });
  const tree = () => fs.readdirSync(dir, { recursive: true }).map(String).sort();
  return { dir, proj, files, run, tree };
}

const E9 = Buffer.from([0xe9]);
const BROKEN = {
  'in a comment': Buffer.concat([Buffer.from('{\n  // caf'), E9, Buffer.from('\n  "qualityBar": 70\n}\n')]),
  'in a value': Buffer.concat([Buffer.from('{ "language": "caf'), E9, Buffer.from('" }\n')]),
};
const WHICH = ['your global file', "a project's file", "a project's old file"];

for (const which of WHICH) {
  for (const [where, bytes] of Object.entries(BROKEN)) {
    test(`${which} with a byte that is not UTF-8 ${where} is refused by name and nothing is written`, (t) => {
      const c = makeCase(t);
      const { file, args } = c.files[which];
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, bytes);
      const before = c.tree();
      const r = c.run(args);
      assert.equal(r.status, 1, `${r.stdout}${r.stderr}`);
      assert.ok(r.stderr.includes(file) && /UTF-8/.test(r.stderr) && /save it as JSON in UTF-8/.test(r.stderr), `stderr: ${r.stderr}`);
      assert.deepEqual(c.tree(), before, 'no file is made, moved or backed up');
      assert.deepEqual(fs.readFileSync(file), bytes, 'the file is byte for byte as it was');
    });
  }
  for (const [label, text] of [['valid Thai text', '{\n  // ตั้งค่าภาษา\n  "language": "th", "qualityBar": 70\n}\n'], ['a leading byte order mark', String.fromCharCode(0xfeff) + '{ "qualityBar": 70 }\n']]) {
    test(`control: ${which} with ${label} is read and edited`, (t) => {
      const c = makeCase(t);
      const { file, args } = c.files[which];
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, text);
      const r = c.run(args);
      assert.equal(r.status, 0, `${r.stdout}${r.stderr}`);
    });
  }
}
