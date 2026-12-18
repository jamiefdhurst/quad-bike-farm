import { describe, it, expect } from 'vitest';
import { parse } from 'espree';
import { compareCycles, cycleEdges, cycleProblems, importsIn, rings } from '../tools/lintCycles.mjs';
import { KNOWN_CYCLES, LAYERS, layerZones } from '../eslint.config.js';

const espree = (text) => parse(text, { ecmaVersion: 'latest', sourceType: 'module' });
const warned = (...files) => files.map((f) => ({ filePath: `/repo/${f}`, messages: [{ ruleId: 'import-x/no-cycle' }] }));

describe('the import cycle list (#1883)', () => {
  it('fails a cycle that is not on the list', () => {
    const found = rings([['src/a.js', 'src/b.js'], ['src/b.js', 'src/a.js']]);
    const problems = cycleProblems(compareCycles(found, []));
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/new import cycle.*src\/a\.js, src\/b\.js/);
  });

  it('fails a listed cycle that has gone, until it is taken off', () => {
    const problems = cycleProblems(compareCycles([], [['src/a.js', 'src/b.js']]));
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/has gone: src\/a\.js, src\/b\.js\. Take it off the list/);
  });

  it('passes the listed cycles, in any order, and fails one that grew as new with the old one gone', () => {
    const known = [['src/b.js', 'src/a.js']];
    expect(cycleProblems(compareCycles([['src/a.js', 'src/b.js']], known))).toEqual([]);
    const grown = rings([['src/a.js', 'src/b.js'], ['src/b.js', 'src/c.js'], ['src/c.js', 'src/a.js']]);
    const { added, gone } = compareCycles(grown, known);
    expect(added).toEqual([['src/a.js', 'src/b.js', 'src/c.js']]);
    expect(gone).toEqual(known);
  });

  it('puts a ring together from the files the rule warned in and every import between them', () => {
    const imports = { 'src/a.js': ['src/b.js', 'src/x.js'], 'src/b.js': ['src/c.js'], 'src/c.js': ['src/a.js'], 'src/d.js': ['src/e.js'], 'src/e.js': ['src/d.js'] };
    const results = [...warned('src/a.js', 'src/b.js', 'src/c.js', 'src/d.js', 'src/e.js'), { filePath: '/repo/src/x.js', messages: [] }];
    const found = rings(cycleEdges(results, (f) => imports[f], '/repo'));
    expect(found).toEqual([['src/a.js', 'src/b.js', 'src/c.js'], ['src/d.js', 'src/e.js']]);
  });

  it('reads static imports, re-exports and import() of a string, but not a type named in a comment', () => {
    const text = [
      "import { a } from './a.js';",
      "export { b } from '../b.js';",
      "export * from './kits/c.js';",
      "import 'three';",
      "/** @param {import('../game.ts').Game} game */",
      "const later = () => import('./d.js');",
    ].join('\n');
    expect(importsIn('src/world/x.js', text, espree)).toEqual(['src/world/a.js', 'src/b.js', 'src/world/kits/c.js', 'src/world/d.js']);
  });

  it('keeps every listed cycle in src and sorted, so the list compares as written', () => {
    for (const ring of KNOWN_CYCLES) {
      expect(ring.every((f) => f.startsWith('src/'))).toBe(true);
      expect(ring).toEqual([...ring].sort());
    }
  });
});

describe('the layers (#1883)', () => {
  it('names every folder of src once', async () => {
    const { readdirSync } = await import('node:fs');
    const folders = readdirSync(new URL('../src', import.meta.url), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
    expect(LAYERS.flat().sort()).toEqual(folders.sort());
  });

  it('stops a folder importing from a layer above it, and from game.ts, but not from its own layer or below', () => {
    const zones = layerZones();
    const world = zones.find((z) => z.target === './src/world');
    expect(world.from).toContain('./src/vehicle');
    expect(world.from).toContain('./src/game.ts');
    expect(world.from).not.toContain('./src/effects');
    expect(world.from).not.toContain('./src/world');
    const engine = zones.find((z) => z.target === './src/engine');
    expect(engine.from).not.toContain('./src/input'); // the same layer
  });
});
