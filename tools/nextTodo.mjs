// The issues /todo takes next, in order (.claude/commands/todo.md; the phases are the milestones in .github/settings.yml).
//
//   node tools/nextTodo.mjs [alongside] [count]    prints the next few eligible issues, as "#n title (milestone)", leaving out any with an open
//                                                  PR or a worktree (#1191)
//   node tools/nextTodo.mjs --label "🧩 cohesion"   the same for /tidy (or "🚀 performance" for /perf): only that label, and only
//                                                  the current phase or the alongside milestones
//   node tools/nextTodo.mjs held <n>               whether the freeze holds an open issue (exit 1 and why if it does; `HOLD`, #1776)
//   node tools/nextTodo.mjs batch [alongside]      the next issue a batch can start from and up to three more that go with it (#1180), then the
//                                                  labels the PR carries; `batch 1122 1123` checks that the ones Jamie names can go together

import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { MAX_WORK, ownWork } from './issueLint.mjs';

export const SKIP_LABELS = ['❓ question', '🤦‍♂️ wontfix', '🧪 testing', '💤 later'];
export const NEXT_LABEL = '🔜 next';
// Work that doesn't depend on where things are: phases of their own after the map's, which `/todo alongside` takes while those run.
export const ALONGSIDE = [
  '6 · Engines and sound', '7 · More from the vehicles', '8 · The workshop', '9 · How the girls move', '10 · What the girls wear',
  "11 · The girls' days", '12 · The world and you',
];
// What no phase waits on (#1181): after the alongside milestones and before Ready for players, and not one of them, so `/todo alongside`
// leaves it and plain `/todo` reaches it once 12 is done. It runs by its number like the rest; the name is here for the tests and the docs.
export const POLISH = '13 · Polish';
export const READY = '14 · Ready for players';

// Which part of the game an issue is about (the second group in .github/settings.yml). A batch shares one of these.
export const AREAS = ['👭 girls', '🏍️ vehicles', '⚙️ engine', '🌾 world', '🔊 sound', '🧰 items', '🖥️ interface'];
// A batch is only patch-bump work, so its one PR releases as the same version any of them would alone.
export const BATCH_TYPES = ['🐛 bug', '⚡ enhancement'];
export const BATCH_SIZE = 4;
// Worked by /perf (measured before and after) and /tidy (checked for drift), each in its own way, so never in a batch.
export const NOT_BATCHED = ['🚀 performance', '🧩 cohesion'];

// The freeze (#1776, #1792). While any of the issues it waits on is open, no feature or enhancement is started. It began on 10 December 2026
// waiting on the yard spike (#1775); the spike missed its kill line and closed, and Jamie agreed to keep the freeze until the three checks that show
// what a new feature costs have merged: allocation in the perf tool (#1785), the smoke test failing on anything built in a frame of play (#1787) and
// the `Cost:` line on issues (#1788). Bugs, tasks, documentation, tests and walks carry on, and so does performance work whatever its type. It
// lifts by itself when the last of them is closed; `null` here means no freeze. docs/decisions/process.md, "The freeze".
export const HOLD = { until: [1785, 1787, 1788], types: ['✨ feature', '⚡ enhancement'], unless: ['🚀 performance'], decided: 1776 };

/** The issues the freeze still waits on: those of its list among the open numbers. */
export function waitingOn(openNumbers, hold = HOLD) {
  return hold ? hold.until.filter((n) => openNumbers.includes(n)) : [];
}

/** "#1785, #1787 and #1788 are", or "#1787 is": the issues still waited on, ready for "open". */
const named = (numbers) => (numbers.length > 1 ? `${numbers.slice(0, -1).map((n) => `#${n}`).join(', ')} and #${numbers.at(-1)} are` : `#${numbers[0]} is`);

/** Whether the freeze holds an issue: one of the held types, not performance work, while any issue the freeze waits on is among the open numbers. */
export function held(issue, openNumbers, hold = HOLD) {
  if (!waitingOn(openNumbers, hold).length) return false;
  return issue.labels.some((l) => hold.types.includes(l)) && !issue.labels.some((l) => hold.unless.includes(l));
}

/** The line a list starts with while the freeze holds anything, so a short or empty list explains itself; '' when it holds nothing. */
export function heldLine(issues, openNumbers, hold = HOLD) {
  const n = issues.filter((i) => held(i, openNumbers, hold)).length;
  if (!n) return '';
  return `Held while ${named(waitingOn(openNumbers, hold))} open: ${n} feature${n > 1 ? 's and enhancements' : ' or enhancement'} (the freeze, #${hold.decided}). Bugs, tasks, tests, docs and performance work carry on.`;
}

/** Milestones in run order: by the number their title starts with (so 10 comes after 9), then by title; one without a number last. */
export function byMilestone(a, b) {
  const n = (t) => (/^\d+/.test(t) ? Number(/^\d+/.exec(t)[0]) : Infinity);
  return n(a) - n(b) || (a < b ? -1 : a > b ? 1 : 0);
}

/** The issue numbers on a body's "Depends on:" line ("Depends on: #662, #661"); none if it has no such line. */
export function dependsOn(body) {
  const line = /^\s*Depends on:(.*)$/im.exec(body ?? '');
  return line ? [...line[1].matchAll(/#(\d+)/g)].map((m) => Number(m[1])) : [];
}

/**
 * The issues another session has a worktree for, from `git worktree list --porcelain`: a path ending `issue-<n>` (#1191), which is what
 * `tools/worktree.sh start` makes. A side worktree such as `issue-1143-bust-main` isn't counted; its issue's own `issue-1143` is.
 */
export function withWorktree(listing) {
  return [...(listing ?? '').matchAll(/^worktree .*\/issue-(\d+)$/gm)].map((m) => Number(m[1]));
}

/** The phase being worked: the earliest milestone in run order that any open issue is in (null if none). */
export function currentPhase(issues) {
  const titles = issues.map((i) => i.milestone).filter(Boolean).sort(byMilestone);
  return titles[0] ?? null;
}

/**
 * Open issues ({ number, title, body, labels: [names], milestone: title or null }) in the order /todo takes them.
 * `openNumbers` is every open issue's number (a dependency is met when it isn't in it); `withPr` the numbers already taken: with an open PR,
 * or a worktree another session may be working in (`withWorktree`).
 * A `🔜 next` issue comes first (the lowest-numbered, in any milestone or none), then the earliest milestone in run order, then number.
 * `alongside` takes only the alongside milestones, `🔜 next` or not; an issue with no milestone is only picked by `🔜 next`.
 * `label` (for /tidy and /perf) takes only issues with that label, in the current phase or an alongside milestone: a later phase's waits.
 * An issue the freeze holds (`held`) is in none of them, `🔜 next` or not; `hold` is the freeze, for the tests.
 */
export function eligible(issues, openNumbers, withPr = [], { alongside = false, label = null, hold = HOLD } = {}) {
  if (label) {
    const phase = currentPhase(issues);
    const now = issues.filter((i) => i.labels.includes(label) && (ALONGSIDE.includes(i.milestone) || (i.milestone && i.milestone === phase)));
    return eligible(now, openNumbers, withPr, { hold });
  }
  const open = new Set(openNumbers);
  const pr = new Set(withPr);
  const ok = (i) =>
    !i.labels.some((l) => SKIP_LABELS.includes(l)) && !pr.has(i.number) && dependsOn(i.body).every((n) => !open.has(n)) && !held(i, openNumbers, hold);
  const inScope = (i) => i.milestone && (!alongside || ALONGSIDE.includes(i.milestone));
  const byNumber = (a, b) => a.number - b.number;
  const next = issues.filter((i) => ok(i) && i.labels.includes(NEXT_LABEL) && (!alongside || inScope(i))).sort(byNumber);
  const rest = issues
    .filter((i) => ok(i) && inScope(i) && !i.labels.includes(NEXT_LABEL))
    .sort((a, b) => byMilestone(a.milestone, b.milestone) || byNumber(a, b));
  return [...next, ...rest];
}

const milestoneNumber = (t) => (/^\d+/.test(t ?? '') ? Number(/^\d+/.exec(t)[0]) : null);

/**
 * Why an issue can't be in a batch ([] if it can): a bug or an enhancement, with an area label, in milestone 1 or later, and at most MAX_WORK lines of
 * its own work (settled with Jamie on #1180, 25 November 2026); not a performance or cohesion issue.
 */
export function unbatchable(i) {
  const why = [];
  if (!i.labels.some((l) => BATCH_TYPES.includes(l))) why.push(`not a ${BATCH_TYPES.join(' or ')}`);
  if (!i.labels.some((l) => AREAS.includes(l))) why.push('no area label');
  for (const l of i.labels.filter((x) => NOT_BATCHED.includes(x))) why.push(`labelled ${l}, which ${l === '🚀 performance' ? '/perf' : '/tidy'} works alone`);
  if (!(milestoneNumber(i.milestone) >= 1)) why.push(i.milestone ? `in ${i.milestone}, before milestone 1` : 'no milestone');
  const n = ownWork(i.body, i.title).length;
  if (n > MAX_WORK) why.push(`${n} lines of work, more than ${MAX_WORK}`);
  return why;
}

/** Whether `other` goes in a batch led by `lead`: the same milestone and an area label in common, as well as batchable itself. */
export function goesWith(lead, other) {
  const why = unbatchable(other);
  if (other.milestone && other.milestone !== lead.milestone) why.push(`in ${other.milestone}, not ${lead.milestone}`);
  if (!other.labels.some((l) => AREAS.includes(l) && lead.labels.includes(l))) why.push(`no area label in common with #${lead.number}`);
  return why;
}

/** A batch from issues in /todo's order (what `eligible` gives): the first batchable one, then up to three more that go with it, in the same order. */
export function batch(ordered, size = BATCH_SIZE) {
  const lead = ordered.find((i) => !unbatchable(i).length);
  if (!lead) return [];
  return [lead, ...ordered.filter((i) => i !== lead && !goesWith(lead, i).length).slice(0, size - 1)];
}

/**
 * Why the issues Jamie names (by number, in his order) can't be one batch: [[number, reasons]], empty if they can. `issues` is every open issue and
 * `ordered` the eligible ones; the first named leads.
 */
export function checkBatch(numbers, issues, ordered) {
  const problems = [];
  if (new Set(numbers).size < numbers.length) problems.push([0, ['an issue named twice']]);
  if (numbers.length > BATCH_SIZE) problems.push([0, [`${numbers.length} issues, more than ${BATCH_SIZE}`]]);
  const chosen = [...new Set(numbers)].map((n) => issues.find((i) => i.number === n) ?? null);
  chosen.forEach((i, k) => {
    const n = [...new Set(numbers)][k];
    if (!i) return problems.push([n, ['not an open issue']]);
    const why = [...(ordered.includes(i) ? [] : [held(i, issues.map((x) => x.number)) ? `held by the freeze (#${HOLD.decided}) while ${named(waitingOn(issues.map((x) => x.number)))} open` : 'not eligible']), ...(k ? goesWith(chosen[0] ?? i, i) : unbatchable(i))];
    if (why.length) problems.push([n, why]);
  });
  return problems;
}

/** The labels a batch's PR carries: the area labels of every issue in it, and one type label, `🐛 bug` if any of them is one. */
export function batchLabels(issues) {
  const type = issues.some((i) => i.labels.includes('🐛 bug')) ? '🐛 bug' : '⚡ enhancement';
  const areas = AREAS.filter((a) => issues.some((i) => i.labels.includes(a)));
  return [type, ...areas];
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const gh = (args) => JSON.parse(execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }));
  const raw = gh(['issue', 'list', '--state', 'open', '--limit', '1000', '--json', 'number,title,body,labels,milestone']);
  const issues = raw.map((i) => ({ ...i, labels: i.labels.map((l) => l.name), milestone: i.milestone?.title ?? null }));
  const withPr = gh(['pr', 'list', '--state', 'open', '--limit', '200', '--json', 'body,headRefName'])
    // "Part of" too, so an issue of a batch PR that it won't close still counts as taken (#1180).
    .flatMap((p) => [...`${p.body ?? ''} ${p.headRefName}`.matchAll(/(?:closes|fixes|resolves|part of) #(\d+)|issue-(\d+)/gi)].map((m) => Number(m[1] ?? m[2])))
    // A worktree with no PR yet is taken too: another session may be planning or building it (#1191).
    .concat(withWorktree(execFileSync('git', ['worktree', 'list', '--porcelain'], { encoding: 'utf8' })));
  const at = process.argv.indexOf('--label');
  const label = at > 0 ? process.argv[at + 1] : null;
  const opts = { alongside: process.argv.includes('alongside'), label };
  const openNumbers = issues.map((x) => x.number);
  const ordered = eligible(issues, openNumbers, withPr, opts);
  const show = (i) => `#${i.number} ${i.title} (${i.milestone ?? 'no milestone'})`;
  const numbers = process.argv.slice(2).filter((a) => /^\d+$/.test(a)).map(Number);
  if (process.argv[2] === 'held') {
    // An issue given by number (/todo step 1): exit 1 if the freeze holds it, saying why.
    const i = issues.find((x) => x.number === numbers[0]);
    if (!i) {
      console.error(numbers.length ? `#${numbers[0]} is not an open issue` : 'usage: node tools/nextTodo.mjs held <issue number>');
      process.exit(2);
    }
    const is = held(i, openNumbers);
    console.log(is
      ? `#${i.number} is held while ${named(waitingOn(openNumbers))} open (the freeze, #${HOLD.decided}): it is labelled ${i.labels.filter((l) => HOLD.types.includes(l)).join(' and ')} and is not performance work.`
      : `#${i.number} is not held.`);
    process.exit(is ? 1 : 0);
  }
  // On stderr, so what is printed to stdout is still only issues (and a batch's labels) for anything that reads it as a list.
  const line = heldLine(issues, openNumbers);
  if (line) console.error(line);
  if (process.argv.includes('batch')) {
    let chosen = batch(ordered);
    if (numbers.length) {
      // Ones Jamie names: each must be eligible and go with the first.
      const problems = checkBatch(numbers, issues, ordered);
      for (const [n, why] of problems) console.error(n ? `#${n} can't go in this batch: ${why.join('; ')}` : `not a batch: ${why.join('; ')}`);
      if (problems.length) process.exit(1);
      chosen = numbers.map((n) => issues.find((i) => i.number === n));
    }
    if (!chosen.length) {
      console.log('No batch: no eligible bug or enhancement with an area label in milestone 1 or later.');
      process.exit(0);
    }
    for (const i of chosen) console.log(show(i));
    console.log(`labels: ${batchLabels(chosen).map((l) => `--label "${l}"`).join(' ')}`);
  } else {
    for (const i of ordered.slice(0, numbers[0] ?? 5)) console.log(show(i));
  }
}
