// A concrete yard as it was laid and as it has worn (#1513), worked out once for the whole yard so no mark in it comes round again: its bays between tarred
// joints, each its own tone, and every crack, patch, stain, scuff and streak of mud with a place and a shape of its own. The concrete kit paints it
// (`laidYardMaterial`, kits/concrete.ts), over the yard once. Metres from the yard's north-west corner, x east and z south. Pure: no Three.js.

import type { Random } from '../core/saveData.ts';

type Point = readonly [number, number];
type Rect = { minX: number, maxX: number, minZ: number, maxZ: number };

/** A bay between the joints: where it lies, how light or dark it is and how warm (-1 to 1 each). */
export interface YardBay { x: number; z: number; w: number; d: number; tone: number; warm: number }
/** A ragged blot: its middle, its size, its turn, and its outline as shares of that size going round. */
export interface YardBlot { x: number; z: number; rx: number; rz: number; turn: number; edge: number[]; dark: number }
/** A line across the slab: its points, how wide and how dark. */
export interface YardLine { points: Point[]; width: number; dark: number }
/** A piece cut out and laid again: its four corners, and its tone. */
export interface YardPatch { corners: Point[]; tone: number }

/** Everything on a yard's concrete. `wide` by `deep` is the yard, `joint` how wide its tarred joints are. */
export interface LaidYard {
  wide: number; deep: number; joint: number;
  bays: YardBay[]; weather: YardBlot[]; cracks: YardLine[]; patches: YardPatch[]; oil: YardBlot[]; mud: YardBlot[]; damp: YardBlot[]; scuffs: YardLine[]; pits: YardBlot[];
}

/** What a yard is laid from: its size, about how big its bays are, the ways driven across it and the walls the damp stands along. */
export interface YardUse { wide: number; deep: number; bay: number; ways: ReadonlyArray<ReadonlyArray<Point>>; walls: readonly Rect[] }

const JOINT = 0.026; // m, a tarred expansion joint
export const JOINT_UNDER = 0.01; // m, how far its tar runs in under the bay each side
const TRACK = 0.72; // m from the middle of a way to each wheel's line

/** The point `d` m along a line of points, with the way it is heading there. */
function along(points: ReadonlyArray<Point>, d: number): { x: number, z: number, tx: number, tz: number } {
  let left = d;
  for (let i = 0; i + 1 < points.length; i++) {
    const [a, b] = [points[i] ?? [0, 0], points[i + 1] ?? [0, 0]];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    if (left <= len || i + 2 === points.length) return { x: a[0] + ((b[0] - a[0]) * left) / len, z: a[1] + ((b[1] - a[1]) * left) / len, tx: (b[0] - a[0]) / len, tz: (b[1] - a[1]) / len };
    left -= len;
  }
  return { x: 0, z: 0, tx: 1, tz: 0 };
}
const lengthOf = (points: ReadonlyArray<Point>): number => points.reduce((n, p, i) => { const q = points[i - 1] ?? p; return n + Math.hypot(p[0] - q[0], p[1] - q[1]); }, 0);

/** Lays a yard: every number of it drawn from `random`, so the same stream lays the same yard. */
export function layYard(random: Random, { wide, deep, bay, ways, walls }: YardUse): LaidYard {
  const between = (a: number, b: number): number => a + random() * (b - a);
  const blot = (x: number, z: number, r: number, dark: number, long = between(0.45, 1)): YardBlot =>
    ({ x, z, rx: r, rz: r * long, turn: random() * Math.PI, edge: Array.from({ length: 14 }, () => between(0.62, 1.2)), dark });
  const [nx, nz] = [Math.round(wide / bay), Math.round(deep / bay)];
  const [w, d] = [wide / nx, deep / nz];
  const bays: YardBay[] = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) bays.push({ x: i * w, z: j * d, w, d, tone: between(-1, 1), warm: between(-1, 1) });
  const weather = Array.from({ length: Math.round((wide * deep) / 5) }, () => blot(random() * wide, random() * deep, between(0.5, 3.2), between(-0.09, 0.1)));
  // A crack starts at a joint and wanders in, now and then throwing a branch.
  const cracks: YardLine[] = [];
  const crack = (x: number, z: number, heading: number, steps: number, width: number): void => {
    const points: Point[] = [[x, z]];
    let a = heading;
    for (let k = 0; k < steps; k++) {
      a += between(-0.55, 0.55);
      const [px, pz] = points[k] ?? [x, z];
      const step = between(0.12, 0.34);
      points.push([px + Math.cos(a) * step, pz + Math.sin(a) * step]);
      if (width > 0.011 && random() < 0.08) crack(px, pz, a + (random() < 0.5 ? -1 : 1) * between(0.6, 1.1), 3 + Math.floor(random() * 6), width * 0.65);
    }
    cracks.push({ points, width, dark: between(0.45, 0.8) });
  };
  for (const b of bays) {
    if (random() > 0.62) continue;
    const acrossX = random() < 0.5;
    const near = random() < 0.5;
    crack(b.x + (acrossX ? random() * w : near ? 0 : w), b.z + (acrossX ? (near ? 0 : d) : random() * d), acrossX ? (near ? 1 : -1) * Math.PI / 2 : near ? 0 : Math.PI, 6 + Math.floor(random() * 15), between(0.007, 0.018));
  }
  // A patch is sawn out of one bay and filled, so each lies inside its own, clear of the joints and of what stands on the yard.
  const patches: YardPatch[] = [];
  const spare = [...bays];
  while (patches.length < 7 && spare.length) {
    const [b] = spare.splice(Math.floor(random() * spare.length), 1);
    if (!b) break;
    const [pw, pd, turn] = [between(0.7, 2.6), between(0.6, 1.9), between(-0.06, 0.06)];
    const [x, z] = [b.x + between(0.35, b.w - pw - 0.35), b.z + between(0.35, b.d - pd - 0.35)];
    if (walls.some((r) => r.maxX - r.minX < wide - 1 && x < r.maxX + 0.4 && x + pw > r.minX - 0.4 && z < r.maxZ + 0.4 && z + pd > r.minZ - 0.4)) continue;
    const corners = [[0, 0], [pw, 0], [pw, pd], [0, pd]].map(([u = 0, v = 0]): Point => {
      const [a, b] = [u + between(-0.05, 0.05), v + between(-0.05, 0.05)];
      return [x + a * Math.cos(turn) - b * Math.sin(turn), z + a * Math.sin(turn) + b * Math.cos(turn)];
    });
    patches.push({ corners, tone: between(-1, 1) });
  }
  // Oil: a few places where something stood and dripped, each a dark heart in the stain it has soaked out into.
  const oil: YardBlot[] = [];
  for (let i = 0; i < 9; i++) {
    const [x, z] = [between(2, wide - 2), between(2, deep - 2)];
    oil.push(blot(x, z, between(0.35, 0.8), 0.16));
    for (let k = 0; k < 4; k++) oil.push(blot(x + between(-0.25, 0.25), z + between(-0.25, 0.25), between(0.06, 0.26), 0.3));
  }
  // The ways across it: two lines of rubber a way, laid down a wheel's scuff at a time and never quite in the same place, and mud off the tyres thinning as it goes.
  const scuffs: YardLine[] = [];
  const mud: YardBlot[] = [];
  for (const way of ways) {
    const long = lengthOf(way);
    for (let s = 0; s < long; s += between(0.22, 0.5)) {
      const p = along(way, s);
      for (const side of [-1, 1]) {
        const off = side * TRACK + (between(-0.3, 0.3) + between(-0.3, 0.3)) / 2;
        const run = between(1.2, 4.2);
        const [x, z] = [p.x - p.tz * off, p.z + p.tx * off];
        const bend = between(-0.12, 0.12);
        scuffs.push({ points: [[x, z], [x + p.tx * run * 0.5 - p.tz * bend, z + p.tz * run * 0.5 + p.tx * bend], [x + p.tx * run, z + p.tz * run]], width: between(0.02, 0.1), dark: between(0.025, 0.08) });
      }
      const fresh = Math.max(0.18, 1 - s / 22);
      for (let k = 0; k < 5 * fresh; k++) {
        const off = (random() < 0.8 ? (random() < 0.5 ? -1 : 1) * TRACK : 0) + between(-0.4, 0.4);
        const [mx, mz] = [p.x - p.tz * off + between(-0.4, 0.4), p.z + p.tx * off + between(-0.4, 0.4)];
        mud.push({ ...blot(mx, mz, random() ** 2 * (0.12 + 0.5 * fresh) + 0.02, between(0.1, 0.16 + 0.3 * fresh), between(0.12, 0.5)), turn: Math.atan2(p.tz, p.tx) + between(-0.25, 0.25) }); // smeared the way the wheel went
      }
    }
  }
  // Damp and dirt gathered along the foot of every wall, where the brush and the scraper don't reach.
  const damp: YardBlot[] = [];
  for (const r of walls) {
    for (const [a, b] of [[[r.minX, r.minZ], [r.maxX, r.minZ]], [[r.maxX, r.minZ], [r.maxX, r.maxZ]], [[r.maxX, r.maxZ], [r.minX, r.maxZ]], [[r.minX, r.maxZ], [r.minX, r.minZ]]] as const) {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (let s = 0; s < len; s += between(0.35, 0.8)) damp.push(blot(a[0] + ((b[0] - a[0]) * s) / len, a[1] + ((b[1] - a[1]) * s) / len, between(0.25, 0.75), between(0.1, 0.32)));
    }
  }
  const pits = Array.from({ length: Math.round((wide * deep) / 3) }, () => blot(random() * wide, random() * deep, between(0.012, 0.035), between(0.25, 0.5)));
  return { wide, deep, joint: JOINT, bays, weather, cracks, patches, oil, mud, damp, scuffs, pits };
}

/** `rects` with `hole` cut out of each, as rectangles. */
export function cutOut(rects: readonly Rect[], hole: Rect): Rect[] {
  return rects.flatMap((r) => {
    if (hole.minX >= r.maxX || hole.maxX <= r.minX || hole.minZ >= r.maxZ || hole.maxZ <= r.minZ) return [r];
    const [z0, z1] = [Math.max(r.minZ, hole.minZ), Math.min(r.maxZ, hole.maxZ)];
    return [{ ...r, maxZ: z0 }, { ...r, minZ: z1 }, { ...r, maxX: hole.minX, minZ: z0, maxZ: z1 }, { ...r, minX: hole.maxX, minZ: z0, maxZ: z1 }]
      .filter((q) => q.maxX - q.minX > 1e-6 && q.maxZ - q.minZ > 1e-6);
  });
}

/** The yard's bays as they are laid round `holes`: each bay's concrete short of its joints by half a joint, on the yard's outside edges right to them. */
export function bayRects(yard: LaidYard, holes: readonly Rect[] = []): Rect[] {
  const half = yard.joint / 2;
  const inset = (v: number, by: number, end: number): number => (v < 1e-6 || v > end - 1e-6 ? v : v + by);
  return yard.bays.flatMap((b) => holes.reduce<Rect[]>(cutOut, [{
    minX: inset(b.x, half, yard.wide), maxX: inset(b.x + b.w, -half, yard.wide), minZ: inset(b.z, half, yard.deep), maxZ: inset(b.z + b.d, -half, yard.deep),
  }]));
}

/** The joints' tar, a strip along each line between the bays and a centimetre in under them, cut round `holes`. */
export function jointRects(yard: LaidYard, holes: readonly Rect[] = []): Rect[] {
  const half = yard.joint / 2 + JOINT_UNDER;
  const xs = [...new Set(yard.bays.map((b) => b.x))].filter((x) => x > 1e-6);
  const zs = [...new Set(yard.bays.map((b) => b.z))].filter((z) => z > 1e-6);
  const down = xs.map((x) => ({ minX: x - half, maxX: x + half, minZ: 0, maxZ: yard.deep }));
  // Across, from one down to the next, so no two strips lie over each other where they meet.
  const ends = [-half, ...xs, yard.wide + half];
  const across = zs.flatMap((z) => ends.slice(1).map((x, i) => ({ minX: (ends[i] ?? 0) + half, maxX: x - half, minZ: z - half, maxZ: z + half })));
  return [...down, ...across].flatMap((r) => holes.reduce<Rect[]>(cutOut, [r]));
}
