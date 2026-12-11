import { describe, it, expect } from 'vitest';
import { LAYOUT } from '../src/world/layout.js';
import { Track } from '../src/world/track.js';
import { createTerrainHeight } from '../src/world/terrainHeight.js';
import { GroundGrid } from '../src/world/groundTiles.js';

// The drawn ground's height (world.groundHeightAt, read off the 1 m grid the terrain holds for physics and its tiles) against the ground worked out
// afresh (heightAt), over a few hundred points across the farm, its roads, the gravel pit and the river (#1782). The grid round each point is built
// as the terrain builds the whole of it (the same samples, the same triangles), a few metres at a time, as the whole farm is 1.8 million asks.

const heights = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints));
const H = heights.heightAt;
const TOLERANCE = 0.05;

/** The grid's read at (x, z): `GroundGrid.surfaceAt`, as `terrain.meshHeightAt` gives it. */
function gridAt(x, z) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  return new GroundGrid({ minX: ix - 1, maxX: ix + 2, minZ: iz - 1, maxZ: iz + 2 }, H).surfaceAt(x, z);
}

let seed = 7;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const g = LAYOUT.ground;
const places = { farm: [], roads: [], pit: [], river: [] };
for (let i = 0; i < 300; i++) places.farm.push([g.minX + random() * (g.maxX - g.minX), g.minZ + random() * (g.maxZ - g.minZ)]);
for (const road of LAYOUT.roads) {
  for (let i = 0; i + 1 < road.points.length; i++) {
    const [a, b] = [road.points[i], road.points[i + 1]];
    const t = random();
    places.roads.push([a[0] + (b[0] - a[0]) * t + (random() - 0.5) * 8, a[1] + (b[1] - a[1]) * t + (random() - 0.5) * 8]); // the road and its verges
  }
}
const pit = heights.quarry.pit;
for (let i = 0; i < 100; i++) places.pit.push([pit.x + (random() - 0.5) * 120, pit.z + (random() - 0.5) * 120]);
for (let i = 0; i < 100; i++) {
  const x = g.minX + random() * (g.maxX - g.minX);
  const z = heights.brook.zAt(x);
  if (Number.isFinite(z)) places.river.push([x, z + (random() - 0.5) * 20]); // the water and its banks
}

describe('the drawn ground\'s height, off the 1 m grid', () => {
  it('has a few hundred points to test, the roads, the pit and the river among them', () => {
    expect(places.farm.length).toBe(300);
    expect(places.roads.length).toBeGreaterThan(100);
    expect(places.pit.length).toBe(100);
    expect(places.river.length).toBeGreaterThan(50);
  });

  // The share of each place within 5 cm. The rest are where the ground bends inside a metre (a ditch's lip, the pit's walls, the river channel's
  // edges and steps), which a 1 m grid can't follow: there the grid is up to 1.4 m from heightAt, and it is the ground drawn, which heightAt is not.
  const WITHIN = { farm: 1, roads: 0.97, pit: 0.95, river: 0.85 };
  for (const [place, points] of Object.entries(places)) {
    it(`is within 5 cm of heightAt at ${WITHIN[place] * 100}% of points or more, and never wildly off: ${place}`, () => {
      const offs = points.map(([x, z]) => Math.abs(gridAt(x, z) - H(x, z)));
      const close = offs.filter((o) => o <= TOLERANCE).length;
      expect(close / points.length).toBeGreaterThanOrEqual(WITHIN[place]);
      expect(Math.max(...offs)).toBeLessThan(1.5);
    });
  }

  it('reads the grid\'s own samples at whole metres, and NaN off it', () => {
    for (const [x, z] of places.farm.slice(0, 20)) {
      const ix = Math.round(x), iz = Math.round(z);
      expect(gridAt(ix, iz)).toBeCloseTo(H(ix, iz), 4);
    }
    const grid = new GroundGrid({ minX: 0, maxX: 2, minZ: 0, maxZ: 2 }, H);
    expect(grid.surfaceAt(-0.5, 1)).toBeNaN();
  });
});
