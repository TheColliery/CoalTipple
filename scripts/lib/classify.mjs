// The ranking LOCK. Routing is gated on a valid ranking; this module guarantees
// one is always obtainable. The ranking IS the alias floor (haiku<sonnet<opus<fable ->
// low/mid/heavy/reasoning; reasoning = fable, the top rung, consent-gated before spawn)
// overlaid with the user's `modelTiers` pins — a constant the platform resolves to its
// current best model, never stale. Routing
// rides this tier STRUCTURE + the agent's unknown->heavy rule + the spawn-fail-fall
// (resolveWorker), NOT an auto-introspected exact model list. These functions are
// the deterministic substrate: the floor builder, the validity gate, atomic state
// I/O, the escalation/availability resolvers, and the pin overlay. Node built-ins only.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { renameWithRetry } from './rename-retry.mjs';
import { refuseIfReadOnly } from './readonly-refusal.mjs';
import { isSafeModelName, showName } from './model-name.mjs';

export const SCHEMA_VER = 1;
export const TIERS = ['local', 'low', 'mid', 'heavy', 'reasoning'];
const STATE_FILE = 'ranking.json';

const nameOf = (m) => (typeof m === 'string' ? m : (m && m.name) || '');

// Claude-family alias tiers — always available, never stale (the platform
// resolves the alias to the current model). The ladder is haiku < sonnet < opus <
// fable: opus serves `heavy`, fable is `reasoning` — the TOP rung (a real-money
// spawn, consent-gated before use; SKILL.md Step 2). This IS the ranking floor:
// routing keys off the tier STRUCTURE, not an exact enumerated model list, so a
// vendor model-list shuffle never breaks it.
export function aliasDefaults() {
  return { local: [], low: ['haiku'], mid: ['sonnet'], heavy: ['opus'], reasoning: ['fable'] };
}

export function modelListHash(models = []) {
  const names = models.map(nameOf).filter(Boolean).sort();
  return crypto.createHash('sha256').update(names.join('\n')).digest('hex').slice(0, 16);
}

// Valid iff: parses, matches schema version, strictly complete, has a USABLE tiers
// map (a non-array plain object with every TIERS key present as an array, at least one
// non-empty), and its listHash matches the CURRENT model list. Strict because a loosely
// "valid" ranking (array tiers, {}, missing/non-array keys, all-empty) passes the Lock but
// makes resolveWorker return null for every tier -> routing silently dead while the Lock
// reads green. Any failure -> rebuild (Phoenix #12).
export function validateRanking(ranking, currentHash) {
  if (!ranking || typeof ranking !== 'object') return 'missing';
  if (ranking.schemaVer !== SCHEMA_VER) return 'schema-version mismatch';
  if (ranking.complete !== true) return 'incomplete (interrupted build)';
  const tiers = ranking.tiers;
  if (!tiers || typeof tiers !== 'object' || Array.isArray(tiers)) return 'no tiers';
  for (const t of TIERS) if (!Array.isArray(tiers[t])) return `tiers missing/non-array key '${t}'`;
  // At least one ROUTABLE tier must hold a USABLE (non-empty) model. Routing rides the
  // ESCALATION_LADDER (low<mid<heavy<reasoning; the SOT defined below) — 'local' is NOT
  // routable, so a local-only ranking is dead despite passing a naive TIERS check; and an
  // empty-string entry is no model. Either would read GREEN while resolveWorker returns null.
  if (!ESCALATION_LADDER.some((t) => Array.isArray(tiers[t]) && tiers[t].some((m) => m && String(m).trim()))) {
    return 'no routable tier has a usable model (routing would be dead)';
  }
  // A model name is later put on a `--model` line. A ranking written by an older version (or planted) may hold one outside the safe charset (lib/model-name.mjs):
  // fail it with a named reason so the agent rebuilds the floor instead of routing from it. Blank entries are skipped here (the routable check above owns them).
  for (const t of TIERS) {
    for (const m of tiers[t]) {
      if (m == null || (typeof m === 'string' && !m.trim())) continue;
      if (!isSafeModelName(m)) return `tier '${t}' holds a model name outside the safe characters: ${showName(m)}`;
    }
  }
  if (currentHash && ranking.listHash !== currentHash) return 'stale (model list changed)';
  return null;
}

export function loadRanking(stateDir, currentHash) {
  try {
    const raw = fs.readFileSync(path.join(stateDir, STATE_FILE), 'utf8');
    const clean = raw.charCodeAt(0) === 0xFEFF ? raw.slice(1) : raw; // BOM-safe (no literal BOM typed)
    const ranking = JSON.parse(clean);
    const reason = validateRanking(ranking, currentHash);
    return reason ? { ok: false, reason, ranking: null } : { ok: true, reason: null, ranking };
  } catch (e) {
    return { ok: false, reason: `unreadable: ${e.message}`, ranking: null };
  }
}

// Atomic write (temp + rename) — a killed mid-write never leaves a half ranking
// that reads as present (the Lock's partial-write guard).
export function writeRankingAtomic(stateDir, ranking) {
  const dest = path.join(stateDir, STATE_FILE);
  refuseIfReadOnly(dest); // 29mr (T-29mj-2): before the state folder or the temp file is made; install.mjs catches the throw and reports it
  fs.mkdirSync(stateDir, { recursive: true });
  // 30a (class v, node/runtime.md section 5): the temp name is predictable, so it is opened exclusively ('wx') and written THROUGH the descriptor we hold,
  // never re-opened by path: a file or a link already sitting at the name is skipped (next suffix), never written through, and never removed below.
  let tmp;
  let fd;
  for (let n = 0; n < 100 && fd === undefined; n++) {
    const name = n === 0 ? `${dest}.${process.pid}.tmp` : `${dest}.${process.pid}.tmp.${n}`;
    try { fd = fs.openSync(name, 'wx'); tmp = name; }
    catch (e) { if (e.code !== 'EEXIST') throw e; }
  }
  if (fd === undefined) throw new Error(`could not create a temp file beside ${dest}: every candidate name is taken`);
  try {
    fs.writeFileSync(fd, JSON.stringify(ranking, null, 2) + '\n', 'utf8');
    fs.closeSync(fd);
    fd = undefined;
    // Windows (#7): dest held open (e.g. the conductor reading ranking.json) -> renameSync throws EPERM/EBUSY. Retried a bounded number of times, then it throws and the
    // old ranking stays (node/runtime.md section 5: never an in-place write). install.mjs catches the throw and reports it.
    renameWithRetry(tmp, dest);
  } finally {
    // Phoenix #1 (zero-garbage): a failed write/rename never leaves a stray temp, and only the temp THIS call created is removed (tmp is set only by
    // the successful exclusive open above). On success the rename consumed tmp, so this is a no-op.
    if (fd !== undefined) { try { fs.closeSync(fd); } catch {} }
    try { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); } catch {}
  }
}

// The capability climb order for quality-gated escalation (cheapest -> best).
// 'local' (TIERS[0]) is orthogonal (on-device / privacy), NOT a quality rung, so
// it is excluded from the climb.
const ESCALATION_LADDER = ['low', 'mid', 'heavy', 'reasoning'];

// Quality-gated climb (the staircase). After an attempt scores BELOW the qualityBar,
// pick the next tier to try:
//   - near the bar, attempts remain        -> climb ONE rung;
//   - FAR below (next rung won't clear it)  -> jump straight to the top tier;
//   - attempt budget spent                  -> jump to the top tier (last resort);
//   - already at the top                    -> null (nowhere to climb; hand back honestly).
// General-purpose: operates on TIERS, not models, and `farBelow` is a domain-agnostic
// "needs major rework" judgment (code/text/research alike), never a code-only metric.
export function escalationStep(currentTier, { attemptsLeft = 1, farBelow = false, ladder = ESCALATION_LADDER } = {}) {
  const top = ladder[ladder.length - 1];
  const i = ladder.indexOf(currentTier);
  if (i < 0) return ladder[0] ?? null;           // off-ladder (e.g. 'local') -> enter the climb at the bottom
  if (currentTier === top) return null;           // already best -> can't climb
  if (farBelow || attemptsLeft <= 0) return top;  // hopeless gap or budget gone -> jump to the ceiling
  return ladder[i + 1];                           // climb one rung
}

// KNOWN alias families -> capability rank, DERIVED from the alias floor (aliasDefaults)
// so it never drifts as the floor changes: haiku < sonnet < opus < fable. A family's
// rank = the highest ESCALATION_LADDER tier it holds in the floor (opus = heavy -> 2,
// fable = reasoning the top rung -> 3). fable now has FIRST-CLASS identity here (it is no
// longer merely unknown->strong). Assumes the default ladder (the only one resolveWorker uses).
const FAMILY_RANK = (() => {
  const floor = aliasDefaults();
  const rank = {};
  ESCALATION_LADDER.forEach((t, i) => { for (const m of (floor[t] || [])) rank[String(m).toLowerCase()] = i; });
  return rank; // { haiku: 0, sonnet: 1, opus: 2, fable: 3 }
})();

// A SENSITIVE task's floor protects CAPABILITY, not just the tier SLOT (M2): a `modelTiers`
// pin can slot a KNOWN-weaker alias (haiku/sonnet) into a high tier, so the slot passes the
// never-down gate while the MODEL is a downgrade. True iff `m` carries a known family token
// ranking BELOW `floor`. A name with NO known family token is UNKNOWN -> trusted
// (unknown->strong — the whole reason pins exist, e.g. an episodic fable pin).
function belowSensitiveFloor(m, floor) {
  const name = String(m).toLowerCase();
  for (const fam in FAMILY_RANK) if (FAMILY_RANK[fam] < floor && name.includes(fam)) return true;
  return false;
}

// Fable is the top routable rung (reasoning), but spawning it bills real money, so the
// agent ASKS the user before spawning a fable worker — this once / always in this folder (your own store) / always in every project (your own config's
// `fableConsent`) / no (SKILL.md Step 2). This is the deterministic TRIGGER:
// does the resolved worker land on fable? On "no", the agent does NOT climb into fable — it
// caps at the rung below fable (the top NON-fable tier the ranking resolves — opus today, never
// hardcoded), taking the SAME spawn-fail-fall a blocked/unavailable fable takes (block the
// resolved model, re-resolve). No new fall code. The substring match mirrors
// belowSensitiveFloor's family detection: catches the alias `fable` and a pinned id like
// `claude-fable-5`. Pure (Phoenix #8).
export function isFableModel(model) {
  return String(model).toLowerCase().includes('fable');
}

// Availability fallback — the LIMIT-HIT resolver (the DOWN move, opposite of
// escalationStep's quality climb UP). When the desired tier's model is blocked
// (quota hit / disabled / a spawn that errored), walk DOWN the ladder for the best
// AVAILABLE worker — but NEVER below `floorTier`. For a SENSITIVE task the caller
// passes floorTier = the safe minimum (e.g. 'heavy'): if nothing at/above it is
// available, returns null (hand back / wait for reset) rather than breach the
// never-down gate just because a limit was hit. Returns { tier, model } | null.
// DEFENSE-IN-DEPTH (M3): if the caller flags `sensitive` but FORGETS `floorTier`, the
// floor fails CLOSED to `desiredTier` — a forgotten floor on a sensitive task can no
// longer collapse to the cheapest tier by omission. (An explicit floorTier always
// wins; a non-sensitive task keeps the full availability walk-down.)
// CAPABILITY FLOOR (M2): a sensitive route also SKIPS a KNOWN-weaker alias (haiku/sonnet)
// that a `modelTiers` pin slotted into a high tier — the slot alone must not satisfy the
// gate while the MODEL is a downgrade; an UNKNOWN pinned name stays trusted (unknown->strong).
// Deterministic, pure (Phoenix #8).
export function resolveWorker(ranking, desiredTier, { blocked = [], floorTier = null, sensitive = false, ladder = ESCALATION_LADDER } = {}) {
  if (sensitive && floorTier == null) floorTier = desiredTier;
  // `blocked` may arrive as a scalar (a model-supplied single option) — normalize to an
  // array so a string never hits `.map` (would throw, breaking the never-fail contract).
  const blockedList = Array.isArray(blocked) ? blocked : (blocked == null ? [] : [blocked]);
  const blockedSet = new Set(blockedList.map(String));
  const tiers = (ranking && ranking.tiers) || {};
  const di = ladder.indexOf(String(desiredTier).toLowerCase());
  if (di < 0) return null;                                    // unknown tier -> caller handles
  // Floor resolution is FAIL-SAFE: a valid-but-wrong-case ('Heavy') normalizes; a
  // tier below the ladder (e.g. 'local') allows from the bottom; an UNRECOGNIZED
  // floor ('reasoner' typo) returns null rather than collapsing to the cheapest tier
  // (Math.max(-1,0)=0 would breach the never-down gate for a sensitive task).
  let floor = 0;
  if (floorTier) {
    const ft = String(floorTier).toLowerCase();
    const fi = ladder.indexOf(ft);
    if (fi >= 0) floor = fi;
    else if (TIERS.includes(ft)) floor = 0;  // known tier below the ladder (e.g. 'local') -> allow from the bottom
    else return null;                        // unrecognized floor -> FAIL SAFE, never collapse to the cheapest tier
  }
  for (let i = di; i >= floor; i--) {                         // walk desired tier -> floor, never below
    const models = Array.isArray(tiers[ladder[i]]) ? tiers[ladder[i]] : [];
    for (const m of models) {
      if (blockedSet.has(String(m))) continue;
      if (sensitive && belowSensitiveFloor(m, floor)) continue; // M2: a known-weak pin can't satisfy a sensitive slot
      return { tier: ladder[i], model: m };
    }
  }
  return null;                                                // all blocked / below the sensitive floor -> hand back
}

// Overlay user pins from .coaltipple.json `modelTiers` onto a tiers object. A pin
// front-loads its model(s) into the named tier (highest priority) and removes them
// from every other tier, so a human can name a model introspection CANNOT see (one
// released after the model's training cutoff) or correct a misclassification. Pins
// are the one source that beats auto-classification — the introspection blind-spot
// override. Deterministic + pure (Phoenix #8): same input, same output.
// A pin comes from a config file, and a project config arrives with a cloned repo, so a name outside the safe charset (lib/model-name.mjs) is DROPPED, never
// carried into the ranking. The drop is named: the optional `onRefuse({ tier, name })` callback is called once per refused name (a caller that prints a notice
// passes one; the return shape is unchanged for every caller that passes none).
export function applyPins(tiers, modelTiers = {}, onRefuse = null) {
  const out = {};
  for (const t of TIERS) out[t] = Array.isArray(tiers && tiers[t]) ? tiers[t].slice() : [];
  if (!modelTiers || typeof modelTiers !== 'object') return out;
  for (const t of TIERS) {
    const pin = modelTiers[t];
    if (!pin) continue;
    const trimmed = (Array.isArray(pin) ? pin : [pin]).map((x) => String(x).trim()).filter(Boolean);
    const names = trimmed.filter((n) => {
      if (isSafeModelName(n)) return true;
      if (typeof onRefuse === 'function') onRefuse({ tier: t, name: n });
      return false;
    });
    if (!names.length) continue;
    for (const t2 of TIERS) out[t2] = out[t2].filter((m) => !names.includes(m)); // de-dup across tiers
    out[t] = [...names, ...out[t]];                                              // pinned models win = front
  }
  return out;
}

// A complete floor ranking ready to persist (install seed; rebuilt on the spot
// whenever the validity gate rejects the cached one). The ranking is ALWAYS the
// alias floor (haiku<sonnet<opus<fable -> low/mid/heavy/reasoning; reasoning = fable,
// the top rung, consent-gated before spawn); the user's `modelTiers` pins overlay LAST —
// they are the one human override (a model released after a model's training cutoff that
// introspection cannot see). `models` is accepted only to stamp the `listHash`
// (the freshness fingerprint) — it does NOT shape the tiers: routing rides the
// tier STRUCTURE + unknown->heavy + the spawn-fail-fall, not an exact model list.
export function buildFloorRanking(models = [], modelTiers = {}, onRefuse = null) {
  const tiers = aliasDefaults();
  if (!tiers.reasoning || !tiers.reasoning.length) tiers.reasoning = tiers.heavy.slice(); // safety net: reasoning must never be empty
  const pinned = applyPins(tiers, modelTiers, onRefuse);
  return { schemaVer: SCHEMA_VER, listHash: modelListHash(models), complete: true, source: 'alias-floor', tiers: pinned };
}
