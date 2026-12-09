// The ONE home of the repository-only paths that stay out of every shipped copy of the skill: plugin/ (scripts/build-dist.mjs) AND the file-copy installer's copy
// and shipped hashes (scripts/install.mjs), so the copy and the hashes cannot disagree about what ships (44b, T-36m-4). Exact repository-relative paths, never a glob, so a
// shipped file cannot be hidden by one. The eval set is repository-only: SkillEvaluator reads the checkout, not an install (BB-642, UMB4-126).
import path from 'node:path';

export const DIST_SKIP = [path.join('skills', 'coaltipple', 'evals')];
// `rel` is relative to the repository root and uses the platform separator.
export const isDistSkipped = (rel) => DIST_SKIP.some((s) => rel === s || rel.startsWith(s + path.sep));
