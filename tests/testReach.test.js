import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, posix } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DRESSING, NEEDS_ALL, NEEDS_ALL_UNDER, needed, reach, verdictText } from '../tools/testReach.mjs';
import { sourceFiles, sourcePath } from '../tools/sourceFiles.mjs';

// Which test files dress a girl, and whether a change reaches them (#2065): a certified run leaves them out when it doesn't.

const roots = [];
afterEach(() => roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true })));

/** A stand-in repo: each path to its text. */
function standIn(files) {
  const root = mkdtempSync(join(tmpdir(), 'test-reach-'));
  roots.push(root);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
}

// The shape of the real one: a helper that dresses her, a helper on top of it, a test file of one line, and a test that can't reach her.
const FARM = {
  'tests/helpers/girlModels.js': "import fs from 'node:fs';\nimport { applyOutfit } from '../../src/npc/outfit.ts';\nexport const buildAllGirls = () => applyOutfit(fs);\n",
  'tests/helpers/outfitCheck.js': "import { buildAllGirls } from './girlModels.js';\nexport const check = () => buildAllGirls();\n",
  'tests/outfit.test.js': "import { check } from './helpers/outfitCheck.js';\ncheck();\n",
  'src/npc/outfit.ts': "import { garment } from './garment.ts';\nimport type { Fit } from './fit.ts';\nexport const applyOutfit = (x: Fit): number => garment + Number(x);\n",
  'src/npc/garment.ts': 'export const garment = 1;\n',
  'src/npc/fit.ts': 'export type Fit = number;\n',
  'tests/dust.test.js': "import { dust } from '../src/effects/dust.ts';\ndust();\n",
  'src/effects/dust.ts': 'export const dust = (): number => 1;\n',
  'tools/thing.mjs': "import { readFileSync } from 'node:fs';\nreadFileSync('x');\n",
};

describe('the test files that dress a girl', () => {
  it('names the test files whose imports lead to the helper, through another helper, and no others', () => {
    expect(reach(standIn(FARM)).dressed).toEqual(['tests/outfit.test.js']);
  });
  it('finds a new one with nothing listed, however it reaches the helper', () => {
    const root = standIn({
      ...FARM,
      'tests/sitSpots.test.js': "const { buildAllGirls } = await import('./helpers/girlModels.js');\nbuildAllGirls();\n",
      'tests/helpers/again.js': "export * from './outfitCheck.js';\n",
      'tests/belts.test.js': "import { check } from './helpers/again.js';\ncheck();\n",
      'tests/mocked.test.js': "import { vi } from 'vitest';\nvi.mock('./helpers/girlModels.js', async (original) => original());\n",
      'tests/worker.test.js': "new Worker(new URL('./helpers/outfitCheck.js', import.meta.url));\n",
      'tests/required.test.js': "import { createRequire } from 'node:module';\nconst require = createRequire(import.meta.url);\nrequire('./helpers/girlModels.js');\n",
    });
    expect(reach(root).dressed).toEqual(['tests/belts.test.js', 'tests/mocked.test.js', 'tests/outfit.test.js', 'tests/required.test.js', 'tests/sitSpots.test.js', 'tests/worker.test.js']);
  });
  it('follows an import named by the .js of a .ts file, as the code did before TypeScript', () => {
    const root = standIn({ ...FARM, 'src/npc/outfit.ts': "import { garment } from './garment.js';\nexport const applyOutfit = (): number => garment;\n" });
    const r = reach(root);
    expect(needed(['src/npc/garment.ts'], r).needed).toBe(true);
  });
  it('follows an import() of a template with a fixed folder to every file it could name there', () => {
    const root = standIn({
      ...FARM,
      'tests/helpers/girlModels.js': "export const load = (name) => import(`../../src/npc/garments/${name}.ts`);\n",
      'src/npc/garments/jumper.ts': 'export const jumper = 1;\n',
      'src/npc/garments/deep/polo.ts': 'export const polo = 1;\n',
      'src/npc/other.ts': 'export const other = 1;\n',
    });
    const r = reach(root);
    expect(needed(['src/npc/garments/jumper.ts'], r).needed).toBe(true);
    expect(needed(['src/npc/garments/deep/polo.ts'], r).needed).toBe(true);
    expect(needed(['src/npc/other.ts'], r).needed).toBe(false);
  });
  it('counts a file read by its URL beside the module, or a folder of them', () => {
    const root = standIn({
      ...FARM,
      'tests/helpers/girlModels.js': "import fs from 'node:fs';\nfs.readFileSync(new URL('../fixtures/girl.json', import.meta.url));\nfs.readdirSync(new URL('../fixtures/poses/', import.meta.url));\n",
      'tests/fixtures/girl.json': '{}',
      'tests/fixtures/poses/sit.json': '{}',
    });
    const r = reach(root);
    expect(needed(['tests/fixtures/girl.json'], r).needed).toBe(true);
    expect(needed(['tests/fixtures/poses/sit.json'], r).needed).toBe(true);
    expect(needed(['tests/fixtures/other.json'], r).needed).toBe(false);
  });
});

describe('whether a change needs them', () => {
  it('needs them for a change to a garment they wear, naming it and the files it reaches', () => {
    const result = needed(['src/npc/garment.ts'], reach(standIn(FARM)));
    expect(result).toMatchObject({ needed: true, reached: ['tests/outfit.test.js'] });
    expect(result.why).toContain('src/npc/garment.ts');
  });
  it('needs them for a change to the dressed test file itself', () => {
    expect(needed(['tests/outfit.test.js'], reach(standIn(FARM))).needed).toBe(true);
  });
  it('does not need them for a file imported or re-exported only for its types, which the tests never load (the type check runs beside them)', () => {
    const r = reach(standIn({ ...FARM, 'src/npc/shape.ts': 'export type Shape = number;\n', 'src/npc/garment.ts': "export type { Shape } from './shape.ts';\nexport const garment = 1;\n" }));
    expect(needed(['src/npc/fit.ts'], r).needed).toBe(false);
    expect(needed(['src/npc/shape.ts'], r).needed).toBe(false);
  });
  it('needs them for a source file a dressed file reads by its path, and fails on one read by a name it cannot read', () => {
    const reads = standIn({ ...FARM, 'tests/helpers/outfitCheck.js': "import { readSource } from '../../tools/sourceFiles.mjs';\nimport './girlModels.js';\nexport const check = () => readSource('src/npc/order.js');\n", 'src/npc/order.ts': 'export const order = 1;\n', 'tools/sourceFiles.mjs': 'export const readSource = () => 1;\n' });
    expect(needed(['src/npc/order.ts'], reach(reads)).needed).toBe(true);
    const named = standIn({ ...FARM, 'tests/helpers/outfitCheck.js': "import { readSource } from '../../tools/sourceFiles.mjs';\nimport './girlModels.js';\nexport const check = (f) => readSource(f);\n", 'tools/sourceFiles.mjs': 'export const readSource = () => 1;\n' });
    expect(() => reach(named)).toThrow(/tests\/helpers\/outfitCheck\.js: readSource\(f\)/);
  });
  it('does not need them for a change to a tool, or to code they never import, or to another test', () => {
    const r = reach(standIn(FARM));
    expect(needed(['tools/thing.mjs'], r)).toMatchObject({ needed: false, reached: [] });
    expect(needed(['src/effects/dust.ts', 'tests/dust.test.js', 'docs/x.txt'], r).needed).toBe(false);
  });
  it.each([...NEEDS_ALL, 'public/models/companion.glb', 'public/models/new/hat.glb', 'tests/helpers/anything.js'])('needs every one of them for %s', (path) => {
    const r = reach(standIn(FARM));
    expect(needed(['tools/thing.mjs', path], r)).toMatchObject({ needed: true, reached: ['tests/outfit.test.js'] });
    expect(needed([path], r).why).toContain(path);
  });
  it('holds the paths the issue names', () => {
    expect(NEEDS_ALL).toEqual(['package.json', 'package-lock.json', 'vite.config.js', 'tsconfig.json', 'mise.toml']);
    expect(NEEDS_ALL_UNDER).toEqual(['public/models/', 'tests/helpers/']);
  });
  it('needs them when no changed file was listed, to be safe', () => {
    expect(needed(['', ' '], reach(standIn(FARM))).needed).toBe(true);
  });
});

describe('an import it cannot follow', () => {
  it('fails, naming the file and the import, when one in a dressed file\'s graph leads to no file', () => {
    const root = standIn({ ...FARM, 'src/npc/garment.ts': "import { gone } from './gone.ts';\nexport const garment = gone;\n" });
    expect(() => reach(root)).toThrow(/src\/npc\/garment\.ts: '\.\/gone\.ts'/);
  });
  it('fails on an import() of a name it cannot read, or a template with no fixed folder, in a dressed file\'s graph', () => {
    const named = standIn({ ...FARM, 'tests/helpers/outfitCheck.js': "const which = 'girlModels';\nexport const check = () => import(`./${which}.js`) && import(which);\n" });
    expect(() => reach(named)).toThrow(/tests\/helpers\/outfitCheck\.js: import\(which\)/);
    const loose = standIn({ ...FARM, 'src/npc/garment.ts': 'const name = "x";\nexport const garment = import(`${name}.ts`);\n' });
    expect(() => reach(loose)).toThrow(/src\/npc\/garment\.ts: import\(`\$\{name\}\.ts`\)/);
  });
  it('fails on a file in the graph it cannot parse', () => {
    const root = standIn({ ...FARM, 'src/npc/garment.ts': 'export const = ;\n' });
    expect(() => reach(root)).toThrow(/src\/npc\/garment\.ts: /);
  });
  it('does not fail on one outside every dressed file\'s graph, as that file always runs', () => {
    const root = standIn({ ...FARM, 'tests/sections.test.js': "const f = 'a.ts';\nawait import(`../src/faq/sections/${f}`);\nawait import(f);\n" });
    expect(reach(root).dressed).toEqual(['tests/outfit.test.js']);
  });
});

/**
 * The test files that import the helper, themselves or through a helper, found a plainer way than the tool: any quoted relative path after
 * `from` or `import(` in a file under tests/ that names the helper, or a file already found, to a fixed point. Only tests/ can import a helper.
 * Not this file, whose stand-ins hold imports of it as text.
 */
function importersByText(root) {
  const files = sourceFiles('tests', root).filter((f) => f !== 'tests/testReach.test.js');
  const text = new Map(files.map((f) => [f, readFileSync(join(root, f), 'utf8')]));
  const found = new Set([DRESSING]);
  for (let grew = true; grew;) {
    grew = false;
    for (const [file, body] of text) {
      if (found.has(file)) continue;
      for (const [, spec] of body.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*)['"]([^'"]+)['"]/g)) {
        if (!spec.startsWith('.')) continue;
        if (found.has(sourcePath(posix.normalize(posix.join(posix.dirname(file), spec)), root))) {
          found.add(file);
          grew = true;
          break;
        }
      }
    }
  }
  return [...found].filter((f) => f.endsWith('.test.js')).sort();
}

describe('on the real tree', () => {
  const root = join(import.meta.dirname, '..');
  const r = reach(root);
  it('finds the test files that import the helper, themselves or through a helper, and only those', () => {
    expect(r.dressed.length).toBeGreaterThan(100); // 151 on 22 December 2026
    expect(r.dressed).toEqual(importersByText(root));
  });
  it('needs them for a change to her dungarees, and not for a change to a tool', () => {
    expect(needed(['src/npc/dungarees.ts'], r)).toMatchObject({ needed: true });
    expect(needed(['src/npc/dungarees.ts'], r).reached.length).toBeGreaterThan(100);
    expect(needed(['tools/certify.mjs', 'tools/testReach.mjs'], r).needed).toBe(false);
  });
  it('prints what a change to the dust needs, and what one to her dungarees does, naming the dressed files', () => {
    const n = r.dressed.length;
    for (const path of ['src/effects/dustCloud.ts', 'tools/certify.mjs']) {
      expect(verdictText(r, needed([path], r))).toBe(
        `testReach: ${n} test files dress a girl (their imports lead to ${DRESSING})\nnot needed: the change reaches none of them, so a certified run leaves all ${n} out`);
    }
    const dungarees = verdictText(r, needed(['src/npc/dungarees.ts'], r)).split('\n');
    expect(dungarees[1]).toBe(`needed: src/npc/dungarees.ts is in their imports, so a certified run runs them. The ${n} it reaches:`);
    expect(dungarees.slice(2)).toEqual(r.dressed.map((file) => `  ${file}`));
  });
  it('finds no module in their graphs that reads files by a name it can\'t follow, but tools/sourceFiles.mjs, whose reads are followed where they are called', () => {
    const union = new Set([...r.reaches.values()].flatMap((seen) => [...seen]));
    const reads = {
      'a command (git ls-files)': /\bchild_process\b/,
      'a folder listed': /\breaddirSync\(/,
      'sourceFiles()': /\bsourceFiles\(/,
      'readSource() or readScript() of a name': /\b(readSource|readScript)\(\s*[^'"`\s]/,
      'readFileSync() of a name': /\breadFileSync\(\s*(?!new URL\(\s*['"]|['"])/,
    };
    const found = [...union].filter((f) => /\.(m?js|ts)$/.test(f) && f !== 'tools/sourceFiles.mjs').flatMap((f) => {
      const text = readFileSync(join(root, f), 'utf8');
      return Object.entries(reads).filter(([, pattern]) => pattern.test(text)).map(([what]) => `${f}: ${what}`);
    });
    expect(found).toEqual([]);
  });
  it('leaves CI\'s Unit job and a plain npm test running every file', () => {
    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
    expect(pkg.scripts.test).toBe('vitest run');
    const workflow = readFileSync(join(root, '.github/workflows/test.yml'), 'utf8');
    expect(workflow).toMatch(/npm test -- --testTimeout=30000 --shard=\$\{\{ matrix\.shard \}\}\/3\n/);
    expect(workflow).not.toContain('--exclude');
    expect(readFileSync(join(root, 'vite.config.js'), 'utf8')).not.toMatch(/exclude/);
  });
});
