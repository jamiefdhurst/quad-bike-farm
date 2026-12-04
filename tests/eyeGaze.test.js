import { describe, it, expect } from 'vitest';
import { EyeGaze, aimFrom, irisOffset, describeGaze, DEFAULT_EYE_GAZE_PARAMS, EYE_GAZE_PARAM_RANGES, GAZE_HOLDS } from '../src/npc/eyeGaze.js';
import { DEFAULT_COMPANION_PARAMS } from '../src/npc/companionParams.js';

const p = { ...DEFAULT_EYE_GAZE_PARAMS };
const dt = 1 / 60;

/**
 * Her head as companion.updateAttention turns it: the point she looks at sweeps to the pick at lookSweep, and her head follows that
 * point (its weight already 1, as she was looking at something before). Her eyes are aimed each frame at the pick from where her head
 * points now. Returns her head's and her eyes' turn, sideways, at each of `times`.
 */
function turnTo(target, times, { headFrom = 0, params = p } = {}) {
  const eyes = new EyeGaze(params);
  let head = headFrom;
  let t = 0;
  const out = [];
  for (const at of times) {
    while (t < at - 1e-9) {
      head += (target - head) * Math.min(1, DEFAULT_COMPANION_PARAMS.lookSweep * dt);
      eyes.update(dt, { yaw: target - head, pitch: 0 });
      t += dt;
    }
    out.push({ head, eyes: eyes.yaw });
  }
  return out;
}

describe('her eyes (eyeGaze.js)', () => {
  it('reach what attention picked a beat before her head', () => {
    const target = 0.4; // something off to her left, within what her eyes alone can reach
    const [early] = turnTo(target, [0.1]);
    // A tenth of a second in, her gaze (head and eyes together) is on it while her head is barely half way round.
    expect(early.head).toBeLessThan(target * 0.6);
    expect(early.head + early.eyes).toBeGreaterThan(target * 0.9);
    expect(early.eyes).toBeGreaterThan(early.head * 0.6);
  });

  it('go first even for something past what they can reach alone, and hold their furthest', () => {
    const [early] = turnTo(1.2, [0.08]);
    expect(early.eyes).toBeCloseTo(p.gazeYaw, 2);
    expect(early.head).toBeLessThan(0.6);
  });

  it('come back to the middle as her head catches up', () => {
    const [mid, late] = turnTo(0.8, [0.3, 1]);
    expect(mid.eyes).toBeLessThan(0.15);
    expect(Math.abs(late.eyes)).toBeLessThan(0.01);
    expect(late.head).toBeGreaterThan(0.79);
  });

  it('keep looking out of their corners when her head stops short of it', () => {
    const eyes = new EyeGaze(p);
    for (let i = 0; i < 60; i++) eyes.update(dt, { yaw: 0.2, pitch: -0.1 }); // her head at its limit, 0.2 rad short
    expect(eyes.yaw).toBeCloseTo(0.2, 3);
    expect(eyes.pitch).toBeCloseTo(-0.1, 3);
  });

  it('rest in the middle with nothing to look at, and hold where the panel says', () => {
    const eyes = new EyeGaze(p);
    for (let i = 0; i < 30; i++) eyes.update(dt, { yaw: 0.4, pitch: 0.2 });
    for (let i = 0; i < 30; i++) eyes.update(dt, null);
    expect(Math.abs(eyes.yaw)).toBeLessThan(1e-3);
    eyes.held = 'right';
    for (let i = 0; i < 30; i++) eyes.update(dt, { yaw: 0.4, pitch: 0 });
    expect(eyes.yaw).toBeCloseTo(-p.gazeYaw, 3);
    expect(describeGaze(eyes)).toBe('100% to her right');
    expect(Object.keys(GAZE_HOLDS)).toContain('auto');
  });

  it('aim by her head\'s own axes, and slide the iris as far as the tuning says', () => {
    const a = aimFrom(1, 0, 1);
    expect(a.yaw).toBeCloseTo(Math.PI / 4, 6);
    expect(aimFrom(0, 1, 1).pitch).toBeCloseTo(Math.PI / 4, 6);
    expect(irisOffset({ yaw: p.gazeYaw, pitch: -p.gazePitch / 2 }, p)).toEqual({ u: p.gazeShift, v: -p.gazeShift / 2 });
    expect(describeGaze({ yaw: 0, pitch: 0 })).toBe('ahead');
  });

  it('has a range for every tunable', () => {
    for (const k of Object.keys(DEFAULT_EYE_GAZE_PARAMS)) expect(EYE_GAZE_PARAM_RANGES[k]).toHaveLength(3);
  });
});
