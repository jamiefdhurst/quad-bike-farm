import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { sourceFiles } from '../tools/sourceFiles.mjs';
import { chances, stream, streamSeed, vehicleLuck } from '../src/core/random.ts';

const take = (random, n = 8) => Array.from({ length: n }, () => random());

describe('named streams (#1893)', () => {
  it('gives the same numbers for the same seed and name, and others for another of either', () => {
    expect(take(stream(7, 'quirks'))).toEqual(take(stream(7, 'quirks')));
    expect(take(stream(7, 'quirks'))).not.toEqual(take(stream(7, 'plates')));
    expect(take(stream(7, 'quirks'))).not.toEqual(take(stream(8, 'quirks')));
  });
  it('moves no stream when another is made or drawn from', () => {
    const alone = take(stream(7, 'quirks'));
    const quirks = stream(7, 'quirks');
    const other = stream(7, 'something new');
    expect(Array.from({ length: 8 }, () => (other(), quirks()))).toEqual(alone);
  });
  it('deals each day and each vehicle apart', () => {
    expect(take(stream(7, 'outfit', 1))).not.toEqual(take(stream(7, 'outfit', 2)));
    expect(take(stream(7, 'mot', 'bruin'))).not.toEqual(take(stream(7, 'mot', 'bruin-2')));
  });
  it('starts near seeds and near names far apart, with no two the same', () => {
    const starts = new Set();
    const firsts = [];
    for (let seed = 1; seed <= 200; seed++) for (const name of ['a', 'b', 'ab', 'ba', 'a/1', 'a/2']) {
      starts.add(streamSeed(seed, name));
      firsts.push(stream(seed, name)());
    }
    expect(starts.size).toBe(1200);
    expect(firsts.reduce((s, v) => s + v, 0) / firsts.length).toBeCloseTo(0.5, 1);
  });
});

describe('a girl\'s own streams (#1893)', () => {
  it('gives her the same numbers for a seed, apart from her friend\'s', () => {
    expect(take(chances(7, 'girl', 'amy')('fidget'))).toEqual(take(chances(7, 'girl', 'amy')('fidget')));
    expect(take(chances(7, 'girl', 'amy')('fidget'))).not.toEqual(take(chances(7, 'girl', 'jess')('fidget')));
    expect(take(chances(7, 'girl', 'amy')('fidget'))).toEqual(take(stream(7, 'girl', 'amy', 'fidget')));
  });
  it('carries a stream on where it was left, and a blink moves nothing else of hers', () => {
    const alone = take(chances(7, 'girl', 'amy')('driving'));
    const her = chances(7, 'girl', 'amy');
    expect(Array.from({ length: 8 }, () => (her('blink')(), her('driving')()))).toEqual(alone);
  });
  it('names each where it is drawn, and draws one name in two files only where it is one chance', () => {
    const ONE_CHANCE = ['agenda', 'gait', 'showOff', 'think']; // dealt as she is made and again by the module that goes on with it
    const at = new Map();
    const unnamed = [];
    for (const f of sourceFiles('src')) {
      const text = readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
      for (const m of text.matchAll(/\b(?:chance|randomBetween)\('(\w+)'/g)) at.set(m[1], new Set([...(at.get(m[1]) ?? []), f]));
      for (const m of text.matchAll(/\.chance\((?!')\w+\)/g)) unnamed.push(`${f} ${m[0]}`);
    }
    expect(at.size).toBeGreaterThan(45); // the search still finds them
    expect([...at].filter(([, files]) => files.size > 1).map(([name]) => name).sort()).toEqual(ONE_CHANCE);
    expect(unnamed.sort()).toEqual(['src/npc/companion.ts .chance(name)', 'src/npc/drivingTest.ts .chance(skill)']); // randomBetween, handed its name; and a chance of passing
  });
});

describe('a vehicle\'s own luck in the day (#1893)', () => {
  it('deals each vehicle apart, and the same vehicle the same on the same seed', () => {
    expect(take(vehicleLuck(7, 'bruin')('faults'))).toEqual(take(vehicleLuck(7, 'bruin')('faults')));
    expect(take(vehicleLuck(7, 'bruin')('faults'))).not.toEqual(take(vehicleLuck(7, 'bruin-2')('faults')));
    expect(take(vehicleLuck(7, 'bruin')('stickyStarter'))).not.toEqual(take(vehicleLuck(7, 'hornet')('stickyStarter')));
    expect(take(vehicleLuck(7, 'bruin')('faults'))).not.toEqual(take(vehicleLuck(8, 'bruin')('faults')));
  });
  it('moves nothing of one vehicle when another\'s engine is drawn from', () => {
    const alone = take(vehicleLuck(7, 'bruin')('engine'));
    const bruin = vehicleLuck(7, 'bruin');
    const hornet = vehicleLuck(7, 'hornet');
    expect(Array.from({ length: 8 }, () => (hornet('engine')(), bruin('engine')()))).toEqual(alone);
  });
});

describe('the streams the game uses (#1893)', () => {
  // Built in two places (the load, and when one is delivered or bought), each with the vehicle's id or its place after the name.
  const SHARED = ['vehicle', 'vehicleTopRpm', 'faults', 'riders'];
  const files = sourceFiles('src').filter((f) => f !== 'src/core/random.ts').map((f) => [f, readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')]);

  // Not streams of the game's: `streamOf` itself, which hands its name on, and the Moor's stream of water. A dealer's name (`chances`) is
  // counted with the streams', as `chances(seed, 'postVan')('engine')` is the stream `postVan/engine`.
  const NOT_NAMED = ['src/npc/menuGame.ts', 'src/world/moor.ts'];
  const NAMED = /\b(?:stream(?:Of)?|chances)\((?:[^()',]|\([^()]*\))+, '(\w+)'/g;

  it('gives every kind of chance a name no other has: on a farm\'s first day both seeds are the same, so a shared name would deal the same', () => {
    const uses = new Map();
    for (const [f, text] of files) for (const m of text.matchAll(NAMED)) uses.set(m[1], [...(uses.get(m[1]) ?? []), f]);
    expect(uses.size).toBeGreaterThan(130); // the search still finds them
    expect([...uses].filter(([name, at]) => at.length > 1 && !SHARED.includes(name))).toEqual([]);
  });

  it('writes each name as plain text, so the search above misses none', () => {
    const calls = (text, re) => [...text.matchAll(re)].length;
    expect(files.filter(([f, text]) => !NOT_NAMED.includes(f) && calls(text, /(?<![.\w])(?:stream(?:Of)?|chances)\(/g) !== calls(text, NAMED)).map(([f]) => f)).toEqual([]);
  });

  it('numbers none by hand, nor draws from a seed with no name', () => {
    expect(files.filter(([, text]) => /seed(?: \?\? 0\))? \^/i.test(text)).map(([f]) => f)).toEqual([]);
    // A radio station's seed is its own, the same on every farm.
    expect(files.filter(([f, text]) => f !== 'src/audio/radioStation.ts' && /createRandom\([^;\n]*seed/i.test(text)).map(([f]) => f)).toEqual([]);
  });
});
