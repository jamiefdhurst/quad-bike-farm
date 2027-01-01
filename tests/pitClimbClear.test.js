import { describe, it, expect } from 'vitest';
import { LAYOUT } from '../src/world/layout.ts';
import { createQuarry, dealtLayout, quarryPlants } from '../src/world/quarry.ts';
import { farmPlacements, overlapDepth, boxCorners, circleCorners } from '../src/world/farmPlacement.ts';
import { pitSiteDeal, pitSiteThings, skippedMakers, PIT_DRAWS } from '../src/world/pitPlaces.ts';
import { inPlantsWay } from '../src/world/plantSite.ts';
import { climbStrip, inStrip, meets, stepClear } from '../src/world/pitWay.ts';
import { skipDraws } from '../src/world/lanePlaces.ts';
import { streamFor } from '../src/world/propStreams.ts';
import { createRandom } from '../src/core/random.ts';

// Nothing solid stands in the way of the pit's climb, on any farm (after #1591): the ground between its flags from START to past FINISH, and the lead-in
// behind START. The way is laid out here by hand from the climb's own line, not asked of the rule the deals use. On main 185 of 201 farms had
// something in it. Each farm's things are dealt as the placement list deals them, from the same functions, without the rest of the farm round them.

const SIXTY = Array.from({ length: 60 }, (_, i) => (i + 1) * 7919);
const FOUND = [3245, 10921, 5972, 21324]; // farms the recheck found: a boulder stepped into a heap on the first two, a cabin moved for nothing on the others
const layouts = [['the layout', LAYOUT], ...[...SIXTY, ...FOUND].map((seed) => [`seed ${seed}`, dealtLayout(LAYOUT, seed)])];

/** A quarry as it was first dealt: nothing in the climb's way, so nothing moved. */
const asDealt = (q) => {
  const pit = q.was.pit;
  const old = { ...q, pit, heapRise: q.was.heapRise, inClimbsWay: () => false };
  return { ...old, was: { pit, heapRise: q.was.heapRise } };
};
const big = (q) => quarryPlants(q).big.map(([x, z, s]) => ({ name: 'a big boulder', x, z, corners: circleCorners(x, z, s * 0.96) }));
/** What the pit's builder stands from `random`, the fence round the lip left out: each with its corners. */
const standing = (q, random) => {
  const deal = pitSiteDeal(q, (x, z) => q.groundAt(x, z, 0, 0), random, skippedMakers(random));
  const solid = pitSiteThings(deal, null).filter((t) => t.solid && t.kind !== 'fence').map((t) => ({ ...t, corners: t.round ? circleCorners(t.x, t.z, t.hx) : boxCorners(t.x, t.z, t.hx, t.hz, t.turn) }));
  return { deal, solid: [...solid, ...big(q)] };
};
const listed = () => skipDraws(streamFor('buildQuarry'), PIT_DRAWS.beforeSite);

const farms = layouts.map(([name, layout]) => {
  const quarry = createQuarry(layout);
  return { name, quarry, now: standing(quarry, listed()), before: standing(asDealt(quarry), listed()) };
});

/** The climb's way as two rectangles of corners, and how far a heap is from them. */
function way(quarry) {
  const [s, , f] = quarry.climb.points;
  const len = Math.hypot(f[0] - s[0], f[1] - s[1]);
  const [tx, tz] = [(f[0] - s[0]) / len, (f[1] - s[1]) / len];
  const at = (d, o) => [s[0] + tx * d - tz * o, s[1] + tz * d + tx * o];
  const spans = [[0, len + 4, 9], [-8, 0, 4]];
  return {
    rects: spans.map(([a, b, w]) => [at(a, -w), at(b, -w), at(b, w), at(a, w)]),
    off: ({ x, z }) => {
      const [d, o] = [(x - s[0]) * tx + (z - s[1]) * tz, (z - s[1]) * tx - (x - s[0]) * tz];
      return Math.min(...spans.map(([a, b, w]) => Math.hypot(Math.max(a - d, 0, d - b), Math.max(0, Math.abs(o) - w))));
    },
  };
}
const inWay = (quarry, things) => {
  const { rects } = way(quarry);
  return things.filter((t) => rects.some((r) => overlapDepth(t.corners, r) > 1e-6)).map((t) => t.name);
};
const heapsIn = (quarry, heaps) => heaps.filter((h) => way(quarry).off(h) < h.r - 1e-6);

describe("the way of the pit's climb is clear", () => {
  it('has nothing solid and no heap in it on the layout or sixty farms, corners and all', () => {
    for (const { name, quarry, now } of farms) {
      expect(inWay(quarry, now.solid), name).toEqual([]);
      expect(heapsIn(quarry, quarry.pit.heaps), name).toEqual([]);
    }
  });

  it("is clear whatever the pit's stream deals, as the builder's has drawn another count by then on each farm", () => {
    for (const { name, quarry } of farms.slice(0, 30)) for (const seed of [1, 2, 3]) expect(inWay(quarry, standing(quarry, createRandom(seed)).solid), `${name}, stream ${seed}`).toEqual([]);
  });

  it("is clear of the pit's things on the placement list", () => {
    const pit = farmPlacements(LAYOUT).filter((t) => t.solid && /Old Pit|pit's|pit plant/.test(t.name));
    expect(pit.length).toBeGreaterThan(20);
    expect(inWay(farms[0].quarry, pit)).toEqual([]);
  });

  it('leaves the pit all it had: its plant, the excavator by its hopper, its cabin, and every heap, drum, tyre, boulder and dead tree', () => {
    const count = (list) => list.reduce((m, { name }) => ((m[name] = (m[name] ?? 0) + 1), m), {});
    let [digs, cabins] = [0, 0];
    for (const { name, quarry, now, before } of farms) {
      const { pit, was } = quarry;
      expect(!!pit.plant, name).toBe(!!was.pit.plant);
      expect(!!now.deal.plant?.dig, name).toBe(!!before.deal.plant?.dig);
      expect(pit.heaps, name).toHaveLength(was.pit.heaps.length);
      const [a, b] = [count(before.solid), count(now.solid)];
      delete a["a trestle of the pit plant's conveyor"]; // as many as its conveyor is long
      delete b["a trestle of the pit plant's conveyor"];
      expect(b, name).toEqual(a);
      if (now.deal.plant?.dig) digs++;
      if (now.deal.cabin) cabins++;
    }
    expect([digs, cabins]).toEqual([65, 60]); // main's
  });

  it('moves only what is in the way: a farm with nothing in it is dealt as it was, and what is clear on the rest stays', () => {
    let untouched = 0;
    for (const { name, quarry, now, before } of farms) {
      if (quarry.pit.was || inWay(quarry, before.solid).length) continue;
      untouched++;
      expect(now.deal, name).toEqual(before.deal);
    }
    expect(untouched).toBeGreaterThan(0);
    let kept = 0;
    for (const { name, quarry, now, before } of farms) {
      for (const k of ['posts', 'spans', 'signs', 'container']) expect(now.deal[k], name).toEqual(before.deal[k]);
      const cabin = before.solid.filter((t) => /cabin/.test(t.name));
      if (!cabin.length || quarry.pit.plant !== quarry.was.pit.plant || cabin.some((t) => way(quarry).rects.some((r) => overlapDepth(t.corners, r) > -2.5))) continue;
      kept++;
      expect(now.deal.cabin, `${name}: a cabin well clear, by a plant that stayed`).toEqual(before.deal.cabin);
    }
    expect(kept).toBeGreaterThan(5);
    for (const seed of [5972, 21324]) { // one just clear of the way, by a plant that stayed where another heap moved
      const { now, before } = farms.find((f) => f.name === `seed ${seed}`);
      expect(now.deal.cabin, `seed ${seed}`).toEqual(before.deal.cabin);
    }
  });

  it('puts nothing it moves on anything else, in the pond or on a road', () => {
    const at = (t) => `${t.name} ${t.x.toFixed(3)} ${t.z.toFixed(3)}`;
    const together = /pad.*(cabin|excavator)|excavator.*(pad|excavator)|cabin.*pad|trestle.*trestle|pad.*trestle|trestle.*pad|pad.*long conveyor|long conveyor.*(pad|trestle)|trestle.*long conveyor/; // parts of the plant's own works
    let moved = 0;
    for (const { name, quarry, now, before } of farms) {
      const stood = new Set(before.solid.map(at));
      for (const t of now.solid.filter((s) => !stood.has(at(s)))) {
        moved++;
        for (const o of now.solid) if (o !== t && !together.test(`${t.name} ${o.name}`)) expect(overlapDepth(t.corners, o.corners), `${name}: ${at(t)} on ${at(o)}`).toBeLessThan(0.01);
        if (/tree/.test(t.name)) continue;
        for (const [x, z] of [[t.x, t.z], ...t.corners]) {
          expect(quarry.waterAt(x, z), `${name}: ${at(t)} in the pond`).toBe(0);
          expect(quarry.roadNear(x, z).d, `${name}: ${at(t)} on a road`).toBeGreaterThan(quarry.roadHalf);
          // (The long conveyor, in the list since #1594, hangs over the skirt of the heap it ends above, as its trestles stand in it.)
          if (!/trestle|long conveyor/.test(t.name)) expect(quarry.heapRise(x, z), `${name}: ${at(t)} in a heap`).toBeLessThan(0.05);
        }
      }
      const { heaps } = quarry.pit;
      for (const [i, h] of heaps.entries()) {
        if (i && quarry.pit.was) expect(inPlantsWay(quarry.pit, h.x, h.z, h.r), `${name}: heap ${i} in the plant's way`).toBe(false);
        for (const o of heaps.slice(i + 1)) expect(Math.hypot(o.x - h.x, o.z - h.z), name).toBeGreaterThan(o.r + h.r);
      }
    }
    expect(moved).toBeGreaterThan(50);
  });

  it('counts the ground a plant or a heap was moved on or off as shaped again, so a tool left there is put back on it', () => {
    const { quarry } = farms.find(({ quarry: q }) => q.pit.was && q.pit.heaps.some((h, i) => Math.hypot(h.x - q.was.pit.heaps[i].x, h.z - q.was.pit.heaps[i].z) > 12));
    const i = quarry.pit.heaps.findIndex((h, k) => Math.hypot(h.x - quarry.was.pit.heaps[k].x, h.z - quarry.was.pit.heaps[k].z) > 12);
    for (const h of [quarry.pit.heaps[i], quarry.was.pit.heaps[i]]) expect(quarry.relaid(h.x, h.z)).toBe(true);
  });
});

describe('the rule itself', () => {
  const strip = climbStrip({ x: 0, z: 0 }, { x: 0, z: -1 }, 40, 9); // up the line is north

  it('keeps the flags\' width from START to 4 m past FINISH, and 4 m either side for 8 m behind START', () => {
    const at = (x, z, r = 0.01) => inStrip(strip, [{ x, z, r }]);
    for (const [x, z] of [[0, -1], [8.9, -1], [-8.9, -43.9], [3.9, 1], [-3.9, 7.9]]) expect(at(x, z), `${x}, ${z}`).toBe(true);
    for (const [x, z] of [[9.1, -1], [0, -44.1], [4.1, 1], [0, 8.1]]) expect(at(x, z), `${x}, ${z}`).toBe(false);
    expect(at(10, -20, 1.1)).toBe(true); // by its edge
  });

  it('goes by a box\'s corners and its turn', () => {
    const box = (x, turn) => ({ x, z: -20, hx: 4, hz: 1, turn });
    expect(inStrip(strip, [box(10.5, Math.PI / 2)])).toBe(false);
    expect(inStrip(strip, [box(10.5, 0)])).toBe(true);
    expect(inStrip(strip, [box(10.5, Math.PI / 2)], 0.6)).toBe(true);
    expect(meets({ x: 0, z: 0, hx: 1, hz: 1, turn: Math.PI / 4 }, { x: 2.3, z: 0, hx: 1, hz: 1, turn: 0 })).toBe(true);
    expect(meets({ x: 0, z: 0, hx: 1, hz: 1, turn: 0 }, { x: 2.3, z: 0, hx: 1, hz: 1, turn: 0 })).toBe(false);
  });

  it('steps to the nearest place allowed, and stays where it is when that is', () => {
    expect(stepClear({ x: 3, z: 4 }, () => true)).toEqual({ x: 3, z: 4 });
    const to = stepClear({ x: 0, z: 0 }, (p) => p.x >= 2);
    expect(Math.hypot(to.x, to.z)).toBeLessThan(2.6);
    expect(stepClear({ x: 0, z: 0 }, () => false, 3)).toBeNull();
  });
});
