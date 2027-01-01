// The gravel of the river's bars (#1678): pebbles laid over the ground's own paint as a detail layer, as the Old Pit's heaps are (#1595), since the paint is only
// about ten dots to the metre. The ground says how damp and pale the bar is (groundTexture.ts) and keeps its light, wet, frost and snow; this brings the stones up
// sharp. The bigger cobbles and the grass on the bars are placed by riverPlaces.ts and stood by riverProps.ts.

import * as THREE from 'three';
import { tiled } from './groundDetail.ts';
import { detailLayerMaterial, DETAIL_SNOW } from './kits/detailLayer.ts';
import { stoneTexture, PEBBLE_TILE } from './kits/stone.ts';
import { WATER_ORDER } from './kits/water.ts';
import { siltAt } from './riverPlaces.ts';
import { streamFor } from './propStreams.ts';
import type { Brook } from './brook.ts';

/** How much of the river's pebbles the snow has covered, 0 to 1: a little of it covers stones a few centimetres through, sooner than it does a track's hardcore. */
export const pebblesUnder = (): number => Math.min(1, DETAIL_SNOW.value * 3);

/** m of river to one mesh, so only the bars in view are drawn; and m the layer lies over the ground it follows triangle for triangle. */
export const BAR_STRETCH = 40;
const LIFT = 0.012;
/** How many tiles of the texture `uv.x` 0 to 1 spans: the layer's own fading sides are at 0 and 1, and a bar laid flat from above keeps well clear of both. */
const SPAN = 2000;

/** How much of the pebbles shows at (x, z): on a bar, less where silt has settled in its hollows. */
export const pebblesAt = (brook: Pick<Brook, 'barAt'>, x: number, z: number): number => {
  const k = Math.max(0, Math.min(1, (brook.barAt(x, z) - 0.05) / 0.5));
  return k * k * (3 - 2 * k) * (1 - 0.85 * siltAt(x, z));
};

/** The bars' pebbles, a mesh for each stretch of the river with any: the drawn ground's own 1 m triangles wherever there is a bar. */
export function buildRiverBars(brook: Brook, heightAt: (x: number, z: number) => number): THREE.Mesh[] {
  const river = brook.river;
  if (!river || !brook.banks) return [];
  const map = stoneTexture(streamFor('riverPebbles'), 'pebble');
  const material = detailLayerMaterial(map, { name: 'riverPebbles', near: 28, far: 65, repeat: SPAN });
  Object.defineProperty(material.uniforms.uSnow = { value: 0 }, 'value', { get: () => pebblesUnder() * 1.1, enumerable: true });
  const out: THREE.Mesh[] = [];
  const to = Math.min(brook.maxX, river.toX + river.rampOut);
  for (let from = Math.ceil(brook.minX); from < to; from += BAR_STRETCH) {
    const pos: number[] = [];
    const uv: number[] = [];
    const fade: number[] = [];
    const index: number[] = [];
    const seen = new Map<string, number>();
    const put = (x: number, z: number): number => {
      const key = `${x},${z}`;
      const had = seen.get(key);
      if (had !== undefined) return had;
      const i = pos.length / 3;
      seen.set(key, i);
      pos.push(x, heightAt(x, z) + LIFT, z);
      uv.push(0.5 + x / PEBBLE_TILE / SPAN, z / PEBBLE_TILE);
      fade.push(pebblesAt(brook, x, z));
      return i;
    };
    for (let x = from; x < Math.min(to, from + BAR_STRETCH); x++) {
      const zc = Math.round(brook.zAt(x));
      for (let z = zc - 16; z < zc + 16; z++) {
        if (![[x, z], [x, z + 1], [x + 1, z], [x + 1, z + 1]].some(([px = 0, pz = 0]) => pebblesAt(brook, px, pz) > 0.02)) continue;
        const [a, b, c, d] = [put(x, z), put(x, z + 1), put(x + 1, z), put(x + 1, z + 1)];
        index.push(a, b, c, c, b, d); // as the ground's finest tiles are split (groundTiles.ts `tileIndices`)
      }
    }
    if (!index.length) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('fade', new THREE.Float32BufferAttribute(fade, 1));
    geo.setAttribute('mark', new THREE.Float32BufferAttribute(Array.from({ length: (pos.length / 3) * 4 }, () => 1), 4));
    geo.setIndex(index);
    const mesh = new THREE.Mesh(geo, material);
    mesh.name = 'riverBar';
    mesh.renderOrder = WATER_ORDER.bars; // under the water, which lies over the foot of every bar
    out.push(tiled(mesh));
  }
  return out;
}
