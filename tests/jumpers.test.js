import { describe, it, expect } from 'vitest';
import { Jumpers, DEFAULT_JUMPER_PARAMS, isJumperWeather, JUMPERS, JUMPER_PALETTE, dealJumperColours } from '../src/npc/jumpers.js';
import { createRandom } from '../src/core/random.js';

const P = { ...DEFAULT_JUMPER_PARAMS, startAfter: 0, coldFor: 5, warmFor: 10 };
const rail = { x: 0, z: 0 };
const girl = (id, over = {}) => ({ id, free: true, x: 10, z: 0, ...over });
const cold = { warmth: 0.2, rain: 0 };
const warm = { warmth: 0.9, rain: 0 };

/** Steps for `secs` seconds and collects events, taking the first jumper she's offered each second (as a chooser that always says yes). */
function run(j, secs, ctx) {
  const out = [];
  for (let t = 0; t < secs; t += 1) {
    out.push(...j.update(1, ctx));
    const offer = j.offers(ctx)[0];
    if (offer) out.push(j.take(offer));
  }
  return out;
}

describe('isJumperWeather', () => {
  it('is cold or wet, not sunny and dry', () => {
    expect(isJumperWeather(cold, P)).toBe(true);
    expect(isJumperWeather({ warmth: 0.9, rain: 0.6 }, P)).toBe(true);
    expect(isJumperWeather(warm, P)).toBe(false);
  });
});

describe('Jumpers', () => {
  it('never sends her for one on its own: that is the chooser\'s', () => {
    const j = new Jumpers({ ...P }, () => 0);
    const out = [];
    for (let t = 0; t < 30; t++) out.push(...j.update(1, { weather: cold, girls: [girl('amy')], rail }));
    expect(out).toEqual([]);
    expect(j.offers({ weather: cold, girls: [girl('amy')], rail })[0]).toMatchObject({ key: 'jumper', girl: 'amy', weight: P.weight });
  });

  it('sends nobody for a jumper on a warm day', () => {
    const j = new Jumpers({ ...P }, () => 0);
    expect(run(j, 60, { weather: warm, girls: [girl('amy')], rail })).toEqual([]);
  });

  it('waits until she has been cold a while', () => {
    const j = new Jumpers({ ...P }, () => 0);
    expect(run(j, 4, { weather: cold, girls: [girl('amy')], rail })).toEqual([]);
    expect(run(j, 3, { weather: cold, girls: [girl('amy')], rail })[0]).toMatchObject({ type: 'fetch', girl: 'amy' });
  });

  it('does not send a girl who is busy, or too far away', () => {
    const j = new Jumpers({ ...P }, () => 0);
    expect(run(j, 30, { weather: cold, girls: [girl('amy', { free: false }), girl('jess', { x: 900 })], rail })).toEqual([]);
  });

  it('gives each girl a different jumper and stops at two', () => {
    const j = new Jumpers({ ...P }, () => 0);
    const girls = [girl('amy'), girl('jess'), girl('third')];
    const fetches = run(j, 30, { weather: cold, girls, rail }).filter((e) => e.type === 'fetch');
    expect(fetches).toHaveLength(JUMPERS.length);
    expect(new Set(fetches.map((e) => e.jumper)).size).toBe(JUMPERS.length);
  });

  it('only asks once while she is on her way, and forgets it after the timeout', () => {
    const j = new Jumpers({ ...P, timeout: 20 }, () => 0);
    const ctx = { weather: cold, girls: [girl('amy')], rail };
    expect(run(j, 15, ctx).filter((e) => e.type === 'fetch')).toHaveLength(1);
    expect(run(j, 15, ctx).filter((e) => e.type === 'fetch').length).toBeGreaterThan(0);
  });

  it('puts it on, then hangs it up after a warm spell', () => {
    const j = new Jumpers({ ...P }, () => 0);
    run(j, 10, { weather: cold, girls: [girl('amy')], rail });
    j.dressed('amy', 'left');
    expect(j.onRail().map((x) => x.id)).toEqual(['right']);
    expect(run(j, 30, { weather: cold, girls: [girl('amy')], rail })).toEqual([]);
    const events = run(j, 15, { weather: warm, girls: [girl('amy')], rail });
    expect(events[0]).toMatchObject({ type: 'hang', girl: 'amy', jumper: 'left' });
    j.hung('amy');
    expect(j.onRail()).toHaveLength(2);
  });

  it('a shower resets the warm spell', () => {
    const j = new Jumpers({ ...P }, () => 0);
    j.dressed('amy', 'left');
    const ctx = (weather) => ({ weather, girls: [girl('amy')], rail });
    run(j, 8, ctx(warm));
    run(j, 1, ctx(cold));
    expect(run(j, 8, ctx(warm))).toEqual([]);
  });

  it('forced, fetches at once', () => {
    const j = new Jumpers({ ...P, startAfter: 999, coldFor: 999 }, () => 1);
    j.forced = true;
    expect(j.update(1, { weather: cold, girls: [girl('amy')], rail })[0]).toMatchObject({ type: 'fetch' });
  });
});

describe('jumper lines and outfit', () => {
  it('both girls have lines for putting one on and taking it off', async () => {
    const { AMY_JUMPER_LINES, JESS_JUMPER_LINES } = await import('../src/npc/jumperLines.js');
    for (const k of ['jumperOn', 'jumperOff']) {
      expect(AMY_JUMPER_LINES[k].lines.length).toBeGreaterThan(0);
      expect(JESS_JUMPER_LINES[k].length).toBeGreaterThan(0);
    }
  });

  it('withJumper adds and removes a jumper without touching the rest', async () => {
    const { OUTFITS, withJumper } = await import('../src/npc/outfit.js');
    const on = withJumper(OUTFITS.farmPolo, '#7b7d80');
    expect(on.jumper).toBe('#7b7d80');
    expect(on.polo).toBe(OUTFITS.farmPolo.polo);
    expect(withJumper(on, null).jumper).toBeUndefined();
    expect(OUTFITS.farmPolo.jumper).toBeUndefined();
  });
});

describe('asked for from the debug panel', () => {
  it('sends her whatever the weather, keeps it on, and takes it off when asked again', () => {
    const j = new Jumpers({ ...P, startAfter: 999, coldFor: 999, chance: 0 }, () => 1);
    const ctx = { weather: warm, girls: [girl('amy')], rail };
    expect(j.toggle('amy')).toBe('fetch');
    expect(j.update(1, ctx)[0]).toMatchObject({ type: 'fetch', girl: 'amy' });
    j.dressed('amy', 'left');
    expect(run(j, 300, ctx)).toEqual([]); // warm, but she keeps it on: it was asked for
    expect(j.toggle('amy')).toBe('hang');
    expect(j.update(1, ctx)[0]).toMatchObject({ type: 'hang', girl: 'amy', jumper: 'left' });
  });

  it('waits until she is free', () => {
    const j = new Jumpers({ ...P, startAfter: 999, chance: 0 }, () => 1);
    j.toggle('amy');
    expect(j.update(1, { weather: warm, girls: [girl('amy', { free: false })], rail })).toEqual([]);
    expect(j.update(1, { weather: warm, girls: [girl('amy')], rail })).toHaveLength(1);
  });
});

describe("the farm's jumper colours", () => {
  it('deals a different colour for each jumper from the palette, the same for the same farm', () => {
    const palette = new Set(JUMPER_PALETTE.map((c) => c.color));
    for (let seed = 1; seed < 40; seed++) {
      const colours = dealJumperColours(createRandom(seed));
      expect(colours).toHaveLength(JUMPERS.length);
      expect(new Set(colours).size).toBe(colours.length);
      for (const c of colours) expect(palette.has(c)).toBe(true);
      expect(dealJumperColours(createRandom(seed))).toEqual(colours);
    }
    expect(JUMPER_PALETTE.map((c) => c.name)).toEqual(expect.arrayContaining(['grey', 'beige']));
    expect(JUMPER_PALETTE.length).toBeGreaterThan(6);
  });

  it("knits the rail's jumpers in the colours dealt", () => {
    const j = new Jumpers({ ...DEFAULT_JUMPER_PARAMS }, () => 0, ['#111111', '#222222']);
    expect(j.colourOf('left')).toBe('#111111');
    expect(j.colourOf('right')).toBe('#222222');
    expect(j.onRail().map((x) => x.color)).toEqual(['#111111', '#222222']);
  });
});

describe('tied round her waist as the day warms (#186)', () => {
  const tier = (over = {}) => girl('amy', { x: 60, tieChance: 1, ...over });

  it('ties it round her waist where she stands instead of walking it back', () => {
    const j = new Jumpers({ ...P }, () => 0.5);
    j.dressed('amy', 'left');
    const events = run(j, 15, { weather: warm, girls: [tier()], rail });
    expect(events).toEqual([{ type: 'tie', girl: 'amy', jumper: 'left' }]);
    expect(j.isTied('amy')).toBe(true);
    expect(j.worn.amy).toBe('left'); // still hers, not back on the rail
    expect(j.onRail().map((x) => x.id)).toEqual(['right']);
    expect(run(j, 120, { weather: warm, girls: [tier()], rail })).toEqual([]); // and stays tied while it is warm
  });

  it('walks it back as before when she is not one to tie it (her chance)', () => {
    const j = new Jumpers({ ...P }, () => 0.5);
    j.dressed('amy', 'left');
    const events = run(j, 15, { weather: warm, girls: [tier({ tieChance: 0.3 })], rail });
    expect(events[0]).toMatchObject({ type: 'hang', girl: 'amy', jumper: 'left' });
    expect(j.isTied('amy')).toBe(false);
  });

  it('unties it and puts it back on where she stands as it cools', () => {
    const j = new Jumpers({ ...P }, () => 0.5);
    j.dressed('amy', 'left');
    run(j, 15, { weather: warm, girls: [tier()], rail });
    expect(run(j, P.coldFor - 1, { weather: cold, girls: [tier()], rail })).toEqual([]);
    expect(run(j, 2, { weather: cold, girls: [tier()], rail })).toEqual([{ type: 'untie', girl: 'amy', jumper: 'left' }]);
    expect(j.isTied('amy')).toBe(false);
    expect(j.worn.amy).toBe('left');
    expect(run(j, 30, { weather: cold, girls: [tier()], rail })).toEqual([]); // on, and nothing fetched
  });

  it('hangs a tied one back on the rail when she is next free near it', () => {
    const j = new Jumpers({ ...P }, () => 0.5);
    j.dressed('amy', 'left');
    run(j, 15, { weather: warm, girls: [tier()], rail });
    expect(run(j, 5, { weather: warm, girls: [tier({ free: false, x: 3 })], rail })).toEqual([]);
    expect(run(j, 1, { weather: warm, girls: [tier({ x: 3 })], rail })[0]).toMatchObject({ type: 'hang', girl: 'amy', jumper: 'left' });
    j.hung('amy');
    expect(j.isTied('amy')).toBe(false);
    expect(j.onRail()).toHaveLength(2);
  });
});

