import { describe, it, expect, beforeAll, vi } from 'vitest';
import * as THREE from 'three';
import { LAYOUT } from '../src/world/layout.ts';
import { createQuarry, dealtLayout } from '../src/world/quarry.ts';
import { GroundGrid } from '../src/world/groundTiles.ts';
import { groundPatch } from '../src/world/groundDetail.ts';
import { heapLayerGeometry, heapLayerPatches, heapFootChips, heapsToSee, buildPitHeaps, HEAP_LIFT, HEAP_STONES } from '../src/world/pitHeaps.ts';
import { heapLayerMaterial, HEAP_PATCHES, HEAP_PAGE, HEAP_SPILL, TURF_PAGE, DETAIL_SNOW } from '../src/world/kits/detailLayer.ts';
import { heapPatches, sinkInSlope } from '../src/world/pitGrowth.ts';
import { streamFor } from '../src/world/propStreams.ts';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { buildOne, fields, heights } from './helpers/pitHillWood.js';

// The Old Pit's heaps close to (#1595): the layer that draws their stones covers each of them to its foot and lies on the ground as it is drawn, sharp enough
// to make a 5 mm stone out from 2 m, in two draw calls and 3,000 triangles for all of them.

/** The plain layout's pit and some dealt ones, among them the farm with the most ground under its heaps of the first 300 (45). */
const farms = [['the layout', LAYOUT], ...[3, 11, 17, 20, 45, 51].map((seed) => [`seed ${seed}`, dealtLayout(LAYOUT, seed)])].map(([name, layout]) => {
  const quarry = createQuarry(layout);
  return { name, quarry, heightAt: (x, z) => quarry.groundAt(x, z, 0, 0) };
});

/** The layer's triangles for one farm: each its three corners { x, y, z } and its heap's number. */
function triangles(geometry) {
  const [p, cover, index] = [geometry.getAttribute('position'), geometry.getAttribute('cover'), geometry.index.array];
  const at = (i) => ({ x: p.getX(i), y: p.getY(i), z: p.getZ(i) });
  return Array.from({ length: index.length / 3 }, (_, t) => ({ corners: [0, 1, 2].map((k) => at(index[t * 3 + k])), heap: cover.getY(index[t * 3]) }));
}
const inTriangle = ([a, b, c], x, z) => {
  const side = (p, q) => (q.x - p.x) * (z - p.z) - (q.z - p.z) * (x - p.x);
  const s = [side(a, b), side(b, c), side(c, a)];
  return s.every((v) => v >= -1e-4) || s.every((v) => v <= 1e-4);
};

describe("the Old Pit's heaps close to (#1595)", () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));

  it('covers every heap there is to see to its foot, and reaches no further than a hand past it', () => {
    for (const { name, quarry, heightAt } of farms) {
      const tris = triangles(heapLayerGeometry(quarry, heightAt));
      const seen = heapsToSee(quarry);
      expect(seen.length, name).toBeGreaterThan(0);
      expect([...new Set(tris.map((t) => t.heap))].sort(), name).toEqual(seen.map((_, slot) => slot));
      for (const [slot, { heap, hi }] of seen.entries()) {
        const mine = tris.filter((t) => t.heap === slot);
        for (let i = 0; i < 48; i++) {
          for (const d of [0.05, 0.4, 0.8, 0.999]) {
            const [x, z] = [heap.x + Math.cos(i * 0.131) * heap.r * d, heap.z + Math.sin(i * 0.131) * heap.r * d];
            expect(mine.filter((t) => inTriangle(t.corners, x, z)).length, `${name}, heap ${hi}, ${d} of the way out`).toBeGreaterThan(0);
          }
        }
        for (const { corners } of mine) for (const c of corners) expect(Math.hypot(c.x - heap.x, c.z - heap.z), `${name}, heap ${hi}`).toBeLessThanOrEqual(heap.r + HEAP_SPILL + 1e-3);
      }
    }
  });

  it('lies on the ground as it is drawn, every corner and every middle, and faces up', () => {
    for (const { name, quarry, heightAt } of farms) {
      const { x, z } = quarry.pit;
      const grid = new GroundGrid({ minX: Math.floor(x) - 70, maxX: Math.floor(x) + 70, minZ: Math.floor(z) - 70, maxZ: Math.floor(z) + 70 }, heightAt);
      for (const { corners: [a, b, c] } of triangles(heapLayerGeometry(quarry, heightAt))) {
        const mid = { x: (a.x + b.x + c.x) / 3, y: (a.y + b.y + c.y) / 3, z: (a.z + b.z + c.z) / 3 };
        for (const p of [a, b, c, mid]) expect(Math.abs(p.y - HEAP_LIFT - grid.surfaceAt(p.x, p.z)), name).toBeLessThan(0.002);
        expect((b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z), name).toBeGreaterThan(-1e-5);
      }
    }
  });

  it('draws a stone of 5 mm in two pixels, and all its pages in under 13 MB', () => {
    for (const { metres, pixels } of [HEAP_PAGE, TURF_PAGE]) expect(pixels / metres).toBeGreaterThanOrEqual(400);
    const sizes = [];
    vi.stubGlobal('document', { createElement: () => { const c = fakeCanvas(); sizes.push(c); return c; } });
    const group = buildPitHeaps({ heights: farms[0], drawDistance: { add: (o) => o } }, farms[0].quarry);
    const { map, sandMap, turfMap } = group.getObjectByName('pitHeapLayer').material.uniforms;
    expect([map, sandMap, turfMap].map((u) => u.value.image.width)).toEqual([HEAP_PAGE.pixels, HEAP_PAGE.pixels, TURF_PAGE.pixels]);
    const bytes = [map, sandMap, turfMap].reduce((t, u) => t + (u.value.image.width * u.value.image.height * 4 * 4) / 3, 0);
    expect(bytes / 2 ** 20).toBeLessThan(13);
  });

  it('is two draw calls and under 3,000 triangles on any farm, cut off where it has faded out', () => {
    for (const { name, quarry, heightAt } of farms) {
      const added = [];
      const group = buildPitHeaps({ heights: { heightAt }, drawDistance: { add: (o, by) => (added.push([o, by]), o) } }, quarry);
      expect(group.children.map((m) => m.name), name).toEqual(['pitHeapLayer', 'pitHeapStones']);
      const count = group.children.reduce((t, { geometry: g }) => t + (g.index ?? g.getAttribute('position')).count / 3, 0);
      expect(count, name).toBeLessThan(3000);
      expect(added, name).toEqual([[group, 'hardcoreDistance']]);
      expect(group.children.every((m) => m.userData.tile), name).toBe(true);
    }
  });

  it("has the grass where the paint and the tufts have it: every patch of every heap, in the layer's own order", () => {
    for (const { name, quarry } of farms) {
      const patches = heapLayerPatches(quarry);
      const seen = heapsToSee(quarry);
      expect(patches, name).toHaveLength(seen.length * HEAP_PATCHES);
      for (const [slot, { heap, hi }] of seen.entries()) {
        const mine = patches.slice(slot * HEAP_PATCHES, (slot + 1) * HEAP_PATCHES).filter((p) => p.z > 0);
        const dealt = heapPatches(heap, hi);
        expect(mine, `${name}, heap ${hi}`).toHaveLength(dealt.length); // none left out for want of a place
        mine.forEach((p, i) => expect(Math.hypot(p.x + heap.x - dealt[i].x, p.y + heap.z - dealt[i].z) + Math.abs(p.z - dealt[i].r)).toBeLessThan(1e-9));
      }
    }
  });

  it('leaves the ground as the snow has it, and has no light, fog or depth of its own', () => {
    const t = new THREE.Texture();
    const m = heapLayerMaterial({ gravel: t, sand: t, turf: t }, [new THREE.Vector3()]);
    expect(m.uniforms.uSnow).toBe(DETAIL_SNOW); // the cover world.ts sets
    expect(m.fragmentShader).toContain('(1.0 - smoothstep(0.02, 0.2, uSnow))'); // all gone by a fifth of full cover
    expect([m.depthWrite, m.fog, m.blendSrc, m.blendDst]).toEqual([false, false, THREE.DstColorFactor, THREE.SrcColorFactor]);
  });

  it('rolls loose stones to the foot of each heap, none on a haul road or in the pond, and the same ones each time', () => {
    for (const { name, quarry } of farms) {
      const stones = heapFootChips(quarry, streamFor('pitHeapStones'));
      expect(stones, name).toEqual(heapFootChips(quarry, streamFor('pitHeapStones')));
      expect(stones.length, name).toBeLessThanOrEqual(quarry.pit.heaps.length * HEAP_STONES);
      expect(stones.length, name).toBeGreaterThan(quarry.pit.heaps.length * HEAP_STONES * 0.5);
      for (const s of stones) {
        const h = quarry.pit.heaps[s.heap];
        const d = Math.hypot(s.x - h.x, s.z - h.z);
        expect(d > h.r * 0.92 && d < h.r + 0.8, name).toBe(true);
        expect(quarry.roadNear(s.x, s.z).d, name).toBeGreaterThan(quarry.roadHalf);
        expect(quarry.waterAt(s.x, s.z), name).toBeLessThanOrEqual(0);
      }
    }
  });

  it('cuts a patch of ground to its outline whichever way round it is given', () => {
    const square = [{ x: 0.5, z: 0.5 }, { x: 2.5, z: 0.5 }, { x: 2.5, z: 2.25 }, { x: 0.5, z: 2.25 }];
    for (const outline of [square, [...square].reverse()]) {
      const { points, index } = groundPatch(outline, (x, z) => x * 0.5 + z);
      let area = 0;
      for (let i = 0; i < index.length; i += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => points[index[i + k]]);
        area += ((b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z)) / 2;
      }
      expect(area).toBeCloseTo(3.5, 6);
      expect(points.every((p) => Math.abs(p.y - p.x * 0.5 - p.z) < 1e-9)).toBe(true);
    }
  });
});

describe("what grows on the heaps' sides (#1596)", () => {
  it('have their feet in the ground all the way round, however steep it is', () => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    const { scene } = buildOne('buildQuarry');
    const heaps = heapsToSee(fields.quarry).map((h) => h.heap);
    const at = new THREE.Vector3();
    const m = new THREE.Matrix4();
    const [hanging, leaning] = [[], []];
    scene.traverse((o) => {
      if (o.name !== '' || !['pit-grass', 'pit-birch'].includes(o.parent?.name) || !o.isInstancedMesh) return;
      const pos = o.geometry.getAttribute('position');
      const foot = Array.from({ length: pos.count }, (_, i) => i).filter((i) => pos.getY(i) < 1e-4);
      for (let k = 0; k < o.count; k++) {
        o.getMatrixAt(k, m);
        m.premultiply(o.matrixWorld);
        at.setFromMatrixPosition(m);
        if (!heaps.some((h) => Math.hypot(h.x - at.x, h.z - at.z) < h.r * 0.8)) continue;
        if (m.elements[5] / Math.hypot(m.elements[4], m.elements[5], m.elements[6]) < 0.98) leaning.push(k);
        for (const i of foot) {
          at.fromBufferAttribute(pos, i).applyMatrix4(m);
          const over = at.y - heights.heightAt(at.x, at.z);
          if (over > 0.03) hanging.push(`${at.x.toFixed(2)}, ${at.z.toFixed(2)}: ${over.toFixed(3)}`);
        }
      }
    });
    expect(leaning.length).toBeGreaterThan(20);
    expect(hanging).toEqual([]);
  });

  it('goes down just far enough for its downhill edge, upright as a nettle stands or leaning as grass does', () => {
    for (const steep of [0, 0.3, 0.6]) {
      for (const out of [0, 2 / 3, 1]) {
        const [r, tip] = [0.34, steep * out];
        const edge = { along: r * Math.cos(tip), y: -r * sinkInSlope(steep, out) - r * Math.sin(tip) };
        expect(edge.y).toBeCloseTo(-edge.along * Math.tan(steep), 6);
      }
    }
  });
});
