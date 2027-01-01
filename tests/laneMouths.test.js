import { describe, it, expect, beforeAll, vi } from 'vitest';
import * as THREE from 'three';
import { LAYOUT } from '../src/world/layout.ts';
import { roadNetwork } from '../src/world/roads.ts';
import { buildRoadMesh, joiningGiveWays } from '../src/world/roadMesh.ts';
import { junctionMouths, bendBins, A_ROAD_PATCH } from '../src/world/aRoadFittings.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { Track } from '../src/world/track.ts';
import { allLaneSignSpots } from '../src/world/lanePlaces.ts';
import { fordBed } from '../src/world/laneSigns.ts';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { topsOf } from './helpers/roadTops.js';

// Back Lane's two ends on the lane past the farm (#1756): each a give-way junction as a British lane's is, its tarmac stopping at the lane's edge, its lines on
// top where they can be seen, and a give-way sign at the line with its warning about 100 yards back.

const net = roadNetwork(LAYOUT);
const back = net.road('backLane');
const lane = net.road('lane');
const heights = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints));

describe.each([['north', 'start'], ['south', 'end']])("Back Lane's %s end", (name, end) => {
  const at = end === 'start' ? back.samples[0] : back.samples[back.samples.length - 1];
  const leaves = end === 'start' ? -1 : 1; // the way of travel that comes out here
  const fromEnd = (s) => (end === 'start' ? s : back.length - s);
  const signs = allLaneSignSpots(back, heights.heightAt);
  let laneTop;
  let backTop;
  let paint;
  beforeAll(() => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    const lay = (road, extra) => buildRoadMesh({ scene: new THREE.Scene(), road, points: net.pointsAlong(road.id, { step: 1 }), heights, texture: new THREE.Texture(), ...extra });
    const main = lay(lane, { joining: joiningGiveWays(net, 'lane'), mouths: junctionMouths(net, lane).map((m) => ({ ...m, reach: A_ROAD_PATCH })) });
    const own = lay({ ...back, strip: null, gap: fordBed(back) });
    laneTop = topsOf(main[0].geometry, at);
    backTop = topsOf(own[0].geometry, at);
    paint = own.filter((m) => m.material.color?.getHex() === 0xcfcfc4);
  });
  /** Every mark's top, as points: the corners and a grid over each triangle that faces up. */
  const overMarks = (each) => {
    let n = 0;
    for (const m of paint) {
      const g = m.geometry;
      const p = g.getAttribute('position');
      const index = g.index ? [...g.index.array] : Array.from({ length: p.count }, (_, i) => i);
      for (let i = 0; i < index.length; i += 3) {
        const t = [index[i], index[i + 1], index[i + 2]].map((k) => new THREE.Vector3(p.getX(k), p.getY(k), p.getZ(k)));
        if (Math.hypot(t[0].x - at.x, t[0].z - at.z) > 25) continue;
        const up = new THREE.Vector3().crossVectors(t[1].clone().sub(t[0]), t[2].clone().sub(t[0])).normalize();
        if (Math.abs(up.y) < 0.7) continue;
        for (let a = 0; a <= 4; a++) {
          for (let b = 0; b <= 4 - a; b++) {
            const [u, v] = [a / 4, b / 4];
            each(t[0].clone().multiplyScalar(u).addScaledVector(t[1], v).addScaledVector(t[2], 1 - u - v));
            n++;
          }
        }
      }
    }
    return n;
  };

  it('has a give-way sign at the line, its warning 85 to 95 m back, both facing who comes out on their left, and no national limit sign', () => {
    const here = signs.filter((s) => fromEnd(s.s) < 130);
    expect(here.filter((s) => s.kind === 'nationalLimit')).toEqual([]);
    const giveWay = here.filter((s) => s.kind === 'giveWay');
    const ahead = here.filter((s) => s.kind === 'giveWayAhead');
    expect([giveWay.length, ahead.length], name).toEqual([1, 1]);
    for (const s of [...giveWay, ...ahead]) expect([s.facing, s.side]).toEqual([leaves, leaves]); // keeping left, a driver's left is the side of their way
    const line = lane.halfWidth + back.markings.giveWayAt;
    const out = (s) => net.placeOn('lane', s.x, s.z).d - line;
    expect(out(giveWay[0])).toBeGreaterThan(0);
    expect(out(giveWay[0])).toBeLessThan(12); // the Traffic Signs Manual's most, chapter 3
    expect(fromEnd(ahead[0].s) - line).toBeGreaterThan(85);
    expect(fromEnd(ahead[0].s) - line).toBeLessThan(95);
  });

  it("lays its give-way marks above every road drawn there, over the whole of each", () => {
    let worst = Infinity;
    const n = overMarks((q) => {
      for (const top of [laneTop(q.x, q.z), backTop(q.x, q.z)]) if (top !== null) worst = Math.min(worst, q.y - top);
    });
    expect(n).toBeGreaterThan(500);
    expect(worst).toBeGreaterThan(0.004);
  });

  it("puts the line at the lane's edge, right across its own width, and none of it on the lane", () => {
    const d = [];
    const across = [];
    overMarks((q) => {
      const p = net.placeOn('lane', q.x, q.z);
      d.push(p.d - lane.halfWidth);
      if (p.d - lane.halfWidth < 0.5) across.push(p.s);
    });
    expect(Math.min(...d)).toBeGreaterThan(0);
    expect(Math.min(...d)).toBeLessThan(0.3);
    expect(Math.max(...across) - Math.min(...across)).toBeGreaterThan(2 * back.halfWidth);
  });

  it("lays neither road's tarmac over the other's, and leaves no gap between the two", () => {
    let over = 0;
    let deep = 0;
    const gaps = [];
    for (let a = -9; a <= 9; a += 0.1) {
      const p = net.pointAt('lane', net.placeOn('lane', at.x, at.z).s + a);
      const side = Math.sign((signs[0] && (end === 'start' ? back.samples[12] : back.samples[back.samples.length - 13]).x - p.x) * p.tz);
      for (let d = -lane.halfWidth + 0.02; d < 4; d += 0.03) {
        const [x, z] = [p.x + p.tz * side * (lane.halfWidth + d), p.z - p.tx * side * (lane.halfWidth + d)];
        const [l, b] = [laneTop(x, z), backTop(x, z)];
        if (l !== null && b !== null) {
          if (b > l) over = Math.max(over, lane.halfWidth - net.placeOn('lane', x, z).d); // the lane's own edge is the upper of the two where the joint laps
          deep = Math.max(deep, Math.abs(net.placeOn('lane', x, z).d - lane.halfWidth));
        }
        if (Math.abs(a) < back.halfWidth && Math.abs(d) < 0.3 && l === null && b === null) gaps.push([a, d]);
      }
    }
    expect(deep, 'm from the edge that the two lap').toBeLessThan(0.25);
    expect(over, "m in over the lane that Back Lane's tarmac is on top").toBeLessThan(0.05);
    expect(gaps).toEqual([]);
  });
});

describe('the grit bin by the north mouth', () => {
  it('stands off both roads and both corners', () => {
    for (const b of bendBins(lane, LAYOUT.laneFittings.gritBins.map((p) => [p.x, p.z]))) {
      for (const [dx, dz] of [[0, 0], [0.5, 0.32], [-0.5, 0.32], [0.5, -0.32], [-0.5, -0.32]]) {
        const [x, z] = [b.x + dx * Math.cos(b.yaw) + dz * Math.sin(b.yaw), b.z - dx * Math.sin(b.yaw) + dz * Math.cos(b.yaw)];
        expect(net.tarmacAt(x, z), `${dx}, ${dz}`).toBeLessThan(0.02);
      }
    }
  });
});
