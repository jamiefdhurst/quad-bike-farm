// The brook's wet edge by the lane's bridge (#1535). The water is a level strip and the ground beside it 1 m triangles, so where the bank is steep the two met in a
// saw's edge. A strip of wet mud is laid over the join on either side: it follows the drawn triangles up the bank, fading into them, and goes under
// the water along one smooth line, just inside the furthest tooth. The ground itself is as it was. The heights are pure; `buildBrookEdge` draws them.

import * as THREE from 'three';
import { GroundGrid } from './groundTiles.ts';
import { wetEarthMaterial } from './kits/ground.ts';
import type { Brook } from './brook.ts';

/** Metres: from how far out from the lane's middle to how far, a step along, how much smoother than the teeth its line is, how far up the bank it fades out,
 * and how near the bridge its teeth are looked for: nearer, the ground comes up under the lane. */
export const BROOK_EDGE = { from: 4.1, to: 21, step: 0.5, smooth: 1.1, up: 0.8, clear: 5 } as const;
/** Its cross-section: metres out from its line, metres over the drawn ground, or under the water for the first, and how much shows. */
const ACROSS = [[-0.22, -0.07, 1], [0, 0.012, 1], [0.2, 0.025, 1], [0.45, 0.025, 0.7], [BROOK_EDGE.up, 0.02, 0]] as const;

/** One bank's strip, a run of cross-sections of [x, y, z, how much shows] from the water up. */
export type EdgeRun = number[][][];

/** The strips either side of the lane's middle `laneX`, both banks: four runs. */
export function brookEdgeRuns(brook: Brook, heightAt: (x: number, z: number) => number, laneX: number): EdgeRun[] {
  const E = BROOK_EDGE;
  const runs: EdgeRun[] = [];
  for (const s of [-1, 1]) {
    const [x0, x1] = [Math.min(laneX + s * E.from, laneX + s * E.to), Math.max(laneX + s * E.from, laneX + s * E.to)];
    const mid = Math.round(brook.zAt((x0 + x1) / 2));
    const grid = new GroundGrid({ minX: Math.floor(x0) - 3, maxX: Math.ceil(x1) + 3, minZ: mid - 14, maxZ: mid + 14 }, heightAt); // the triangles as terrain.ts draws them
    for (const side of [-1, 1]) {
      /** Where the drawn ground first stands out of the water. */
      const tooth = (at: number): number => {
        const x = s < 0 ? Math.min(at, laneX - E.clear) : Math.max(at, laneX + E.clear);
        const [z, level] = [brook.zAt(x), brook.levelAt(x)];
        let r = 0;
        while (r < 4 && grid.surfaceAt(x, z + side * r) < level) r += 0.04;
        return r;
      };
      const line = (x: number): number => {
        const near = Array.from({ length: 9 }, (_, i) => tooth(x + ((i - 4) / 4) * E.smooth));
        return Math.min(...near.slice(2, 7)) * 0.6 + (near.reduce((a, b) => a + b, 0) / near.length) * 0.4 - 0.06;
      };
      const run: EdgeRun = [];
      const n = Math.round((x1 - x0) / E.step);
      for (let i = 0; i <= n; i++) {
        const x = x0 + ((x1 - x0) * i) / n;
        const [z, level, at] = [brook.zAt(x), brook.levelAt(x), line(x)];
        const end = Math.min(1, Math.min(i, n - i) / 3); // away to nothing at both ends
        run.push(ACROSS.map(([out, over, shows], k) => {
          const zz = z + side * (at + out);
          // Over the highest of the ground close by: between two of its points the strip runs straight, and the triangles don't.
          const near = Math.max(...[-0.25, 0, 0.25].flatMap((dx) => [-0.13, 0, 0.13].map((dz) => grid.surfaceAt(x + dx, zz + dz))));
          const y = k ? Math.max(level, near) + over : level + over;
          return [x, y, zz, shows * end];
        }));
      }
      runs.push(run);
    }
  }
  return runs;
}

/** The strips as one mesh. */
export function buildBrookEdge(brook: Brook, heightAt: (x: number, z: number) => number, laneX: number): THREE.Mesh {
  const [position, uv, colour, index]: number[][] = [[], [], [], []];
  for (const run of brookEdgeRuns(brook, heightAt, laneX)) {
    const first = position.length / 3;
    const wide = ACROSS.length;
    const turned = (run[0]?.[1]?.[2] ?? 0) > (run[0]?.[0]?.[2] ?? 0); // up the south bank or the north, so its faces look up on both
    run.forEach((section, i) => section.forEach(([x = NaN, y = NaN, z = NaN, shows = NaN], k) => {
      position.push(x, y, z);
      uv.push(x, z);
      const dry = 0.6 + 0.1 * k; // darkest at the water
      colour.push(dry, dry, dry, shows);
      if (!i || !k) return;
      const [a, b, c, d] = [first + (i - 1) * wide + k - 1, first + (i - 1) * wide + k, first + i * wide + k - 1, first + i * wide + k];
      index.push(...(turned ? [a, b, c, c, b, d] : [a, c, b, b, c, d]));
    }));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colour, 4));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, wetEarthMaterial());
  mesh.receiveShadow = true;
  mesh.renderOrder = -1; // before the water, which it hides where it stands over it
  mesh.name = 'brookWetEdge';
  return mesh;
}
