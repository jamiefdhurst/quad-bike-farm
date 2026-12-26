import { describe, it, expect } from 'vitest';
import { LAYOUT } from '../src/world/layout.ts';
import { createBrook } from '../src/world/brook.ts';
import { createHill } from '../src/world/hill.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { Track } from '../src/world/track.ts';
import { neighbourFarmShape } from '../src/world/neighbourFarm.ts';
import { createFields } from '../src/world/fields.ts';
import { farmMapFeatures } from '../src/hud/farmMap.ts';

const brook = createBrook(LAYOUT);
const hill = createHill(LAYOUT);
const heights = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints));
const lane = LAYOUT.publicLane;
const S = neighbourFarmShape(LAYOUT);

describe('the brook', () => {
  it('exists, and carries the pasture\'s stream on from the hedge with no step', () => {
    expect(brook).toBeTruthy();
    expect(brook.minX).toBe(LAYOUT.hill.pasture.maxX);
    expect(brook.zAt(brook.minX)).toBeCloseTo(hill.streamZ(brook.minX), 6);
    expect(brook.depthAt(brook.minX + 0.01)).toBeCloseTo(LAYOUT.hill.stream.depth, 1);
    expect(hill.channelAt(brook.minX + 5, hill.streamZ(brook.minX + 5))).toBe(0); // the hill's own channel stops at the hedge
  });

  it('runs on past the south of the neighbour\'s yard, well clear of its wall and levelled ground', () => {
    for (let x = S.outline.minX - 10; x <= S.outline.maxX + 10; x += 2) {
      expect(brook.zAt(x) - brook.halfAt(x) - S.outline.maxZ, `x ${x}`).toBeGreaterThan(5);
    }
  });


  it('is cut into the ground with water standing in the middle of it, and dry on the bank', () => {
    for (const x of [60, 100, 150, 190, 225]) {
      const z = brook.zAt(x);
      expect(brook.cutAt(x, z), `cut ${x}`).toBeGreaterThan(0.3);
      expect(brook.waterAt(x, z), `water ${x}`).toBeGreaterThan(0.5);
      expect(brook.waterAt(x, z + 6)).toBe(0);
      expect(heights.puddleAt(x, z)).toBeGreaterThan(0.5);
    }
  });


  it('runs on under the lane\'s bridge, its water continuous and at the level it has at either mouth (#1724)', () => {
    const b = heights.brook;
    const [west, east] = b.mouths;
    const stands = (x) => heights.heightAt(x, b.zAt(x)) + b.waterDepthAt(x);
    // Out from the walls the water stands in the ground's own channel, at the level the brook says.
    for (const x of [west.x - 0.7, west.x - 3, east.x + 0.7, east.x + 3]) expect(b.levelAt(x), `x ${x}`).toBeCloseTo(stands(x), 2);
    let last = b.levelAt(west.x - 1);
    for (let x = west.x; x <= east.x + 1e-6; x += (east.x - west.x) / 7) {
      const y = b.levelAt(x);
      expect(y, `falls at ${x}`).toBeLessThanOrEqual(last + 1e-6);
      expect(last - y, `no step at ${x}`).toBeLessThan(0.12);
      expect(y).toBeLessThanOrEqual(b.levelAt(west.x) + 1e-6);
      expect(y).toBeGreaterThanOrEqual(b.levelAt(east.x) - 1e-6);
      last = y;
    }
    expect(b.levelAt(west.x) - b.levelAt(east.x)).toBeLessThan(0.1);
  });

  it('never runs uphill on its way down to the bridge or away from it (#1724)', () => {
    let last = Infinity;
    for (let x = lane.x - 30; x < lane.x + 60; x += 0.5) {
      const y = heights.brook.levelAt(x);
      expect(y, `x ${x}`).toBeLessThanOrEqual(last + 1e-3);
      last = y;
    }
  });

  it('has the bridge\'s arch sprung just over the water, its crown under the road with the deck between them (#1724)', () => {
    const span = heights.brook.span();
    for (let x = lane.x - span.face; x <= lane.x + span.face; x += 0.5) {
      const over = span.spring - heights.brook.levelAt(x);
      expect(over, `springing at ${x}`).toBeGreaterThan(0.05);
      expect(over).toBeLessThan(0.3);
    }
    expect(span.crown - heights.brook.levelAt(lane.x)).toBeGreaterThan(0.9);
    for (let x = lane.x - lane.halfWidth; x <= lane.x + lane.halfWidth; x += 0.4) {
      const z = span.z + span.slope * (x - lane.x);
      expect(heights.heightAt(x, z) - span.crown, `deck at ${x}`).toBeGreaterThan(0.2);
    }
  });

  it('cuts nothing out of the road over the bridge, where nobody is in the water (#1724)', () => {
    for (let x = lane.x - lane.halfWidth - 0.4; x <= lane.x + lane.halfWidth + 0.4; x += 0.2) {
      for (let z = 280; z <= 294; z += 0.5) {
        expect(heights.brook.cutAt(x, z)).toBe(0);
        expect(heights.brook.waterAt(x, z)).toBe(0);
        expect(heights.heightAt(x, z)).toBe(heights.naturalAt(x, z));
      }
    }
  });

  it('is drawn on the map from the hedge on', () => {
    const f = farmMapFeatures(LAYOUT, createFields(LAYOUT), new Track(LAYOUT.trackPoints));
    const beyond = f.stream.filter((p) => p.x > LAYOUT.hill.pasture.maxX);
    expect(beyond.length).toBeGreaterThan(10);
    expect(Math.max(...beyond.map((p) => p.x))).toBeLessThanOrEqual(f.bounds.maxX);
  });

});
