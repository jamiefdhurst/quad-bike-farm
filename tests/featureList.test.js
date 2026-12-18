import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineFeature, FeatureList, tuningGroup, breakdownStage } from '../src/core/feature.ts';
import { TUNE } from '../src/core/tuning.ts';
import { FeatureGuard } from '../src/core/featureGuard.ts';
import { FEATURES, FRAME_POINTS } from '../src/features.ts';
import { standInGame } from './helpers/standInGame.js';
import { namesFeatureReads } from './helpers/featureNeeds.js';
import { readSource } from '../tools/sourceFiles.mjs';

// The features the game loops over (#1885): core/feature.ts runs them, src/features.ts lists them in frame order.

const POINTS = ['farm features: a', 'farm features: b', 'girls: c'];
const quietGuard = () => new FeatureGuard(() => {}, () => 0);
const feature = (name, stage, more = {}) => defineFeature({ name, stage, update: () => {}, ...more });
const frame = () => ({ dt: 0.016, ridden: null, input: {}, auto: true });

/** Sets up a list and runs every point once, as Game.frame does. */
const runAll = (list, fr = frame(), guard = quietGuard(), game = {}) => {
  for (const p of POINTS) list.run(p, fr, guard, game);
  return guard;
};

describe('a feature', () => {
  it('needs a name, an update and a stage naming its stage of the frame', () => {
    expect(() => defineFeature({ stage: 'girls: a', update: () => {} })).toThrow('name');
    expect(() => defineFeature({ name: 'x', stage: 'girls: a' })).toThrow('update');
    expect(() => defineFeature({ name: 'x', stage: 'girls', update: () => {} })).toThrow('stage');
    const f = feature('x', 'girls: a');
    expect(f.when).toBeNull();
    expect(f.needs).toEqual([]);
    expect(f.tuning(null)).toEqual([]);
    expect(breakdownStage('world, weather and effects: boards')).toBe('world, weather and effects');
  });
});

describe('the feature list', () => {
  it('runs its features in the order they are listed, across the frame\'s points', () => {
    const ran = [];
    const log = (name) => ({ update: () => ran.push(name) });
    const list = new FeatureList([
      feature('one', 'farm features: a', log('one')),
      feature('two', 'farm features: a', log('two')),
      feature('three', 'farm features: b', log('three')),
      feature('four', 'girls: c', log('four')),
    ], POINTS);
    list.setUp({}, () => {});
    runAll(list);
    runAll(list);
    expect(ran).toEqual(['one', 'two', 'three', 'four', 'one', 'two', 'three', 'four']);
  });

  it('refuses a list out of frame order, or a point the frame has not got', () => {
    expect(() => new FeatureList([feature('late', 'farm features: b'), feature('early', 'farm features: a')], POINTS)).toThrow('runs before it');
    expect(() => new FeatureList([feature('lost', 'farm features: z')], POINTS)).toThrow('not a point');
    expect(() => new FeatureList([], POINTS).run('farm features: z', frame(), quietGuard(), {})).toThrow('not a point');
  });

  it('refuses two features with one name', () => {
    expect(() => new FeatureList([feature('same', 'farm features: a'), feature('same', 'girls: c')], POINTS)).toThrow('Two features are called same');
  });

  it('carries on past a feature that throws, and the guard counts it under its name', () => {
    const ran = [];
    const list = new FeatureList([
      feature('first', 'farm features: a', { update: () => ran.push('first') }),
      feature('broken', 'farm features: a', { update: () => { throw new Error('snapped'); } }),
      feature('after', 'farm features: a', { update: () => ran.push('after') }),
    ], POINTS);
    list.setUp({}, () => {});
    const guard = runAll(list);
    expect(ran).toEqual(['first', 'after']);
    expect(guard.failures.get('broken')).toMatchObject({ count: 1, first: 'snapped' });
  });

  it('runs a feature only while its `when` holds, asked with the game and the frame', () => {
    const ran = [];
    const game = { snowing: false };
    const list = new FeatureList([
      feature('plough', 'farm features: a', { when: (g, f) => g.snowing && f.auto, update: () => ran.push('plough') }),
      feature('always', 'girls: c', { update: () => ran.push('always') }),
    ], POINTS);
    list.setUp(game, () => {});
    runAll(list, frame(), quietGuard(), game);
    game.snowing = true;
    runAll(list, { ...frame(), auto: false }, quietGuard(), game);
    runAll(list, frame(), quietGuard(), game);
    expect(ran).toEqual(['always', 'always', 'plough', 'always']);
  });

  it('sets each up in turn, keeps it in its field and registers its tuning', () => {
    const order = [];
    const registered = [];
    const game = {};
    const params = { speed: 1 };
    const list = new FeatureList([
      feature('a', 'farm features: a', { field: 'aHost', setup: () => (order.push('a'), { params }), tuning: (h) => [tuningGroup(TUNE.world, 'A', h.params, { speed: [0, 2, 0.1] })] }),
      feature('b', 'girls: c', { setup: (g) => (order.push(`b saw ${!!g.aHost}`), 'b host') }),
    ], POINTS);
    list.setUp(game, (category, name, p, ranges) => registered.push([category, name, p, ranges]));
    expect(order).toEqual(['a', 'b saw true']);
    expect(game.aHost).toEqual({ params });
    expect(registered).toEqual([[TUNE.world, 'A', params, { speed: [0, 2, 0.1] }]]);
  });

  it('hands each update what its setup made and the one frame object, and makes no function for it each frame', () => {
    const seen = [];
    const guard = { run: (name, fn, a, b) => (seen.push([name, fn, a, b]), fn(a, b), true) };
    const update = (host, fr) => (host.steps += fr.dt);
    const list = new FeatureList([feature('x', 'farm features: a', { setup: () => ({ steps: 0 }), update })], POINTS);
    list.setUp({}, () => {});
    const fr = frame();
    runAll(list, fr, guard);
    runAll(list, fr, guard);
    expect(seen).toHaveLength(2);
    expect(seen[0][1]).toBe(update);
    expect(seen[1][1]).toBe(update);
    expect(seen[1][2]).toBe(seen[0][2]);
    expect(seen[1][3]).toBe(fr);
    expect(seen[1][2].steps).toBeCloseTo(0.032);
  });
});

describe('the stand-in game', () => {
  const f = feature('lane', 'farm features: a', { needs: ['weather', 'units'] });

  it('gives what the feature named and throws on anything else', () => {
    const g = standInGame(f, { weather: { snow: 1 } });
    expect(g.weather.snow).toBe(1);
    expect(g.units).toBeUndefined();
    expect(() => g.hud).toThrow('lane read game.hud, which is not in its needs');
  });

  it('refuses a value for a name the feature did not name', () => {
    expect(() => standInGame(f, { hud: {} })).toThrow('not in its needs');
  });

  it('holds a real feature to its needs when it is set up', () => {
    const chains = FEATURES.find((x) => x.name === 'updateSnowChains');
    const fake = { audioHub: { ctx: null }, units: [], interaction: { add: () => {} } };
    expect(() => chains.setup(standInGame(chains, fake))).not.toThrow();
    const reader = feature('reader', 'girls: c', { needs: ['weather'], setup: (g) => g.hud.toast });
    expect(() => reader.setup(standInGame(reader))).toThrow('reader read game.hud');
  });
});

describe('the game\'s list (src/features.ts)', () => {
  const game = readSource('src/game.ts');
  const frameBody = game.slice(game.indexOf('\n  frame(): void {'), game.indexOf('\n  }\n', game.indexOf('\n  frame(): void {')));
  const listFile = readSource('src/features.ts');

  it('is a valid list: one name each, every stage a point of the frame, in frame order', () => {
    expect(() => new FeatureList(FEATURES, FRAME_POINTS)).not.toThrow();
  });

  it('runs each point once in frame(), in the order FRAME_POINTS gives, inside the stage of the frame its name says', () => {
    const calls = [...frameBody.matchAll(/this\.features\.run\('([^']+)'/g)].map((m) => m[1]);
    expect(calls).toEqual(FRAME_POINTS);
    const laps = [...frameBody.matchAll(/fb\.lap\('([^']+)'/g)].map((m) => ({ name: m[1], at: m.index }));
    for (const point of FRAME_POINTS) {
      const at = frameBody.indexOf(`this.features.run('${point}'`);
      expect(laps.find((l) => l.at > at)?.name, point).toBe(breakdownStage(point));
    }
  });

  it('leaves no line of its own in frame() or game.ts for a feature on it', () => {
    for (const f of FEATURES) expect(game.includes(`'${f.name}'`), f.name).toBe(false);
  });

  it('names in each feature\'s needs exactly what its files read from the game', () => {
    const fileOf = new Map([...listFile.matchAll(/import \{ (\w+) \} from '\.\/([^']+)'/g)].map((m) => [m[1], resolve('src', m[2])]));
    const byName = new Map(FEATURES.map((f) => [f, [...fileOf].find(([, file]) => readFileSync(file, 'utf8').includes(`name: '${f.name}'`))?.[1]]));
    for (const f of FEATURES) {
      expect(byName.get(f), f.name).toBeTruthy();
      expect([...f.needs].sort(), f.name).toEqual(namesFeatureReads(byName.get(f)));
    }
  });
});
