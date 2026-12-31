// What a certified run asks before it joins the queue, and which tests it runs first and last (tools/certifyOrder.mjs).
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ALONE, LANDING_MS, behindRefusal, failedFiles, landing, order, recheckRefusal, wholeSource } from '../tools/certifyOrder.mjs';
import { TEST_STEPS, describe as said, steps } from '../tools/certify.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const TESTS = ['tests/a.test.js', 'tests/b.test.js', 'tests/dressed.test.js', 'tests/words.test.js', ...ALONE];

describe('the tests that run first and last', () => {
  it('puts the changed, the ones that failed before and the whole-source ones first, and nothing the run leaves out or that is not there', () => {
    const got = order({
      tests: TESTS, changed: ['src/game.ts', 'tests/b.test.js', 'tests/gone.test.js'], failed: ['tests/a.test.js', 'tests/dressed.test.js'],
      whole: ['tests/words.test.js', 'tests/b.test.js'], leftOut: ['tests/dressed.test.js'],
    });
    expect(got).toEqual({ first: ['tests/a.test.js', 'tests/b.test.js', 'tests/words.test.js'], alone: ALONE });
  });
  it('keeps the ones that measure real time to themselves, changed or failed before, and leaves them out with the rest', () => {
    expect(order({ tests: TESTS, changed: [ALONE[0]], failed: [ALONE[1]] })).toEqual({ first: [], alone: ALONE });
    expect(order({ tests: TESTS, changed: [], leftOut: ALONE }).alone).toEqual([]);
    for (const file of ALONE) expect(existsSync(`${ROOT}${file}`), file).toBe(true);
  });
  it('finds a test that reads the whole source by itself or through a helper, and no other', () => {
    const files = {
      'tests/a.test.js': "for (const f of sourceFiles('src')) check(f);",
      'tests/b.test.js': "import { words } from './helpers/words.js';",
      'tests/dressed.test.js': "import { girl } from './helpers/girl.js';",
      'tests/helpers/words.js': "sourceFiles('src')",
      'tests/helpers/girl.js': 'new Girl()',
    };
    expect(wholeSource(Object.keys(files).slice(0, 3), (path) => files[path])).toEqual(['tests/a.test.js', 'tests/b.test.js']);
  });
  it('runs every file in exactly one step: what the first and last run, the rest leaves out', () => {
    const list = steps({ unit: true, smoke: true }, '/tmp/unit.json', ['tests/dressed.test.js'], { first: ['tests/a.test.js'], alone: [ALONE[0]] });
    expect(list.map((step) => step.name)).toEqual(['lint', 'typecheck', 'first', 'unit', 'alone', 'build', 'load', 'play', 'frame']);
    const args = Object.fromEntries(list.map((step) => [step.name, step.args]));
    const out = args.unit.filter((_, i) => args.unit[i - 1] === '--exclude');
    expect(out).toEqual(['tests/dressed.test.js', 'tests/a.test.js', ALONE[0]]);
    expect(args.first.slice(-1)).toEqual(['tests/a.test.js']);
    expect(args.first).not.toContain('--exclude');
    expect(args.alone.slice(-2)).toEqual(['--no-file-parallelism', ALONE[0]]);
    expect(TEST_STEPS.every((name) => args[name].includes('--outputFile.json=/tmp/unit.json'))).toBe(true);
  });
  it('names the real whole-source tests from the real files', () => {
    const ran = spawnSync(process.execPath, [`${ROOT}tools/certifyFirst.mjs`], { input: JSON.stringify({ changed: [], failed: [], leftOut: [] }), encoding: 'utf8' });
    const got = JSON.parse(ran.stdout);
    for (const name of ['keyWords', 'glossary', 'kitCatalogue', 'kitsByThing', 'undefinedNames']) expect(got.first).toContain(`tests/${name}.test.js`);
    expect(got.alone).toEqual(ALONE);
  });
  it('gives the time of all three steps in the status', () => {
    expect(said('t', 'unit', { tests: 9, seconds: { lint: 5, first: 25, unit: 200, alone: 10 } })).toBe('tree t 9 tests in 235 s');
  });
  it('reads the files that failed from Vitest\'s results, for the next run to start with', () => {
    const json = { testResults: [{ name: '/w/tests/b.test.js', status: 'failed' }, { name: '/w/tests/a.test.js', status: 'passed' }] };
    expect(failedFiles(json, '/w')).toEqual(['tests/b.test.js']);
    expect(failedFiles(null, '/w')).toEqual([]);
  });
});

describe('what is asked before the queue', () => {
  const since = '2026-12-30T10:00:00+00:00';
  const count = (createdAt) => ({ body: 'Recheck count: 2 fix, 0 ask, 1 nit; 2 fixes agreed; built on claude-opus-5-6.', createdAt });
  const issue = (over = {}) => ({ labels: ['🐛 bug'], body: 'Every: none, because it is one piece.', comments: [], ...over });

  it('refuses a branch behind origin/main, and not one that holds it all or could not be asked', () => {
    expect(behindRefusal(3)).toContain('origin/main has 3 commits this branch doesn\'t');
    expect(behindRefusal(1)).toContain('1 commit this');
    expect([behindRefusal(0), behindRefusal(null)]).toEqual(['', '']);
  });
  it('refuses an item that needs its recheck and has none: a world or vehicle label, an Every: line or a long diff', () => {
    expect(recheckRefusal({ issue: issue({ labels: ['🐛 bug', '🌾 world'] }), lines: 5, since })).toContain('labelled 🌾 world');
    expect(recheckRefusal({ issue: issue({ labels: ['🏍️ vehicles'] }), lines: 5, since })).toContain('labelled 🏍️ vehicles');
    expect(recheckRefusal({ issue: issue({ body: 'x\nEvery: `grep -r foo src`' }), lines: 5, since })).toContain('an Every: line');
    expect(recheckRefusal({ issue: issue(), lines: 151, since })).toContain('changes 151 lines');
  });
  it('lets through a short item that needs none, and a branch of no issue', () => {
    expect(recheckRefusal({ issue: issue(), lines: 150, since })).toBe('');
    expect(recheckRefusal({ issue: null })).toBe('');
  });
  it('takes the count line on the issue as the proof, but not one from before this branch was begun', () => {
    const world = (at) => ({ issue: issue({ labels: ['🌾 world'], comments: [{ body: 'Done', createdAt: at }, count(at)] }), lines: 5, since });
    expect(recheckRefusal(world('2026-12-30T12:00:00Z'))).toBe('');
    expect(recheckRefusal(world('2026-12-29T12:00:00Z'))).toContain('needs a recheck');
  });
});

describe('a branch about to merge', () => {
  const line = { at: '2026-12-31T18:00:00.000Z', waited: 60, seconds: 600, result: 'passed', head: 'abc', worktree: '/farm/a' };
  const ended = Date.parse(line.at) + 660_000;
  it('is the last to pass on another worktree, for a few minutes after it ended', () => {
    expect(landing([line], ended + 1000, '/farm/b')).toEqual({ worktree: '/farm/a', head: 'abc', until: ended + LANDING_MS });
    expect(landing([line], ended + LANDING_MS, '/farm/b')).toBe(null);
  });
  it('is never a run that failed or this worktree\'s own', () => {
    expect(landing([{ ...line, result: 'failed' }], ended, '/farm/b')).toBe(null);
    expect(landing([line], ended, '/farm/a')).toBe(null);
    expect(landing([], ended, '/farm/a')).toBe(null);
  });
});
