// Hermetic spawn test: the routing hook, copied ALONE (without project-root.cjs) into a sandbox, still exits 0 with nothing on stderr and
// prints what it prints with no project config read. A twin run with the helper beside it reads the project config; the difference is the
// positive effect, so a hook that crashed (no output at all) cannot pass. Run: node --test conductor-helper-missing.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { sandboxEnv } from './test-env.mjs';

const ROOM = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SPAWN_TIMEOUT_MS = 20000;
const SHIPPED = [['hooks'], ['plugin', 'hooks']]; // both shipped copies of the conductor

// The project sets language th: with the helper beside the hook the contract says Thai; without it the project file is not read.
const THAI = 'Respond to the user in Thai';
const DEFAULT_LANG = "Respond to the user in the user's language";
// The project turns routing off: with the helper beside the hook a prompt prints nothing; without it the project file is not read, so the prompt line prints.
const PROMPT_LINE = '[CoalTipple] Route this turn per the resident routing contract.';

function hookEnv(home) {
  const env = sandboxEnv(home);
  for (const k of Object.keys(env)) if (/^GIT_/i.test(k)) delete env[k];
  return env;
}

for (const dir of SHIPPED) {
  test(`${dir.join('/')}: the routing hook copied without its helper file stays silent and reads no project config`, (t) => {
    const root = fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()), 'ct-nohelper-'));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const home = path.join(root, 'home');
    const proj = path.join(root, 'proj');
    const alone = path.join(root, 'alone'); // the hook by itself
    const twin = path.join(root, 'twin'); // the hook with its helper beside it
    for (const d of [home, proj, path.join(proj, '.git'), alone, twin]) fs.mkdirSync(d, { recursive: true });

    const hook = (...p) => path.join(ROOM, ...dir, ...p);
    fs.copyFileSync(hook('coaltipple-conductor.js'), path.join(alone, 'coaltipple-conductor.js'));
    fs.copyFileSync(hook('coaltipple-conductor.js'), path.join(twin, 'coaltipple-conductor.js'));
    fs.copyFileSync(hook('project-root.cjs'), path.join(twin, 'project-root.cjs'));

    const run = (where, payload, config) => {
      fs.rmSync(path.join(proj, '.claude'), { recursive: true, force: true });
      fs.mkdirSync(path.join(proj, '.claude', 'coal'), { recursive: true });
      fs.writeFileSync(path.join(proj, '.claude', 'coal', 'coaltipple.json'), JSON.stringify(config));
      return spawnSync(process.execPath, [path.join(where, 'coaltipple-conductor.js')], {
        input: JSON.stringify(payload), cwd: proj, env: { ...hookEnv(home), CLAUDE_PROJECT_DIR: proj }, encoding: 'utf8', timeout: SPAWN_TIMEOUT_MS,
      });
    };

    // SessionStart: the contract line follows the project's language only when the helper is there.
    const startTwin = run(twin, { hook_event_name: 'SessionStart' }, { language: 'th' });
    assert.equal(startTwin.status, 0, startTwin.stderr);
    assert.equal(startTwin.stderr, '');
    assert.ok(startTwin.stdout.includes(THAI), 'the twin with its helper reads the project language');
    const startAlone = run(alone, { hook_event_name: 'SessionStart' }, { language: 'th' });
    assert.equal(startAlone.status, 0, startAlone.stderr);
    assert.equal(startAlone.stderr, '');
    assert.ok(startAlone.stdout.includes(DEFAULT_LANG), 'without the helper the default language line prints');
    assert.ok(!startAlone.stdout.includes(THAI), 'without the helper the project language is not read');

    // UserPromptSubmit: a project that turns routing off silences the prompt line only when the helper is there.
    const promptPayload = { hook_event_name: 'UserPromptSubmit', prompt: 'rename a variable' };
    const promptTwin = run(twin, promptPayload, { enableRouting: false });
    assert.equal(promptTwin.status, 0, promptTwin.stderr);
    assert.equal(promptTwin.stderr, '');
    assert.equal(promptTwin.stdout, '', 'the twin with its helper reads the project and prints nothing');
    const promptAlone = run(alone, promptPayload, { enableRouting: false });
    assert.equal(promptAlone.status, 0, promptAlone.stderr);
    assert.equal(promptAlone.stderr, '');
    assert.ok(promptAlone.stdout.includes(PROMPT_LINE), 'without the helper the project file is not read, so the prompt line prints');
  });
}
