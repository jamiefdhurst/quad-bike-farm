import { describe, it, expect } from 'vitest';
import { DEFAULT_CLOTH_WIND_PARAMS as P, CLOTH_WIND_PARAM_RANGES, stillCloth, clothStep, clothTarget, flapAngles, flapWeights, flapPivots, clothWindText } from '../src/npc/clothWind.js';
import { airPast, DEFAULT_PONYTAIL_PARAMS } from '../src/npc/ponytail.js';

// The air past her in her body frame, from the day's wind (wind.js strength, blowing at her back) and her speed riding forward.
const air = (strength, speed) => {
  const a = airPast(0, strength, [0, 0, speed], DEFAULT_PONYTAIL_PARAMS); // heading 0 blows towards +z, her front
  return a;
};

/** The most each front swings over a few seconds in that air, and how far it wanders (the flap), in radians. */
function swing(a) {
  let s = stillCloth(3);
  let most = 0;
  let least = Infinity;
  for (let i = 0; i < 360; i++) {
    s = clothStep(s, a, 1 / 60, P);
    if (i > 120) {
      for (const f of s.fronts) {
        most = Math.max(most, f.open);
        least = Math.min(least, f.open);
      }
    }
  }
  return { most, flap: most - least };
}

describe('cloth in the wind (#188)', () => {
  it('the open fronts swing more with the wind', () => {
    const calm = swing(air(0, 0));
    const breeze = swing(air(1, 0));
    const gale = swing(air(3, 0));
    expect(calm.most).toBe(0);
    expect(breeze.most).toBeGreaterThan(calm.most);
    expect(gale.most).toBeGreaterThan(breeze.most * 2);
    expect(gale.flap).toBeGreaterThan(breeze.flap);
  });

  it("and more with the quad's speed, riding into still air", () => {
    const slow = swing(air(0, -3));
    const fast = swing(air(0, -10));
    expect(slow.most).toBeGreaterThan(0);
    expect(fast.most).toBeGreaterThan(slow.most * 2);
    expect(fast.flap).toBeGreaterThan(slow.flap);
    expect(fast.most).toBeGreaterThan(0.4); // well open at 10 m/s
    expect(fast.most).toBeLessThanOrEqual(P.most);
  });

  it('never shuts past hanging, and the front the air comes from opens least', () => {
    let s = stillCloth();
    const sideways = [-8, 0, 0]; // going to her right: from her left
    let left = 0;
    let right = 0;
    for (let i = 0; i < 300; i++) {
      s = clothStep(s, sideways, 1 / 60, P);
      for (const f of s.fronts) expect(f.open).toBeGreaterThanOrEqual(0);
      left += s.fronts[0].open;
      right += s.fronts[1].open;
    }
    expect(right).toBeGreaterThan(left * 2);
    expect(clothTarget([0, 0, 0], 0, 1, P)).toBe(0);
  });

  it('riding into it the fronts stream out sideways; blown from behind they come forward', () => {
    const into = flapAngles(1, [0, 0, -10]);
    const behind = flapAngles(1, [0, 0, 10]);
    expect(into.roll).toBeCloseTo(0.8);
    expect(into.yaw).toBeCloseTo(0.2);
    expect(behind.yaw).toBeCloseTo(0.8);
    expect(behind.roll).toBeCloseTo(0.2);
  });

  it('only the fronts below her bust move with the bones, the left with the left', () => {
    expect(flapWeights({ x: 0.1, y: 0.8, z: 0.3 })).toEqual([0, 0]); // her chest
    expect(flapWeights({ x: 0.1, y: 0.0, z: 0.3 })[0]).toBeCloseTo(1); // the hem at her front
    expect(flapWeights({ x: -0.1, y: 0.0, z: 0.3 })[1]).toBeCloseTo(1);
    expect(flapWeights({ x: 0.1, y: 0.0, z: -0.3 })).toEqual([0, 0]); // her back
    const [l, r] = flapPivots([{ x: 0.3, y: 0.3, z: 0 }, { x: -0.28, y: 0.3, z: 0.05 }]);
    expect(l.x).toBeCloseTo(0.3 * 0.8);
    expect(r.x).toBeCloseTo(-0.3 * 0.8);
  });

  it('says how far the fronts are out, or that there is no open shirt', () => {
    expect(clothWindText(null)).toBe('no open shirt on');
    expect(clothWindText({ openDeg: null })).toBe('no open shirt on');
    expect(clothWindText({ openDeg: [12.4, 30.6] })).toBe('fronts out 12° left, 31° right');
  });

  it('has a range for every tunable', () => {
    for (const k of Object.keys(P)) {
      expect(CLOTH_WIND_PARAM_RANGES[k], k).toBeTruthy();
      const [lo, hi] = CLOTH_WIND_PARAM_RANGES[k];
      expect(P[k]).toBeGreaterThanOrEqual(lo);
      expect(P[k]).toBeLessThanOrEqual(hi);
    }
  });
});
