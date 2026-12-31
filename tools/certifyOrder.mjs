// What a certified run (tools/certify.mjs) asks before it joins the queue, and which tests it runs first and last. In the last week of December
// 2026, 59 of 182 runs failed: 316 of 1,371 minutes, half of them at the unit tests, found about four minutes in. Jamie, 31 December 2026: "only
// run them when we're VERY SURE that everything is ready".
//
// Before the queue: the branch holds all of origin/main, and the recheck it needs is done, as a rebase or a fix after the run means another run.
// Then the unit tests in three steps, each file in exactly one of them: `first`, about 25 s, the tests the branch changed, the ones that failed
// the run before and the ones that read the whole source, which `vitest related` can't find; `unit`, all the rest; and `alone`, the ones that
// measure real time, one at a time with no other test beside them, as they failed for the load of the rest.

import { posix } from 'node:path';

/** The test files that hold a real time on the clock to a limit or to another: run last, one at a time. */
export const ALONE = ['tests/beltLaidAhead.test.js', 'tests/outfitDungareesSpeed.test.js'];

/** A test file, as Vitest's `include` finds them (vite.config.js). */
export const isTestFile = (path) => /^tests\/.+\.test\.js$/.test(path);
// A test that lists or searches the source, by itself or through a helper it imports: what it reads isn't in its imports.
const READS_ALL = /\bsourceFiles\(|\bsourceStrings\(|ls-files|\breaddirSync\(|import\.meta\.glob/;
const HELPER = /from '(\.\/helpers\/[\w/.-]+)'/g;

/** The test files that read the whole source, `tests` the test files and `read` a file's text by its repo path. */
export function wholeSource(tests, read) {
  const reads = new Map();
  const readsAll = (path) => {
    if (!reads.has(path)) reads.set(path, READS_ALL.test(read(path)));
    return reads.get(path);
  };
  return tests.filter((test) => readsAll(test)
    || [...read(test).matchAll(HELPER)].some(([, helper]) => readsAll(posix.join('tests', helper))));
}

/**
 * The files of the first and the last step, `{ first, alone }`, each sorted: `changed` the branch's paths, `failed` the test files that failed the
 * run before, `whole` the ones that read the whole source, `leftOut` the ones this run leaves out (tools/testReach.mjs) and `tests` those there are.
 */
export function order({ tests, changed, failed = [], whole = [], leftOut = [] }) {
  const run = new Set(tests.filter((test) => !leftOut.includes(test)));
  const alone = ALONE.filter((test) => run.has(test));
  const first = [...new Set([...changed, ...failed, ...whole])].filter((test) => run.has(test) && !alone.includes(test));
  return { first: first.sort(), alone };
}

/** The test files that failed, from Vitest's JSON (`testResults`), as repo paths. */
export function failedFiles(json, root) {
  return (json?.testResults ?? []).filter((file) => file.status === 'failed').map((file) => posix.relative(root, file.name)).filter(isTestFile).sort();
}

/** What a branch behind origin/main is told, or '' when it holds all of it or that couldn't be asked (`behind` null). */
export function behindRefusal(behind) {
  if (!behind) return '';
  return `certify: origin/main has ${behind} commit${behind === 1 ? '' : 's'} this branch doesn't, so CI would test other files than this run and run it all again. `
    + 'Rebase first: git fetch origin && git rebase origin/main. Then the tests of what you changed (npx vitest related --run <files>), and this again.';
}

/** How long a branch that has just passed is given to merge before the next run starts: the push, the PR and CI's short checks took 2 to 4 minutes. */
export const LANDING_MS = 5 * 60_000;

/**
 * The run that is probably about to merge: the newest in the log to pass on another worktree, if it ended under `LANDING_MS` ago. A run begun now
 * would stop for a rebase when it does. Returns `{ worktree, head, until }`, or null.
 */
export function landing(lines, now, worktree) {
  const last = lines.filter((line) => line.result === 'passed' && line.head && line.worktree !== worktree).at(-1);
  const until = last ? Date.parse(last.at) + (last.waited + last.seconds) * 1000 + LANDING_MS : 0;
  return until > now ? { worktree: last.worktree, head: last.head, until } : null;
}

const COUNT = /^`?Recheck count: \d+ fix/m;
/** Over this many changed lines any item is rechecked (.claude/commands/todo.md, step 8). */
export const RECHECK_LINES = 150;

/**
 * What a branch whose recheck isn't done is told, or ''. `issue` is `{ labels, body, comments: [{ body, createdAt }] }`, null for a branch of no
 * issue or one GitHub couldn't give; `lines` how many the branch changes; `since` when its first commit was written, as a count line from before
 * that is another branch's. Its count line on the issue is the proof (.claude/commands/recheck.md, step 5).
 */
export function recheckRefusal({ issue, lines, since }) {
  if (!issue) return '';
  const label = issue.labels.find((name) => /🌾|🏍️/u.test(name));
  const every = /^Every:\s*(?!none\b)\S/im.test(issue.body ?? '');
  const why = label ? `it is labelled ${label}` : every ? 'it has an Every: line' : lines > RECHECK_LINES ? `the branch changes ${lines} lines` : '';
  if (!why) return '';
  const done = issue.comments.some((comment) => COUNT.test(comment.body) && Date.parse(comment.createdAt) >= Date.parse(since));
  if (done) return '';
  return `certify: this item needs a recheck (${why}) and the issue has no "Recheck count:" line since the branch's first commit. Do it first, as a fix `
    + 'after this run means another run: .claude/commands/recheck.md. If Jamie said --solo: node tools/certify.mjs run --solo';
}
