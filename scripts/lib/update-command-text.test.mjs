// The auto check of /coaltipple:update, in both shipped copies of commands/update.md: the releases page or API first; git only from the home
// folder, in the same shell call, never from the project's folder. Zero-dep: node:test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOM = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PARAGRAPH = "1. Read the newest published version from the repository's GitHub releases page or API. If only git is at hand, change to your home folder first and, only if that worked, run `git ls-remote --refs --tags --sort=-v:refname https://github.com/TheColliery/CoalTipple.git` there, in the same shell call. Never run it from the folder of the project you are working in. The first line is the newest; parse its trailing `vX.Y.Z`.";
const BARE_COMMAND = 'git ls-remote --tags --sort=-v:refname';

for (const copy of [['commands'], ['plugin', 'commands']]) {
  test(`${copy.join('/')}/update.md reads the releases first and runs git only from the home folder`, () => {
    const text = fs.readFileSync(path.join(ROOM, ...copy, 'update.md'), 'utf8');
    assert.ok(text.split(/\r?\n/).includes(PARAGRAPH), 'the step is there word for word');
    assert.ok(!text.includes(BARE_COMMAND), 'no command line that runs from wherever the shell stands');
  });
}
