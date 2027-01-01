// A worn road's tone and repairs (#1758, roadWear.ts) put into its own mesh: the tone as vertex colours, and each repair's pieces cut to the road's own triangles
// and laid a few millimetres over them, so they follow its crown and slope exactly and cost no draw call.

import * as THREE from 'three';
import type { RoadSample } from './roads.ts';
import type { RoadWear, Shade } from './roadWear.ts';

/** How far over the road a repair lies (m): as a passing place's tarmac does, under the grass, the mud and every line of paint. */
export const REPAIR_UP = 0.004;
const CELL = 4; // m: the side of a square of the ground its triangles are kept by

/** Where a point is on a road: m along its points (one a metre) and m across, in roadStrip's offsets. `near` is the row to look from, or -1 for anywhere. */
function onRoad(points: readonly RoadSample[], x: number, z: number, near: number): { s: number, o: number, row: number } {
  const gap = (i: number): number => (points[i].x - x) ** 2 + (points[i].z - z) ** 2;
  let row = Math.max(0, near);
  if (near < 0 || gap(row) > 100) for (let i = 0; i < points.length; i++) if (gap(i) < gap(row)) row = i;
  for (let go = true; go;) {
    const next = [row - 1, row + 1].find((i) => i >= 0 && i < points.length && gap(i) < gap(row));
    go = next !== undefined;
    row = next ?? row;
  }
  const p = points[row];
  const [dx, dz] = [x - p.x, z - p.z];
  const along = dx * p.tx + dz * p.tz;
  return { s: p.s + (Math.abs(along) < 1e-3 ? 0 : along), o: dz * p.tx - dx * p.tz, row };
}

/** Gives a road's surface its tone as vertex colours. */
export function paintTone(g: THREE.BufferGeometry, points: readonly RoadSample[], wear: Pick<RoadWear, 'tone'>): void {
  const at = g.getAttribute('position');
  const colour = new Float32Array(at.count * 3);
  let row = -1;
  for (let i = 0; i < at.count; i++) {
    const on = onRoad(points, at.getX(i), at.getZ(i), row);
    row = on.row;
    colour.set(wear.tone(Math.max(0, on.s), on.o), i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colour, 3));
}

interface Corner { x: number; z: number; shade: Shade }

const between = (a: Corner, b: Corner, t: number): Corner => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, shade: [a.shade[0] + (b.shade[0] - a.shade[0]) * t, a.shade[1] + (b.shade[1] - a.shade[1]) * t, a.shade[2] + (b.shade[2] - a.shade[2]) * t] });

/** Lays a road's repairs into its surface `g` (one mesh, one draw call), which has its tone already: each piece cut by every triangle of the road it lies on. */
export function layRepairs(g: THREE.BufferGeometry, points: readonly RoadSample[], repairs: RoadWear['repairs']): void {
  const at = g.getAttribute('position');
  const names = ['position', 'normal', 'uv', 'color'];
  const from = names.map((n) => g.getAttribute(n));
  const index = Array.from(g.index?.array ?? []);
  const squares = new Map<string, number[]>();
  /** The squares a shape's corners reach over. */
  const squaresOf = (xs: readonly number[], zs: readonly number[]): string[] => {
    const keys: string[] = [];
    for (let x = Math.floor(Math.min(...xs) / CELL); x <= Math.floor(Math.max(...xs) / CELL); x++) for (let z = Math.floor(Math.min(...zs) / CELL); z <= Math.floor(Math.max(...zs) / CELL); z++) keys.push(`${x},${z}`);
    return keys;
  };
  for (let t = 0; t < index.length; t += 3) {
    const keys = squaresOf([0, 1, 2].map((k) => at.getX(index[t + k])), [0, 1, 2].map((k) => at.getZ(index[t + k])));
    for (const k of keys) {
      const list = squares.get(k);
      if (list) list.push(t);
      else squares.set(k, [t]);
    }
  }
  const data = from.map((a) => Array.from(a.array));
  let count = at.count;
  const out = [...index];
  const spot = (s: number, o: number): { x: number, z: number } => {
    const i = Math.max(0, Math.min(points.length - 2, Math.floor(s)));
    const [a, b] = [points[i], points[i + 1]];
    const f = (s - a.s) / (b.s - a.s);
    const [tx, tz] = [a.tx + (b.tx - a.tx) * f, a.tz + (b.tz - a.tz) * f];
    return { x: a.x + (b.x - a.x) * f - tz * o, z: a.z + (b.z - a.z) * f + tx * o };
  };
  for (const r of repairs) for (const c of r.cells) {
    const shape = c.at.map(([s, o], k): Corner => ({ ...spot(s, o), shade: c.shade[k] }));
    const near = new Set<number>();
    for (const q of squaresOf(shape.map((p) => p.x), shape.map((p) => p.z))) for (const t of squares.get(q) ?? []) near.add(t);
    for (const t of near) {
      const v = [0, 1, 2].map((k) => index[t + k]);
      const [A, B, C] = v.map((i) => ({ x: at.getX(i), z: at.getZ(i) }));
      const area = (B.x - A.x) * (C.z - A.z) - (C.x - A.x) * (B.z - A.z);
      if (Math.abs(area) < 1e-9) continue;
      /** How much of each corner of the triangle (x, z) is: all three 0 or more inside it. */
      const share = (p: { x: number, z: number }): [number, number, number] => {
        const b = ((p.x - A.x) * (C.z - A.z) - (C.x - A.x) * (p.z - A.z)) / area;
        const q = ((B.x - A.x) * (p.z - A.z) - (p.x - A.x) * (B.z - A.z)) / area;
        return [1 - b - q, b, q];
      };
      let inside = shape;
      for (let k = 0; k < 3 && inside.length > 2; k++) {
        const kept: Corner[] = [];
        inside.forEach((p, i) => {
          const q = inside[(i + 1) % inside.length];
          const [dp, dq] = [share(p)[k], share(q)[k]];
          if (dp >= 0) kept.push(p);
          if (dp >= 0 !== dq >= 0) kept.push(between(p, q, dp / (dp - dq)));
        });
        inside = kept;
      }
      if (inside.length < 3) continue;
      const turned = inside.reduce((sum, p, i) => { const q = inside[(i + 1) % inside.length]; return sum + p.x * q.z - q.x * p.z; }, 0);
      if (Math.abs(turned) < 2e-6) continue; // a sliver nothing shows of
      const ring = turned > 0 === area > 0 ? inside : [...inside].reverse(); // facing up, as the road does
      for (const p of ring) {
        const w = share(p);
        const mixed = (k: number, i: number): number => w[0] * from[k].array[v[0] * from[k].itemSize + i] + w[1] * from[k].array[v[1] * from[k].itemSize + i] + w[2] * from[k].array[v[2] * from[k].itemSize + i];
        data[0].push(p.x, mixed(0, 1) + REPAIR_UP, p.z);
        data[1].push(mixed(1, 0), mixed(1, 1), mixed(1, 2));
        data[2].push(...(c.fresh ? [mixed(2, 0) * 1.31 + 0.37, mixed(2, 1) * 1.31 + 0.21] : [mixed(2, 0), mixed(2, 1)])); // newer stone, of its own
        data[3].push(mixed(3, 0) * p.shade[0], mixed(3, 1) * p.shade[1], mixed(3, 2) * p.shade[2]);
      }
      for (let i = 1; i < ring.length - 1; i++) out.push(count, count + i, count + i + 1);
      count += ring.length;
    }
  }
  names.forEach((n, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(data[k], from[k].itemSize)));
  g.setIndex(out);
}
