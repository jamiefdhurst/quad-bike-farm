import { describe, it, expect } from 'vitest';
import { LAYOUT } from '../src/world/layout.ts';
import { createBrook } from '../src/world/brook.ts';
import { createHill } from '../src/world/hill.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { Track } from '../src/world/track.ts';
import { neighbourFarmShape } from '../src/world/neighbourFarm.ts';
import { createFields } from '../src/world/fields.ts';
import { farmMapFeatures } from '../src/hud/farmMap.ts';
import { roadNetwork } from '../src/world/roads.ts';
import { fenceStretches, riversidePlaces } from '../src/world/riverPlaces.ts';
import { LANE_BRIDGE_WALL } from '../src/world/laneBridge.ts';
import { HEADWALL, pipeEnd } from '../src/world/brookPipe.ts';
import { wireFenceRun } from '../src/world/kits/fencing.ts';
import { clearMoved } from '../src/farm/garageMoved.ts';
import { villageShape } from '../src/world/village.ts';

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

  // #1534: Jamie, "The river stops at the end of the village, it should continue to the A-road".
  describe('from the bridge on to the A-road (#1534)', () => {
    const b = heights.brook;
    const roads = roadNetwork(LAYOUT);
    const road = roads.road('aRoad');
    /** m from the A-road's tarmac at (x, z). */
    const fromRoad = (x, z) => Math.min(...road.samples.map((p) => Math.hypot(p.x - x, p.z - z))) - road.halfWidth;
    /** The last metre of the brook with water standing in its channel. */
    const end = () => {
      let x = b.maxX;
      while (b.waterDepthAt(x) < 0.3) x -= 0.25;
      return x;
    };

    it('reaches the A-road\'s verge, its hedge and no further, with the road\'s own ground not touched', () => {
      const x = end();
      const off = fromRoad(x, b.zAt(x));
      expect(off, `the water ends ${off.toFixed(1)} m from the tarmac`).toBeLessThan(5.5);
      expect(off).toBeGreaterThan(2);
      for (let xx = b.maxX - 6; xx < b.maxX + 12; xx += 0.5) for (let z = b.zAt(b.maxX) - 8; z < b.zAt(b.maxX) + 8; z += 0.5) {
        if (fromRoad(xx, z) < 2.4) expect(heights.heightAt(xx, z), `${xx}, ${z}`).toBe(heights.naturalAt(xx, z));
      }
    });

    it('stands in its channel every half metre of the way, as deep as it is before the village, and never rises going east', () => {
      const east = lane.x + lane.halfWidth + 1.5;
      let last = Infinity;
      for (let x = lane.x - 20; x <= end(); x += 0.5) {
        const y = b.levelAt(x);
        expect(y, `the surface at ${x}`).toBeLessThanOrEqual(last + 2e-3); // the level is worked out every metre, so between two it can be a millimetre off
        last = y;
        if (Math.abs(x - lane.x) < lane.halfWidth + 1.5) continue; // under the bridge, where the water is levelAt's
        expect(b.waterDepthAt(x), `the water's depth at ${x}`).toBeGreaterThan(0.3);
        expect(b.waterAt(x, b.zAt(x)), `water at ${x}`).toBeGreaterThan(0.5);
        if (x > east) expect(heights.naturalAt(x, b.zAt(x)) - y, `the bank over the water at ${x}`).toBeGreaterThan(0.3);
      }
    });

    it('has banks no steeper past the village than it has before it', () => {
      const steepest = (from, to) => {
        let most = 0;
        for (let x = from; x <= to; x += 1) for (let r = 0; r < 5; r += 0.25) for (const s of [-1, 1]) {
          const z = b.zAt(x) + s * r;
          most = Math.max(most, Math.abs(heights.heightAt(x, z + s * 0.25) - heights.heightAt(x, z)) / 0.25);
        }
        return most;
      };
      expect(steepest(681, b.maxX - 8)).toBeLessThanOrEqual(steepest(lane.x + 40, 680));
    });

    it('ends its stock fence against the bridge\'s wall, no post or rail in either wall', () => {
      const { fence } = riversidePlaces(LAYOUT, b, { roads });
      const W = LANE_BRIDGE_WALL;
      const z0 = b.zAt(lane.x);
      const walls = [-1, 1].map((s) => ({ // each wall with its splay and piers, whose plinth is 0.84 m across
        minX: lane.x + s * (lane.halfWidth + 0.55 + W.splay / 2) - 0.57, maxX: lane.x + s * (lane.halfWidth + 0.55 + W.splay / 2) + 0.57, minZ: z0 - W.reach - 0.55, maxZ: z0 + W.reach + 0.55,
      }));
      for (const [[ax, az], [bx, bz]] of fenceStretches(fence)) for (let t = 0; t <= 1; t += 0.01) {
        const [x, z] = [ax + (bx - ax) * t, az + (bz - az) * t];
        for (const w of walls) expect(x + 0.1 > w.minX && x - 0.1 < w.maxX && z + 0.1 > w.minZ && z - 0.1 < w.maxZ, `the fence at ${x}, ${z}`).toBe(false);
      }
      const [x, z] = fence.points.at(-1);
      const pier = { x: lane.x - lane.halfWidth - 0.55 - W.splay, z: z0 - W.reach - 0.12 };
      const gap = pier.x - 0.42 - (x + 0.1); // from the post's face to the plinth's
      expect(gap, 'the last post against the pier').toBeLessThan(0.05);
      expect(gap).toBeGreaterThanOrEqual(0);
      expect(Math.abs(z - pier.z)).toBeLessThan(0.3);
    });

    it('cuts the strut of the fence\'s last post into the post at its top, and buries its foot', () => {
      const { fence } = riversidePlaces(LAYOUT, b, { roads });
      const rods = [];
      const parts = { add() {}, rod: (_mat, from, to, r) => void rods.push([from, to, r]) };
      wireFenceRun({ parts, mats: { post: {}, strainer: {}, wire: {}, plain: {} }, points: fence.points, gaps: fence.gaps, groundY: heights.heightAt, fixedBox() {}, random: () => 0.5, kind: 'stock' });
      const [x, z] = fence.points.at(-1);
      const [top, foot, r] = rods.at(-1);
      expect(Math.max(Math.abs(top[0] - x), Math.abs(top[2] - z)), 'its top in the post').toBeLessThan(0.1);
      expect(heights.heightAt(foot[0], foot[2]) - foot[1], 'the whole of its sawn end under the turf').toBeGreaterThan(r + 0.03);
      expect(Math.hypot(foot[0] - x, foot[2] - z)).toBeCloseTo(1.5, 2);
    });

    it('goes into its pipe through a headwall that shuts the end of the channel off, at the foot of the road\'s hedge', () => {
      const p = pipeEnd(b, heights.naturalAt);
      expect(p.x).toBeGreaterThan(b.maxX - 2.5);
      for (let u = -HEADWALL.half; u <= HEADWALL.half; u += 0.25) {
        expect(p.top, 'the wall over the bank').toBeGreaterThan(heights.heightAt(p.x, p.z + u));
        expect(heights.heightAt(p.back, p.z + u), 'the ground whole behind it').toBe(heights.naturalAt(p.back, p.z + u));
        for (let x = p.x + HEADWALL.thick; x < p.back; x += 0.1) expect(p.roofAt(x, p.z + u), 'no hole behind it').toBeGreaterThan(heights.heightAt(x, p.z + u));
      }
      for (const s of [-1, 1]) expect(b.cutAt(p.x + 0.1, p.z + s * HEADWALL.half), 'no way round its ends').toBeLessThan(0.15);
      expect(fromRoad(p.back, p.z)).toBeGreaterThan(2.4);
    });

    it('puts what an old farm left where it runs now up on its bank, and nothing else (#1534)', () => {
      const S = villageShape(LAYOUT);
      const h = heights.heightAt;
      const [x, dry] = [end() - 20, { x: end() - 20, z: b.zAt(end() - 20) + 9 }];
      const wet = { x, z: b.zAt(x) + 0.4 };
      const was = { x: end() - 60, z: b.zAt(end() - 60) - 1.5 };
      const save = {
        bales: [['b1', x, b.zAt(x) - 0.2, 0.4, -24], ['b2', dry.x, dry.z, 0.4, -24], ['b3', 600, b.zAt(600), 0.4, -24]],
        lostThings: { lying: { cap: { ...wet, yaw: 0 }, glove: { ...was, yaw: 1 } } },
        keys: { keys: { bruin: { at: 'ground', ...wet } } },
        tools: { tools: { spanner: { place: 'ground', ...wet, y: heights.naturalAt(wet.x, wet.z), yaw: 0 }, hammer: { place: 'ground', ...dry, y: h(dry.x, dry.z), yaw: 0 } } },
      };
      const kept = structuredClone(save);
      clearMoved(save, S, h, [], b);
      const { cap, glove } = save.lostThings.lying;
      for (const p of [{ x: save.bales[0][1], z: save.bales[0][2] }, cap, glove, save.keys.keys.bruin, save.tools.tools.spanner]) {
        expect(b.cutAt(p.x, p.z), JSON.stringify(p)).toBeLessThan(0.1);
        expect(b.waterAt(p.x, p.z)).toBe(0);
        expect(Math.abs(p.z - b.zAt(p.x))).toBeLessThan(8);
      }
      const { spanner } = save.tools.tools;
      expect(Math.abs((spanner.y ?? h(spanner.x, spanner.z)) - h(spanner.x, spanner.z)), 'on the ground as it is there').toBeLessThan(0.25);
      expect([save.bales[1], save.bales[2], save.tools.tools.hammer]).toEqual([kept.bales[1], kept.bales[2], kept.tools.tools.hammer]);
      const once = structuredClone(save);
      expect(clearMoved(save, S, h, [], b)).toEqual(once);
    });
  });

  it('is drawn on the map from the hedge on', () => {
    const f = farmMapFeatures(LAYOUT, createFields(LAYOUT), new Track(LAYOUT.trackPoints));
    const beyond = f.stream.filter((p) => p.x > LAYOUT.hill.pasture.maxX);
    expect(beyond.length).toBeGreaterThan(10);
    expect(Math.max(...beyond.map((p) => p.x))).toBeLessThanOrEqual(f.bounds.maxX);
  });

});
