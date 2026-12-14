import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { createRandom } from '../src/core/random.js';
import { stoneTexture, STONE_KINDS } from '../src/world/kits/stone.js';
import { concreteTexture, CONCRETE_KINDS } from '../src/world/kits/concrete.js';
import { galvanisedTexture, GALVANISED_KINDS } from '../src/world/kits/metal.js';

// The second of anything goes into a kit by thing in src/world/kits/ (the rule of two, #1413), and this holds it (#1414): an exported function whose
// name has a kit word, outside the kits, fails unless tools/kitWords.json lists it as a one-off (`allowed`, with why) or still to move (`toGo`, with
// the issue that moves it), as tests/noOldFarm.test.js does for the old farm's words.
const LIST = JSON.parse(readFileSync('tools/kitWords.json', 'utf8'));
const KITS = 'src/world/kits/';

const walk = (dir) => readdirSync(dir).flatMap((f) => {
  const p = path.join(dir, f);
  return statSync(p).isDirectory() ? walk(p) : p.endsWith('.js') ? [p] : [];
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
    for (const m of read(file).matchAll(/^export (?:async )?function\*? ?(\w+)|^export const (\w+) = (?:async )?(?:\([^)]*\)|\w+) =>/gm)) {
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
      'src/world/kits/stone.js': 'export function stoneTexture(random, kind) {}',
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
