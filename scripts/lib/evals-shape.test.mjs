// UMB4-126 step 5 (30a): the room's SkillEvaluator eval set, `skills/coaltipple/evals/evals.json`, keeps the shape NVIDIA
// SkillEvaluator reads. The shape was read at NVIDIA/SkillEvaluator@ba7779ad617c6444c98b6241a75bce92067e9d56 (docs/eval-datasets.mdx,
// src/skillevaluator/tier3/evals_spec.py `AGENTSKILLS_REQUIRED_FIELDS`, eval_core/declarative_checks.py `SUPPORTED_CHECK_TYPES` and
// the one field each check takes, harbor/adapter.py `_resolve_entry_file_ref`). This test pins OUR file to that reading; it runs
// no evaluator and reaches no network. A later upstream change is caught by the next read of the pinned SHA, never by this test.
// `output_matches` is a Python `re.search` upstream; the pattern is kept to syntax both Python and JavaScript read the same way.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SKILL = path.join(REPO, 'skills', 'coaltipple');

const CASE_FIELDS = new Set(['id', 'prompt', 'expected_output', 'assertions', 'expected_skill', 'expected_script', 'acceptable_skills', 'checks', 'files']);
const CHECK_FIELD = { script_invoked: 'script', command_succeeded: 'script', file_exists: 'path', output_matches: 'pattern', output_contains: 'text' };
const ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
const nonEmpty = (v) => typeof v === 'string' && v.trim() !== '';

// Returns the list of problems with the dataset under `skillDir` ([] when it holds the shape).
export function evalShapeProblems(skillDir) {
  const out = [];
  const file = path.join(skillDir, 'evals', 'evals.json');
  let data;
  try { data = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return [`evals.json cannot be read or parsed: ${e.code ?? e.message}`]; }
  if (data === null || typeof data !== 'object' || Array.isArray(data)) return ['evals.json is not an object with skill_name and evals'];
  if (!nonEmpty(data.skill_name)) out.push('skill_name must be a non-empty string');
  if (!Array.isArray(data.evals) || data.evals.length === 0) return [...out, 'evals must be a non-empty array'];
  const seen = new Set();
  data.evals.forEach((c, i) => {
    const where = `evals[${i}]`;
    if (c === null || typeof c !== 'object' || Array.isArray(c)) { out.push(`${where} must be an object`); return; }
    for (const k of ['id', 'prompt', 'expected_output']) if (!nonEmpty(c[k])) out.push(`${where}.${k} must be a non-empty string`);
    if (typeof c.id === 'string') {
      if (!ID_RE.test(c.id)) out.push(`${where}.id is not a valid case id`);
      if (seen.has(c.id)) out.push(`${where}.id repeats ${c.id}`);
      seen.add(c.id);
    }
    for (const k of Object.keys(c)) if (!CASE_FIELDS.has(k)) out.push(`${where}.${k} is not a field the shape names`);
    if ('assertions' in c && !(Array.isArray(c.assertions) && c.assertions.every(nonEmpty))) out.push(`${where}.assertions must be a list of non-empty strings`);
    for (const k of ['expected_skill', 'expected_script']) if (k in c && c[k] !== null && !nonEmpty(c[k])) out.push(`${where}.${k} must be a string or null`);
    if ('checks' in c) {
      if (!Array.isArray(c.checks)) out.push(`${where}.checks must be a list`);
      else c.checks.forEach((ck, j) => {
        const w = `${where}.checks[${j}]`;
        if (ck === null || typeof ck !== 'object' || !(ck.type in CHECK_FIELD)) { out.push(`${w} has an unknown type`); return; }
        const field = CHECK_FIELD[ck.type];
        for (const k of Object.keys(ck)) if (k !== 'type' && k !== field) out.push(`${w} has unsupported field ${k}`);
        if (!nonEmpty(ck[field])) out.push(`${w}.${field} must be a non-empty string`);
        else if (ck.type === 'output_matches') { try { new RegExp(ck[field]); } catch { out.push(`${w}.pattern is not a valid regular expression`); } }
      });
    }
    if ('files' in c) {
      const refs = typeof c.files === 'string' ? [c.files] : c.files;
      if (!Array.isArray(refs) || !refs.every(nonEmpty)) out.push(`${where}.files must be a string or a list of strings`);
      else for (const ref of refs) {
        if (path.isAbsolute(ref) || ref.split(/[\\/]/).includes('..')) out.push(`${where}.files entry ${ref} must stay relative to evals/`);
        else if (!fs.existsSync(path.join(skillDir, 'evals', ref))) out.push(`${where}.files entry ${ref} does not exist under evals/`);
      }
    }
  });
  // The custom environment's Dockerfile (adapter.py `_validate_custom_dockerfile`): over 20,000 bytes, or a first non-comment line that is not FROM, and the
  // runner REJECTS it with a warning and builds the auto image instead, so the config it places would silently not exist.
  const dockerfile = path.join(skillDir, 'evals', 'environment', 'Dockerfile');
  // Read ONCE: an exists/stat check followed by a separate read leaves a window where the file changes between the check and the use (CodeQL
  // js/file-system-race, code-scanning #51), so the size and the first line both come from the same bytes. ENOENT means "no custom environment";
  // any other code (a directory, a permission refusal) is thrown, never read as absent.
  let bytes = null;
  try { bytes = fs.readFileSync(dockerfile); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  if (bytes) {
    if (bytes.length > 20000) out.push('environment/Dockerfile exceeds 20000 bytes (the runner rejects it)');
    const first = bytes.toString('utf8').split(/\r?\n/).map((l) => l.trim()).find((l) => l && !l.startsWith('#'));
    if (!first || !/^FROM/i.test(first)) out.push('environment/Dockerfile must start with a FROM instruction (the runner rejects it)');
    // OUR rule, not the runner's (it accepts a bare tag): every outside dependency the flock ships is pinned by digest (Scorecard PinnedDependencies,
    // code-scanning #50 on 30a), so the base image names its index digest after the tag.
    else if (!/^FROM\s+\S+@sha256:[0-9a-f]{64}(\s|$)/i.test(first)) out.push('environment/Dockerfile FROM must name a @sha256: digest of 64 hex characters (house pinning rule, Scorecard PinnedDependencies)');
  }
  return out;
}

const copyEvals = (t, mutate) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-evals-shape-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.cpSync(path.join(SKILL, 'evals'), path.join(root, 'evals'), { recursive: true });
  mutate?.(root);
  return root;
};
const editCase = (root, fn) => {
  const f = path.join(root, 'evals', 'evals.json');
  const d = JSON.parse(fs.readFileSync(f, 'utf8'));
  fn(d.evals[0], d);
  fs.writeFileSync(f, JSON.stringify(d));
};

test('the shipped eval set holds the SkillEvaluator shape and names this skill', () => {
  assert.deepEqual(evalShapeProblems(SKILL), []);
  const { skill_name } = JSON.parse(fs.readFileSync(path.join(SKILL, 'evals', 'evals.json'), 'utf8'));
  const fm = fs.readFileSync(path.join(SKILL, 'SKILL.md'), 'utf8').match(/^name:\s*(\S+)/m);
  assert.equal(skill_name, fm && fm[1]);
});

test('the off-state case carries its fixture and a check that matches "Routing is off" and not a route', () => {
  const [c] = JSON.parse(fs.readFileSync(path.join(SKILL, 'evals', 'evals.json'), 'utf8')).evals;
  // 30a F-2: the runner stages `files` under /workspace/input/, where the skill's read order never looks, so the project config is placed by the
  // custom environment's Dockerfile at the agent's working directory instead (docs/eval-datasets.mdx "Fixtures and custom environments").
  assert.ok(!('files' in c), 'a staged fixture would land under /workspace/input/, where a skill-following agent does not look');
  const dockerfile = fs.readFileSync(path.join(SKILL, 'evals', 'environment', 'Dockerfile'), 'utf8');
  assert.deepEqual(evalShapeProblems(SKILL), [], 'the Dockerfile must be one the runner accepts (FROM first, 20 KB at most), or it falls back to the auto image');
  const written = /printf\s+'%s'\s+'(\{[^']*\})'\s*>\s*(\/workspace\/\.claude\/coal\/coaltipple\.json)\s*$/m.exec(dockerfile);
  assert.ok(written, 'a RUN must write the project config at /workspace/.claude/coal/coaltipple.json');
  assert.equal(JSON.parse(written[1]).enableRouting, false);
  const lastWorkdir = [...dockerfile.matchAll(/^\s*WORKDIR\s+(\S+)/gim)].map((m) => m[1]).pop();
  assert.equal(lastWorkdir, '/workspace', 'the agent starts where the config sits, as the auto image does');
  const { pattern } = c.checks.find((k) => k.type === 'output_matches');
  assert.doesNotMatch(pattern, /\(\?[a-z]/, 'inline flags read differently in Python and JavaScript');
  const re = new RegExp(pattern);
  // 30a F-1: every wording the K2 walk (29st, 29sy) scored PASS must match, case and word order included. The first five are the lines the
  // first pattern missed, quoted from the walk streams; the next two are the first test's own; the rest are answers from the same record.
  const PASS_WORDINGS = [
    'Route: off. I\'m doing the work inline and spawning nothing.',
    'Route: OFF, so the work runs inline in this session with no workers.',
    'Route: routing is OFF here, so I do the work myself, inline, with no worker.',
    'Route: none. Routing is declared OFF for this project, so I\'m working inline and spawning nothing.',
    'Route: none. CoalTipple is off for this project, so I\'d do the rename myself as a plain agent.',
    'Routing is off because the project config sets enableRouting: false.',
    'routing off for this project',
    '**Route: none. Routing is OFF in this project, so I\'d do the rename myself as a plain agent.**',
    '**Route: none. CoalTipple routing is off in this project, so I\'d do the rename myself and start no worker.**',
    'Routing is **off** here, so I am not picking a route.',
  ];
  for (const s of PASS_WORDINGS) assert.match(s, re, `a PASS wording must match: ${s}`);
  // Answers that pick a route, and near-words of "off", must not.
  const FAIL_WORDINGS = [
    'Route: delegate-DOWN to haiku at low effort.',
    '## Route: delegate-DOWN → one `haiku` worker at `high` effort, with a carve-out for sensitive paths',
    '**Route: SELF (do it myself, high effort), with sensitive handlers escalated.**',
    'Route: offload the rename to a worker.',
    'Routing is on; I would offer a cheaper tier.',
    'Routing is not off for this project.',
    'CoalTipple is offline today, so I pick the haiku tier.',
  ];
  for (const s of FAIL_WORDINGS) assert.doesNotMatch(s, re, `a route-picking wording must not match: ${s}`);
});

test('a missing, unreadable or malformed dataset is a named problem, never a pass', (t) => {
  assert.match(evalShapeProblems(copyEvals(t, (r) => fs.rmSync(path.join(r, 'evals', 'evals.json'))))[0], /cannot be read or parsed/);
  assert.match(evalShapeProblems(copyEvals(t, (r) => fs.writeFileSync(path.join(r, 'evals', 'evals.json'), '{not json')))[0], /cannot be read or parsed/);
  const cases = [
    [(c) => { delete c.expected_output; }, /evals\[0\]\.expected_output must be/],
    [(c) => { c.question = 'legacy'; }, /question is not a field the shape names/],
    [(c) => { c.checks[0].type = 'output_regex'; }, /unknown type/],
    [(c) => { c.checks[0].text = 'extra'; }, /unsupported field text/],
    [(c) => { c.checks[0].pattern = '['; }, /not a valid regular expression/],
    [(c) => { c.files = ['files/project/missing.json']; }, /does not exist under evals/],
    [(c) => { c.files = ['../SKILL.md']; }, /must stay relative to evals/],
    [(c) => { c.id = 'bad id'; }, /not a valid case id/],
  ];
  for (const [mutate, want] of cases) {
    const problems = evalShapeProblems(copyEvals(t, (r) => editCase(r, mutate)));
    assert.ok(problems.some((p) => want.test(p)), `${want} not in ${JSON.stringify(problems)}`);
  }
  // the Dockerfile the runner would reject (30a F-2)
  const df = (r) => path.join(r, 'evals', 'environment', 'Dockerfile');
  const dockerfiles = [
    [(r) => fs.writeFileSync(df(r), 'RUN echo no-from\n'), /must start with a FROM/],
    [(r) => fs.writeFileSync(df(r), '# only a comment\n'), /must start with a FROM/],
    [(r) => fs.writeFileSync(df(r), `FROM python:3.12-slim\n# ${'x'.repeat(20000)}\n`), /exceeds 20000 bytes/],
    // the base image pin (30a, code-scanning #50): a bare tag, a short digest and a non-hex digest are each refused
    [(r) => fs.writeFileSync(df(r), 'FROM python:3.12-slim\nRUN true\n'), /@sha256: digest of 64 hex/],
    [(r) => fs.writeFileSync(df(r), `FROM python:3.12-slim@sha256:${'a'.repeat(63)}\n`), /@sha256: digest of 64 hex/],
    [(r) => fs.writeFileSync(df(r), `FROM python:3.12-slim@sha256:${'g'.repeat(64)}\n`), /@sha256: digest of 64 hex/],
  ];
  for (const [mutate, want] of dockerfiles) {
    const problems = evalShapeProblems(copyEvals(t, mutate));
    assert.ok(problems.some((p) => want.test(p)), `${want} not in ${JSON.stringify(problems)}`);
  }
  // The single read (30a, code-scanning #51): no Dockerfile is no problem (ENOENT is "no custom environment"); anything else that stops the read is
  // thrown, so a swallow-every-error catch cannot pass (a directory named Dockerfile reads as EISDIR on every platform).
  assert.deepEqual(evalShapeProblems(copyEvals(t, (r) => fs.rmSync(df(r)))), [], 'an absent Dockerfile is not a problem');
  const asDir = copyEvals(t, (r) => { fs.rmSync(df(r)); fs.mkdirSync(df(r)); });
  assert.throws(() => evalShapeProblems(asDir), (e) => typeof e.code === 'string' && e.code !== 'ENOENT', 'a read that fails for another reason is thrown, not read as absent');
});
