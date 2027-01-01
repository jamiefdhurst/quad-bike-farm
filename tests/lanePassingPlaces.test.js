import { describe, it, expect, beforeAll, vi } from 'vitest';
import * as THREE from 'three';
import { LAYOUT } from '../src/world/layout.ts';
import { roadNetwork } from '../src/world/roads.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { Track } from '../src/world/track.ts';
import { buildRoadMesh } from '../src/world/roadMesh.ts';
import { LANE_KINDS } from '../src/world/traffic.ts';
import { BACK_LANE_TRAFFIC, placeOnLane } from '../src/world/backLaneTraffic.ts';
import { REAL_SIZES } from '../src/vehicle/detail/realSizes.ts';
import { fakeCanvas } from './helpers/vehicleModels.js';

// The tarmac of Back Lane's passing places as it is drawn on the live layout (#1744): tapered at its ends, in the road's own texture, and under what waits on it.

const net = roadNetwork(LAYOUT);
const road = net.road('backLane');
const heights = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints));
const points = net.pointsAlong('backLane', { step: 1 });

/** How far along the road (x, z) is, and how far out on `side`, by the sample's own way near `about` m along. */
function onRoad(x, z, side, about) {
  let best = null;
  for (let i = Math.max(0, Math.floor(about) - 30); i < Math.min(points.length - 1, about + 30); i++) {
    const [a, b] = [points[i], points[i + 1]];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const [ux, uz] = [(b.x - a.x) / len, (b.z - a.z) / len];
    const t = Math.min(len, Math.max(0, (x - a.x) * ux + (z - a.z) * uz));
    const d = Math.hypot(x - a.x - ux * t, z - a.z - uz * t);
    if (!best || d < best.d) best = { d, s: a.s + ((b.s - a.s) * t) / len, off: side * ((x - a.x) * uz - (z - a.z) * ux) };
  }
  return best;
}

describe('the tarmac of a passing place (#1744)', () => {
  let bays = [];
  let grit;
  beforeAll(() => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    const scene = new THREE.Scene();
    const meshes = buildRoadMesh({ scene, road: { ...road, strip: null, markings: {} }, points, heights, texture: null });
    vi.unstubAllGlobals();
    grit = meshes.filter((m) => m.material.name === 'road grit');
    const tarmac = meshes.filter((m) => !grit.includes(m));
    bays = road.bays.map((b) => {
      const tris = [];
      const verts = [];
      for (const m of tarmac) {
        const p = m.geometry.getAttribute('position');
        const uv = m.geometry.getAttribute('uv');
        const near = (i) => Math.hypot(p.getX(i) - b.x, p.getZ(i) - b.z) < 20;
        const idx = m.geometry.index;
        for (let i = 0; i < idx.count; i += 3) {
          const t = [0, 1, 2].map((k) => idx.getX(i + k));
          if (t.every(near)) tris.push(t.map((k) => [p.getX(k), p.getZ(k), p.getY(k)]));
        }
        for (let i = 0; i < p.count; i++) if (near(i)) verts.push({ ...onRoad(p.getX(i), p.getZ(i), b.side, b.s), u: uv.getX(i), v: uv.getY(i) });
      }
      return { b, tris, verts };
    });
  });

  /** The height of the highest tarmac over (x, z), or null. */
  const over = (tris, x, z) => {
    let top = null;
    for (const [a, b, c] of tris) {
      const d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
      if (Math.abs(d) < 1e-9) continue;
      const u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (z - c[1])) / d;
      const v = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (z - c[1])) / d;
      if (u < -1e-4 || v < -1e-4 || u + v > 1 + 1e-4) continue;
      const y = u * a[2] + v * b[2] + (1 - u - v) * c[2];
      if (top === null || y > top) top = y;
    }
    return top;
  };
  /** How far out the tarmac runs unbroken on the bay's side at `s` m along. */
  const reach = ({ b, tris }, s) => {
    const p = net.pointAt('backLane', s);
    let out = road.halfWidth - 0.4;
    while (out < 6 && over(tris, p.x + p.tz * b.side * out, p.z - p.tx * b.side * out) !== null) out += 0.02;
    return out - 0.02;
  };

  it('is the road\'s width at its two ends and its full width only in the middle, with no step anywhere along it', () => {
    for (const bay of bays) {
      const { b } = bay;
      const half = b.length / 2;
      const at = `the bay at ${b.s} m`;
      for (const end of [-1, 1]) expect(reach(bay, b.s + end * (half - 0.001)), `${at}, its end`).toBeLessThan(road.halfWidth + 0.06);
      for (const d of [-1.5, 0, 1.5]) expect(reach(bay, b.s + d), `${at}, its middle`).toBeGreaterThan(road.halfWidth + b.bay - 0.06);
      for (const end of [-1, 1]) expect(reach(bay, b.s + end * (half - 1)), `${at}, a metre in`).toBeLessThan(road.halfWidth + b.bay * 0.4);
      let last = null;
      for (let d = -half - 1; d <= half + 1; d += 0.25) {
        const out = reach(bay, b.s + d);
        if (last !== null) expect(Math.abs(out - last), `${at}, ${d} m from its middle`).toBeLessThan(0.28);
        last = out;
      }
    }
  });

  it('has the grit along all the outer edges in one mesh', () => {
    expect(grit.length).toBe(1);
  });

  it('shows the road\'s own texture at the same place along its inner edge, and its crumbled edge only along its outer side', () => {
    for (const { b, verts } of bays) {
      const mine = verts.filter((v) => Math.abs(v.s - b.s) < b.length / 2 - 0.1 && v.off > road.halfWidth / 2 + 0.05 && v.off < road.halfWidth - 0.05); // the road's own points are at half way and the edge
      expect(mine.length, `the bay at ${b.s} m`).toBeGreaterThan(8);
      const inner = Math.min(...mine.map((v) => v.off));
      for (const v of mine.filter((q) => q.off < inner + 0.02)) {
        expect(v.u, `${v.s.toFixed(1)} m`).toBeCloseTo((road.halfWidth - b.side * v.off) / (2 * road.halfWidth), 2);
        expect(v.v).toBeCloseTo(v.s / 4, 2);
      }
      const outside = verts.filter((v) => Math.abs(v.s - b.s) < b.length / 2 - 3 && v.off > road.halfWidth + 0.02 && v.off < road.halfWidth + b.bay - 0.3);
      expect(outside.length).toBeGreaterThan(4);
      for (const v of outside) expect(Math.min(v.u, 1 - v.u), `${v.off.toFixed(2)} m out`).toBeGreaterThan(0.07); // `crumble`
    }
  });

  it('lies on the road\'s own surface where it laps over it, a few millimetres up, so neither shows through the other', () => {
    for (const { b, tris } of bays) {
      for (let d = -b.length / 2 + 0.1; d < b.length / 2; d += 0.37) {
        const p = net.pointAt('backLane', b.s + d);
        for (const off of [road.halfWidth - 0.25, road.halfWidth - 0.1]) {
          const ys = [];
          for (const t of tris) {
            const y = over([t], p.x + p.tz * b.side * off, p.z - p.tx * b.side * off);
            if (y !== null) ys.push(y);
          }
          expect(Math.max(...ys) - Math.min(...ys), `${(b.s + d).toFixed(1)} m`).toBeGreaterThan(0.002);
          expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(0.008);
        }
      }
    }
  });

  it('is under every wheel of each kind of vehicle that waits in it, where it stops, with room for another to go by', async () => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    const { TRACTOR_LAYOUT } = await import('../src/vehicle/tractorModel.ts');
    const { UTV_LAYOUT } = await import('../src/vehicle/utvModel.ts');
    const { TOR_LAYOUT, CRAG_LAYOUT } = await import('../src/vehicle/cabModel.ts');
    vi.unstubAllGlobals();
    const kinds = { van: [CRAG_LAYOUT, 'crag'], tor: [TOR_LAYOUT, 'tor'], tractor: [TRACTOR_LAYOUT, 'hartley'], utv: [UTV_LAYOUT, 'yak'] };
    expect(Object.keys(kinds).sort()).toEqual(Object.keys(LANE_KINDS).sort());
    // Each vehicle's half width as the game builds it: its real one's, by how its wheels stand to the real one's.
    const wide = Object.fromEntries(Object.entries(kinds).map(([k, [layout, real]]) => {
      const track = 2 * Math.max(...layout.wheels.map((w) => Math.abs(w.x)));
      return [k, (REAL_SIZES[real].width / REAL_SIZES[real].track) * track / 2];
    }));
    for (const bay of bays) {
      const { b } = bay;
      const dir = b.side;
      for (const [kind, [layout]] of Object.entries(kinds)) {
        for (const stop of [BACK_LANE_TRAFFIC.stopAt, 0]) {
          const at = placeOnLane(road, b.s - dir * stop, dir, BACK_LANE_TRAFFIC.pullIn);
          const [fx, fz] = [Math.sin(at.yaw), Math.cos(at.yaw)];
          for (const w of layout.wheels) {
            const out = w.x + Math.sign(w.x) * 0.12; // its tyre's outer wall
            const [x, z] = [at.x + fz * out + fx * w.z, at.z - fx * out + fz * w.z];
            expect(over(bay.tris, x, z), `the ${kind} in the bay at ${b.s} m, its ${w.name}`).not.toBeNull();
          }
          for (const other of Object.keys(kinds)) {
            const by = placeOnLane(road, b.s - dir * stop, -dir);
            expect(Math.hypot(by.x - at.x, by.z - at.z), `the ${other} past the ${kind}`).toBeGreaterThan(wide[kind] + wide[other] + 0.1);
          }
        }
      }
    }
  });
});
