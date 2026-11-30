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
  assert.equal(JSON.parse(fs.readFileSync(path.join(SKILL, 'evals', c.files[0]), 'utf8')).enableRouting, false);
  const { pattern } = c.checks.find((k) => k.type === 'output_matches');
  assert.doesNotMatch(pattern, /\(\?[a-z]/, 'inline flags read differently in Python and JavaScript');
  const re = new RegExp(pattern);
  assert.match('Routing is off because the project config sets enableRouting: false.', re);
  assert.match('routing off for this project', re);
  assert.doesNotMatch('Route: delegate-DOWN to haiku at low effort.', re);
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
});
