import { skinOf } from './passenger.js';
import { corners, meshes } from './shapeOf.js';

// Whether a girl is sat on a seat, over it or in it: the least height of what she has on (or of her) above the cushion, straight up from it, on a 1 cm grid.

const CELL = 0.01;
const facesOf = (list) => list.flatMap((m) => { const c = corners(m); return Array.from({ length: c.length / 3 }, (_, i) => c.slice(i * 3, i * 3 + 3)); });

/** The highest (`up` 1) or lowest (-1) of some triangles over each square of the grid, by its place. */
function heights(tris, up) {
  const out = new Map();
  for (const [a, b, c] of tris) {
    const d = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z);
    if (Math.abs(d) < 1e-12) continue;
    for (let i = Math.ceil(Math.min(a.x, b.x, c.x) / CELL); i * CELL <= Math.max(a.x, b.x, c.x); i++) {
      for (let k = Math.ceil(Math.min(a.z, b.z, c.z) / CELL); k * CELL <= Math.max(a.z, b.z, c.z); k++) {
        const [x, z] = [i * CELL - c.x, k * CELL - c.z];
        const s = ((b.z - c.z) * x + (c.x - b.x) * z) / d;
        const t = ((c.z - a.z) * x + (a.x - c.x) * z) / d;
        if (s < 0 || t < 0 || s + t > 1) continue;
        const y = s * a.y + t * b.y + (1 - s - t) * c.y;
        const key = `${i},${k}`;
        const was = out.get(key);
        if (was === undefined || (y - was) * up > 0) out.set(key, y);
      }
    }
  }
  return out;
}

/** The cushion's top, from the meshes of `model` named as a seat; for onSeat, once for each vehicle. */
export const cushionOf = (model) => heights(facesOf(meshes(model).filter((o) => /seat/i.test(o.name))), 1);

/** How far her seat and thighs are over the cushion in metres (less than 0: into it): `least`, and how many square centimetres of it are within `near` of her or under her. */
export function onSeat(rig, cushion, near = 0.005) {
  let least = Infinity;
  let touching = 0;
  for (const [key, y] of heights(skinOf(rig, /^(Hips|LeftUpLeg|RightUpLeg)$/), -1)) {
    const top = cushion.get(key);
    if (top === undefined) continue;
    least = Math.min(least, y - top);
    if (y - top < near) touching++;
  }
  return { least, touching };
}
