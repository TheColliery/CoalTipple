#!/usr/bin/env node
// CoalTipple dist build — assemble a CLEAN `plugin/` from source so the Claude Code
// marketplace serves ONLY the plugin (skills + hooks + commands + assets + manifest and icon at the root), never the
// repo's scripts/, platform-configs/ (other-agent install templates), .github/, or docs.
// Mirrors CoalMine's plugin/ dist; the marketplace.json `source` points at ./plugin.
// Run after editing skills/hooks/commands/plugin.json — `verify.mjs` FAILs on drift.
// Node built-ins only. buildDist/checkDist take an optional distRoot so they are testable
// against a temp dir without touching the real plugin/.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMainModule } from './lib/is-main.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(repo, 'plugin');

// EXACTLY what a Claude Code plugin loads — nothing the marketplace clone carries that a
// CC user does not need. Each entry is a repo-relative path copied verbatim into plugin/.
// Note: only `.claude-plugin/plugin.json` (the manifest), NOT marketplace.json (that stays
// at the repo root and points here).
export const DIST_ITEMS = [
  path.join('.claude-plugin', 'plugin.json'),
  'icon.png', // 29mj, moved to the plugin root in 29mr: the listing icon (the manifest key is ./icon.png); a binary, compared byte for byte, never EOL-normalized
  'assets', // 29mj: assets/logo.svg, the same tile as an SVG (no manifest key names it in this room)
  'skills',
  'hooks',
  'commands',
];

// Exact repository-relative paths under a DIST_ITEM that stay out of plugin/ (never a glob, so a shipped file cannot be hidden by
// one). The eval set is repository-only: SkillEvaluator reads the checkout, not the plugin cache (BB-642, UMB4-126).
export const DIST_SKIP = [path.join('skills', 'coaltipple', 'evals')];
const isSkipped = (rel) => DIST_SKIP.some((s) => rel === s || rel.startsWith(s + path.sep));

// TEXT_EXTS grounded in what actually ships: every extension found under
// DIST_ITEMS today (skills/*.md, hooks/*.js — CJS per node/runtime.md §3,
// commands/*.md, .claude-plugin/plugin.json). No .mjs/.cjs ships under
// DIST_ITEMS in this room. Non-text/unlisted extensions stay strict
// byte-compare — the mechanism must not silently normalize a future binary
// asset.
const TEXT_EXTS = new Set(['.js', '.json', '.md']);

// Byte-compare two files, EOL-agnostic on TEXT_EXTS only (board #47's
// `.gitattributes` eol=lf conform can still leave a stale core.autocrlf
// checkout with CRLF bytes for byte-identical content, false-flagging it
// "stale in plugin/"). Never a blanket \r strip — a LONE bare \r (not
// followed by \n) is real content, not a line-ending artifact, and must
// still cause a mismatch.
function filesMatch(a, b) {
  const bufA = fs.readFileSync(a);
  const bufB = fs.readFileSync(b);
  if (bufA.compare(bufB) === 0) return true;
  const ext = path.extname(a);
  if (ext !== path.extname(b) || !TEXT_EXTS.has(ext)) return false;
  // latin1, not utf8: utf8 maps every INVALID byte to U+FFFD, so two files
  // differing only in invalid-UTF-8 bytes would decode to the SAME string
  // and report a false match — exactly the corruption class this gate
  // exists to catch. latin1 is a lossless 1:1 byte<->char mapping; CRLF
  // bytes normalize identically to utf8 for the ASCII range.
  const crlfToLf = (buf) => buf.toString('latin1').replace(/\r\n/g, '\n');
  return crlfToLf(bufA) === crlfToLf(bufB);
}

export function buildDist(distRoot = dist) {
  fs.rmSync(distRoot, { recursive: true, force: true });
  for (const rel of DIST_ITEMS) {
    const src = path.join(repo, rel);
    const dst = path.join(distRoot, rel);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.cpSync(src, dst, { recursive: true, filter: (from) => !isSkipped(path.relative(repo, from)) }); // recursive always (a flat copy EISDIRs a dir)
  }
}

// Every source file under DIST_ITEMS must exist in distRoot AND match byte-for-byte, distRoot
// must hold nothing under those items without a source (orphan), AND no top-level entry may
// exist that no DIST_ITEM accounts for (the cruft guard). Returns [] when in sync.
// A symbolic link or junction met under a DIST_ITEM, on either side, is a failure line and is never descended: the walk
// uses lstat, so a directory link that points back up the tree cannot be followed until the path runs out. `srcRoot`
// defaults to this repo; a test passes a scratch tree.
export function checkDist(distRoot = dist, srcRoot = repo) {
  const out = [];
  const filesUnder = (root, rel, side) => {
    const abs = path.join(root, rel);
    let st;
    try { st = fs.lstatSync(abs); } catch { return []; } // absent
    if (isSkipped(rel)) { // repository-only: never expected in plugin/, never compared; present in plugin/ it is a finding
      if (side === 'plugin/') out.push(`repository-only path in plugin/: ${rel}`);
      return [];
    }
    if (st.isSymbolicLink()) { out.push(`link in ${side}: ${rel}`); return []; }
    if (st.isDirectory()) return fs.readdirSync(abs).flatMap((n) => filesUnder(root, path.join(rel, n), side));
    return [rel];
  };
  for (const item of DIST_ITEMS) {
    for (const rel of filesUnder(srcRoot, item, 'plugin source')) {
      const d = path.join(distRoot, rel);
      if (!fs.existsSync(d)) out.push(`missing in plugin/: ${rel}`);
      else if (!filesMatch(path.join(srcRoot, rel), d)) out.push(`stale in plugin/: ${rel}`);
    }
    for (const rel of filesUnder(distRoot, item, 'plugin/')) {
      if (!fs.existsSync(path.join(srcRoot, rel))) out.push(`orphan in plugin/ (no source): ${rel}`);
    }
  }
  // A top-level entry the dist carries that no DIST_ITEM accounts for (e.g. a hand-added
  // plugin/scripts/) — buildDist's rm+copy prevents it, but a hand-edited dist would slip.
  const allowedTops = new Set(DIST_ITEMS.map((rel) => rel.split(path.sep)[0]));
  if (fs.existsSync(distRoot)) {
    for (const name of fs.readdirSync(distRoot)) {
      if (!allowedTops.has(name)) out.push(`orphan top-level in plugin/ (no DIST_ITEM): ${name}`);
    }
  }
  return out;
}

if (isMainModule(import.meta.url)) {
  if (process.argv.includes('--check')) {
    const f = checkDist();
    if (f.length) { console.error('plugin/ dist OUT OF SYNC:\n' + f.map((x) => '  ' + x).join('\n') + '\n-> run: node scripts/build-dist.mjs'); process.exit(1); }
    console.log('plugin/ dist in sync with source.');
  } else {
    buildDist();
    console.log('plugin/ dist built (skills + hooks + commands + assets + plugin.json + icon) from source.');
  }
}
