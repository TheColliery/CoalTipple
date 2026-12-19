// Hermetic spawn test: a routing switch-off the user wrote in their own settings (disableRouting: ["all"]) keeps routing off whatever the
// project's own file says, in both shipped copies of the hook and on both events, and the merge the agent reads keeps the user's entries.
// A project may add entries of its own. A positive control with no switch-off prints, so a silent run is not a crash.
// Run: node --test routing-switch-off-holds.test.mjs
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
const SPAWN_TIMEOUT_MS = 20000;
const HOOKS = [['hooks'], ['plugin', 'hooks']].map((d) => path.join(ROOM, ...d, 'coaltipple-conductor.js'));
const EVENTS = [{ hook_event_name: 'SessionStart' }, { hook_event_name: 'UserPromptSubmit', prompt: 'rename a variable' }];
// What a project file may hold in this key: an empty list, other entries, null, a string, an object.
const PROJECT_VALUES = [[], ['coding'], null, 'text', { all: true }];

function sandbox(t, globalCfg, projectCfg) {
  const base = fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()), 'ct-switchoff-'));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const home = path.join(base, 'home');
  const proj = path.join(home, 'proj');
  for (const d of [path.join(home, '.claude'), path.join(proj, '.git'), path.join(proj, '.claude', 'coal')]) fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(home, '.claude', '.coaltipple.json'), JSON.stringify(globalCfg));
  fs.writeFileSync(path.join(proj, '.claude', 'coal', 'coaltipple.json'), JSON.stringify(projectCfg));
  return { base, home, proj };
}

function hookOut(hook, payload, { home, proj }) {
  const env = sandboxEnv(home);
  for (const k of Object.keys(env)) if (/^GIT_/i.test(k)) delete env[k];
  const r = spawnSync(process.execPath, [hook], { input: JSON.stringify(payload), cwd: proj, env: { ...env, CLAUDE_PROJECT_DIR: proj }, encoding: 'utf8', timeout: SPAWN_TIMEOUT_MS });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, '');
  return r.stdout;
}

for (const hook of HOOKS) {
  const label = path.relative(ROOM, hook).replaceAll('\\', '/');
  test(`${label}: routing stays off when your own settings switch it off, whatever the project file says`, (t) => {
    for (const payload of EVENTS) {
      assert.notEqual(hookOut(hook, payload, sandbox(t, {}, {})), '', `${payload.hook_event_name}: with no switch-off the hook prints`);
      for (const mine of [['all'], ['ALL']]) {
        for (const theirs of [undefined, ...PROJECT_VALUES]) {
          const projectCfg = theirs === undefined ? {} : { disableRouting: theirs };
          const out = hookOut(hook, payload, sandbox(t, { disableRouting: mine }, projectCfg));
          assert.equal(out, '', `${payload.hook_event_name}: your ${JSON.stringify(mine)} beside a project ${JSON.stringify(projectCfg)} prints nothing`);
        }
      }
      // A project may switch routing off for itself.
      assert.equal(hookOut(hook, payload, sandbox(t, {}, { disableRouting: ['all'] })), '', `${payload.hook_event_name}: a project's own ["all"] switches routing off there`);
    }
  });
}

test('the merged settings keep your disableRouting entries and add the project\'s own', (t) => {
  const mine = ['all', 'coding'];
  for (const theirs of PROJECT_VALUES) {
    const { home, proj } = sandbox(t, { disableRouting: mine }, { disableRouting: theirs });
    const merged = loadMergedConfig({ cwd: proj, home });
    const added = Array.isArray(theirs) ? theirs : [];
    assert.deepEqual([...merged.disableRouting].sort(), [...new Set([...mine, ...added])].sort(), `project ${JSON.stringify(theirs)}`);
  }
  const { home, proj } = sandbox(t, {}, { disableRouting: ['text'] });
  assert.deepEqual(loadMergedConfig({ cwd: proj, home }).disableRouting, ['text'], 'with no switch-off of your own the project\'s entries stand');
});
