// shellQuote(text, platform): one argument quoted for the shell the user pastes it into, so a $ or a backtick in a path is a name and never an expansion (T-62t3-2).
// POSIX: single quotes, a quote written '\''. Windows: double quotes work in cmd and PowerShell; where the text holds a $, a backtick, a % or a "
// they would expand or end the string, so the PowerShell single-quote form is used (a quote doubled); cmd has no way to quote those characters.
export function shellQuote(text, platform = process.platform) {
  const s = String(text);
  if (platform !== 'win32') return `'${s.replaceAll("'", "'\\''")}'`;
  return /[$`%"]/.test(s) ? `'${s.replaceAll("'", "''")}'` : `"${s}"`;
}
