// The yard's drain (#1404, Jamie on #1199: "the drain channel especially is quite bad"): a dished concrete gutter cast into the slab along
// `FARMSTEAD_PLAN.yardKit.drain`, falling to the gully, whose steel grate (the ground kit's) sits over its north end. The ground's shader leaves the
// gutter's strip undrawn (terrain.ts `yardCut`) and this is drawn in its place, with a flat cast edge a hand's width over the cut's edges, a hair
// over the slab and drawn in front of it, so no seam between them shows. Pure: the gutter as numbers.

/** m from the gutter's middle to its lip: half a metre across, as a cast dished channel is. */
export const GUTTER_HALF = 0.25;
/** m the gutter's invert is below its lips. */
export const GUTTER_DEPTH = 0.04;
/** m the ground is left undrawn either side of the middle: the gutter's lips. */
export const GUTTER_CUT = GUTTER_HALF;
/** m of flat cast edge either side of the dish, over the slab's surface, so the two never show a seam between them. */
const EDGE = 0.05;
/** m the edge stands over the slab, drawn in front of it besides (its material's polygon offset). */
export const GUTTER_LIFT = 0.002;
const LIFT = GUTTER_LIFT;
/** How many strips across the dish; the middle two are its wet invert. */
const ACROSS = 8;
/** m between the gutter's cross-sections along it. */
const ALONG = 2;

/** One part of the gutter as triangles: positions (x, y, z, ...) and uvs in metres. */
export interface GutterPart { positions: number[]; uvs: number[] }

/**
 * The gutter along `drain` (x, z0 to z1) on `ground`: `dish`, its sides and the end walls, and `invert`, the wet strip down its middle. The dish is
 * a parabola from lip to lip, its lips on the slab's surface where the ground's cut ends.
 */
export function gutterParts(drain: { x: number, z0: number, z1: number }, ground: (x: number, z: number) => number): { dish: GutterPart, invert: GutterPart } {
  const dish: GutterPart = { positions: [], uvs: [] };
  const invert: GutterPart = { positions: [], uvs: [] };
  const zA = Math.min(drain.z0, drain.z1);
  const zB = Math.max(drain.z0, drain.z1);
  const n = Math.max(1, Math.ceil((zB - zA) / ALONG));
  // Across: a flat cast edge `EDGE` wide either side, a hair over the slab and drawn in front of it, then the dish from lip to lip.
  const u = (i: number): number => (i === 0 ? -GUTTER_HALF - EDGE : i === ACROSS + 2 ? GUTTER_HALF + EDGE : -GUTTER_HALF + (2 * GUTTER_HALF * (i - 1)) / ACROSS);
  const at = (i: number, z: number): [number, number, number] => {
    const x = drain.x + u(i);
    const t = Math.min(1, Math.abs(u(i)) / GUTTER_HALF);
    return [x, ground(x, z) + LIFT - (GUTTER_DEPTH + LIFT) * (1 - t * t), z];
  };
  const tri = (part: GutterPart, ...pts: Array<[number, number, number]>): void => {
    for (const p of pts) {
      part.positions.push(...p);
      part.uvs.push(p[0], p[2]);
    }
  };
  for (let k = 0; k < n; k++) {
    const z0 = zA + ((zB - zA) * k) / n;
    const z1 = zA + ((zB - zA) * (k + 1)) / n;
    for (let i = 0; i < ACROSS + 2; i++) {
      const part = i === ACROSS / 2 || i === ACROSS / 2 + 1 ? invert : dish;
      const a = at(i, z0);
      const b = at(i + 1, z0);
      const c = at(i + 1, z1);
      const d = at(i, z1);
      tri(part, a, d, c);
      tri(part, a, c, b);
    }
  }
  // The end walls: the dish's profile down from the slab's surface at each end, facing into the gutter.
  for (const [z, facing] of [[zA, 1], [zB, -1]] as const) {
    for (let i = 0; i < ACROSS + 2; i++) {
      const a = at(i, z);
      const b = at(i + 1, z);
      const aTop: [number, number, number] = [a[0], ground(a[0], z) + 0.001, z];
      const bTop: [number, number, number] = [b[0], ground(b[0], z) + 0.001, z];
      if (facing < 0) {
        tri(dish, a, aTop, bTop);
        tri(dish, a, bTop, b);
      }
      else {
        tri(dish, a, bTop, aTop);
        tri(dish, a, b, bTop);
      }
    }
  }
  return { dish, invert };
}
