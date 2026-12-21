// quotePath(text): the path inside plain double quotes, or null. A printed command is offered for pasting only when every character is one that cmd.exe, PowerShell and sh
// all read as a name inside double quotes: ASCII letters, digits, space and _ - . : / \, and a backslash is never doubled and never last (sh reads \\ as one, and a trailing \
// ends the quote). Any other path gets no command, so no character of it is ever left for a shell to read as more than a name (t613).
export function quotePath(text) {
  if (typeof text !== 'string' || !/^[A-Za-z0-9 _.:/\\-]+$/.test(text) || text.includes('\\\\') || text.endsWith('\\')) return null;
  return `"${text}"`;
}
