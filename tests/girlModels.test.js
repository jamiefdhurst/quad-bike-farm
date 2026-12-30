import { describe, it, expect, beforeAll } from 'vitest';
import { buildAllGirls, measureGirl } from './helpers/girlModels.js';

// The girls' shape (TODO 86), checked without a screenshot: how many meshes and triangles each has dressed, and how big she is.
// A change that shrinks a girl, leaves a garment out or doubles one fails here. Recorded in the model's rest pose, with the
// polo's neckline uncut (the test has no texture pixels to cut it from), so the triangle count is a little above the game's.
// To change on purpose, update the numbers below and say why in DECISIONS.md. 8444 since her body is split into four (#176); about
// 10,940 since her bust is drawn as rings (#1143), and its rings and the covered body her polo is cut from carry more triangles.
// Jess 1.4 cm deeper since her bust went up to 1.5, and Amy's triangles and depth a hair different since the body her tops are cut
// from is kept outside her (#1636). About 13,740 since her hands are split once more for the grooves between her fingers (#1674).
// Held at both the ordinary figure and `large`, the one they had until #2302, whose numbers are as they were.

const WAS = {
  natural: {
    amy: { meshes: 7, tris: 13740, size: [0.499, 1.613, 0.351] },
    jess: { meshes: 7, tris: 13736, size: [0.481, 1.553, 0.351] },
  },
  large: {
    amy: { meshes: 7, tris: 13740, size: [0.499, 1.613, 0.363] },
    jess: { meshes: 7, tris: 13736, size: [0.481, 1.553, 0.405] },
  },
};
const SIZE_TOLERANCE = 0.03; // of each side
const TRIS_TOLERANCE = 0.05;

let girls;
const at = {};
beforeAll(async () => {
  for (const figure of Object.keys(WAS)) at[figure] = await buildAllGirls({ figure });
  girls = at.natural;
});

describe('the girls’ models', () => {
  it('every girl has her shape written down', () => {
    expect(girls.map((g) => g.id).sort()).toEqual(Object.keys(WAS.natural).sort());
  });

  it.each(Object.keys(WAS))('keeps each girl’s meshes, triangles and size where they were, %s', (figure) => {
    for (const { id, rig } of at[figure]) {
      const now = measureGirl(rig);
      const was = WAS[figure][id];
      expect(now.meshes, `${id} meshes`).toBe(was.meshes);
      expect(Math.abs(now.tris - was.tris) / was.tris, `${id} triangles ${now.tris} against ${was.tris}`).toBeLessThanOrEqual(TRIS_TOLERANCE);
      now.size.forEach((n, i) => expect(Math.abs(n - was.size[i]) / was.size[i], `${id} size ${now.size} against ${was.size}`).toBeLessThanOrEqual(SIZE_TOLERANCE));
    }
  });

  it('stands about as tall as her params say, and Amy is the taller', () => {
    for (const { id, rig, height } of girls) expect(Math.abs(measureGirl(rig).size[1] - height) / height, id).toBeLessThanOrEqual(0.04);
    const h = Object.fromEntries(girls.map((g) => [g.id, measureGirl(g.rig).size[1]]));
    expect(h.amy).toBeGreaterThan(h.jess);
  });
});
