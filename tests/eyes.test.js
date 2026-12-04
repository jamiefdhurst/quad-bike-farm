import { describe, it, expect } from 'vitest';
import { whiteShape, ringShape, EYE_LOOK } from '../src/npc/eyes.js';
import { lidAt, LID } from '../src/npc/eyelidShape.js';

// An eye as eyeOf finds Amy's (Head bone space), on a tilted plane.
const eye = { x: 0.127, y: 0.378, hw: 0.035, hh: 0.042, plane: { a: 0.27, b: 0.1, c: 0.05 }, proud: 0.0208 };
const off = ([x, y, z]) => z - (eye.plane.a + eye.plane.b * x + eye.plane.c * y);

describe('her drawn eyes (eyes.js)', () => {
  it('lie under her lid wherever it comes down to, so a blink always covers them', () => {
    const eyeTop = Math.max(...[...whiteShape(eye).positions, ...ringShape(eye).positions].map(off));
    for (const s of [0.2, 0.5, 1, 1.25]) {
      const lidLow = Math.min(...lidAt(eye, s).positions.map(off));
      expect(lidLow - eyeTop).toBeGreaterThan(0.0003);
    }
    expect(eyeTop).toBeLessThan(eye.proud + LID.out);
  });

  it('sit clear of the face round them, and the white inside the lash ring', () => {
    const lowest = Math.min(...whiteShape(eye).positions.map(off));
    expect(lowest).toBeGreaterThanOrEqual(eye.proud + EYE_LOOK.out - 1e-9);
    for (const [x, y] of whiteShape(eye).positions) expect(((x - eye.x) / eye.hw) ** 2 + ((y - eye.y) / eye.hh) ** 2).toBeLessThanOrEqual(1 + 1e-9);
  });

  it('give the ring a dark lash line on top, lighter under the eye', () => {
    const ring = ringShape(eye);
    const top = ring.light[2 * (EYE_LOOK.segments / 4)]; // straight up
    const bottom = ring.light[2 * ((3 * EYE_LOOK.segments) / 4)]; // straight down
    expect(top).toBe(0);
    expect(bottom).toBeCloseTo(EYE_LOOK.lowerLash, 5);
  });
});
