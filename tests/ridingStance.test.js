import { describe, it, expect } from 'vitest';
import { RidingStance } from '../src/npc/ridingStance.js';
import { DEFAULT_COMPANION_PARAMS, COMPANION_PARAM_RANGES } from '../src/npc/companionParams.js';
import { CHARACTERS } from '../src/npc/characters.js';

const DT = 1 / 60;
const paramsOf = (id) => ({ ...DEFAULT_COMPANION_PARAMS, ...(CHARACTERS.find((c) => c.id === id)?.params ?? {}) });
const never = () => 1;

/** Runs `seconds` of riding with `motion(t)` giving the quad's motion at t. */
function ride(stance, seconds, motion, random = never) {
  for (let t = 0; t < seconds; t += DT) stance.update(DT, { forward: 3, up: 0, yawRate: 0, slope: 0, ...motion(t) }, random);
  return stance;
}

describe('Riding a quad properly (#189)', () => {
  it('sits upright and down going straight on the level', () => {
    const s = ride(new RidingStance(paramsOf('amy')), 5, () => ({}));
    expect(Math.abs(s.lean)).toBeLessThan(0.01);
    expect(s.stand).toBe(0);
    expect(s.sitBack).toBe(0);
  });

  it('leans into a left turn to her left and a right turn to her right, settling within the limit', () => {
    const left = ride(new RidingStance(paramsOf('amy')), 3, () => ({ yawRate: 0.6 }));
    const right = ride(new RidingStance(paramsOf('amy')), 3, () => ({ yawRate: -0.6 }));
    expect(left.lean).toBeGreaterThan(0.05);
    expect(right.lean).toBeLessThan(-0.05);
    const p = paramsOf('amy');
    expect(left.lean).toBeLessThanOrEqual(p.rideLeanMax + 0.05);
    // Harder, faster turns lean her further, up to the limit.
    const hard = ride(new RidingStance(p), 3, () => ({ forward: 6, yawRate: 1.2 }));
    expect(hard.lean).toBeGreaterThan(left.lean);
    expect(hard.lean).toBeLessThanOrEqual(p.rideLeanMax + 0.05);
  });

  it('stands on the footboards over rough ground and sits again once it is smooth', () => {
    const s = new RidingStance(paramsOf('amy'));
    // The seat thrown up and down at about 3 Hz, 0.8 m/s each way: rough pasture.
    ride(s, 3, (t) => ({ up: 0.8 * Math.sin(t * 2 * Math.PI * 3) }));
    expect(s.why).toBe('rough');
    expect(s.stand).toBe(1);
    ride(s, 4, () => ({}));
    expect(s.why).toBe('');
    expect(s.stand).toBe(0);
  });

  it('stays sat on gentle going, as on the drive or the smooth of the pasture', () => {
    // 0.05 m/s each way at 3 Hz: about 0.6 m/s^2, where the pasture climb measured 0.05 to 0.9 between its bumps.
    const s = ride(new RidingStance(paramsOf('amy')), 4, (t) => ({ up: 0.05 * Math.sin(t * 2 * Math.PI * 3) }));
    expect(s.stand).toBe(0);
  });

  it('does not stand for the rough when she is barely moving', () => {
    const s = ride(new RidingStance(paramsOf('amy')), 2, (t) => ({ forward: 0.5, up: 0.8 * Math.sin(t * 2 * Math.PI * 3) }));
    expect(s.stand).toBe(0);
  });

  it('sits back going downhill, more the steeper it is, and not going uphill', () => {
    const gentle = ride(new RidingStance(paramsOf('amy')), 2, () => ({ slope: -0.15 }));
    const steep = ride(new RidingStance(paramsOf('amy')), 2, () => ({ slope: -0.35 }));
    const up = ride(new RidingStance(paramsOf('amy')), 2, () => ({ slope: 0.35 }));
    expect(gentle.sitBack).toBeGreaterThan(0.1);
    expect(steep.sitBack).toBe(1);
    expect(steep.sitBack).toBeGreaterThan(gentle.sitBack);
    expect(up.sitBack).toBe(0);
  });

  it('has Jess stand up for fun on a good straight run, and never Amy', () => {
    const rolls = () => 0; // every chance comes up
    const jess = ride(new RidingStance(paramsOf('jess')), 1, () => ({ forward: 4 }), rolls);
    const amy = ride(new RidingStance(paramsOf('amy')), 1, () => ({ forward: 4 }), rolls);
    expect(jess.why).toBe('fun');
    expect(jess.stand).toBeGreaterThan(0.9);
    expect(amy.stand).toBe(0);
    expect(paramsOf('amy').rideStandForFun).toBe(0);
    expect(paramsOf('jess').rideStandForFun).toBeGreaterThan(0);
  });

  it('has Jess sit down again after her fun, and not start it slow or in a corner', () => {
    const p = paramsOf('jess');
    const s = ride(new RidingStance(p), 1, () => ({ forward: 4 }), () => 0);
    ride(s, p.rideFunMin + 1.5, () => ({ forward: 4 }), never);
    expect(s.stand).toBe(0);
    expect(ride(new RidingStance(p), 2, () => ({ forward: 1.5 }), () => 0).stand).toBe(0);
    expect(ride(new RidingStance(p), 2, () => ({ forward: 4, yawRate: 0.8 }), () => 0).stand).toBe(0);
  });

  it('stands when the panel asks, for as long as it says', () => {
    const s = new RidingStance(paramsOf('amy'));
    s.forceStand(2);
    ride(s, 1, () => ({}));
    expect(s.stand).toBe(1);
    ride(s, 2, () => ({}));
    expect(s.stand).toBe(0);
  });

  it('gives every riding param a range', () => {
    for (const key of Object.keys(DEFAULT_COMPANION_PARAMS).filter((k) => k.startsWith('ride'))) expect(COMPANION_PARAM_RANGES[key], key).toBeDefined();
  });
});

describe('What the panel says of her riding (#189)', () => {
  it('says how she is sitting the quad, or that she is not driving one', async () => {
    const { describeStance } = await import('../src/npc/ridingStance.js');
    const s = new RidingStance(paramsOf('jess'));
    expect(describeStance(s, false)).toBe('not driving a quad');
    expect(describeStance(s, true)).toBe('sat upright');
    Object.assign(s, { lean: -0.2, stand: 1, why: 'fun', sitBack: 0.5 });
    expect(describeStance(s, true)).toBe('leaning right 11°, stood up for the fun of it, sat back 50% for the hill');
  });
});

describe('Which quads she rides properly on (#189)', () => {
  it('is a quad she sits astride: not the tractor, a side-by-side or a car, or the mini moto', async () => {
    const { ridesAstride } = await import('../src/npc/ridingPose.js');
    const girl = { motoRide: false };
    expect(ridesAstride(girl, {})).toBe(true);
    expect(ridesAstride(girl, { tractor: true })).toBe(false);
    expect(ridesAstride(girl, { driverStand: true })).toBe(false);
    expect(ridesAstride(girl, { car: true })).toBe(false);
    expect(ridesAstride({ motoRide: true }, {})).toBe(false);
    expect(ridesAstride(girl, null)).toBe(false);
  });
});
