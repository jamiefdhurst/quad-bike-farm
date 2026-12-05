import { describe, it, expect } from 'vitest';
import { ShoulderLook, backingUp, describeShoulderLook } from '../src/npc/shoulderLook.js';
import { DEFAULT_COMPANION_PARAMS, COMPANION_PARAM_RANGES } from '../src/npc/companionParams.js';
import { drivingStates } from '../src/npc/companionDriving.js';
import { Companion } from '../src/npc/companion.js';

const p = { ...DEFAULT_COMPANION_PARAMS };
const run = (s, seconds, ctx) => {
  for (let t = 0; t < seconds; t += 1 / 60) s.update(1 / 60, ctx);
  return s;
};

// Where the driving state has her look, on a quad at the origin facing +z (yaw 0), with her shoulder look as given.
function lookOf(shoulderLook) {
  const her = { shoulderLook, quad: { position: { x: 0, y: 0, z: 0 }, yaw: 0 }, lookAhead: Companion.prototype.lookAhead };
  return drivingStates.driving.look.call(her);
}

describe('looking over her shoulder in reverse (#194)', () => {
  it('turns her body and head back while she reverses, and brings them forward after', () => {
    const s = new ShoulderLook(p);
    expect(lookOf(s).z).toBeGreaterThan(0); // ahead to start with
    run(s, 1, { reversing: true, steer: 0 });
    expect(s.k).toBe(1);
    // Straight back: over her right shoulder, her body turned right (negative about her up axis) by the whole twist.
    expect(s.side).toBe(-1);
    expect(s.twist()).toBeCloseTo(-p.reverseTwist);
    const back = lookOf(s);
    expect(back.z).toBeLessThan(-5); // behind the quad
    expect(back.x).toBeLessThan(0); // out to her right
    expect(back.weight).toBeGreaterThan(2);
    expect(describeShoulderLook(s, true)).toBe('looking back over her right shoulder (100%)');

    run(s, 1, { reversing: false, steer: 0 });
    expect(s.k).toBe(0);
    expect(s.twist()).toBeCloseTo(0);
    expect(lookOf(s).z).toBeGreaterThan(5); // the way she's going again
    expect(describeShoulderLook(s, true)).toBe('looking ahead');
  });

  it('looks over the shoulder the back is going to, and keeps it until she is forward again', () => {
    const s = run(new ShoulderLook(p), 1, { reversing: true, steer: 0.6 }); // bars left: the back goes left
    expect(s.side).toBe(1);
    expect(s.twist()).toBeCloseTo(p.reverseTwist);
    expect(lookOf(s).x).toBeGreaterThan(0);
    run(s, 0.5, { reversing: true, steer: -0.6 });
    expect(s.side).toBe(1); // no swapping mid-look
  });

  it('eases round rather than snapping', () => {
    const s = run(new ShoulderLook(p), 0.15, { reversing: true });
    expect(s.k).toBeGreaterThan(0.2);
    expect(s.k).toBeLessThan(0.8);
    expect(Math.abs(s.twist())).toBeLessThan(p.reverseTwist * 0.6);
  });

  it('counts rolling backwards as backing up, but not creeping', () => {
    expect(backingUp(true, 0, p)).toBe(true);
    expect(backingUp(false, -1, p)).toBe(true);
    expect(backingUp(false, -0.1, p)).toBe(false);
    expect(backingUp(false, 3, p)).toBe(false);
  });

  it('has a range for every param', () => {
    for (const k of ['reverseTwist', 'reverseTurnIn', 'reverseTurnOut', 'reverseFromSpeed', 'reverseSideSteer']) {
      expect(COMPANION_PARAM_RANGES[k]).toHaveLength(3);
    }
  });
});
