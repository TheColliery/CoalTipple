// Zero-dep tests for config validation (config-schema.mjs). Run: node --test config-schema.test.mjs
// Locks the config guardrails — a config key is a double-edged sword, so its
// range/type must be enforced, not just documented.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG_SCHEMA, validateValue } from './config-schema.mjs';

const specOf = (key) => CONFIG_SCHEMA.find((s) => s.key === key);

test('maxTotalAttempts is hard-capped 1-5 (the staircase double-edge guardrail)', () => {
  const spec = specOf('maxTotalAttempts');
  assert.ok(spec, 'maxTotalAttempts spec exists');
  assert.equal(validateValue(spec, 2), null);     // factory default
  assert.equal(validateValue(spec, 1), null);     // floor (jump-fast, but valid)
  assert.equal(validateValue(spec, 5), null);     // ceiling (full climb + slack)
  assert.match(validateValue(spec, 0), />= 1/);   // too few -> routing dead, rejected
  assert.match(validateValue(spec, 6), /<= 5/);   // too many -> death-by-a-thousand-cuts, rejected
});

test("int fields reject non-integers (an int must be an int)", () => {
  const spec = specOf('maxTotalAttempts');
  assert.match(validateValue(spec, 2.5), /integer/);
  assert.match(validateValue(spec, NaN), /finite/);
  assert.match(validateValue(spec, 'two'), /finite|number/);
});

test('qualityBar range 0-100 (the climb trigger)', () => {
  const spec = specOf('qualityBar');
  assert.equal(validateValue(spec, 60), null);
  assert.match(validateValue(spec, -1), />= 0/);
  assert.match(validateValue(spec, 101), /<= 100/);
});

test('enum / bool / strArr specs validate (sanity across the schema)', () => {
  assert.equal(validateValue(specOf('mode'), 'auto'), null);
  assert.match(validateValue(specOf('mode'), 'nonsense'), /one of/);
  assert.equal(validateValue(specOf('enableRouting'), true), null);
  assert.match(validateValue(specOf('enableRouting'), 'yes'), /boolean/);
  assert.equal(validateValue(specOf('hotKeywords'), ['x']), null);
  assert.match(validateValue(specOf('hotKeywords'), 'x'), /array/);
});

test('every schema spec has a key + a type (no malformed entry)', () => {
  for (const spec of CONFIG_SCHEMA) {
    assert.ok(spec.key && spec.type, `malformed spec: ${JSON.stringify(spec)}`);
  }
});

test('swept int ranges are enforced (the guardrail sweep — each swept int rejects its degenerate values)', () => {
  assert.match(validateValue(specOf('maxConcurrentSubagents'), 0), />= 1/);
  assert.match(validateValue(specOf('maxConcurrentSubagents'), 17), /<= 16/);
  assert.match(validateValue(specOf('subagentTimeoutSeconds'), 4), />= 5/);
  assert.match(validateValue(specOf('delegateMinLines'), 0), />= 1/);
  assert.match(validateValue(specOf('delegateMinLines'), 100001), /<= 100000/);
});

test('B2 tombstones: rankingMode + rankingRefreshDays are REMOVED from the schema (introspection layer dropped)', () => {
  // The ranking is now ALWAYS the alias floor + modelTiers pins — no "who builds it" choice and
  // no refresh cadence. A leftover key in a user config is harmless (cascade/configure ignore it),
  // but neither may be a settable schema key anymore (same tombstone-by-removal as hardEnforce).
  assert.equal(specOf('rankingMode'), undefined);
  assert.equal(specOf('rankingRefreshDays'), undefined);
});

test('self-update keys validate (updateMode enum + updateCheckDays min 1, max 365)', () => {
  const mode = specOf('updateMode');
  assert.ok(mode, 'updateMode spec exists');
  assert.equal(validateValue(mode, 'ask'), null);     // factory default
  assert.equal(validateValue(mode, 'auto'), null);
  assert.equal(validateValue(mode, 'remind'), null);
  assert.equal(validateValue(mode, 'off'), null);
  assert.match(validateValue(mode, 'sometimes'), /one of/); // rejected -> not a valid mode

  const days = specOf('updateCheckDays');
  assert.ok(days, 'updateCheckDays spec exists');
  assert.equal(validateValue(days, 14), null);        // factory default
  assert.equal(validateValue(days, 1), null);         // floor
  assert.match(validateValue(days, 0), />= 1/);        // 0 -> nag every session, rejected
  assert.match(validateValue(days, 366), /<= 365/);    // over a year, rejected
  assert.match(validateValue(days, 2.5), /integer/);   // an int must be an int
});

test('memory-anchor keys validate (contextFiles strArr + memoryOffer enum)', () => {
  assert.equal(validateValue(specOf('contextFiles'), ['MEMORY.md', 'docs/conventions.md']), null);
  assert.match(validateValue(specOf('contextFiles'), 'MEMORY.md'), /array/);   // a bare string, not an array
  assert.equal(validateValue(specOf('memoryOffer'), 'auto'), null);
  assert.equal(validateValue(specOf('memoryOffer'), 'off'), null);
  assert.match(validateValue(specOf('memoryOffer'), 'maybe'), /one of/);
});

test('modelTiers pins are deep-validated (a non-string entry fails loud, not a silent dead route)', () => {
  const spec = specOf('modelTiers');
  assert.ok(spec, 'modelTiers spec exists');
  assert.equal(validateValue(spec, {}), null);                                  // empty = no pins
  assert.equal(validateValue(spec, { heavy: 'opus-9' }), null);                 // a scalar string pin
  assert.equal(validateValue(spec, { reasoning: ['fable-9', 'opus'] }), null);  // a priority chain
  assert.match(validateValue(spec, 'opus'), /must be an object/);               // not an object at all
  // The typo'd object pin: { heavy: { model: 'opus' } } would pass a bare obj check, then
  // applyPins String()-coerces it to "[object Object]" -> resolveWorker yields null (route fails).
  assert.match(validateValue(spec, { heavy: { model: 'opus' } }), /must be a model name/);
  assert.match(validateValue(spec, { mid: 42 }), /must be a model name/);        // a number, not a model name
  assert.match(validateValue(spec, { low: ['haiku', 7] }), /must be a model name/); // a non-string in the chain
});

test('PR24 #15: an unrecognized modelTiers tier NAME fails loud, not a silent dead pin', () => {
  const spec = specOf('modelTiers');
  // BEFORE the fix a typo'd tier name ('hevy'/'medium') validated clean, wrote to disk,
  // and applyPins() -- which only loops the 4 real routable tiers plus the off-ladder
  // 'local' -- never consulted it: a pin with zero routing effect and no warning ever
  // shown to the user who wrote it.
  assert.match(validateValue(spec, { hevy: 'opus' }), /unknown tier 'hevy'/);
  assert.match(validateValue(spec, { medium: 'opus' }), /unknown tier 'medium'/);
  // 'local' is a real TIERS entry (classify.mjs) but deliberately NOT a pinnable one
  // (CHANGELOG.md: "modelTiers dropped the non-existent local tier") -- it is always
  // empty and off-ladder, so pinning into it can never affect a routing decision.
  assert.match(validateValue(spec, { local: 'opus' }), /unknown tier 'local'/);
  // the 4 real pinnable tiers still validate clean.
  for (const t of ['low', 'mid', 'heavy', 'reasoning']) {
    assert.equal(validateValue(spec, { [t]: 'opus' }), null, `tier '${t}' must still validate`);
  }
});

test('keywords groups are deep-validated (a bad group fails loud, not a silent bad grade)', () => {
  const spec = specOf('keywords');
  assert.ok(spec, 'keywords spec exists');
  assert.equal(validateValue(spec, {}), null);                                                            // empty = use the built-in groups
  assert.equal(validateValue(spec, { 'crypto': { grade: 5, sensitive: true, words: ['nonce'] } }), null); // a valid override
  assert.match(validateValue(spec, 'nope'), /must be an object/);                                         // not an object
  assert.match(validateValue(spec, { x: { grade: 9, words: ['a'] } }), /grade must be an integer 1-5/);   // out-of-range grade (the undefined-tier boundary)
  assert.match(validateValue(spec, { x: { grade: 3, words: 'a' } }), /words must be an array/);            // words not an array
  assert.match(validateValue(spec, { x: { words: ['a'], sensitive: 'yes' } }), /sensitive must be a boolean/); // bad flag type
});

test('fableConsent takes true, false or never (the top fable rung\'s consent)', () => {
  const spec = specOf('fableConsent');
  assert.ok(spec, 'fableConsent spec exists');
  assert.equal(spec.type, 'consent');
  assert.equal(validateValue(spec, true), null);       // consent granted (always in every project: your own file's true)
  assert.equal(validateValue(spec, false), null);      // ask each time (default / unset)
  assert.equal(validateValue(spec, 'never'), null);
  assert.match(validateValue(spec, 'yes'), /true, false or "never"/); // anything else is rejected loud
});

test('callFable stays tombstoned (withdrawn 1.1.1 — the fable rung is now a real routable tier + fableConsent gate)', () => {
  assert.equal(specOf('callFable'), undefined, 'callFable must not be in the schema');
});

// 16e row 18 (reviewer witness scratchpad/r16e/rv-pins.out): a pin that names no model validated clean and then did nothing, because applyPins leaves the tier at its
// floor. An empty or whitespace-only name, an empty array and an empty or whitespace-only element are config errors, not silent no-ops.
test('16e row 18: a modelTiers pin that names no model fails loud (empty or blank name, empty array, empty or blank element)', () => {
  const spec = specOf('modelTiers');
  for (const bad of ['', '   ', [], [''], ['   '], ['opus', ''], ['opus', '  ']]) {
    assert.match(validateValue(spec, { heavy: bad }), /must name at least one model|must not be blank|must not hold a blank model name/, `${JSON.stringify(bad)} must be rejected`);
  }
  // the controls: a real name, trimmed or not, and a real chain still validate
  for (const good of ['opus', ' opus ', ['opus'], ['fable-9', 'opus']]) assert.equal(validateValue(spec, { heavy: good }), null, JSON.stringify(good));
});
