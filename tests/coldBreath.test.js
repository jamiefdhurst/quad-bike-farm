import { describe, it, expect } from 'vitest';
import { DEFAULT_BREATH_PARAMS as P, BREATH_PARAM_RANGES, Breath, breathCold } from '../src/effects/coldBreath.ts';
import { stream } from '../src/core/random.ts';

const FROSTY = -3;
const WARM = 15;

/** Puffs (their strengths) from `seconds` of a girl doing `what`, stepped at 60 a second. */
function girlPuffs(seconds, what, b = new Breath(P, () => 0.5)) {
  const puffs = [];
  for (let t = 0; t < seconds; t += 1 / 60) {
    const k = b.girl(1 / 60, what);
    if (k) puffs.push(k);
  }
  return puffs;
}

describe('breath in the cold (#181)', () => {
  it('shows below showBelow and thickest at fullBelow and colder', () => {
    expect(breathCold(WARM)).toBe(0);
    expect(breathCold(P.showBelow)).toBe(0);
    expect(breathCold(3)).toBeGreaterThan(0);
    expect(breathCold(3)).toBeLessThan(1);
    expect(breathCold(P.fullBelow)).toBe(1);
    expect(breathCold(FROSTY)).toBe(1);
  });

  it('puffs while she talks on a frosty day, about every talkGap, and not on a warm one', () => {
    const talking = (temperature) => girlPuffs(3, { temperature, loudness: 0.12 });
    expect(talking(FROSTY).length).toBeGreaterThanOrEqual(Math.floor(3 / P.talkGap) - 1);
    expect(talking(FROSTY).length).toBeLessThanOrEqual(Math.ceil(3 / P.talkGap) + 1);
    expect(talking(WARM)).toEqual([]);
  });

  it('puffs when she laughs on a frosty day, and not on a warm one', () => {
    expect(girlPuffs(1, { temperature: FROSTY, laughing: true }).length).toBeGreaterThan(0);
    expect(girlPuffs(1, { temperature: WARM, laughing: true })).toEqual([]);
  });

  it('puffs while she pants after a jog on a frosty day, fading out, and not on a warm one', () => {
    const b = new Breath(P, stream(1, 'test'));
    const jog = girlPuffs(3, { temperature: FROSTY, jogging: true }, b);
    expect(jog.length).toBeGreaterThanOrEqual(Math.floor(3 / P.pantGap) - 1);
    const after = girlPuffs(P.pantAfter, { temperature: FROSTY }, b);
    expect(after.length).toBeGreaterThan(3);
    expect(after.at(-1)).toBeLessThan(after[0]); // getting her breath back
    expect(girlPuffs(5, { temperature: FROSTY }, b)).toEqual([]); // and then she has it back
    expect(girlPuffs(3, { temperature: WARM, jogging: true })).toEqual([]);
  });

  it('shows nothing from her stood quiet, however cold', () => {
    expect(girlPuffs(10, { temperature: -10, loudness: P.talkFloor / 2 })).toEqual([]);
  });

  it('your own breath shows now and then on a cold day, quicker running on foot, never on a warm one', () => {
    const yours = (what, seconds = 30) => {
      const b = new Breath(P, () => 0.5);
      let n = 0;
      for (let t = 0; t < seconds; t += 1 / 60) if (b.you(1 / 60, what)) n++;
      return n;
    };
    const stood = yours({ temperature: FROSTY });
    expect(stood).toBeGreaterThanOrEqual(4);
    expect(stood).toBeLessThanOrEqual(8);
    expect(yours({ temperature: FROSTY, speed: 5, onFoot: true })).toBeGreaterThan(stood * 2);
    expect(yours({ temperature: FROSTY, speed: 5, onFoot: false })).toBe(stood); // riding, you're not the one running
    expect(yours({ temperature: WARM })).toBe(0);
  });

  it('has a range for every tunable', () => {
    expect(Object.keys(BREATH_PARAM_RANGES).sort()).toEqual(Object.keys(P).sort());
  });
});
