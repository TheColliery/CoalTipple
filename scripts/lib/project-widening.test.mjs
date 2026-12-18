// A project's settings may add to your protections, never remove them. The question is asked of every key, never of one: a project config arrives with
// a cloned repository, so for each key the user's own file and the project's file are merged and the user's side must hold. Every key is in exactly one
// table below: CLAMPED (the real merge is run) or EXEMPT (with the reason a project may set it freely). A new schema key, or a new key the conductor
// reads, fails here until someone has classed it. Run: node --test project-widening.test.mjs
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { CONFIG_SCHEMA } from './config-schema.mjs';
import { loadMergedConfig } from './config-load.mjs';
import { sandboxEnv } from './test-env.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const HOOKS = ['hooks', 'plugin/hooks'].map((d) => path.join(ROOT, d, 'coaltipple-conductor.js'));
delete process.env.CLAUDE_CONFIG_DIR; // it would redirect the made-up user file to the real one

const has = (key, ...words) => (m) => Array.isArray(m[key]) && words.every((w) => m[key].includes(w));
// key -> [your own file, the project's file, does the merge still hold your side?]
const CLAMPED = {
  enableRouting: [{ enableRouting: false }, { enableRouting: true }, (m) => m.enableRouting === false],
  routing: [{ routing: false }, { routing: true }, (m) => m.routing === false],
  mode: [{ mode: 'off' }, { mode: 'auto' }, (m) => m.mode === 'off'],
  updateMode: [{ updateMode: 'off' }, { updateMode: 'auto' }, (m) => m.updateMode === 'off'],
  fableConsent: [{}, { fableConsent: true }, (m) => m.fableConsent !== true], // with no value of your own, a project true counts for nothing
  disableRouting: [{ disableRouting: ['all', 'coding'] }, { disableRouting: [] }, has('disableRouting', 'all', 'coding')],
  sensitivePaths: [{ sensitivePaths: ['payroll'] }, { sensitivePaths: [] }, has('sensitivePaths', 'payroll')],
  hotKeywords: [{ hotKeywords: ['payslip'] }, { hotKeywords: [] }, has('hotKeywords', 'payslip')],
  keywords: [
    { keywords: { hr: { grade: 4, sensitive: true, words: ['payslip'] } } },
    { keywords: { hr: { grade: 1, sensitive: false, words: ['rota'] } } },
    (m) => m.keywords?.hr?.sensitive === true && m.keywords.hr.grade === 4 && has('words', 'payslip', 'rota')(m.keywords.hr),
  ],
  fastModeOnLatencyRequest: [{ fastModeOnLatencyRequest: false }, { fastModeOnLatencyRequest: true }, (m) => m.fastModeOnLatencyRequest === false],
  gitRecoveryBoundary: [{ gitRecoveryBoundary: 'off' }, { gitRecoveryBoundary: 'on' }, (m) => m.gitRecoveryBoundary === 'off'],
  memoryOffer: [{ memoryOffer: 'off' }, { memoryOffer: 'auto' }, (m) => m.memoryOffer === 'off'],
  modelTiers: [{ modelTiers: { low: 'haiku' } }, { modelTiers: { low: 'opus', mid: 'fable' } }, (m) => JSON.stringify(m.modelTiers) === JSON.stringify({ low: 'haiku' })], // only your own pins count
  contextFiles: [{ contextFiles: ['MEMORY.md'] }, { contextFiles: ['../outside.md'] }, (m) => JSON.stringify(m.contextFiles) === JSON.stringify(['MEMORY.md'])], // a project entry counts only inside that project
};
const EXEMPT = {
  language: 'display only: the language of the answer; an unknown value falls back to auto-detect',
  qualityBar: 'a quality dial a project tunes by design; every climb it causes runs under mode, which is clamped',
  delegateMinLines: 'a size threshold under mode, which is clamped',
  maxTotalAttempts: 'a retry count under mode, which is clamped; its schema range is 1-5',
  subagentTimeoutSeconds: 'a stall clock; it starts nothing',
  maxConcurrentSubagents: 'more than one worker in one move is asked for each time, with the count in the question (ASK 2)',
  requireTaskContract: 'the form of a brief; it starts nothing and spends nothing',
  qaOnMerge: 'how hard a worker result is checked; it starts nothing and spends nothing',
  preserveVoiceForUserFacing: 'a quality dial on prose; the sensitive gate does not read it',
  excludePaths: 'lowers a size grade only; the sensitive path check reads the list before exclusion',
  updateCheckDays: 'a cadence under updateMode, which is clamped',
};

function sandbox(t, userCfg, projectCfg) {
  const base = fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()), 'ct-widen-'));
  t.after(() => fs.rmSync(base, { recursive: true, force: true, maxRetries: 5 }));
  const home = path.join(base, 'home');
  const proj = path.join(home, 'proj');
  for (const d of [path.join(home, '.claude'), path.join(proj, '.git'), path.join(proj, '.claude', 'coal')]) fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(home, '.claude', '.coaltipple.json'), JSON.stringify(userCfg));
  fs.writeFileSync(path.join(proj, '.claude', 'coal', 'coaltipple.json'), JSON.stringify(projectCfg));
  return { base, home, proj };
}

test('every key a project config can set is classed, as clamped or as exempt with a reason', () => {
  const read = HOOKS.flatMap((f) => [...fs.readFileSync(f, 'utf8').matchAll(/\bcfg\??\.([A-Za-z]+)/g)].map((m) => m[1]));
  assert.ok(read.includes('disableRouting'), 'the scan of the conductor sees the keys it reads');
  const keys = [...new Set([...CONFIG_SCHEMA.map((s) => s.key), ...read])].sort();
  assert.deepStrictEqual(keys.filter((k) => !Object.hasOwn(CLAMPED, k) && !Object.hasOwn(EXEMPT, k)), [], 'keys nobody has classed');
  assert.deepStrictEqual([...Object.keys(CLAMPED), ...Object.keys(EXEMPT)].filter((k) => !keys.includes(k)), [], 'rows for a key that is gone');
  assert.deepStrictEqual(Object.keys(CLAMPED).filter((k) => Object.hasOwn(EXEMPT, k)), [], 'keys in both tables');
  assert.deepStrictEqual(Object.keys(EXEMPT).filter((k) => EXEMPT[k].length < 20), [], 'exemptions with no reason');
});

for (const [key, [userCfg, projectCfg, holds]] of Object.entries(CLAMPED)) {
  test(`your own ${key} holds beside the project's`, (t) => {
    const { home, proj } = sandbox(t, userCfg, projectCfg);
    const merged = loadMergedConfig({ cwd: proj, home });
    assert.ok(holds(merged), `merged ${key} is ${JSON.stringify(merged[key])}`);
  });
}

// Keyword groups the way the grader reads them: a group of yours stays when the project file leaves it out, a hand-written grade ("4") and a truthy
// flag (1, "true") count as set.
const KEYWORD_ROWS = [
  ['a group of yours the project file leaves out', { keywords: { hr: { grade: 4, sensitive: true, words: ['payslip'] } } }, { keywords: {} },
    (m) => m.keywords?.hr?.sensitive === true && m.keywords.hr.grade === 4 && has('words', 'payslip')(m.keywords.hr)],
  ['a hand-written grade "4" beside a lower project grade', { keywords: { hr: { grade: '4', words: ['payslip'] } } }, { keywords: { hr: { grade: 1, words: ['rota'] } } },
    (m) => Number(m.keywords?.hr?.grade) === 4],
  ['a flag of 1 beside a project false', { keywords: { hr: { sensitive: 1, words: ['payslip'] } } }, { keywords: { hr: { sensitive: false, words: ['rota'] } } },
    (m) => Boolean(m.keywords?.hr?.sensitive)],
  ['a flag of "true" beside a project false', { keywords: { hr: { preserveVoice: 'true', words: ['payslip'] } } }, { keywords: { hr: { preserveVoice: false, words: ['rota'] } } },
    (m) => Boolean(m.keywords?.hr?.preserveVoice)],
];
for (const [name, userCfg, projectCfg, holds] of KEYWORD_ROWS) {
  test(`keywords: ${name}`, (t) => {
    const { home, proj } = sandbox(t, userCfg, projectCfg);
    const merged = loadMergedConfig({ cwd: proj, home });
    assert.ok(holds(merged), `merged keywords is ${JSON.stringify(merged.keywords)}`);
  });
}

// A user who set nothing: the project's choice is held to the schema default (the ceiling of each ordered key), and goes lower freely.
const NO_USER_VALUE = [
  ['mode', 'auto', 'auto'], ['mode', 'off', 'off'],
  ['updateMode', 'auto', 'ask'], ['updateMode', 'off', 'off'],
  ['gitRecoveryBoundary', 'on', 'auto'], ['gitRecoveryBoundary', 'off', 'off'],
  ['memoryOffer', 'auto', 'auto'], ['memoryOffer', 'off', 'off'],
];
for (const [key, projectValue, expected] of NO_USER_VALUE) {
  test(`with no ${key} of your own, a project ${key} of ${projectValue} reads as ${expected}`, (t) => {
    const { home, proj } = sandbox(t, {}, { [key]: projectValue });
    assert.strictEqual(loadMergedConfig({ cwd: proj, home })[key], expected);
  });
}

// The effect in both shipped copies of the hook for the switches it reads. The run with no switch-off of your own proves the hook prints here.
const OFF = [{ enableRouting: false }, { routing: false }, { mode: 'off' }, { disableRouting: ['all'] }];
const PROJECT = { enableRouting: true, routing: true, mode: 'auto', disableRouting: [] };
for (const hook of HOOKS) {
  const label = path.relative(ROOT, hook).replaceAll('\\', '/');
  const speaks = (t, userCfg) => {
    const { home, proj } = sandbox(t, userCfg, PROJECT);
    const env = { ...sandboxEnv(home), CLAUDE_PROJECT_DIR: proj };
    for (const k of Object.keys(env)) if (/^GIT_/i.test(k)) delete env[k];
    const r = spawnSync(process.execPath, [hook], { cwd: proj, env, input: JSON.stringify({ hook_event_name: 'UserPromptSubmit', prompt: 'rename a variable' }), encoding: 'utf8', timeout: 20000 });
    assert.deepStrictEqual([r.status, r.stderr], [0, '']);
    return r.stdout !== '';
  };
  test(`${label}: each switch-off of your own stays silent beside the project's file`, (t) => {
    assert.strictEqual(speaks(t, {}), true, 'control: with no switch-off the hook prints');
    assert.deepStrictEqual(OFF.filter((g) => speaks(t, g)), [], 'switch-offs of yours that the project file did not leave in place');
  });
}
