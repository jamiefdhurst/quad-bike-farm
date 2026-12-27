// A car's outside as one smooth skin (#2311). A car is four broad curved surfaces, its two sides, its top (the bonnet, the screen, the roof and
// the hatch in one sweep) and its nose and tail, each rolling over into the next along a rounded edge. The numbers say each of them as you would
// measure it off a photo: lines through points, the nose to the tail and the sill to the roof. Any car's numbers can go in (finchBody.ts has the
// Finch's), and every panel, window and lamp is cut out of the one skin (skinPanels.ts), so neighbours always meet.
//
// In the body's own frame: y 0 the ground, +z forward, +x the car's left. The skin is the same both sides, so a point's x is taken as its distance
// from the middle. Pure: no Three.js, so a test can hold it to what was measured.

/** A line through points, each [where, value], in order of `where` rising or falling. */
export type Line = readonly (readonly [number, number])[];
export type Point = [number, number, number];

/** What a car's skin is made of. */
export interface SkinNumbers {
  /** How far either side of a point its facing is taken over, where three surfaces meet in a tight corner and a millimetre would catch the join: 1 mm if not given. */
  soft?: number;
  /** Half the width along the waist, [z, x] from the tail to the nose. */
  plan: Line;
  /** The side's section: how far in from the waist it is at each height, [y, inset] from the sill to the roof. */
  side: Line;
  /** The line pressed along the side: at height `y` the skin above it stands `step` further in, over `over` metres; it runs `from` one z `to` another, dying away over `fade` at each end. */
  crease: { y: number; step: number; over: number; from: number; to: number; fade: number };
  /** Each wheel arch: its centre and radius, how far its lip stands out of the side and over what width it fades back in. */
  arches: readonly { z: number; y: number; r: number; lip: number; fade: number }[];
  /** The middle line over the top, [z, y] from the tail to the nose: hatch, roof, screen, bonnet. */
  top: Line;
  /** How much lower the top is 0.6 m out from the middle, [z, drop]. */
  crown: Line;
  /** How much further back (or, negative, forward) each point of the top is 0.6 m out, [z, sweep]: a curved screen, a bowed hatch. */
  sweep: Line;
  /** The nose's middle line, [y, z] from the bottom up, and how far back it is 0.6 m out. */
  nose: Line;
  noseBow: number;
  /** And the tail's. */
  tail: Line;
  tailBow: number;
  /** The rounding between the side and the top, [z, radius], and round the nose's and the tail's corners. */
  edge: Line;
  noseEdge: number;
  tailEdge: number;
  /** Where the roof's back corners are rounder than the body's under them: from what height, and to what radius. */
  roofCorner?: { y: number; r: number };
  /** The rounding of the bonnet's front edge and the tail's top one. */
  lipNose: number;
  lipTail: number;
  /** The z its nose and its tail part at: 0, the car's middle, unless the skin is only a piece of a car (a truck's bonnet). */
  middle?: number;
}

/** A car's skin: `f` is how far outside it a point is (negative inside), in metres near the surface. */
export interface Skin {
  f(x: number, y: number, z: number): number;
  /** The outward normal at a point on (or near) it. */
  normal(p: readonly number[]): Point;
  /** Half the car's width at (y, z), the side seen square on. */
  side(y: number, z: number): number;
  /** The height of the top at (x, z), seen from above. */
  top(x: number, z: number): number;
  /** The nose (`end` 1) or the tail (-1) at (x, y), seen from in front or behind. */
  end(x: number, y: number, end: number): number;
  /** The nearest point of it to `p`, or the one straight along `dir`. */
  onto(p: readonly number[], dir?: readonly number[]): Point;
}

const HALF = 0.6; // where crown, sweep and bow are measured, out from the middle
const D = 1e-4;

/** A smooth curve through a line's points that never swings past them (Fritsch and Carlson's monotone cubic), straight on beyond its ends. */
export function smoothLine(points: Line): (t: number) => number {
  const p = points[0][0] <= points[points.length - 1][0] ? [...points] : [...points].reverse();
  const n = p.length;
  if (n < 2) return () => p[0][1];
  const h = p.slice(1).map((q, i) => q[0] - p[i][0]);
  const d = p.slice(1).map((q, i) => (q[1] - p[i][1]) / h[i]);
  const m = p.map((_, i) => {
    if (i === 0) return d[0];
    if (i === n - 1) return d[n - 2];
    if (d[i - 1] * d[i] <= 0) return 0;
    const w1 = 2 * h[i] + h[i - 1];
    const w2 = h[i] + 2 * h[i - 1];
    return (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
  });
  return (t) => {
    if (t <= p[0][0]) return p[0][1] + (t - p[0][0]) * m[0];
    if (t >= p[n - 1][0]) return p[n - 1][1] + (t - p[n - 1][0]) * m[n - 1];
    let i = 0;
    while (t > p[i + 1][0]) i++;
    const s = (t - p[i][0]) / h[i];
    const s2 = s * s;
    const s3 = s2 * s;
    return p[i][1] * (2 * s3 - 3 * s2 + 1) + h[i] * m[i] * (s3 - 2 * s2 + s) + p[i + 1][1] * (3 * s2 - 2 * s3) + h[i] * m[i + 1] * (s3 - s2);
  };
}

const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** Where both are to be kept inside of, with their edge rounded to `r`: `a` and `b` are how far outside each a point is. */
function rounded(a: number, b: number, r: number): number {
  const u = Math.max(a + r, 0);
  const v = Math.max(b + r, 0);
  return Math.min(Math.max(a, b), -r) + Math.hypot(u, v);
}

/** The skin a car's numbers make. */
export function carSkin(n: SkinNumbers): Skin {
  const plan = smoothLine(n.plan);
  const section = smoothLine(n.side);
  const line = smoothLine(n.top);
  const crown = smoothLine(n.crown);
  const sweep = smoothLine(n.sweep);
  const nose = smoothLine(n.nose);
  const tail = smoothLine(n.tail);
  const edge = smoothLine(n.edge);

  const tailEdge = (y: number) => (n.roofCorner ? n.tailEdge + (n.roofCorner.r - n.tailEdge) * ease((y - n.roofCorner.y) / 0.1) : n.tailEdge);

  const side = (y: number, z: number) => {
    let x = plan(z) - section(y) - n.crease.step * (0.5 + (ease((y - n.crease.y) / n.crease.over + 0.5) - 0.5) * ease((z - n.crease.from) / n.crease.fade) * ease((n.crease.to - z) / n.crease.fade));
    for (const a of n.arches) {
      const out = Math.hypot(y - a.y, z - a.z) - a.r; // the lip: proud at the arch's edge, back into the side over `fade`
      if (out < a.fade && y > a.y - 0.12) x += a.lip * (1 - ease(Math.max(0, out) / a.fade)) * ease((y - a.y + 0.12) / 0.2);
    }
    return x;
  };
  const top = (x: number, z: number) => {
    const u = (x / HALF) ** 2;
    return line(z + sweep(z) * u) - crown(z) * u;
  };
  const noseAt = (x: number, y: number) => nose(y) - n.noseBow * (x / HALF) ** 2;
  const tailAt = (x: number, y: number) => tail(y) + n.tailBow * (x / HALF) ** 2;

  /** How far beyond a surface given as a height over its plane a point is: the drop onto it, shortened by its slope there. */
  const beyond = (by: number, sa: number, sb: number) => by / Math.sqrt(1 + sa * sa + sb * sb);

  const f = (x0: number, y: number, z: number) => {
    const x = Math.abs(x0);
    const sx = side(y, z);
    const a = beyond(x - sx, (side(y + D, z) - sx) / D, (side(y, z + D) - sx) / D);
    const ty = top(x, z);
    const b = beyond(y - ty, (top(x + D, z) - ty) / D, (top(x, z + D) - ty) / D);
    const nz = noseAt(x, y);
    const c = beyond(z - nz, (noseAt(x + D, y) - nz) / D, (noseAt(x, y + D) - nz) / D);
    const tz = tailAt(x, y);
    const d = beyond(tz - z, (tailAt(x + D, y) - tz) / D, (tailAt(x, y + D) - tz) / D);
    const [end, corner, lip] = z > (n.middle ?? 0) ? [c, n.noseEdge, n.lipNose] : [d, tailEdge(y), n.lipTail];
    const near = ease((end + 3 * lip) / (2 * lip)); // the end's own rounding comes in over eight centimetres or so: all at once it left a step across the bonnet, and over two a pinch in the tail's top corners
    const all = rounded(rounded(a, end, corner), b, Math.max(0.004, edge(z) + (lip - edge(z)) * near * ease(1 + (end - a) / 0.1)));
    // Where the side rolls into the roof wider than the tail does, the tail's tighter edge would leave the corner standing up as a horn: the side's roll runs right out to the end.
    return n.roofCorner && end === d ? Math.max(all, rounded(a, b, edge(z))) : all;
  };

  const normal = (p: readonly number[]): Point => {
    const h = n.soft ?? 1e-3;
    const [x, y, z] = p;
    const g = [f(x + h, y, z) - f(x - h, y, z), f(x, y + h, z) - f(x, y - h, z), f(x, y, z + h) - f(x, y, z - h)];
    const l = Math.hypot(g[0], g[1], g[2]) || 1;
    return [g[0] / l, g[1] / l, g[2] / l];
  };

  /** Along `dir` from `p` to the skin: the crossing nearest `p`, found by stepping the distance and then halving. */
  const along = (p: readonly number[], dir: readonly number[]): Point => {
    const at = (t: number) => f(p[0] + dir[0] * t, p[1] + dir[1] * t, p[2] + dir[2] * t);
    const v = at(0);
    const way = v > 0 ? -1 : 1; // from outside in against `dir`, from inside out along it
    let near = 0;
    let far = 0;
    for (let i = 0; i < 400 && at(far) > 0 === v > 0; i++) {
      near = far;
      far += way * 0.005;
    }
    for (let i = 0; i < 30; i++) {
      const mid = (near + far) / 2;
      if (at(mid) > 0 === v > 0) near = mid;
      else far = mid;
    }
    return [p[0] + dir[0] * far, p[1] + dir[1] * far, p[2] + dir[2] * far];
  };

  const onto = (p: readonly number[], dir?: readonly number[]): Point => {
    if (dir) { // a few steps by the slope along `dir`, near enough always; the slow way where they don't settle
      const at = (t: number) => f(p[0] + dir[0] * t, p[1] + dir[1] * t, p[2] + dir[2] * t);
      let t = 0;
      for (let i = 0; i < 10; i++) {
        const v = at(t);
        if (Math.abs(v) < 1e-5) return [p[0] + dir[0] * t, p[1] + dir[1] * t, p[2] + dir[2] * t];
        const slope = (at(t + 1e-4) - v) / 1e-4;
        if (slope < 0.05) break;
        t -= Math.max(-0.15, Math.min(0.15, v / slope));
      }
      return along(p, dir);
    }
    let q: Point = [p[0], p[1], p[2]];
    for (let i = 0; i < 12; i++) {
      const v = f(q[0], q[1], q[2]);
      if (Math.abs(v) < 1e-6) break;
      const g = normal(q);
      q = [q[0] - g[0] * v, q[1] - g[1] * v, q[2] - g[2] * v];
    }
    return q;
  };

  return {
    f,
    normal,
    side,
    top,
    end: (x, y, end) => (end > 0 ? noseAt(Math.abs(x), y) : tailAt(Math.abs(x), y)),
    onto,
  };
}
