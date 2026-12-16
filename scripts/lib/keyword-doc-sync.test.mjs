// Every word SKILL.md's HARD GATE sentence says "the grader + conductor flag" must really be flagged by both.
// The list is READ from the shipped sentence, never copied here. Run: node --test keyword-doc-sync.test.mjs
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { grade } from './grade.mjs';
import { sandboxEnv } from './test-env.mjs';

const repo = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const HOOK = path.join(repo, 'hooks', 'coaltipple-conductor.js');
const HOME = fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()), 'ct-kw-doc-'));
after(() => fs.rmSync(HOME, { recursive: true, force: true }));

function gateWords() {
  const text = fs.readFileSync(path.join(repo, 'skills', 'coaltipple', 'SKILL.md'), 'utf8');
  const m = /anything sensitive\/security\s+—\s+([^()]+?)\s*\(the grader \+ conductor flag these/.exec(text);
  assert.ok(m, 'the HARD GATE sentence was not found in SKILL.md');
  const words = m[1].split(',').map((w) => w.trim()).filter(Boolean);
  assert.ok(words.length > 0, 'the HARD GATE word list is empty');
  return words;
}

function hintOf(prompt) {
  const r = spawnSync(process.execPath, ['--max-old-space-size=256', HOOK], {
    input: JSON.stringify({ hook_event_name: 'UserPromptSubmit', prompt }),
    cwd: HOME, env: sandboxEnv(HOME), encoding: 'utf8', timeout: 20000,
  });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /\[CoalTipple\]/, 'the hook spoke, so a missing hint is a real miss');
  return /Complexity hint: grade (\d) \(([^)]+)\)/.exec(r.stdout);
}

test('every word the HARD GATE sentence names is flagged sensitive by the grader', () => {
  const missed = gateWords().filter((w) => {
    const r = grade({ prompt: `look at the ${w} part` });
    return !(r.sensitive === true && r.grade >= 4);
  });
  assert.deepEqual(missed, [], 'words the doc names that the grader does not flag');
});

test('every word the HARD GATE sentence names raises the conductor hint', () => {
  const missed = gateWords().filter((w) => !hintOf(`look at the ${w} part`));
  assert.deepEqual(missed, [], 'words the doc names that the conductor does not flag');
});

test('longer words that only start like a bare keyword are not flagged', () => {
  for (const w of ['author', 'authored', 'authority', 'auths', 'tokenizer', 'secretary', 'securities']) {
    const prompt = `look at the ${w} part`;
    assert.equal(grade({ prompt }).sensitive, false, w);
    assert.equal(hintOf(prompt), null, w);
  }
});

test('auth and security are flagged inside a hyphenated name or a file name too (56t1: H-1)', () => {
  const prompts = ['fix the auth-flow', 'harden auth-middleware', 'edit auth.js', 'add basic-auth to the proxy', 'a security-sensitive change', 'set the content-security-policy header'];
  assert.deepEqual(prompts.filter((p) => !(grade({ prompt: p }).sensitive === true && grade({ prompt: p }).grade >= 4)), [], 'the grader');
  assert.deepEqual(prompts.filter((p) => !hintOf(p)), [], 'the conductor');
});
