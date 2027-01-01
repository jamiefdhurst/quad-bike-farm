import { describe, it, expect } from 'vitest';
import { LAYOUT } from '../src/world/layout.ts';
import { roadNetwork } from '../src/world/roads.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { Track } from '../src/world/track.ts';
import { tightBends, blindSummits, shareSigns, TIGHT_RADIUS, SEE_AHEAD, EYE, SHARE_WITHIN } from '../src/world/laneHazards.ts';
import { laneSlows, LANE_WARNINGS, WARN_BEFORE, WARN_AT_MOST, sAlong, fordBed } from '../src/world/laneSigns.ts';
import { laneSignSpots, laneDrains, laneFingerpost, LANE_SIGN_IN } from '../src/world/lanePlaces.ts';
import { laneGaps, hedgeOffset, sidePoint } from '../src/world/laneHedges.ts';
import { farmPlacements } from '../src/world/farmPlacement.ts';
import { hedgeReach } from './helpers/hedgeModels.js';

// What Back Lane warns of, and that it warns each way of it (#1651, #1652, #1653, #1650), on the live layout.

const net = roadNetwork(LAYOUT);
const road = net.road('backLane');
const heights = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints));
const spots = laneSignSpots(road, heights.heightAt);
const bends = tightBends(road);
const summits = blindSummits(road, heights.heightAt);
const of = (kind, facing) => spots.filter((s) => s.kind === kind && (facing === undefined || s.facing === facing));
const warnings = spots.filter((s) => LANE_WARNINGS.includes(s.kind));
const ahead = (sign, from, to) => (sign.facing > 0 ? from - sign.s : sign.s - to); // m from a sign to what it warns of, or less than nought once past it

/** A road along a list of [metres, radius] arcs (a radius of 0 is straight, one below it turns left). */
function roadOf(arcs) {
  const samples = [];
  let [x, z, a, s] = [0, 0, 0, 0];
  for (const [long, radius] of arcs) {
    for (let d = 0; d < long; d += 0.5) {
      samples.push({ x, z, tx: Math.cos(a), tz: Math.sin(a), s });
      x += Math.cos(a) * 0.5;
      z += Math.sin(a) * 0.5;
      s += 0.5;
      if (radius) a += 0.5 / radius;
    }
  }
  return { samples, length: samples[samples.length - 1].s };
}

describe('finding a tight bend', () => {
  it('finds one tighter than the radius and which way it turns, and not one wider, nor a straight', () => {
    expect(tightBends(roadOf([[200, 0]]))).toEqual([]);
    expect(tightBends(roadOf([[50, 0], [60, TIGHT_RADIUS * 1.3], [50, 0]]))).toEqual([]);
    const [b, ...more] = tightBends(roadOf([[50, 0], [30, 30], [50, 0]]));
    expect(more).toEqual([]);
    expect(b.turn).toBe(1);
    expect(b.radius).toBeCloseTo(30, 0);
    expect(Math.abs(b.from - 50)).toBeLessThan(6);
    expect(Math.abs(b.to - 80)).toBeLessThan(6);
    expect(tightBends(roadOf([[50, 0], [30, -30], [5, 0], [30, 30], [50, 0]])).map((t) => t.turn)).toEqual([-1, 1]);
  });

  it('finds Back Lane\'s three: the left-hander south of the top corner, and the two at the south-west corner', () => {
    expect(bends.map((b) => [Math.round(b.from), Math.round(b.to), b.turn])).toEqual([[893, 915, -1], [1621, 1639, 1], [1666, 1698, -1]]);
    for (const b of bends) expect(b.radius).toBeLessThan(TIGHT_RADIUS);
    // The south-west corner is the layout's first "hairpin", the tightest there is.
    const [first, second] = road.hairpins.map(([x, z]) => sAlong(road, x, z));
    const corner = bends.find((b) => first > b.from && first < b.to);
    expect(corner.radius).toBe(Math.min(...bends.map((b) => b.radius)));
    expect(corner.radius).toBeLessThan(12);
    // The layout's second is no bend to warn of: the road goes by it nearly straight.
    expect(bends.some((b) => second > b.from - 50 && second < b.to + 50)).toBe(false);
    const headed = (s) => Math.atan2(net.pointAt('backLane', s).tz, net.pointAt('backLane', s).tx);
    expect(Math.abs(headed(second + 15) - headed(second - 15))).toBeLessThan(30 / 130);
  });
});

describe('finding a blind summit', () => {
  const flat = roadOf([[300, 0]]);
  it('finds a hump that hides the road beyond it, not a level road, a steady hill or a ripple', () => {
    expect(blindSummits(flat, () => 0)).toEqual([]);
    expect(blindSummits(flat, (x) => x * 0.15)).toEqual([]);
    expect(blindSummits(flat, (x) => 0.1 * Math.sin(x / 3))).toEqual([]);
    const [c, ...more] = blindSummits(flat, (x) => 3.5 * Math.exp(-(((x - 150) / 9) ** 2)));
    expect(more).toEqual([]);
    expect(c.from).toBeLessThan(150);
    expect(c.to).toBeGreaterThan(150);
  });

  it('finds Back Lane\'s six, from an eye 1.2 m up: four north of the south-west corner, one in it and one after it', () => {
    expect(EYE).toBe(1.2);
    expect(SEE_AHEAD).toBe(25);
    expect(summits.map((c) => [c.from, c.to])).toEqual([[1465, 1466], [1528, 1530], [1556, 1557], [1580, 1581], [1676, 1683], [1735, 1750]]);
  });
});

describe('the warnings on Back Lane', () => {
  it('names the bend each way ahead: one for the one alone, a double for the two together, the first of them as it is met', () => {
    expect(shareSigns(bends).map((r) => r.length)).toEqual([1, 2]);
    expect(of('bendLeft').map((s) => s.facing)).toEqual([1]);
    expect(of('bendRight').map((s) => s.facing)).toEqual([-1]);
    expect(of('doubleRight').map((s) => s.facing).sort()).toEqual([-1, 1]); // right first from either end
    expect(of('doubleLeft')).toEqual([]);
    for (const run of shareSigns(bends)) {
      const [from, to] = [run[0].from, run[run.length - 1].to];
      for (const facing of [1, -1]) {
        const first = facing > 0 ? run[0] : run[run.length - 1];
        const kind = `${run.length > 1 ? 'double' : 'bend'}${first.turn * facing > 0 ? 'Right' : 'Left'}`;
        const sign = of(kind, facing).filter((s) => ahead(s, from, to) > 0).sort((a, b) => ahead(a, from, to) - ahead(b, from, to))[0];
        expect(sign, `${kind} ${facing}`).toBeTruthy();
        expect(ahead(sign, from, to)).toBeGreaterThanOrEqual(WARN_BEFORE);
        expect(ahead(sign, from, to)).toBeLessThanOrEqual(WARN_AT_MOST);
      }
    }
  });

  it('never warns of a bend or a ford already passed: what each warns of is the next thing of its kind ahead', () => {
    const ford = fordBed(road);
    for (const s of warnings) {
      const kinds = s.kind === 'ford' ? [ford] : s.kind === 'summit' ? summits : bends;
      const next = Math.min(...kinds.map((k) => ahead(s, k.from, k.to)).filter((d) => d > 0));
      expect(next, `${s.kind} at ${s.s}`).toBeLessThanOrEqual(WARN_AT_MOST);
    }
  });

  it('warns each way of every blind summit, at the manual\'s 45 m or a little more, a sign for a run of them close together', () => {
    for (const c of summits) {
      for (const facing of [1, -1]) {
        const sign = of('summit', facing).map((s) => ahead(s, c.from, c.to)).filter((d) => d > 0).sort((a, b) => a - b)[0];
        expect(sign, `${c.from} ${facing}`).toBeGreaterThan(0);
        expect(sign, `${c.from} ${facing}`).toBeLessThanOrEqual(WARN_AT_MOST + SHARE_WITHIN);
      }
    }
    for (const s of of('summit')) {
      const first = Math.min(...summits.map((c) => ahead(s, c.from, c.to)).filter((d) => d >= WARN_BEFORE - 0.01));
      expect(first, `summit sign at ${s.s}`).toBeLessThanOrEqual(WARN_AT_MOST);
    }
  });

  it('has two ford signs, one each way, each facing who is coming to the ford, 45 m before its edge', () => {
    const [x, z] = road.ford.at;
    expect(of('ford').map((s) => s.facing).sort()).toEqual([-1, 1]);
    for (const s of of('ford')) {
      const t = net.pointAt('backLane', s.s);
      expect(Math.sign((x - s.x) * t.tx + (z - s.z) * t.tz), 'the ford is ahead of who reads it').toBe(s.facing);
      expect(Math.abs(s.s - sAlong(road, x, z))).toBeGreaterThan(WARN_BEFORE);
      expect(Math.abs(s.s - sAlong(road, x, z))).toBeLessThan(WARN_BEFORE + 12);
    }
  });

  it('stands a dozen in all on the lane\'s 2.6 km, each on its reader\'s left', () => {
    expect(warnings.length).toBe(12);
    for (const s of warnings) expect(s.side).toBe(s.facing);
  });
});

describe('the chevrons', () => {
  const boards = spots.filter((s) => s.kind.startsWith('chevron'));
  it('stand only on the outside of a tight bend, where it turns, pointing round it, with a face each way', () => {
    expect(boards).toHaveLength(4);
    for (const c of boards) {
      const b = bends.find((q) => c.s > q.from && c.s < q.to);
      expect(b, `a chevron at ${c.s} is in no bend`).toBeTruthy();
      expect(c.facing).toBe(0); // read from both ways
      expect(c.kind).toBe(b.turn > 0 ? 'chevronRight' : 'chevronLeft');
      // The outside: further than the road's middle from a point inside the bend.
      const [p, q] = [net.pointAt('backLane', b.from), net.pointAt('backLane', b.to)];
      const mid = net.pointAt('backLane', c.s);
      const inside = { x: (p.x + q.x) / 2, z: (p.z + q.z) / 2 };
      expect(Math.hypot(c.x - inside.x, c.z - inside.z)).toBeGreaterThan(Math.hypot(mid.x - inside.x, mid.z - inside.z) + 1);
    }
    for (const b of bends) expect(boards.some((c) => c.s > b.from && c.s < b.to), `no chevron on the bend at ${b.from}`).toBe(true);
  });
});

describe('SLOW on the road', () => {
  it('is painted on each approach to each tight bend, before it and after its sign, for who is coming', () => {
    const slows = laneSlows(road);
    expect(slows).toHaveLength(4);
    for (const run of shareSigns(bends)) {
      const [from, to] = [run[0].from, run[run.length - 1].to];
      for (const facing of [1, -1]) {
        const [d] = slows.filter((s) => s.facing === facing).map((s) => ahead(s, from, to)).filter((v) => v > 0).sort((a, b) => a - b);
        expect(d).toBeGreaterThan(20);
        expect(d).toBeLessThan(WARN_BEFORE);
      }
    }
    for (const s of slows) for (const g of laneDrains(road)) expect(Math.abs(s.s - g.s)).toBeGreaterThan(4);
  });
});

describe('where the new signs stand', () => {
  const mine = spots.filter((s) => LANE_WARNINGS.includes(s.kind) || s.kind.startsWith('chevron'));
  it('is on the verge, clear of the passing places, the gateways, the drains, the ditch, the water, the fingerpost and every other sign', () => {
    const fp = laneFingerpost(road);
    for (const s of mine) {
      const at = `${s.kind} at ${s.s.toFixed(0)}`;
      const hit = net.nearest(s.x, s.z, 8);
      const half = s.kind.startsWith('chevron') ? 0.6 : 0.375;
      expect(hit.d - half, `${at}: off the tarmac`).toBeGreaterThan(road.halfWidth + 0.3);
      expect(hit.d + half, `${at}: in from the hedge`).toBeLessThan(hedgeOffset(road, s.s, s.side) - LANE_SIGN_IN + 0.5);
      for (const b of road.bays) if (b.side === s.side) expect(Math.abs(s.s - b.s), `${at}: a passing place`).toBeGreaterThan(b.length / 2);
      for (const g of laneGaps(road)) if (g.kind !== 'common' && (g.side === undefined || g.side === s.side)) expect(Math.abs(s.s - g.s), `${at}: ${g.kind}`).toBeGreaterThan(g.half + 0.4);
      for (const d of laneDrains(road)) expect(Math.hypot(s.x - d.x, s.z - d.z), `${at}: a drain`).toBeGreaterThan(1);
      expect(net.ditchAt(s.x, s.z), `${at}: the ditch`).toBeLessThan(0.02);
      expect(heights.hill.waterAt(s.x, s.z), `${at}: the stream`).toBe(0);
      expect(Math.hypot(s.x - fp.x, s.z - fp.z), `${at}: the fingerpost`).toBeGreaterThan(2);
      for (const o of spots) if (o !== s) expect(Math.hypot(s.x - o.x, s.z - o.z), `${at}: the ${o.kind} sign at ${o.s.toFixed(0)}`).toBeGreaterThan(3);
    }
  });

  it('is clear of everything else on the farm\'s list of placed things, the Moor\'s grids and their signs among them', () => {
    const things = farmPlacements(LAYOUT, { reach: hedgeReach() }).filter((t) => t.solid && !/^Back Lane's .* sign$/.test(t.name ?? ''));
    expect(things.some((t) => /Moor's grid sign/.test(t.name ?? ''))).toBe(true);
    for (const s of mine) {
      for (const t of things) expect(Math.hypot(t.x - s.x, t.z - s.z), `${s.kind} at ${s.s.toFixed(0)} and ${t.name}`).toBeGreaterThan(0.9);
    }
  });
});

describe('the place a chevron is turned to', () => {
  it('has its board across the verge, its front to who comes along the road\'s own way', () => {
    for (const c of spots.filter((s) => s.kind.startsWith('chevron'))) {
      const p = sidePoint(road, c.s, c.side, 0);
      expect(Math.hypot(c.x - p.x, c.z - p.z)).toBeLessThan(road.halfWidth + 1.2);
    }
  });
});
