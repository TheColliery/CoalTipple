// 29ah: the install record. The installer writes or removes the skill folder `<dest>/coaltipple` only when this record (or a byte match,
// see scripts/install.mjs ownership) proves CoalTipple installed it. The record lives under the user's home, in the tool's own
// namespace (Phoenix #10): `~/.claude/coal/coaltipple/install-record.json`. A cloned repository cannot write there, so a project
// cannot plant a record; it can plant a folder, which is why the folder alone authorizes nothing.
//
// Shape: { stateSchema: 1, targets: { "<realpath of the target>": { version, skills: { coaltipple: { "<rel/path>": "<sha256>" } } } } }
//
// Reads are bounded and contained; anything unusable reads as NO RECORD, never as a claim. A record written by a NEWER schema is
// never rewritten: it is reported as 'newer' and the caller leaves it alone (the rollback half of the state-schema law).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { readConfigBounded, MAX_CONFIG_BYTES } from './config-bound.mjs';
import { writeConfigAtomic } from './config-load.mjs';

export const RECORD_SCHEMA = 1;
const BOM = String.fromCharCode(0xfeff);

export function recordDir(home = os.homedir()) { return path.join(home, '.claude', 'coal', 'coaltipple'); }
export function recordFile(home = os.homedir()) { return path.join(recordDir(home), 'install-record.json'); }

const emptyRecord = () => ({ stateSchema: RECORD_SCHEMA, targets: {} });
const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// { state: 'ok' | 'missing' | 'unusable' | 'newer', record } . 'missing' is ONLY "no file there" (ENOENT): there is nothing to lose, so a first record may be written.
// 'unusable' is everything else (a link, a folder, an empty, truncated or malformed file, a read error, a file over the bound, one that changed under the read):
// something is there that this run cannot read, so a writer must REFUSE, never replace it with a fresh record (44b, T-36m-1). 'newer' is a schema above ours.
export function loadInstallRecord(home = os.homedir()) {
  const file = recordFile(home);
  // 29ob (T-29nw-1): the record's own folder is the root, so ONE lstat of the file refuses a link (ELINK) and is the identity the opened handle is compared with
  // (dev and ino, config-bound.mjs openChecked). The separate lstat that used to stand here took its look at a different moment than the read's own identity did, so a name
  // swapped for a link between the two was followed. Missing, link, unreadable and (where the volume reports an inode) swapped all read as NONE; on a volume that reports inode 0
  // the compare is skipped (openChecked), so that leg is the old check by name and a name swapped after the lstat is read.
  let raw;
  try { raw = readConfigBounded(file, recordDir(home)); } catch (e) { return { state: e && e.code === 'ENOENT' ? 'missing' : 'unusable', record: emptyRecord() }; }
  let parsed;
  try { parsed = JSON.parse(raw.startsWith(BOM) ? raw.slice(1) : raw); } catch { return { state: 'unusable', record: emptyRecord() }; }
  if (!isPlainObject(parsed)) return { state: 'unusable', record: emptyRecord() };
  if (typeof parsed.stateSchema === 'number' && parsed.stateSchema > RECORD_SCHEMA) return { state: 'newer', record: emptyRecord() };
  if (parsed.stateSchema !== RECORD_SCHEMA || !isPlainObject(parsed.targets)) return { state: 'unusable', record: emptyRecord() };
  return { state: 'ok', record: parsed };
}

// Writes the record in one step: a temp file opened exclusively, then rename (a link at the file is replaced, never written through).
// Throws on failure: the caller warns and sets the exit code, never crashes the install.
export function saveInstallRecord(home, record) {
  fs.mkdirSync(recordDir(home), { recursive: true });
  writeConfigAtomic(recordFile(home), JSON.stringify(record, null, 2) + '\n');
}

// N-1: writeConfigAtomic leaves `install-record.json.<pid>.tmp` (or `.tmp.<n>`) when its run is killed between the temp write and the rename. Removes those whose
// pid is gone and nothing else: only that exact name shape, only directly in the record folder, only a regular file (never a link or a folder), only a pid that
// `kill(pid, 0)` says does not exist (ESRCH; EPERM means it lives). The record folder is the user's home, so one machine writes it; a home shared by two hosts
// could lose a live temp of the other host, which only costs that run one failed rename (its write is retried by the next run). Returns the names removed.
const STRAY_TMP_RE = /^install-record\.json\.(\d+)\.tmp(?:\.\d+)?$/;
export function removeStrayRecordTemps(home = os.homedir(), kill = (pid, sig) => process.kill(pid, sig)) {
  const dir = recordDir(home);
  let names;
  try { names = fs.readdirSync(dir); } catch { return []; }
  const removed = [];
  for (const name of names) {
    const m = STRAY_TMP_RE.exec(name);
    if (!m) continue;
    const pid = Number(m[1]);
    if (!Number.isSafeInteger(pid) || pid <= 0 || pid === process.pid) continue;
    let alive = true;
    try { kill(pid, 0); } catch (e) { if (e && e.code === 'ESRCH') alive = false; }
    if (alive) continue;
    const p = path.join(dir, name);
    try { if (!fs.lstatSync(p).isFile()) continue; fs.unlinkSync(p); removed.push(name); } catch { /* gone already, or not ours to remove */ }
  }
  return removed;
}

// Each file is read through an open plus fstat bound of MAX_CONFIG_BYTES; a file over it makes the folder unprovable.
const MAX_FILE_BYTES = BigInt(MAX_CONFIG_BYTES);

// The sha256 of every file under `dir`, keyed by its path inside `dir` with forward slashes. null when anything under it is a link,
// a non-file, an empty sub-folder, a file over the bound, or cannot be read: a folder with any of those is proven by nothing.
// `skip(absPath)` (optional) leaves a path out of the proof: the installer passes DIST_SKIP so the copy and the hashes name the same files.
export function folderHashes(dir, skip) {
  const out = Object.create(null); // a file named __proto__ must get its own key (56t1: T-55t1-6)
  const fail = () => { throw new Error('refused'); };
  const walk = (abs, rel) => {
    const entries = fs.readdirSync(abs);
    if (entries.length === 0 && rel !== '') fail();
    for (const name of entries) {
      const child = path.join(abs, name);
      if (skip && skip(child)) continue;
      const key = rel === '' ? name : `${rel}/${name}`;
      const st = fs.lstatSync(child, { bigint: true });
      if (st.isSymbolicLink()) fail();
      // STATED LIMIT (29ob F-1): a sub-folder that passes the lstat above and is swapped for a junction or directory link before walk() reads it is walked through, and the files
      // outside are hashed into the proof. Node's fs offers no handle-relative walk on any platform (29np), so this stays; only a writer of the skill folder can race it.
      if (st.isDirectory()) { walk(child, key); continue; }
      if (!st.isFile()) fail();
      // 29ob (T-29nw-2): the check (the lstat above) and the open are in this one function, and the opened handle is compared with that lstat on dev AND ino (bigint): a
      // child swapped for another file in between makes the folder unprovable, as a link does. An ino of 0 on either side (a filesystem that reports none) skips the compare.
      // O_NONBLOCK where the platform has it (the openChecked form, config-bound.mjs): a FIFO swapped in after the lstat opens at once and the fstat below refuses it,
      // instead of the open waiting for a writer, forever.
      const fd = fs.openSync(child, fs.constants.O_RDONLY | (fs.constants.O_NONBLOCK ?? 0));
      let bytes;
      try {
        const hs = fs.fstatSync(fd, { bigint: true });
        if (!hs.isFile()) fail();
        if (st.ino !== 0n && hs.ino !== 0n && (hs.dev !== st.dev || hs.ino !== st.ino)) fail();
        if (hs.size > MAX_FILE_BYTES) fail();
        bytes = fs.readFileSync(fd);
      } finally { fs.closeSync(fd); }
      out[key] = createHash('sha256').update(bytes).digest('hex');
    }
  };
  try { walk(dir, ''); return { ...out }; } catch { return null; }
}

// Two hash maps name exactly the same files with exactly the same hashes.
export function sameHashes(a, b) {
  if (!a || !b) return false;
  const ka = Object.keys(a).sort();
  const kb = Object.keys(b).sort();
  return ka.length === kb.length && ka.every((k, i) => k === kb[i] && a[k] === b[k]);
}
