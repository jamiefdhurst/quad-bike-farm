import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { createRandom } from '../src/core/random.ts';
import { stoneTexture, STONE_KINDS } from '../src/world/kits/stone.ts';
import { concreteTexture, CONCRETE_KINDS } from '../src/world/kits/concrete.ts';
import { galvanisedTexture, GALVANISED_KINDS } from '../src/world/kits/metal.js';
import { timberTexture, TIMBER_KINDS } from '../src/world/kits/timber.js';
import { drystoneWall, DRYSTONE } from '../src/world/kits/walls.js';
import { oilStainTexture, STAIN_KINDS, gratePieces, GRATE_KINDS } from '../src/world/kits/ground.js';
import { isSource } from '../tools/sourceFiles.mjs';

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
    expect(STONE_KINDS).toEqual(['rubble', 'dressed', 'old', 'new', 'slate', 'gritstone', 'pit']);
    expect(CONCRETE_KINDS).toEqual(['floor', 'slab', 'poured', 'precast', 'scraped', 'panel', 'hardstanding']);
    expect(GALVANISED_KINDS).toEqual(['spangle', 'plain', 'bright', 'dull']);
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
    expect(TIMBER_KINDS).toEqual(['bare', 'painted', 'boards']);
    expect(STAIN_KINDS).toEqual(['pool', 'blot']);
    const boards = counting(() => timberTexture(createRandom(1), 'boards', '#7d2a22', { repeat: [2, 3] }), []);
    expect(boards.repeat.toArray()).toEqual([2, 3]);
  });

  it('makes each grate as pieces lying on the ground, and refuses one it has not got', () => {
    expect(GRATE_KINDS).toEqual(['road', 'gully']);
    for (const kind of GRATE_KINDS) {
      const pieces = gratePieces(kind);
      expect(new Set(pieces.map((p) => p.role)), kind).toEqual(new Set(kind === 'road' ? ['frame', 'sump', 'bars'] : ['sump', 'bars']));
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
