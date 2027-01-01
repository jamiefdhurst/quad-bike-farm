import { describe, it, expect, vi } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { headlessContext } from './helpers/worldModels.js';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { LAYOUT } from '../src/world/layout.ts';
import { roadNetwork } from '../src/world/roads.ts';
import { villageShape } from '../src/world/village.ts';
import { createRandom } from '../src/core/random.ts';
import { stoneTexture, STONE_KINDS } from '../src/world/kits/stone.ts';
import { concreteTexture, CONCRETE_KINDS } from '../src/world/kits/concrete.ts';
import { galvanisedTexture, GALVANISED_KINDS } from '../src/world/kits/metal.ts';
import { timberTexture, TIMBER_KINDS } from '../src/world/kits/timber.ts';
import { drystoneWall, DRYSTONE } from '../src/world/kits/walls.ts';
import { oilStainTexture, STAIN_KINDS, gratePieces, GRATE_KINDS } from '../src/world/kits/ground.ts';
import { isSource } from '../tools/sourceFiles.mjs';

// The walls kit's drystone wall, watched, so a test can see which of the village's walls it built (#1906); it builds as it always does.
vi.mock('../src/world/kits/walls.ts', async (original) => {
  const kit = await original();
  return { ...kit, drystoneWall: vi.fn(kit.drystoneWall) };
});

// The second of anything goes into a kit by thing in src/world/kits/ (the rule of two, #1413), and this holds it (#1414): an exported function whose
// name has a kit word, outside the kits, fails unless tools/kitWords.json lists it as a one-off (`allowed`, with why) or still to move (`toGo`, with
// the issue that moves it), as tests/noOldFarm.test.js does for the old farm's words.
const LIST = JSON.parse(readFileSync('tools/kitWords.json', 'utf8'));
const KITS = 'src/world/kits/';

const walk = (dir) => readdirSync(dir).flatMap((f) => {
  const p = path.join(dir, f);
  return statSync(p).isDirectory() ? walk(p) : isSource(p) ? [p] : [];
});

/** The kit word in a name, if it has one: a part of its camelCase name that is the word or ends with it, or with its plural (gateposts, gritstone). */
export function kitWordIn(name, words = LIST.words) {
  const parts = name.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().split(/[\s_]+/);
  return words.find((w) => parts.some((p) => p.endsWith(w) || p.endsWith(`${w}s`) || p.endsWith(`${w}es`))) ?? null;
}

/** Every exported function (or arrow function) in `files` outside the kits whose name has a kit word, as { file, name, word }. */
export function kitThings(files, read = (f) => readFileSync(f, 'utf8')) {
  const found = [];
  for (const file of files) {
    if (file.startsWith(KITS)) continue;
    for (const m of read(file).matchAll(/^export (?:async )?function\*? ?(\w+)|^export const (\w+) = (?:async )?(?:\([^)]*\)(?:: [^=\n]+)?|\w+) =>/gm)) { // an arrow's result may be typed
      const name = m[1] ?? m[2];
      const word = kitWordIn(name);
      if (word) found.push({ file, name, word });
    }
  }
  return found;
}

/** What `found` has that neither list accounts for, and what the lists name that is no longer there. */
export function againstLists(found, { allowed, toGo }) {
  const key = (t) => `${t.file} ${t.name}`;
  const listed = new Set([...allowed, ...toGo].map(key));
  const there = new Set(found.map(key));
  return {
    extra: found.filter((f) => !listed.has(key(f))).map((f) => `${key(f)} ("${f.word}")`),
    stale: [...allowed, ...toGo].filter((t) => !there.has(key(t))).map(key),
  };
}

/** Runs `fn` with a canvas that counts the calls drawn on it, and returns what it gave. */
function counting(fn, calls) {
  const ctx = new Proxy({}, {
    get: (t, k) => (k in t ? t[k] : k.startsWith('create') ? () => ({ addColorStop() {} }) : (...a) => (calls.push(k), undefined)),
  });
  const was = globalThis.document;
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
  try {
    return fn();
  } finally {
    globalThis.document = was;
  }
}

describe('the kits by thing (#1414)', () => {
  it('says why each allowed one is a one-off and which issue moves each one still to go', () => {
    for (const a of LIST.allowed) expect(a.why, `${a.file} ${a.name}`).toMatch(/\S/);
    for (const t of LIST.toGo) expect(t.issue, `${t.file} ${t.name}`).toBeGreaterThan(0);
  });

  it('finds a kit word in a name by its parts, not inside another word', () => {
    expect(kitWordIn('stoneTexture')).toBe('stone');
    expect(kitWordIn('buildGateposts')).toBe('post');
    expect(kitWordIn('gritstoneTexture')).toBe('stone');
    expect(kitWordIn('postboxTexture')).toBe(null);
    expect(kitWordIn('stainlessTexture')).toBe(null);
  });

  it('fails a planted stone texture outside the kits, and leaves one inside them alone', () => {
    const planted = {
      'src/world/somewhere.js': 'export function stoneTexture(random) {}\nexport const wallPaint = (x) => x;\nfunction concreteTexture() {}',
      'src/world/kits/stone.ts': 'export function stoneTexture(random, kind) {}',
    };
    const found = kitThings(Object.keys(planted), (f) => planted[f]);
    expect(found.map((f) => f.name)).toEqual(['stoneTexture', 'wallPaint']);
    expect(againstLists(found, { allowed: [], toGo: [] }).extra).toEqual(['src/world/somewhere.js stoneTexture ("stone")', 'src/world/somewhere.js wallPaint ("wall")']);
    expect(againstLists([], { allowed: [], toGo: [{ file: 'src/x.js', name: 'gateLeaf', issue: 1 }] }).stale).toEqual(['src/x.js gateLeaf']);
  });

  it('has no kit thing outside src/world/kits/ beyond what is listed', () => {
    const { extra, stale } = againstLists(kitThings(walk('src')), LIST);
    expect(extra, 'a kit thing outside the kits: take it from the kit, move it into one, or list it in tools/kitWords.json with why').toEqual([]);
    expect(stale, 'gone already: take it off its list in tools/kitWords.json').toEqual([]);
  });

  it('draws every kind of stone, concrete and galvanised steel, and refuses a kind it has not got', () => {
    const calls = [];
    const ctx = new Proxy({}, {
      get: (t, k) => (k in t ? t[k] : k.startsWith('create') ? () => ({ addColorStop() {} }) : (...a) => (calls.push(k), undefined)),
    });
    const was = globalThis.document;
    globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
    try {
      for (const [make, kinds] of [[stoneTexture, STONE_KINDS], [concreteTexture, CONCRETE_KINDS], [galvanisedTexture, GALVANISED_KINDS]]) {
        for (const kind of kinds) {
          calls.length = 0;
          expect(make(createRandom(1), kind, { wear: createRandom(2) }).image, kind).toBeTruthy(); // the hardstanding weathers from a stream of its own
          expect(calls.length, kind).toBeGreaterThan(20);
        }
        expect(() => make(createRandom(1), 'marble')).toThrow(/marble/);
      }
    } finally {
      globalThis.document = was;
    }
    expect(STONE_KINDS).toEqual(['rubble', 'dressed', 'tooled', 'old', 'new', 'slate', 'gritstone', 'pit', 'gravel', 'field', 'hardcore', 'pebble']);
    expect(CONCRETE_KINDS).toEqual(['floor', 'slab', 'poured', 'precast', 'scraped', 'panel', 'hardstanding', 'shuttered', 'bays']);
    expect(GALVANISED_KINDS).toEqual(['spangle', 'plain', 'bright', 'dull', 'field', 'weathered']);
  });
});

describe('the timber, walls and ground kits (#1416)', () => {
  it('draws every kind of timber and oil stain, and refuses a kind it has not got', () => {
    for (const [make, kinds, colour] of [[timberTexture, TIMBER_KINDS, { bare: [90, 70, 50], painted: '#4d6a56', boards: '#7d2a22' }], [oilStainTexture, STAIN_KINDS, {}]]) {
      for (const kind of kinds) {
        const calls = [];
        expect(counting(() => make(createRandom(1), kind, colour[kind]), calls).image, kind).toBeTruthy();
        expect(calls.length, kind).toBeGreaterThan(0);
      }
      expect(() => make(createRandom(1), 'mahogany')).toThrow(/mahogany/);
    }
    expect(TIMBER_KINDS).toEqual(['bare', 'painted', 'boards', 'bark', 'treated']); // bark for a cut log, #738
    expect(STAIN_KINDS).toEqual(['pool', 'blot']);
    const boards = counting(() => timberTexture(createRandom(1), 'boards', '#7d2a22', { repeat: [2, 3] }), []);
    expect(boards.repeat.toArray()).toEqual([2, 3]);
  });

  it('makes each grate as pieces lying on the ground, and refuses one it has not got', () => {
    expect(GRATE_KINDS).toEqual(['road', 'gully', 'trap']);
    for (const kind of GRATE_KINDS) {
      const pieces = gratePieces(kind);
      expect(new Set(pieces.map((p) => p.role)), kind).toEqual(new Set({ road: ['frame', 'sump', 'bars'], gully: ['sump', 'bars'], trap: ['kerb', 'sump', 'bars'] }[kind]));
      for (const p of pieces) {
        p.geo.computeBoundingBox();
        expect(p.geo.boundingBox.max.y, kind).toBeLessThan(0.06); // flush with the ground it lies in
      }
    }
    expect(() => gratePieces('manhole')).toThrow(/manhole/);
  });

  it('builds a drystone wall that follows the ground, with a gap where its gate is and a collider a piece', () => {
    const boxes = [];
    const build = (gate) => counting(() => drystoneWall({
      sides: [{ from: [0, 0], to: [26, 0], gate }],
      heights: { heightAt: (x) => x * 0.1 },
      fixedBox: (...a) => boxes.push(a),
      random: createRandom(3),
    }), []);
    const whole = build();
    expect(boxes.length).toBe(10); // 26 m in pieces of at most 2.6 m
    expect(whole.children.length).toBe(2); // the stone and the coping, merged
    boxes.length = 0;
    build({ x: 13, width: 3 });
    expect(boxes.length).toBeLessThan(10);
    expect(boxes.every(([x]) => Math.abs(x - 13) >= 1.5)).toBe(true);
    const tops = boxes.map(([x, y, , , hy]) => y + hy);
    expect(Math.max(...tops)).toBeGreaterThan(2.6 + DRYSTONE.height - 0.1); // it climbs the slope with the ground
  });
});

describe('the village\'s walls from the walls kit (#1906)', () => {
  it('lays a drystone wall otherwise by its look, in the materials given, with the caller\'s colliders or none', () => {
    let draws = 0;
    const random = () => (draws++, 0.5);
    const stone = new THREE.MeshStandardMaterial();
    const pieces = [];
    const boxes = [];
    const look = { height: 1.2, thickness: 0.5, piece: 6, sink: 0.6, tile: 0.8, coping: 0.16, copingOver: 0.16, copingLonger: 0.04, copingSink: 0.02, copingTile: 0.5, footing: 'middle', throughStones: false };
    const wall = drystoneWall({
      sides: [{ from: [0, 0], to: [13, 0] }], heights: { heightAt: (x) => x * 0.1 }, fixedBox: (...a) => boxes.push(a), random,
      look, stone, cap: stone, collider: (p) => pieces.push(p),
    });
    expect(draws).toBe(0); // no stone of its own drawn and no through-stones: nothing dealt after it moves
    expect(boxes).toEqual([]); // the caller's collider in place of the kit's
    expect(pieces.map((p) => [p.length.toFixed(2), p.ground.toFixed(3), (p.top - p.bottom).toFixed(2)])).toEqual([
      ['4.35', '0.217', '1.80'], ['4.35', '0.650', '1.80'], ['4.35', '1.083', '1.80'], // 13 m in three pieces of at most 6, each on the ground at its middle
    ]);
    expect(wall.children.map((m) => m.material)).toEqual([stone]); // a coping of the wall's own stone in the stone's mesh
    const box = new THREE.Box3().setFromObject(wall);
    expect(box.min.y).toBeCloseTo(0.217 - 0.6, 3); // 60 cm into the ground under the first piece
    expect(box.max.y).toBeCloseTo(1.083 + 1.2 + 0.14, 3); // the last piece's coping, 16 cm deep sitting 2 cm into its top
    expect(box.max.z - box.min.z).toBeCloseTo(0.5 + 0.16, 5); // the coping 8 cm proud of each face
    const none = drystoneWall({ sides: [{ from: [0, 0], to: [13, 0] }], heights: { heightAt: () => 0 }, fixedBox: (...a) => boxes.push(a), random, look, stone, collider: null });
    expect(boxes).toEqual([]); // no collider at all
    expect(none.children.length).toBe(2); // the stone, and the kit's own grey coping
    // On the highest of the ground at its middle and its ends: 8 m in two pieces, up a slope, so each stands on its upper end.
    pieces.length = 0;
    const highest = drystoneWall({
      sides: [{ from: [0, 0], to: [8, 0] }], heights: { heightAt: (x) => x * 0.1 }, fixedBox: (...a) => boxes.push(a), random,
      look: { ...look, piece: 4, footing: 'highest' }, stone, cap: stone, collider: (p) => pieces.push(p),
    });
    expect(pieces.map((p) => p.ground.toFixed(3))).toEqual(['0.400', '0.800']);
    expect(new THREE.Box3().setFromObject(highest).min.y).toBeCloseTo(0.4 - 0.6, 3);
  });

  it('builds the small farm\'s yard wall and the closed village\'s boundary walls with it', async () => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    try {
      const { buildVillage } = await import('../src/world/villageProps.ts');
      const built = (layout) => {
        const scene = new THREE.Scene();
        const colliders = [];
        const context = headlessContext();
        drystoneWall.mockClear();
        buildVillage({ ...context, scene, layout, fixedBox: (...a) => colliders.push(a) });
        return { scene, colliders, heights: context.heights, walls: drystoneWall.mock.results.map((r) => r.value) };
      };
      // The game's: the yard wall round the small farm on the lane, its north and south walls and its east and west 2 cm lower.
      const open = built(LAYOUT);
      const farm = open.scene.getObjectByName('village-farm-walls');
      expect(open.walls.filter((w) => w.parent === farm).length).toBe(2);
      expect(open.walls.filter((w) => w.parent !== farm).map((w) => w.parent.name)).toEqual(['small farm garden wall', 'small farm garden wall', ...Array(10).fill('garage-walls'), 'village', 'village', 'car-park-edge']); // its farmhouse's front garden's, front and sides (#1513), and the garage's forecourt's: two (#1520), then four more lengths and the four piers they end on (#1533), and two street houses' front walls (#1528), and the pub's car park's (#1536)
      expect(open.scene.getObjectByName('village-walls')).toBeUndefined();
      // Its own collider a piece, never turned: as thick as the coping across the wall, from 10 cm under the ground at its middle to 10 cm over the top.
      const { yard, wall, wallHeight } = villageShape(LAYOUT).v.approach.farm;
      const across = (wall + 0.16) / 2;
      const ups = [wallHeight / 2 + 0.1, (wallHeight - 0.02) / 2 + 0.1];
      const yardBoxes = open.colliders.filter(([, , , hx, hy, hz, yaw]) => yaw === undefined && ups.some((u) => Math.abs(hy - u) < 1e-9) && (Math.abs(hx - across) < 1e-9 || Math.abs(hz - across) < 1e-9));
      expect(yardBoxes.length).toBe(30);
      for (const [x, y, z, hx, hy, hz] of yardBoxes) {
        const eastOrWest = Math.abs(x - yard.minX) < 1e-6 || Math.abs(x - yard.maxX) < 1e-6;
        expect(eastOrWest ? hx : hz).toBeCloseTo(across, 9); // across the wall, whichever way it runs
        expect(y).toBeCloseTo(open.heights.heightAt(x, z) + hy - 0.1, 6);
      }
      // The first farm's village, its street shut by a gate at its end, is walled in on three sides as well.
      const street = roadNetwork(LAYOUT).road('street').samples;
      const [a, b] = street.slice(-2);
      const beyond = [0, 10, 20, 30].map((d) => [b.x + (b.x - a.x) * d, b.z + (b.z - a.z) * d + d * 0.2]);
      const closed = built({ ...LAYOUT, village: { ...LAYOUT.village, end: { beyond, back: 6, rise: 1.5 } } });
      expect(closed.walls.length).toBe(18); // the farm's two, its garden's two, the garage's ten (#1520, #1533), these, two street houses' (#1528) and the car park's (#1536)
      expect(closed.walls[14].parent).toBe(closed.scene.getObjectByName('village-walls'));
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
