// PHYSICAL form of a path that may not exist yet (install has not created <dest>/coaltipple):
// realpath the deepest EXISTING ancestor, then reattach the missing tail. path.resolve
// collapses any `..` lexically first; the existing part resolves through every symlink — so a
// symlinked tmpdir/home/repo (and a `..`-carrying derivation) surfaces at its REAL location for
// the containment compare. null = nothing on the path resolves -> caller fails closed (refuse).
// Series idiom (CoalWash class-b.mjs physicalForCreate). Lives in lib/ (30a) so its walk-up can be tested directly; install.mjs is a CLI entry.
import fs from 'node:fs';
import path from 'node:path';

export function physicalForCreate(p) {
  let cur = path.resolve(p);
  const tail = []; // ponytail: local, never escapes
  for (;;) {
    try {
      // .native, not the plain form: the plain one keeps a Windows 8.3 alias as typed, so two spellings of one folder would compare unequal (runtime.md section 4)
      const phys = fs.realpathSync.native(cur);
      return tail.length ? path.join(phys, ...tail.reverse()) : phys;
    } catch (e) {
      // Only a MISSING path (ENOENT) or one below a file (ENOTDIR) walks up to the deepest existing ancestor; any other error (EACCES, ELOOP, ENAMETOOLONG ...)
      // means this path cannot be told, and the caller's guard must refuse: fail closed, never the parent that happened to resolve.
      if (e.code !== 'ENOENT' && e.code !== 'ENOTDIR') return null;
    }
    const parent = path.dirname(cur);
    if (parent === cur) return null;
    tail.push(path.basename(cur));
    cur = parent;
  }
}
