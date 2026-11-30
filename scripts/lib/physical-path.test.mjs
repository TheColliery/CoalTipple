// 30a (R-034): physicalForCreate is the one canonicalizer under install.mjs's source-wipe guard. Its walk-up may step past a
// MISSING path (ENOENT, ENOTDIR) and nothing else: any other error means the path cannot be told, so the answer is null and the
// caller refuses (fail closed). It resolves through fs.realpathSync.native so a Windows 8.3 alias spells the same folder as its
// long name (node/runtime.md section 4). Zero-dep (node:test).
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { physicalForCreate } from './physical-path.mjs';

const mkRoot = (t) => {
  const root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ct-physical-')));
  t.after(() => { mock.restoreAll(); fs.rmSync(root, { recursive: true, force: true }); });
  return root;
};

test('a path that does not exist yet resolves to its deepest existing ancestor plus the missing tail', (t) => {
  const root = mkRoot(t);
  assert.equal(physicalForCreate(path.join(root, 'a', 'b')), path.join(root, 'a', 'b'));
  assert.equal(physicalForCreate(root), root);
});

test('a path below a FILE (ENOTDIR) walks up past it, like a missing one', (t) => {
  const root = mkRoot(t);
  fs.writeFileSync(path.join(root, 'plain'), 'x', 'utf8');
  assert.equal(physicalForCreate(path.join(root, 'plain', 'child')), path.join(root, 'plain', 'child'));
});

test('any other error while walking up (EACCES here) fails closed: null, never the parent that happened to resolve (30a, R-034)', (t) => {
  const root = mkRoot(t);
  const denied = path.join(root, 'locked');
  fs.mkdirSync(denied);
  const eacces = () => Object.assign(new Error('EACCES: permission denied (simulated)'), { code: 'EACCES' });
  const real = fs.realpathSync.native;
  // the helper resolves through the native form (that is the contract under test), so that is the call stubbed
  mock.method(fs.realpathSync, 'native', (p, o) => { if (String(p) === denied) throw eacces(); return real(p, o); });
  assert.equal(physicalForCreate(path.join(denied, 'child')), null);
  mock.restoreAll();
  assert.equal(physicalForCreate(path.join(denied, 'child')), path.join(denied, 'child'), 'without the stub the same path resolves');
});
