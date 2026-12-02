import { describe as suite, expect, it } from 'vitest';
import {
  CONTEXTS, DESCRIPTION_MAX, FULL_RUN, WAIT, certify, check, describe, dirty, envFor, forcesFull, outputs, partsNeeded, post, steps, summary, toPost, verdict,
} from '../tools/certify.mjs';

const TREE = 'a'.repeat(40);
const OTHER = 'b'.repeat(40);
const HEAD = 'c'.repeat(40);
// Prose nothing in CI reads. Not a Markdown file by name: tests/ciChanges.test.js takes any it finds named in a test as one the tests read.
const PROSE = ['.claude/settings.json', '.claude/commands/notes.txt'];

/** A stand-in for git, npm, gh and the record: `changed` is the branch's files, `porcelain` what git status prints, `fail` the step that fails. */
function standIn({ changed = ['src/game.js'], porcelain = '', fail = '', tree = TREE, saved = null, onGitHub = true, during = () => {} } = {}) {
  const io = {
    ran: [],
    posted: [],
    saved,
    tree,
    porcelain,
    clock: 0,
    unitJson: '/tmp/unit.json',
    git(args) {
      if (args[0] === 'status') return io.porcelain;
      if (args[0] === 'diff') return changed.join('\n');
      return args[1] === 'HEAD' ? HEAD : io.tree;
    },
    now: () => (io.clock += 1500),
    exec(step) {
      io.ran.push(step.name);
      during(io, step);
      return step.name === fail ? 1 : 0;
    },
    unitTests: () => 5210,
    save(record) {
      io.saved = record;
    },
    load: () => io.saved,
    onGitHub: () => onGitHub,
    status(sha, status) {
      io.posted.push({ sha, ...status });
    },
  };
  return io;
}

suite('which parts a change needs', () => {
  it('runs both for a change to the game', () => {
    expect(partsNeeded(['src/game.js', 'docs/game.md'])).toEqual({ unit: true, smoke: true });
  });
  it('runs the unit tests alone for a change that cannot reach the game', () => {
    expect(partsNeeded(['tests/certify.test.js'])).toEqual({ unit: true, smoke: false });
    expect(partsNeeded(['CLAUDE.md', 'docs/glossary.md'])).toEqual({ unit: true, smoke: false });
  });
  it('runs nothing for prose alone', () => {
    expect(partsNeeded(PROSE)).toEqual({ unit: false, smoke: false });
  });
  it('runs what CI runs, in the order its jobs do, with the smoke test on the build and then on the dev server', () => {
    const list = steps({ unit: true, smoke: true }, '/tmp/unit.json');
    expect(list.map((s) => s.name)).toEqual(['unit', 'build', 'load', 'play']);
    expect(list[0].args).toEqual(['test', '--', '--reporter=default', '--reporter=json', '--outputFile.json=/tmp/unit.json']);
    expect(list[1].args).toEqual(['run', 'build']);
    expect(envFor(list[2])).toStrictEqual({ SMOKE_PART: 'load' });
    expect(envFor(list[3])).toStrictEqual({ SMOKE_PART: 'play', SMOKE_DEV: '1' });
    expect(steps({ unit: true, smoke: false }).map((s) => s.name)).toEqual(['unit']);
    expect(steps({ unit: false, smoke: false })).toEqual([]);
  });
  it('runs the smoke test as CI does whatever is set in the shell: no shorter phases, other set-up, slowed CPU or dev server for the load', () => {
    const shell = { PATH: '/bin', CHROME_PATH: '/chrome', SMOKE_SECONDS: '10', SMOKE_QUERY: 'seed=1', SMOKE_CPU_THROTTLE: '6', SMOKE_DEV: '1', SMOKE_PART: 'play' };
    const [, build, load, play] = steps({ unit: true, smoke: true });
    expect(envFor(load, shell)).toStrictEqual({ PATH: '/bin', CHROME_PATH: '/chrome', SMOKE_PART: 'load' });
    expect(envFor(play, shell)).toStrictEqual({ PATH: '/bin', CHROME_PATH: '/chrome', SMOKE_PART: 'play', SMOKE_DEV: '1' });
    expect(envFor(build, shell)).toStrictEqual(shell);
  });
});

suite('a worktree that is not clean', () => {
  it('lists every uncommitted and untracked file', () => {
    expect(dirty(' M src/game.js\n?? notes.txt\nA  tools/new.mjs\n')).toEqual(['src/game.js', 'notes.txt', 'tools/new.mjs']);
    expect(dirty('')).toEqual([]);
  });
  it('is refused before anything runs, naming the files', () => {
    const io = standIn({ porcelain: '?? notes.txt\n M src/game.js\n' });
    const result = certify(io);
    expect(result.ok).toBe(false);
    expect(result.message).toContain('notes.txt');
    expect(result.message).toContain('src/game.js');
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
    expect(io.ran).toEqual(['unit', 'build', 'load', 'play']);
    expect(io.saved).toMatchObject({
      tree: TREE,
      head: HEAD,
      unit: { passed: true, tests: 5210, seconds: { unit: 2 } },
      smoke: { passed: true, seconds: { build: 2, load: 2, play: 2 } },
    });
  });
  it('runs the unit tests alone, and records no smoke part, for a change that cannot reach the game', () => {
    const io = standIn({ changed: ['tests/certify.test.js'] });
    expect(certify(io).ok).toBe(true);
    expect(io.ran).toEqual(['unit']);
    expect(io.saved.smoke).toBeUndefined();
  });
  it('runs and records nothing for prose alone', () => {
    const io = standIn({ changed: PROSE });
    expect(certify(io).ok).toBe(true);
    expect(io.ran).toEqual([]);
    expect(io.saved).toBe(null);
  });
  it.each(['unit', 'build', 'load', 'play'])('stops at %s if it fails, and records nothing', (fail) => {
    const io = standIn({ fail });
    const result = certify(io);
    expect(result.ok).toBe(false);
    expect(result.message).toContain(`${fail} failed`);
    expect(io.ran.at(-1)).toBe(fail);
    expect(io.saved).toBe(null);
  });
  it('records nothing if a file changed while it ran', () => {
    const io = standIn({ during: (inner, step) => step.name === 'play' && (inner.porcelain = ' M src/game.js\n') });
    const result = certify(io);
    expect(result.ok).toBe(false);
    expect(result.message).toContain('src/game.js');
    expect(io.saved).toBe(null);
  });
  it('records nothing if HEAD moved while it ran', () => {
    const io = standIn({ during: (inner, step) => step.name === 'play' && (inner.tree = OTHER) });
    expect(certify(io).ok).toBe(false);
    expect(io.saved).toBe(null);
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
const judge = (statuses, files = ['src/game.js']) => verdict({ files, statuses, owner: OWNER, tree: TREE });

/** A stand-in for gh and git in `check`: `arrive` is the statuses each look sees in turn, the last one kept for every look after. */
function checkIo({ files = ['src/game.js'], action = 'synchronize', arrive = [[]] } = {}) {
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
      const v = judge(both(), ['src/game.js', path]);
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
