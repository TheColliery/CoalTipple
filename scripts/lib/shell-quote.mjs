import path from 'node:path';
import { fileURLToPath } from 'node:url';

// quotePath(text): the path inside plain double quotes, or null. A printed command is offered for pasting only when every character is one that cmd.exe, PowerShell and sh
// all read as a name inside double quotes: ASCII letters, digits, space and _ - . : / \, and a backslash is never doubled and never last (sh reads \\ as one, and a trailing \
// ends the quote). Any other path gets no command, so no character of it is ever left for a shell to read as more than a name (t613).
export function quotePath(text) {
  if (typeof text !== 'string' || !/^[A-Za-z0-9 _.:/\\-]+$/.test(text) || text.includes('\\\\') || text.endsWith('\\')) return null;
  return `"${text}"`;
}

// The words that run one of this clone's scripts, by its full path, so they start that file from any folder. A path quotePath refuses gets no command, only words
// that hold nothing a shell reads as more than a name (t613).
export function nodeScript(name, dir = fileURLToPath(new URL('..', import.meta.url))) {
  const quoted = quotePath(path.join(dir, name));
  return quoted === null ? `the script ${name} in the scripts folder of your CoalTipple clone, with` : `node ${quoted}`;
}

// The same words where a sentence ends at the command: the words form ends in "with", so it is told what with.
export function runScript(name, dir) {
  const words = nodeScript(name, dir);
  return words.startsWith('node ') ? words : `${words} Node`;
}
