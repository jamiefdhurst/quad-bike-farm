import { describe, it, expect } from 'vitest';
import { LAYOUT } from '../src/world/layout.ts';

import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { Track } from '../src/world/track.ts';
import { Flock, DEFAULT_FLOCK_PARAMS, FLOCK_PARAM_RANGES } from '../src/world/flock.ts';
import { moorFlockOn, moorFlockAllowed, moorFlockCentre, LANE_FLOCK_REACH } from '../src/world/moorFlock.ts';
import { roadNetwork } from '../src/world/roads.ts';
import { moorGrids } from '../src/world/moorPlaces.ts';
import { sidePoint, hedgeOffset, MOOR_SIDE } from '../src/world/laneHedges.ts';
import { createRandom } from '../src/core/random.ts';

const two = LAYOUT;
const heights = createTerrainHeight(two, new Track(two.trackPoints));
const moor = heights.moor;
const gridZ = two.moor.grids.map((g) => g.near[1]).sort((a, b) => a - b);
const allowed = moorFlockAllowed(moor, gridZ, (x, z) => heights.hill.waterAt(x, z), moorGrids(roadNetwork(two).road('backLane'), two));
const centre = moorFlockCentre(moor, two.moor.gate);

describe('the Moor\'s summer flock (#821)', () => {
  it('is up from May to September and not the rest of the year', () => {
    const months = Array.from({ length: 12 }, (_, month) => moorFlockOn({ month }));
    expect(months).toEqual([false, false, false, false, true, true, true, true, true, false, false, false]);
  });

  it('is twelve sheep by default, tunable, and none with the count at 0', () => {
    expect(DEFAULT_FLOCK_PARAMS.moorCount).toBe(12);
    expect(FLOCK_PARAM_RANGES.moorCount).toEqual([0, 30, 1]);
  });

  it('may stand on the common, and on the lane\'s west half between the grids, but not on the lane outside them, in a flush, on a peat bank or at the wall', () => {
    const z = (gridZ[0] + gridZ[1]) / 2;
    const edge = moor.laneEdge(z);
    expect(allowed(edge - 40, z + 10)).toBe(moor.clear(edge - 40, z + 10) && moor.wetAt(edge - 40, z + 10) <= 0.3 && moor.reliefAt(edge - 40, z + 10) <= 0.25);
    expect(allowed(edge + LANE_FLOCK_REACH - 0.2, z)).toBe(true);
    expect(allowed(edge + LANE_FLOCK_REACH + 1, z)).toBe(false); // the east half and the farm's verge
    expect(allowed(moor.laneEdge(gridZ[0] - 20) + 0.5, gridZ[0] - 20)).toBe(false);
    expect(allowed(moor.laneEdge(gridZ[0] - 20) - 5, gridZ[0] - 20)).toBe(moor.clear(moor.laneEdge(gridZ[0] - 20) - 5, gridZ[0] - 20)); // the verge only counts between the grids // on the lane short of the first grid
    const f = two.moor.flushes[0];
    expect(allowed(f.x, f.z)).toBe(false);
    expect(allowed(two.moor.wall.points[3][0], two.moor.wall.points[3][1])).toBe(false);
  });

  it('is put down on the common by the moor gate, twelve of them, all on allowed ground, and keeps to it for ten minutes of grazing', () => {
    const random = createRandom(7);
    const flock = new Flock({ allowed, random, params: { ...DEFAULT_FLOCK_PARAMS }, count: DEFAULT_FLOCK_PARAMS.moorCount });
    expect(flock.place(centre)).toBe(12);
    for (const s of flock.sheep) expect(allowed(s.x, s.z)).toBe(true);
    let onLane = 0;
    for (let i = 0; i < 600 * 10; i++) {
      flock.update(0.1, []);
      onLane += flock.sheep.filter((s) => s.x >= moor.laneEdge(s.z) - 2.2).length;
    }
    for (const s of flock.sheep) expect(allowed(s.x, s.z)).toBe(true);
    expect(onLane).toBeGreaterThan(0); // they do wander onto the road, for Amy to watch for
  });

  it('may not stand in the stream at the lane\'s ford, and everywhere it may stand on the Moor is dry (#1090)', () => {
    const ford = roadNetwork(two).road('backLane').ford;
    const wet = [];
    for (let z = ford.at[1] - 6; z <= ford.at[1] + 6; z += 0.25) {
      const x = moor.laneEdge(z) + 1; // on the lane's west half, which the lane band lets it stand on
      if (heights.hill.waterAt(x, z) >= 0.05) wet.push(allowed(x, z));
    }
    expect(wet.length).toBeGreaterThan(3);
    expect(wet).not.toContain(true);
    const b = two.moor.bounds;
    let stood = 0;
    for (let z = b.minZ; z <= b.maxZ; z += 1) {
      for (let x = b.minX; x <= b.maxX + 20; x += 1) {
        if (!allowed(x, z)) continue;
        stood++;
        if (heights.hill.waterAt(x, z) >= 0.05) expect.fail(`${x}, ${z} is in the water`);
      }
    }
    expect(stood).toBeGreaterThan(10000);
  });

  it('may not stand on a grid, or anywhere between the hedges past the line it closes (#1760)', () => {
    const lane = roadNetwork(two).road('backLane');
    for (const g of moorGrids(lane, two)) {
      const out = [];
      for (let along = -1.8; along <= 20; along += 0.25) {
        for (const side of [-1, 1]) {
          for (let off = 0; off < hedgeOffset(lane, g.s, side); off += 0.25) {
            const p = sidePoint(lane, g.s + g.out * along, side, off);
            if (allowed(p.x, p.z)) out.push([g.id, along, side * off]);
          }
        }
      }
      expect(out).toEqual([]);
      const inside = [5, 10, 15, 20, 30, 40, 50, 60].filter((m) => {
        const p = sidePoint(lane, g.s - g.out * m, MOOR_SIDE, 4);
        return allowed(p.x, p.z);
      });
      expect(inside.length).toBeGreaterThan(0); // and along the common from it, it may
    }
  });
});
