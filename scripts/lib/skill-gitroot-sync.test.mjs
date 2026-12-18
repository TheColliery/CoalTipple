// The project folder the skill tells the agent to read is the one the code reads. README.md states the rule once (the `<gitroot>` paragraph);
// each shipped copy of SKILL.md's definition must state the same five things, and the older "nearest ancestor holding .git" wording must be gone.
// Run: node --test skill-gitroot-sync.test.mjs
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOM = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (...p) => fs.readFileSync(path.join(ROOM, ...p), 'utf8');

// The README paragraph: the one that opens with the bolded `<gitroot>`.
function readmeRule() {
  const para = read('README.md').split(/\r?\n\r?\n/).find((p) => p.startsWith('**`<gitroot>`**'));
  assert.ok(para, 'README.md has its <gitroot> paragraph');
  return para;
}
// The SKILL.md definition: from its bolded `<gitroot>` to the end of that bullet line.
function skillRule(file) {
  const line = read(...file).split(/\r?\n/).find((l) => l.includes('**`<gitroot>` is'));
  assert.ok(line, `${file.join('/')} has its <gitroot> definition`);
  return line.slice(line.indexOf('**`<gitroot>` is'));
}

// What each text must say, as one pattern per text: the README's words and the SKILL's words differ, the five facts do not.
const FACTS = [
  ['the start folder is where the session was opened', /^\*\*`<gitroot>`\*\* is the session's start folder/i, /start folder \(the folder this session was opened in\)/i],
  ['inside home the search stops at home', /A search that starts inside your home folder never goes above it/i, /inside the user's home folder[^;]*never above home/i],
  ['above the start folder a .git counts only when you own it', /counts only when you own it: you must own both that folder and its `\.git`/i, /above it whose `\.git` you can confirm[^;]*owns together with the folder/i],
  ['on Windows no owner can be read, so nothing above counts', /On Windows no owner can be read/i, /on Windows you cannot, so none above counts/i],
  ['when no .git counts the start folder is the project folder', /The start folder's own `\.git` always counts/i, /`<gitroot>` is the start folder itself[^.]*never one above it/i],
];

test('README states each of the five facts', () => {
  const para = readmeRule();
  assert.deepEqual(FACTS.filter(([, inReadme]) => !inReadme.test(para)).map(([name]) => name), []);
});

for (const dir of [['skills'], ['plugin', 'skills']]) {
  test(`${dir.join('/')}/coaltipple/SKILL.md states each of the five facts`, () => {
    const rule = skillRule([...dir, 'coaltipple', 'SKILL.md']);
    assert.deepEqual(FACTS.filter(([, , inSkill]) => !inSkill.test(rule)).map(([name]) => name), []);
  });

  test(`${dir.join('/')}: no file still says the project folder is the nearest ancestor with a .git`, () => {
    const files = [[...dir, 'coaltipple', 'SKILL.md'], [dir[0] === 'skills' ? 'commands' : 'plugin/commands', 'update.md']];
    for (const f of files) {
      const text = read(...f.flatMap((x) => x.split('/')));
      assert.doesNotMatch(text, /nearest ancestor holding `\.git`/, f.join('/'));
      assert.doesNotMatch(text, /no `\.git` anywhere above/, f.join('/'));
    }
  });
}
