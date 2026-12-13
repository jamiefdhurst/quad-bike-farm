// Files a new issue from a draft, but only once the draft passes `tools/issueLint.mjs` (#1848). The lint used to be a step in `/idea` alone, so
// issues filed by `/test`, `/todo`, `/tidy` or `/perf` with a bare `gh issue create` skipped it: on 13 December 2026, 62 of 386 open issues failed.
// One way to file, with a hook (`tools/hooks/noBareIssueCreate.mjs`) refusing the other, makes the lint hold on every path.
//
//   node tools/fileIssue.mjs <draft>
//
// The draft is what `issueLint.mjs --file` reads: `Title:`, `Labels:` (comma separated) and `Milestone:` lines at its top, then the body.
// A failure prints the lint's lines, exits 1 and creates nothing; a pass creates the issue once and prints its number and link.

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { consoleLines, consoleVerdicts, ghLookup, lint, readDraft } from './issueLint.mjs';

const gh = (args, input) => execFileSync('gh', args, { encoding: 'utf8', input, maxBuffer: 16 * 1024 * 1024 });

/** The `gh issue create` arguments for a draft read by `readDraft`; the body goes on stdin. */
export function createArgs(draft) {
  const args = ['issue', 'create', '--title', draft.title, '--body-file', '-'];
  for (const l of draft.labels) args.push('--label', l.name ?? l);
  if (draft.milestone) args.push('--milestone', draft.milestone);
  return args;
}

/**
 * Lints a draft's text and files it if it passes: { ok: false, problems: [text] } or { ok: true, number, url }.
 * `run(args, input)` runs gh; `verdict` and `lookup` are the lint's console and hands-off checks.
 */
export function fileIssue(text, { run = gh, verdict, lookup } = {}) {
  const draft = readDraft(text);
  const problems = [];
  if (!draft.title) problems.push('no Title: line at the top of the draft');
  if (!draft.labels.length) problems.push('no Labels: line at the top of the draft: every issue has a type label and its area');
  problems.push(...lint(draft, { verdict, lookup }).map((f) => f.text));
  if (problems.length) return { ok: false, problems };
  const out = run(createArgs(draft), draft.body).trim();
  const url = /https:\S+\/issues\/\d+/.exec(out)?.[0];
  return { ok: true, number: url ? Number(url.split('/').pop()) : undefined, url: url ?? out };
}

function main(args) {
  if (!args[0]) {
    console.error('usage: node tools/fileIssue.mjs <draft>');
    process.exit(2);
  }
  const text = readFileSync(args[0], 'utf8');
  const verdict = consoleVerdicts(consoleLines(readDraft(text).body));
  const result = fileIssue(text, { verdict, lookup: ghLookup() });
  if (!result.ok) {
    for (const p of result.problems) console.log(`draft: ${p}`);
    console.log('Not filed: fix the draft and run this again.');
    process.exit(1);
  }
  console.log(result.number ? `Filed #${result.number}: ${result.url}` : `Filed, but gh gave no link: ${result.url}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2));
