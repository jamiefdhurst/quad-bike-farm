// A PreToolUse hook on Bash (`.claude/settings.json`) that refuses a command running `gh issue create`, so every issue is filed through
// `tools/fileIssue.mjs`, which lints the draft first (#1848). Only a command that runs it is refused: the words inside quotes, a grep for
// them or a mention in a commit message go through. Claude Code passes the tool call as JSON on stdin; exit 2 refuses it and shows stderr.

import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const MESSAGE =
  'Refused: issues are filed through `node tools/fileIssue.mjs <draft>`, which lints the draft before it creates the issue (#1848). ' +
  'Write the draft with Title:, Labels: and Milestone: lines at its top, then the body, and run that instead of gh issue create.';

/** The command with quoted strings and heredoc bodies blanked out, so only what the shell would run is left. */
function unquoted(command) {
  return command
    .replace(/(<<-?\s*(['"]?)(\w+)\2[^\n]*\n)[\s\S]*?\n\s*\3\s*(?=\n|$)/g, '$1') // the body only: the opening line still runs
    .replace(/'[^']*'|"(?:[^"\\]|\\.)*"/g, (m) => m[0] + m[0]); // one pass, so whichever quote opens first wins
}

/** Whether a shell command runs `gh issue create`: at the start of a command (after ; & | ( { ` or a newline, or a word such as then or xargs), maybe with env or a path. */
export function runsIssueCreate(command = '') {
  return /(?:^|[;&|({`\n]|\$\(|\b(?:then|do|else|env|command|time|xargs|sudo)\s)\s*(?:(?:env|command|time|xargs|sudo)\s+)*(?:\w+=\S*\s+)*(?:\S*\/)?gh\s+(?:-\S+\s+(?:\S+\s+)?)*issue\s+(?:create|new)\b/.test(unquoted(command));
}

/** The hook's answer for one tool call: { refuse: true, message } or { refuse: false }. */
export function check(input) {
  const command = input?.tool_input?.command;
  if (input?.tool_name !== 'Bash' || typeof command !== 'string') return { refuse: false };
  return runsIssueCreate(command) ? { refuse: true, message: MESSAGE } : { refuse: false };
}

function main() {
  let input;
  try {
    input = JSON.parse(readFileSync(0, 'utf8'));
  } catch {
    process.exit(0); // not a tool call we can read: let it through rather than block every command
  }
  const result = check(input);
  if (result.refuse) {
    process.stderr.write(`${result.message}\n`);
    process.exit(2);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
