import { describe, it, expect } from 'vitest';
import { Coats, DEFAULT_COAT_PARAMS, COATS, COAT_PALETTE, dealCoatColours, hoodUp, isCoatWeather } from '../src/npc/coats.js';
import { Jumpers, DEFAULT_JUMPER_PARAMS } from '../src/npc/jumpers.js';
import { createRandom } from '../src/core/random.js';

const P = { ...DEFAULT_COAT_PARAMS, startAfter: 0, wetFor: 5, dryFor: 10 };
const rail = { x: 0, z: 0 };
const girl = (id, over = {}) => ({ id, free: true, x: 10, z: 0, ...over });
const rain = { warmth: 0.3, rain: 0.6 };
const dull = { warmth: 0.2, rain: 0 };

function run(c, secs, ctx) {
  const out = [];
  for (let t = 0; t < secs; t += 1) {
    out.push(...c.update(1, ctx));
    const offer = c.offers(ctx)[0];
    if (offer) out.push(c.take(offer));
  }
  return out;
}

describe('Coats', () => {
  it('offers a coat once she has been rained on a while, as a coat', () => {
    const c = new Coats({ ...P }, () => 0);
    expect(run(c, 4, { weather: rain, girls: [girl('amy')], rail })).toEqual([]);
    c.update(1, { weather: rain, girls: [girl('amy')], rail });
    expect(c.offers({ weather: rain, girls: [girl('amy')], rail })[0]).toMatchObject({ key: 'coat', girl: 'amy', jumper: COATS[0].id });
  });

  it('is for rain, not a cold dry day (that is a jumper)', () => {
    expect(isCoatWeather(dull, P)).toBe(false);
    expect(isCoatWeather(rain, P)).toBe(true);
    const c = new Coats({ ...P }, () => 0);
    expect(run(c, 60, { weather: dull, girls: [girl('amy')], rail })).toEqual([]);
    const j = new Jumpers({ ...DEFAULT_JUMPER_PARAMS, startAfter: 0, coldFor: 5 }, () => 0);
    expect(run(j, 10, { weather: dull, girls: [girl('amy')], rail })[0]).toMatchObject({ type: 'fetch', jumper: 'left' });
  });

  it('hangs it up after a dry spell, not straight away', () => {
    const c = new Coats({ ...P }, () => 0);
    const ctx = { weather: rain, girls: [girl('amy')], rail };
    const fetch = run(c, 10, ctx).find((e) => e.type === 'fetch');
    c.dressed('amy', fetch.jumper);
    expect(run(c, 9, { ...ctx, weather: dull })).toEqual([]);
    expect(run(c, 2, { ...ctx, weather: dull })[0]).toMatchObject({ type: 'hang', girl: 'amy', jumper: fetch.jumper });
  });

  it('gives each girl a different coat, two at most', () => {
    const c = new Coats({ ...P }, () => 0);
    const fetches = run(c, 30, { weather: rain, girls: [girl('amy'), girl('jess'), girl('third')], rail }).filter((e) => e.type === 'fetch');
    expect(fetches).toHaveLength(2);
    expect(new Set(fetches.map((e) => e.jumper)).size).toBe(2);
  });

  it('deals each farm two different colours from the palette, the same each time', () => {
    const a = dealCoatColours(createRandom(5));
    expect(a).toEqual(dealCoatColours(createRandom(5)));
    expect(new Set(a).size).toBe(2);
    for (const col of a) expect(COAT_PALETTE.map((q) => q.color)).toContain(col);
    expect(new Coats(P, Math.random, a).colourOf('coatRight')).toBe(a[1]);
  });
});

describe('the hood', () => {
  const on = { coat: true, helmet: false, covered: false };
  it('goes up in proper rain and down once it has nearly stopped, staying put in between', () => {
    expect(hoodUp(false, { ...on, rain: 0.5 }, P)).toBe(true);
    expect(hoodUp(true, { ...on, rain: 0.2 }, P)).toBe(true);
    expect(hoodUp(false, { ...on, rain: 0.2 }, P)).toBe(false);
    expect(hoodUp(true, { ...on, rain: 0.05 }, P)).toBe(false);
  });

  it('is never up without a coat, under a helmet or with a roof over her', () => {
    expect(hoodUp(true, { ...on, coat: false, rain: 0.9 }, P)).toBe(false);
    expect(hoodUp(true, { ...on, helmet: true, rain: 0.9 }, P)).toBe(false);
    expect(hoodUp(true, { ...on, covered: true, rain: 0.9 }, P)).toBe(false);
  });

  it('reports only the girls whose hood changed', () => {
    const c = new Coats({ ...P }, () => 0);
    c.dressed('amy', 'coatLeft');
    const girls = [{ id: 'amy', helmet: false, covered: false }, { id: 'jess', helmet: false, covered: false }];
    expect(c.updateHoods(0.6, girls)).toEqual([{ girl: 'amy', up: true }]);
    expect(c.updateHoods(0.6, girls)).toEqual([]);
    expect(c.updateHoods(0.6, [{ ...girls[0], helmet: true }])).toEqual([{ girl: 'amy', up: false }]);
  });
});

describe('the hood from the debug panel', () => {
  it('goes the other way for a while whatever the rain, then follows the rain again', () => {
    const c = new Coats({ ...P }, () => 0);
    c.dressed('amy', 'coatLeft');
    const girls = [{ id: 'amy', helmet: false, covered: false }];
    expect(c.toggleHood('amy', 10)).toBe(true);
    expect(c.updateHoods(0, girls)).toEqual([{ girl: 'amy', up: true }]);
    expect(c.describe('amy')).toBe('on, hood up');
    c.clock += 11;
    expect(c.updateHoods(0, girls)).toEqual([{ girl: 'amy', up: false }]);
    expect(c.describe('jess')).toBe('none');
  });
});

describe('a coat left on a rack or a gate (#186)', () => {
  const fair = { warmth: 0.8, rain: 0 };
  const cool = { warmth: 0.3, rain: 0 };
  const gate = { kind: 'gate', id: 'south', x: 18, z: 0 };
  const quad = { kind: 'quad', id: 'farm300', x: 12, z: 3 };
  const ctxOf = (weather, over = {}) => ({ weather, girls: [girl('amy', { x: 10 })], rail, spots: [gate, quad], ...over });
  const slungOn = (spot) => {
    const c = new Coats({ ...P }, () => 0);
    c.dressed('amy', 'coatLeft');
    const [e] = run(c, 11, ctxOf(fair, { spots: [spot] }));
    c.slung(e.girl, e.jumper, e.spot);
    return c;
  };

  it('slings it over the nearest quad rack or gate after a dry spell, rather than walking it back', () => {
    const c = new Coats({ ...P }, () => 0);
    c.dressed('amy', 'coatLeft');
    expect(run(c, 9, ctxOf(fair))).toEqual([]);
    const [e] = run(c, 2, ctxOf(fair));
    expect(e).toEqual({ type: 'sling', girl: 'amy', jumper: 'coatLeft', spot: { kind: 'quad', id: 'farm300' } });
    c.slung(e.girl, e.jumper, e.spot);
    expect(c.worn.amy).toBeUndefined();
    expect(c.leftAt('coatLeft')).toEqual({ girl: 'amy', spot: { kind: 'quad', id: 'farm300' } });
    expect(c.onRail().map((x) => x.id)).toEqual(['coatRight']); // not back on the rack
    expect(c.free().map((x) => x.id)).toEqual(['coatRight']);
  });

  it('goes over a gate as well as a rack', () => {
    expect(slungOn(gate).leftAt('coatLeft').spot).toEqual({ kind: 'gate', id: 'south' });
  });

  it('walks it back as before with nothing near, or on a cool day', () => {
    const far = new Coats({ ...P }, () => 0);
    far.dressed('amy', 'coatLeft');
    expect(run(far, 11, ctxOf(fair, { spots: [{ ...gate, x: 400 }] }))[0]).toMatchObject({ type: 'hang', jumper: 'coatLeft' });
    const chilly = new Coats({ ...P }, () => 0);
    chilly.dressed('amy', 'coatLeft');
    expect(run(chilly, 11, ctxOf(cool))[0]).toMatchObject({ type: 'hang', jumper: 'coatLeft' });
  });

  it('stays there while it is fair, wherever she goes', () => {
    const c = slungOn(gate);
    expect(run(c, 600, ctxOf(fair, { girls: [girl('amy', { x: 150 })] }))).toEqual([]);
    expect(c.leftAt('coatLeft').spot).toEqual({ kind: 'gate', id: 'south' });
  });

  it('goes back on as it cools: she walks to it and puts it on', () => {
    const c = slungOn(gate);
    expect(run(c, 3, ctxOf(cool))).toEqual([]);
    const fetched = run(c, 5, ctxOf(cool)).find((e) => e.type === 'fetch');
    expect(fetched).toEqual({ type: 'fetch', girl: 'amy', jumper: 'coatLeft', from: { kind: 'gate', id: 'south', x: 18, z: 0 } });
    c.dressed('amy', 'coatLeft');
    expect(c.leftAt('coatLeft')).toBe(null);
    expect(c.worn.amy).toBe('coatLeft');
  });

  it('and when the rain comes back, before the rack', () => {
    const c = slungOn(quad);
    const fetched = run(c, 8, ctxOf(rain)).find((e) => e.type === 'fetch');
    expect(fetched).toMatchObject({ girl: 'amy', jumper: 'coatLeft', from: { kind: 'quad', id: 'farm300' } });
  });

  it('is left where it is while she is too far from it, or its quad is out of the spots for now (on its side)', () => {
    const c = slungOn(gate);
    expect(run(c, 20, ctxOf(cool, { girls: [girl('amy', { x: 900 })] })).filter((e) => e.type === 'fetch')).toEqual([]);
    expect(run(c, 20, ctxOf(cool, { spots: [quad] })).filter((e) => e.type === 'fetch')).toEqual([]);
    expect(c.leftAt('coatLeft').spot.id).toBe('south');
  });

  it('is walked back to the rack on a cool day, never tied round her waist as a jumper is', () => {
    const c = new Coats({ ...P }, () => 0);
    c.dressed('jess', 'coatLeft');
    const [e] = run(c, 11, ctxOf(cool, { girls: [girl('jess', { x: 10, tieChance: 1 })] }));
    expect(e).toMatchObject({ type: 'hang', girl: 'jess', jumper: 'coatLeft' });
    expect(c.isTied('jess')).toBe(false);
  });

  it('goes back on the rack when the quad it was left on has gone, but not while it is only out of reach', () => {
    const c = slungOn(quad);
    expect(c.pruneLeft((s) => s.id === 'farm300')).toBe(false);
    expect(c.leftAt('coatLeft')).not.toBe(null);
    expect(c.pruneLeft(() => false)).toBe(true);
    expect(c.leftAt('coatLeft')).toBe(null);
    expect(c.onRail().map((x) => x.id)).toEqual(['coatLeft', 'coatRight']);
  });

  it('is kept by the save: which coat, whose, and on which quad or gate', () => {
    const c = slungOn(gate);
    const kept = JSON.parse(JSON.stringify(c.captureLeft()));
    expect(kept).toEqual([{ coat: 'coatLeft', girl: 'amy', spot: { kind: 'gate', id: 'south' } }]);
    const d = new Coats({ ...P }, () => 0);
    d.restoreLeft(kept);
    expect(d.leftAt('coatLeft')).toEqual({ girl: 'amy', spot: { kind: 'gate', id: 'south' } });
    expect(d.onRail().map((x) => x.id)).toEqual(['coatRight']);
    d.restoreLeft(undefined); // an old save without it
    expect(d.leftAt('coatLeft')).toEqual({ girl: 'amy', spot: { kind: 'gate', id: 'south' } });
    const e = new Coats({ ...P }, () => 0);
    e.restoreLeft([{ coat: 'nonsense', girl: 'amy', spot: { kind: 'gate', id: 'x' } }, { coat: 'coatRight', girl: 'jess', spot: { kind: 'shed' } }]);
    expect(e.captureLeft()).toEqual([]);
  });
});
