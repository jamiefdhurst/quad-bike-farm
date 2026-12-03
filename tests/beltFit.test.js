import { describe, it, expect } from 'vitest';
import { soup, firstHit, acrossLine, fitPath, denser, BELT_FIT } from '../src/vehicle/detail/beltFit.js';

// Laying a worn belt over whoever sits (#305): the pure part, on shapes simple enough to say where the webbing should go.

/** A flat square `size` across at height `y`, centred on x 0 and z `z`, facing up (or down). */
function floor(y, size = 1, z = 0, up = true) {
  const h = size / 2;
  const positions = [-h, y, z - h, h, y, z - h, h, y, z + h, -h, y, z + h];
  const tris = up ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3];
  return { positions, tris };
}

/** Several shapes as one. */
function join(...shapes) {
  const positions = [];
  const tris = [];
  for (const s of shapes) {
    const base = positions.length / 3;
    positions.push(...s.positions);
    tris.push(...s.tris.map((i) => i + base));
  }
  return { positions, tris };
}

describe('firstHit', () => {
  it('meets the outside of a triangle and passes through its inside', () => {
    const s = soup(floor(0));
    expect(firstHit(s, [0, 0.3, 0], [0, -1, 0], 1)).toBeCloseTo(0.3);
    expect(firstHit(s, [0, -0.3, 0], [0, 1, 0], 1)).toBeNull(); // from under it, the way it doesn't face
    expect(firstHit(s, [0, 0.3, 0], [0, -1, 0], 0.2)).toBeNull(); // out of reach
    expect(firstHit(s, [2, 0.3, 0], [0, -1, 0], 1)).toBeNull(); // beside it
  });

  it('finds the nearer of two, whichever cells they are in', () => {
    const s = soup(join(floor(0), floor(0.1, 0.2)));
    expect(firstHit(s, [0, 0.3, 0], [0, -1, 0], 1)).toBeCloseTo(0.2);
    expect(firstHit(s, [0.3, 0.3, 0], [0, -1, 0], 1)).toBeCloseTo(0.3);
  });
});

describe('acrossLine', () => {
  it('says how far along a line a segment crosses it', () => {
    expect(acrossLine([0, 0, 0], [0, 1, 0], [-1, 0.2, 0], [1, 0.2, 0])).toBeCloseTo(0.2);
    expect(acrossLine([0, 0, 0], [0, 1, 0], [-1, -0.1, 0], [1, 0.3, 0])).toBeCloseTo(0.1);
  });
});

describe('fitPath', () => {
  const guide = [{ at: [-0.2, 0.05, 0], dir: [0, 1, 0] }, { at: [0, 0.05, 0], dir: [0, 1, 0] }, { at: [0.2, 0.05, 0], dir: [0, 1, 0] }];

  it('lays each point on what is under it, clear of it, guides above or below it alike', () => {
    for (const y of [0.05, -0.04]) {
      const g = guide.map((p) => ({ ...p, at: [p.at[0], y, p.at[2]] }));
      const { points, faces } = fitPath(g, [0, 0, 0], 1, soup(floor(0)));
      expect(points).toHaveLength(denser(g, BELT_FIT.between).length);
      for (const p of points) expect(p[1]).toBeCloseTo(BELT_FIT.clear, 4);
      expect(faces[0]).toEqual([0, 1, 0]);
    }
  });

  it('mirrors the guide for a belt whose outer side is the other way', () => {
    const { points } = fitPath(guide, [1, 0, 0], -1, soup(floor(0, 4)));
    expect(points[0][0]).toBeCloseTo(1.2);
    expect(points[points.length - 1][0]).toBeCloseTo(0.8);
  });

  it('clears the webbing\'s edges as well as its middle', () => {
    // A ridge 2 cm high and 1 cm wide along the run, just off its middle line: only an edge of the webbing is over it.
    const ridge = { positions: [-0.3, 0.02, 0.015, 0.3, 0.02, 0.015, 0.3, 0.02, 0.025, -0.3, 0.02, 0.025], tris: [0, 2, 1, 0, 3, 2] };
    const { points } = fitPath(guide, [0, 0, 0], 1, soup(join(floor(0), ridge)));
    for (const p of points) expect(p[1]).toBeCloseTo(0.02 + BELT_FIT.clear, 4);
  });

  it('bridges a hollow between its ends pulled taut, giving part of the way into it', () => {
    const ends = [[-0.3, 0.1, 0], [0.3, 0.1, 0]]; // the D-loop and the buckle, 10 cm over the floor
    const mid = (p) => fitPath(guide, [0, 0, 0], 1, soup(floor(0)), p, ...ends).points.map((q) => q[1]);
    const given = mid(BELT_FIT);
    const stiff = mid({ ...BELT_FIT, give: 0 });
    for (let i = 0; i < given.length; i++) {
      expect(given[i]).toBeGreaterThan(BELT_FIT.clear); // off the floor, pulled up towards its ends
      expect(given[i]).toBeCloseTo(BELT_FIT.clear + (stiff[i] - BELT_FIT.clear) * (1 - BELT_FIT.give), 6);
    }
    expect(stiff[0]).toBeGreaterThan(stiff[Math.floor(stiff.length / 2)]); // highest by its ends, sagging between
  });

  it('leaves a point with nothing of hers under it where the guide has it', () => {
    const { points } = fitPath(guide, [5, 0, 0], 1, soup(floor(0)));
    expect(points[0]).toEqual([4.8, 0.05, 0]);
  });
});
