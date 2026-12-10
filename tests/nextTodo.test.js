import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  ALONGSIDE, AREAS, HOLD, POLISH, READY, BATCH_SIZE, NOT_BATCHED, batch, batchLabels, checkBatch, byMilestone, currentPhase, dependsOn, eligible, goesWith, held, heldLine, unbatchable,
  waitingOn, withWorktree,
} from '../tools/nextTodo.mjs';

const issue = (number, milestone, extra = {}) => ({ number, title: `t${number}`, body: '', labels: [], milestone, ...extra });
const order = (issues, open, pr, opts) => eligible(issues, open ?? issues.map((i) => i.number), pr, opts).map((i) => i.number);

describe('which issue /todo takes next', () => {
  it('reads the numbers on a Depends on line, and none without one', () => {
    expect(dependsOn('Words.\n\nDepends on: #662, #661, #360')).toEqual([662, 661, 360]);
    expect(dependsOn('Mentions #5 but depends on nothing')).toEqual([]);
    expect(dependsOn(undefined)).toEqual([]);
  });

  it('takes the earliest milestone in run order, then the lowest number', () => {
    const issues = [
      issue(700, READY), issue(681, '1 · The new map'), issue(662, '0 · Foundations'), issue(661, '0 · Foundations'),
      issue(117, '6 · Engines and sound'), issue(118, '10 · What the girls wear'),
    ];
    expect(order(issues)).toEqual([661, 662, 681, 117, 118, 700]);
  });

  it('runs Polish after the alongside milestones and Ready for players last, and leaves Polish out of alongside', () => {
    const issues = [issue(700, READY), issue(1013, POLISH), issue(1027, '6 · Engines and sound'), issue(1062, "11 · The girls' days"), issue(985, '1 · The new map')];
    expect(order(issues)).toEqual([985, 1027, 1062, 1013, 700]);
    expect(order(issues, undefined, [], { alongside: true })).toEqual([1027, 1062]);
    // Polish isn't a phase /tidy and /perf wait for: its cohesion issue comes up only once it is the earliest open milestone.
    const tidy = { labels: ['🧩 cohesion'] };
    expect(order([issue(1, POLISH, tidy), issue(2, '1 · The new map')], undefined, [], { label: '🧩 cohesion' })).toEqual([]);
    expect(order([issue(1, POLISH, tidy), issue(3, READY, tidy)], undefined, [], { label: '🧩 cohesion' })).toEqual([1]);
  });

  it('sorts milestones by the number they start with, so 10 comes after 9', () => {
    expect(['13 · c', '10 · b', '9 · a', '2 · z', 'No number'].sort(byMilestone)).toEqual(['2 · z', '9 · a', '10 · b', '13 · c', 'No number']);
  });

  it('puts a 🔜 next issue first, wherever it sits', () => {
    const issues = [issue(661, '0 · Foundations'), issue(117, '6 · Engines and sound', { labels: ['🔜 next'] }), issue(5, null, { labels: ['🔜 next'] })];
    expect(order(issues)).toEqual([5, 117, 661]);
  });

  it('skips held-back issues and ones with a PR', () => {
    const issues = ['❓ question', '🤦‍♂️ wontfix', '🧪 testing', '💤 later'].map((l, n) => issue(10 + n, '0 · Foundations', { labels: [l] }));
    issues.push(issue(20, '0 · Foundations'), issue(21, '0 · Foundations'));
    expect(order(issues, undefined, [20])).toEqual([21]);
  });

  // #1191: a session took #1107 while another was working it, as only an open PR counted.
  it('skips an issue another session has a worktree for, read from git worktree list', () => {
    const listing = [
      'worktree /Users/x/quad-bike-sim', 'HEAD 334f4bc8', 'branch refs/heads/main', '',
      'worktree /Users/x/quad-bike-sim-worktrees/issue-11', 'HEAD 6e5bed10', 'branch refs/heads/issue-11-draw-the-busts', '',
      'worktree /Users/x/quad-bike-sim-worktrees/issue-1143-bust-main', 'HEAD fa4f4414', 'detached', '',
      'worktree /Users/x/quad-bike-sim-worktrees/issue-209', 'HEAD 40e8abaf', 'branch refs/heads/issue-209-voices', '',
    ].join('\n');
    // Only a path ending issue-<n>: issue-11 isn't issue-110, and a side worktree names no issue of its own.
    expect(withWorktree(listing)).toEqual([11, 209]);
    expect(withWorktree('')).toEqual([]);
    const issues = [issue(11, '0 · Foundations'), issue(110, '0 · Foundations'), issue(209, '0 · Foundations'), issue(1143, '0 · Foundations')];
    expect(order(issues, undefined, withWorktree(listing))).toEqual([110, 1143]);
  });

  it('waits for an issue whose dependencies are still open', () => {
    const issues = [issue(681, '1 · The new map', { body: 'Depends on: #662, #661' }), issue(661, '0 · Foundations'), issue(662, '0 · Foundations', { body: 'Depends on: #661' })];
    expect(order(issues)).toEqual([661]);
    // With 661 and 662 closed (not in the open list), 681 is free.
    expect(order([issues[0]], [681])).toEqual([681]);
  });

  it('gives alongside only the alongside milestones, earliest first, and never an issue without a milestone', () => {
    const issues = [
      issue(300, null), issue(118, '9 · How the girls move'), issue(117, '9 · How the girls move'), issue(852, '6 · Engines and sound'),
      issue(661, '1 · The new map'), issue(700, READY),
    ];
    expect(order(issues)).toEqual([661, 852, 117, 118, 700]);
    expect(order(issues, undefined, [], { alongside: true })).toEqual([852, 117, 118]);
    const next = [issue(661, '1 · The new map', { labels: ['🔜 next'] }), issue(118, '9 · How the girls move')];
    expect(order(next, undefined, [], { alongside: true })).toEqual([118]);
  });

  it('gives /tidy and /perf only their label, in the current phase or an alongside milestone', () => {
    const tidy = { labels: ['🧩 cohesion'] };
    const issues = [
      issue(126, '0 · Foundations', tidy), issue(412, '5 · Pulled together', tidy), issue(300, "11 · The girls' days", tidy),
      issue(661, '0 · Foundations'), issue(175, READY, { labels: ['🚀 performance'] }),
    ];
    expect(currentPhase(issues)).toBe('0 · Foundations');
    expect(order(issues, undefined, [], { label: '🧩 cohesion' })).toEqual([126, 300]);
    expect(order(issues, undefined, [], { label: '🚀 performance' })).toEqual([]);
    // Once Foundations is done, the next phase is current and its cohesion issues come up.
    const later = issues.filter((i) => i.milestone !== '0 · Foundations');
    expect(currentPhase(later)).toBe('5 · Pulled together');
    expect(order(later, undefined, [], { label: '🧩 cohesion' })).toEqual([412, 300]);
    // With the map's phases done, an alongside milestone is current, and Ready for players still waits.
    const after = later.filter((i) => i.milestone !== '5 · Pulled together');
    expect(currentPhase(after)).toBe("11 · The girls' days");
    expect(order(after, undefined, [], { label: '🚀 performance' })).toEqual([]);
  });

  it('keeps a labelled issue waiting on its Depends on line', () => {
    const tidy = { labels: ['🧩 cohesion'] };
    const issues = [issue(130, '0 · Foundations', { ...tidy, body: 'Depends on: #661' }), issue(661, '0 · Foundations')];
    expect(order(issues, undefined, [], { label: '🧩 cohesion' })).toEqual([]);
  });
});

// `/todo batch` takes up to four small issues that belong together, as one PR (#1180).
describe('which issues a batch takes', () => {
  const MAP = '1 · The new map';
  const bug = (number, extra = {}) => issue(number, MAP, { labels: ['🐛 bug', '🌾 world'], ...extra });
  const take = (issues, opts) => batch(eligible(issues, issues.map((i) => i.number), [], opts)).map((i) => i.number);

  it('starts from the next eligible issue and takes up to three more in its milestone that share an area label', () => {
    const issues = [bug(1122), bug(1123), bug(1124), bug(1125), bug(1126)];
    expect(take(issues)).toEqual([1122, 1123, 1124, 1125]);
    expect(BATCH_SIZE).toBe(4);
  });

  it('takes bugs and enhancements alike, but not a feature or a task', () => {
    const issues = [
      bug(10), bug(11, { labels: ['⚡ enhancement', '🌾 world'] }), bug(12, { labels: ['✨ feature', '🌾 world'] }), bug(13, { labels: ['🔨 task', '🌾 world'] }),
    ];
    expect(take(issues)).toEqual([10, 11]);
    expect(unbatchable(issues[2])).toEqual(['not a 🐛 bug or ⚡ enhancement']);
  });

  it('leaves out one in another milestone, or with no area label in common', () => {
    const issues = [bug(10), bug(11, { milestone: '2 · The farmstead' }), bug(12, { labels: ['🐛 bug', '👭 girls'] }), bug(13, { labels: ['🐛 bug', '👭 girls', '🌾 world'] })];
    expect(take(issues)).toEqual([10, 13]);
    expect(goesWith(issues[0], issues[1])).toEqual(['in 2 · The farmstead, not 1 · The new map']);
    expect(goesWith(issues[0], issues[2])).toEqual(['no area label in common with #10']);
  });

  it('starts no batch before milestone 1, without a milestone, or from an issue of more than 12 lines', () => {
    const big = Array.from({ length: 13 }, (_, k) => `- line ${k}`).join('\n');
    const issues = [bug(5, { milestone: '0 · Foundations' }), bug(6, { milestone: null, labels: ['🐛 bug', '🌾 world', '🔜 next'] }), bug(7, { body: big }), bug(8), bug(9)];
    expect(take(issues)).toEqual([8, 9]);
    expect(unbatchable(issues[0])).toEqual(['in 0 · Foundations, before milestone 1']);
    expect(unbatchable(issues[2])).toEqual(['13 lines of work, more than 12']);
  });

  it('skips what /todo skips: held back, with a PR, or waiting on an open issue', () => {
    const issues = [bug(10), bug(11, { labels: ['🐛 bug', '🌾 world', '💤 later'] }), bug(12, { body: 'Depends on: #10' }), bug(13), bug(14)];
    expect(batch(eligible(issues, issues.map((i) => i.number), [13])).map((i) => i.number)).toEqual([10, 14]);
  });

  it('leaves performance and cohesion issues to /perf and /tidy', () => {
    const issues = [bug(10, { labels: ['⚡ enhancement', '🌾 world', '🚀 performance'] }), bug(11, { labels: ['🐛 bug', '🌾 world', '🧩 cohesion'] }), bug(12)];
    expect(take(issues)).toEqual([12]);
    expect(unbatchable(issues[0])).toEqual(['labelled 🚀 performance, which /perf works alone']);
  });

  it('is empty when nothing can start one', () => {
    expect(take([issue(1, MAP, { labels: ['✨ feature', '🌾 world'] })])).toEqual([]);
  });

  it('gives the PR every area label and one type label, a bug if any of them is one', () => {
    expect(batchLabels([bug(1, { labels: ['⚡ enhancement', '🌾 world'] }), bug(2, { labels: ['🐛 bug', '🌾 world', '🔊 sound'] })])).toEqual(['🐛 bug', '🌾 world', '🔊 sound']);
    expect(batchLabels([bug(1, { labels: ['⚡ enhancement', '👭 girls'] })])).toEqual(['⚡ enhancement', '👭 girls']);
  });

  it('checks the ones Jamie names: eligible, going with the first, at most four, none twice', () => {
    const issues = [bug(10), bug(11), bug(12, { labels: ['✨ feature', '🌾 world'] }), bug(13, { labels: ['🐛 bug', '👭 girls'] }), bug(14), bug(15)];
    const ordered = eligible(issues, issues.map((i) => i.number), [11]);
    expect(checkBatch([10, 14], issues, ordered)).toEqual([]);
    expect(checkBatch([10, 11, 12, 13, 99], issues, ordered)).toEqual([
      [0, ['5 issues, more than 4']],
      [11, ['not eligible']],
      [12, ['not a 🐛 bug or ⚡ enhancement']],
      [13, ['no area label in common with #10']],
      [99, ['not an open issue']],
    ]);
    expect(checkBatch([10, 10], issues, ordered)).toEqual([[0, ['an issue named twice']]]);
  });

  it('knows every area label in .github/settings.yml, and the file has no other', () => {
    const yml = readFileSync('.github/settings.yml', 'utf8');
    for (const a of AREAS) expect(yml).toContain(`name: "${a}"`);
    // The area group runs from "Which part of the game" to the 🔜 next label; performance and cohesion sit in it but are worked by /perf and /tidy.
    const group = yml.split('# Which part of the game.')[1].split('name: "🔜 next"')[0];
    const names = [...group.matchAll(/name: "([^"]+)"/g)].map((m) => m[1]);
    expect(names.filter((n) => !NOT_BATCHED.includes(n))).toEqual(AREAS);
  });
});

describe('the milestones', () => {
  const titles = ['0 · Foundations', '0 · Running well', '1 · The moved places', '2 · The farmstead', '3 · Crops', '4 · The vehicles', '5 · Pulled together', ...ALONGSIDE, POLISH, READY];

  it('are in .github/settings.yml, each open or closed, in the order the plan runs them', () => {
    const yml = readFileSync('.github/settings.yml', 'utf8');
    const found = [...yml.matchAll(/^ {2}- title: "?([^"\n]+?)"?\s*$/gm)].map((m) => m[1]);
    expect(found).toEqual(titles);
    const states = [...yml.matchAll(/^ {4}state: (\w+)$/gm)].map((m) => m[1]);
    expect(states).toHaveLength(titles.length);
    for (const s of states) expect(['open', 'closed']).toContain(s);
    expect([...found].sort(byMilestone)).toEqual(found);
  });

  it('keep the alongside ones together, after the map\'s phases and before Polish and Ready for players', () => {
    expect(ALONGSIDE.map((t) => Number(/^\d+/.exec(t)[0]))).toEqual([6, 7, 8, 9, 10, 11, 12]);
    expect([POLISH, READY].map((t) => Number(/^\d+/.exec(t)[0]))).toEqual([13, 14]);
    expect(ALONGSIDE).not.toContain(POLISH);
  });

  it('each has a section in docs/farm-plan.md', () => {
    const plan = readFileSync('docs/farm-plan.md', 'utf8');
    for (const t of titles) expect(plan).toContain(`### ${t}`);
  });
});

describe('the freeze: features and enhancements held while any issue it waits on is open', () => {
  const [SPIKE, SECOND, THIRD] = HOLD.until; // the first stands in the lists below as the open check the others are tried against
  const MAP = '1 · The new map';
  const spike = issue(SPIKE, MAP, { labels: ['🔨 task', '🚀 performance', '🌾 world', '🔜 next'] });
  const feature = issue(10, MAP, { labels: ['✨ feature', '👭 girls'] });
  const enhancement = issue(11, MAP, { labels: ['⚡ enhancement', '🌾 world'] });
  const bug = issue(12, MAP, { labels: ['🐛 bug', '🌾 world'] });
  const task = issue(13, MAP, { labels: ['🔨 task'] });
  const docs = issue(14, MAP, { labels: ['📚 documentation'] });
  const tests = issue(15, MAP, { labels: ['🚨 tests'] });
  const perf = issue(16, MAP, { labels: ['⚡ enhancement', '🚀 performance', '🌾 world'] });
  const nextFeature = issue(17, MAP, { labels: ['✨ feature', '🔜 next'] });
  const all = [spike, feature, enhancement, bug, task, docs, tests, perf, nextFeature];
  const open = all.map((i) => i.number);
  const closed = open.filter((n) => n !== SPIKE); // the last check has merged

  it('waits on the three checks that show what a feature costs, and holds the two types that add to the world or the frame', () => {
    expect(HOLD).toMatchObject({ until: [1785, 1787, 1788], types: ['✨ feature', '⚡ enhancement'], unless: ['🚀 performance'], decided: 1776 });
  });
  it('leaves a feature and an enhancement out while the issue is open, a 🔜 next one too, with the spike itself first', () => {
    expect(order(all, open)).toEqual([SPIKE, 12, 13, 14, 15, 16]);
    expect([feature, enhancement, nextFeature].map((i) => held(i, open))).toEqual([true, true, true]);
  });
  it('lets them back by itself once the issue is closed', () => {
    expect(order(all.filter((i) => i !== spike), closed)).toEqual([17, 10, 11, 12, 13, 14, 15, 16]);
    expect([feature, enhancement, nextFeature].some((i) => held(i, closed))).toBe(false);
  });
  it('never holds a bug, a task, documentation, tests or performance work, whatever its type', () => {
    expect([bug, task, docs, tests, perf, spike].map((i) => held(i, open))).toEqual([false, false, false, false, false, false]);
  });
  it('holds in every list: alongside, a label and a batch', () => {
    const girls = issue(20, "11 · The girls' days", { labels: ['✨ feature', '👭 girls'] });
    const girlsBug = issue(21, "11 · The girls' days", { labels: ['🐛 bug', '👭 girls'] });
    const tidy = issue(22, MAP, { labels: ['⚡ enhancement', '🧩 cohesion'] });
    const tidyTask = issue(23, MAP, { labels: ['🔨 task', '🧩 cohesion'] });
    const more = [...all, girls, girlsBug, tidy, tidyTask];
    const numbers = more.map((i) => i.number);
    expect(order(more, numbers, [], { alongside: true })).toEqual([21]);
    expect(order(more, numbers, [], { label: '🧩 cohesion' })).toEqual([23]);
    expect(order(more, numbers, [], { label: '🚀 performance' })).toEqual([SPIKE, 16]);
    // A batch is bugs and enhancements: it never starts from a held one or takes one along.
    const a = issue(30, MAP, { labels: ['🐛 bug', '🌾 world'], body: '- one line' });
    const b = issue(31, MAP, { labels: ['⚡ enhancement', '🌾 world'], body: '- one line' });
    const c = issue(32, MAP, { labels: ['🐛 bug', '🌾 world'], body: '- one line' });
    const pool = [spike, b, a, c];
    const poolNumbers = pool.map((i) => i.number);
    expect(batch(eligible(pool, poolNumbers)).map((i) => i.number)).toEqual([30, 32]);
    expect(batch(eligible(pool, poolNumbers.filter((n) => n !== SPIKE))).map((i) => i.number)).toEqual([30, 31, 32]);
    expect(checkBatch([30, 31], pool, eligible(pool, poolNumbers))).toEqual([[31, ['held by the freeze (#1776) while #1785 is open']]]); // and says why
  });
  it('holds while any of them is open, lifts only when the last has closed, and names the ones left', () => {
    const feature = issue(10, MAP, { labels: ['✨ feature'] });
    for (const left of [[SPIKE, SECOND, THIRD], [SECOND, THIRD], [THIRD], [SECOND]]) {
      expect(held(feature, [10, ...left]), `${left}`).toBe(true);
      expect(waitingOn([10, ...left])).toEqual(left);
    }
    expect(held(feature, [10])).toBe(false);
    expect(waitingOn([10])).toEqual([]);
    expect(heldLine([feature], [10, SPIKE, SECOND, THIRD])).toContain('Held while #1785, #1787 and #1788 are open: 1 feature or enhancement');
    expect(heldLine([feature], [10, SECOND, THIRD])).toContain('Held while #1787 and #1788 are open:');
    expect(heldLine([feature], [10, THIRD])).toContain('Held while #1788 is open:');
    expect(heldLine([feature], [10])).toBe('');
  });
  it('holds nothing with no freeze', () => {
    expect(order(all, open, [], { hold: null })).toEqual([17, SPIKE, 10, 11, 12, 13, 14, 15, 16]); // the two 🔜 next by number, then the rest
    expect(held(feature, open, null)).toBe(false);
    expect(heldLine(all, open, null)).toBe('');
  });
  it('says at the top of a list how many are held and for which issue, and nothing once it has lifted', () => {
    expect(heldLine(all, open)).toBe('Held while #1785 is open: 3 features and enhancements (the freeze, #1776). Bugs, tasks, tests, docs and performance work carry on.');
    expect(heldLine([spike, feature, bug], open)).toBe('Held while #1785 is open: 1 feature or enhancement (the freeze, #1776). Bugs, tasks, tests, docs and performance work carry on.');
    expect(heldLine(all, closed)).toBe('');
    expect(heldLine([spike, bug, perf], open)).toBe('');
  });
});

