// A side road's mouth onto a main road, as numbers (#1531). Pure: no Three.js. The side road stops at the main road's edge, its two corners rounded with a
// kerb round each, with the double give-way line right across at that edge, a hollow triangle on the half that leaves and, where the road asks for it, the
// longer warning line down the middle. Everything is worked out in the mouth's own frame: `u` m along the main road from where the side road's middle meets
// its middle, and `d` m out from the main road's edge, so nothing is over the main road's tarmac unless `d` is less than 0.
//
// The sizes are the Traffic Signs Regulations': the give-way line two rows of 0.6 m marks, 0.3 m apart and 0.2 m deep (diagram 1003), the triangle 3.75 m
// long and 1.25 m wide (1023), the warning line 4 m marks and 2 m gaps (1004).

import type { RoadPoint } from './roads.ts';

export type XZ = { x: number, z: number };

/** Where a side road meets a main road (roads.ts works it out for a road whose bellmouth has a `radius`). */
export interface RoadMouth {
  x: number; z: number; // where the side road's middle meets the main road's
  tx: number; tz: number; // the way along the main road, to the side road's positive offsets as it is read from here (roadMesh.ts `roadStrip`)
  nx: number; nz: number; // the way out from the main road, on the side road's side
  half: number; // the main road's half width
  bend: number; // how the main road's edge curves here: at `u` along it is `bend * u * u` further out
  lean: number; // how far the side road's middle runs along the main road for each metre out from its middle: 0 where they are square
  halfWidth: number; // the side road's own
  radius: number; // the corners'
}

const smooth = (t: number): number => t * t * (3 - 2 * t);
const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/** How high a main road's tarmac stands over the ground at its edge (m): a side road's comes down to it. */
const EDGE_LIFT = 0.07;
const EASE = 1.5; // m out from the edge over which it does

/** The mouth of a side road that leaves (x, z) on a main road the way (ax, az), from three points of the main road's middle: `reach` m before, at and after. */
export function mouthOf(at: XZ, before: XZ, after: XZ, way: { ax: number, az: number }, sizes: { half: number, halfWidth: number, radius: number }): RoadMouth {
  const long = Math.hypot(after.x - before.x, after.z - before.z);
  let [tx, tz] = [(after.x - before.x) / long, (after.z - before.z) / long];
  if (-way.az * tx + way.ax * tz < 0) [tx, tz] = [-tx, -tz];
  let [nx, nz] = [tz, -tx];
  if (nx * way.ax + nz * way.az < 0) [nx, nz] = [-nx, -nz];
  const out = (p: XZ): number => (p.x - at.x) * nx + (p.z - at.z) * nz;
  const across = way.ax * nx + way.az * nz;
  return { x: at.x, z: at.z, tx, tz, nx, nz, bend: (out(before) + out(after)) / 2 / (long / 2) ** 2, lean: (way.ax * tx + way.az * tz) / across, ...sizes };
}

/** How far out from the main road's edge (x, z) is: less than 0 on its tarmac. */
export function mouthDistance(m: RoadMouth, x: number, z: number): number {
  const u = (x - m.x) * m.tx + (z - m.z) * m.tz;
  return (x - m.x) * m.nx + (z - m.z) * m.nz - m.half - m.bend * u * u;
}

/** How far (x, z) is out of the mouth's tarmac, across the side road: less than 0 on it, and far out anywhere the corners don't reach. */
export function mouthOver(m: RoadMouth, x: number, z: number): number {
  const [dx, dz] = [x - m.x, z - m.z];
  const u = dx * m.tx + dz * m.tz;
  if (Math.abs(u) > m.half + m.halfWidth + 2 * m.radius) return Infinity;
  const d = mouthDistance(m, x, z);
  if (d < -1 || d > m.radius) return Infinity; // (a metre of it is under the main road's edge, so their two soft edges leave no seam of grass)
  return Math.abs(u - m.lean * (m.half + d)) - m.halfWidth - mouthWiden(m, d);
}

/** The point `o` m across the side road (its own positive offsets) and `d` m out from the main road's edge. */
export function mouthPoint(m: RoadMouth, o: number, d: number): XZ {
  const u = o + m.lean * (m.half + d);
  const out = m.half + d + m.bend * u * u;
  return { x: m.x + m.tx * u + m.nx * out, z: m.z + m.tz * u + m.nz * out };
}

/** How much wider than itself the side road is on each side, `d` m out from the main road's edge: a quarter circle. */
export function mouthWiden(m: Pick<RoadMouth, 'radius'>, d: number): number {
  const r = m.radius;
  if (d >= r) return 0;
  const back = r - Math.max(0, d);
  return r - Math.sqrt(r * r - back * back);
}

/** How high the side road's tarmac is laid `d` m out, for one laid `lift` m up: down to the main road's edge where they meet. */
export const mouthLift = (lift: number, d: number): number => EDGE_LIFT + (lift - EDGE_LIFT) * smooth(clamp01(d / EASE));

/** 0..1 how much of its crown the side road has `d` m out: none at the main road's edge, so it doesn't stand in a hump over it. */
export const mouthCrown = (m: Pick<RoadMouth, 'radius'>, d: number): number => smooth(clamp01(d / m.radius));

export const MOUTH_COLS = 13; // points across the mouth: every third is one of the road's own five, so the two meet
const TUCK = 0.1; // m the mouth's tarmac runs on under the main road's edge, so no ground shows between them
const TUCK_DOWN = 0.03; // m it goes down to under it
const UNDER_KERB = 0.03; // m it runs on under a kerb

/** One row of the mouth's tarmac: `d` m out from the main road's edge (less than 0 under it), `half` m to each side, `down` m lower than it is laid. */
export interface MouthRow { d: number; half: number; down: number }

/** The mouth's tarmac in rows, from under the main road's edge back to where the corners end. */
export function mouthRows(m: RoadMouth, steps = 10): MouthRow[] {
  const rows: MouthRow[] = [{ d: -TUCK, half: m.halfWidth + m.radius, down: TUCK_DOWN }];
  for (let i = 0; i <= steps; i++) {
    const d = m.radius * (1 - Math.cos((i / steps) * (Math.PI / 2)));
    rows.push({ d, half: m.halfWidth + mouthWiden(m, d) + UNDER_KERB * (1 - i / steps), down: 0 });
  }
  return rows;
}

/** A stone of a corner's kerb, or the `joint` of mortar between two: its two or more stations along, each its front and back foot and how far its top stands over the road there. */
export interface KerbStone { stations: Array<{ front: XZ, back: XZ, d: number, up: number }>; long: number; joint?: boolean }

export const KERB = { up: 0.1, wide: 0.125, stone: 0.6, joint: 0.006, drop: 0.9, flush: 0.012 };

/** The point `s` m round a corner from the main road's edge and `w` m back from the kerb's face; before the corner and past it, straight on. */
function roundCorner(m: RoadMouth, side: number, s: number, w: number): { p: XZ, d: number } {
  const long = m.radius * (Math.PI / 2);
  if (s < 0) return { p: mouthPoint(m, side * (m.halfWidth + m.radius - s), w), d: 0 };
  if (s > long) return { p: mouthPoint(m, side * (m.halfWidth + w), m.radius + s - long), d: m.radius + s - long };
  const a = s / m.radius;
  return { p: mouthPoint(m, side * (m.halfWidth + m.radius - (m.radius - w) * Math.sin(a)), m.radius - (m.radius - w) * Math.cos(a)), d: m.radius * (1 - Math.cos(a)) };
}

/** How far a kerb's top stands over the road `s` m round a corner. */
function kerbUp(m: RoadMouth, s: number): number {
  return KERB.flush + (KERB.up - KERB.flush) * smooth(clamp01(Math.min(s, m.radius * (Math.PI / 2) - s) / KERB.drop));
}

/** The gravel behind a corner's kerb: `before` and `past` m on from its ends, `wide` m back from it, more or less by `ragged`. */
const BACKING = { before: 0.5, past: 1.1, wide: 0.5, ragged: 0.16, step: 0.1 };

/** A point of the gravel behind a kerb: where, the `d` its kerb's face is at, how far over the road its front stands and how much of that it keeps here (0 is in the ground). */
export interface BackingPoint { p: XZ; d: number; up: number; keep: number }

/**
 * The gravel the two corners' kerbs are backed with, in rows across it from the kerb: level with the kerb's top there, down to the verge at its ragged outer
 * edge and to nothing past both the kerb's ends, so no kerb stands over the grass like a wall.
 */
export function kerbBacking(m: RoadMouth): Array<{ side: number, rows: BackingPoint[][] }> {
  const long = m.radius * (Math.PI / 2);
  const { before, past, wide, ragged, step } = BACKING;
  const n = Math.ceil((long + before + past) / step);
  return [-1, 1].map((side) => ({
    side,
    rows: Array.from({ length: n + 1 }, (_, i) => {
      const s = -before + (i / n) * (long + before + past);
      const on = s >= 0 && s <= long;
      const front = on ? KERB.wide - 0.02 : 0.02;
      const edge = Math.sin(s * 2.3 + side) * 0.6 + Math.sin(s * 7.1 + side * 2) * 0.4 + Math.sin(s * 12.7) * 0.2;
      const reach = 0.04 + (wide + ragged * edge) * smooth(clamp01(Math.min(s + before, long + past - s) / 0.9));
      return [[0, 1], [0.3, 0.8], [0.65, 0.4], [1, 0]].map(([t, keep]) => ({ ...roundCorner(m, side, s, front + reach * t), up: on ? kerbUp(m, s) - 0.012 : -0.008, keep }));
    }),
  }));
}

/**
 * The kerbs round the mouth's two corners as their stones: 0.6 m radius stones with a joint between, standing 10 cm over the road and coming down flush at
 * both ends, where the corner meets the main road's edge and where the side road's own edge begins.
 */
export function mouthKerbs(m: RoadMouth): KerbStone[] {
  const long = m.radius * (Math.PI / 2);
  const n = Math.round(long / KERB.stone);
  const out: KerbStone[] = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i < n; i++) {
      const [from, to] = [(i / n) * long + KERB.joint / 2, ((i + 1) / n) * long - KERB.joint / 2];
      const station = (s: number): KerbStone['stations'][number] => {
        const { p, d } = roundCorner(m, side, s, 0);
        return { front: p, back: roundCorner(m, side, s, KERB.wide).p, d, up: kerbUp(m, s) };
      };
      const stations = [0, 0.5, 1].map((t) => station(from + (to - from) * t));
      // The mortar between it and the one before, a little below their tops and running on under both.
      if (i) out.push({ stations: [from - KERB.joint - 0.02, from + 0.02].map((s) => ({ ...station(s), up: kerbUp(m, s) - 0.004 })), long: KERB.joint + 0.04, joint: true });
      out.push({ stations, long: to - from });
    }
  }
  return out;
}

/**
 * A slab of paint between two lines of points, `left` and `right`, as many in each; `ends` false where it runs on into the next, `runsOn` where its far end carries on a line
 * of flat paint, as the street's edge lines do. */
export interface PaintSlab { left: XZ[]; right: XZ[]; ends?: boolean; runsOn?: boolean }

/** `n` points and one more from `a` to `b`, no more than `step` m apart. */
function along(a: XZ, b: XZ, step = 0.4): XZ[] {
  const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / step));
  return Array.from({ length: n + 1 }, (_, i) => ({ x: a.x + ((b.x - a.x) * i) / n, z: a.z + ((b.z - a.z) * i) / n }));
}

export const GIVE_WAY = { rows: [0, 0.5], deep: 0.2, mark: 0.6, gap: 0.3, inside: 0.08 };
export const TRIANGLE = { from: 1.6, long: 3.75, wide: 1.25, base: 0.25, side: 0.13 };
const WARNING = { on: 4, off: 2, from: 0.5 }; // its first mark starts half a metre behind the give-way line

/** The double give-way line right across the mouth: each row's marks from one kerb to the other, `clear` m out from the main road's edge to the first. */
export function giveWaySlabs(m: RoadMouth, clear: number): PaintSlab[] {
  const { rows, deep, mark, gap, inside } = GIVE_WAY;
  return rows.flatMap((row) => {
    const [d0, d1] = [clear + row, clear + row + deep];
    const half = m.halfWidth + mouthWiden(m, d1) - inside;
    const n = Math.round((2 * half + gap) / (mark + gap));
    const between = (2 * half - n * mark) / (n - 1);
    return Array.from({ length: n }, (_, i) => {
      const o = -half + i * (mark + between);
      return { left: along(mouthPoint(m, o, d0), mouthPoint(m, o + mark, d0)), right: along(mouthPoint(m, o, d1), mouthPoint(m, o + mark, d1)) };
    });
  });
}

/** The give-way triangle, hollow, on the half of the road that leaves: its base behind the line and its point at the driver coming to it. */
export function triangleSlabs(m: RoadMouth, clear: number): PaintSlab[] {
  const { from, long, wide, base, side } = TRIANGLE;
  const d = clear + GIVE_WAY.rows[1] + GIVE_WAY.deep + from;
  const mid = m.halfWidth * 0.46; // the middle of the lane between the centre line and the edge line; who leaves keeps to the positive side
  const inner = (at: number): number => (wide / 2) * (1 - at / long) - side; // the hole's half width, `at` m from the base
  const point = long * (1 - (2 * side) / wide);
  const outside = [mouthPoint(m, mid - wide / 2, d), mouthPoint(m, mid + wide / 2, d), mouthPoint(m, mid, d + long)];
  const hole = [mouthPoint(m, mid - inner(base), d + base), mouthPoint(m, mid + inner(base), d + base), mouthPoint(m, mid, d + point)];
  return [0, 1, 2].map((i) => {
    const j = (i + 1) % 3;
    const n = along(outside[i], outside[j]).length - 1;
    const line = (a: XZ, b: XZ): XZ[] => Array.from({ length: n + 1 }, (_, k) => ({ x: a.x + ((b.x - a.x) * k) / n, z: a.z + ((b.z - a.z) * k) / n }));
    return { left: line(outside[i], outside[j]), right: line(hole[i], hole[j]), ends: false };
  });
}

/** The point `s` m along a run of points read from the mouth, by the distance between them. */
function onRun(run: readonly RoadPoint[], s: number): RoadPoint {
  let gone = 0;
  for (let i = 0; i < run.length - 1; i++) {
    const [a, b] = [run[i], run[i + 1]];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    if (gone + len >= s || i === run.length - 2) {
      const f = len ? (s - gone) / len : 0;
      return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, tx: a.tx + (b.tx - a.tx) * f, tz: a.tz + (b.tz - a.tz) * f };
    }
    gone += len;
  }
  return run[0];
}

/** A line of paint along a run from `from` to `to` m, offset `a` to `b` across. */
function lineSlab(run: readonly RoadPoint[], from: number, to: number, a: number, b: number): PaintSlab {
  const n = Math.max(1, Math.ceil((to - from) / 0.5));
  const side = (o: number): XZ[] => Array.from({ length: n + 1 }, (_, i) => {
    const p = onRun(run, from + ((to - from) * i) / n);
    return { x: p.x - p.tz * o, z: p.z + p.tx * o };
  });
  return { left: side(a), right: side(b) };
}

/**
 * The lines down a road that comes to a mouth, `run` read from it: `warning` marks of the longer warning line back from the give-way line, then the road's own
 * dashes ([on, off]) counted from its far end, the first `dashFrom` m along it, and its edge lines, which stop where the corners begin.
 */
export function approachSlabs(
  m: RoadMouth, run: readonly RoadPoint[], clear: number, { warning = 0, dash, dashFrom = 0, width, edge }: { warning?: number, dash: number[], dashFrom?: number, width: number, edge: boolean },
): PaintSlab[] {
  const total = run.slice(1).reduce((t, p, i) => t + Math.hypot(p.x - run[i].x, p.z - run[i].z), 0);
  const out: PaintSlab[] = [];
  let s = m.half + clear + GIVE_WAY.rows[1] + GIVE_WAY.deep + WARNING.from;
  for (let i = 0; i < warning; i++, s += WARNING.on + WARNING.off) out.push(lineSlab(run, s, s + WARNING.on, -width / 2, width / 2));
  const [on, off] = dash;
  for (let far = dashFrom; total - far - on >= s; far += on + off) out.push(lineSlab(run, total - far - on, total - far, -width / 2, width / 2));
  if (edge) for (const side of [-1, 1]) out.push({ ...lineSlab(run, m.half + m.radius, total, side * (m.halfWidth - 0.3), side * (m.halfWidth - 0.2)), runsOn: true });
  return out;
}
