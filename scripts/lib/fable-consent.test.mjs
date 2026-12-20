// The top-tier consent decision (scripts/lib/fable-consent.mjs): the table of answers, the folder store, and the reader that fails closed.
// Run: node --test fable-consent.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { decideFable, fableValue, readFableStore, fableStorePath, sessionFolder, startFolder, folderIno } from './fable-consent.mjs';
import { sessionStart } from './config-load.mjs';

const STORE = { schema: 1, folders: { '/work/app': { ino: '77', at: '2026-12-18' }, '/work/noino': { ino: null, at: '2026-12-18' } } };
const F = '/work/app';

// [name, your file, project file, folder, ino, store, expected answer]
const TABLE = [
  ['nothing on record asks', null, null, F, '77', null, 'ask'],
  ['your own never wins', { fableConsent: 'never' }, { fableConsent: true }, F, '77', STORE, 'never'],
  ['a project never holds', { fableConsent: true }, { fableConsent: 'never' }, F, '77', STORE, 'never'],
  ['a project never is read without case', null, { fableConsent: 'NEVER' }, F, '77', STORE, 'never'],
  ['a project false lowers your true to ask', { fableConsent: true }, { fableConsent: false }, F, '77', STORE, 'ask'],
  ['a project false lowers a folder record to ask', null, { fableConsent: false }, F, '77', STORE, 'ask'],
  ['your own false asks whatever any folder record says', { fableConsent: false }, null, F, '77', STORE, 'ask'],
  ['your own true is always', { fableConsent: true }, null, F, '77', null, 'always'],
  ['a project true adds nothing', null, { fableConsent: true }, F, '77', null, 'ask'],
  ['a project true adds nothing beside your false', { fableConsent: false }, { fableConsent: true }, F, '77', null, 'ask'],
  ['a folder record is always for that folder', null, null, F, '77', STORE, 'always'],
  ['a folder record does not reach another folder', null, null, '/work/other', '77', STORE, 'ask'],
  ['a folder made again at the same path (another inode) is asked again', null, null, F, '78', STORE, 'ask'],
  ['a record with no inode (null) is no record where the folder has an inode', null, null, '/work/noino', '5', STORE, 'ask'],
  ['a record with no inode (null) counts where the folder reports no inode now', null, null, '/work/noino', null, STORE, 'always'],
  ['a record with an inode is no record where the folder reports none now', null, null, F, null, STORE, 'ask'],
  ['a record with an inode counts on an equal inode', null, null, F, '77', STORE, 'always'],
  ['a malformed store (schema 2) is no record', null, null, F, '77', { schema: 2, folders: STORE.folders }, 'ask'],
  ['a malformed store (folders is a list) is no record', null, null, F, '77', { schema: 1, folders: [] }, 'ask'],
  ['a malformed record (a number) is no record', null, null, F, '77', { schema: 1, folders: { [F]: 5 } }, 'ask'],
  ['a malformed record inode (a number) is no record', null, null, F, '77', { schema: 1, folders: { [F]: { ino: 77 } } }, 'ask'],
  ['an unknown value of yours reads as absent', { fableConsent: 'yes' }, null, F, '77', null, 'ask'],
  ['a value of yours that is not true, false or never asks whatever a folder record says ("false" as text)', { fableConsent: 'false' }, null, F, '77', STORE, 'ask'],
  ['a value of yours that is not true, false or never asks whatever a folder record says ("no")', { fableConsent: 'no' }, null, F, '77', STORE, 'ask'],
  ['a value of yours that is not true, false or never asks whatever a folder record says (0)', { fableConsent: 0 }, null, F, '77', STORE, 'ask'],
  ['a value of yours that is not true, false or never asks whatever a folder record says ("Never " with a space)', { fableConsent: 'Never ' }, null, F, '77', STORE, 'ask'],
  ['a value of yours that is not true, false or never asks whatever a folder record says (null)', { fableConsent: null }, null, F, '77', STORE, 'ask'],
  ['a project never still wins over a value of yours that cannot be read', { fableConsent: 'no' }, { fableConsent: 'never' }, F, '77', STORE, 'never'],
  ['a key of yours that is absent leaves the folder record in force', {}, null, F, '77', STORE, 'always'],
  ['an unknown value of a project reads as absent', null, { fableConsent: 1 }, F, '77', STORE, 'always'],
  ['an inherited name is not a record', null, null, 'constructor', '1', STORE, 'ask'],
];
for (const [name, user, project, folder, ino, store, expected] of TABLE) {
  test(`decision: ${name}`, () => {
    const d = decideFable(user, project, folder, ino, store);
    assert.equal(d.answer, expected);
    assert.equal(typeof d.why, 'string');
  });
}

test('a value of yours that cannot be read asks, and says so', () => {
  const d = decideFable({ fableConsent: 'no' }, null, F, '77', STORE);
  assert.deepEqual(d, { answer: 'ask', why: 'your own file holds a value I cannot read' });
});
test('fableValue keeps true, false and never, and reads anything else as absent', () => {
  assert.deepEqual([true, false, 'never', 'Never'].map(fableValue), [true, false, 'never', 'never']);
  assert.deepEqual(['true', 0, null, undefined, {}, 'always'].map(fableValue), [undefined, undefined, undefined, undefined, undefined, undefined]);
});

function scratch(t) {
  const dir = fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()), 'ct-fable-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('the store reader returns the parsed store and fails closed on anything else', (t) => {
  const dir = scratch(t);
  const p = (n) => path.join(dir, n);
  fs.writeFileSync(p('ok.json'), JSON.stringify(STORE));
  assert.deepEqual(readFableStore(p('ok.json')), STORE);
  fs.writeFileSync(p('bad.json'), '{ not json');
  fs.writeFileSync(p('list.json'), '[1]');
  fs.writeFileSync(p('big.json'), ' '.repeat(1024 * 1024 + 10));
  fs.mkdirSync(p('dir.json'));
  for (const n of ['bad.json', 'list.json', 'big.json', 'dir.json', 'missing.json']) assert.equal(readFableStore(p(n)), null, n);
});

test('the store sits beside the ranking, and the session folder and its inode come from the real folder', (t) => {
  const dir = scratch(t);
  assert.equal(fableStorePath(dir), path.join(dir, 'coal', 'coaltipple', 'fable-consent.json'));
  assert.equal(sessionFolder(null, { CLAUDE_PROJECT_DIR: dir }), dir);
  assert.equal(sessionFolder(dir, {}), dir);
  assert.equal(sessionFolder(null, {}, () => dir), dir);
  assert.equal(sessionFolder(null, { CLAUDE_PROJECT_DIR: path.join(dir, 'missing') }), null);
  // one start folder: the project config walk and the consent begin from the same chain (T-58t8-1)
  const saved = process.env.CLAUDE_PROJECT_DIR;
  try {
    delete process.env.CLAUDE_PROJECT_DIR;
    assert.equal(sessionStart(dir), startFolder(dir));
    assert.equal(sessionStart(dir), dir, 'the payload folder is the start when the host names none');
    assert.equal(sessionStart(), process.cwd(), 'no payload, no host folder: the working folder');
    process.env.CLAUDE_PROJECT_DIR = path.join(dir, 'host');
    assert.equal(sessionStart(dir), path.join(dir, 'host'), 'the host folder wins');
  } finally { if (saved === undefined) delete process.env.CLAUDE_PROJECT_DIR; else process.env.CLAUDE_PROJECT_DIR = saved; }
  const ino = folderIno(dir);
  assert.ok(ino === null || /^\d+$/.test(ino));
  assert.equal(folderIno(path.join(dir, 'missing')), null);
});
