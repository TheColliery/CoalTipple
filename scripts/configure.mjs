#!/usr/bin/env node
// CoalTipple configurator — edit .coaltipple.json from the command line.
// Flags, parsing, validation, and help all come from one table
// (scripts/lib/config-schema.mjs, shared with verify.mjs): a key added there is
// automatically settable, validated, and documented here. Fail-loud CLI (not a
// hook): a bad value exits non-zero and writes nothing.
//
// Unlike CoalMine's configurator (which writes plain JSON), this one PRESERVES
// the factory comments: it rewrites only the changed value lines in place, so the
// `## desc / # type / # default` docs survive. If the file is absent, it seeds
// from platform-configs/.coaltipple.json first, then applies the edits.
//
// TWO-LEVEL CASCADE: by default it writes the GLOBAL config (~/.claude/.coaltipple.json)
// = your defaults for ALL projects. Pass --project to write the per-project override
// instead — that file is created ONLY when you use --project (no-clutter; a global
// install never auto-creates it), at whichever agent-dir candidate config-load.mjs's
// projectWriteTarget resolves to (own dir if nothing exists yet; the existing new-shape
// location otherwise — see the move-on-write note below for what happens to a LEGACY
// <gitroot>/.claude/.coaltipple.json or <gitroot>/.coaltipple.json that is found). Effective
// precedence is project > global > schema default; `--list` shows that merged config.
//   node scripts/configure.mjs --qualityBar 85 --mode delegation   # edits GLOBAL
//   node scripts/configure.mjs --project --qualityBar 90            # edits THIS project
//   node scripts/configure.mjs --sensitive auth,crypto,payments
//   node scripts/configure.mjs --list      # show the merged effective config
//   node scripts/configure.mjs --help
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG_SCHEMA, validateValue } from './lib/config-schema.mjs';
import { quotePath } from './lib/shell-quote.mjs'; // a command with a path is printed only for a safe path (t613)
import { loadMergedConfig, globalConfigPath, projectConfigPath, projectWriteTarget, moveLegacyAside, writeConfigAtomic, containedProjectPath, findGitRoot, sessionStart } from './lib/config-load.mjs';
import { stripJsonc } from './lib/jsonc.mjs';
import { readConfigBounded, MAX_CONFIG_BYTES } from './lib/config-bound.mjs';
import { retireSeededLegacy } from './lib/legacy-backup.mjs';
import { refuseIfReadOnly, isRefusal } from './lib/readonly-refusal.mjs';
import { setKeyInText, assertEffective } from './lib/config-edit.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const factoryCfg = path.join(repo, 'platform-configs', '.coaltipple.json');

// Namespace campaign (#69+#39): write-new-then-retire-old. Unlike CoalWash (no
// project-config writer at all, read-only migration), CT DOES write per-project
// config here -- so this is the room's real move-on-write implementation. 29mj (card BB-533): the old file
// is RETIRED by one rename to <legacy>.bak (scripts/lib/legacy-backup.mjs), never deleted. Target
// = the first candidate that already EXISTS among the new-shape dirs, else
// own-dir. legacyToRemove fires WHENEVER the legacy file exists at write time --
// not only in the legacy-only case: a shadowed legacy (new-shape AND legacy both
// present, e.g. an interrupted prior migration) is just as much a leftover the
// no-old-version-leftover rule bans (INSPECT Finding 5, 2026-08-08). One flag,
// independent of which candidate is the actual write target.
//
// UMB-133: there are now TWO legacy shapes, and the target rule lives in ONE shared helper
// (config-load.mjs projectWriteTarget, also used by install.mjs --reset). The old local copy
// found "the" legacy as the LAST candidate by position, which a second trailing entry broke.
// A legacy this run READ as the migration seed is moved to <path>.bak (its contents now live in the
// target, and every byte it held stays with the user); every other existing legacy was never opened, so it is MOVED ASIDE to
// <path>.superseded, never deleted -- and every path removed or moved is named on stdout
// (UMB-133 bounce 1, MEDIUM-1: the old code deleted an unread user file in silence).

function printHelp() {
  const lines = [
    'CoalTipple Configurator Utility',
    'Usage: node scripts/configure.mjs [--project] [options]',
    '',
    'Target (default = GLOBAL):',
    '  (none)                                   Write the GLOBAL config ~/.claude/.coaltipple.json (your defaults for ALL projects)',
    `  ${'--project, -p'.padEnd(40)} Write the per-project override instead (created only when used) -- <gitroot>/.claude/coal/coaltipple.json, or wherever the config already exists (see README Configure)`,
    '',
    'Options:',
  ];
  for (const spec of CONFIG_SCHEMA) {
    const flags = [`--${spec.key}`, ...(spec.flags || [])].join(', ');
    lines.push(`  ${flags.padEnd(40)} ${spec.help}`);
  }
  lines.push(`  ${'--list'.padEnd(40)} Show the merged effective config (project > global > default)`);
  lines.push(`  ${'--help, -h'.padEnd(40)} Show this help message`);
  lines.push('');
  lines.push('Examples:');
  lines.push('  node scripts/configure.mjs --qualityBar 85 --mode delegation   # edits the GLOBAL defaults');
  lines.push('  node scripts/configure.mjs --project --qualityBar 90           # edits THIS project only');
  lines.push('  node scripts/configure.mjs --sensitive auth,crypto,payments');
  console.log(lines.join('\n'));
}

// CWK-120 ride-along (a) -- `JSON.parse(x) || {}` only substitutes {} for a FALSY
// parse result (null/0/false/''); a truthy non-object (`[1,2]`, `"str"`, a bare
// number) passed straight through as the "config", the same class config-load.mjs's
// readState already guards. Reject it here too, at the CLI's own
// fail-loud boundary, rather than letting a malformed-but-truthy file silently
// become the effective config.
function parseConfig(content) {
  let c = content;
  if (c.charCodeAt(0) === 0xFEFF) c = c.slice(1); // BOM-safe
  const parsed = JSON.parse(stripJsonc(c));
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('config is valid JSON but not a JSON object');
  }
  return parsed;
}

// Parse one raw CLI value against a spec. Returns { value } or { error }.
// `int` and `enum` reuse validateValue so the schema's own range/enum message is
// the single source of truth for what is rejected.
function parseValue(spec, raw) {
  switch (spec.type) {
    case 'bool': {
      if (raw !== 'true' && raw !== 'false') return { error: `${spec.key} needs true or false` };
      return { value: raw === 'true' };
    }
    case 'consent': {
      if (raw !== 'true' && raw !== 'false' && raw !== 'never') return { error: `${spec.key} needs true, false or never` };
      return { value: raw === 'never' ? 'never' : raw === 'true' };
    }
    case 'int': {
      if (raw === undefined || raw.trim() === '' || !/^-?\d+$/.test(raw.trim())) {
        return { error: `${spec.key} must be an integer` };
      }
      const n = parseInt(raw, 10);
      const err = validateValue(spec, n);
      return err ? { error: `${spec.key} ${err}` } : { value: n };
    }
    case 'enum': {
      const v = (raw || '').toLowerCase();
      const err = validateValue(spec, v);
      return err ? { error: `${spec.key} ${err}` } : { value: v };
    }
    case 'strArr': {
      if (raw === undefined) return { error: `${spec.key} needs a comma-separated value (pass "" to clear the list)` };
      if (raw === '' || raw === '""') return { value: [] };
      let items = raw.split(',').map((s) => s.trim()).filter(Boolean);
      if (spec.lower) items = items.map((s) => s.toLowerCase());
      return { value: items };
    }
    case 'obj':
      return { error: `${spec.key} is not CLI-settable — edit .coaltipple.json directly` };
    default:
      return { error: `internal: unknown spec type '${spec.type}'` };
  }
}

// PR24 #2 -- locate the LAST '}' that is OUTSIDE any quoted string or JSONC comment: the
// root object's own closing brace. A naive text.lastIndexOf('}') (the previous shape) can
// select a brace inside a trailing line/block comment or inside a string value; the
// append-new-key path below then inserts content into that comment/string and writes
// malformed JSONC before parseConfig ever sees it again. Single left-to-right scan with the
// same string/comment states the property reader in scripts/lib/config-edit.mjs uses,
// generalized to the whole file. Because a JSONC config is one top-level object, the
// LAST real '}' in the byte stream IS the root's own closer regardless of how many
// nested objects it contains -- their own closers always come earlier in the stream.
function findRootClose(text) {
  let inStr = false, inLineComment = false, inBlockComment = false;
  let lastClose = -1;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inLineComment) { if (ch === '\n') inLineComment = false; continue; }
    if (inBlockComment) { if (ch === '*' && text[i + 1] === '/') { inBlockComment = false; i++; } continue; }
    if (inStr) {
      if (ch === '\\') { i++; continue; } // skip the escaped char
      if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') { inStr = true; continue; }
    if (ch === '/' && text[i + 1] === '/') { inLineComment = true; i++; continue; }
    if (ch === '/' && text[i + 1] === '*') { inBlockComment = true; i++; continue; }
    if (ch === '}') lastClose = i;
  }
  return lastClose;
}

function main() {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) { printHelp(); return; }

  // Target selection: GLOBAL by default; --project/-p writes the per-project override.
  const toProject = args.includes('--project') || args.includes('-p');
  const globalPath = globalConfigPath();
  const projectReadPath = projectConfigPath(sessionStart()); // display/read target -- whichever candidate a READ would resolve
  const writeTarget = projectWriteTarget(sessionStart());
  const configPath = toProject ? writeTarget.target : globalPath;

  // Pure --list (no setting flags): show the MERGED effective config and stop.
  // --project may accompany --list (it has no effect on a read; both files merge).
  const nonTargetArgs = args.filter((a) => a !== '--project' && a !== '-p');
  if (nonTargetArgs.length === 0 || (nonTargetArgs.length === 1 && nonTargetArgs[0] === '--list')) {
    let merged;
    const notices = [];
    const unread = {}; // which of the two files is there and cannot be read
    try { merged = loadMergedConfig({ notices, unread }); } catch (e) {
      console.error(`Error: cannot read config cascade: ${e.message}`); process.exitCode = 1; return;
    }
    // A config over the byte bound was not read by loadMergedConfig (config-bound.mjs): say so, and never name it as a source of what is shown.
    // The notice goes to stdout, the stream the other --list notices below already use.
    const overBound = (p) => { try { return fs.statSync(p).size > MAX_CONFIG_BYTES; } catch { return false; } };
    // Two spellings of one file (macOS spells a temp folder /var/... and /private/var/..., a link spells it by its own name) are ONE file, so the skipped set is keyed on the
    // real path, falling back to the string when it cannot be resolved. Run from the home folder the project path and the global path are one file.
    const realKey = (p) => { try { return fs.realpathSync.native(p); } catch { return p; } };
    const skippedKeys = new Set();
    const skipped = [];
    for (const p of [globalPath, projectReadPath]) {
      if (p === null || !fs.existsSync(p) || !overBound(p)) continue;
      if (!skippedKeys.has(realKey(p))) skipped.push(p);
      skippedKeys.add(realKey(p));
    }
    const isSkipped = (p) => skippedKeys.has(realKey(p));
    const isOwn = (p) => realKey(p) === realKey(globalPath);
    for (const p of skipped) console.log(`Skipped ${p}: larger than ${MAX_CONFIG_BYTES} bytes, ${unread.own && isOwn(p) ? 'so your own file counts as off' : 'read as absent'}.`);
    const ownSkipped = unread.own && skipped.some(isOwn); // the Skipped line above already says it for your own file
    for (const n of notices) if (!(ownSkipped && n.startsWith('your own config file '))) console.log(n); // each unread config file, refused contextFiles entry and unreadable own mode or updateMode, one line, on stdout like the Skipped notices
    const hasGlobal = !unread.own && fs.existsSync(globalPath) && !isSkipped(globalPath);
    const hasProject = unread.projectRead && projectReadPath !== null && fs.existsSync(projectReadPath) && !isSkipped(projectReadPath);
    if (!hasGlobal && !hasProject && !unread.own) {
      console.log(skipped.length || unread.project ? 'No usable .coaltipple.json (global or project) — showing factory defaults:' : 'No .coaltipple.json yet (global or project) — showing factory defaults:');
      // 30a (class iv): the header above promises the factory defaults; when the factory file cannot be read the loader's own defaults stand and that is said.
      try { merged = parseConfig(readConfigBounded(factoryCfg)); } catch (e) { console.log(`Note: the factory file ${factoryCfg} is unreadable (${e.code ?? e.message}); showing the loader's own defaults instead.`); }
    } else {
      const sources = [hasGlobal ? `global ${globalPath}` : null, unread.own ? 'your own file, which counts as off' : null, hasProject ? `project ${projectReadPath}` : null].filter(Boolean);
      console.log(`Effective config (project > global; from ${sources.join(' + ')}):`);
    }
    console.log(JSON.stringify(merged, null, 2));
    return;
  }

  // Flag lookup: --<key> plus every alias in the table.
  const flagMap = new Map();
  for (const spec of CONFIG_SCHEMA) {
    flagMap.set(`--${spec.key}`, spec);
    for (const f of spec.flags || []) flagMap.set(f, spec);
  }

  // Parse + validate EVERYTHING before writing — a single bad value writes nothing.
  const edits = [];
  let listAfter = false;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--list') { listAfter = true; continue; }
    if (args[i] === '--project' || args[i] === '-p') continue; // target flag, handled above
    const spec = flagMap.get(args[i])
    if (!spec) { console.error(`Error: Unrecognized option '${args[i]}'`); printHelp(); process.exitCode = 1; return; }
    // Peek at the next token: consume it as the value only if it exists AND does not
    // look like a flag (does not start with '-'). A flag-shaped next token means the
    // user forgot the value — pass undefined so parseValue emits the "needs a value" error
    // rather than silently swallowing the next flag as data (M7a fix).
    if (toProject && spec.key === 'modelTiers') { console.error('Error: model pins count only in your own file, so a project file takes none. Nothing was written.'); process.exitCode = 1; return; }
    const nextToken = args[i + 1]
    const rawValue = (nextToken !== undefined && !nextToken.startsWith('-')) ? args[++i] : undefined
    const parsed = parseValue(spec, rawValue)
    if (parsed.error) { console.error(`Error: ${parsed.error}`); process.exitCode = 1; return; }
    if (toProject && spec.key === 'fableConsent' && parsed.value === true) {
      const script = fileURLToPath(import.meta.url);
      const quoted = quotePath(script);
      const how = quoted === null
        ? `the script is configure.mjs in the folder ${JSON.stringify(path.dirname(script))}; no command is shown because the path holds a character a shell reads as more than a name, so run it from that folder with the argument --fableConsent true`
        : `node ${quoted} --fableConsent true (it runs from any folder)`;
      console.error('Error: a project file may set fableConsent only to false or never. "Always in this folder" is answer (2) of the question a session asks, kept in your own store under ~/.claude; "always in every project" is ' + how + ', written to your own file. Nothing was written.');
      process.exitCode = 1; return;
    }
    edits.push([spec.key, parsed.value]);
  }
  if (!edits.length) { console.error('Error: no settings given. Try --help.'); process.exitCode = 1; return; }

  // E2-4 class (14a, hooks-safety.md section 10): the project's own folders arrive with a CLONED repo, so a link (junction/symlink) anywhere between the project
  // root and the config (or a legacy file this run would read, rename or delete) could send a read or a write OUTSIDE the project. Check every project-side path
  // BEFORE anything is read or created; a refused path stops the whole run with nothing written (a CLI fails loud: stderr + exit 1).
  if (toProject) {
    const refused = [writeTarget.target, writeTarget.legacyToRemove, ...writeTarget.legacyAlso].filter(Boolean).filter((q) => containedProjectPath(sessionStart(), q) === null);
    if (refused.length) {
      for (const q of refused) console.error(`Error: refused to touch ${q}: it, or a folder above it inside the project, is a link/junction (or cannot be resolved), so a read or write there could reach outside the project. Nothing was read or written. Replace the link with a real folder to proceed.`);
      process.exitCode = 1; return;
    }
  }

  // Load the existing JSONC text, or seed it. Three cases: the target already
  // exists (normal edit) -> read it. The target is absent but the LEGACY file
  // holds the user's real config (move-on-write) -> seed from THAT, never from
  // the factory template -- seeding from factory here silently replaced every
  // customization with defaults, then deleted the only copy (Finding 1,
  // INSPECT 2026-08-08: mode:"off" came back "auto", fableConsent's
  // always-this-project record was destroyed). Neither exists (genuinely fresh
  // project) -> seed from factory, unchanged from before.
  // 29nn (T): a project file is read with the project root, so a link swapped in after the containment check above is refused at the open (ECHANGED/ELINK) and
  // the run stops with nothing written; the global config (and the factory template) take no root.
  const readRoot = toProject ? findGitRoot(sessionStart()) : null;
  let text;
  let seededFrom = null; // the legacy file whose contents this run actually read into the target
  let seedSnapshot = null; // 29mj: the text the seeding read returned, BEFORE the BOM strip below; the backup is compared with it after the move
  try {
    try {
      text = readConfigBounded(configPath, readRoot);
      parseConfig(text); // validate it parses before we touch it
    } catch (readErr) {
      if (readErr.code !== 'ENOENT') throw readErr; // real read/parse failure -> fail loud below
      if (toProject && writeTarget.legacyToRemove) {
        const seed = readConfigBounded(writeTarget.legacyToRemove, readRoot);
        text = seed;
        seedSnapshot = seed; // the text before the BOM strip below, so the comparison after the move compares like with like
        parseConfig(text); // same parse-before-touch guarantee as the normal path
        seededFrom = writeTarget.legacyToRemove;
        console.log(`Migrating ${writeTarget.legacyToRemove} -> ${configPath}, applying your edits.`);
      } else {
        text = readConfigBounded(factoryCfg);
        console.log(`No ${toProject ? 'project' : 'global'} config at ${configPath} — seeding from factory then applying your edits.`);
      }
    }
  } catch (e) {
    // A parse failure quotes a piece of the file, so its words are not passed on.
    const why = e.code ? e.message : `${e instanceof SyntaxError ? 'not valid JSON' : e.message}; save it as JSON in UTF-8, or delete it`;
    console.error(`Error: cannot read/parse config: ${why}`); process.exitCode = 1; return;
  }
  if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);

  // Apply each edit in place (comment-preserving); append before the closing brace
  // if a key is missing (e.g. an optional key the user never had).
  for (const [key, value] of edits) {
    const json = JSON.stringify(value);
    let replaced;
    try { replaced = setKeyInText(text, key, json); } catch (e) {
      console.error(`Error: ${e.message}`); process.exitCode = 1; return;
    }
    if (replaced !== null) { text = replaced; continue; }
    const close = findRootClose(text);
    if (close === -1) { console.error('Error: config has no closing brace.'); process.exitCode = 1; return; }
    const before = text.slice(0, close).replace(/\s*$/, '');
    const lastChar = before.slice(-1);
    const needsComma = lastChar !== ',' && lastChar !== '{'; // a value precedes -> comma; empty object -> none
    text = `${before}${needsComma ? ',' : ''}\n  "${key}": ${json}\n${text.slice(close)}`;
    try { assertEffective(text, key, json); } catch (e) { // the appended key must be the value in force, like an edited one
      console.error(`Error: ${e.message}`); process.exitCode = 1; return;
    }
  }

  // PR24 #2 -- validate the COMPLETE edited text before writing anything. setKeyInText
  // already validates its own rewrite in isolation; the append path above had no
  // equivalent check of its own output, so a bug in findRootClose (or a future one)
  // could still write corrupt JSONC to disk undetected.
  try {
    parseConfig(text);
  } catch (e) {
    console.error(`Error: the edited config would not parse: ${e.message}`); process.exitCode = 1; return;
  }

  // 29mr (T-29mj-2): a read-only config, or a read-only backup path, is refused BY NAME before anything is written: no folder, no temp file, no new home. The
  // backup path comes first, so a refusal never follows a partial write (the new home written, then the move refused). Residual window: see readonly-refusal.mjs.
  try {
    if (toProject && seededFrom) refuseIfReadOnly(`${seededFrom}.bak`);
    refuseIfReadOnly(configPath);
  } catch (e) {
    if (isRefusal(e)) { console.error(e.message); process.exitCode = 1; return; }
    throw e;
  }

  try {
    fs.mkdirSync(path.dirname(configPath), { recursive: true }); // global target: ensure ~/.claude exists
    writeConfigAtomic(configPath, text);
    // Move-on-write (namespace campaign #69+#39): the new file is written FIRST;
    // only after that succeeds do we best-effort drop the legacy one -- a failed
    // delete never undoes a successful write (CoalWash's writeUpdateStamp idiom).
    if (toProject) {
      const ceilingDir = path.dirname(findGitRoot(sessionStart())); // the folder the git probe is never allowed to walk up into
      for (const legacy of [writeTarget.legacyToRemove, ...writeTarget.legacyAlso]) {
        if (!legacy) continue;
        try {
          if (legacy === seededFrom) {
            // 29mj: read + carried into the target -> retired by ONE rename to <legacy>.bak; nothing is deleted, so an edit made to it in
            // any window rides into the backup. A step that did not happen is said, and the exit code says it (false = said why).
            const retired = retireSeededLegacy({ legacy, snapshot: seedSnapshot, configPath, ceilingDir, log: (m) => console.log(m), warn: (m) => console.warn(m) });
            if (!retired) process.exitCode = 1;
          } else {
            const to = moveLegacyAside(legacy); // never opened -> keep it, just stop it being a config path
            console.log(`Moved ${legacy} -> ${to} (not read this run; it is no longer a config path and its contents are kept).`);
          }
        } catch (e) { process.exitCode = 1; console.warn(`  [warn] could not retire legacy ${legacy}: ${e.message}`); }
      }
    }
    // Echo back the parsed effective config so the user sees the result.
    const eff = parseConfig(text);
    console.log(`Updated ${toProject ? 'project' : 'global'} config ${configPath}:`);
    for (const [key] of edits) console.log(`  ${key} = ${JSON.stringify(eff[key])}`);
    if (listAfter) console.log(JSON.stringify(loadMergedConfig(), null, 2));
  } catch (e) {
    console.error(isRefusal(e) ? e.message : `Error: failed to write config: ${e.message}`); process.exitCode = 1; return;
  }
}

main();
