// What this clone prints or writes down as a command starts one of its scripts by a full path (or a <clone> placeholder), so it starts that file from any
// folder. The set read here: every file of plugin/ and its sources, the templates the installer copies, the README and
// every script it names, what those load or name in pieces, and the two build scripts. Zero-dep: node:test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { sandboxEnv } from './test-env.mjs';
import { nodeScript, runScript } from './shell-quote.mjs';

const ROOM = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SOURCES = ['plugin', 'skills', 'hooks', 'commands', 'platform-configs'];

// The places that stay: each by file and exact line, with why. `seen` is false for a sentence that the reader below does not take for a command.
const SENTENCE = 'Run these from the top folder of your own clone of CoalTipple.';
const STAYS = [
  { file: 'README.md', text: 'node scripts/verify.mjs   # validates config, schemas, plugin files', seen: true, why: `under "${SENTENCE}"` },
  { file: 'README.md', text: 'node scripts/test.mjs     # runs zero-dependency unit tests', seen: true, why: `under "${SENTENCE}"` },
  { file: 'scripts/lib/wave-run.mjs', text: 'Example: node scripts/lib/wave-run.mjs --heap-mb 2048 --file-timeout-ms 240000 --deadline-ms 600000 -- scripts/a.test.mjs scripts/b.test.mjs', seen: true, why: 'usage text of a shared runner, copied byte for byte' },
  { file: 'scripts/lib/machine-reading.mjs', text: 'The defaults are ours, not a measurement of your machine. Example: node machine-reading.mjs --cpu-max 70', seen: true, why: 'usage text of a shared reader, copied byte for byte' },
  { file: 'platform-configs/.coaltipple.json', text: '// Every key is validated against scripts/lib/config-schema.mjs. verify.mjs fails loud on this SHIPPED template', seen: false, why: 'a sentence, no command' },
];

const readOrNull = (file) => { try { return fs.readFileSync(file, 'utf8'); } catch (e) { if (e.code === 'ENOENT' || e.code === 'EISDIR' || e.code === 'ENOTDIR') return null; throw e; } };
const walk = (root, dir) => fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(root, `${dir}/${e.name}`) : [`${dir}/${e.name}`]));

// The string and template literals of a JS file, each with the line it starts on; comments and regular expressions are passed over.
function literals(s) {
  const out = [];
  let i = 0;
  let line = 1;
  let last = '';
  const lines = (a, b) => { for (let k = a; k < b; k++) if (s[k] === '\n') line++; };
  while (i < s.length) {
    const c = s[i];
    if (c === '/' && s[i + 1] === '/') { const j = s.indexOf('\n', i); i = j < 0 ? s.length : j; continue; }
    if (c === '/' && s[i + 1] === '*') { const j = s.indexOf('*/', i + 2); const end = j < 0 ? s.length : j + 2; lines(i, end); i = end; continue; }
    if (c === '/' && (last === '' || '=(,:;!&|?{}[+>~'.includes(last) || /\b(?:return|typeof|case) ?$/.test(s.slice(Math.max(0, i - 8), i)))) {
      let j = i + 1;
      for (let cls = false; j < s.length && s[j] !== '\n'; j++) {
        if (s[j] === '\\') j++;
        else if (s[j] === '[') cls = true;
        else if (s[j] === ']') cls = false;
        else if (s[j] === '/' && !cls) break;
      }
      i = j + 1;
      last = 'x';
      continue;
    }
    if (c === "'" || c === '"' || c === '`') {
      let j = i + 1;
      for (let depth = 0; j < s.length; j++) {
        if (s[j] === '\\') { j++; continue; }
        if (c === '`' && s[j] === '$' && s[j + 1] === '{') { depth++; j++; continue; }
        if (depth && s[j] === '}') { depth--; continue; }
        if (!depth && s[j] === c) break;
      }
      out.push([line, s.slice(i + 1, j)]);
      lines(i, j);
      i = j + 1;
      last = 'x';
      continue;
    }
    if (c === '\n') line++;
    if (!/\s/.test(c)) last = c;
    i++;
  }
  return out;
}

// The files of the set, relative to root with forward slashes.
function theSet(root) {
  const set = new Set();
  const add = (f) => {
    if (set.has(f) || /\.test\./.test(f) || readOrNull(path.join(root, f)) === null) return false;
    set.add(f);
    return true;
  };
  for (const dir of SOURCES) walk(root, dir).forEach(add);
  add('README.md');
  for (const word of readOrNull(path.join(root, 'README.md')).split(/[^\w./-]+/)) {
    const at = word.indexOf('scripts/');
    if (at !== -1 && /\.(?:mjs|cjs|js)$/.test(word)) add(word.slice(at));
  }
  add('scripts/build-dist.mjs');
  add('scripts/build-plugin.mjs');
  for (const f of set) { // a Set grows under its own iteration, so what a new file loads is read too
    if (!/\.(?:mjs|cjs|js)$/.test(f)) continue;
    for (const [, text] of literals(readOrNull(path.join(root, f)))) {
      if (text.startsWith('./') || text.startsWith('../')) add(path.posix.join(path.posix.dirname(f), text));
      else if (/^[\w-]+\.(?:mjs|cjs)$/.test(text) && f.startsWith('scripts/')) { add(`scripts/${text}`); add(`scripts/lib/${text}`); }
    }
  }
  return [...set].sort();
}

const STARTERS = new Set(['node', 'nodejs', 'npx', 'bun', 'deno', 'bash', 'sh', 'zsh', 'pwsh', 'powershell', 'python', 'python3', 'py', 'cmd', 'source', 'start', 'call', '.', '&']);
const SCRIPT_END = /\.(?:mjs|cjs|js|ts|ps1|psm1|sh|bash|cmd|bat|py|rb|pl|exe)$/i;
const ANCHORED = ['/', '\\', '~', '<', '$HOME', '${CLAUDE_PLUGIN_ROOT}', '${nodeScript', '${runScript'];
const anchored = (word) => /^[A-Za-z]:/.test(word) || ANCHORED.some((a) => word.startsWith(a));
// A word without the quotes, brackets and punctuation that stand around it. A leading dot stays: it is part of a relative path.
function bare(word) {
  let a = 0;
  let b = word.length;
  while (a < b) {
    if ('"\'`([{*'.includes(word[a])) a++;
    else if (word[a] === '\\' && '"\'`'.includes(word[a + 1])) a += 2;
    else break;
  }
  while (b > a && '"\'`)]},;:.|*\\'.includes(word[b - 1])) b--;
  return word.slice(a, b);
}

// True when this line of text starts a script by a relative path: an interpreter followed by one, a ./ or ../ script path, or an npm run.
function startsRelative(text) {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 1 && /^["'`]?\.{1,2}\//.test(words[0])) return false; // a module specifier on its own starts nothing: the loader reads it against its file
  return words.some((word, i) => {
    const w = bare(word);
    if (/^\.{1,2}[\\/]/.test(w) && SCRIPT_END.test(w)) return true;
    const starter = word === '.' || word === '&' ? word : w.toLowerCase().replace(/\.exe$/, '');
    if (starter === 'npm') return ['run', 'test', 'start'].includes(bare(words[i + 1] ?? ''));
    if (!STARTERS.has(starter)) return false;
    let j = i + 1;
    while (j < words.length && (words[j].startsWith('-') || words[j] === '/c' || (starter === 'deno' && words[j] === 'run'))) j++;
    const target = bare(words[j] ?? '');
    return SCRIPT_END.test(target) && !anchored(target);
  });
}

// Every line of the set that starts a script by a relative path, as { file, line, text }.
function relativeStarts(root) {
  return theSet(root).flatMap((file) => {
    if (!/\.(?:mjs|cjs|js|md|json|yml|yaml|svg|txt)$/i.test(file)) return [];
    const content = readOrNull(path.join(root, file));
    const units = /\.(?:mjs|cjs|js)$/.test(file) ? literals(content) : [[1, content]];
    return units.flatMap(([first, unit]) => unit.split('\n').map((t, k) => ({ file, line: first + k, text: t.trim() })).filter((p) => startsRelative(p.text)));
  });
}

const stays = (p) => STAYS.some((s) => s.file === p.file && s.text === p.text);
const show = (places) => places.map((p) => `${p.file}:${p.line}: ${p.text}`).join('\n');

test('no script, hook or skill text starts a script by a relative path, but for the listed places', () => {
  const set = theSet(ROOM);
  for (const f of ['scripts/verify.mjs', 'scripts/build-dist.mjs', 'scripts/build-plugin.mjs', 'scripts/configure.mjs', 'scripts/install.mjs', 'scripts/lib/shell-quote.mjs', 'plugin/hooks/coaltipple-conductor.js', 'hooks/coaltipple-conductor.js', 'skills/coaltipple/SKILL.md']) {
    assert.ok(set.includes(f), `${f} is read`);
  }
  assert.equal(show(relativeStarts(ROOM).filter((p) => !stays(p))), '');
});

test('each listed place is still where the list says, and the README commands still stand under their sentence', () => {
  const seen = relativeStarts(ROOM);
  for (const s of STAYS) {
    assert.ok(readOrNull(path.join(ROOM, s.file)).split('\n').some((l) => l.trim() === s.text), `${s.file}: ${s.text}`);
    assert.equal(seen.some((p) => p.file === s.file && p.text === s.text), s.seen, `${s.file}: ${s.text} (${s.why})`);
  }
  const readme = readOrNull(path.join(ROOM, 'README.md')).split('\n').map((l) => l.trim());
  const at = readme.indexOf(SENTENCE);
  assert.notEqual(at, -1, 'the sentence is in the README');
  const open = readme.indexOf('```bash', at);
  assert.ok(readme.slice(at + 1, open).every((l) => l === ''), 'the block follows the sentence');
  const block = readme.slice(open + 1, readme.indexOf('```', open + 1));
  assert.deepEqual(STAYS.filter((s) => s.file === 'README.md').map((s) => s.text), block);
});

function tempDir(t) {
  const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ct-65w1-ps-')));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));
  return dir;
}
const SKIPPED_TOPS = new Set(['.git', '.claude', 'scratchpad', 'node_modules']);
function copyRoom(dir) {
  const copy = path.join(dir, 'clone');
  fs.mkdirSync(copy);
  for (const name of fs.readdirSync(ROOM)) if (!SKIPPED_TOPS.has(name)) fs.cpSync(path.join(ROOM, name), path.join(copy, name), { recursive: true });
  return copy;
}

const PLANTS = {
  'a script': ['scripts/configure.mjs', "console.log('run node scripts/configure.mjs --help');"],
  'the hook': ['hooks/coaltipple-conductor.js', "const planted = `node ../scripts/install.mjs`;"],
  'a skill text': ['skills/coaltipple/SKILL.md', 'Run `./scripts/grade-task.mjs` for the grade.'],
};
for (const [what, [file, line]] of Object.entries(PLANTS)) {
  test(`one relative start written into ${what} is reported with its file, line and text`, (t) => {
    const copy = copyRoom(tempDir(t));
    fs.appendFileSync(path.join(copy, file), `\n${line}\n`);
    const found = relativeStarts(copy).filter((p) => !stays(p));
    assert.equal(found.length, 1, show(found));
    assert.equal(found[0].file, file);
    assert.ok(found[0].line > 1 && line.includes(found[0].text), show(found));
  });
}

test("a gate's and the dist check's rebuild lines name their own clone's script by a full path, run from any folder", (t) => {
  const dir = tempDir(t);
  const copy = copyRoom(dir);
  const elsewhere = path.join(dir, 'elsewhere');
  fs.mkdirSync(elsewhere);
  // the generated text of the copy drifts in the hook's word list, in the settings template and in the dist
  for (const [file, mark] of [['hooks/coaltipple-conductor.js', '// </coaltipple-shared: hot-keywords>'], ['platform-configs/.coaltipple.json', '// </coaltipple-shared: keywords>']]) {
    const full = path.join(copy, file);
    const text = fs.readFileSync(full, 'utf8');
    assert.ok(text.includes(mark), `${file} holds ${mark}`);
    fs.writeFileSync(full, text.replace(mark, `// drifted\n${mark}`));
  }
  const env = sandboxEnv(dir);
  for (const k of Object.keys(env)) if (/^GIT_/i.test(k)) delete env[k];
  const run = (script, args) => spawnSync(process.execPath, [path.join(copy, 'scripts', script), ...args], { cwd: elsewhere, env, encoding: 'utf8', timeout: 300000 });
  const scripts = path.join(copy, 'scripts');
  const gate = run('verify.mjs', []);
  const lines = `${gate.stdout}`.split('\n').filter((l) => l.includes('DRIFTED from keywords.mjs'));
  assert.equal(lines.length, 2, `${gate.stdout}${gate.stderr}`);
  for (const l of lines) assert.ok(l.includes(runScript('build-plugin.mjs', scripts)), l);
  const check = run('build-dist.mjs', ['--check']);
  assert.ok(check.stderr.includes(`-> run: ${runScript('build-dist.mjs', scripts)}`), `${check.stdout}${check.stderr}`);
  const words = runScript('build-plugin.mjs', scripts);
  if (words.startsWith('node ')) assert.equal(words, `node "${path.join(scripts, 'build-plugin.mjs')}"`);
});

test('where no command is printed, the words name what to run it with', () => {
  const dir = path.join(os.tmpdir(), "a'b");
  assert.equal(runScript('build-plugin.mjs', dir), `${nodeScript('build-plugin.mjs', dir)} Node`);
});
