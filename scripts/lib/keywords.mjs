// Single source of truth for routing keyword GROUPS, organized by major task type.
// grade.mjs reads KEYWORD_GROUPS directly (each group floors the task grade and may
// flag sensitive / preserveVoice); the .coaltipple.json `keywords` key EXTENDS
// these PER GROUP (its words are unioned with the factory list, a built-in grade can be raised but never lowered, and the built-in sensitive/preserveVoice flags cannot be cleared: mergeKeywordGroups in grade.mjs); the conductor's
// hot-keyword region is SYNCED from the derived HOT5/HOT4 flats below by
// build-plugin.mjs (edit HERE, never the conductor block — verify.mjs fails on drift).
// ⚠ The GRADE FLOORS (and sensitive/preserveVoice flags) are RESTATED in prose in
// skills/coaltipple/SKILL.md Step 1 — scripts/ is not shipped, so the installed copy
// has no readable source for them. Changing a group's grade/flags here MUST sweep that
// SKILL.md line (+ dist rebuild); no verify gate covers this pair yet (manual sync).
//
// Each group: { grade (1-5 floor), sensitive? (never-delegate-down), preserveVoice?
// (never delegate the user-facing deliverable), words: [...] }. Use specific phrases
// ('mathematical proof' not 'proof', 'legal contract' not 'contract') so substrings
// like 'proofread' / 'smart contract' never false-trigger the match.
//
// STEM vs WHOLE-WORD (the trailing-* convention — see grade.mjs includesAny):
//   - a word ending in `*` is a STEM: it matches the prefix + ANY suffix
//     (`authenticat*` -> authenticate/authentication, `migrat*` -> migrations).
//   - a bare word is WHOLE-WORD: it matches that word only, NOT a longer word that
//     merely starts with it (`token` matches "token" but NOT "tokenizer";
//     `secret` not "secretary"; `crypto` not "cryptocurrency"). Mark a word a stem
//     ONLY when the suffixes are genuinely wanted; leave the over-matchers bare.
export const KEYWORD_GROUPS = {
  // Coding — split by what forces the grade: concurrency/crypto are reasoning-hard
  // (5); security/coding are sensitive (4). crypto/security/coding also never-down.
  'concurrency': { grade: 5, words: ['concurrency', 'mutex', 'mutexes', 'race condition', 'race-condition', 'deadlock', 'deadlocks', 'thread-saf*', 'atomic'] },
  'crypto':      { grade: 5, sensitive: true, words: ['crypto', 'cryptograph*', 'timing attack', 'timing-attack', 'constant-time', 'constant time', 'timing-safe', 'side-channel', 'encrypt*', 'decrypt*'] },
  'security':    { grade: 4, sensitive: true, words: ['auth', 'security', 'oauth', 'authenticat*', 'authoriz*', 'auth bypass', 'auth-bypass', 'sql injection', 'sql-injection', 'access control', 'access-control', 'permission*', 'secret', 'secrets', 'token', 'tokens', 'password', 'passwords', 'session', 'sessions'] },
  'coding':      { grade: 4, sensitive: true, words: ['migrat*', 'schema change', 'schema-change', 'payment', 'payments', 'billing', 'rate limit', 'rate-limit', 'optimize query'] },

  // Audit / review — finding REAL issues needs capability; a cheap tier returns a
  // confident shallow all-clear. High-by-DIFFICULTY: route UP, never size-down/floor-self.
  'audit':       { grade: 4, words: ['bug scan', 'bug-scan', 'scan for bugs', 'find bugs', 'find all bugs', 'security audit', 'security-audit', 'security review', 'security-review', 'vulnerability scan', 'vulnerability-scan', 'audit the codebase', 'code audit', 'code-audit'] },

  // Math — reasoning-hard proof / derivation.
  'math':      { grade: 5, words: ['mathematical proof', 'formal proof', 'derive equation', 'complexity bound'] },

  // Knowledge / research — verify-heavy, mid-tier (the care is rigorous SOURCING, not a high tier).
  'knowledge': { grade: 3, words: ['systematic review', 'literature review', 'citation', 'claim verification'] },

  // Regulated / high-stakes non-code domains — costly errors, never-delegate-down.
  'domain':    { grade: 4, sensitive: true, words: ['legal contract', 'compliance', 'license terms', 'financial audit', 'tax filing', 'valuation', 'medical diagnosis', 'clinical diagnosis', 'dosage', 'clinical trial', 'gdpr', 'hipaa', 'pii'] },

  // Creative — low difficulty, but the prose IS the deliverable: protect the voice.
  'creative':  { grade: 2, preserveVoice: true, words: ['brand voice', 'tone of voice', 'style guide'] },
};

// Derived flat lists for the standalone conductor's 0-token hint (it only needs to
// flag "a high-grade keyword is present" -> grade 5 or 4; the grade-3/2 groups carry
// no hint). build-plugin.mjs syncs these into the conductor; verify.mjs gates drift.
const wordsAtGrade = (n) => Object.values(KEYWORD_GROUPS).filter((g) => g.grade === n).flatMap((g) => g.words);
export const HOT5 = wordsAtGrade(5);
export const HOT4 = wordsAtGrade(4);

// Path fragments that force a sensitive (High/Reasoning, never-down) classification
// even on a 1-file change — the FILE-PATH signal (the keyword groups are the PROMPT signal).
export const SENSITIVE = ['auth', 'crypto', 'payment', 'billing', 'migration', 'secret', 'token', 'password', 'session', 'security'];

// Dirs never counted toward grading breadth.
export const EXCLUDE = ['node_modules', '.git', 'dist', 'vendor', 'build', '.next', 'coverage'];

// The hyphenated spellings added at 1.7.3 for slash-command and slug forms (/security-review, a bug-scan, the race-condition): each is the hyphenated twin of a spaced entry in
// the SAME group. They are matched as their own word only: never inside a longer hyphenated name, a filename or an HTTP header (x-rate-limit-reset, Access-Control-Allow-Origin,
// code-audit-report.md). A form matches only when no word character or hyphen sits before it, and none sits after it except a sentence-ending dot (a dot before a word
// character is a filename). The older hyphenated entries (timing-attack, constant-time, timing-safe, side-channel, thread-saf*) are NOT in this set: they keep the plain
// whole-word match, because narrowing a crypto flag is not this change's business. grade.mjs matches with this set; the conductor gets it as the generated HOT_GUARDED list.
// Bare `auth` and `security` take the same own-word guard: without it `security-review.md` and `x-security-token` raised the hint.
export const HYPHEN_FORMS = new Set([
  'auth', 'security',
  'race-condition', 'auth-bypass', 'sql-injection', 'access-control', 'schema-change', 'rate-limit',
  'bug-scan', 'security-audit', 'security-review', 'vulnerability-scan', 'code-audit',
]);
