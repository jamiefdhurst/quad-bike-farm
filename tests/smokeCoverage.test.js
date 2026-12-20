import { describe, it, expect } from 'vitest';
import { FLOORS, bytesByFile, checkShares, closeToFloor, neverCalled, sharesOf, sourcePath, summaryMarkdown } from '../tools/smokeCoverage.mjs';
import { GIRL_ACTIONS_LEFT_OUT, PROMPTS_LEFT_OUT, VEHICLE_VERBS_LEFT_OUT } from '../tools/smokeActions.mjs';
import { VEHICLE_VERBS } from '../src/console/gameHost.ts';
import { girlActions } from '../src/debug/girlActions.ts';
import { SCENES } from '../src/debug/scenes.ts';
import { sourceFiles } from '../tools/sourceFiles.mjs';

const hostFiles = () => sourceFiles('src').filter((f) => /Host\.(js|ts)$/.test(f));

describe('what the smoke run reaches', () => {
  const MAP = '\n//# sourceMappingURL=data:application/json;base64,AAAA';
  const entry = (path, text, ranges) => ({ url: `http://localhost:5173/${path}?t=1`, text: text + MAP, ranges });

  it('counts the game\'s own files by their paths and leaves out everything else', () => {
    expect(sourcePath('http://localhost:5173/src/game.ts?t=12')).toBe('src/game.ts');
    expect(sourcePath('http://localhost:5173/node_modules/.vite/deps/three.js')).toBeNull();
    expect(sourcePath('http://localhost:5173/')).toBeNull();
    expect(sourcePath('not a url')).toBeNull();
  });

  it('measures the code, not the inline source map after it', () => {
    const text = 'x'.repeat(100);
    const bytes = bytesByFile([entry('src/game.ts', text, [{ start: 0, end: 40 }, { start: 90, end: 500 }])]);
    expect(bytes['src/game.ts']).toEqual({ covered: 50, total: 100 });
  });

  it('gives the share of all of src, of game.ts and of each host file', () => {
    const bytes = bytesByFile([
      entry('src/game.ts', 'x'.repeat(100), [{ start: 0, end: 50 }]),
      entry('src/npc/mindsHost.ts', 'x'.repeat(100), [{ start: 0, end: 100 }]),
      entry('src/npc/other.js', 'x'.repeat(200), []),
    ]);
    const shares = Object.fromEntries(sharesOf(bytes, { all: 0, 'src/game.ts': 0, hosts: {} }).map((s) => [s.name, s.share]));
    expect(shares).toEqual({ all: 37.5, 'src/game.ts': 50, 'src/npc/mindsHost.ts': 100 });
  });

  it('fails a share under its floor and says which, what it was and what to do', () => {
    const shares = [
      { name: 'all', label: 'all of src', share: 79.6 },
      { name: 'src/game.ts', label: 'src/game.ts', share: 55 },
      { name: 'src/npc/mindsHost.ts', label: 'src/npc/mindsHost.ts', share: 40, host: true },
    ];
    const floors = { all: 80, 'src/game.ts': 50, hosts: { 'src/npc/mindsHost.ts': 70 } };
    const { failures } = checkShares(shares, floors);
    expect(failures).toHaveLength(2);
    expect(failures[0]).toMatch(/all of src: the smoke run reached 79\.6% of it, under its floor of 80%/);
    expect(failures[0]).toMatch(/tools\/smokeActions\.mjs/);
    expect(failures[1]).toMatch(/src\/npc\/mindsHost\.ts: the smoke run reached 40\.0%/);
    expect(checkShares(shares, { ...floors, all: 79 }).failures).toHaveLength(1);
  });

  it('fails a host file that has no floor', () => {
    const shares = [{ name: 'src/world/newHost.js', label: 'src/world/newHost.js', share: 90, host: true }];
    expect(checkShares(shares, { all: 0, 'src/game.ts': 0, hosts: {} }).failures[0]).toMatch(/newHost\.js has no floor/);
  });

  it('names the biggest functions a run never called, from the gaps between what ran', () => {
    const body = (n) => `{ ${'x'.repeat(n)} }`;
    const parts = ['class Game {\n  ', `tea(e) ${body(400)}`, '\n  ', `async light(e) ${body(600)}`, '\n  ', `small() ${body(20)}`, '\n  ', `(n) => ${body(300)}`, '\n}'];
    const ranges = [];
    let at = 0;
    parts.forEach((p, i) => { if (i % 2 === 0) ranges.push({ start: at, end: at + p.length }); at += p.length; });
    const entries = [entry('src/game.ts', parts.join(''), ranges)];
    expect(neverCalled(entries, 'src/game.ts').map((f) => f.name)).toEqual(['light', 'tea', 'one at line 5 as served']);
    expect(neverCalled(entries, 'src/game.ts', { count: 1 })[0].share).toBeCloseTo((100 * parts[3].length) / at);
    expect(neverCalled(entries, 'src/npc/tea.ts')).toEqual([]);
  });

  it('says which shares are nearly at their floor, and what to reach, but not one under it, clear of it or near whole', () => {
    const rows = [
      { name: 'src/game.ts', label: 'src/game.ts', share: 79.6, floor: 79 },
      { name: 'under', label: 'under', share: 78.9, floor: 79 },
      { name: 'clear', label: 'clear', share: 80, floor: 79 },
      { name: 'whole', label: 'whole', share: 98.9, floor: 98 },
    ];
    const close = closeToFloor(rows, () => [{ name: 'handleTeaEvent', share: 2.04 }]);
    expect(close).toHaveLength(1);
    expect(close[0]).toMatch(/src\/game\.ts: 79\.6% is less than 1 point over its floor of 79%.*handleTeaEvent \(2\.0\)/);
  });

  it('prints each share beside its floor', () => {
    const { rows } = checkShares([{ name: 'all', label: 'all of src', share: 80.04 }], { all: 78, 'src/game.ts': 0, hosts: {} });
    expect(summaryMarkdown(rows)).toContain('| all of src | 80.0% | 78% |');
  });

  it('has a floor for every host file in src, and none for a file that is gone', () => {
    expect(Object.keys(FLOORS.hosts).sort()).toEqual(hostFiles());
    expect(FLOORS.all).toBeGreaterThan(0);
    expect(FLOORS['src/game.ts']).toBeGreaterThan(0);
    for (const [file, floor] of Object.entries(FLOORS.hosts)) expect(floor, file).toBeGreaterThan(0);
  });
});

describe('what the smoke test is given to do', () => {
  it('has lists that are not empty, so nothing is covered by running none of it', () => {
    expect(VEHICLE_VERBS.length).toBeGreaterThan(10);
    expect(SCENES.length).toBeGreaterThan(5);
    const actions = girlActions({ companions: [] }).all;
    expect(actions.length).toBeGreaterThan(50);
    expect(new Set(actions.map((a) => a.verb)).size).toBe(actions.length);
  });

  it('leaves out only things that exist, each with a reason', () => {
    for (const v of VEHICLE_VERBS_LEFT_OUT) expect(VEHICLE_VERBS.map((x) => x.name)).toContain(v);
    for (const v of GIRL_ACTIONS_LEFT_OUT) expect(girlActions({ companions: [] }).all.map((a) => a.verb)).toContain(v);
    for (const p of PROMPTS_LEFT_OUT) {
      expect(p.name).toMatch(/^\w+$/);
      expect(p.why.length).toBeGreaterThan(20);
    }
  });
});
