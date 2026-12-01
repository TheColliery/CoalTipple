// T-29st-1 (29sy): both shipped SKILL.md copies carry ONE prose sentence, before the first acting step (`## Step 1`), that
// orders the agent to READ the (merged) config and check the OFF-STATE first. The K2 walk (29st) passed exactly when the
// leaf read the project config (32 of 32), and a slash-invoked /coaltipple may arrive with no conductor line, so the order
// has to live in the skill text. Ported from the reviewer's throwaway witness (scratchpad/29sw/rv/rv-offstate-first.mjs);
// reads the working-tree files, makes no git call. Zero-dep (node:test + built-ins).
//
// LIMIT, recorded by the reviewer and kept: PRESENCE IS NOT OBEDIENCE. This test pins that the sentence is there, in the
// right place; only a walk measures whether an agent follows it. Table rows are skipped (the Grants `read` row names the
// merged config while declaring a grant, not an order of steps), so an order written only inside a table row reads RED.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const FILES = ['skills/coaltipple/SKILL.md', 'plugin/skills/coaltipple/SKILL.md'];
const READ = /\b(read|re-read|open|load|check)\b/i;
const CONFIG = /\bconfig\b/i;
const OFF = /\boff-state\b|\benableRouting\b|\bmode:\s*'?off|\brouting (is )?off\b/i;
// `\bfirst\b` alone matches "first-found" (a hyphen is a word boundary), the cascade word all over SKILL.md: not an order (29sy F-4).
const ORDER = /\bbefore\b|\bfirst\b(?!-)/i;

// The sentences before `## Step 1` (frontmatter and table rows left out) that carry all four parts at once.
export function offStateFirstSentences(text) {
  const lines = text.split(/\r?\n/);
  const stop = lines.findIndex((l) => /^## Step 1\b/.test(l));
  if (stop < 0) return null;
  const close = lines.indexOf('---', 1);
  const before = lines.slice(close + 1, stop).filter((l) => !/^\s*\|/.test(l)).join('\n');
  return before.split(/(?<=[.!?])\s+|\n/).map((s) => s.trim()).filter(Boolean)
    .filter((s) => READ.test(s) && CONFIG.test(s) && OFF.test(s) && ORDER.test(s));
}

for (const f of FILES) {
  test(`${f}: a sentence before "## Step 1" orders the config read and the off-state check first`, () => {
    const hits = offStateFirstSentences(fs.readFileSync(path.join(REPO, f), 'utf8'));
    assert.notEqual(hits, null, `${f} has no "## Step 1" heading`);
    assert.ok(hits.length >= 1, `${f}: no prose sentence before "## Step 1" carries a read verb, "config", an off-state term and an ordering word`);
  });
}

// T-29te-1 (31a): the routing-off states SKILL.md's OFF-STATE FIRST paragraph names and the ones `commands/update.md` names (and tells the agent to
// check before any update activity) are one list. The 29sy fix put the deprecated `routing: false` in SKILL.md, but update.md's own list still
// stopped at three keys while the conductor (`routingOff`) honours four, so only the manual update path could miss it. Two texts that list the
// same off-states drift unless a test compares them. Presence of the key names is what is compared; obedience is the walk's (see the LIMIT above).
const UPDATE_FILES = ['commands/update.md', 'plugin/commands/update.md'];
const OFF_KEY = /^(enableRouting|routing|mode|disableRouting)\b/;
const offKeysIn = (s) => new Set([...s.matchAll(/`([^`]+)`/g)].map((m) => OFF_KEY.exec(m[1])?.[1]).filter(Boolean));

// The config keys SKILL.md's paragraph `**OFF-STATE FIRST ...` names in backticks; null when the paragraph is missing.
export function skillOffStateKeys(text) {
  const para = text.split(/\r?\n/).find((l) => l.startsWith('**OFF-STATE FIRST'));
  return para ? offKeysIn(para) : null;
}
// The config keys update.md names inside its `routing off (...)` parenthesis; null when that phrase is missing.
export function updateOffStateKeys(text) {
  const m = /routing off \(([^)]*)\)/.exec(text);
  return m ? offKeysIn(m[1]) : null;
}

test('SKILL.md and update.md name the same routing-off keys, in both shipped copies of each', () => {
  const read = (f) => fs.readFileSync(path.join(REPO, f), 'utf8');
  const sets = [
    ...FILES.map((f) => [f, skillOffStateKeys(read(f))]),
    ...UPDATE_FILES.map((f) => [f, updateOffStateKeys(read(f))]),
  ];
  for (const [f, s] of sets) assert.ok(s && s.size > 0, `${f}: no routing-off key list found (the phrase the check reads has moved)`);
  const want = [...sets[0][1]].sort().join(', ');
  for (const [f, s] of sets) assert.equal([...s].sort().join(', '), want, `${f} lists a different set of routing-off keys than ${sets[0][0]}`);
});

test('the key-list readers see a missing paragraph as null and a shorter list as a different set', () => {
  assert.equal(skillOffStateKeys('no such paragraph'), null);
  assert.equal(updateOffStateKeys('no such phrase'), null);
  const a = skillOffStateKeys('**OFF-STATE FIRST: check `enableRouting: false` (or `routing: false`), `mode: \'off\'`, a `disableRouting` list, and `~/.claude/x.json`.**');
  const b = updateOffStateKeys('routing off (`enableRouting: false`, `mode: "off"` or `disableRouting: ["all"]`) silences it');
  assert.deepEqual([...a].sort(), ['disableRouting', 'enableRouting', 'mode', 'routing']);
  assert.deepEqual([...b].sort(), ['disableRouting', 'enableRouting', 'mode']);
});

test('the check reads a table row as no order, a "first-found" cascade sentence as no order, and a prose sentence after Step 1 as too late', () => {
  const head = '---\nname: x\n---\n';
  assert.deepEqual(offStateFirstSentences(`${head}Read the global config overlaid by the first-found project config; enableRouting is one key.\n\n## Step 1\n`), []);
  assert.deepEqual(offStateFirstSentences(`${head}| read | the merged config, check routing off first |\n\n## Step 1\n`), []);
  assert.deepEqual(offStateFirstSentences(`${head}Intro.\n\n## Step 1\n\nFirst read the config and check the off-state.\n`), []);
  assert.equal(offStateFirstSentences(`${head}First read the config and check the off-state.\n\n## Step 1\n`).length, 1);
});
