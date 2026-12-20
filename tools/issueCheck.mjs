// Holds a session to the whole of an issue (#736). A summary at the end shows what was done, not what wasn't, and "Closes #n" costs nothing, so issues
// were closing with parts undone. This lists every line of the issue, makes each one ticked with evidence or left with a reason, and fails a PR
// that would close an issue with any line missing, unticked or unproven.
//
//   node tools/issueCheck.mjs start <n>   writes .scratch/issue-check-<n>.md: every line of the issue, unticked (run again, it keeps your ticks)
//   node tools/issueCheck.mjs plan <n>    checks every line has a `plan:` note (where it goes, what will prove it) and posts the list, 0 done (#775)
//   node tools/issueCheck.mjs post <n>    checks that file against the issue and posts it as one comment there; prints "Closes #n" or "Part of #n"
//   node tools/issueCheck.mjs pr <pr>     the CI check (test.yml): fails if the PR would close an issue whose comment doesn't pass
//
// A plan is the first line under a line of the list, `→ plan: ...`; evidence for a tick is read only from the lines after it, so naming a file in the
// plan doesn't count as the line done (#775).
//
// A line is `- [x]` done, with evidence under it; `- [ ]` not done, with why; or `- [~]` done another way, with what was done instead and why (#745). A
// `[~]` line can't close the issue until its note starts "Jamie agreed:" with his words, so a changed line reaches him before the merge, not after.

// Posting doesn't take a tick's word for it (#2011): it runs each command a ticked line names, counts what an `Every:` line says is gone, refuses what
// fails, and says on the comment how many ticks nothing but the session stands behind. `pr` counts again in the files it would merge. The checks are
// in tools/proof/, and what they may run is in proof.config.json.

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadConfig } from './proof/config.mjs';
import { parseList, requirements as readRequirements, tidy } from './proof/markdown.mjs';
import { checkTicks, leftToClose } from './proof/ticks.mjs';

export { parseList };

export const MARK = '<!-- issue-check -->';

/** On a list whose ticks `post` ran and counted. `plan` posts the same list without it, and one without it closes nothing (#2011). */
export const PROVED = '<!-- proved -->';

// Evidence names something that can be looked at: a file, an issue or PR, or anything in backticks (a test's name, a command).
const EVIDENCE = /^context:\s*\S|[\w./-]+\.(js|mjs|ts|md|sh|ya?ml|json|html|svg|glsl|py)\b|#\d+|`[^`]+`/i;

const PLAN = /^plan:\s*\S/i;

const AGREED = /^jamie agreed:\s*\S/i;

const ROOT = resolve(import.meta.dirname, '..');
const CONFIG = loadConfig(ROOT); // which headings aren't work, what may be run, where the code is

/** The lines of an issue a session has to answer for: its bullets, or its lines of prose if it has none, or its title if it is empty. */
export const requirements = (body, title) => readRequirements(body, title, CONFIG);

/** The list as text, each line with its note under it (a plan on its own line, then what came after it). */
export function writeList(entries) {
  const note = (e) => (e.plan === undefined ? e.note : `${e.plan}${e.proof ? `\n  ${e.proof}` : ''}`);
  return `${entries.map((e) => `- [${e.differently ? '~' : e.ticked ? 'x' : ' '}] ${e.text}\n  → ${note(e)}`).join('\n')}\n`;
}

/** The issue's lines as a list, keeping what is already written for any that are still there, and any lines the session added. */
export function refresh(required, entries = []) {
  const has = new Map(entries.map((e) => [e.text, e]));
  const fresh = required.map((text) => has.get(text) ?? { ticked: false, text, note: '' });
  return [...fresh, ...entries.filter((e) => !required.includes(e.text))];
}

/**
 * Whether a list answers the issue: `missing` lines of the issue it dropped, `unproven` ticked lines with no evidence, `noReason` unticked lines with no
 * reason, `undone` unticked lines, `unagreed` lines done another way that Jamie hasn't agreed. `valid` means it can be posted; `complete` means the PR can
 * say "Closes".
 */
export function judge(required, entries) {
  const texts = new Set(entries.map((e) => e.text));
  const missing = required.filter((r) => !texts.has(r));
  const unproven = entries.filter((e) => e.ticked && !EVIDENCE.test(e.plan === undefined ? e.note : e.proof)).map((e) => e.text);
  const noReason = entries.filter((e) => !e.ticked && !tidy(e.note)).map((e) => e.text);
  const undone = entries.filter((e) => !e.ticked && !e.differently).map((e) => e.text);
  const unagreed = entries.filter((e) => e.differently && !AGREED.test(e.note)).map((e) => e.text);
  const valid = !missing.length && !unproven.length && !noReason.length;
  return { missing, unproven, noReason, undone, unagreed, valid, complete: valid && !undone.length && !unagreed.length };
}

/** The lines of a list with no `plan:` note, or a plan with nothing after the word (#775). */
export function unplanned(entries) {
  return entries.filter((e) => !PLAN.test(e.plan ?? e.note)).map((e) => e.text);
}

/** What is wrong with a list, one line each, for a session to act on. */
export function problems({ missing, unproven, noReason }) {
  return [
    ...missing.map((t) => `not on the list: ${t}`),
    ...unproven.map((t) => `ticked with nothing to show for it (name a file, a test in backticks or a command, or start "context:" if there is nothing to do): ${t}`),
    ...noReason.map((t) => `not ticked and no reason given: ${t}`),
  ];
}

/** How many ticks a command or a count stands behind, how many wait on a check run elsewhere, and how many are the session's word. */
export function standing(shown) {
  const all = [...shown.values()];
  const here = all.filter((p) => p.some((l) => /^(ran|counted):/.test(l))).length;
  const word = all.filter((p) => !p.length).length;
  return ` ${here} shown by a command or a count run as this was posted, ${all.length - here - word} left to a check run elsewhere, ${word} on the session's word.`;
}

/** The comment on the issue: how many lines are done and what stands behind them, then the list with what each command gave. */
export function commentBody(given, shown) {
  const entries = shown ? given.map((e) => {
    const proof = shown.get(e) ?? [];
    return { ...e, note: tidy([e.note, ...proof].join(' ')), ...(e.plan === undefined ? {} : { proof: tidy([e.proof, ...proof].join(' ')) }) };
  }) : given;
  const done = entries.filter((e) => e.ticked).length;
  const other = entries.filter((e) => e.differently);
  const agreed = other.filter((e) => AGREED.test(e.note)).length;
  const differently = other.length ? ` ${other.length} done differently: ${agreed} agreed by Jamie, ${other.length - agreed} waiting for him.` : '';
  return `${MARK}\n${shown ? `${PROVED}\n` : ''}**Checked against the issue:** ${done} of ${entries.length} lines done.${shown ? standing(shown) : ''}${differently}\n\n${writeList(entries)}`;
}

const MAY_WRITE = ['OWNER', 'MEMBER', 'COLLABORATOR'];

/** The latest list posted on an issue, from `gh issue view --json comments`, by somebody who may write to the project: anyone can comment. */
export function postedComment(comments = []) {
  return [...comments].reverse().find((c) => c.body?.includes(MARK) && (c.authorAssociation === undefined || MAY_WRITE.includes(c.authorAssociation))) ?? null;
}

/** The issues a pull request's commits would close by their own messages, which GitHub doesn't list with the ones its body closes. */
export function closedByCommits(commits = []) {
  const said = commits.map((c) => `${c.messageHeadline ?? ''}\n${c.messageBody ?? ''}`).join('\n');
  return [...new Set([...said.matchAll(/\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?):?\s+#(\d+)/gi)].map((m) => Number(m[1])))];
}

/**
 * Whether a PR can close this issue ({ number, title, body, labels, comments }, as `gh issue view --json` gives them): { ok, say }. `left(body)` counts
 * what its `Every:` lines still find, whatever the list says.
 */
export function canClose(issue, left = () => []) {
  const { number } = issue;
  if (issue.labels?.some((l) => l.name === '🧪 testing')) return { ok: true, say: `#${number}: a testing issue, ticked in /test` };
  const again = `Run \`node tools/issueCheck.mjs start ${number}\`, answer every line, \`node tools/issueCheck.mjs post ${number}\`, then re-run this check (\`gh run rerun <run id> --failed\`).`;
  const still = left(issue.body);
  if (still.length) return { ok: false, say: `#${number}: this PR would close it with some of what it counts still there:\n${still.map((l) => `  - ${l}`).join('\n')}\nFinish them, or say "Part of" rather than "Closes".` };
  const posted = postedComment(issue.comments);
  if (!posted) return { ok: false, say: `#${number}: this PR would close it, but no one has checked it line by line. ${again}` };
  if (!posted.body.includes(PROVED)) return { ok: false, say: `#${number}: its list was posted without its commands being run or its counts taken. ${again}` };
  const verdict = judge(requirements(issue.body, issue.title), parseList(posted.body));
  if (verdict.complete) return { ok: true, say: `#${number}: every line done` };
  const list = [
    ...problems(verdict),
    ...verdict.undone.filter((t) => !verdict.noReason.includes(t)).map((t) => `not done: ${t}`),
    ...verdict.unagreed.filter((t) => !verdict.noReason.includes(t)).map((t) => `done another way, and Jamie hasn't agreed: ${t}`),
  ];
  const partly = verdict.undone.length || verdict.unagreed.length ? ' If those lines can\'t be settled in this PR, it says "Part of" rather than "Closes", and the issue stays open. On a yes from Jamie, start a `[~]` line\'s note "Jamie agreed:" with his words.' : '';
  return { ok: false, say: `#${number}: this PR would close it with lines unanswered:\n${list.map((l) => `  - ${l}`).join('\n')}\n${again}${partly}` };
}

/**
 * The issue check on a PR (a step of the Test workflow's Changes job): every issue it would close ({ number, title, body, labels, comments }), each with what it says. One PR can close several (a
 * `/todo batch`, #1180), and it fails if any one of them has a line unanswered, naming that one.
 */
export function prVerdict(issues, left) {
  if (!issues.length) return { ok: true, says: ['This PR closes no issue.'] };
  const results = issues.map((i) => canClose(i, left));
  return { ok: results.every((r) => r.ok), says: results.map((r) => r.say) };
}

const gh = (...args) => execFileSync('gh', args, { encoding: 'utf8' });
const readIssue = (n) => ({ number: Number(n), ...JSON.parse(gh('issue', 'view', String(n), '--json', 'title,body,labels,comments')) });
const listFile = (n) => resolve('.scratch', `issue-check-${n}.md`);

function start(n) {
  const issue = readIssue(n);
  const file = listFile(n);
  const had = existsSync(file) ? parseList(readFileSync(file, 'utf8')) : [];
  const entries = refresh(requirements(issue.body, issue.title), had);
  mkdirSync(resolve('.scratch'), { recursive: true });
  writeFileSync(file, writeList(entries));
  console.log(`${entries.length} lines to answer in ${file}\nTick each with where it is (a file, a test in backticks, a command), leave it with why it can't be done, or mark it [~] with what you did instead and ask Jamie.`);
}

/** The issue and its list from the file, or exit saying what to run. */
function load(n) {
  const issue = readIssue(n);
  const file = listFile(n);
  if (!existsSync(file)) {
    console.error(`no list at ${file}: run node tools/issueCheck.mjs start ${n}`);
    process.exit(1);
  }
  const entries = parseList(readFileSync(file, 'utf8'));
  return { issue, entries, verdict: judge(requirements(issue.body, issue.title), entries) };
}

/** Posts the list as the issue's check comment, or updates the one already there. */
function send(issue, entries, shown) {
  const id = postedComment(issue.comments)?.url?.split('#issuecomment-')[1];
  if (id) gh('api', '-X', 'PATCH', `repos/{owner}/{repo}/issues/comments/${id}`, '-f', `body=${commentBody(entries, shown)}`);
  else gh('api', '-X', 'POST', `repos/{owner}/{repo}/issues/${issue.number}/comments`, '-f', `body=${commentBody(entries, shown)}`);
}

function plan(n) {
  const { issue, entries, verdict } = load(n);
  const lacking = unplanned(entries);
  const list = [...(verdict.missing.length ? [`run node tools/issueCheck.mjs start ${n} again: ${verdict.missing.length} line(s) of the issue aren't on the list`] : []),
    ...lacking.map((t) => `no plan (start the note "plan:", say where it goes and what will prove it, or ask Jamie if you can't): ${t}`)];
  if (list.length) {
    console.error(`Not posted:\n${list.map((l) => `  - ${l}`).join('\n')}`);
    process.exit(1);
  }
  send(issue, entries);
  console.log(`Planned all ${entries.length} lines of #${n} and posted the list, ${entries.filter((e) => e.ticked).length} done.`);
}

function post(n) {
  const { issue, entries, verdict } = load(n);
  if (!verdict.valid) {
    console.error(`Not posted:\n${problems(verdict).map((l) => `  - ${l}`).join('\n')}`);
    process.exit(1);
  }
  const { refused, shown } = checkTicks(entries, issue.body, { root: ROOT, config: CONFIG });
  if (refused.length) {
    console.error(`Not posted, as these ticks don't hold:\n${refused.map((r) => `  - ${r.text}\n    ${r.why}`).join('\n')}`);
    process.exit(1);
  }
  send(issue, entries, shown);
  console.log(standing(shown).trim());
  if (verdict.complete) console.log(`Closes #${n}`);
  else {
    console.log(`Part of #${n}`);
    if (verdict.undone.length) console.log(`Not done, and the issue stays open:\n${verdict.undone.map((t) => `  - ${t}`).join('\n')}`);
    if (verdict.unagreed.length) console.log(`Done another way, so ask Jamie. On a yes, put "Jamie agreed:" and his words as the first line under it, above its "plan:", and post again:\n${verdict.unagreed.map((t) => `  - ${t}`).join('\n')}`);
  }
}

function pr(n) {
  const { closingIssuesReferences, commits } = JSON.parse(gh('pr', 'view', String(n), '--json', 'closingIssuesReferences,commits'));
  const closes = [...new Set([...closingIssuesReferences.map((c) => c.number), ...closedByCommits(commits)])];
  const left = (body) => {
    try {
      return leftToClose(body, { root: ROOT, config: CONFIG });
    } catch (e) {
      return [`it can't be counted here: ${e.message}`]; // said against its own issue, so the others still get their answer
    }
  };
  const { ok, says } = prVerdict(closes.map(readIssue), left);
  for (const say of says) console.log(say);
  if (!ok) process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const commands = { start, plan, post, pr };
  const [command, n] = process.argv.slice(2);
  if (!commands[command] || !/^\d+$/.test(n ?? '')) {
    console.error('usage: node tools/issueCheck.mjs start|plan|post <issue> or pr <pr>');
    process.exit(2);
  }
  commands[command](n);
}
