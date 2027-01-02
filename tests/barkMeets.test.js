import { describe, it, expect } from 'vitest';
import { streamFor } from '../src/world/propStreams.ts';
import { ATLAS, appleModel, ashModel, beechModel, drawPlantAtlas, hedgeAshModel, snagModel } from '../src/world/kits/nature.ts';

// A trunk's bark is a picture laid up it, back down, and up again, in stretches from bend to bend. Where two lengths of it meet it has to run on, or there is
// a line round the trunk.

/** Every line drawn on the plants' atlas, as its points. */
function linesDrawn(w, h) {
  const lines = [];
  let line = [];
  const own = {
    beginPath: () => { line = []; },
    moveTo: (x, y) => line.push([x, y]),
    lineTo: (x, y) => line.push([x, y]),
    stroke: () => lines.push(line),
    createLinearGradient: () => ({ addColorStop: () => {} }),
    createRadialGradient: () => ({ addColorStop: () => {} }),
    measureText: () => ({ width: 0 }),
  };
  drawPlantAtlas(new Proxy(own, { get: (t, k) => t[k] ?? (() => {}), set: () => true }), w, h);
  return lines;
}

describe('the bark of the trees', () => {
  it("has the ash's cracks run off the top of its picture as well as the foot, so they meet themselves where it turns back", () => {
    const [w, h] = [1024, 256];
    const [x0, x1] = ATLAS.ashBark.map((u) => u * w);
    const cracks = linesDrawn(w, h).filter((l) => l[0]?.[1] === h && l.every(([x]) => x >= x0 && x <= x1));
    expect(cracks.length).toBe(9);
    for (const c of cracks) expect(c.at(-1)[1]).toBeLessThanOrEqual(0);
  });

  it("has dead wood's splits run off the top of its picture too", () => {
    const [w, h] = [1024, 256];
    const [x0, x1] = ATLAS.deadBark.map((u) => u * w);
    const splits = [];
    const g = { createLinearGradient: () => ({ addColorStop: () => {} }), createRadialGradient: () => ({ addColorStop: () => {} }), measureText: () => ({ width: 0 }), fillRect: (x, y, wide, high) => { if (x >= x0 && x <= x1 && wide === 1 && high >= 20) splits.push(y); } };
    drawPlantAtlas(new Proxy(g, { get: (t, k) => t[k] ?? (() => {}), set: () => true }), w, h);
    expect(splits.filter((y) => y <= 0).length).toBeGreaterThanOrEqual(4);
  });

  // [the tree, metres of trunk to a picture's length, faces round it, how high to look]
  it.each([
    ['ash', () => ashModel(streamFor('bark')), 2.2, 7, 5.5], ['hedge ash', () => hedgeAshModel(streamFor('bark')), 2.2, 7, 9],
    ['apple', () => appleModel(streamFor('bark')), 2.2, 7, 1], ['beech', () => beechModel(streamFor('bark')), 2.2, 9, 5], ['snag', () => snagModel(streamFor('bark')), 2.2, 9, 7],
  ])('lays it up the trunk of the %s at one size, with no stretch squeezed at its end', (_name, build, every, sides, high) => {
    const geo = build();
    const [pos, uv] = [geo.getAttribute('position'), geo.getAttribute('uv')];
    let looked = 0;
    for (let t = 0; t < sides * 2 * 3 * 3; t += 3) { // the first three stretches, which every trunk has
      for (const [a, b] of [[t, t + 1], [t + 1, t + 2], [t + 2, t]]) {
        if (Math.abs(uv.getX(a) - uv.getX(b)) > 1e-6 || Math.max(pos.getY(a), pos.getY(b)) > high) continue;
        const up = Math.abs(pos.getY(a) - pos.getY(b));
        if (up < 0.15) continue;
        expect((Math.abs(uv.getY(a) - uv.getY(b)) / up) * (every / 0.98), `between ${pos.getY(a).toFixed(2)} and ${pos.getY(b).toFixed(2)} m`).toBeCloseTo(1, 1.5);
        looked++;
      }
    }
    expect(looked).toBeGreaterThan(sides);
  });
});
