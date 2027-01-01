import { describe, it, expect, beforeAll, vi } from 'vitest';
import * as THREE from 'three';
import { LAYOUT } from '../src/world/layout.ts';
import { roadNetwork } from '../src/world/roads.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { Track } from '../src/world/track.ts';
import { buildRoadMesh } from '../src/world/roadMesh.ts';
import { fordBed, laneSlows } from '../src/world/laneSigns.ts';
import { laneSignSpots } from '../src/world/lanePlaces.ts';
import { buildBackLaneProps } from '../src/world/backLaneProps.ts';
import { coatable, materialKind } from '../src/world/snowCoat.ts';
import { streamFor } from '../src/world/propStreams.ts';
import { drawnGround } from '../src/world/pitLitter.ts';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { glbModel } from './helpers/hedgeModels.js';

// Back Lane's ford as it is built (#1650): the lane's tarmac stops where the ford's concrete bed starts, and the depth gauge stands in the stream. And SLOW
// on the road (#1652), which is laid on the same surface.

const net = roadNetwork(LAYOUT);
const road = net.road('backLane');
const heights = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints));
const bed = fordBed(road);
const points = net.pointsAlong('backLane', { step: 1 });
let named;
let tarmac;

beforeAll(() => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  tarmac = buildRoadMesh({ scene: new THREE.Scene(), road: { ...road, strip: { ...road.strip, texture: new THREE.Texture() }, gap: bed }, points, heights, texture: new THREE.Texture() });
  const scene = new THREE.Scene();
  const hedgeGeo = new THREE.BufferGeometry();
  hedgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(glbModel('hedge').verts.flat(), 3));
  const stand = { scene: new THREE.Mesh(hedgeGeo), scenes: [], animations: [] };
  const desc = { setTranslation: () => desc };
  buildBackLaneProps({
    scene, layout: LAYOUT, heights, random: streamFor('buildBackLaneProps'), streamFor, fixedBox: () => {}, anchors: [], later: [],
    physics: { createCollider: () => {} }, RAPIER: { ColliderDesc: { cylinder: () => desc } },
    drawDistance: { add: (o) => o }, scatter: { oaks: () => {}, bushes: () => {} }, models: new Proxy({}, { get: () => stand }),
  });
  scene.updateMatrixWorld(true);
  named = (name) => {
    const out = [];
    scene.traverse((o) => o.name === name && out.push(o));
    return out;
  };
});

/** How far along the road each corner of a mesh's triangles is, as [least, most] for each triangle on the road. */
function spans(meshes) {
  const out = [];
  for (const m of meshes) {
    const pos = m.geometry.getAttribute('position');
    const idx = m.geometry.index;
    const s = Array.from({ length: pos.count }, (_, i) => {
      const z = pos.getZ(i);
      if (Math.abs(z - road.ford.at[1]) > 30 || Math.abs(pos.getX(i) - road.ford.at[0]) > 8) return null;
      return net.nearest(pos.getX(i), z, 8)?.s ?? null;
    });
    for (let i = 0; i < idx.count; i += 3) {
      const t = [0, 1, 2].map((k) => s[idx.getX(i + k)]);
      if (t.every((v) => v !== null)) out.push([Math.min(...t), Math.max(...t)]);
    }
  }
  return out;
}

describe('where the lane meets the ford', () => {
  it('stops the tarmac, and the grass down its middle, at the concrete bed: neither lies over the other, and no gap is left between', () => {
    const road_ = spans(tarmac);
    const laid = spans(named('fordBed'));
    expect(road_.length).toBeGreaterThan(50);
    expect(laid.length).toBeGreaterThan(50);
    const [from, to] = [Math.min(...laid.map(([a]) => a)), Math.max(...laid.map(([, b]) => b))];
    for (const [a, b] of road_) expect(b < from + 0.05 || a > to - 0.05, `tarmac from ${a} to ${b} over the bed`).toBe(true);
    expect(Math.max(...road_.filter(([a]) => a < from).map(([, b]) => b))).toBeCloseTo(from, 1);
    expect(Math.min(...road_.filter(([, b]) => b > to).map(([a]) => a))).toBeCloseTo(to, 1);
  });

  it('has the two at one height where they meet, with no offset in the bed\'s material to settle which is drawn', () => {
    const [b] = named('fordBed');
    expect(b.material.polygonOffset).toBe(false);
    const pos = b.geometry.getAttribute('position');
    const edge = tarmac[0].geometry.getAttribute('position');
    let met = 0;
    for (let i = 0; i < edge.count; i++) {
      for (let k = 0; k < pos.count; k++) {
        if (Math.hypot(edge.getX(i) - pos.getX(k), edge.getZ(i) - pos.getZ(k)) > 1e-3) continue;
        met++;
        expect(Math.abs(edge.getY(i) - pos.getY(k))).toBeLessThan(1e-4);
      }
    }
    expect(met).toBeGreaterThanOrEqual(10); // the five points across the road, at both ends
  });

  it('has a row of dressed stone across each joint, no more than 1.5 cm proud of the road', () => {
    const [stone] = named('fordStone');
    const m = new THREE.Matrix4();
    const at = new THREE.Vector3();
    const rows = { [bed.from]: [], [bed.to]: [] };
    for (let i = 0; i < stone.count; i++) {
      stone.getMatrixAt(i, m);
      at.setFromMatrixPosition(m);
      const hit = net.nearest(at.x, at.z, 8);
      if (hit.d > road.halfWidth - 0.05) continue; // the kerb
      const end = Object.keys(rows).map(Number).find((e) => Math.abs(hit.s - e) < 0.2);
      expect(end, `a stone in the road at ${hit.s}`).toBeDefined();
      const top = at.y + 0.05 * new THREE.Vector3().setFromMatrixColumn(m, 1).normalize().y;
      const proud = top - heights.heightAt(at.x, at.z) - road.lift - road.camber * (1 - (hit.d / road.halfWidth) ** 2);
      expect(proud).toBeGreaterThan(0);
      expect(proud).toBeLessThan(0.015);
      rows[end].push(hit.d);
    }
    for (const r of Object.values(rows)) expect(r.length).toBeGreaterThan(20);
  });
});

describe('the kerb each side of the ford', () => {
  it('has each block\'s foot in the ground from end to end, and its last at each corner down at the ground', () => {
    const [stone] = named('fordStone');
    const m = new THREE.Matrix4();
    const at = new THREE.Vector3();
    const blocks = Array.from({ length: 36 }, (_, i) => {
      stone.getMatrixAt(i, m);
      const corner = (y) => [-0.5, 0.5].flatMap((x) => [-0.5, 0.5].map((z) => at.set(x, y, z).applyMatrix4(m).clone()));
      const over = (list) => list.map((p) => p.y - drawnGround(heights.heightAt, p.x, p.z));
      return { foot: Math.max(...over(corner(-0.5))), top: Math.max(...over(corner(0.5))) };
    });
    for (const [i, b] of blocks.entries()) expect(b.foot, `block ${i}'s foot`).toBeLessThan(0.02);
    for (const i of [0, 17, 18, 35]) expect(blocks[i].top, `block ${i}, the last`).toBeLessThan(0.1); // m over the ground as it is drawn, no more than the road's own lift
    for (const i of [8, 26]) expect(blocks[i].top, `block ${i}, in the water`).toBeGreaterThan(0.2);
  });
});

describe('the depth gauge', () => {
  it('stands in the stream at the road\'s edge, clear of the wheels, its foot under the water and its nought no higher than the road', () => {
    const [spot] = laneSignSpots(road, heights.heightAt).filter((s) => s.kind === 'gauge');
    const [gauge] = named('laneSign:gauge');
    expect([gauge.position.x, gauge.position.z]).toEqual([spot.x, spot.z]);
    expect(heights.hill.waterAt(spot.x, spot.z)).toBeGreaterThan(0.95);
    const hit = net.nearest(spot.x, spot.z, 8);
    expect(hit.d).toBeGreaterThan(road.halfWidth + 0.6);
    expect(hit.d).toBeLessThan(road.halfWidth + 1.2);
    const water = heights.heightAt(spot.x, heights.hill.streamZ(spot.x)) + heights.hill.waterDepthAt(spot.x);
    const foot = new THREE.Box3().setFromObject(gauge.getObjectByName('gaugeFoot'));
    expect(foot.max.y).toBeLessThan(water - 0.1); // all of its foot
    expect(foot.min.y).toBeLessThan(heights.heightAt(spot.x, spot.z) - 0.1); // and into the bed
    // Nought is at its origin: what the water stands at on it is what is over the road, to 3 cm.
    expect(water - gauge.position.y).toBeCloseTo(heights.hill.waterDepthAt(road.ford.at[0]), 1);
    expect(Math.abs(water - gauge.position.y - heights.hill.waterDepthAt(road.ford.at[0]))).toBeLessThan(0.03);
    expect(Math.abs(gauge.rotation.x) + Math.abs(gauge.rotation.z)).toBe(0); // upright
  });

  it('has its numbers each way along the road, for who is coming to the water', () => {
    const [gauge] = named('laneSign:gauge');
    const t = net.pointAt('backLane', net.nearest(...road.ford.at, 8).s);
    const faces = [];
    gauge.traverse((o) => [o.material].flat().some((m) => m?.map && m.roughness === 0.6) && faces.push(new THREE.Vector3(0, 0, 1).transformDirection(o.matrixWorld)));
    expect(faces.map((f) => Math.round(f.x * t.tx + f.z * t.tz)).sort()).toEqual([-1, 1]);
  });
});

describe('SLOW as it is laid', () => {
  it('lies on the road at each place, a hair over it, foot first to who reads it', () => {
    const marks = named('slowMark');
    const slows = laneSlows(road);
    expect(marks).toHaveLength(slows.length);
    marks.forEach((m, n) => {
      const pos = m.geometry.getAttribute('position');
      const uv = m.geometry.getAttribute('uv');
      const { s, facing } = slows[n];
      const t = net.pointAt('backLane', s);
      for (let i = 0; i < pos.count; i++) {
        const [x, z] = [pos.getX(i), pos.getZ(i)];
        const hit = net.nearest(x, z, 8);
        expect(hit.d).toBeLessThan(road.halfWidth);
        expect((hit.s - s) * facing).toBeCloseTo(uv.getY(i) * 2.8, 1); // its foot nearest, its top away
        const right = (-t.tz * facing) * (x - t.x) + (t.tx * facing) * (z - t.z); // m to the reader's right
        expect(right).toBeCloseTo((uv.getX(i) - 0.5) * 2.2, 1);
        const over = pos.getY(i) - heights.heightAt(x, z) - road.lift;
        const crown = road.camber * (1 - (hit.d / road.halfWidth) ** 2);
        expect(over - crown).toBeGreaterThan(0.005); // over the road, and under a tyre's mud, laid 1.2 cm up
        expect(over - crown).toBeLessThan(0.0115);
      }
      expect(m.geometry.getAttribute('normal').getY(0)).toBeGreaterThan(0.8); // face up
      expect(coatable({ kind: materialKind(m.material), transparent: m.material.transparent })).toBe(true); // and snow lies on it
    });
  });
});
