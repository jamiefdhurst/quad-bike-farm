import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe as suite, expect, it } from 'vitest';
import {
  CONTEXTS, frameStep, othersCpu, table, DESCRIPTION_MAX, FULL_RUN, TURN, WAIT, certify, check, describe, dirty, envFor, forcesFull, limited, outputs, partsNeeded, STEP_LIMIT_MIN, post, queued, steps, stillARun, summary, takeTurn,
  toPost, verdict, distMark, SIDE_BY_SIDE, keptFrom, log, logLine, logSummary, stages, together,
} from '../tools/certify.mjs';

const TREE = 'a'.repeat(40);
const OTHER = 'b'.repeat(40);
const HEAD = 'c'.repeat(40);
// Prose nothing in CI reads. Not a Markdown file by name: tests/ciChanges.test.js takes any it finds named in a test as one the tests read.
const PROSE = ['.claude/settings.json', '.claude/commands/notes.txt'];

/** This run's process in the stand-in queue. */
const ME = 100;

/**
 * A stand-in for git, npm, gh, the record and the queue: `changed` is the branch's files, `porcelain` what git status prints, `fail` the step that
 * fails (`io.fail`, to change between runs; `'load,play'` for both). `io.side` is each set of steps run at the same time and `io.logged` the lines
 * added to the log (#2064). `queue` is the tickets already there (name to what the file holds), `dead` the processes among them
 * that have gone, and `waiting` is called each time the run sleeps for its turn, with how many times it has. `io.commit` is HEAD, and
 * `io.progress` the steps a run that failed kept, by tree (#1987). `reach` is what tools/testReach.mjs says of the change (`io.reach`, to
 * change between runs; none of the test files dress a girl unless a test says so, #2065), and `io.args` each step's arguments as it ran.
 */
function standIn({ changed = ['src/game.ts'], porcelain = '', fail = '', tree = TREE, saved = null, onGitHub = true, during = () => {}, queue = {}, dead = [], waiting = () => {}, reach = { dressed: [], needed: false, why: 'the change reaches none of them', reached: [] } } = {}) {
  const tickets = new Map(Object.entries(queue));
  const io = {
    fail,
    commit: HEAD,
    progress: new Map(),
    counted: 0,
    ran: [],
    posted: [],
    said: [],
    say: (line) => io.said.push(line),
    reported: [],
    report: (lines) => io.reported.push(lines),
    turn: {
      pid: ME,
      worktree: '/work/mine',
      tickets,
      wrote: [],
      slept: [],
      list: () => [...tickets.keys()],
      write(name, info) {
        io.turn.wrote.push(name);
        tickets.set(name, info);
      },
      read: (name) => tickets.get(name) ?? null,
      remove: (name) => tickets.delete(name),
      alive: (pid) => !dead.includes(pid),
      sleep(ms) {
        io.turn.slept.push(ms);
        waiting(io, io.turn.slept.length);
      },
    },
    saved,
    tree,
    porcelain,
    clock: 0,
    unitJson: '/tmp/unit.json',
    git(args) {
      if (args[0] === 'status') return io.porcelain;
      if (args[0] === 'diff') return changed.join('\n');
      return args[1] === 'HEAD' ? io.commit : io.tree;
    },
    now: () => (io.clock += 1500),
    exec(step) {
      io.ran.push(step.name);
      io.args[step.name] = step.args;
      during(io, step);
      if (step.name === 'build') io.dist = `build ${io.ran.length} at ${io.clock}`; // every build writes dist/ afresh
      return io.fail.split(',').includes(step.name) ? 1 : 0;
    },
    // Two steps at once (#2064): each is run, whichever fails, and says how long it took by itself.
    side: [],
    together(stage) {
      io.side.push(stage.map((step) => step.name));
      return stage.map((step) => ({ name: step.name, code: io.exec(step), seconds: step.name === 'load' ? 120 : 190 }));
    },
    logged: [],
    log: (line) => io.logged.push(line),
    readLog: () => io.logged,
    dist: '',
    distMark: () => io.dist,
    // The frame's time (#1899): main 20 ms a frame at each spot, the branch the same, or 40 when the frame step is the one that fails.
    measured: [],
    measureFrame(which) {
      io.measured.push(which);
      if (which === 'main') {
        io.ran.push('frame');
        during(io, { name: 'frame' });
      }
      const ms = which === 'branch' && io.fail === 'frame' ? 40 : 20;
      return { spots: Object.fromEntries(['spawn', 'yard', 'village'].map((spot) => [spot, { ms, worstMs: ms, stages: [['drawing', ms / 2]] }])) };
    },
    othersCpu: () => 0,
    issueBody: () => '',
    unitTests() {
      io.counted += 1;
      return 5210;
    },
    // What is asked before the queue, and the order of the tests: up to date, no recheck needed and one step of tests unless a test says so.
    late: 0,
    behind: () => io.late,
    inMain: () => false,
    review: { issue: null },
    recheck: () => io.review,
    ordered: { first: [], alone: [] },
    order: () => io.ordered,
    unitFailed: () => ['tests/broken.test.js'],
    failedBefore: null,
    saveFailed: (files) => void (io.failedBefore = files),
    args: {},
    reach,
    asked: [],
    testReach(paths) {
      io.asked.push(paths);
      if (io.reach instanceof Error) throw io.reach;
      return io.reach;
    },
    save(record) {
      io.saved = record;
    },
    load: () => io.saved,
    saveProgress(kept) {
      io.progress.set(kept.tree, structuredClone(kept));
    },
    loadProgress: (t) => structuredClone(io.progress.get(t) ?? null),
    clearProgress: (t) => io.progress.delete(t),
    onGitHub: () => onGitHub,
    status(sha, status) {
      io.posted.push({ sha, ...status });
    },
  };
  return io;
}

suite('which parts a change needs', () => {
  it('runs both for a change to the game', () => {
    expect(partsNeeded(['src/game.ts', 'docs/game.md'])).toEqual({ unit: true, smoke: true });
  });
  it('runs the unit tests alone for a change that cannot reach the game', () => {
    expect(partsNeeded(['tests/certify.test.js'])).toEqual({ unit: true, smoke: false });
    expect(partsNeeded(['CLAUDE.md', 'docs/glossary.md'])).toEqual({ unit: true, smoke: false });
  });
  it('runs nothing for prose alone', () => {
    expect(partsNeeded(PROSE)).toEqual({ unit: false, smoke: false });
  });
  it('runs what CI runs, the lint and the type check first as they fail in seconds, with the smoke test on the build and on the dev server', () => {
    const list = steps({ unit: true, smoke: true }, '/tmp/unit.json');
    expect(list.map((s) => s.name)).toEqual(['lint', 'typecheck', 'unit', 'build', 'load', 'play', 'frame']);
    expect(list[0].args).toEqual(['run', 'lint']);
    expect(list[1].args).toEqual(['run', 'typecheck']);
    expect(list[2].args).toEqual(['test', '--', '--reporter=default', '--reporter=json', '--outputFile.json=/tmp/unit.json']);
    expect(list[3].args).toEqual(['run', 'build']);
    expect(envFor(list[4])).toStrictEqual({ SMOKE_PART: 'load' });
    expect(envFor(list[5])).toStrictEqual({ SMOKE_PART: 'play', SMOKE_DEV: '1' });
    expect(steps({ unit: true, smoke: false }).map((s) => s.name)).toEqual(['lint', 'typecheck', 'unit']);
    expect(steps({ unit: false, smoke: false })).toEqual([]);
  });
  it('runs the load part and the play part at the same time, as CI\'s two jobs do, and every other step alone (#2064)', () => {
    const list = steps({ unit: true, smoke: true });
    expect(list.filter((s) => s.beside).map((s) => s.name)).toEqual(['load', 'play']);
    expect(stages(list).map((stage) => stage.map((s) => s.name))).toEqual([['lint'], ['typecheck'], ['unit'], ['build'], ['load', 'play'], ['frame']]);
    // One of the two alone, as on a run that starts again at it, is a stage of its own; two marks apart are not put together.
    expect(stages(list.filter((s) => s.name !== 'load')).map((stage) => stage.map((s) => s.name))).toEqual([['lint'], ['typecheck'], ['unit'], ['build'], ['play'], ['frame']]);
    expect(stages([{ name: 'a', beside: 'x' }, { name: 'b' }, { name: 'c', beside: 'x' }]).map((stage) => stage.length)).toEqual([1, 1, 1]);
    const io = standIn();
    expect(certify(io).ok).toBe(true);
    expect(io.side).toEqual([['load', 'play']]);
    expect(io.ran).toEqual(['lint', 'typecheck', 'unit', 'build', 'load', 'play', 'frame']);
  });
  it('runs every step under a time limit, so one that hangs fails the run rather than holding the queue', () => {
    const run = limited('npm', ['run', 'smoke']);
    expect(run.cmd).toBe(process.execPath);
    expect(run.args[0]).toMatch(/tools\/limit\.mjs$/);
    expect(run.args.slice(1)).toEqual([String(STEP_LIMIT_MIN), 'npm', 'run', 'smoke']);
    expect(STEP_LIMIT_MIN).toBeGreaterThan(10); // the unit tests' longest, so a slow run is not cut off
  });
  it('runs the smoke test as CI does whatever is set in the shell: no shorter phases, other set-up, slowed CPU or dev server for the load', () => {
    const shell = { PATH: '/bin', CHROME_PATH: '/chrome', SMOKE_SECONDS: '10', SMOKE_QUERY: 'seed=1', SMOKE_CPU_THROTTLE: '6', SMOKE_DEV: '1', SMOKE_PART: 'play' };
    const [, , , build, load, play] = steps({ unit: true, smoke: true });
    expect(envFor(load, shell)).toStrictEqual({ PATH: '/bin', CHROME_PATH: '/chrome', SMOKE_PART: 'load' });
    expect(envFor(play, shell)).toStrictEqual({ PATH: '/bin', CHROME_PATH: '/chrome', SMOKE_PART: 'play', SMOKE_DEV: '1' });
    expect(envFor(build, shell)).toStrictEqual(shell);
  });
  it('takes SMOKE_SCENES out of both smoke parts, so a certified run plays every scene whatever the shell asks (#2128)', () => {
    const shell = { PATH: '/bin', SMOKE_SCENES: 'girlbench' };
    const [, , , , load, play] = steps({ unit: true, smoke: true });
    expect(envFor(load, shell)).toStrictEqual({ PATH: '/bin', SMOKE_PART: 'load' });
    expect(envFor(play, shell)).toStrictEqual({ PATH: '/bin', SMOKE_PART: 'play', SMOKE_DEV: '1' });
  });
  it('takes SMOKE_GL out of both smoke parts, so a certified run on the Mac draws on its GPU whatever the shell asks (#2066)', () => {
    const shell = { PATH: '/bin', SMOKE_GL: 'software' };
    const [, , , , load, play] = steps({ unit: true, smoke: true });
    expect(envFor(load, shell)).toStrictEqual({ PATH: '/bin', SMOKE_PART: 'load' });
    expect(envFor(play, shell)).toStrictEqual({ PATH: '/bin', SMOKE_PART: 'play', SMOKE_DEV: '1' });
  });
});

suite('the test files that dress a girl, left out when the change can\'t reach them (#2065)', () => {
  const DRESSED = ['tests/outfitAmy1.test.js', 'tests/sitSpots.test.js', 'tests/belts.test.js'];
  const unreached = { dressed: DRESSED, needed: false, why: 'the change reaches none of them', reached: [] };
  const reached = { dressed: DRESSED, needed: true, why: 'src/npc/dungarees.ts is in their imports', reached: DRESSED };
  const excludes = DRESSED.flatMap((file) => ['--exclude', file]);

  it('passes the files to leave out to Vitest, after the reporters', () => {
    expect(steps({ unit: true, smoke: false }, '/tmp/unit.json', DRESSED)[2].args)
      .toEqual(['test', '--', '--reporter=default', '--reporter=json', '--outputFile.json=/tmp/unit.json', ...excludes]);
    expect(steps({ unit: true, smoke: false }, '', DRESSED)[2].args).toEqual(['test', '--', ...excludes]);
    expect(steps({ unit: true, smoke: false }, '', [])[2].args).toEqual(['test']);
  });
  it('leaves them out when the change reaches none of them, says how many, and records and posts the count beside the tests\'', () => {
    const io = standIn({ changed: ['tools/certify.mjs'], reach: unreached });
    expect(certify(io).ok).toBe(true);
    expect(io.asked).toEqual([['tools/certify.mjs']]);
    expect(io.args.unit).toEqual(['test', '--', '--reporter=default', '--reporter=json', '--outputFile.json=/tmp/unit.json', ...excludes]);
    expect(io.said).toContain('certify: leaving out the 3 test files that dress a girl: the change reaches none of them (tools/testReach.mjs)');
    expect(io.saved.unit).toMatchObject({ passed: true, tests: 5210, leftOut: 3 });
    expect(describe(TREE, 'unit', io.saved.unit)).toBe(`tree ${TREE} 5210 tests in 2 s, 3 test files that dress a girl left out`);
    expect(post(io).ok).toBe(true);
    expect(io.posted[0]).toMatchObject({ context: 'local/unit', description: `tree ${TREE} 5210 tests in 2 s, 3 test files that dress a girl left out` });
  });
  it('runs them all when the change reaches them, says why, and records that none were left out', () => {
    const io = standIn({ changed: ['src/npc/dungarees.ts'], reach: reached });
    expect(certify(io).ok).toBe(true);
    expect(io.args.unit).toEqual(['test', '--', '--reporter=default', '--reporter=json', '--outputFile.json=/tmp/unit.json']);
    expect(io.said).toContain('certify: running the 3 test files that dress a girl, as src/npc/dungarees.ts is in their imports');
    expect(io.saved.unit).toMatchObject({ tests: 5210, leftOut: 0 });
    expect(describe(TREE, 'unit', io.saved.unit)).toBe(`tree ${TREE} 5210 tests in 2 s, none left out`);
  });
  it('runs them all, and says why, when the tool fails, as it can\'t say what the change reaches', () => {
    const io = standIn({ changed: ['tools/certify.mjs'], reach: new Error("testReach: an import in the graph of a test file that dresses a girl can't be followed\n  tests/x.js: import(which)") });
    expect(certify(io).ok).toBe(true);
    expect(io.args.unit).toEqual(['test', '--', '--reporter=default', '--reporter=json', '--outputFile.json=/tmp/unit.json']);
    expect(io.said).toContain("certify: running every test file, as tools/testReach.mjs failed: testReach: an import in the graph of a test file that dresses a girl can't be followed");
    expect(io.saved.unit.leftOut).toBe(0);
  });
  it('asks nothing, and leaves nothing out, for a branch of prose alone', () => {
    const io = standIn({ changed: PROSE, reach: unreached });
    expect(certify(io).ok).toBe(true);
    expect(io.asked).toEqual([]);
  });
  it('keeps which it was for a rerun on the same tree and commit, whatever the tool would say now, and asks again on another commit', () => {
    const io = standIn({ changed: ['tools/certify.mjs'], reach: unreached, fail: 'unit' });
    expect(certify(io).ok).toBe(false);
    expect(io.progress.get(TREE).leftOut).toEqual(DRESSED);
    io.fail = '';
    io.ran = [];
    io.reach = reached; // origin/main moved on, say, and the change now reaches them
    expect(certify(io).ok).toBe(true);
    expect(io.ran).toEqual(['unit', 'build', 'load', 'play', 'frame']); // a tool can reach the game, so the smoke test runs too
    expect(io.asked.length).toBe(1);
    expect(io.args.unit).toContain('--exclude');
    expect(io.saved.unit.leftOut).toBe(3);
    expect(io.said).toContain('certify: leaving out the 3 test files that dress a girl, as the run before on this tree and commit did: the change reaches none of them');

    const again = standIn({ changed: ['tools/certify.mjs'], reach: unreached, fail: 'unit' });
    expect(certify(again).ok).toBe(false);
    again.fail = '';
    again.commit = 'd'.repeat(40);
    again.reach = reached;
    expect(certify(again).ok).toBe(true);
    expect(again.asked.length).toBe(2);
    expect(again.args.unit).not.toContain('--exclude');
    expect(again.saved.unit.leftOut).toBe(0);
  });
  it('keeps the count with a unit step kept from the run before, and says nothing of leaving out what it doesn\'t run', () => {
    const io = standIn({ changed: ['src/npc/outfit.ts', 'tools/x.mjs'], reach: unreached, fail: 'play' });
    expect(certify(io).ok).toBe(false);
    io.fail = '';
    io.ran = [];
    io.said = [];
    expect(certify(io).ok).toBe(true);
    expect(io.ran).toEqual(['play', 'frame']);
    expect(io.saved.unit.leftOut).toBe(3);
    expect(io.said.join('\n')).not.toContain('leaving out');
  });
  it('uses none of what a run kept before it said what it left out, as its unit step may have left out none or all', () => {
    const io = standIn({ changed: ['src/npc/outfit.ts', 'tools/x.mjs'], reach: unreached });
    io.progress.set(TREE, { tree: TREE, head: HEAD, steps: { lint: { seconds: 1 }, typecheck: { seconds: 1 }, unit: { seconds: 1, tests: 5210 } } });
    expect(certify(io).ok).toBe(true);
    expect(io.ran).toEqual(['lint', 'typecheck', 'unit', 'build', 'load', 'play', 'frame']);
    expect(io.saved.unit.leftOut).toBe(3);
  });
  it('runs in full in CI for a change to what decides which test files a local run leaves out', () => {
    expect(forcesFull(['tools/testReach.mjs', 'tools/sourceFiles.mjs'])).toEqual(['tools/testReach.mjs']);
  });
  it('fits the description in 140 characters with a full run\'s count and all of them left out', () => {
    const said = describe(TREE, 'unit', { tests: 9886, seconds: { lint: 6, typecheck: 14, unit: 312 }, leftOut: 151 });
    expect(said).toBe(`tree ${TREE} 9886 tests in 312 s, 151 test files that dress a girl left out`);
    expect(said.length).toBeLessThanOrEqual(DESCRIPTION_MAX);
  });
});

suite('a worktree that is not clean', () => {
  it('lists every uncommitted and untracked file', () => {
    expect(dirty(' M src/game.ts\n?? notes.txt\nA  tools/new.mjs\n')).toEqual(['src/game.ts', 'notes.txt', 'tools/new.mjs']);
    expect(dirty('')).toEqual([]);
  });
  it('is refused before anything runs, naming the files', () => {
    const io = standIn({ porcelain: '?? notes.txt\n M src/game.ts\n' });
    const result = certify(io);
    expect(result.ok).toBe(false);
    expect(result.message).toContain('notes.txt');
    expect(result.message).toContain('src/game.ts');
    expect(io.ran).toEqual([]);
    expect(io.saved).toBe(null);
  });
  it('is refused when posting too', () => {
    const io = standIn({ porcelain: '?? notes.txt\n', saved: { tree: TREE, unit: { passed: true, tests: 1, seconds: { unit: 1 } } } });
    expect(post(io).ok).toBe(false);
    expect(io.posted).toEqual([]);
  });
});

suite('the run', () => {
  it('saves a record against the tree when everything passes', () => {
    const io = standIn();
    const result = certify(io);
    expect(result.ok).toBe(true);
    expect(io.ran).toEqual(['lint', 'typecheck', 'unit', 'build', 'load', 'play', 'frame']);
    expect(io.saved).toMatchObject({
      tree: TREE,
      head: HEAD,
      unit: { passed: true, tests: 5210, seconds: { unit: 2 } },
      smoke: { passed: true, seconds: { build: 2, load: 120, play: 190, frame: 2 }, together: 2 }, // the two parts' own times, and the stand-in clock's for the two together
    });
  });
  it('runs the unit tests alone, and records no smoke part, for a change that cannot reach the game', () => {
    const io = standIn({ changed: ['tests/certify.test.js'] });
    expect(certify(io).ok).toBe(true);
    expect(io.ran).toEqual(['lint', 'typecheck', 'unit']);
    expect(io.saved.smoke).toBeUndefined();
  });
  it('runs and records nothing for prose alone', () => {
    const io = standIn({ changed: PROSE });
    expect(certify(io).ok).toBe(true);
    expect(io.ran).toEqual([]);
    expect(io.saved).toBe(null);
  });
  it.each(['lint', 'typecheck', 'unit', 'build', 'load', 'play', 'frame'])('stops at %s if it fails, and records nothing', (fail) => {
    const io = standIn({ fail });
    const result = certify(io);
    expect(result.ok).toBe(false);
    expect(result.message).toContain(`${fail} failed`);
    // The play part runs beside the load part, so it still runs to its end when the load part fails (#2064); nothing after the two does.
    expect(io.ran.at(-1)).toBe(fail === 'load' ? 'play' : fail);
    expect(io.saved).toBe(null);
  });

  it('lets the play part run to its end when the load part fails beside it, keeps it, and starts again at the load part alone (#2064)', () => {
    const io = standIn({ fail: 'load' });
    const first = certify(io);
    expect(first.message).toBe(`certify: load failed (exit 1), so nothing is recorded for ${TREE}. What passed is kept: run it again on this commit and it starts at load.`);
    expect(io.ran).toEqual(['lint', 'typecheck', 'unit', 'build', 'load', 'play']);
    expect(Object.keys(io.progress.get(TREE).steps)).toEqual(['lint', 'typecheck', 'unit', 'build', 'play']);
    io.fail = '';
    io.ran = [];
    io.side = [];
    expect(certify(io).ok).toBe(true);
    expect(io.ran).toEqual(['load', 'frame']);
    expect(io.side).toEqual([]); // the load part alone, as a step of its own
    expect(io.said).toContain('certify: kept from the run before on this tree and commit: lint, typecheck, unit, build, play');
    expect(io.saved.smoke.together).toBeUndefined(); // the two never ran side by side in the run that passed
  });
  it('names both parts when both fail, keeps neither, and runs both again', () => {
    const io = standIn({ fail: 'load,play' });
    expect(certify(io).message).toBe(`certify: load and play failed (load: exit 1; play: exit 1), so nothing is recorded for ${TREE}. What passed is kept: run it again on this commit and it starts at load.`);
    expect(Object.keys(io.progress.get(TREE).steps)).toEqual(['lint', 'typecheck', 'unit', 'build']);
    io.fail = '';
    io.ran = [];
    expect(certify(io).ok).toBe(true);
    expect(io.ran).toEqual(['load', 'play', 'frame']);
  });
  it('keeps nothing after the two unless both passed: a frame kept from before is not trusted past a part that has not passed', () => {
    const list = steps({ unit: true, smoke: true });
    const all = Object.fromEntries(list.map((s) => [s.name, { seconds: 1 }]));
    const { load: _load, ...noLoad } = all;
    expect(Object.keys(keptFrom({ tree: TREE, head: HEAD, steps: noLoad }, TREE, HEAD, list))).toEqual(['lint', 'typecheck', 'unit', 'build', 'play']);
    const { unit: _unit, ...noUnit } = all;
    expect(Object.keys(keptFrom({ tree: TREE, head: HEAD, steps: noUnit }, TREE, HEAD, list))).toEqual(['lint', 'typecheck']);
  });
  it('says so when a part failed and a file changed while the two ran, and promises nothing kept', () => {
    const io = standIn({ fail: 'load', during: (inner, step) => step.name === 'play' && (inner.porcelain = ' M src/game.ts\n') });
    const result = certify(io);
    expect(result.message).toBe(`certify: load failed (exit 1), so nothing is recorded for ${TREE}. Files changed or HEAD moved while it ran as well, so nothing it ran is kept.`);
    expect(Object.keys(io.progress.get(TREE).steps)).toEqual(['lint', 'typecheck', 'unit', 'build']);
  });
  it('keeps neither of the two when a file changed while they ran', () => {
    const io = standIn({ during: (inner, step) => step.name === 'play' && (inner.porcelain = ' M src/game.ts\n') });
    const result = certify(io);
    expect(result.message).toContain('The steps that passed before load and play are kept for this commit.');
    expect(Object.keys(io.progress.get(TREE).steps)).toEqual(['lint', 'typecheck', 'unit', 'build']);
  });
  it('records each step\'s own seconds, and the time the two parts took side by side, which the status says too', () => {
    const io = standIn();
    expect(certify(io).ok).toBe(true);
    expect(io.saved.smoke.seconds).toMatchObject({ load: 120, play: 190 }); // each one's own, from when the two started
    expect(io.saved.smoke.together).toBeGreaterThan(0);
    expect(Object.keys(io.saved.smoke.seconds)).toEqual(['build', 'load', 'play', 'frame']);
    const said = describe(TREE, 'smoke', io.saved.smoke);
    expect(said).toContain(`load 120 s, play 190 s`);
    expect(said.endsWith(`, ${SIDE_BY_SIDE} together ${io.saved.smoke.together} s`)).toBe(true);
    expect(said.length).toBeLessThanOrEqual(DESCRIPTION_MAX);
    expect(describe(TREE, 'smoke', { seconds: { build: 2, load: 128, play: 198, frame: 98 }, together: 201 }).length).toBeLessThan(DESCRIPTION_MAX);
  });
  it('records nothing if a file changed while it ran', () => {
    const io = standIn({ during: (inner, step) => step.name === 'play' && (inner.porcelain = ' M src/game.ts\n') });
    const result = certify(io);
    expect(result.ok).toBe(false);
    expect(result.message).toContain('src/game.ts');
    expect(io.saved).toBe(null);
  });
  it('records nothing if HEAD moved while it ran', () => {
    const io = standIn({ during: (inner, step) => step.name === 'play' && (inner.tree = OTHER) });
    expect(certify(io).ok).toBe(false);
    expect(io.saved).toBe(null);
  });
});

suite('a run that failed starts again where it stopped (#1987)', () => {
  const ALL = ['lint', 'typecheck', 'unit', 'build', 'load', 'play', 'frame'];
  /** A run that fails at `fail`, then the run again with nothing failing: the stand-in after both, with what the second one ran in `ran`. */
  const failedThen = (fail, between = () => {}, opts = {}) => {
    const io = standIn({ fail, ...opts });
    expect(certify(io).ok).toBe(false);
    io.fail = '';
    io.ran = [];
    io.counted = 0;
    between(io);
    io.result = certify(io);
    return io;
  };

  it('reruns only play on the same tree and HEAD, after a run that failed in play, and then the frame, which never ran', () => {
    const io = failedThen('play');
    expect(io.result.ok).toBe(true);
    expect(io.ran).toEqual(['play', 'frame']);
    expect(io.said).toContain('certify: kept from the run before on this tree and commit: lint, typecheck, unit, build, load');
  });
  it.each([
    ['load', ['build', 'load', 'frame']], // the play part passed beside it and is kept, and it plays the dev server, not dist/
    ['play', ['play', 'build', 'frame']],
    ['frame', ['build', 'frame']],
  ])('builds again just before the first step that uses dist/ when it has been built over since, after a failure at %s', (fail, rerun) => {
    const io = failedThen(fail, (run) => (run.dist = 'built since, from whatever files'));
    expect(io.result.ok).toBe(true);
    expect(io.ran).toEqual(rerun);
    expect(io.said.join('\n')).not.toMatch(/build/); // not said to be kept, as it runs again
  });
  it('builds again when dist/ has gone since', () => {
    const io = failedThen('play', (run) => (run.dist = ''));
    expect(io.ran).toEqual(['play', 'build', 'frame']);
  });
  it('marks a real build folder so that any file made, changed or taken away since shows, and nothing else does', () => {
    const root = mkdtempSync(join(tmpdir(), 'certify-dist-'));
    try {
      mkdirSync(join(root, 'assets'));
      writeFileSync(join(root, 'index.html'), '<html></html>');
      writeFileSync(join(root, 'assets', 'game-abc.js'), 'let a = 1;');
      const built = distMark(root);
      expect(built).toMatch(/^[0-9a-f]{64}$/);
      expect(distMark(root)).toBe(built); // read again, untouched
      readFileSync(join(root, 'assets', 'game-abc.js'));
      expect(distMark(root)).toBe(built); // read is not changed
      writeFileSync(join(root, 'assets', 'game-abc.js'), 'let a = 2;'); // the same size, written again as a build would
      const rewritten = distMark(root);
      expect(rewritten).not.toBe(built);
      writeFileSync(join(root, 'assets', 'extra.js'), '');
      expect(distMark(root)).not.toBe(rewritten); // a file made
      rmSync(join(root, 'index.html'));
      expect(distMark(root)).not.toBe(rewritten); // a file taken away
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
    expect(distMark(root)).toBe('');
  });
  it('records the whole run, with the kept steps\' times and the unit tests\' count from the run that counted them', () => {
    const io = failedThen('play');
    expect(io.counted).toBe(0);
    expect(io.saved).toMatchObject({ tree: TREE, head: HEAD, unit: { passed: true, tests: 5210 }, smoke: { passed: true } });
    expect(Object.keys(io.saved.unit.seconds)).toEqual(['lint', 'typecheck', 'unit']);
    expect(Object.keys(io.saved.smoke.seconds)).toEqual(['build', 'load', 'play', 'frame']);
    expect(Object.values({ ...io.saved.unit.seconds, ...io.saved.smoke.seconds }).every((s) => s > 0)).toBe(true);
    expect(io.progress.size).toBe(0); // nothing kept once it has all passed
  });
  it.each([
    ['lint', ALL],
    ['typecheck', ['typecheck', 'unit', 'build', 'load', 'play', 'frame']],
    ['unit', ['unit', 'build', 'load', 'play', 'frame']],
    ['build', ['build', 'load', 'play', 'frame']],
    ['load', ['load', 'frame']],
    ['play', ['play', 'frame']],
    ['frame', ['frame']],
  ])('starts at %s if that is where it failed, with dist/ still the build that passed', (fail, rerun) => {
    const io = failedThen(fail);
    expect(io.result.ok).toBe(true);
    expect(io.ran).toEqual(rerun);
  });
  it('reruns all of it on another tree', () => {
    const io = failedThen('play', (run) => (run.tree = OTHER));
    expect(io.result.ok).toBe(true);
    expect(io.ran).toEqual(ALL);
    expect(io.counted).toBe(1);
    expect(io.said).toEqual([]);
  });
  it('reruns all of it after a commit, even one that leaves the tree as it was', () => {
    const io = failedThen('play', (run) => (run.commit = 'd'.repeat(40)));
    expect(io.result.ok).toBe(true);
    expect(io.ran).toEqual(ALL);
  });
  it('keeps nothing for a worktree that is not clean, and runs nothing', () => {
    const io = failedThen('play', (run) => (run.porcelain = ' M src/game.ts\n'));
    expect(io.result.ok).toBe(false);
    expect(io.ran).toEqual([]);
  });
  it('keeps no step that passed while a file changed under it, and stops there', () => {
    let once = true;
    const io = standIn({ during: (run, step) => step.name === 'typecheck' && once && (run.porcelain = ' M src/game.ts\n') });
    const first = certify(io);
    once = false;
    expect(first.ok).toBe(false);
    expect(first.message).toContain('src/game.ts');
    expect(first.message).toContain('The steps that passed before typecheck are kept for this commit.');
    expect(io.ran).toEqual(['lint', 'typecheck']);
    io.porcelain = ''; // the change taken back: the same tree as before
    io.ran = [];
    expect(certify(io).ok).toBe(true);
    expect(io.ran).toEqual(['typecheck', 'unit', 'build', 'load', 'play', 'frame']);
  });
  it('keeps the unit tests alone for a change that cannot reach the game, and builds nothing', () => {
    const io = failedThen('unit', () => {}, { changed: ['tests/certify.test.js'] });
    expect(io.ran).toEqual(['unit']);
    expect(io.saved.smoke).toBeUndefined();
    expect(io.saved.unit.tests).toBe(5210);
  });
  it('never posts what a run that failed kept: post needs every step of both parts passed for the tree', () => {
    const io = standIn({ fail: 'play' });
    expect(certify(io).message).toBe(`certify: play failed (exit 1), so nothing is recorded for ${TREE}. What passed is kept: run it again on this commit and it starts at play.`);
    expect(Object.keys(io.progress.get(TREE).steps)).toEqual(['lint', 'typecheck', 'unit', 'build', 'load']);
    expect(io.saved).toBe(null);
    const result = post(io);
    expect(result.ok).toBe(false);
    expect(result.message).toContain('no passing record');
    expect(io.posted).toEqual([]);
    expect(table(io).ok).toBe(false);
    // Nor would its shape post, if it were ever read as a record: not even the unit part, every step of which passed.
    expect(toPost(io.progress.get(TREE), TREE)).toEqual([]);
  });
});

suite('two steps at the same time (#2064)', () => {
  const quick = (name, script) => ({ name, cmd: process.execPath, args: ['-e', script], env: { PATH: process.env.PATH } });

  it('runs both to the end, prints each one\'s output whole in the order listed, and says what each came to', async () => {
    const printed = [];
    // The first takes longer and the second fails at once: the second's output still waits for the first's.
    const results = await together([
      quick('slow', 'setTimeout(() => { console.log("slow line 1"); console.error("slow line 2"); }, 400)'),
      quick('quick', 'console.log("quick line"); process.exit(3)'),
    ], (text) => printed.push(text));
    expect(results.map((r) => [r.name, r.code])).toEqual([['slow', 0], ['quick', 3]]);
    expect(results.every((r) => Number.isInteger(r.seconds))).toBe(true);
    expect(printed).toHaveLength(2);
    expect(printed[0]).toMatch(/^\ncertify: slow \(.* -e .*\), \d+ s\nslow line 1\nslow line 2\n$/);
    expect(printed[1]).toMatch(/^\ncertify: quick \(.*\), \d+ s, exit 3\nquick line\n$/);
  });
  it('runs each in the environment it is given and nothing else', async () => {
    const printed = [];
    const results = await together([{ ...quick('env', 'console.log(process.env.SMOKE_PART, process.env.SMOKE_SECONDS)'), env: { PATH: process.env.PATH, SMOKE_PART: 'load' } }], (text) => printed.push(text));
    expect(results[0].code).toBe(0);
    expect(printed[0]).toContain('load undefined');
  });
  it('prints a long log whole through a pipe, and hands back what each came to, when a run starts the two as the script\'s own command', () => {
    // The real path a run takes (`realIo().together`): the steps in a file, the script run as `together`, the results read back. A log over
    // the pipe's 64 KB was cut off there while the command ended with process.exit, and a failing part's last lines are the ones that matter.
    const dir = mkdtempSync(join(tmpdir(), 'certify-pair-'));
    try {
      const spec = join(dir, 'spec.json');
      const out = join(dir, 'out.json');
      const long = 'console.log("x".repeat(99).concat("\\n").repeat(3000)); console.log("the last line", process.env.SMOKE_PART, process.env.SMOKE_DEV)';
      writeFileSync(spec, JSON.stringify([
        { ...quick('long', long), env: envFor({ env: { SMOKE_PART: 'load', SMOKE_DEV: undefined } }, { PATH: process.env.PATH, SMOKE_DEV: '1' }) },
        quick('fails', 'console.log("failed here"); process.exit(1)'),
      ]));
      const ran = spawnSync(process.execPath, [fileURLToPath(new URL('../tools/certify.mjs', import.meta.url)), 'together', spec, out], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
      expect(ran.status).toBe(1); // one of the two failed
      expect(ran.stdout.length).toBeGreaterThan(300_000);
      expect(ran.stdout).toContain('the last line load undefined'); // the whole log, and the environment as the step had it
      expect(ran.stdout.indexOf('failed here')).toBeGreaterThan(ran.stdout.indexOf('the last line'));
      expect(JSON.parse(readFileSync(out, 'utf8')).map((r) => [r.name, r.code])).toEqual([['long', 0], ['fails', 1]]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
  it('gives a command that cannot be started a failure, not a throw', async () => {
    const results = await together([{ name: 'gone', cmd: '/no/such/command', args: [], env: { PATH: process.env.PATH } }], () => {});
    expect(results[0].code).not.toBe(0);
  });
});

suite('a line for every run (#2064)', () => {
  it('adds one for a run that passed: when it joined, where, each step\'s seconds, and no wait with nobody ahead', () => {
    const io = standIn();
    certify(io);
    expect(io.logged).toHaveLength(1);
    const [line] = io.logged;
    expect(line).toMatchObject({ worktree: '/work/mine', tree: TREE, head: HEAD, result: 'passed', kept: [] });
    expect(Object.keys(line.steps)).toEqual(['lint', 'typecheck', 'unit', 'build', 'load', 'play', 'frame']);
    expect(line.steps).toMatchObject({ load: 120, play: 190 });
    expect(Number.isNaN(Date.parse(line.at))).toBe(false);
    expect(line.seconds).toBeGreaterThan(0);
    expect(line.failed).toBeUndefined();
    expect(line.why).toBeUndefined();
  });
  it('adds one for a run that failed, with the step that failed and its time, and for the run after it what was kept', () => {
    const io = standIn({ fail: 'play' });
    certify(io);
    expect(io.logged[0]).toMatchObject({ result: 'failed', failed: ['play'], why: `certify: play failed (exit 1), so nothing is recorded for ${TREE}. What passed is kept: run it again on this commit and it starts at play.` });
    expect(Object.keys(io.logged[0].steps)).toEqual(['lint', 'typecheck', 'unit', 'build', 'load', 'play']);
    io.fail = '';
    certify(io);
    expect(io.logged[1]).toMatchObject({ result: 'passed', kept: ['lint', 'typecheck', 'unit', 'build', 'load'] });
    expect(Object.keys(io.logged[1].steps)).toEqual(['play', 'frame']);
  });
  it('names both parts when both failed', () => {
    const io = standIn({ fail: 'load,play' });
    certify(io);
    expect(io.logged[0].failed).toEqual(['load', 'play']);
  });
  it('says how long it waited for its turn', () => {
    // A run ahead that goes after three looks: the stand-in's clock moves 1.5 s each time it is read, and the wait is read from it.
    const io = standIn({ queue: { '1000-50.json': { pid: 50, worktree: '/work/other', at: '2026-12-10T09:00:00.000Z' } }, waiting: (run, looks) => looks === 3 && run.turn.tickets.delete('1000-50.json') });
    expect(certify(io).ok).toBe(true);
    const quiet = standIn();
    certify(quiet);
    expect(io.logged[0].waited).toBeGreaterThanOrEqual(quiet.logged[0].waited);
    expect(logLine({ joined: 0, started: 840_000, ended: 1_400_000, worktree: '/w', result: { ok: true, record: {}, run: { tree: TREE, head: HEAD, steps: {}, kept: [] } } })).toMatchObject({ waited: 840, seconds: 560, result: 'passed' });
  });
  it('adds one for a run refused when its turn came, and for one that threw, and none for a run answered before it queued', () => {
    const changed = standIn({ queue: { '1000-50.json': { pid: 50, worktree: '/work/other', at: '2026-12-10T09:00:00.000Z' } }, waiting: (run) => { run.porcelain = ' M src/game.ts\n'; run.turn.tickets.delete('1000-50.json'); } });
    expect(certify(changed).ok).toBe(false);
    expect(changed.logged[0]).toMatchObject({ result: 'refused', steps: {} });
    expect(changed.logged[0].why).toContain("the worktree isn't clean");
    const threw = standIn({ during: () => { throw new Error('npm went away'); } });
    expect(() => certify(threw)).toThrow('npm went away');
    expect(threw.logged[0]).toMatchObject({ result: 'failed', why: 'certify: the run threw before it ended' });
    // A log that can't be written never fails the run it is about.
    const full = standIn();
    full.log = () => { throw new Error('no space left'); };
    expect(certify(full).ok).toBe(true);
    const dirtyFirst = standIn({ porcelain: ' M src/game.ts\n' });
    certify(dirtyFirst);
    const prose = standIn({ changed: PROSE });
    certify(prose);
    expect([...dirtyFirst.logged, ...prose.logged]).toEqual([]);
  });
  it('sums up the last seven days: the runs, the passes, the failures by step, the wait and a whole pass\'s time', () => {
    const now = Date.parse('2026-12-22T12:00:00.000Z');
    const at = (daysAgo) => new Date(now - daysAgo * 86_400_000).toISOString();
    const lines = [
      { at: at(8), result: 'failed', failed: ['unit'], waited: 9999, seconds: 5, kept: [] }, // too long ago to count
      { at: at(6), result: 'passed', waited: 0, seconds: 540, kept: [] }, // from before the log kept what was left out (#2076): it ran them all
      { at: at(5), result: 'passed', waited: 30, seconds: 560, kept: [], leftOut: 0 },
      { at: at(4), result: 'failed', failed: ['play'], waited: 600, seconds: 400, kept: [], leftOut: 151 },
      { at: at(4), result: 'passed', waited: 0, seconds: 300, kept: ['lint', 'typecheck', 'unit', 'build', 'load'], leftOut: 151 }, // started at play: not a whole pass
      { at: at(3), result: 'failed', failed: ['load', 'play'], waited: 10, seconds: 380, kept: [], leftOut: 0 },
      { at: at(2), result: 'failed', failed: ['lint'], waited: 0, seconds: 12, kept: [], leftOut: 151 },
      { at: at(1), result: 'refused', waited: 45, seconds: 0, kept: [] },
      { at: at(1), result: 'passed', waited: 0, seconds: 371, kept: [], leftOut: 151 },
      { at: at(1), result: 'passed', waited: 0, seconds: 352, kept: [], leftOut: 151 },
      { at: at(0), result: 'passed', waited: 5, seconds: 580, kept: [], leftOut: 0 },
    ];
    expect(logSummary(lines, now)).toBe([
      'certify: the last 7 days: 10 runs, 6 passed, 3 failed, 1 refused or with nothing to run',
      '  failed at: play 2, load 1, lint 1',
      '  waited for a turn: median 5 s, longest 600 s',
      '  left the tests that dress a girl out: 5 of 9 runs',
      '  a pass that ran every step, with those left out: median 371 s over 2',
      '  a pass that ran every step, every test file run: median 560 s over 3',
    ].join('\n'));
    // A week with no pass of one kind says so, and one of old lines alone counts every run as having run them all.
    expect(logSummary(lines.slice(1, 2), now).split('\n').slice(3)).toEqual([
      '  left the tests that dress a girl out: 0 of 1 runs',
      '  a pass that ran every step, with those left out: none',
      '  a pass that ran every step, every test file run: median 540 s over 1',
    ]);
    expect(logSummary([], now)).toBe('certify: no runs in the log for the last 7 days');
    expect(logSummary(lines.slice(0, 1), now)).toBe('certify: no runs in the log for the last 7 days');
    const io = standIn();
    certify(io);
    expect(log(io)).toMatchObject({ ok: true });
    expect(log(io).message).toContain('1 runs, 1 passed, 0 failed');
  });
  it('keeps how many test files the unit step left out: for a pass, for a failure, and none where nothing was decided (#2076)', () => {
    const DRESSED = ['tests/outfitAmy1.test.js', 'tests/sitSpots.test.js', 'tests/belts.test.js'];
    const unreached = { dressed: DRESSED, needed: false, why: 'the change reaches none of them', reached: [] };
    const reached = { dressed: DRESSED, needed: true, why: 'src/npc/dungarees.ts is in their imports', reached: DRESSED };
    const out = standIn({ changed: ['tools/certify.mjs'], reach: unreached });
    certify(out);
    expect(out.logged[0]).toMatchObject({ result: 'passed', leftOut: DRESSED.length });
    const all = standIn({ changed: ['src/npc/dungarees.ts'], reach: reached });
    certify(all);
    expect(all.logged[0]).toMatchObject({ result: 'passed', leftOut: 0 });
    const failed = standIn({ changed: ['tools/certify.mjs'], reach: unreached, fail: 'unit' });
    certify(failed);
    expect(failed.logged[0]).toMatchObject({ result: 'failed', failed: ['unit'], leftOut: DRESSED.length });
    // The run after it starts at the unit step with the same files left out, and its line says so too.
    failed.fail = '';
    certify(failed);
    expect(failed.logged[1]).toMatchObject({ result: 'passed', kept: ['lint', 'typecheck'], leftOut: DRESSED.length });
    // Refused when its turn came: nothing was decided, so the line has no count at all.
    const refused = standIn({ queue: { '1000-50.json': { pid: 50, worktree: '/work/other', at: '2026-12-10T09:00:00.000Z' } }, waiting: (run) => { run.porcelain = ' M src/game.ts\n'; run.turn.tickets.delete('1000-50.json'); } });
    certify(refused);
    expect('leftOut' in refused.logged[0]).toBe(false);
    expect(log(out).message).toContain('left the tests that dress a girl out: 1 of 1 runs');
  });
});

suite('one run at a time', () => {
  const OTHER_RUN = '1000-50.json';
  const other = (worktree = '/work/other') => ({ pid: 50, worktree, at: '2026-12-10T09:00:00.000Z' });

  it('starts at once with nobody ahead, says nothing, and gives its ticket back', () => {
    const io = standIn();
    expect(certify(io).ok).toBe(true);
    expect(io.ran).toEqual(['lint', 'typecheck', 'unit', 'build', 'load', 'play', 'frame']);
    expect(io.turn.wrote).toHaveLength(1);
    expect(io.turn.slept).toEqual([TURN.settle]); // only the pause before its first look
    expect(io.said).toEqual([]);
    expect(io.turn.list()).toEqual([]);
  });
  it('starts no step while a run that joined before it is still going, and says who it waits for once', () => {
    const steps = [];
    const io = standIn({
      queue: { [OTHER_RUN]: other() },
      waiting(run, times) {
        steps.push(run.ran.length);
        if (times === 4) run.turn.tickets.delete(OTHER_RUN); // the run ahead ends
      },
    });
    expect(certify(io).ok).toBe(true);
    expect(steps).toEqual([0, 0, 0, 0]);
    expect(io.turn.slept).toEqual([TURN.settle, TURN.every, TURN.every, TURN.every]);
    expect(io.said).toEqual(['certify: waiting for its turn, 1 run ahead. Running now: /work/other']);
    expect(io.ran).toEqual(['lint', 'typecheck', 'unit', 'build', 'load', 'play', 'frame']);
    expect(io.turn.list()).toEqual([]);
  });
  it('says so again when the run ahead changes', () => {
    const io = standIn({
      queue: { [OTHER_RUN]: other(), '2000-60.json': { pid: 60, worktree: '/work/third' } },
      waiting(run, times) {
        if (times === 2) run.turn.tickets.delete(OTHER_RUN);
        if (times === 3) run.turn.tickets.delete('2000-60.json');
      },
    });
    certify(io);
    expect(io.said).toEqual([
      'certify: waiting for its turn, 2 runs ahead. Running now: /work/other',
      'certify: waiting for its turn, 1 run ahead. Running now: /work/third',
    ]);
  });
  it('names the process when the ticket ahead cannot be read', () => {
    const io = standIn({ queue: { [OTHER_RUN]: null }, waiting: (run, times) => times === 2 && run.turn.tickets.delete(OTHER_RUN) });
    certify(io);
    expect(io.said).toEqual(['certify: waiting for its turn, 1 run ahead. Running now: process 50']);
  });
  it('goes in the order the runs joined: by number, then by process for two that joined in the same millisecond', () => {
    expect(queued(['3000-7.json', '1000-50.json', 'notes.txt', '3000-5.json', '1000-50.json.tmp']).map((t) => t.name)).toEqual(['1000-50.json', '3000-5.json', '3000-7.json']);
  });
  it('joins after every run already there, even when the clock is behind their numbers', () => {
    const late = '9999999-60.json';
    const io = standIn({ queue: { [late]: { pid: 60, worktree: '/work/third' } }, waiting: (run, times) => times === 2 && run.turn.tickets.delete(late) });
    certify(io);
    expect(io.turn.wrote).toEqual([`10000000-${ME}.json`]);
    expect(io.said).toHaveLength(1);
  });
  it('does not wait for a run that joined after it', () => {
    const io = standIn({ waiting: (run) => run.turn.tickets.set('99999999-60.json', { pid: 60, worktree: '/work/third' }) });
    expect(certify(io).ok).toBe(true);
    expect(io.said).toEqual([]);
    expect(io.turn.list()).toEqual(['99999999-60.json']); // and leaves that run's ticket alone
  });
  it('clears the ticket of a run that was killed, so a dead run never holds the queue', () => {
    const io = standIn({ queue: { [OTHER_RUN]: other() }, dead: [50] });
    expect(certify(io).ok).toBe(true);
    expect(io.said).toEqual([]);
    expect(io.turn.slept).toEqual([TURN.settle]);
    expect(io.turn.list()).toEqual([]);
  });
  it('puts its ticket back at the same number if it is taken away while it waits', () => {
    const io = standIn({
      queue: { [OTHER_RUN]: other() },
      waiting(run, times) {
        if (times === 1) run.turn.tickets.delete(run.turn.wrote[0]);
        if (times === 3) run.turn.tickets.delete(OTHER_RUN);
      },
    });
    expect(certify(io).ok).toBe(true);
    expect(io.turn.wrote).toHaveLength(2);
    expect(io.turn.wrote[1]).toBe(io.turn.wrote[0]);
  });
  it('gives its ticket back when a step fails', () => {
    const io = standIn({ fail: 'unit' });
    expect(certify(io).ok).toBe(false);
    expect(io.turn.wrote).toHaveLength(1);
    expect(io.turn.list()).toEqual([]);
  });
  it('gives its ticket back when a step throws', () => {
    const io = standIn({ during: () => { throw new Error('npm is missing'); } });
    expect(() => certify(io)).toThrow('npm is missing');
    expect(io.turn.list()).toEqual([]);
  });
  it('never joins for a worktree that is not clean or a branch of prose alone: both are answered at once', () => {
    const untidy = standIn({ porcelain: '?? p.mjs', queue: { [OTHER_RUN]: other() } });
    expect(certify(untidy).ok).toBe(false);
    const prose = standIn({ changed: PROSE, queue: { [OTHER_RUN]: other() } });
    expect(certify(prose).ok).toBe(true);
    for (const io of [untidy, prose]) {
      expect(io.turn.wrote).toEqual([]);
      expect(io.turn.slept).toEqual([]);
    }
  });
  it('tests what the worktree holds when its turn comes: a file changed during the wait is refused then, with no step run', () => {
    const io = standIn({
      queue: { [OTHER_RUN]: other() },
      waiting(run, times) {
        if (times < 2) return;
        run.porcelain = ' M src/game.ts';
        run.turn.tickets.delete(OTHER_RUN);
      },
    });
    const result = certify(io);
    expect(result.ok).toBe(false);
    expect(result.message).toContain('src/game.ts');
    expect(io.ran).toEqual([]);
    expect(io.turn.list()).toEqual([]);
  });
  it('records the tree as it is when its turn comes, not as it was when it joined', () => {
    const io = standIn({
      queue: { [OTHER_RUN]: other() },
      waiting(run, times) {
        if (times < 2) return;
        run.tree = OTHER; // a commit made while it waited
        run.turn.tickets.delete(OTHER_RUN);
      },
    });
    expect(certify(io).record.tree).toBe(OTHER);
  });
  it('is only for the run: posting never joins or waits', () => {
    const io = standIn({ saved: { tree: TREE, unit: { passed: true, seconds: { unit: 40 }, tests: 5210 } }, queue: { [OTHER_RUN]: other() } });
    expect(post(io).ok).toBe(true);
    expect(io.turn.wrote).toEqual([]);
    expect(io.turn.slept).toEqual([]);
    expect(io.turn.list()).toEqual([OTHER_RUN]);
  });
  it('takes a ticket as live only while its process is node running this file as a run', () => {
    const ps = (stdout, status = 0) => ({ status, stdout: `${stdout}\n` });
    for (const command of ['node tools/certify.mjs', '/opt/homebrew/bin/node /work/mine/tools/certify.mjs', 'node tools/certify.mjs run', 'node --no-warnings tools/certify.mjs']) {
      expect(stillARun(ps(command)), command).toBe(true);
    }
    // The number has gone to something else since, or to another of this file's commands, which never queue.
    for (const command of ['node tools/certify.mjs post', 'node tools/certify.mjs check 1774', 'vim tools/certify.mjs', "zsh -c 'node tools/certify.mjs'", 'node tools/smoke.mjs', '']) {
      expect(stillARun(ps(command)), command).toBe(false);
    }
    expect(stillARun(ps('', 1))).toBe(false); // no such process
  });
  it('takes a run as still going when ps itself could not be run, so a loaded Mac never lets two go at once', () => {
    expect(stillARun({ status: null, stdout: '', error: new Error('spawnSync ps EAGAIN') })).toBe(true);
    expect(stillARun({ status: null, stdout: '', signal: 'SIGKILL' })).toBe(true);
    expect(stillARun({ status: 2, stdout: '' })).toBe(true);
  });
  it('hands back what removes its own ticket and nothing else in the folder', () => {
    const io = standIn({ queue: { 'notes.txt': 'not a ticket' } });
    const giveBack = takeTurn(io);
    expect(io.turn.list()).toEqual(['notes.txt', ...io.turn.wrote]);
    giveBack();
    expect(io.turn.list()).toEqual(['notes.txt']);
  });
});

suite('the statuses', () => {
  const record = { tree: TREE, head: HEAD, unit: { passed: true, tests: 5210, seconds: { unit: 27 } }, smoke: { passed: true, seconds: { build: 4, load: 31, play: 96 } } };

  it('start with the tree, then say what ran', () => {
    expect(describe(TREE, 'unit', record.unit)).toBe(`tree ${TREE} 5210 tests in 27 s`);
    expect(describe(TREE, 'smoke', record.smoke)).toBe(`tree ${TREE} build 4 s, load 31 s, play 96 s`);
  });
  it('fit in the 140 characters GitHub keeps, with the whole tree, however long the run', () => {
    const long = describe(TREE, 'unit', { tests: '9'.repeat(200), seconds: { unit: 27 } });
    expect(long.length).toBe(DESCRIPTION_MAX);
    expect(long.startsWith(`tree ${TREE} 999`)).toBe(true);
    const parts = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`part${i}`, 99999]));
    expect(describe(TREE, 'smoke', { seconds: parts }).length).toBe(DESCRIPTION_MAX);
  });
  it('are one for each part that passed', () => {
    expect(toPost(record, TREE).map((s) => s.context)).toEqual([CONTEXTS.unit, CONTEXTS.smoke]);
  });
  it('leave out a part that did not run or did not pass', () => {
    expect(toPost({ tree: TREE, unit: record.unit }, TREE).map((s) => s.context)).toEqual(['local/unit']);
    expect(toPost({ tree: TREE, unit: record.unit, smoke: { passed: false, seconds: {} } }, TREE).map((s) => s.context)).toEqual(['local/unit']);
    expect(toPost(null, TREE)).toEqual([]);
  });
  it('are never posted from a record for another tree', () => {
    expect(toPost(record, OTHER)).toEqual([]);
    const io = standIn({ tree: OTHER, saved: record });
    const result = post(io);
    expect(result.ok).toBe(false);
    expect(result.message).toContain('no passing record');
    expect(io.posted).toEqual([]);
  });
  it('are posted on HEAD from the record for its tree', () => {
    const io = standIn({ saved: record });
    expect(post(io).ok).toBe(true);
    expect(io.posted).toEqual([
      { sha: HEAD, context: 'local/unit', description: `tree ${TREE} 5210 tests in 27 s` },
      { sha: HEAD, context: 'local/smoke', description: `tree ${TREE} build 4 s, load 31 s, play 96 s` },
    ]);
  });
  it('wait for the push: nothing is posted on a commit GitHub does not have', () => {
    const io = standIn({ saved: record, onGitHub: false });
    const result = post(io);
    expect(result.ok).toBe(false);
    expect(result.message).toContain('Push first');
    expect(io.posted).toEqual([]);
  });
});

// Reading the certificate in CI (#1523).
const OWNER = 'farmer';
const status = (context, { state = 'success', by = OWNER, tree = TREE, at = '2026-12-02T10:00:00Z' } = {}) => ({
  context, state, creator: { login: by }, created_at: at, description: `tree ${tree} 5210 tests in 31 s`,
});
const both = (opts) => [status(CONTEXTS.unit, opts), status(CONTEXTS.smoke, opts)];
const judge = (statuses, files = ['src/game.ts']) => verdict({ files, statuses, owner: OWNER, tree: TREE });

/** A stand-in for gh and git in `check`: `arrive` is the statuses each look sees in turn, the last one kept for every look after. */
function checkIo({ files = ['src/game.ts'], action = 'synchronize', arrive = [[]] } = {}) {
  const io = {
    action,
    looks: 0,
    slept: 0,
    files: async () => files,
    head: async () => HEAD,
    owner: async () => OWNER,
    tree: async () => TREE,
    statuses: async (sha) => {
      expect(sha).toBe(HEAD);
      return arrive[Math.min(io.looks++, arrive.length - 1)];
    },
    sleep: async (ms) => {
      io.slept += ms;
    },
  };
  return io;
}

suite('the verdict', () => {
  it('is certified for a success posted by the owner for the merge\'s tree', () => {
    const v = judge(both());
    expect(v.unit.certified).toBe(true);
    expect(v.smoke.certified).toBe(true);
    expect(v.unit.why).toContain(OWNER);
  });
  it('is not certified with no status', () => {
    const v = judge([]);
    expect(v.unit).toEqual({ certified: false, why: 'no local/unit status on the head commit' });
    expect(v.smoke.certified).toBe(false);
  });
  it('is not certified for a failed status', () => {
    expect(judge(both({ state: 'failure' })).unit.why).toBe('the newest local/unit is failure');
  });
  it('is not certified for a status from another account', () => {
    const v = judge(both({ by: 'someone-else' }));
    expect(v.unit.certified).toBe(false);
    expect(v.unit.why).toContain('someone-else');
  });
  it('is not certified for a tree that is not the merge\'s, as a branch not rebased on main has', () => {
    const v = judge(both({ tree: OTHER }));
    expect(v.unit.certified).toBe(false);
    expect(v.smoke.why).toContain(`for tree ${OTHER}, not the merge's ${TREE}`);
  });
  it('takes the newest: an older success under a newer failure is not certified, in whatever order they come', () => {
    const old = status(CONTEXTS.unit, { at: '2026-12-02T09:00:00Z' });
    const failed = status(CONTEXTS.unit, { state: 'failure', at: '2026-12-02T09:30:00Z' });
    expect(judge([old, failed]).unit.certified).toBe(false);
    expect(judge([failed, old]).unit.certified).toBe(false);
    expect(judge([status(CONTEXTS.unit, { state: 'failure', at: '2026-12-02T08:00:00Z' }), old]).unit.certified).toBe(true);
  });
  it('is judged for each part alone', () => {
    const v = judge([status(CONTEXTS.unit)]);
    expect(v.unit.certified).toBe(true);
    expect(v.smoke.certified).toBe(false);
  });
});

suite('a full run, whatever the certificate says', () => {
  const forced = ['.github/workflows/test.yml', '.github/actions/audio/action.yml', 'package.json', 'package-lock.json', 'mise.toml', 'tools/certify.mjs'];
  for (const path of forced) {
    it(`for a PR that changes ${path}`, () => {
      const v = judge(both(), ['src/game.ts', path]);
      expect(v.unit.certified).toBe(false);
      expect(v.smoke.certified).toBe(false);
      expect(v.unit.why).toBe(`the PR changes ${path}, so it runs in full`);
    });
  }
  it('covers every path FULL_RUN names, and nothing that only looks like one', () => {
    expect(forcesFull(forced).length).toBe(forced.length);
    expect(FULL_RUN.every((f) => forcesFull([f.endsWith('/') ? `${f}x` : f]).length === 1)).toBe(true);
    expect(forcesFull(['tools/certifyNotes.mjs', 'src/package.json', 'docs/.github/x', 'tools/ciChanges.mjs'])).toEqual([]);
  });
  it('for a Dependabot PR, which changes the package files and has no certificate', () => {
    const v = judge([], ['package.json', 'package-lock.json']);
    expect(v.unit.certified).toBe(false);
    expect(v.smoke.certified).toBe(false);
    expect(v.unit.why).toContain('package.json, package-lock.json');
  });
});

suite('the check', () => {
  it('waits on a push to an open PR for a certificate posted late, a look every 5 s', async () => {
    const io = checkIo({ arrive: [[], [], both()] });
    const v = await check(io);
    expect(v.unit.certified).toBe(true);
    expect(io.looks).toBe(3);
    expect(io.slept).toBe(2 * WAIT.every);
  });
  it('gives up after 20 s with none', async () => {
    const io = checkIo();
    const v = await check(io);
    expect(v.unit.certified).toBe(false);
    expect(io.slept).toBe(WAIT.for);
    expect(io.looks).toBe(WAIT.for / WAIT.every + 1);
  });
  it('looks once on any other event', async () => {
    for (const action of ['opened', 'reopened', 'labeled', '']) {
      const io = checkIo({ action });
      expect((await check(io)).unit.certified).toBe(false);
      expect(io.looks).toBe(1);
      expect(io.slept).toBe(0);
    }
  });
  it('does not wait once it has a status, even a failed one', async () => {
    const io = checkIo({ arrive: [both({ state: 'failure' })] });
    await check(io);
    expect(io.slept).toBe(0);
  });
  it('does not wait for a part the PR does not need', async () => {
    const io = checkIo({ files: ['tests/certify.test.js'], arrive: [[status(CONTEXTS.unit)]] });
    const v = await check(io);
    expect(v.unit.certified).toBe(true);
    expect(io.slept).toBe(0);
  });
  it('throws when the file list fails to load, rather than judging an empty list that forces no full run', async () => {
    const io = checkIo({ arrive: [both()] });
    io.files = async () => {
      throw new Error('gh api failed');
    };
    await expect(check(io)).rejects.toThrow('gh api failed');
  });
  it('does not wait for a PR that runs in full', async () => {
    const io = checkIo({ files: ['.github/workflows/test.yml'] });
    await check(io);
    expect(io.slept).toBe(0);
  });
});

suite('what the Changes job puts out', () => {
  it('is the two verdicts as true or false, and the summary as a many-line value', () => {
    const text = outputs(judge([status(CONTEXTS.unit)]));
    const [unit, smoke, open, ...rest] = text.split('\n');
    expect(unit).toBe('unit_certified=true');
    expect(smoke).toBe('smoke_certified=false');
    const mark = open.replace('certified_summary<<', '');
    expect(rest.at(-1)).toBe(mark);
    expect(rest.slice(0, -1).join('\n')).toContain('| local/unit |');
  });
  it('summarises each certified status: its description, who posted it and when', () => {
    const text = summary(judge(both()));
    expect(text).toContain(`| local/unit | tree ${TREE} 5210 tests in 31 s | ${OWNER} | 2026-12-02T10:00:00Z |`);
    expect(text).toContain('| local/smoke |');
    expect(summary(judge([]))).toBe('');
  });
});

suite("the frame's time (#1899)", () => {
  /** A stand-in for the frame step alone: `branchMs` the branch's ms a frame at every spot, one number a measurement in turn; main's is 20. */
  const frameIo = ({ branchMs = [20], cpu = 0, body = '' } = {}) => {
    const io = standIn();
    let n = 0;
    io.measureFrame = (which) => {
      io.measured.push(which);
      const ms = which === 'main' ? 20 : branchMs[Math.min(n++, branchMs.length - 1)];
      return { spots: Object.fromEntries(['spawn', 'yard', 'village'].map((spot) => [spot, { ms, worstMs: ms, stages: [['drawing', 10], ['farm features', ms - 10]] }])) };
    };
    io.othersCpu = () => cpu;
    io.issueBody = () => body;
    return io;
  };

  it('measures main and the branch once and passes the same frame, with no table', () => {
    const io = frameIo();
    const r = frameStep(io);
    expect(r.code).toBe(0);
    expect(io.measured).toEqual(['main', 'branch']);
    expect(r.frame).toMatchObject({ busy: false, failures: [], table: '' });
    expect(r.frame.main.spawn.ms).toBe(20);
  });

  it('measures a slower branch once more, and fails naming the spot and the stage when it is slower again', () => {
    const io = frameIo({ branchMs: [26, 26] });
    const r = frameStep(io);
    expect(io.measured).toEqual(['main', 'branch', 'main', 'branch']);
    expect(r.code).toBe(1);
    expect(r.why).toMatch(/^spawn: 26\.0 ms a frame as the laptop against main's 20\.0, 30% slower/);
    expect(r.why).toContain('"farm features" grew most, 6.00 ms');
    expect(io.reported.join('\n')).toContain('measuring once more before it counts');
  });

  it('passes when the second measurement is within the noise, and keeps what the first found', () => {
    const r = frameStep(frameIo({ branchMs: [26, 20.2] }));
    expect(r.code).toBe(0);
    expect(r.frame.firstFailures).toHaveLength(3);
  });

  it('only reports on a busy Mac too noisy to judge', () => {
    const r = frameStep(frameIo({ branchMs: [26], cpu: 900 }));
    expect(r.code).toBe(0);
    expect(r.frame.busy).toBe(true);
    expect(r.frame.notes[0]).toMatch(/not failed: the Mac was busy/);
  });

  it("allows what the issue's Cost: line names", () => {
    const r = frameStep(frameIo({ branchMs: [26], body: 'Cost: the sheep 8 ms a frame as the laptop; built before play.' }));
    expect(r.code).toBe(0);
    expect(r.frame.allowMs).toBe(8);
  });

  it('keeps the table for the PR when the frame moved beyond the noise, and fails the run with the step', () => {
    const quicker = frameIo({ branchMs: [15] });
    const r = frameStep(quicker);
    expect(r.frame.table).toMatch(/^\| Spot \|/);
    expect(r.frame.table).toContain('20.0 → 15.0');
    const io = standIn({ fail: 'frame' });
    const result = certify(io);
    expect(result.ok).toBe(false);
    expect(result.message).toMatch(/^certify: frame failed \(spawn: 40\.0 ms/);
    expect(io.saved).toBe(null);
  });

  it('prints the table from the record for the PR body, and nothing when the frame did not move', () => {
    const io = standIn({ saved: { tree: TREE, frame: { table: '| Spot |' } } });
    expect(table(io).message).toBe('### The frame as the laptop, main → this branch\n\n| Spot |');
    io.saved = { tree: TREE, frame: { table: '' } };
    expect(table(io)).toEqual({ ok: true, message: '' });
    io.saved = null;
    expect(table(io).ok).toBe(false);
  });

  it("counts the CPU of every process outside the run's own tree", () => {
    const ps = ' 1 0 10.0\n 50 1 120.5\n 100 1 5.0\n 101 100 300.0\n 102 101 80.0\n 7 1 30\n';
    expect(othersCpu(ps, 100)).toBeCloseTo(160.5);
  });
});

suite('ready before the queue, and the likeliest failures first', () => {
  const ORDERED = { first: ['tests/keyWords.test.js'], alone: ['tests/beltLaidAhead.test.js'] };
  const needsRecheck = { issue: { labels: ['🌾 world'], body: '', comments: [] }, lines: 5, since: '2026-12-30T10:00:00Z' };

  it('refuses a branch behind main or not rechecked at once, with no ticket taken and nothing run', () => {
    for (const set of [(io) => (io.late = 2), (io) => (io.review = needsRecheck)]) {
      const io = standIn();
      set(io);
      expect(certify(io).ok).toBe(false);
      expect([io.ran, io.turn.wrote, io.logged]).toEqual([[], [], []]);
    }
  });
  it('refuses when main moved while it waited its turn, before any step', () => {
    const io = standIn();
    let asked = 0;
    io.behind = () => (asked++ ? 1 : 0);
    expect(certify(io).message).toContain('Rebase first');
    expect(io.ran).toEqual([]);
    expect(io.turn.tickets.size).toBe(0);
  });
  const passedJustNow = { at: new Date(0).toISOString(), waited: 0, seconds: 60, result: 'passed', head: 'abc', worktree: '/farm/other' };
  it('lets a branch that has just passed merge first, and then asks for the rebase with nothing run', () => {
    const io = standIn();
    io.logged.push(passedJustNow);
    io.behind = () => (io.turn.slept.length > 3 ? 1 : 0);
    expect(certify(io).message).toContain('Rebase first');
    expect(io.ran).toEqual([]);
    expect(io.said.join()).toContain('waiting for /farm/other to merge');
    expect(io.turn.tickets.size).toBe(0);
  });
  it('waits no longer than it has, and not at all once that branch is in main', () => {
    const late = standIn();
    late.logged.push(passedJustNow);
    expect(certify(late).ok).toBe(true);
    const merged = standIn();
    merged.logged.push(passedJustNow);
    merged.inMain = () => true;
    expect(certify(merged).ok).toBe(true);
    expect(merged.turn.slept).toHaveLength(1); // the queue's own settling
  });
  it('stops before the next step when main moves while it runs, and records nothing', () => {
    const io = standIn();
    io.behind = () => (io.ran.includes('unit') ? 3 : 0);
    const out = certify(io);
    expect(out.ok).toBe(false);
    expect(out.message).toContain('Rebase first');
    expect(out.message).toContain('stopped before');
    expect(io.ran.at(-1)).toBe('unit');
    expect(io.saved).toBeFalsy();
    expect(io.turn.tickets.size).toBe(0);
    expect(io.logged).toHaveLength(1);
  });
  it('stops at the first tests when one fails, keeps which for the next run, and names them in the log', () => {
    const io = standIn({ fail: 'first' });
    io.ordered = ORDERED;
    expect(certify(io).message).toContain('first failed');
    expect(io.ran).toEqual(['lint', 'typecheck', 'first']);
    expect(io.failedBefore).toEqual(['tests/broken.test.js']);
    expect(io.logged[0].tests).toEqual(['tests/broken.test.js']);
  });
  it('counts the tests of all three steps once passed, and forgets what failed before', () => {
    const io = standIn();
    io.ordered = ORDERED;
    expect(certify(io).ok).toBe(true);
    expect(io.ran.slice(2, 5)).toEqual(['first', 'unit', 'alone']);
    expect(io.saved.unit.tests).toBe(3 * 5210);
    expect(io.failedBefore).toEqual([]);
  });
  it('keeps each file in the step it was in when it starts again on the same commit, so none falls between two', () => {
    const io = standIn({ fail: 'unit' });
    io.ordered = ORDERED;
    certify(io);
    io.fail = '';
    io.ran = [];
    io.ordered = { first: [], alone: [] };
    expect(certify(io).ok).toBe(true);
    expect(io.ran.slice(0, 2)).toEqual(['unit', 'alone']);
    expect(io.args.unit).toContain('tests/keyWords.test.js');
  });
});
