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
/** How many strips across the dish, shaded smooth across them so it reads as one curve from lip to invert, not as bands. */
const ACROSS = 10;
/** m between the gutter's cross-sections along it. */
const ALONG = 2;

/**
 * The gutter as triangles: positions (x, y, z, ...), uvs in metres, normals (the dish's curve, smooth across it, so the light grades from lip to
 * invert rather than stepping strip by strip) and `wet`, 0 on the lips to 1 down the invert, how far into the damp silted channel each point is.
 */
export interface GutterPart { positions: number[]; uvs: number[]; normals: number[]; wet: number[] }

/**
 * The gutter along `drain` (x, z0 to z1) on `ground`: the dish, its flat cast edges and its end walls, in one. The dish is a parabola from lip to
 * lip, its lips on the slab's surface where the ground's cut ends.
 */
export function gutterParts(drain: { x: number, z0: number, z1: number }, ground: (x: number, z: number) => number): GutterPart {
  const part: GutterPart = { positions: [], uvs: [], normals: [], wet: [] };
  const zA = Math.min(drain.z0, drain.z1);
  const zB = Math.max(drain.z0, drain.z1);
  const n = Math.max(1, Math.ceil((zB - zA) / ALONG));
  // Across: a flat cast edge `EDGE` wide either side, a hair over the slab and drawn in front of it, then the dish from lip to lip.
  const u = (i: number): number => (i === 0 ? -GUTTER_HALF - EDGE : i === ACROSS + 2 ? GUTTER_HALF + EDGE : -GUTTER_HALF + (2 * GUTTER_HALF * (i - 1)) / ACROSS);
  type Pt = { p: [number, number, number], n: [number, number, number], wet: number };
  const at = (i: number, z: number): Pt => {
    const x = drain.x + u(i);
    const t = Math.min(1, Math.abs(u(i)) / GUTTER_HALF);
    const slope = Math.abs(u(i)) >= GUTTER_HALF ? 0 : (2 * (GUTTER_DEPTH + LIFT) * u(i)) / (GUTTER_HALF * GUTTER_HALF); // dy/dx across the dish
    const len = Math.hypot(slope, 1);
    return { p: [x, ground(x, z) + LIFT - (GUTTER_DEPTH + LIFT) * (1 - t * t), z], n: [-slope / len, 1 / len, 0], wet: 1 - t * t };
  };
  const tri = (...pts: Pt[]): void => {
    for (const q of pts) {
      part.positions.push(...q.p);
      part.uvs.push(q.p[0], q.p[2]);
      part.normals.push(...q.n);
      part.wet.push(q.wet);
    }
  };
  for (let k = 0; k < n; k++) {
    const z0 = zA + ((zB - zA) * k) / n;
    const z1 = zA + ((zB - zA) * (k + 1)) / n;
    for (let i = 0; i < ACROSS + 2; i++) {
      const a = at(i, z0);
      const b = at(i + 1, z0);
      const c = at(i + 1, z1);
      const d = at(i, z1);
      tri(a, d, c);
      tri(a, c, b);
    }
  }
  // The end walls: the dish's profile down from the slab's surface at each end, facing into the gutter.
  for (const [z, facing] of [[zA, 1], [zB, -1]] as const) {
    const wall = (q: Pt, top = false): Pt => ({ p: top ? [q.p[0], ground(q.p[0], z) + 0.001, z] : q.p, n: [0, 0, facing], wet: top ? 0 : q.wet });
    for (let i = 0; i < ACROSS + 2; i++) {
      const a = wall(at(i, z));
      const b = wall(at(i + 1, z));
      const aTop = wall(at(i, z), true);
      const bTop = wall(at(i + 1, z), true);
      if (facing < 0) {
        tri(a, aTop, bTop);
        tri(a, bTop, b);
      }
      else {
        tri(a, bTop, aTop);
        tri(a, b, bTop);
      }
    }
  }
  return part;
}
