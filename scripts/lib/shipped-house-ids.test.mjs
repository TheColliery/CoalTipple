// 36q (T-36a-9): shipped text carries no label only this house can resolve (a ticket, a board row, a campaign, a round code, a short SHA label of ours).
// A stranger reads a shipped comment or skill line on its own, so "UMB-133 -- ..." or "campaign #69" in it points at nothing. The skill's OWN ledgers
// (P1-P17, F1-F11, ASK n, Step n) and the conductor's own LEGACY-2 label and sync markers are defined inside the shipped text itself and are not house ids.
// Scope: every text file under plugin/ (what ships) and under hooks/, skills/ and commands/ (what builds it), except skills/coaltipple/evals/ (DIST_SKIP, never shipped).
// Read by a plain directory walk: no git, no child process.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SCAN_DIRS = ['plugin', 'hooks', 'skills', 'commands'];
const SKIP_PREFIXES = ['skills/coaltipple/evals/'];

// One alternative per shape of the class, each named so a miss reads as its shape.
const SHAPES = [
  ['review round code', /\b[Rr][0-9]{1,3}[a-z]?\b/g],
  ['work-unit code (two digits and letters)', /\b[0-9]{2}[a-z]{1,2}\b/g],
  ['chief round code', /\bc[0-9]{3}\b/g],
  ['ticket code', /\bt[0-9]{3}\b/g],
  ['house ticket id', /\b(?:BB|CWK?[0-9]?|UMB[0-9]?|CB|AR|AW|AV|AT|TG|[A-Z][0-9])-[0-9]+\b/g],
  ['house finding id', /\bT-[0-9a-z]+-[0-9]+\b/g],
  ['house review-finding id', /\bR-[0-9]{3}\b/g],
  ['board or campaign number', /\b(?:[Bb]oard|campaign) #[0-9]+/g],
  ['owner sheet', /\bowner sheet\b/g],
  ['parenthesised campaign number', /\(#[0-9]+(?:\+#[0-9]+)*/g],
];
// A two-digit-plus-letters token that is a unit or an ordinal, never a label.
const NOT_A_LABEL = /^[0-9]{2}(?:ms|px|kb|mb|gb|kib|mib|ns|us|hz|th|st|nd|rd|bit)$/i;

export function findHouseIds(text) {
  const hits = [];
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    for (const [shape, re] of SHAPES) {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(lines[i])) !== null) {
        if (NOT_A_LABEL.test(m[0])) continue;
        hits.push({ line: i + 1, token: m[0], shape });
      }
    }
  }
  return hits;
}

function isBinary(buf) { return buf.includes(0); }
function walk(dir, rel, out) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const e of entries) {
    const r = rel + '/' + e.name;
    if (SKIP_PREFIXES.some((p) => (r + '/').startsWith(p))) continue;
    if (e.isDirectory()) walk(path.join(dir, e.name), r, out);
    else if (e.isFile()) out.push(r);
  }
}

test('36q: the shape finder goes red on a planted label of EACH shape', () => {
  const planted = [
    ['review round code', 'a comment R9 here'],
    ['review round code', 'r35a the round'],
    ['work-unit code (two digits and letters)', 'see 29nn for it'],
    ['chief round code', 'the c215 order'],
    ['ticket code', 'ticket t310 says'],
    ['house ticket id', 'UMB-133 -- a thing'],
    ['house ticket id', 'CWK-135 (a)'],
    ['house ticket id', 'BB-464 card'],
    ['house ticket id', 'E2-4 class'],
    ['house finding id', 'T-29ar-6 closes it'],
    ['house review-finding id', 'R-034 hole'],
    ['board or campaign number', 'campaign #69 moved it'],
    ['board or campaign number', 'board #52'],
    ['owner sheet', 'ruled on the owner sheet'],
    ['parenthesised campaign number', 'Namespace campaign (#69+#39): first-found-wins'],
    ['parenthesised campaign number', 'a move (#69 part 2) here'],
  ];
  for (const [shape, text] of planted) {
    const hits = findHouseIds(text);
    assert.ok(hits.some((h) => h.shape === shape), `planted "${text}" must be caught as ${shape} (got ${JSON.stringify(hits)})`);
  }
});

test('36q: ordinary tokens and the skill\'s own ledger labels stay green', () => {
  const fine = [
    'UTF-8 and SHA-256, CWE-117 and ISO-8601 and RFC-9110', 'version 1.8.19 and v22', 'a 10ms budget, 16px, 2nd and 11th', 'P7 and F3 from the skill ledger',
    'P1-P17 and F1-F11', 'ASK 1 and Step 0 and Step 3', 'LEGACY-2 candidate', '// <identity-read-shared: openChecked>', 'ENOTREG and ELINK', 'node 22, 24 and 26', 'issue #5 in a list and a (parenthesised word)',
  ];
  for (const text of fine) assert.deepEqual(findHouseIds(text), [], `"${text}" must not be a house id`);
});

test('36q: no shipped or source text under plugin/, hooks/, skills/ or commands/ carries a house id', () => {
  const files = [];
  for (const d of SCAN_DIRS) walk(path.join(ROOT, d), d, files);
  assert.ok(files.length > 10, `the walk found the shipped tree (${files.length} files)`);
  const found = [];
  for (const f of files) {
    const buf = fs.readFileSync(path.join(ROOT, f));
    if (isBinary(buf)) continue;
    for (const h of findHouseIds(buf.toString('utf8'))) found.push(`${f}:${h.line} ${h.token} (${h.shape})`);
  }
  assert.deepEqual(found, [], 'house ids in shipped text:\n' + found.join('\n'));
});
