import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { isSource } from '../tools/sourceFiles.mjs';

// Rocks, stones and plants come from the nature kit (src/world/kits/nature.ts, #1688), as built things come from the other kits by thing
// (.claude/rules/looks.md, the rule of two). This holds it: every IcosahedronGeometry under src/world outside the kit is listed here, file by file, as
// something that is not a stone (with why) or a stone still to move (with the open issue that moves it), and no file outside the kit has a plant
// atlas of its own. A new lump outside the kit fails until it is listed or taken from the kit; a move takes its count off. It counts by file, so
// a file with both (hillProps.ts: the gorse, the wall and the flask rock) could swap a plant's lump for a stone's unseen: the list says which is which.
const KIT = 'src/world/kits/nature.ts';

const NOT_STONES = [
  { file: 'src/world/villageKit.ts', count: 2, why: "a window box's flower heads and leaves" },
  { file: 'src/world/villageBuildings.ts', count: 4, why: "blooms and a climber's leaves on the village's buildings" },
  { file: 'src/world/villageFurniture.ts', count: 2, why: "a planter's leaves and blooms" },
  { file: 'src/world/villageHouses.ts', count: 1, why: "a house's window-box blooms" },
  { file: 'src/world/villageProps.ts', count: 1, why: "a village tree's crown" },
  { file: 'src/world/props.ts', count: 1, why: "the far trees' crowns" },
  { file: 'src/world/landmarkProps.ts', count: 1, why: "a tree's clumps of leaves (`foliage`)" },
  { file: 'src/world/riverProps.ts', count: 2, why: "the willow's crown and the pollard's knobbled head" },
  { file: 'src/world/woodPlants.ts', count: 1, why: "the gorse bush's heart, a plant (#899 moves the gorse into the kit)" },
  { file: 'src/world/moorProps.ts', count: 2, why: 'a heather clump and cotton grass heads, plants (#1430 moves them into the kit)' },
  { file: 'src/world/hillProps.ts', count: 1, why: "the hill's gorse lumps, a plant (#899)" },
  { file: 'src/world/flockView.ts', count: 1, why: "a sheep's body" },
  { file: 'src/world/wildlifeView.ts', count: 2, why: "a rabbit's and a pheasant's bodies" },
  { file: 'src/world/entranceKit.ts', count: 1, why: 'a bag' },
  { file: 'src/world/roadFurniture.ts', count: 1, why: "the council's grit heap: three lumps of a heap of chips, not stones" },
];

const TO_GO = [
  { file: 'src/world/hillProps.ts', count: 1, issue: 990, what: "the Sheep Field's drystone wall stones" },
  { file: 'src/world/hillProps.ts', count: 1, issue: 899, what: 'the flask rock at the viewpoint' },
];

const walk = (dir) => readdirSync(dir).flatMap((f) => {
  const p = path.join(dir, f);
  return statSync(p).isDirectory() ? walk(p) : isSource(p) ? [p] : [];
});
const files = [...walk('src/world'), ...walk('src/visitors')].filter((f) => f !== KIT); // the visitors were the world's until #1933

/** How many `IcosahedronGeometry` each file builds, as { file: count }, files with none left out. */
export function lumpsByFile(list, read = (f) => readFileSync(f, 'utf8')) {
  const out = {};
  for (const f of list) {
    const n = (read(f).match(/new (?:THREE\.)?IcosahedronGeometry\(/g) ?? []).length;
    if (n) out[f] = n;
  }
  return out;
}

/** Each listed file's count, summed over its entries. */
const listed = () => [...NOT_STONES, ...TO_GO].reduce((o, e) => ({ ...o, [e.file]: (o[e.file] ?? 0) + e.count }), {});

/** The names of functions (or arrow functions) whose name has "atlas" in it: a texture of many plants in one. */
export function atlasNames(src) {
  return [...src.matchAll(/(?:function\*? ?|const |let )(\w*atlas\w*)\s*(?:\(|=\s*(?:\([^)]*\)|\w+)\s*=>)/gi)].map((m) => m[1]);
}

describe('the nature kit (#1688)', () => {
  it('builds the rocks and the plants: the rock builder, its material, the plant atlas and its models', async () => {
    const kit = readFileSync(KIT, 'utf8');
    for (const name of ['rockGeometry', 'rockMaterial', 'plantAtlas', 'plantMaterial', 'reedModel', 'stoneModel', 'chippingGeometry']) {
      expect(kit, name).toMatch(new RegExp(`export function ${name}\\b`));
    }
  });

  it('every IcosahedronGeometry outside the kit is listed, as not a stone or as a stone with the issue that moves it', () => {
    expect(lumpsByFile(files)).toEqual(listed());
  });

  it('no file under src/world outside the kit has a plant atlas of its own', () => {
    const found = files.flatMap((f) => atlasNames(readFileSync(f, 'utf8')).map((n) => `${f} ${n}`));
    expect(found).toEqual([]);
  });

  it('finds what it looks for', () => {
    const read = (f) => ({ a: 'new THREE.IcosahedronGeometry(1, 0); new IcosahedronGeometry(2)', b: 'nothing' })[f];
    expect(lumpsByFile(['a', 'b'], read)).toEqual({ a: 2 });
    expect(atlasNames('export function plantAtlas() {}\nconst drawAtlas = (g) => g;\nconst ATLAS = {};')).toEqual(['plantAtlas', 'drawAtlas']);
  });

  it('every stone still to move names its issue, and every other lump says why it is not one',() => {
    for (const e of TO_GO) expect(e.issue, e.what).toBeGreaterThan(0);
    for (const e of NOT_STONES) expect(e.why.length, e.file).toBeGreaterThan(3);
  });
});
