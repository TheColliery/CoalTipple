// The top-tier (fable) consent, decided by code. The question "may a fable-family worker start without asking?" is answered from the user's OWN
// files (the config under ~/.claude and the folder store beside the ranking) and the session's folder; a project file can only lower the answer.
//
//   answer 'never'  : no fable-family worker; stay at the rung below fable
//   answer 'ask'    : ask the question before any fable-family worker (the default)
//   answer 'always' : a fable-family worker starts without a question
//
// The decision (decideFable) is PURE, so the routing hook can carry a verbatim copy (Phoenix #9: the hook cannot import); scripts/verify.mjs holds the two
// blocks byte-equal. Everything that touches the disk (the store, the folder, its inode) lives outside the block, in each caller.
import fs from 'node:fs';
import path from 'node:path';
import { readConfigBounded } from './config-bound.mjs';

// <fable-consent-shared: decideFable> -- the conductor inlines this block verbatim; edit it here, then mirror it there
function fableValue(v) {
  if (v === true || v === false) return v;
  return typeof v === 'string' && v.toLowerCase() === 'never' ? 'never' : undefined; // anything else reads as absent
}
// A folder record counts when the path matches and the inodes agree: a record with an inode counts only on an equal inode, and a record with no inode (null) counts only where the folder reports no inode now.
function folderRecordHolds(store, folder, ino) {
  if (!store || typeof store !== 'object' || store.schema !== 1 || !store.folders || typeof store.folders !== 'object' || typeof folder !== 'string') return false;
  if (!Object.prototype.hasOwnProperty.call(store.folders, folder)) return false;
  const rec = store.folders[folder];
  if (!rec || typeof rec !== 'object') return false;
  if (rec.ino == null) return ino == null;
  return typeof rec.ino === 'string' && typeof ino === 'string' && rec.ino === ino;
}
// user, project: the parsed config objects (or null); folder: the session folder's real path; ino: its inode as a decimal string or null; store: the parsed folder store or null;
// unread: which of the two files is there and cannot be read (default: both were readable).
function decideFable(user, project, folder, ino, store, unread = {}) {
  const u = fableValue(user && user.fableConsent);
  const p = fableValue(project && project.fableConsent);
  if (u === 'never') return { answer: 'never', why: 'your own file says never' };
  if (p === 'never') return { answer: 'never', why: 'this project file says never' };
  if (p === false) return { answer: 'ask', why: 'this project file says ask' };
  if (u === false) return { answer: 'ask', why: 'your own file says ask' };
  if (unread.own) return { answer: 'ask', why: 'your own file cannot be read' }; // a file that is there and unread is never followed by a branch that starts a paid worker unasked
  if (unread.project) return { answer: 'ask', why: 'this project file cannot be read' };
  if (u === true) return { answer: 'always', why: 'your own file says always' };
  if (user && user.fableConsent !== undefined && u === undefined) return { answer: 'ask', why: 'your own file holds a value I cannot read' }; // a value you wrote that is not true, false or never never reads as the branch that asks less
  if (folderRecordHolds(store, folder, ino)) return { answer: 'always', why: 'your answer for this folder' };
  return { answer: 'ask', why: 'no answer of yours is on record' };
}
// </fable-consent-shared: decideFable>

export { fableValue, folderRecordHolds, decideFable };

// The user's own store of "always in this folder" answers: <claude base>/coal/coaltipple/fable-consent.json
export function fableStorePath(baseDir) {
  return path.join(baseDir, 'coal', 'coaltipple', 'fable-consent.json');
}

// The session's start folder, the ONE resolution both the project config walk (config-load.mjs's sessionStart) and the consent's folder begin from:
// CLAUDE_PROJECT_DIR, else the payload's cwd, else the process cwd. The routing hook carries the same chain inline.
export function startFolder(payloadCwd, env = process.env, cwd = process.cwd) {
  return env.CLAUDE_PROJECT_DIR || (typeof payloadCwd === 'string' && payloadCwd) || cwd();
}
// The session's folder as a real path. null when it cannot be resolved.
export function sessionFolder(payloadCwd, env = process.env, cwd = process.cwd) {
  try { return fs.realpathSync.native(startFolder(payloadCwd, env, cwd)); } catch { return null; }
}

// The folder's inode as a decimal string, or null where the platform reports none (0).
export function folderIno(folder) {
  try {
    const ino = fs.statSync(folder, { bigint: true }).ino;
    return ino === 0n ? null : String(ino);
  } catch { return null; }
}

// Reads the store with the room's bounded, identity-checked reader. Any failure (absent, unreadable, too large, not JSON) is no store.
export function readFableStore(file) {
  try {
    let text = readConfigBounded(file);
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
    const parsed = JSON.parse(text, (k, v) => (k === '__proto__' || k === 'constructor' || k === 'prototype' ? undefined : v));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch { return null; }
}
