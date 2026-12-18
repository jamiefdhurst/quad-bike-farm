import { describe, it, expect } from 'vitest';
import { fileURLToPath } from 'node:url';
import {
  CEILINGS, churn, classStats, compare, folderImports, formatCompare, gameWiring, htmlEntries, importGraph, measure, median, mergeStats, moduleInfo,
  namesUsedInside, parseModule, sizeByFolder,
} from '../tools/codeHealth.mjs';
import { KNOWN_CYCLES } from '../eslint.config.js';
import { parseSource } from '../tools/sourceFiles.mjs';

// The code health check (#1884): its parts on small made-up sources, then the ceilings that only fall, on the real src.

const mod = (file, text) => {
  const ast = file.endsWith('.ts') ? parseSource(file, text) : parseModule(text);
  return [file, { ...moduleInfo(file, text, ast), used: namesUsedInside(ast) }];
};

describe('the import graph', () => {
  const modules = Object.fromEntries([
    mod('src/main.ts', "import { a } from './a/one.js';\nimport('./b/lazy.js');"),
    mod('src/a/one.js', "import { two } from './two.js';\nexport const a = 1;\nexport function spare() {}\nexport const kept = 2;\nconsole.log(kept);"),
    mod('src/a/two.js', "import { a } from './one.js';\nexport const two = a;"),
    mod('src/b/lazy.js', 'export const anything = 1;'),
    mod('src/b/alone.js', 'export const nobody = 1;'),
    mod('tests/one.test.js', "import { nobody } from '../src/b/alone.js';"),
  ]);
  const graph = importGraph(modules, { entries: ['src/main.ts'] });

  it('finds a cycle', () => {
    expect(graph.cycles).toEqual([['src/a/one.js', 'src/a/two.js']]);
  });

  it('finds an export nothing imports, but not one its own file uses, one a test imports or one behind import()', () => {
    expect(graph.unusedExports).toEqual(['src/a/one.js#spare']);
  });

  it('finds a file nothing in src imports, even one a test does', () => {
    expect(graph.orphans).toEqual(['src/b/alone.js']);
  });

  it('makes no ring of a type-only import, which stripping erases, but counts its names as used', () => {
    const [, a] = mod('src/d/a.ts', "import type { B } from './b.ts';\nimport { type C } from './c.ts';\nexport type { B } from './b.ts';\nexport const a = 1;");
    expect(a.imports).toEqual([
      { to: 'src/d/b.ts', names: ['B'], loads: true }, { to: 'src/d/c.ts', names: ['C'], loads: true }, { to: 'src/d/b.ts', names: ['B'], loads: true },
    ]);
    const g = importGraph(Object.fromEntries([['src/d/a.ts', a], mod('src/d/b.ts', "import { a } from './a.ts';\nexport type B = number;")]), { entries: ['src/d/a.ts'] });
    expect(g.cycles).toEqual([]);
  });

  it('counts a worker, a worklet and a page as loading their modules', () => {
    const [, info] = mod('src/c/host.js', "import url from './worklet.js?url';\nnew Worker(new URL('./worker.js', import.meta.url));");
    expect(info.imports).toEqual([{ to: 'src/c/worklet.js', names: ['default'], loads: true }, { to: 'src/c/worker.js', names: '*', loads: true }]);
    // Loaded, so not an orphan, but a copy of its own, so no ring with the host.
    const g = importGraph(Object.fromEntries([['src/c/host.js', info], mod('src/c/worker.js', "import './host.js';")]), { entries: ['src/c/host.js'] });
    expect(g).toMatchObject({ orphans: [], cycles: [] });
    expect(htmlEntries('<script type="module" src="/src/main.ts"></script>\n<script src="other.js"></script>')).toEqual(['src/main.ts']);
  });

  it('reads re-exports and default exports', () => {
    const [, info] = mod('src/c/index.js', "export { x as y } from './x.js';\nexport * from './z.js';\nexport default 3;");
    expect(info.imports).toEqual([{ to: 'src/c/x.js', names: ['x'] }, { to: 'src/c/z.js', names: '*' }]);
    expect(info.exports).toEqual(['y', 'default']);
  });

  it('reads TypeScript: an annotation is not an export or a declaration, and a .ts file loaded by import() or new URL is an import (#1889)', () => {
    const text = "import type { T } from './t.ts';\nexport const RANGES: Record<string, T> = {};\nconst local: Map<string, T> = new Map();\n"
      + "console.log(local);\nimport('./lazy.ts');\nnew Worker(new URL('./work.ts', import.meta.url));";
    const ast = parseSource('src/c/x.ts', text, { loc: true, range: true });
    const info = moduleInfo('src/c/x.ts', text, ast);
    expect(info.exports).toEqual(['RANGES']);
    expect(info.imports.map((i) => i.to)).toEqual(['src/c/t.ts', 'src/c/lazy.ts', 'src/c/work.ts']);
    expect([...namesUsedInside(ast).keys()]).toEqual(expect.arrayContaining(['Record', 'T', 'Map', 'local']));
  });
});

describe('the folders', () => {
  it('counts files and lines by folder', () => {
    expect(sizeByFolder({ 'src/game.ts': 10, 'src/npc/a.js': 3, 'src/npc/b.js': 4 })).toEqual([
      { folder: '.', files: 1, lines: 10 }, { folder: 'npc', files: 2, lines: 7 },
    ]);
  });

  it('counts imports between folders, and those that go up the layers', () => {
    const edges = [['src/npc/a.js', 'src/core/b.js'], ['src/core/b.js', 'src/npc/a.js'], ['src/core/b.js', 'src/game.ts'], ['src/npc/a.js', 'src/npc/c.js']];
    const out = folderImports(edges, [['core'], ['npc']]);
    expect(out.between).toBe(3);
    expect(out.table).toEqual({ 'npc>core': 1, 'core>npc': 1, 'core>(top)': 1 });
    expect(out.against).toEqual([['src/core/b.js', 'src/npc/a.js'], ['src/core/b.js', 'src/game.ts']]);
  });
});

describe('a big class', () => {
  const text = `export class Big {
  constructor() { this.a = 1; this.b = 2; this.c = 3; this.d = 4; }
  get size() { return this.a; }
  one() { return this.a + this.b + this.size; }
  two() { return this.a + this.c; }
  three() { this.one(); return this.a; }
  frame() { return this.a + this.b + this.c + this.d + this.fromOutside; }
}`;
  const [c] = classStats(parseModule(text), { minLines: 5 });

  it("counts its fields, not its methods or getters, and those few methods read", () => {
    expect(c).toMatchObject({ name: 'Big', lines: 8, methods: 6, fields: 5, longest: { name: 'constructor', lines: 1 } });
    // a is read by one, two and three; b, c, d and fromOutside by at most two besides the constructor and frame.
    expect(c.fewReaders).toBe(4);
  });

  it('leaves out a class under the size', () => {
    expect(classStats(parseModule(text))).toEqual([]);
  });

  it("reads Game's wiring", () => {
    const game = `export class Game {
  async load() {
    registerTuning('a');
    registerTuning('b');
  }
  frame(dt) {
    this.guard.run('updateA', () => this.updateA(dt));
    this.guard.run('updateB', () => this.updateB(dt));
    this.guard.run('updateC', () => this.updateC(dt));
  }
}`;
    expect(gameWiring(game)).toEqual({ loadLines: 4, loadTunings: 2, frameGuardRuns: 3, imports: 0 });
  });
});

describe('from git', () => {
  it('counts the code files changed in most commits', () => {
    expect(churn('src/a.js\ndocs/x.md\n\nsrc/a.js\nsrc/b.js\n', 1)).toEqual([{ file: 'src/a.js', commits: 2 }]);
  });

  it("takes the merges' median and those that changed game.ts", () => {
    expect(median([3, 1, 2, 10])).toBe(2.5);
    expect(mergeStats([['src/game.ts', 'a'], ['b'], ['c', 'd', 'e']])).toEqual({ merges: 3, medianFiles: 2, changedGame: 1 });
    expect(mergeStats([['src/game.js'], ['src/game.ts']]).changedGame).toBe(2); // the game's file before and after it became TypeScript
  });
});

describe('comparing runs', () => {
  const report = {
    commit: 'abc', src: { files: 10, lines: 100 }, game: { lines: 50, loadLines: 20, loadTunings: 2, frameGuardRuns: 3, imports: 4 },
    classes: [{ name: 'Game', fields: 7, fewReaders: 5 }], graph: { cycles: [], orphans: [], unusedExports: [] },
    folders: { between: 6, against: 1 }, git: null,
  };

  it('shows nothing moved against itself', () => {
    expect(compare(report, report)).toEqual([]);
    expect(formatCompare([], 'abc')).toBe('Nothing moved since abc.');
  });

  it('skips a number one run has and the other lacks', () => {
    expect(compare(report, { ...report, classes: [{ name: 'Other' }] })).toEqual([]);
  });

  it('puts what moved the wrong way first', () => {
    const after = { ...report, game: { ...report.game, loadLines: 30, frameGuardRuns: 2 } };
    expect(compare(report, after)).toEqual([
      { key: 'loadLines', was: 20, now: 30, by: 10, worse: true },
      { key: 'frameGuardRuns', was: 3, now: 2, by: -1, worse: false },
    ]);
  });
});

// Ceilings that only fall, beside tests/gameSize.test.js: lower one to match when a change brings it down; never raise it.
describe('the ceilings', () => {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const report = measure(root, { withGit: false, others: false });
  const game = report.classes.find((c) => c.name === 'Game');

  it('holds load(), frame() and the fields on Game', () => {
    expect(report.game.loadLines).toBeLessThanOrEqual(CEILINGS.loadLines);
    expect(report.game.frameGuardRuns).toBeLessThanOrEqual(CEILINGS.frameGuardRuns);
    expect(game.fields).toBeLessThanOrEqual(CEILINGS.gameFields);
  });

  it('holds the import cycles, the same ones the lint holds', () => {
    expect(report.graph.cycles.length).toBeLessThanOrEqual(CEILINGS.importCycles);
    expect(report.graph.cycles.map((r) => r.join(' ')).sort()).toEqual(KNOWN_CYCLES.map((r) => [...r].sort().join(' ')).sort());
  });

  it('holds the imports that go up the layers', () => {
    expect(report.folders.against).toBeLessThanOrEqual(CEILINGS.againstLayers);
  });
});
