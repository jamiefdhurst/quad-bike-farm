import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { headlessContext } from './helpers/worldModels.js';
import { coplanarOverlaps } from './helpers/coplanar.js';
import { LAYOUT } from '../src/world/layout.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { Track } from '../src/world/track.ts';
import { villageShape, frontDoorX, laneGardenBox } from '../src/world/village.ts';
import { frontGardenPosts, laneHouseSolids } from '../src/world/villagePlaces.ts';
import { laneGarden, gardenGround, diverterEnds, BUTT_SHOULDER } from '../src/world/laneGardens.ts';

// The gardens of the three houses on the lane (#1516): what is in each, room round it, and that it all stands on the ground.

const S = villageShape(LAYOUT);
const gardens = S.laneBuildings.map((b) => ({ b, g: laneGarden(b, S.gardenDepth(b)) })).filter((o) => o.g);
const boxOf = (t, by = 0) => ({ minX: t.x - t.hx - by, maxX: t.x + t.hx + by, minZ: t.z - t.hz - by, maxZ: t.z + t.hz + by });
const meet = (p, q) => p.minX < q.maxX && p.maxX > q.minX && p.minZ < q.maxZ && p.maxZ > q.minZ;

describe('what is in the lane houses\' gardens (#1516)', () => {
  it('is in the three houses\' and no other: two bins each, a birch and an apple in all, and furniture that differs', () => {
    expect(gardens.map(({ b }) => b.id)).toEqual(['l1', 'l2', 'l3']);
    const kinds = gardens.map(({ g }) => g.things.map((t) => t.kind));
    for (const k of kinds) expect(k.filter((t) => t === 'wheelie bin')).toHaveLength(2);
    expect(kinds.map((k) => k.filter((t) => t !== 'wheelie bin'))).toEqual([
      ['shed', 'water butt', 'birch'], ['bench', 'washing line post', 'washing line post', 'apple tree'], ['table', 'chair', 'chair', 'chair', 'chair'],
    ]);
    expect(new Set(gardens.map(({ g }) => g.style.lids.join())).size).toBe(3);
  });

  it('stands clear of the house, the hedges, the gate, the path and everything else there', () => {
    const wrong = [];
    for (const { b, g } of gardens) {
      const posts = frontGardenPosts(b);
      for (const t of g.things) {
        const { minX, maxX, minZ, maxZ } = boxOf(t);
        if (minX < g.inner.minX || maxX > g.inner.maxX || minZ < g.inner.minZ || maxZ > g.inner.maxZ) wrong.push(`${b.id}: ${t.kind} in the hedge`);
        if (meet(boxOf(t), g.house) || meet(boxOf(t, 0.3), g.path)) wrong.push(`${b.id}: ${t.kind} in the house or the path`);
        for (const p of posts.gate) if (Math.hypot(p.x - t.x, p.z - t.z) < 2) wrong.push(`${b.id}: ${t.kind} by the gate`);
        for (const o of g.things) if (o !== t && meet(boxOf(t), boxOf(o))) wrong.push(`${b.id}: ${t.kind} in a ${o.kind}`);
        // A tree's own spread clear of the wall, its windows and the hedges, bar what hangs over the grass.
        if (t.tree && (g.house.minZ - t.z < 2.5 || t.z - g.inner.minZ < 1.5)) wrong.push(`${b.id}: ${t.kind} too near a wall`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it('stands its bins, table, chairs and bench on flags, and the rest on grass', () => {
    const on = Object.fromEntries(gardens.flatMap(({ g }) => g.things.map((t) => [t.kind, gardenGround(g, t.x, t.z)])));
    expect(on).toEqual({ 'wheelie bin': 'flags', shed: 'lawn', 'water butt': 'lawn', birch: 'lawn', bench: 'flags', 'washing line post': 'lawn', 'apple tree': 'lawn', table: 'flags', chair: 'flags' });
  });

  it('runs the water butt\'s pipe from inside its shoulder to the downpipe, and gives the small farm\'s barn no garden', () => {
    const { b, g } = gardens[0];
    const butt = g.things.find((t) => t.kind === 'water butt');
    const { from, to } = diverterEnds(butt, g.house);
    expect(Math.hypot(from[0] - butt.x, from[1] - butt.z)).toBeLessThan(BUTT_SHOULDER);
    expect(Math.hypot(to[0] - (b.halfX - 0.2), to[1] - (-b.halfZ - 0.1))).toBeLessThan(0.035); // the downpipe's radius
    for (const o of S.laneBuildings.filter((q) => q.kind !== 'cottage')) expect(laneGardenBox(o, 6), o.id).toBeNull();
  });

  it('keeps what an old save left clear of the barn by its own walls, and of no hedge the barn hasn\'t got', () => {
    const { minX, maxX, minZ, maxZ } = S.laneBuildings.find((q) => q.kind === 'barn').outer;
    const near = laneHouseSolids(S).filter((r) => meet(r, { minX: minX - 6, maxX: maxX + 6, minZ: minZ - 6, maxZ: maxZ + 6 }));
    expect(near.map((r) => [r.minX, r.maxX, r.minZ, r.maxZ])).toEqual([[minX, maxX, minZ, maxZ]]);
  });

  it('leaves you a way from the gate to the door, and on round to the back and everything in it', () => {
    for (const { b, g } of gardens) {
      const step = 0.1;
      const key = (i, k) => `${i},${k}`;
      const free = (x, z) => x > g.inner.minX && x < g.inner.maxX && z > g.inner.minZ && z < g.inner.maxZ
        && !meet({ minX: x - 0.3, maxX: x + 0.3, minZ: z - 0.3, maxZ: z + 0.3 }, g.house) && !g.things.some((t) => meet({ minX: x - 0.3, maxX: x + 0.3, minZ: z - 0.3, maxZ: z + 0.3 }, boxOf(t)));
      const from = [Math.round(frontDoorX(b) / step), Math.round((g.inner.maxZ - 0.4) / step)];
      const seen = new Set([key(...from)]);
      const queue = [from];
      while (queue.length) {
        const [i, k] = queue.pop();
        for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const [p, q] = [i + di, k + dk];
          if (seen.has(key(p, q)) || !free(p * step, q * step)) continue;
          seen.add(key(p, q));
          queue.push([p, q]);
        }
      }
      const reached = [...seen].map((s) => s.split(',').map((v) => v * step));
      for (const t of g.things) expect(reached.some(([x, z]) => Math.abs(x - t.x) < t.hx + 0.55 && Math.abs(z - t.z) < t.hz + 0.55), `${b.id}'s ${t.kind}`).toBe(true);
    }
  });
});

describe('the gardens as they are drawn (#1516)', () => {
  let scene;
  let solids;
  const heights = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints));
  beforeAll(async () => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    const { buildVillage } = await import('../src/world/villageProps.ts');
    scene = new THREE.Scene();
    solids = [];
    buildVillage({ ...headlessContext(), scene, layout: LAYOUT, heights, fixedBox: (x, y, z, hx, hy, hz) => { solids.push({ x, y, z, hx, hy, hz }); } });
    scene.updateMatrixWorld(true);
  });
  afterAll(() => vi.unstubAllGlobals());
  const named = (name) => { const out = []; scene.traverse((o) => { if (o.name === name) out.push(o); }); return out; };
  const triangles = (o) => { let n = 0; o.traverse((m) => { if (m.isMesh) n += (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3; }); return n; };

  it('lays every lawn and flag a little over the ground and never under it', () => {
    const grounds = named('lane-garden-ground');
    expect(grounds).toHaveLength(3);
    const v = new THREE.Vector3();
    for (const g of grounds) {
      expect(g.children.every((m) => !m.castShadow)).toBe(true);
      const lawn = g.children[0];
      const { position: p, normal: n } = lawn.geometry.attributes;
      let up = 0;
      for (let i = 0; i < p.count; i++) {
        if (n.getY(i) < 0.5) continue; // (its cut edges)
        v.fromBufferAttribute(p, i).applyMatrix4(lawn.matrixWorld);
        const over = v.y - heights.heightAt(v.x, v.z);
        expect(over).toBeGreaterThan(-0.03);
        expect(over).toBeLessThan(0.15); // the drawn ground is up to 6 cm off the curve it is made from
        up++;
      }
      expect(up).toBeGreaterThan(300);
    }
  });

  it('are 35,000 triangles at most for all three', () => {
    const all = [...named('lane-garden-ground'), ...named('lane-garden-things')];
    expect(all).toHaveLength(6);
    expect(all.reduce((n, o) => n + triangles(o), 0)).toBeLessThan(35000);
  });

  it('keep you out of each thing: a solid where it stands, down to the ground', () => {
    for (const { b, g } of gardens) {
      const [c, s] = [Math.cos(b.yaw), Math.sin(b.yaw)];
      for (const t of g.things) {
        const [x, z] = [b.x + t.x * c + t.z * s , b.z - t.x * s + t.z * c];
        const at = solids.find((q) => Math.abs(q.x - x) < 0.02 && Math.abs(q.z - z) < 0.02);
        expect(at, `${b.id}'s ${t.kind}`).toBeTruthy();
        expect(at.y - at.hy).toBeLessThan(heights.heightAt(at.x, at.z) + 0.02);
      }
    }
  });

  it('share no plane with each other', () => {
    for (const name of ['lane-garden-ground', 'lane-garden-things']) for (const g of named(name)) expect(coplanarOverlaps(g, { textured: true, skip: (o) => o === g.children[1] && name === 'lane-garden-things' }).slice(0, 3)).toEqual([]); // (leaves cross each other)
  });
});
