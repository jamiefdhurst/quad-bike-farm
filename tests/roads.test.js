import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { LAYOUT, GIVE_WAY_AT } from '../src/world/layout.ts';
import { buildRoadMesh } from '../src/world/roadMesh.ts';
import { createRoads, roadNetwork, MAX_CUT, KEEP_LEFT } from '../src/world/roads.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { Track } from '../src/world/track.ts';
import { visitPlaces, laneX } from '../src/world/traffic.ts';
import { villageShape, streetLimitSigns } from '../src/world/village.ts';
import * as places from '../src/world/villagePlaces.ts';
import { junctionFittings, junctionSites } from '../src/world/aRoadFittings.ts';
import { buildGiveWaySign } from '../src/world/roadSigns.ts';
import { buildVillage } from '../src/world/villageProps.ts';
import { fakeCanvas } from './helpers/vehicleModels.js';

const net = roadNetwork(LAYOUT);
const smoothstep = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};


describe('a stone road', () => {
  const stone = createRoads([{ id: 'drive', surface: 'stone', halfWidth: 1.5, points: [[0, 0], [30, 0]] }]);
  it('is stone, not tarmac', () => {
    expect(stone.surfaceAt(15, 0)).toMatchObject({ surface: 'stone', t: 1 });
    expect(stone.tarmacAt(15, 0)).toBe(0);
    expect(stone.stoneAt(15, 0)).toBe(1);
    expect(stone.stoneAt(15, 3)).toBe(0);
  });
  it('turns away a road with no such surface', () => {
    expect(() => createRoads([{ id: 'x', surface: 'gravel', halfWidth: 1, points: [[0, 0], [1, 0]] }])).toThrow(/surface/);
    expect(() => createRoads([{ id: 'x', surface: 'tarmac', halfWidth: 1, points: [[0, 0], [1, 0]], junction: { end: 'start', onto: 'nowhere' } }])).toThrow(/not a road/);
  });
});

describe('single-track roads', () => {
  const lane = createRoads([{ id: 'back', surface: 'tarmac', halfWidth: 1.4, points: [[0, 0], [100, 0], [200, 40], [300, 40], [400, 0]], passing: { spacing: 100, length: 8, bay: 1.8 } }]);
  it('has passing places on alternate sides, clear of the ends', () => {
    const places = lane.passingPlaces('back');
    expect(places.length).toBeGreaterThanOrEqual(3);
    expect(new Set(places.map((p) => p.side)).size).toBe(2);
    places.forEach((p, i) => {
      if (i) expect(p.side).toBe(-places[i - 1].side);
      expect(p.s).toBeGreaterThan(8);
      expect(p.s).toBeLessThan(lane.road('back').length - 8);
    });
  });
  it('is wider in a passing place, on its own side, and not beyond it', () => {
    const p = lane.passingPlaces('back')[0];
    const edge = (out) => ({ x: p.x + p.tz * p.side * out, z: p.z - p.tx * p.side * out });
    const inBay = edge(1.4 + 1.2);
    expect(lane.tarmacAt(inBay.x, inBay.z)).toBe(1);
    const past = edge(1.4 + 1.8 + 1);
    expect(lane.tarmacAt(past.x, past.z)).toBe(0);
    const other = { x: p.x - p.tz * p.side * 2.6, z: p.z + p.tx * p.side * 2.6 };
    expect(lane.tarmacAt(other.x, other.z)).toBe(0);
    const beyond = { x: p.x + p.tx * 8, z: p.z + p.tz * 8 };
    const wide = { x: beyond.x + p.tz * p.side * 2.6, z: beyond.z - p.tx * p.side * 2.6 };
    expect(lane.tarmacAt(wide.x, wide.z)).toBe(0);
  });
});

describe('the farm\'s roads (#1118)', () => {
  it('is hard along the middle of every road and not 1 m past its edge, except at a passing place, a pad or a bellmouth', () => {
    let checked = 0;
    let bays = 0;
    for (const r of net.roads) {
      const solo = createRoads([{ ...r, junction: undefined }]); // the road alone, so a road it crosses or joins is not counted as its own
      for (let s = 3; s < r.length - 3; s += 5) {
        const p = net.pointAt(r.id, s);
        expect(solo.surfaceAt(p.x, p.z), `${r.id} at ${s}`).toMatchObject({ surface: r.surface, t: 1 });
        for (const side of [-1, 1]) {
          const x = p.x + p.tz * side * (r.hard + 1);
          const z = p.z - p.tx * side * (r.hard + 1);
          if (r.pads.some((q) => Math.hypot(x - q.x, z - q.z) < q.radius + 2)) continue; // the hardstanding is wider than the road
          if ((r.fillets ?? []).some((f) => Math.hypot(x - f.x, z - f.z) < f.r + 2)) continue; // a bellmouth's rounded corner, where it joins another road
          if (r.bays.some((b) => b.side === side && Math.abs(b.s - s) < b.length / 2 + 3)) { bays++; continue; } // a passing place, on its own side only
          expect(solo.surfaceAt(x, z)?.t ?? 0, `${r.id} at ${s}, side ${side}`).toBe(0);
          checked++;
        }
      }
    }
    expect(net.roads.length).toBeGreaterThanOrEqual(10);
    expect(bays).toBeGreaterThan(0); // Back Lane's passing places are skipped, and only they
    expect(checked).toBeGreaterThan(3000);
  });
});

describe('a lane to keep left on (#1118)', () => {
  const places = visitPlaces(LAYOUT);
  const lane = net.road('lane');
  const ends = [net.pointAt('lane', 0), net.pointAt('lane', lane.length)];
  // Which side of the way it is travelling a point is: negative on the left, as laneX keeps to.
  const across = (end, dir, q) => (end.tx * dir * (q.z - end.z) - end.tz * dir * (q.x - end.x));
  const along = (end, dir, q) => end.tx * dir * (q.x - end.x) + end.tz * dir * (q.z - end.z);

  it('runs from a lead before the start of the way to a lead past its end, on the left of the way travelled', () => {
    for (const dir of [1, -1]) {
      const [from, to] = net.lanePath('lane', dir, [12, 30]);
      const [start, end] = dir > 0 ? ends : [...ends].reverse();
      expect(along(start, dir, from)).toBeCloseTo(-12, 6);
      expect(along(end, dir, to)).toBeCloseTo(30, 6);
      for (const [p, q] of [[start, from], [end, to]]) expect(across(p, dir, q)).toBeCloseTo(-lane.halfWidth * KEEP_LEFT, 6);
    }
  });

  it('keeps to the same side of the straight lane past the drive as a visitor does', () => {
    expect(net.lanePath('lane', 1, 12)[1].x).toBeCloseTo(laneX(places.lane, 1), 9);
    expect(net.lanePath('lane', -1, 12)[0].x).toBeCloseTo(laneX(places.lane, -1), 9);
    expect(laneX(places.lane, 1)).not.toBeCloseTo(laneX(places.lane, -1), 1);
  });
});


describe('levelling the ground across a road', () => {

  it('crowns a cambered road in the middle and eases it into the ground at the verge', () => {
    const flat = () => 5;
    const c = createRoads([{ id: 'r', surface: 'tarmac', halfWidth: 3, camber: 0.06, level: { shoulder: 2 }, points: [[0, 0], [100, 0]] }]);
    const at = (z) => { const l = c.levelAt(50, z, flat); return l ? 5 + (l.level - 5) * l.k : 5; };
    expect(at(0)).toBeCloseTo(5.06, 9);
    expect(at(3)).toBeCloseTo(5, 9);
    expect(at(1.5)).toBeCloseTo(5 + 0.06 * 0.75, 9);
    expect(at(2.99)).toBeLessThan(5.001);
    expect(at(8)).toBe(5);
  });

  it('has no step in height across a junction (under 2 cm), side road onto a sloping main road', () => {
    const ground = (x, z) => 0.05 * x + 0.08 * z + Math.sin(x * 0.2) * 0.5; // a bank rising and rolling
    const c = createRoads([
      { id: 'main', surface: 'tarmac', halfWidth: 3, level: { shoulder: 3 }, points: [[0, 0], [60, 4], [120, 0]] },
      { id: 'side', surface: 'tarmac', halfWidth: 2.2, level: { shoulder: 3, blend: 10 }, junction: { end: 'start', onto: 'main' }, points: [[60, 4], [62, 30], [75, 60]] },
    ]);
    const height = (x, z) => {
      const l = c.levelAt(x, z, ground);
      return l ? ground(x, z) + (l.level - ground(x, z)) * l.k : ground(x, z);
    };
    // Along the side road's middle from 30 m up it, across the main road, to 10 m beyond it, and along the junction's mouth sideways.
    const walk = (a, b) => {
      let worst = 0;
      const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.01);
      let prev = height(a[0], a[1]);
      for (let i = 1; i <= n; i++) {
        const h = height(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n);
        worst = Math.max(worst, Math.abs(h - prev));
        prev = h;
      }
      return worst;
    };
    expect(walk([62, 30], [60, -8])).toBeLessThan(0.02);
    expect(walk([40, 3.5], [80, 4.5])).toBeLessThan(0.02);
    expect(walk([62, 14], [62, 4])).toBeLessThan(0.02);
    // And the side road's level meets the main road's where they join.
    const side = c.levelAt(60.5, 5, ground).level;
    const main = c.levelAt(60.5, 3.5, ground).level;
    expect(Math.abs(side - main)).toBeLessThan(0.02);
  });

  it('flags a cutting deeper than MAX_CUT and leaves a declared one alone', () => {
    const bank = (x, z) => (z > 4 || z < -4 ? 3 : 0) + (x > 50 ? 0 : 0); // a bank 3 m up along the whole road, a 4 m wide level strip between
    const mk = (cuttings) => createRoads([{ id: 'r', surface: 'tarmac', halfWidth: 2, verge: 3, level: { shoulder: 1 }, cuttings, points: [[0, 0], [100, 0]] }]);
    const found = mk(undefined).cuttings(bank);
    expect(found.length).toBe(1);
    expect(found[0].depth).toBeGreaterThan(MAX_CUT);
    expect(found[0].flagged).toBe(false);
    expect(mk([{ from: 0, to: 100 }]).cuttings(bank)[0].flagged).toBe(true);
    const gentle = (x, z) => (Math.abs(z) > 4 ? 1 : 0);
    expect(mk(undefined).cuttings(gentle)).toEqual([]);
  });

  it('never cuts more than 1.5 m into a bank on today\'s roads without a flagged cutting', () => {
    const heights = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints));
    const free = net.cuttings((x, z) => heights.heightAt(x, z));
    expect(free.filter((c) => !c.flagged)).toEqual([]);
  });
});

// The index of a road (#664), checked against a walk of every segment, is in roadsIndex.test.js and roadsIndexMore.test.js (#1183).

describe('every road in the layout is drawn (found testing #1204)', () => {
  // A road with no `draw` is neither laid as a mesh nor painted into the ground: the small farm's track was there to drive on and showed as grass.
  it('has draw set to mesh or ground', () => {
    for (const r of LAYOUT.roads) expect(['mesh', 'ground'], r.id).toContain(r.draw);
  });
});

/** The street's end, the lane and the A-road as the game lays them (#1531): each one's tarmac, paint and kerbs as triangles, told apart by their materials. */
function laidRoads() {
  const heights = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints));
  const lay = (id) => {
    const meshes = buildRoadMesh({ scene: new THREE.Scene(), road: net.road(id), points: net.pointsAlong(id, { step: 1 }), heights, texture: new THREE.Texture() });
    const tris = (keep) => meshes.filter((m) => keep(m.material)).flatMap((m) => {
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry;
      const a = g.getAttribute('position').array;
      return Array.from({ length: a.length / 9 }, (_, i) => [0, 3, 6].map((k) => ({ x: a[i * 9 + k], y: a[i * 9 + k + 1], z: a[i * 9 + k + 2] })));
    });
    return { meshes, tarmac: tris((m) => m.map), paint: tris((m) => !m.map && m.color.getHex() === 0xcfcfc4), kerb: tris((m) => !m.map && m.color.getHex() !== 0xcfcfc4) };
  };
  return { stub: lay('streetEnd'), lane: lay('lane'), aRoad: lay('aRoad'), street: lay('street') };
}
/** The height of `tris` at (x, z), the highest that lies there, or null for none. */
function topAt(tris, x, z) {
  let best = null;
  for (const [a, b, c] of tris) {
    const den = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z);
    if (Math.abs(den) < 1e-9) continue; // on its side
    const u = ((b.z - c.z) * (x - c.x) + (c.x - b.x) * (z - c.z)) / den;
    const v = ((c.z - a.z) * (x - c.x) + (a.x - c.x) * (z - c.z)) / den;
    if (u < -1e-3 || v < -1e-3 || u + v > 1.001) continue;
    const y = u * a.y + v * b.y + (1 - u - v) * c.y;
    if (best === null || y > best) best = y;
  }
  return best;
}

describe('the street\'s mouth at the A-road (#1531)', () => {
  const laid = laidRoads();
  const stub = net.road('streetEnd');
  const street = net.road('street');
  const aRoad = net.road('aRoad');
  /** How far (x, z) is out from the A-road's tarmac: less than 0 on it. */
  const out = (x, z) => net.placeOn('aRoad', x, z).d - aRoad.halfWidth;
  /** Points across a side road's end: `o` m from its middle, `d` m out from the A-road's edge. */
  const mouths = [['streetEnd', laid.stub, (s) => stub.length - s], ['lane', laid.lane, (s) => s]].map(([id, mesh, at]) => ({
    id, mesh, road: net.road(id),
    place(o, d) {
      const a = net.pointAt(id, at(0));
      const n = net.placeOn('aRoad', a.x, a.z);
      const q = net.pointAt('aRoad', n.s + o);
      const west = Math.sign((net.pointAt(id, at(9)).x - a.x) * q.tz - (net.pointAt(id, at(9)).z - a.z) * q.tx);
      return { x: q.x + q.tz * west * (aRoad.halfWidth + d), z: q.z - q.tx * west * (aRoad.halfWidth + d) };
    },
  }));

  it('has a double broken give-way line right across its tarmac, at the A-road\'s edge and never on it', () => {
    for (const { id, mesh, place } of mouths) {
      for (const d of [0.2, 0.7]) {
        const tarmac = [];
        const painted = [];
        for (let o = -12; o <= 12; o += 0.05) {
          const p = place(o, d);
          if (topAt(mesh.tarmac, p.x, p.z) !== null) tarmac.push(o);
          if (topAt(mesh.paint, p.x, p.z) !== null) painted.push(o);
        }
        expect(painted.length, `${id}: a row ${d} m out from the A-road's edge`).toBeGreaterThan(20);
        // (Its end marks are square and the corner's kerb cuts in over their depth, so they stop where their back corner meets it.)
        expect(painted[0] - tarmac[0], `${id}: its left end`).toBeLessThan(0.5);
        expect(tarmac.at(-1) - painted.at(-1), `${id}: its right end`).toBeLessThan(0.5);
        const gaps = painted.slice(1).map((o, i) => o - painted[i]).filter((g) => g > 0.06);
        expect(gaps.length, `${id}: broken`).toBeGreaterThan(5);
        expect(Math.max(...gaps), `${id}: its gaps`).toBeLessThan(0.45);
      }
      const near = mesh.paint.flat().map((p) => net.placeOn('aRoad', p.x, p.z)).filter((n) => n && n.d < 9).map((n) => n.d - aRoad.halfWidth);
      expect(Math.min(...near), `${id}: clear of the A-road's tarmac`).toBeGreaterThan(0.05);
      expect(Math.min(...near), `${id}: and at its edge`).toBeLessThan(0.25);
    }
  });

  it('stops its kerbs at the A-road\'s edge, on rounded corners, and lays none of its tarmac over the A-road\'s', () => {
    for (const { id, mesh, place, road } of mouths) {
      const kerbs = mesh.kerb.flat();
      expect(Math.min(...kerbs.map((p) => out(p.x, p.z))), `${id}: a kerb on the A-road`).toBeGreaterThan(-0.02);
      expect(Math.min(...kerbs.map((p) => out(p.x, p.z))), `${id}: its kerbs come up to the A-road`).toBeLessThan(0.15);
      for (const p of mesh.tarmac.flat()) {
        if (out(p.x, p.z) > -0.02) continue;
        expect(p.y, `${id}: tarmac over the A-road's at (${p.x.toFixed(2)}, ${p.z.toFixed(2)})`).toBeLessThan(topAt(laid.aRoad.tarmac, p.x, p.z));
      }
      // The tarmac's half width out from the A-road's edge: a curve, all but gone a corner's radius back.
      const half = (d) => { let o = 0; for (; o < 12; o += 0.05) { const p = place(o, d); if (topAt(mesh.tarmac, p.x, p.z) === null) break; } return o; };
      const [h0, h1, h2, h6] = [0.1, 1, 2, 6].map(half);
      expect(h0 - h1, `${id}: rounded`).toBeGreaterThan(h1 - h2);
      expect(h1, id).toBeGreaterThan(h2);
      expect(Math.abs(h6 - road.halfWidth), `${id}: its own width again`).toBeLessThan(0.5);
    }
  });

  it('reads as tarmac, not grass, wherever its tarmac is drawn, round both corners and up to the A-road', () => {
    const boxes = net.hardBoxes();
    for (const { id, mesh, place } of mouths) {
      let [on, grassy] = [0, 0];
      for (let o = -7; o <= 7; o += 0.1) {
        for (let d = 0; d <= 6; d += 0.1) {
          const p = place(o, d);
          if (topAt(mesh.tarmac, p.x, p.z) === null) continue;
          on++;
          if (net.surfaceAt(p.x, p.z)?.surface !== 'tarmac' || net.surfaceAt(p.x, p.z).t < 0.4) grassy++;
          expect(boxes.some((b) => p.x >= b.minX && p.x <= b.maxX && p.z >= b.minZ && p.z <= b.maxZ)).toBe(true);
        }
      }
      expect(on, id).toBeGreaterThan(2500);
      expect(grassy / on, `${id}: grass under its tarmac`).toBeLessThan(0.01);
      const verge = place(net.road(id).halfWidth + 3, 4);
      expect(net.tarmacAt(verge.x, verge.z), `${id}: the verge behind its kerb`).toBe(0);
    }
  });

  it('backs its kerbs with gravel from their tops down into the verge, every kerb and stone faced the way you see it', () => {
    for (const { id, mesh, place, road } of mouths) {
      const n = (t) => { const [a, b, c] = t; return (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z); }; // over 0 for a face you see from above
      let [up, down] = [0, 0];
      for (const t of mesh.kerb) { if (n(t) > 1e-4) up += n(t); else if (n(t) < -1e-4) down -= n(t); }
      expect(up, id).toBeGreaterThan(4);
      expect(down / up, `${id}: faces turned to the ground`).toBeLessThan(0.02); // (only the undersides of loose chips)
      for (const side of [-1, 1]) {
        const at = (o) => { const p = place(side * o, 2); return topAt(mesh.kerb, p.x, p.z); };
        let face = road.halfWidth;
        while (at(face) === null && face < 8) face += 0.01;
        const over = [0.06, 0.2, 0.34].map((back) => at(face + back));
        expect(over.every((y) => y !== null), `${id}: a kerb and gravel behind it`).toBe(true);
        expect(over[0]).toBeGreaterThan(over[1]);
        expect(over[1]).toBeGreaterThan(over[2]);
      }
    }
  });

  it('is the street\'s own width, height and lines where the two meet, with no step over 2 cm there or onto the A-road', () => {
    expect(stub.halfWidth).toBe(street.halfWidth);
    expect(Boolean(stub.markings.edge)).toBe(Boolean(street.markings.edge));
    const end = street.samples.at(-1);
    for (let o = -street.halfWidth + 0.02; o <= street.halfWidth; o += 0.19) {
      const at = (d) => ({ x: end.x + end.tx * d - end.tz * o, z: end.z + end.tz * d + end.tx * o });
      const [a, b] = [at(-0.05), at(0.05)];
      const step = topAt(laid.stub.tarmac, b.x, b.z) - topAt(laid.street.tarmac, a.x, a.z);
      expect(Math.abs(step), `the join, ${o.toFixed(2)} across`).toBeLessThan(0.02);
    }
    for (const { id, mesh, place, road } of mouths) {
      for (let o = -road.halfWidth; o <= road.halfWidth; o += 0.2) {
        const [a, b] = [place(o, 0.06), place(o, -0.06)];
        const step = topAt(mesh.tarmac, a.x, a.z) - topAt(laid.aRoad.tarmac, b.x, b.z);
        expect(Math.abs(step), `${id} onto the A-road, ${o.toFixed(2)} across`).toBeLessThan(0.02);
      }
    }
  });

  it('lays its paint a few millimetres thick on the tarmac, with sides down to it, not a flat sheet in its plane or over it', () => {
    const tops = [];
    const feet = [];
    const end = street.samples.at(-1);
    for (const p of laid.stub.paint.flat()) {
      const over = p.y - topAt(laid.stub.tarmac, p.x, p.z);
      if (over > 0.003 && Math.hypot(p.x - end.x, p.z - end.z) < 3) expect(over).toBeLessThan(0.013);
      else (over > 0.003 ? tops : feet).push(over);
    }
    expect(tops.length).toBeGreaterThan(100); // (the edge lines' last half metre comes down to the street's own flat lines)
    expect(feet.length).toBeGreaterThan(100);
    expect(Math.max(...tops)).toBeLessThan(0.013);
    expect(Math.min(...tops)).toBeGreaterThan(0.005); // clear of the 3 mm two faces in a plane flicker at
    expect(Math.max(...feet)).toBeLessThan(0.0005);
  });

  it('has a hollow triangle pointing at who leaves, on their half, and a centre line that turns into the longer warning line', () => {
    const n = net.pointAt('streetEnd', stub.length);
    const left = { x: n.tz, z: -n.tx }; // of the way out
    const paintAt = (o, d) => { const s = stub.length - aRoad.halfWidth - d; const p = net.pointAt('streetEnd', s); return topAt(laid.stub.paint, p.x + left.x * o, p.z + left.z * o) !== null; };
    // Rows across the leaving half, going back from the line: the triangle's two sides with bare tarmac between, closing to a point.
    const sides = [];
    for (let d = 2; d < 7; d += 0.1) {
      const on = [];
      for (let o = 0.15; o < 1.95; o += 0.02) if (paintAt(o, d)) on.push(o);
      if (on.length) sides.push({ d, wide: on.at(-1) - on[0], hollow: on.some((o, i) => i && o - on[i - 1] > 0.1), mid: (on.at(-1) + on[0]) / 2 });
    }
    expect(sides.length).toBeGreaterThan(30);
    expect(sides[1].wide).toBeGreaterThan(1);
    expect(sides.at(-1).wide).toBeLessThan(0.3); // the point is away from the A-road, at the driver
    expect(sides.filter((r) => r.hollow).length).toBeGreaterThan(15);
    for (let d = 2; d < 7; d += 0.1) for (let o = -1.95; o < -0.15; o += 0.1) expect(paintAt(o, d)).toBe(false); // none on the half coming in
    // The dashes down the middle, back from the line.
    const runs = [];
    for (let d = 1; d < 56; d += 0.05) if (paintAt(0, d)) { const last = runs.at(-1); if (last && d - last.to < 0.12) last.to = d; else runs.push({ from: d, to: d }); }
    const [near, far] = [runs.slice(0, 4), runs.slice(5)].map((r) => r.map((x) => x.to - x.from));
    for (const len of near) expect(len).toBeCloseTo(4, 0);
    for (const len of far) expect(len).toBeCloseTo(2, 0);
  });

  it('still turns you round before you are on the A-road (#1022): its line is a metre and more short of the tarmac', () => {
    expect(GIVE_WAY_AT).toBeGreaterThan(aRoad.halfWidth + 1);
    for (const id of ['lane-north', 'village']) expect(LAYOUT.turnRound.lines.find((l) => l.id === id).s).toBe(GIVE_WAY_AT);
  });
});

describe('the street\'s two ends, onto the lane and onto the A-road (#2299)', () => {
  const laid = laidRoads();
  const S = villageShape(LAYOUT);
  /** The street as the village builds it: its tarmac, and all the paint on it. */
  const street = (() => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    const heights = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints));
    const { group } = buildVillage({ scene: new THREE.Scene(), layout: LAYOUT, heights, fixedBox: () => {}, random: () => 0.5, laneTexture: () => fakeCanvas() });
    vi.unstubAllGlobals();
    const meshes = group.children.filter((m) => m.isMesh);
    const tris = (list) => list.flatMap((m) => {
      const a = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry).getAttribute('position').array;
      return Array.from({ length: a.length / 9 }, (_, i) => [0, 3, 6].map((k) => ({ x: a[i * 9 + k], y: a[i * 9 + k + 1], z: a[i * 9 + k + 2] })));
    });
    return { tarmac: tris(meshes.filter((m) => m.material.map).slice(0, 1)), paint: tris(meshes.filter((m) => !m.material.map && m.material.color.getHex() === 0xcfcfc4)) };
  })();
  /** An end in its own frame: `at(o, d)` is `o` m along the main road to the side who leaves keeps to and `d` m out from its edge along the street's own line. */
  const endOf = (id, onto, start, mesh) => {
    const [road, main] = [net.road(id), net.road(onto)];
    const p = net.pointAt(id, start ? 0 : road.length);
    const out = start ? { x: p.tx, z: p.tz } : { x: -p.tx, z: -p.tz }; // away from the main road
    const mid = net.placeOn(onto, p.x, p.z).at;
    const square = Math.abs(out.x * mid.tz - out.z * mid.tx);
    const way = Math.sign(-out.z * mid.tx + out.x * mid.tz) || 1;
    const along = { x: mid.tx * way, z: mid.tz * way };
    const from = (main.halfWidth - Math.hypot(p.x - mid.x, p.z - mid.z)) / square; // the edge, m along the street from its end
    const near = (tris) => tris.filter((t) => t.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 40));
    return {
      id, onto, out, mesh: { tarmac: near(mesh.tarmac), paint: near(mesh.paint) }, main: near(laid[onto].tarmac),
      at: (o, d) => ({ x: p.x + out.x * (from + d) + along.x * o, z: p.z + out.z * (from + d) + along.z * o }),
      off: (q) => net.placeOn(onto, q.x, q.z).d - main.halfWidth,
    };
  };
  const ends = [endOf('street', 'lane', true, street), endOf('streetEnd', 'aRoad', false, laid.stub)];
  const painted = (e, o, d) => { const p = e.at(o, d); return topAt(e.mesh.paint, p.x, p.z) !== null; };

  it('have the same double broken give-way line, at the main road\'s edge and never on it, from one side of the mouth to the other', () => {
    const marks = ends.map((e) => [0.2, 0.7].map((d) => {
      const on = [];
      let [left, right] = [0, 0];
      for (let o = -12; o <= 12; o += 0.05) {
        const p = e.at(o, d);
        if (topAt(e.mesh.tarmac, p.x, p.z) !== null && e.off(p) > 0) [left, right] = [Math.min(left, o), Math.max(right, o)];
        if (painted(e, o, d)) on.push(o);
      }
      expect(on.length, `${e.id}: a row ${d} m out`).toBeGreaterThan(20);
      expect(on[0] - left, `${e.id}: its one end`).toBeLessThan(0.5);
      expect(right - on.at(-1), `${e.id}: its other`).toBeLessThan(0.5);
      const gaps = on.slice(1).map((o, i) => o - on[i]).filter((g) => g > 0.06);
      expect(Math.max(...gaps), `${e.id}: its gaps`).toBeLessThan(0.45);
      return gaps.length + 1;
    }));
    for (const [i, n] of marks[0].entries()) expect(Math.abs(n - marks[1][i]), 'as many marks').toBeLessThan(2);
    for (const e of ends) {
      const off = e.mesh.paint.flat().map((p) => e.off(p));
      expect(Math.min(...off), `${e.id}: on the main road`).toBeGreaterThan(0.05);
      expect(Math.min(...off), `${e.id}: and at its edge`).toBeLessThan(0.15);
    }
  });

  it('grip as tarmac on the road and as grass on the verge behind the corner\'s kerb', () => {
    for (const e of ends) {
      for (const [o, d, tarmac] of [[1, 3.5, 1], [2, 3.5, 1], [3.4, 3.5, 0], [3.4, 2.8, 0], [4, 2, 0]]) {
        const p = e.at(o, d);
        expect(net.tarmacAt(p.x, p.z), `${e.id}: ${o} m across, ${d} m out`).toBeCloseTo(tarmac, 1);
      }
    }
  });

  it('share one printed face between every give-way sign', () => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    const [a, b] = [buildGiveWaySign(), buildGiveWaySign()].map((g) => g.children.find((m) => m.material.map).material);
    vi.unstubAllGlobals();
    expect(a).toBe(b);
  });

  it('have the same triangle and the same four longer dashes on the way up to it, in paint as thick', () => {
    let [same, all, white] = [0, 0, 0];
    for (let d = 1; d < 26; d += 0.1) {
      for (let o = -0.3; o < 1.9; o += 0.1) {
        const [w, e] = ends.map((x) => painted(x, o, d));
        all++;
        if (w || e) white++;
        if (w === e) same++;
      }
    }
    expect(white).toBeGreaterThan(250);
    expect((all - same) / white).toBeLessThan(0.12); // (the edges of the marks, by a centimetre or two)
    for (const e of ends) {
      const over = e.mesh.paint.flat().filter((p) => { return e.off(p) < 16; }).map((p) => p.y - topAt(e.mesh.tarmac, p.x, p.z));
      expect(Math.max(...over), e.id).toBeLessThan(0.013);
      expect(over.filter((y) => y > 0.005).length, `${e.id}: laid proud`).toBeGreaterThan(100);
      expect(over.filter((y) => Math.abs(y) < 0.0005).length, `${e.id}: with sides down to the road`).toBeGreaterThan(100);
      expect(over.filter((y) => y > 0.0005 && y < 0.005), `${e.id}: and none flat`).toEqual([]);
    }
  });

  it('come round into the main road\'s edge with none of their tarmac over it, no step and no grass between', () => {
    const wide = ends.map((e) => [0.1, 1, 2, 6].map((d) => { let o = 0; for (; o < 12; o += 0.05) { const p = e.at(o, d); if (topAt(e.mesh.tarmac, p.x, p.z) === null) break; } return o; }));
    for (const [i, w] of wide[0].entries()) expect(Math.abs(w - wide[1][i]), 'the corner on the way out').toBeLessThan(0.12);
    for (const e of ends) {
      for (const p of e.mesh.tarmac.flat()) if (e.off(p) < -0.02) expect(p.y, `${e.id}: over the main road's`).toBeLessThan(topAt(e.main, p.x, p.z));
      for (let o = -4.5; o <= 4.5; o += 0.2) {
        const [a, b, seam] = [e.at(o, 0.05), e.at(o, -0.05), e.at(o, 0)];
        expect(Math.abs(topAt(e.mesh.tarmac, a.x, a.z) - topAt(e.main, b.x, b.z)), `${e.id}: ${o.toFixed(1)} across`).toBeLessThan(0.02);
        expect(topAt(e.mesh.tarmac, seam.x, seam.z), `${e.id}: a gap ${o.toFixed(1)} across`).not.toBeNull();
      }
      let [on, grassy] = [0, 0];
      for (let o = -7; o <= 7; o += 0.1) {
        for (let d = 0; d <= 9; d += 0.1) {
          const p = e.at(o, d);
          if (topAt(e.mesh.tarmac, p.x, p.z) === null) continue;
          on++;
          if (Math.max(net.tarmacAt(p.x, p.z), S.tarmacAt(p.x, p.z)) < 0.4) grassy++;
        }
      }
      expect(on, e.id).toBeGreaterThan(3500);
      expect(grassy / on, `${e.id}: grass under its tarmac`).toBeLessThan(0.01);
    }
  });

  it('have the same GIVE WAY sign, on the left of who comes out and facing them', () => {
    const [w, e] = [places.giveWaySpot?.(S), junctionFittings(junctionSites(net, LAYOUT.junctions)).find((f) => f.kind === 'giveWay' && f.site === 'village')];
    expect(w).toBeTruthy();
    const stands = [w, e].map((p, i) => {
      const { out, at } = ends[i];
      const o = at(0, 0);
      return { back: (p.x - o.x) * out.x + (p.z - o.z) * out.z, left: (p.x - o.x) * -out.z + (p.z - o.z) * out.x, faces: Math.sin(p.yaw) * out.x + Math.cos(p.yaw) * out.z };
    });
    for (const s of stands) {
      expect(s.faces).toBeGreaterThan(0.99);
      expect(s.left).toBeCloseTo(4.4, 1);
      expect(s.back).toBeGreaterThan(3); // 7 m from each main road's middle, and the lane is the narrower
      expect(s.back).toBeLessThan(4.6);
    }
  });

  it('has its sign by the lane in sight from 40 m, clear of the footway, the lamps, the 20s and the garage\'s signs', () => {
    const sign = places.giveWaySpot(S);
    const [{ at }] = ends;
    const others = [...places.lampSpots(S), ...streetLimitSigns(S), ...S.corner.signs, S.v.garage.board];
    for (const o of others) expect(Math.hypot(o.x - sign.x, o.z - sign.z)).toBeGreaterThan(5);
    expect(S.corner.footwayAway(sign.x, sign.z)).toBeGreaterThan(3);
    expect(S.tarmacAt(sign.x, sign.z) + net.tarmacAt(sign.x, sign.z)).toBe(0);
    for (const d of [40, 30, 20, 12]) {
      const eye = at(1.1, d);
      for (const o of others) {
        const [dx, dz] = [sign.x - eye.x, sign.z - eye.z];
        const t = Math.max(0, Math.min(1, ((o.x - eye.x) * dx + (o.z - eye.z) * dz) / (dx * dx + dz * dz)));
        expect(Math.hypot(eye.x + dx * t - o.x, eye.z + dz * t - o.z), `from ${d} m`).toBeGreaterThan(0.45 * t + 0.375); // half its width there, and a 20's disc
      }
    }
  });
});
