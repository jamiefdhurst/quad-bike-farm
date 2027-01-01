// The Old Pit's heaps close to (#1595). They are painted into the ground (`paintQuarry` in groundTexture.ts) at about ten pixels a metre, so from two metres off
// they were a grey blur. Here the detail layer's kit lays gravel, sand and turf over that paint, scaling it, so the heaps keep their colours, their light, their wet
// and their frost: the stones and grit, the crust, the edges of the grassed patches (`heapPatches`, where the tufts stand) and the tide line at the foot are all
// drawn a pixel at a time. One mesh for every heap, cut on the ground's own triangles so it lies flat on them, and one of loose stones at their feet. Nothing
// here is solid, and nothing it draws comes from a stream that deals anything.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { BuildContext } from './buildContext.ts';
import type { Quarry } from './quarry.ts';
import type { Heap } from './plantSite.ts';
import { heapPatches } from './pitGrowth.ts';
import { groundPatch, tiled } from './groundDetail.ts';
import { heapLayerMaterial, HEAP_PATCHES, HEAP_SPILL } from './kits/detailLayer.ts';
import { heapGravel, heapSand, heapTurf } from './kits/heapStone.ts';
import { chippingGeometry } from './kits/nature.ts';
import { paletteMaterial } from './kits/palette.ts';
import { drawnGround } from './pitLitter.ts';
import { streamFor } from './propStreams.ts';

/** How far over the drawn ground the layer lies (m): it lies on the ground's own triangles, so this only has to beat rounding. */
export const HEAP_LIFT = 0.012;
/** Loose stones at each heap's foot, and how many sides the layer's outline has. */
export const HEAP_STONES = 16;
const SIDES = 20;

/** The heaps there are to see: one the climb's way is laid over isn't (#1591). `hi` is its number in the pit's own list, which its patches are dealt by. */
export function heapsToSee(quarry: Pick<Quarry, 'pit' | 'heapBuried'>): Array<{ heap: Heap, hi: number }> {
  return quarry.pit.heaps.map((heap, hi) => ({ heap, hi })).filter(({ heap }) => !quarry.heapBuried(heap.x, heap.z));
}

/** The layer over every heap, as one geometry (`heapLayerMaterial` says what its `heap` and `cover` are), on the ground `heightAt` as it is drawn. */
export function heapLayerGeometry(quarry: Pick<Quarry, 'pit' | 'heapBuried'>, heightAt: (x: number, z: number) => number): THREE.BufferGeometry {
  const pos: number[] = [];
  const local: number[] = [];
  const cover: number[] = [];
  const index: number[] = [];
  for (const [slot, { heap }] of heapsToSee(quarry).entries()) {
    const reach = heap.r + HEAP_SPILL;
    const outline = Array.from({ length: SIDES }, (_, i) => ({ x: heap.x + Math.cos((i / SIDES) * Math.PI * 2) * reach, z: heap.z + Math.sin((i / SIDES) * Math.PI * 2) * reach }));
    const patch = groundPatch(outline, heightAt);
    const from = pos.length / 3;
    const stretch = Math.hypot(1, heap.h / heap.r); // a page is laid along the slope, not squashed down onto it
    for (const p of patch.points) {
      pos.push(p.x, p.y + HEAP_LIFT, p.z);
      local.push(p.x - heap.x, p.z - heap.z, heap.r, stretch);
      cover.push(heap.kind === 'sand' ? 1 : 0, slot, quarry.heapBuried(p.x, p.z) && Math.hypot(p.x - heap.x, p.z - heap.z) < heap.r * 0.9 ? 0 : 1);
    }
    for (const i of patch.index) index.push(from + i);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('heap', new THREE.Float32BufferAttribute(local, 4));
  g.setAttribute('cover', new THREE.Float32BufferAttribute(cover, 3));
  g.setIndex(index);
  g.computeBoundingSphere();
  return g;
}

/** Every heap's grassed patches for its layer, `HEAP_PATCHES` to a heap in the order the layer has them: each its middle from the heap's, and its radius. */
export function heapLayerPatches(quarry: Pick<Quarry, 'pit' | 'heapBuried'>): THREE.Vector3[] {
  return heapsToSee(quarry).flatMap(({ heap, hi }) => {
    const patches = heapPatches(heap, hi);
    return Array.from({ length: HEAP_PATCHES }, (_, i) => { const p = patches[i]; return p ? new THREE.Vector3(p.x - heap.x, p.z - heap.z, p.r) : new THREE.Vector3(); });
  });
}

/** The stones that have rolled to the foot of each heap: where each lies, its radius (m) and its turn, off the haul roads. */
export function heapFootChips(quarry: Pick<Quarry, 'pit' | 'heapBuried' | 'roadNear' | 'roadHalf' | 'waterAt'>, random: () => number): Array<{ x: number, z: number, size: number, yaw: number, flat: number, heap: number }> {
  const out: Array<{ x: number, z: number, size: number, yaw: number, flat: number, heap: number }> = [];
  for (const { heap, hi } of heapsToSee(quarry)) {
    for (let i = 0; i < HEAP_STONES; i++) {
      const a = ((i + random() * 1.6) / HEAP_STONES) * Math.PI * 2;
      const d = heap.r * 0.93 + random() ** 1.6 * 0.75;
      const [x, z] = [heap.x + Math.cos(a) * d, heap.z + Math.sin(a) * d];
      const s = { x, z, size: (heap.kind === 'sand' ? 0.01 : 0.016) + random() ** 2 * (heap.kind === 'sand' ? 0.014 : 0.026), yaw: random() * Math.PI * 2, flat: 0.55 + random() * 0.3, heap: hi };
      if (quarry.roadNear(x, z).d > quarry.roadHalf && quarry.waterAt(x, z) <= 0 && !quarry.heapBuried(x, z)) out.push(s);
    }
  }
  return out;
}

/** Builds the heaps' layer and the loose stones at their feet: two draw calls, near to only (`hardcoreDistance`, past where the layer has faded out). */
export function buildPitHeaps(c: Pick<BuildContext, 'heights' | 'drawDistance'>, quarry: Quarry): THREE.Group {
  const heightAt = (x: number, z: number): number => c.heights.heightAt(x, z);
  const group = new THREE.Group();
  group.name = 'pitHeaps';
  const pages = { gravel: heapGravel(streamFor('pitHeapGravel')), sand: heapSand(streamFor('pitHeapSand')), turf: heapTurf(streamFor('pitHeapTurf')) };
  const layer = new THREE.Mesh(heapLayerGeometry(quarry, heightAt), heapLayerMaterial(pages, heapLayerPatches(quarry)));
  layer.name = 'pitHeapLayer';
  layer.userData.keep = true; // it follows the ground: merging would only bake what it is
  group.add(tiled(layer));
  const stones = heapFootChips(quarry, streamFor('pitHeapStones')).map((s) => chippingGeometry().scale(s.size, s.size * s.flat, s.size * 0.8).rotateY(s.yaw).translate(s.x, drawnGround(heightAt, s.x, s.z) + s.size * s.flat * 0.15, s.z));
  if (stones.length) {
    const loose = new THREE.Mesh(mergeGeometries(stones), paletteMaterial('stone', { colour: 0xf2ead8 }));
    loose.name = 'pitHeapStones';
    loose.receiveShadow = true;
    group.add(tiled(loose));
  }
  c.drawDistance.add(group, 'hardcoreDistance');
  return group;
}
