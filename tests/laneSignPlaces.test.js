import { describe, it, expect } from 'vitest';
import { LAYOUT } from '../src/world/layout.ts';
import { roadNetwork } from '../src/world/roads.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { Track } from '../src/world/track.ts';
import { laneSignSpots, laneFingerpost, laneDrains } from '../src/world/lanePlaces.ts';
import { laneSigns, footpathSide, sAlong, standAt } from '../src/world/laneSigns.ts';
import { laneGaps, hedgeOffset } from '../src/world/laneHedges.ts';
import { moorGrids, gridSigns } from '../src/world/moorPlaces.ts';

// Every sign on Back Lane, the Moor's at its cattle grids too, as the two builders stand them on the live layout: on its own, out of the passing places and
// with nothing in front of its face (#1745, #1752).

const net = roadNetwork(LAYOUT);
const road = net.road('backLane');
const heights = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints));
const APART = 5; // m: the nearest two signs on one side of the lane stand

const grids = moorGrids(road, LAYOUT);
const moors = grids.flatMap((g) => gridSigns(road, g).map((sg) => ({ ...sg, grid: g.s, facing: -sg.dir, side: 1, s: sAlong(road, sg.x, sg.z) })));
const post = laneFingerpost(road);
const fingerpost = { kind: 'fingerpost', x: post.x, z: post.z, s: post.s - 3, side: footpathSide(road), facing: 1 };
const signs = [...laneSignSpots(road, heights.heightAt), ...moors, fingerpost];
const name = (s) => `the ${s.kind} sign at ${s.s.toFixed(0)} m, side ${s.side}, facing ${s.facing}`;
/** Whether the road is wider for a passing place at `s` on `side`, or starting to be. */
const swung = (s, side) => hedgeOffset(road, s, side) > road.halfWidth + road.verge + 0.005;

describe("every sign on Back Lane (#1752)", () => {
  it('is on the one list, the Moor\'s eight among them', () => {
    const kinds = (list) => list.map((s) => s.kind).sort();
    expect(moors).toHaveLength(8);
    expect(kinds(laneSigns(road, heights.heightAt))).toEqual(kinds(signs));
  });

  it('stands at least 5 m from any other on its side', () => {
    for (const side of [1, -1]) {
      const list = signs.filter((s) => s.side === side).sort((a, b) => a.s - b.s);
      expect(list.length).toBeGreaterThan(15);
      for (let i = 1; i < list.length; i++) expect(list[i].s - list[i - 1].s, `${name(list[i - 1])} and ${name(list[i])}`).toBeGreaterThan(APART - 0.5); // (the Moor's are read back to the nearest metre)
    }
  });

  it('stands in no passing place, nor where one is starting to swing out', () => {
    for (const s of signs.filter((q) => !q.kind.startsWith('chevron'))) {
      expect(swung(s.s, s.side), name(s)).toBe(false);
      for (const b of road.bays) if (b.side === s.side) expect(Math.abs(s.s - b.s), name(s)).toBeGreaterThan(b.length / 2);
    }
  });

  it('warns of a cattle grid and of sheep from no nearer than it did, and from no more than 80 m', () => {
    for (const s of moors) {
      const before = (s.grid - s.s) * s.facing;
      expect(before, name(s)).toBeGreaterThan((s.kind === 'grid' ? 24 : 40) - 1);
      expect(before, name(s)).toBeLessThan(80);
    }
  });

  it('has nothing in front of its face: no post, its own or another\'s, from the face to 3 m out, and none between it and who reads it from 20 m', () => {
    for (const s of signs.filter((q) => q.facing)) {
      const t = net.pointAt('backLane', s.s);
      const [fx, fz] = [-t.tx * s.facing, -t.tz * s.facing]; // the way the face looks
      const eye = net.pointAt('backLane', s.s - s.facing * 20);
      const [ex, ez] = [eye.x + eye.tz * s.facing * 0.4, eye.z - eye.tx * s.facing * 0.4]; // the driver, a little left of the middle
      const len = Math.hypot(ex - s.x, ez - s.z);
      for (const o of signs) {
        if (o === s) continue;
        const [dx, dz] = [o.x - s.x, o.z - s.z];
        const out = dx * fx + dz * fz;
        const across = Math.abs(dx * fz - dz * fx);
        expect(out > -0.1 && out < 3 && across < 0.45, `${name(o)} is in front of ${name(s)}`).toBe(false);
        const on = (dx * (ex - s.x) + dz * (ez - s.z)) / len;
        const off = Math.abs(dx * (ez - s.z) - dz * (ex - s.x)) / len;
        expect(on > -0.1 && on < len && off < 0.1, `${name(o)} hides ${name(s)}`).toBe(false);
      }
    }
  });
});

describe("a passing place's two signs (#1745)", () => {
  it('stand apart, one before the bay for each way, on its own side, outside it and where it swings out, clear of the gates, drains and grids', () => {
    const mine = signs.filter((s) => s.kind === 'passingPlace');
    expect(mine).toHaveLength(2 * road.bays.length);
    for (const b of road.bays) {
      for (const facing of [1, -1]) {
        const near = mine.filter((s) => s.facing === facing && s.side === b.side && Math.abs(s.s - b.s) < 41);
        expect(near, `the bay at ${b.s} m, facing ${facing}`).toHaveLength(1);
        const [s] = near;
        const before = (b.s - s.s) * facing;
        expect(before, name(s)).toBeGreaterThan(b.length / 2 + 2);
        expect(before, name(s)).toBeLessThan(b.length / 2 + 20);
        expect(swung(s.s, s.side), name(s)).toBe(false);
        for (const g of laneGaps(road)) if (g.kind !== 'common' && (g.side === undefined || g.side === s.side)) expect(Math.abs(s.s - g.s), `${name(s)}: ${g.kind}`).toBeGreaterThan(g.half + 0.4);
        for (const g of grids) expect(Math.abs(s.s - g.s), `${name(s)}: a cattle grid`).toBeGreaterThan(2.5);
        for (const d of laneDrains(road)) expect(Math.hypot(s.x - d.x, s.z - d.z), `${name(s)}: a drain`).toBeGreaterThan(1);
      }
    }
  });
});

describe('a sign with nowhere clear to stand', () => {
  it('stands where there is most room, and never stops the farm being built', () => {
    expect(standAt(100, 1, 1, [45, 90], [])).toBe(55);
    expect(standAt(100, 1, 1, [45, 90], [{ s: 52, half: 5 }])).toBe(47);
    expect(standAt(100, 1, 1, [45, 90], [{ s: 52, half: 5, side: -1 }])).toBe(55); // that is across the road
    expect(standAt(100, 1, 1, [45, 90], [{ s: 50, half: 20 }, { s: 10, half: 27 }])).toBe(34); // 4 m into one's room and 3 into the other's
  });
});
