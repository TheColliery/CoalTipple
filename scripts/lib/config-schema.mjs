// Single source of truth for every .coaltipple.json key.
import { isSafeModelName, showName } from './model-name.mjs';
// verify.mjs validates the factory config against it — a key added here is
// automatically validated and documented. The `flags`/`help` fields keep the
// schema CLI-ready for the `configure` command (`scripts/configure.mjs`).
// (Mirrors CoalMine's config-schema.mjs pattern for series parity.)
//
// Spec fields:
//   key       canonical .coaltipple.json key
//   type      'bool' | 'consent' | 'int' | 'enum' | 'strArr' | 'obj'   (consent = true, false or "never")
//   values    allowed values for 'enum' (compared case-insensitively)
//   lower     lowercase each 'strArr' item on write
//   flags     extra CLI aliases besides --<key> (legacy names included)
//   noFlag    validated + documented but not CLI-settable (nested objects)
//   help      one-line description for --help

export const CONFIG_SCHEMA = [
  { key: 'language', type: 'enum', values: ['auto', 'th', 'en', 'ja', 'zh', 'es'], flags: ['-l'], help: 'Language override for prompts and nudges (auto, th, en, ja, zh, es)' },
  { key: 'enableRouting', type: 'bool', flags: ['-r', '--routing'], help: 'Master switch for model/effort routing (default: true)' },
  { key: 'mode', type: 'enum', values: ['auto', 'delegation', 'escalation', 'off'], flags: ['-m'], help: 'Routing mode: auto, delegation (down for tokens), escalation (up for quality), off' },
  { key: 'qualityBar', type: 'int', min: 0, max: 100, flags: ['-Q'], help: 'Acceptable-quality bar (0-100): a result must clear it or routing climbs the model ladder (0 = anything passes, cheapest tier always; 100 = only the top tier passes). Default 60. Full climb/verify mechanic in SKILL.md.' },
  { key: 'delegateMinLines', type: 'int', min: 1, max: 100000, flags: ['-d'], help: 'Min task size (lines for code, words/chars for text) below which delegate-down is skipped and done in-session — the spawn-overhead break-even floor. Range 1-100000, default 120' },
  { key: 'maxTotalAttempts', type: 'int', min: 1, max: 5, flags: ['-a'], help: 'Escalation staircase budget: max spawn+retry attempts across tiers before jump-to-top/hand-back (range 1-5; 1 = jump too fast, 4-5 = death by a thousand cuts, 2-3 = sweet spot). Default 2.' },
  { key: 'subagentTimeoutSeconds', type: 'int', min: 5, max: 3600, flags: ['-s'], help: 'Seconds before a stalled background sub-worker is marked failed. Range 5-3600, default 150' },
  { key: 'maxConcurrentSubagents', type: 'int', min: 1, max: 16, flags: ['-c'], help: 'Cap on concurrent sub-workers in a fan-out (they share one rate limit). Range 1-16 (platform concurrency ceiling), default 4' },
  { key: 'requireTaskContract', type: 'bool', flags: ['-T'], help: 'Require a compact task contract (goal+constraints+interface+done) on every delegation — the outbound briefing (default: true)' },
  { key: 'qaOnMerge', type: 'enum', values: ['strict', 'standard', 'off'], flags: ['-q'], help: 'Verify a sub-worker output before accepting it on merge (strict, standard, off; default: standard)' },
  { key: 'fastModeOnLatencyRequest', type: 'bool', flags: ['-F'], help: 'Allow attaching fast-mode only on an explicit human latency request — never as a routing rung (default: true)' },
  { key: 'preserveVoiceForUserFacing', type: 'bool', flags: ['-V'], help: 'Never delegate final user-facing prose/answers to a cheaper model (default: true)' },
  { key: 'gitRecoveryBoundary', type: 'enum', values: ['auto', 'on', 'off'], flags: ['-G'], help: 'Use git commits as an extra recovery boundary when inside a git repo (auto, on, off; default: auto)' },
  // TOMBSTONED (B2 — Core-Lock simplification): `rankingMode` (auto|manual) and
  // `rankingRefreshDays` removed. The ranking is now ALWAYS the alias floor + `modelTiers` pins —
  // there is no "who builds it" choice (no introspection layer) and the alias floor does not go
  // stale, so there is no cadence to re-enumerate. A leftover key in a user's .coaltipple.json is
  // harmless: configure.mjs ignores an unknown flag and the conductor/cascade ignore unknown keys.
  // (Same tombstone-by-removal pattern as hardEnforce / skillUpdateCheckDays in earlier versions.)
  // TOMBSTONED (round-2 audit — dead-key removal): `ultracodeEnabled` (bool) removed. It was never
  // read by any consumer — the SKILL.md ultracode top rung gates on `maxConcurrentSubagents` +
  // `fastModeOnLatencyRequest`, not on this key. Harmless if left in a user's .coaltipple.json
  // (ignored, same as above); disabling the ultracode rung is done by lowering `maxConcurrentSubagents`.
  { key: 'sensitivePaths', type: 'strArr', flags: ['--sensitive'], help: 'Comma-separated path fragments that force the High/Reasoning tier (e.g. auth, crypto, payments, migrations)' },
  { key: 'excludePaths', type: 'strArr', lower: true, flags: ['-X', '--exclude'], help: 'Comma-separated dirs skipped when grading (default: node_modules, .git, dist, vendor, build)' },
  { key: 'hotKeywords', type: 'strArr', lower: true, flags: ['--keywords'], help: 'LEGACY flat keyword list (prefer the structured `keywords` groups). Still merges as a grade-4 sensitive group. Comma-separated' },
  { key: 'keywords', type: 'obj', noFlag: true, validate: validateKeywordGroups, help: 'Routing keyword GROUPS by task type — each { grade (1-5 floor), sensitive? (never-delegate-down), preserveVoice? (keep the user-facing deliverable), words: [...] }. Extends the factory groups (concurrency, crypto, security, coding, audit, math, knowledge, domain, creative): words are unioned with the built-in list, and a built-in group keeps its factory grade as a floor (it can be raised, not lowered) and its sensitive/preserveVoice flags (they cannot be cleared)' },
  { key: 'disableRouting', type: 'strArr', lower: true, flags: ['-x', '--disable'], help: 'Comma-separated task domains to never route — coding, text, math, research (the domain is inferred from the task content + its matched keyword group) — or "all"' },
  { key: 'contextFiles', type: 'strArr', flags: ['-C', '--context'], help: 'Memory-anchor file(s) a fresh worker reads for project context/conventions beyond the task contract (any name). Empty = rely on platform memory (CLAUDE.md/AGENTS.md). Comma-separated paths' },
  { key: 'memoryOffer', type: 'enum', values: ['auto', 'off'], flags: ['--memory'], help: 'When no memory anchor exists, offer (lazily, once) to set one up: auto (default) or off (disabled/skipped; re-enable via /coaltipple memory)' },
  { key: 'updateMode', type: 'enum', values: ['ask', 'auto', 'remind', 'off'], flags: ['-u', '--update-mode'], help: 'Self-update behavior at session start (ask, auto, remind, off; default: ask). Runs only while routing is on (routing off silences the whole conductor, self-update included); with routing on, off is its own off-switch' },
  { key: 'updateCheckDays', type: 'int', min: 1, max: 365, flags: ['-P', '--update-days'], help: 'Days between self-update checks/reminders (range 1-365, default: 14). Short flag -P (uppercase; -p is reserved for --project)' },
  { key: 'modelTiers', type: 'obj', noFlag: true, validate: validateModelTiers, help: 'Optional user pins overriding auto-classification: { low|mid|heavy|reasoning: "model" | ["priority","chain"] }' },
  { key: 'fableConsent', type: 'consent', flags: ['-f'], help: 'The top-tier (fable, real money) consent. false/unset = ask before any fable-family worker (four answers: this once, always in this folder, always in every project, no). true = always, only counted from your own file. "never" = no fable-family worker. A project file may set only false or never. Default: false (ask)' },
];
// Tombstoned keys — do NOT resurrect without their trigger:
//   'callFable' (shipped 1.1.0, withdrawn 1.1.1 — premature: a SKILL.md flag cannot hard-block a
//   spawn the way commented-out code blocks execution. The real-money Fable gate SHIPPED as
//   'fableConsent' in v1.3.0 — do NOT resurrect 'callFable'; the consent ask is the gate).

// Validate an already-parsed JSON value against a spec.
// Returns an error message fragment ("must be ...") or null when valid.
export function validateValue(spec, v) {
  switch (spec.type) {
    case 'bool':
      return typeof v === 'boolean' ? null : 'must be a boolean';
    case 'consent':
      return v === true || v === false || (typeof v === 'string' && v.toLowerCase() === 'never') ? null : 'must be true, false or "never"';
    case 'int':
      if (typeof v !== 'number' || !Number.isFinite(v)) return 'must be a finite number';
      if (!Number.isInteger(v)) return 'must be an integer';
      if (spec.min != null && v < spec.min) return `must be >= ${spec.min}`;
      if (spec.max != null && v > spec.max) return `must be <= ${spec.max}`;
      return null;
    case 'enum':
      return typeof v === 'string' && spec.values.includes(v.toLowerCase())
        ? null
        : `must be one of: ${spec.values.join(', ')}`;
    case 'strArr':
      return Array.isArray(v) && v.every((x) => typeof x === 'string')
        ? null
        : 'must be an array of strings';
    case 'obj':
      if (!(v && typeof v === 'object' && !Array.isArray(v))) return 'must be an object';
      return spec.validate ? spec.validate(v) : null;
    default:
      return `has an unknown spec type '${spec.type}'`;
  }
}

// Deep validator for the `keywords` groups (validateValue calls it for that key; verify.mjs +
// configure.mjs surface its message). A malformed group fails loud rather than silently grading wrong:
// an out-of-range grade is the input-boundary the grader would otherwise turn into an undefined tier.
// Deep validator for `modelTiers` pins. Each value is a model name (string) or a
// priority chain (array of strings). A typo'd object pin ({ heavy: { model: 'opus' } })
// would pass the bare 'obj' type check, then applyPins String()-coerces it to
// "[object Object]" — a non-existent model name that makes resolveWorker yield null
// (route silently fails). Reject a non-string entry at the config boundary instead.
// PR24 #15 -- a tier NAME typo ('hevy'/'medium') passed silently too: applyPins() only
// loops the 5 real tiers (classify.mjs TIERS), so a mistyped key is validated, written,
// and then never consulted by anything -- a routing pin with zero routing effect, the
// exact "documented-but-unwired" drift class this room's own Empirical locks section
// already names for a wrong tier NAME (as opposed to a wrong MODEL name, which errors
// visibly at spawn). Reject an unrecognized tier at the config boundary, same as the
// value-shape check above.
const VALID_MODEL_TIERS = new Set(['low', 'mid', 'heavy', 'reasoning']);
// 29cy: a pin is text from a config file (a project config arrives with a cloned repo) that is later put on a `--model` line, so a name outside the safe
// charset (lib/model-name.mjs) fails here, naming the tier and showing the name escaped. applyPins() drops such a name too, for a file this check never saw.
const unsafeName = (tier, name) => `pin '${tier}' holds a model name with characters outside the allowed set (letters, digits, . _ : @ / [ ] -; first a letter or digit): ${showName(name)}`;
function validateModelTiers(pins) {
  for (const tier of Object.keys(pins)) {
    if (!VALID_MODEL_TIERS.has(tier)) return `unknown tier '${tier}'; expected one of: ${[...VALID_MODEL_TIERS].join(', ')}`;
    const v = pins[tier];
    // a pin that names no model validates and then does nothing (applyPins leaves the tier at its floor): reject it here
    if (typeof v === 'string') {
      if (!v.trim()) return `pin '${tier}' must not be blank`;
      if (!isSafeModelName(v.trim())) return unsafeName(tier, v);
      continue;
    }
    if (Array.isArray(v) && v.every((m) => typeof m === 'string')) {
      if (v.length === 0) return `pin '${tier}' must name at least one model`;
      if (v.some((m) => !m.trim())) return `pin '${tier}' must not hold a blank model name`;
      const bad = v.find((m) => !isSafeModelName(m.trim()));
      if (bad !== undefined) return unsafeName(tier, bad);
      continue;
    }
    return `pin '${tier}' must be a model name (string) or an array of model names`;
  }
  return null;
}

function validateKeywordGroups(groups) {
  for (const name of Object.keys(groups)) {
    const g = groups[name];
    if (!g || typeof g !== 'object' || Array.isArray(g)) return `group '${name}' must be an object`;
    if (!Array.isArray(g.words) || !g.words.every((w) => typeof w === 'string')) return `group '${name}'.words must be an array of strings`;
    if (g.grade != null && !(Number.isInteger(g.grade) && g.grade >= 1 && g.grade <= 5)) return `group '${name}'.grade must be an integer 1-5`;
    if (g.sensitive != null && typeof g.sensitive !== 'boolean') return `group '${name}'.sensitive must be a boolean`;
    if (g.preserveVoice != null && typeof g.preserveVoice !== 'boolean') return `group '${name}'.preserveVoice must be a boolean`;
  }
  return null;
}
