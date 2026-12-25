// A PreToolUse hook on Bash (`.claude/settings.json`) that refuses a command that could delete the shared `.scratch` folder. On 25 December
// 2026 a session cleared one scratch file with `git clean -f -X -- .scratch/probe1476.mjs`: `.scratch` is ignored as a whole, so git took the
// pathspec as the ignored folder and removed it, with every session's lists, looks tables and drafts, and every worktree's link to it broke.
// There was no backup. So `git clean` with -x or -X (which reach ignored files) is refused everywhere, as is any `git clean` or `rm -r` that
// names `.scratch` itself. A file you made is deleted by its own exact path with a plain `rm`. Exit 2 refuses and shows stderr.

import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const MESSAGE =
  'Refused: this could delete the shared .scratch folder, which every session and worktree uses and which has no backup. ' +
  'Never run git clean with -x or -X, and never git clean or rm -r on .scratch itself. Delete a file you made by its exact path: rm <path/to/file>.';

/** The command with quoted strings and heredoc bodies blanked out, so only what the shell would run is left. */
function unquoted(command) {
  return command
    .replace(/(<<-?\s*(['"]?)(\w+)\2[^\n]*\n)[\s\S]*?\n\s*\3\s*(?=\n|$)/g, '$1')
    .replace(/'[^']*'|"(?:[^"\\]|\\.)*"/g, (m) => m[0] + m[0]);
}

/** Each simple command in a line, split on ; & | ( ) { } ` and newlines. */
const pieces = (command) => unquoted(command).split(/[;&|(){}`\n]+/).map((s) => s.trim()).filter(Boolean);

/** Whether one simple command is a `git clean` (with or without -C <dir> and other options before it). */
const isGitClean = (s) => /(?:^|\s|\/)git\s+(?:-C\s+\S+\s+|-c\s+\S+\s+|--\S+\s+)*clean\b/.test(s);

/** The `.scratch` folder itself as a word: `.scratch`, `.scratch/`, or a path ending in it. */
const namesScratchFolder = (s) => /(?:^|\s)(?:\S*\/)?\.scratch\/?(?=\s|$)/.test(s);

/** Whether a shell command could wipe `.scratch`. */
export function wipesScratch(command = '') {
  return pieces(command).some((s) => {
    if (isGitClean(s)) {
      const flags = (s.split(/\bclean\b/)[1] ?? '').split(/\s+/).filter((w) => /^-[A-Za-z]+$/.test(w)).join('');
      return /[xX]/.test(flags) || /\.scratch\b/.test(s);
    }
    if (/(?:^|\s|\/)rm\s/.test(s)) {
      const flags = s.split(/\s+/).filter((w) => /^-[A-Za-z]+$/.test(w) || w === '--recursive').join('');
      return /[rR]|--recursive/.test(flags) && namesScratchFolder(s);
    }
    return false;
  });
}

/** The hook's answer for one tool call: { refuse: true, message } or { refuse: false }. */
export function check(input) {
  const command = input?.tool_input?.command;
  if (input?.tool_name !== 'Bash' || typeof command !== 'string') return { refuse: false };
  return wipesScratch(command) ? { refuse: true, message: MESSAGE } : { refuse: false };
}

function main() {
  let input;
  try {
    input = JSON.parse(readFileSync(0, 'utf8'));
  } catch {
    process.exit(0);
  }
  const result = check(input);
  if (result.refuse) {
    process.stderr.write(`${result.message}\n`);
    process.exit(2);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
