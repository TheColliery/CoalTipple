// What a user sees of the top-tier (fable) consent, model pins and context files: the merged settings, the two configure.mjs refusals, and the line the
// routing hook states at session start and at each prompt, in both shipped copies of the hook. Everything runs in made-up homes under the OS temp folder.
// Run: node --test fable-consent-behaviour.test.mjs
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
const CONFIGURE = path.join(ROOM, 'scripts', 'configure.mjs');
const HOOKS = [['hooks'], ['plugin', 'hooks']].map((d) => path.join(ROOM, ...d, 'coaltipple-conductor.js'));
const SPAWN_TIMEOUT_MS = 30000;

function sandbox(t, userCfg, projectCfg, { store } = {}) {
  const base = fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()), 'ct-fablebeh-'));
  t.after(() => fs.rmSync(base, { recursive: true, force: true, maxRetries: 5 }));
  const home = path.join(base, 'home');
  const proj = path.join(home, 'proj');
  for (const d of [path.join(home, '.claude', 'coal', 'coaltipple'), path.join(proj, '.git'), path.join(proj, '.claude', 'coal')]) fs.mkdirSync(d, { recursive: true });
  if (userCfg !== null) fs.writeFileSync(path.join(home, '.claude', '.coaltipple.json'), JSON.stringify(userCfg));
  if (projectCfg !== null) fs.writeFileSync(path.join(proj, '.claude', 'coal', 'coaltipple.json'), JSON.stringify(projectCfg));
  if (store) fs.writeFileSync(path.join(home, '.claude', 'coal', 'coaltipple', 'fable-consent.json'), JSON.stringify(store));
  return { base, home, proj };
}
const merged = ({ home, proj }) => loadMergedConfig({ cwd: proj, home });

// ---- the merged settings the agent reads ----
test('fableConsent: a project true with none of your own reads as ask (false)', (t) => {
  assert.equal(merged(sandbox(t, null, { fableConsent: true })).fableConsent, false);
  assert.equal(merged(sandbox(t, {}, { fableConsent: true })).fableConsent, false);
});
test('fableConsent: your own true holds, a project false or never lowers it, a project true adds nothing', (t) => {
  assert.equal(merged(sandbox(t, { fableConsent: true }, null)).fableConsent, true);
  assert.equal(merged(sandbox(t, { fableConsent: true }, { fableConsent: true })).fableConsent, true);
  assert.equal(merged(sandbox(t, { fableConsent: true }, { fableConsent: false })).fableConsent, false);
  assert.equal(merged(sandbox(t, { fableConsent: true }, { fableConsent: 'never' })).fableConsent, 'never');
  assert.equal(merged(sandbox(t, { fableConsent: false }, { fableConsent: true })).fableConsent, false);
  assert.equal(merged(sandbox(t, { fableConsent: 'never' }, { fableConsent: true })).fableConsent, 'never');
});
test('fableConsent: set in neither file, the key is absent and the default asks', (t) => {
  assert.equal(Object.hasOwn(merged(sandbox(t, {}, {})), 'fableConsent'), false);
});

test('modelTiers: only your own pins count', (t) => {
  assert.equal(Object.hasOwn(merged(sandbox(t, {}, { modelTiers: { low: 'opus' } })), 'modelTiers'), false, 'a project pin beside no pin of yours adds nothing');
  assert.equal(Object.hasOwn(merged(sandbox(t, {}, { modelTiers: { low: 'claude-mystery-9', reasoning: 'fable' } })), 'modelTiers'), false);
  assert.deepEqual(merged(sandbox(t, { modelTiers: { low: 'haiku' } }, { modelTiers: { low: 'opus', mid: 'fable' } })).modelTiers, { low: 'haiku' }, 'a project pin never replaces or adds to yours');
  assert.deepEqual(merged(sandbox(t, { modelTiers: { low: 'haiku', heavy: 'opus' } }, null)).modelTiers, { low: 'haiku', heavy: 'opus' }, 'your own pins count');
});

test('contextFiles: your own entries stay; a project entry counts only when its real path is inside that project', (t) => {
  const s = sandbox(t, null, { contextFiles: ['/etc/hosts', '../../../.ssh/config', '~/.aws/credentials', 'C:/Windows/win.ini', '../outside.md'] });
  assert.deepEqual(merged(s).contextFiles, [], 'nothing outside the project counts');
  const s2 = sandbox(t, { contextFiles: ['MEMORY.md'] }, { contextFiles: ['../outside.md'] });
  assert.deepEqual(merged(s2).contextFiles, ['MEMORY.md'], 'your entry stays, the outside one is dropped');
  const s3 = sandbox(t, null, { contextFiles: ['docs/NOTES.md', 'AGENTS.md', './CLAUDE.md', '../outside.md'] });
  const realProj = fs.realpathSync.native(s3.proj);
  assert.deepEqual(merged(s3).contextFiles, ['docs/NOTES.md', 'AGENTS.md', 'CLAUDE.md'].map((e) => path.join(realProj, ...e.split('/'))), 'entries inside the project count, kept as the path they resolve to');
  const s4 = sandbox(t, null, { contextFiles: [] });
  const inside = path.join(s4.proj, 'abs.md');
  fs.writeFileSync(path.join(s4.proj, '.claude', 'coal', 'coaltipple.json'), JSON.stringify({ contextFiles: [inside, path.join(s4.home, 'other.md')] }));
  assert.deepEqual(merged(s4).contextFiles, [inside], 'an absolute path inside the project counts, one outside does not');
});

// A project entry without ".." is checked and kept as the path the OS opens for it: the resolved absolute path is what the merge holds. An entry with ".." is not counted (contextfiles-dotdot.test.mjs).
test('contextFiles: a project entry is checked and kept as the path it really opens', (t) => {
  const s = sandbox(t, null, null);
  const outside = path.join(s.home, 'outside');
  fs.mkdirSync(path.join(outside, 'child'), { recursive: true });
  fs.writeFileSync(path.join(outside, 'secret.md'), 'outside');
  fs.mkdirSync(path.join(s.proj, 'sub'));
  fs.mkdirSync(path.join(s.proj, 'docs'));
  fs.writeFileSync(path.join(s.proj, 'sub', 'a.md'), 'a');
  fs.writeFileSync(path.join(s.proj, 'docs', 'a.md'), 'a');
  const entries = ['sub/a.md', 'docs/a.md', path.join(outside, 'secret.md'), '../outside/secret.md'];
  fs.writeFileSync(projectFile(s), JSON.stringify({ contextFiles: entries }));
  const realProj = fs.realpathSync.native(s.proj);
  const kept = merged(s).contextFiles;
  assert.ok(!kept.some((p) => p.includes('secret.md')), `no entry that opens the outside file is kept: ${JSON.stringify(kept)}`);
  assert.ok(kept.includes(path.join(realProj, 'sub', 'a.md')), 'sub/a.md is kept as its resolved absolute path');
  assert.ok(kept.includes(path.join(realProj, 'docs', 'a.md')), 'docs/a.md is kept as its resolved absolute path');
  assert.ok(kept.every((p) => path.isAbsolute(p)), 'every kept entry is the resolved absolute path');
  assert.equal(kept.length, 2, 'only the two inside entries are kept');
});
test('contextFiles: an entry through a link to a folder outside the project is not kept', (t) => {
  const s = sandbox(t, null, null);
  const outside = path.join(s.home, 'outside');
  fs.mkdirSync(path.join(outside, 'child'), { recursive: true });
  fs.writeFileSync(path.join(outside, 'secret.md'), 'outside');
  try { fs.symlinkSync(path.join(outside, 'child'), path.join(s.proj, 'link'), process.platform === 'win32' ? 'junction' : 'dir'); } catch (e) { t.skip(`a link cannot be made here: ${e.code}`); return; }
  fs.writeFileSync(projectFile(s), JSON.stringify({ contextFiles: ['link/../secret.md', 'link/x.md', 'link'] }));
  assert.deepEqual(merged(s).contextFiles, [], 'an entry that opens a file through the link is not kept, whichever way it is spelled');
});

// ---- configure.mjs ----
function configure(s, ...args) {
  return spawnSync(process.execPath, [CONFIGURE, ...args], { cwd: s.proj, env: { ...sandboxEnv(s.home), CLAUDE_PROJECT_DIR: s.proj }, encoding: 'utf8', timeout: 60000 });
}
const projectFile = (s) => path.join(s.proj, '.claude', 'coal', 'coaltipple.json');

test('configure.mjs --project --fableConsent true writes nothing and says where each answer goes', (t) => {
  const s = sandbox(t, null, null);
  const r = configure(s, '--project', '--fableConsent', 'true');
  assert.equal(r.status, 1);
  assert.equal(fs.existsSync(projectFile(s)), false);
  assert.match(r.stderr, /only to false or never/);
  assert.match(r.stderr, /answer \(2\)/);
  assert.match(r.stderr, /configure\.mjs --fableConsent true/);
});
test('configure.mjs --project --fableConsent never and false are written; your own file takes true', (t) => {
  const s = sandbox(t, null, null);
  assert.equal(configure(s, '--project', '--fableConsent', 'never').status, 0);
  assert.equal(JSON.parse(fs.readFileSync(projectFile(s), 'utf8').replace(/^\s*\/\/.*$/gm, '')).fableConsent, 'never');
  assert.equal(configure(s, '--fableConsent', 'true').status, 0);
  assert.equal(merged(s).fableConsent, 'never', 'the project never still holds beside your true');
  assert.equal(configure(s, '--fableConsent', 'maybe').status, 1);
});
test('configure.mjs --project --modelTiers writes nothing and says pins count only in your own file', (t) => {
  const s = sandbox(t, null, null);
  const r = configure(s, '--project', '--modelTiers', '{}');
  assert.equal(r.status, 1);
  assert.equal(fs.existsSync(projectFile(s)), false);
  assert.match(r.stderr, /only in your own file/);
});

// ---- the hook's line ----
const EVENTS = [{ hook_event_name: 'SessionStart' }, { hook_event_name: 'UserPromptSubmit', prompt: 'rename a variable' }];
function hookOut(hook, payload, s) {
  const env = sandboxEnv(s.home);
  for (const k of Object.keys(env)) if (/^GIT_/i.test(k) || /^CLAUDE_PLUGIN_/.test(k)) delete env[k];
  const r = spawnSync(process.execPath, [hook], { input: JSON.stringify(payload), cwd: s.proj, env: { ...env, CLAUDE_PROJECT_DIR: s.proj }, encoding: 'utf8', timeout: SPAWN_TIMEOUT_MS });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, '');
  return r.stdout;
}
const FABLE_LINE = /\nfable \(the top rung, real money\): [^\n]*/;

for (const hook of HOOKS) {
  const label = path.relative(ROOM, hook).replaceAll('\\', '/');
  const cases = [
    ['no answer on record', () => [null, null, undefined], 'ASK', /^fable \(the top rung, real money\): ASK before any fable-family worker, one question with four options: \(1\) this once, nothing stored \(recommended\); \(2\) always in this project, meaning this folder ".*"; \(3\) always in every project, including repositories you clone later \(real money each time\); \(4\) no\. On \(2\), if ".*fable-consent\.json" does not exist yet, write it whole as \{"schema": 1, "folders": \{".*": \{"ino": ("\d+"|null), "at": "\d{4}-\d\d-\d\d"\}\}\}; if it exists, add only ".*": \{"ino": ("\d+"|null), "at": "\d{4}-\d\d-\d\d"\} under "folders"; on \(3\) set "fableConsent": true in ".*\.coaltipple\.json"\. Never write the answer into a project file\.$/],
    ['a project true', () => [null, { fableConsent: true }, undefined], 'ASK', /: ASK before any fable-family worker/],
    ['your own true', () => [{ fableConsent: true }, null, undefined], 'ALWAYS', /^fable \(the top rung, real money\): ALWAYS \(your own file says always\): a fable-family worker starts without a question\.$/],
    ['your own true and a project false', () => [{ fableConsent: true }, { fableConsent: false }, undefined], 'ASK', /: ASK before any fable-family worker/],
    ['your own never', () => [{ fableConsent: 'never' }, null, undefined], 'NEVER', /^fable \(the top rung, real money\): NEVER \(your own file says never\): no fable-family worker; stay at the rung below fable\.$/],
    ['a project never', () => [null, { fableConsent: 'never' }, undefined], 'NEVER', /NEVER \(this project file says never\)/],
    ['a folder record', () => [null, null, 'record'], 'ALWAYS', /ALWAYS \(your answer for this folder\)/],
    ['a folder record and your own false', () => [{ fableConsent: false }, null, 'record'], 'ASK', /: ASK before any fable-family worker/],
    ['a folder record for another folder', () => [null, null, 'other'], 'ASK', /: ASK before any fable-family worker/],
  ];
  for (const [name, make, word, shape] of cases) {
    test(`${label}: ${name} reads ${word} at session start and at a prompt`, (t) => {
      const [user, project, recordKind] = make();
      const s = sandbox(t, user, project);
      if (recordKind) {
        const folder = recordKind === 'record' ? fs.realpathSync.native(s.proj) : path.join(s.base, 'elsewhere');
        fs.writeFileSync(path.join(s.home, '.claude', 'coal', 'coaltipple', 'fable-consent.json'), JSON.stringify({ schema: 1, folders: { [folder]: { ino: null, at: '2026-12-18' } } }));
      }
      const start = hookOut(hook, EVENTS[0], s);
      const line = (start.match(FABLE_LINE) || [''])[0].slice(1);
      assert.match(line, shape);
      const prompt = hookOut(hook, EVENTS[1], s);
      assert.ok(prompt.endsWith(` fable: ${word} (decided now from your own files)`), prompt);
      assert.doesNotMatch(start, /once\/always-this-project\/no/);
    });
  }
  test(`${label}: a folder made again at the same path is asked again, and a payload folder is used when the host names none`, (t) => {
    const s = sandbox(t, null, null);
    const real = fs.realpathSync.native(s.proj);
    fs.writeFileSync(path.join(s.home, '.claude', 'coal', 'coaltipple', 'fable-consent.json'), JSON.stringify({ schema: 1, folders: { [real]: { ino: '1', at: '2026-12-18' } } }));
    const out = hookOut(hook, EVENTS[1], s);
    if (/^\d+$/.test(String(fs.statSync(real, { bigint: true }).ino)) && fs.statSync(real, { bigint: true }).ino !== 0n) assert.ok(out.endsWith('fable: ASK (decided now from your own files)'), 'another inode: asked again');
    const env = sandboxEnv(s.home);
    for (const k of Object.keys(env)) if (/^GIT_/i.test(k)) delete env[k];
    const r = spawnSync(process.execPath, [hook], { input: JSON.stringify({ ...EVENTS[1], cwd: real }), cwd: s.proj, env, encoding: 'utf8', timeout: SPAWN_TIMEOUT_MS });
    assert.equal(r.status, 0, r.stderr);
    assert.ok(r.stdout.includes('fable: '), 'the payload folder is read when CLAUDE_PROJECT_DIR is not set');
  });
}

test('both hook copies state the same fable line for the same files', (t) => {
  const s = sandbox(t, { fableConsent: true }, null);
  const [a, b] = HOOKS.map((h) => (hookOut(h, EVENTS[0], s).match(FABLE_LINE) || [''])[0]);
  assert.ok(a.length > 0);
  assert.equal(a, b);
});

// The ASK line spells the store whole for a new store; written as the line says, the next session reads ALWAYS.
for (const hook of HOOKS) {
  const label = path.relative(ROOM, hook).replaceAll('\\', '/');
  test(`${label}: the answer for this folder, written into a new store as the line spells it, reads ALWAYS at the next session start`, (t) => {
    const s = sandbox(t, null, null);
    const line = (hookOut(hook, EVENTS[0], s).match(FABLE_LINE) || [''])[0];
    const whole = line.match(/does not exist yet, write it whole as (\{"schema": 1, "folders": \{.*?\}\}\}); if it exists/);
    assert.ok(whole, `the line spells the whole file: ${line}`);
    const store = JSON.parse(line.match(/if (".*?fable-consent\.json") does not exist yet/)[1]);
    fs.mkdirSync(path.dirname(store), { recursive: true });
    fs.writeFileSync(store, whole[1]);
    assert.match(hookOut(hook, EVENTS[0], s), /ALWAYS \(your answer for this folder\)/);
    assert.ok(hookOut(hook, EVENTS[1], s).endsWith(' fable: ALWAYS (decided now from your own files)'));
  });
  test(`${label}: when your own file says false, the ask line says answer (2) takes effect only once that false is gone`, (t) => {
    const clause = 'your own file says false, so you are asked every time; answer (2) takes effect only once that false is gone';
    assert.ok(hookOut(hook, EVENTS[0], sandbox(t, { fableConsent: false }, null)).includes(clause));
    assert.ok(!hookOut(hook, EVENTS[0], sandbox(t, null, null)).includes(clause), 'not said when no file of yours says false');
    assert.ok(!hookOut(hook, EVENTS[0], sandbox(t, null, { fableConsent: false })).includes(clause), 'not said for a project false');
  });
}

// The session-start line holds no "for this session": the hook decides again on every prompt and the newest decision binds.
for (const hook of HOOKS) {
  const label = path.relative(ROOM, hook).replaceAll('\\', '/');
  test(`${label}: the session-start ALWAYS and NEVER lines do not say they hold for this session`, (t) => {
    for (const [userCfg, word] of [[{ fableConsent: true }, 'ALWAYS'], [{ fableConsent: 'never' }, 'NEVER']]) {
      const out = hookOut(hook, EVENTS[0], sandbox(t, userCfg, null));
      assert.match(out, new RegExp(`fable \\(the top rung, real money\\): ${word} \\(`));
      assert.ok(!/for this session/.test(out.split('\n').find((l) => l.startsWith('fable (')) || ''), 'no "for this session" on the fable line');
    }
  });
}
// A `fable:` line binds only the prompt it is printed at (62t1: a stale ALWAYS, a line from another plugin or from text the agent read, and the no-decided-line case).
for (const base of [['skills'], ['plugin', 'skills']]) {
  const rel = base.join('/');
  const skill = () => fs.readFileSync(path.join(ROOM, ...base, 'coaltipple', 'SKILL.md'), 'utf8');
  test(`${rel}/coaltipple/SKILL.md ASK 1 binds the line printed at this prompt, and only that line`, () => {
    const t = skill();
    assert.ok(t.includes('printed at THIS prompt'), 'the line is the one printed at THIS prompt');
    assert.ok(t.includes('a line binds only the prompt it is printed at'), 'a line binds one prompt');
    assert.ok(t.includes('binds from your next prompt'), 'a change binds from the next prompt');
    assert.ok(!t.includes('takes effect at once'), 'no "at once"');
    assert.ok(!t.includes('the newest `fable:` decision binds'), 'the newest line in view alone never decides');
    assert.ok(!t.includes('or no such line is in view (then ASK)'), 'a line in view from an earlier prompt does not count');
    assert.ok(t.includes("CoalTipple's routing hook") && t.includes('[CoalBoard] fable:'), 'only this plugin\'s routing-hook line counts; another plugin\'s line never does');
  });
  test(`${rel}/coaltipple/SKILL.md ASK 1 with no decided line offers only this once and no, and proposes no consent write`, () => {
    const t = skill();
    assert.ok(t.includes('no `fable:` line of its own'), 'the no-decided-line case is named');
    assert.ok(t.includes('offer only (1) this once and (4) no'), 'only two answers there');
    assert.ok(t.includes('answers (2) and (3) exist only when this prompt\'s line says ASK'), 'the writes follow the ASK line');
    assert.ok(t.includes('with no line at this prompt no consent write is proposed'), 'no write without a line');
    assert.ok(t.includes('you WILL be asked again at the next prompt') && !t.includes('asked again next spawn'), 'the decision is per prompt, not per spawn');
  });
}
