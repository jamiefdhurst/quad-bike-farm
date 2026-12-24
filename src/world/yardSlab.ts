// The farmstead's concrete slab as laid (#1404): one plane, with a shoulder easing it back into the land at its edges, and its surface. The slab is
// plan (425 to 615, 317 to 415), 190 by 98 m, on land that falls about 10 m from west to east across it, so it is laid to the land's own fall (the
// plane that fits the ground under it) rather than level: a plane at 1 in 80 would stand on banks of 4 to 6 m and meet the drive 6 m over it.
// The plane passes through the barn's floor level at the yard's anchor, so the barn's doors open onto it. Pure: no Three.js.

type Rect = { minX: number, maxX: number, minZ: number, maxZ: number };

/** m over which the slab's edge eases back into the land beyond it. */
export const SLAB_SHOULDER = 12;
/** m either side of the slab's edge over which its surface goes from concrete to whatever is beyond: a hand's width, as the roads' edge is. */
const EDGE = 0.05;
/** m between the points the plane is fitted to. */
const FIT_STEP = 4;

const smoothstep = (a: number, b: number, v: number): number => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** m (x, z) is inside the rectangle's nearest edge: negative outside it. */
const inside = (r: Rect, x: number, z: number): number => Math.min(x - r.minX, r.maxX - x, z - r.minZ, r.maxZ - z);

/** 0..1 how much of (x, z) is the slab's concrete, with a soft edge a hand's width across; 0 on a layout with no slab. */
export function slabAt(r: Rect | null | undefined, x: number, z: number): number {
  if (!r) return 0;
  const d = inside(r, x, z);
  return d >= EDGE ? 1 : d <= -EDGE ? 0 : (d + EDGE) / (2 * EDGE);
}

/** The slab's plane: its height at (x, z), how much of the ground there is laid to it (1 on the slab, easing to 0 over the shoulder), and its fall. */
export interface SlabPlane {
  rect: Rect;
  at(x: number, z: number): number;
  weight(x: number, z: number): number;
  /** m the plane rises a metre east (x) and south (z). */
  fall: { x: number, z: number };
}

/**
 * The plane fitted (least squares) to `ground` over `rect`, moved up or down to pass through `level` at `through`, so the barn's floor and the yard
 * meet at its doors. `ground` is the land as it lies there before it is laid.
 */
export function slabPlane(rect: Rect, ground: (x: number, z: number) => number, through: { x: number, z: number }, level: number): SlabPlane {
  let n = 0;
  let sx = 0;
  let sz = 0;
  let sh = 0;
  let sxx = 0;
  let szz = 0;
  let sxz = 0;
  let sxh = 0;
  let szh = 0;
  const cx = (rect.minX + rect.maxX) / 2;
  const cz = (rect.minZ + rect.maxZ) / 2;
  for (let x = rect.minX; x <= rect.maxX + 1e-9; x += FIT_STEP) {
    for (let z = rect.minZ; z <= rect.maxZ + 1e-9; z += FIT_STEP) {
      const dx = x - cx;
      const dz = z - cz;
      const h = ground(x, z);
      n++;
      sx += dx;
      sz += dz;
      sh += h;
      sxx += dx * dx;
      szz += dz * dz;
      sxz += dx * dz;
      sxh += dx * h;
      szh += dz * h;
    }
  }
  // The normal equations for h = a + b dx + c dz, with the means taken out.
  const mx = sx / n;
  const mz = sz / n;
  const mh = sh / n;
  const vxx = sxx / n - mx * mx;
  const vzz = szz / n - mz * mz;
  const vxz = sxz / n - mx * mz;
  const vxh = sxh / n - mx * mh;
  const vzh = szh / n - mz * mh;
  const det = vxx * vzz - vxz * vxz;
  const b = det ? (vxh * vzz - vzh * vxz) / det : 0;
  const c = det ? (vzh * vxx - vxh * vxz) / det : 0;
  const at = (x: number, z: number): number => level + b * (x - through.x) + c * (z - through.z);
  const weight = (x: number, z: number): number => 1 - smoothstep(0, SLAB_SHOULDER, -inside(rect, x, z));
  return { rect, at, weight, fall: { x: b, z: c } };
}
