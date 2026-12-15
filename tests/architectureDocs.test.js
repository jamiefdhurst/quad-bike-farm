import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import path from 'node:path';
import { LAYERS } from '../eslint.config.js';

// The architecture pages (#1888) say how the game is wired, for someone who hasn't read the code. A page that names a file that has moved, or
// a map that leaves out a folder, is worse than none, so this holds them to the code: every folder of src has a row in the map with its layer
// as the lint has it, every file a page names exists, and every page ends with where to start reading.
const DIR = 'docs/architecture';
const MAP = 'docs/architecture/README.md';
const PAGES = readdirSync(DIR).filter((f) => f.endsWith('.md')).map((f) => `${DIR}/${f}`);

const dirsUnder = (dir) => readdirSync(dir).flatMap((f) => {
  const p = `${dir}/${f}`;
  return statSync(p).isDirectory() ? [`${p}/`, ...dirsUnder(p)] : [];
});
const filesUnder = (dir) => readdirSync(dir).flatMap((f) => {
  const p = `${dir}/${f}`;
  return statSync(p).isDirectory() ? filesUnder(p) : [p];
});

/** The map's folder rows: `| \`src/core/\` | 1 | ... |` as { folder, layer }. */
export function mapRows(text) {
  return [...text.matchAll(/^\| `(src\/[\w/]+\/)` \| (\d+) \|/gm)].map((m) => ({ folder: m[1], layer: Number(m[2]) }));
}

/** The layer the lint puts a folder in, 1 for the lowest, by its top-level folder (src/world/kits/ is world's); null if LAYERS has none. */
export function layerOf(folder, layers = LAYERS) {
  const top = folder.split('/')[1];
  const i = layers.findIndex((l) => l.includes(top));
  return i < 0 ? null : i + 1;
}

/** What is wrong between the folders of src and the map's rows: a folder with no row, a row for no folder, a row with the wrong layer. */
export function mapProblems(folders, rows, layers = LAYERS) {
  const named = new Set(rows.map((r) => r.folder));
  return [
    ...folders.filter((f) => !named.has(f)).map((f) => `${f} has no row in the map`),
    ...rows.filter((r) => !folders.includes(r.folder)).map((r) => `${r.folder} is in the map but not in src`),
    ...rows.filter((r) => layerOf(r.folder, layers) !== r.layer).map((r) => `${r.folder} is layer ${layerOf(r.folder, layers)} in eslint.config.js, not ${r.layer}`),
  ];
}

const FILE = /^[\w./-]+\.(?:js|mjs|md|json|css|html|py|sh|svg)$/;

/** Every file a page names: backticked paths and Markdown links, as { name, link }. Patterns (`*`, `<id>`) and web links are left out. */
export function namedFiles(text) {
  const ticked = [...text.matchAll(/`([^`\s]+)`/g)].map((m) => m[1]).filter((t) => FILE.test(t));
  const linked = [...text.matchAll(/\]\(([^)\s]+)\)/g)].map((m) => m[1].split('#')[0]).filter((t) => t && !/^[a-z]+:/.test(t));
  return [...ticked.map((name) => ({ name, link: false })), ...linked.map((name) => ({ name, link: true }))];
}

/**
 * Whether a named file is there. A link is from the page's folder. A backticked path is from the checkout or from src (`npc/tea.js`); a bare
 * file name (`tea.js`, under a heading that says where) has to be somewhere in the checkout's own files.
 */
export function fileThere({ name, link }, page, exists = existsSync, files = []) {
  if (link) return exists(path.join(path.dirname(page), name));
  if (name.includes('/')) return exists(name) || exists(`src/${name}`);
  return files.some((f) => path.basename(f) === name);
}

const OWN_FILES = ['src', 'tests', 'tools', 'docs', '.claude'].flatMap(filesUnder).concat(readdirSync('.').filter((f) => statSync(f).isFile()));

describe('the architecture pages', () => {
  it('finds a folder left out of the map, a row with the wrong layer, and one for a folder that has gone', () => {
    const rows = mapRows('| `src/core/` | 1 | what everything stands on |\n| `src/npc/` | 3 | the girls |\n| `src/gone/` | 2 | moved |');
    expect(rows).toEqual([{ folder: 'src/core/', layer: 1 }, { folder: 'src/npc/', layer: 3 }, { folder: 'src/gone/', layer: 2 }]);
    const layers = [['core'], ['gone'], ['world'], ['npc']];
    expect(mapProblems(['src/core/', 'src/npc/', 'src/world/', 'src/world/kits/'], rows, layers)).toEqual([
      'src/world/ has no row in the map',
      'src/world/kits/ has no row in the map',
      'src/gone/ is in the map but not in src',
      'src/npc/ is layer 4 in eslint.config.js, not 3',
    ]);
    expect(layerOf('src/world/kits/', layers)).toBe(3);
  });

  it('finds a named file that has moved, by path, by link and by bare name, and leaves patterns and words alone', () => {
    const text = 'See `src/npc/tea.js`, `npc/old.js`, `tea.js`, `gone.js`, [the map](README.md), [x](https://example.com), `tests/rollingRoad*.test.js`, `tune.tea-on-the-rack.weight` and `Game.load`.';
    const named = namedFiles(text);
    expect(named.map((n) => n.name)).toEqual(['src/npc/tea.js', 'npc/old.js', 'tea.js', 'gone.js', path.basename(MAP)]);
    const there = new Set(['src/npc/tea.js', MAP]);
    const missing = named.filter((n) => !fileThere(n, 'docs/architecture/x.md', (p) => there.has(p), ['src/npc/tea.js'])).map((n) => n.name);
    expect(missing).toEqual(['npc/old.js', 'gone.js']);
  });

  it('has a row in the map for every folder of src, with its layer as the lint holds it', () => {
    const rows = mapRows(readFileSync(MAP, 'utf8'));
    expect(rows.length).toBeGreaterThan(20);
    expect(mapProblems(dirsUnder('src'), rows), 'a folder of src: give it a row in docs/architecture/README.md with its layer').toEqual([]);
  });

  it('names only files that exist', () => {
    const missing = PAGES.flatMap((page) => namedFiles(readFileSync(page, 'utf8')).filter((n) => !fileThere(n, page, existsSync, OWN_FILES)).map((n) => `${page}: ${n.name}`));
    expect(missing, 'a file a page names has moved or gone: fix the page').toEqual([]);
  });

  it('links every page from the map, and ends each with where to start reading', () => {
    const map = readFileSync(MAP, 'utf8');
    for (const page of PAGES.filter((p) => p !== MAP)) expect(map, `${page} is not linked from the map`).toContain(`](${path.basename(page)})`);
    for (const page of PAGES) expect(readFileSync(page, 'utf8').match(/^## .*$/gm)?.at(-1), page).toBe('## Where to start reading');
  });
});
