// How Back Lane, the lane and the A-road have worn and been mended along their length (#1758), so no two stretches of one look alike. Pure: no Three.js.
// The roads' tarmac texture is plain stone and binder that says nothing of where it repeats; everything you would know a stretch by is worked out here from
// how far along the road it is: its tone (lengths laid in different years, slow unevenness, the wheel tracks, the crown, the grit at the edges, heavier on the
// bends and the climbs), which the road's mesh takes as vertex colours, and its repairs (trenches, patches, sealed cracks, worn edges), a list dealt from a
// stream of its own and laid into the same mesh (roadRepairs.ts). Tested in tests/roadWear.test.js.

import { bayWidening, mouthsOf, type Road, type RoadNetwork, type RoadSample } from './roads.ts';
import { laneDrains } from './lanePlaces.ts';
import { laneGates, moorStretch } from './laneHedges.ts';
import { laneSlows, fordBed } from './laneSigns.ts';
import { junctionMouths, type LayBy } from './aRoadFittings.ts';
import { streamFor } from './propStreams.ts';

type Random = () => number;
/** A tone or a repair's shade: what the texture is multiplied by, red, green and blue. */
export type Shade = readonly [number, number, number];

/** A piece of a road nothing is laid on: `from` to `to` m along it and `a` to `b` m across, in roadStrip's offsets (more than 0 on side -1). */
export interface Kept { from: number; to: number; a: number; b: number }

/** A flat piece of a repair: three or four corners [m along, m across], each with its shade. `fresh` if it is newer stone, whose texture is its own. */
export interface RepairCell { at: Array<[number, number]>; shade: Shade[]; fresh: boolean }

export type RepairKind = 'trench' | 'crossing' | 'patch' | 'crack' | 'edge' | 'turf';

/** One repair: what it is, its cells, and the rectangle it lies in. */
export interface Repair extends Kept { kind: RepairKind; cells: RepairCell[] }

/** What a road is made of along its length: see `wearOf`. */
export interface RoadWear { cols: number; repairs: Repair[]; tone(s: number, across: number): Shade }

/** How each road wears: repairs and worn edges to every 100 m, the share of each metre of its edges with turf grown in over it, the share of each kind, how strong its tracks are, and the points across its mesh (roadMesh.ts). */
interface WearKind { cols: number; repairs: number; edges: number; kinds: Partial<Record<RepairKind, number>>; tracks: readonly number[]; track: number; edgeDeep: number; seam: number; turf: number }

export const ROAD_WEAR: Record<string, WearKind> = {
  // A single track nobody has laid afresh in years: patched, cracked and eaten at its edges. Its one pair of wheel tracks is half way out.
  backLane: { cols: 5, repairs: 5, edges: 6, kinds: { patch: 4, crack: 3, crossing: 2, trench: 1.5 }, tracks: [0.8], track: 0.25, edgeDeep: 0.34, seam: 0.05, turf: 0.65 },
  lane: { cols: 5, repairs: 3.4, edges: 3, kinds: { patch: 2, crack: 3, crossing: 1.5, trench: 2 }, tracks: [1.3], track: 0.19, edgeDeep: 0.24, seam: 0.05, turf: 0.4 },
  // Two lanes, each with a pair of tracks, and kept up: long trenches and sealed cracks rather than potholes, and next to nothing off its edges.
  aRoad: { cols: 7, repairs: 3, edges: 0, kinds: { crack: 4, trench: 2.5, crossing: 1.5, patch: 1 }, tracks: [0.95, 2.7], track: 0.17, edgeDeep: 0, seam: 0.06, turf: 0 },
};

/** Bitumen, and the soil and dead grass washed in over an eaten edge, over the tarmac's own tone. */
const TAR: Shade = [0.36, 0.36, 0.37];
const SOIL: Shade = [1.7, 1.5, 1.02];
/** The verge's turf where it has grown in over the tarmac's edge, and its thin inner edge. */
const TURF: Shade = [2.2, 3.1, 1];
const THATCH: Shade = [1.6, 1.75, 0.95];
const PLAIN: Shade = [1, 1, 1];

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const smooth = (t: number): number => t * t * (3 - 2 * t);
const mix = (a: Shade, b: Shade, t: number): Shade => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const times = (a: Shade, k: number): Shade => [a[0] * k, a[1] * k, a[2] * k];

/** Smooth unevenness from -1 to 1, a new value every whole number, from a table dealt once. */
function unevenness(random: Random): (at: number) => number {
  const table = Array.from({ length: 1024 }, () => random() * 2 - 1);
  return (at) => {
    const i = Math.floor(at);
    const [a, b] = [table[i & 1023], table[(i + 1) & 1023]];
    return a + (b - a) * smooth(at - i);
  };
}

// The repairs' shapes -------------------------------------------------------------------------------------------------------------------------------------

/** The rows of a run that is `long` m, about `every` m apart, its two ends among them. */
const rowsOf = (long: number, every: number): number[] => {
  const n = Math.max(2, Math.ceil(long / every));
  return Array.from({ length: n + 1 }, (_, i) => (i * long) / n);
};

/** A filled strip with a tarred seam all round it: `rows` of [along its run, one edge, the other], `turn` true where the run goes across the road. */
function seamed(rows: Array<[number, number, number]>, fill: Shade, seam: number, turn: boolean): RepairCell[] {
  const at = (u: number, v: number): [number, number] => (turn ? [v, u] : [u, v]);
  const cells: RepairCell[] = [];
  const quad = (p: Array<[number, number]>, shade: Shade, fresh: boolean): void => void cells.push({ at: p, shade: p.map(() => shade), fresh });
  const last = rows.length - 1;
  const inner = rows.map(([u, a, b], i): [number, number, number] => [i === 0 ? u + seam : i === last ? u - seam : u, a + seam, b - seam]);
  for (let i = 0; i < last; i++) {
    const [[u0, a0, b0], [u1, a1, b1]] = [rows[i], rows[i + 1]];
    const [[p0, c0, d0], [p1, c1, d1]] = [inner[i], inner[i + 1]];
    quad([at(p0, c0), at(p0, d0), at(p1, d1), at(p1, c1)], fill, true);
    quad([at(u0, a0), at(p0, c0), at(p1, c1), at(u1, a1)], TAR, false);
    quad([at(p0, d0), at(u0, b0), at(u1, b1), at(p1, d1)], TAR, false);
  }
  const ends: Array<[[number, number, number], [number, number, number]]> = [[rows[0], inner[0]], [rows[last], inner[last]]];
  for (const [[u, a, b], [p, c, d]] of ends) quad([at(u, a), at(u, b), at(p, d), at(p, c)], TAR, false);
  return cells;
}

/** A new fill's tone: black where it is a year or two old, paler than the road where it has been there longest. */
const fillTone = (random: Random): Shade => times([1, 1, 1.01], random() < 0.8 ? 0.5 + random() * 0.2 : 1.14 + random() * 0.12);

/** A trench along the road: a pipe's or a cable's, with square cut ends and edges that wander as the saw did. */
function trench(random: Random, seam: number): { long: number, wide: number, cells: RepairCell[] } {
  const long = 4 + random() * 9;
  const wide = 0.42 + random() * 0.24;
  const sway = [random() * 6, random() * 6];
  const rows = rowsOf(long, 1).map((u): [number, number, number] => {
    const c = 0.03 * Math.sin(u * 0.9 + sway[0]);
    return [u - long / 2, c - wide / 2 + 0.012 * Math.sin(u * 2.3 + sway[1]), c + wide / 2];
  });
  return { long, wide: wide + 0.1, cells: seamed(rows, fillTone(random), seam, false) };
}

/** A trench across it, `across` m long, a little out of square. */
function crossing(random: Random, across: number, seam: number): { long: number, wide: number, cells: RepairCell[] } {
  const wide = 0.45 + random() * 0.35;
  const lean = (random() - 0.5) * 0.22;
  const rows = rowsOf(across, 0.5).map((u): [number, number, number] => [u - across / 2, (u - across / 2) * lean - wide / 2, (u - across / 2) * lean + wide / 2 + 0.02 * Math.sin(u * 3)]);
  return { long: wide + Math.abs(lean) * across + 0.06, wide: across, cells: seamed(rows, fillTone(random), seam, true) };
}

/** A pothole's patch: round cornered, thrown in and rolled, its tarred rim as wide as it was run. */
function patch(random: Random, seam: number): { long: number, wide: number, cells: RepairCell[] } {
  const [hl, hw] = [0.28 + random() * 0.5, 0.24 + random() * 0.3];
  const square = 2.4 + random() * 3;
  const turn = (random() - 0.5) * 0.5;
  const n = 16;
  const bumps = [random() * 6, random() * 6];
  const ring = (k: number): Array<[number, number]> => Array.from({ length: n }, (_, i) => {
    const t = (i / n) * Math.PI * 2;
    const [c, s] = [Math.cos(t), Math.sin(t)];
    const r = (Math.abs(c) ** square + Math.abs(s) ** square) ** (-1 / square) * (1 + 0.05 * Math.sin(3 * t + bumps[0]) + 0.03 * Math.sin(5 * t + bumps[1]));
    const [x, y] = [c * (hl * r - k * (1 + 0.5 * Math.sin(2 * t + bumps[1]))), s * (hw * r - k * (1 + 0.5 * Math.sin(2 * t + bumps[1])))];
    return [x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn)];
  });
  const [outer, inner] = [ring(0), ring(seam * 0.8)];
  const fill = fillTone(random);
  const cells: RepairCell[] = [];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    cells.push({ at: [[0, 0], inner[i], inner[j]], shade: [fill, fill, fill], fresh: true }, { at: [outer[i], outer[j], inner[j], inner[i]], shade: [TAR, TAR, TAR, TAR], fresh: false });
  }
  const reach = (k: 0 | 1): number => 2 * Math.max(...outer.map((p) => Math.abs(p[k])));
  return { long: reach(0), wide: reach(1), cells };
}

/** A long crack sealed with a wandering line of bitumen, sometimes with a second one running off it. `wide` is the most it may wander over. */
function crack(random: Random, wide: number): { long: number, wide: number, cells: RepairCell[] } {
  const long = 3 + random() * 8;
  const cells: RepairCell[] = [];
  const line = (from: number, to: number, start: number, drift: number): void => {
    const way = Math.sign(to - from);
    const rows = rowsOf(Math.abs(to - from), 0.4);
    let y = start;
    let last: { u: number, y: number, half: number } | null = null;
    rows.forEach((u, i) => {
      if (i) y = Math.max(-wide / 2 + 0.06, Math.min(wide / 2 - 0.06, y + drift + (random() - 0.5) * 0.12));
      const half = (i === rows.length - 1 ? 0.45 : 1) * (0.019 + random() * 0.01);
      const p = { u: from + way * u, y, half };
      if (last) cells.push({ at: [[last.u, last.y - last.half], [last.u, last.y + last.half], [p.u, p.y + p.half], [p.u, p.y - p.half]], shade: [TAR, TAR, TAR, TAR], fresh: false });
      last = p;
    });
  };
  const start = (random() - 0.5) * wide * 0.6;
  line(-long / 2, long / 2, start, (random() - 0.5) * 0.03);
  if (random() < 0.45) {
    const [, , a, b] = cells[Math.floor(cells.length * (0.25 + random() * 0.4))].at; // off the middle of the first, so the two join
    line(a[0], Math.min(long / 2, a[0] + 1 + random() * 1.8), (a[1] + b[1]) / 2, (random() < 0.5 ? -1 : 1) * 0.11);
  }
  return { long, wide, cells };
}

/** An edge eaten away: ragged bites in from the tarmac's edge (0 across, in to less), soil and grit washed into them, fading out into the sound tarmac. */
function eaten(random: Random, deep: number): { long: number, wide: number, cells: RepairCell[] } {
  const long = 1.6 + random() * 5.5;
  const rows = rowsOf(long, 0.55);
  const swell = random() * 6;
  const cells: RepairCell[] = [];
  let last: { u: number, inner: number, soil: Shade } | null = null;
  rows.forEach((u, i) => {
    const end = Math.min(1, Math.min(i, rows.length - 1 - i) / 3);
    const inner = Math.max(0.012, deep * end * (0.3 + 0.3 * Math.sin(u * 1.7 + swell) ** 2 + 0.4 * random()));
    const soil = times(SOIL, 0.78 + random() * 0.36);
    const p = { u: u - long / 2, inner, soil };
    if (last) {
      const [a, b] = [last, p];
      cells.push(
        { at: [[a.u, 0], [b.u, 0], [b.u, -b.inner * 0.62], [a.u, -a.inner * 0.62]], shade: [TURF, TURF, times(b.soil, 0.86), times(a.soil, 0.86)], fresh: false },
        { at: [[a.u, -a.inner * 0.62], [b.u, -b.inner * 0.62], [b.u, -b.inner], [a.u, -a.inner]], shade: [times(a.soil, 0.86), times(b.soil, 0.86), PLAIN, PLAIN], fresh: false },
      );
    }
    last = p;
  });
  return { long, wide: deep, cells };
}

// Where they go ---------------------------------------------------------------------------------------------------------------------------------------------

const APART = 2; // m along the road between one repair in it and the next, so they don't lie in pairs
const CLEAR = 0.15; // m between one repair and the next, or anything kept clear of
const overlaps = (a: Kept, b: Kept, by = CLEAR): boolean => a.from < b.to + by && a.to > b.from - by && a.a < b.b + by && a.b > b.a - by;

/**
 * The verge's turf grown in over both edges of the tarmac, so the edge is no ruled line: a ragged tongue of it in `share` of the metres, none longer than the metre of the
 * road's mesh it is on (so it is cut into few pieces), and none over `laid` or anything kept.
 */
export function dealTurf(random: Random, share: number, { halfWidth, length, kept }: Pick<RepairDeal, 'halfWidth' | 'length' | 'kept'>, laid: readonly Kept[]): Repair[] {
  const out: Repair[] = [];
  const all = [...kept, ...laid];
  for (const side of [-1, 1]) for (let m = 1; m + 2 < length; m++) {
    const [there, a, b, lean, skew, deep, more] = Array.from({ length: 7 }, () => random());
    if (there > share) continue;
    const [u, v] = [m + 0.02 + a * 0.2, m + 0.98 - b * 0.25];
    const inner = 0.035 + deep * deep * 0.13;
    const near = { from: u, to: v, a: side > 0 ? halfWidth - 0.17 : -halfWidth, b: side > 0 ? halfWidth : 0.17 - halfWidth };
    if (all.some((k) => overlaps(near, k, 0.02))) continue;
    const at = ([s, o]: [number, number]): [number, number] => [s, side * o];
    const [p, q]: Array<[number, number]> = [[u + (v - u) * (0.1 + lean * 0.3), halfWidth - inner], [v - (v - u) * (0.1 + skew * 0.3), halfWidth - inner * (0.7 + 0.3 * more)]];
    out.push({ ...near, kind: 'turf', cells: [{ at: [at([u, halfWidth]), at([v, halfWidth]), at(q), at(p)], shade: [TURF, TURF, THATCH, THATCH], fresh: false }] });
  }
  return out;
}

/** One kind, by its share of them. */
function pick(random: Random, kinds: Partial<Record<RepairKind, number>>): RepairKind {
  const of: RepairKind[] = ['trench', 'crossing', 'patch', 'crack'];
  let r = random() * of.reduce((t, k) => t + (kinds[k] ?? 0), 0);
  return of.find((k) => (r -= kinds[k] ?? 0) <= 0) ?? 'patch';
}

/** What a road's repairs are dealt from: its own size, what nothing is laid on, where wheels turn on it, and how hard each metre of it is worn (0 to 1). */
interface RepairDeal { halfWidth: number; length: number; kept: readonly Kept[]; turns: readonly number[]; worn(s: number): number }

/** A road's repairs and worn edges, `kind`'s number to every 100 m and one more on each side of each place its wheels turn, none over another or over anything kept. */
export function dealRepairs(random: Random, kind: WearKind, { halfWidth, length, kept, turns, worn }: RepairDeal): Repair[] {
  const out: Repair[] = [];
  const place = (shape: RepairKind, spot: () => number): void => {
    for (let go = 0; go < 14; go++) {
      const s = spot();
      const side = random() < 0.5 ? -1 : 1;
      const made = shape === 'trench' ? trench(random, kind.seam) : shape === 'crossing' ? crossing(random, halfWidth * (0.62 + random() * 0.3), kind.seam)
        : shape === 'patch' ? patch(random, kind.seam) : shape === 'crack' ? crack(random, 0.5 + random() * 0.5) : eaten(random, kind.edgeDeep * (0.55 + 0.6 * worn(s)));
      const room = halfWidth - 0.07 - made.wide;
      const mid = shape === 'edge' ? halfWidth : shape === 'crossing' ? halfWidth - 0.07 - made.wide / 2 : 0.07 + made.wide / 2 + random() * Math.max(0, room - 0.07);
      const [near, far] = shape === 'edge' ? [halfWidth - made.wide, halfWidth] : [mid - made.wide / 2, mid + made.wide / 2];
      const rect = { from: s - made.long / 2, to: s + made.long / 2, a: side > 0 ? near : -far, b: side > 0 ? far : -near };
      if (rect.from < 1 || rect.to > length - 1 || (shape !== 'edge' && near < 0)) continue;
      if (kept.some((k) => overlaps(rect, k, 0.06)) || out.some((r) => overlaps(rect, r) || (shape !== 'edge' && r.kind !== 'edge' && rect.from < r.to + APART && rect.to > r.from - APART))) continue;
      out.push({ ...rect, kind: shape, cells: made.cells.map((c) => ({ ...c, at: c.at.map(([u, v]): [number, number] => [s + u, side * (mid + v)]) })) });
      return;
    }
  };
  for (let from = 0; from < length; from += 100) {
    const within = (): number => from + random() * Math.min(100, length - from);
    const share = Math.min(1, (length - from) / 100);
    for (let n = kind.repairs * share * (0.7 + 0.6 * random()); n > random(); n--) place(pick(random, kind.kinds), within);
    // More of the eaten edge where the road bends and climbs: of two places, the harder worn.
    for (let n = kind.edges * share * (0.7 + 0.6 * random()); n > random(); n--) place('edge', () => {
      const [a, b] = [within(), within()];
      return worn(a) > worn(b) ? a : b;
    });
  }
  for (const s of turns) for (const way of [-1, 1]) place(random() < 0.6 ? 'patch' : pick(random, kind.kinds), () => s + way * (1 + random() * 20));
  return out.sort((a, b) => a.from - b.from);
}

// The roads as they lie ---------------------------------------------------------------------------------------------------------------------------------------

const offsetOf = (side: number, near: number, far: number): { a: number, b: number } => (side > 0 ? { a: -far, b: -near } : { a: near, b: far });

/** What lies on road `id`, or is let into it, that no repair may go under or over: its mouths and the ones onto it, its lines, its words, drains, grids, ford, gateways' mud and passing places. */
export function keptClear(net: Pick<RoadNetwork, 'roads'>, road: Road, layBy: LayBy | null = null): Kept[] {
  const half = road.halfWidth;
  const whole = { a: -half - 1, b: half + 1 };
  const out: Kept[] = [];
  for (const end of [0, road.length]) out.push({ from: end - 14, to: end + 14, ...whole });
  for (const m of junctionMouths(net, road)) out.push({ from: m.from - 2, to: m.to + 2, ...whole });
  for (const r of net.roads) for (const f of r.draw === 'ground' && r.junctions.some((j) => j.onto === road.id) ? r.fillets : []) out.push({ from: alongOf(road, f.x, f.z) - f.r - 2, to: alongOf(road, f.x, f.z) + f.r + 2, ...whole }); // as far as its corners' curves go: the edge is patched across them
  if (road.markings.centre === 'dashed') out.push({ from: 0, to: road.length, a: -0.1, b: 0.1 }); // its line, and the cat's eyes down it
  if (road.markings.edge) for (const side of [-1, 1]) out.push({ from: 0, to: road.length, ...offsetOf(side, half - 0.34, half + 0.1) });
  if (layBy) out.push({ from: layBy.s - layBy.length / 2 - 1, to: layBy.s + layBy.length / 2 + 1, ...offsetOf(layBy.side, half - 0.4, half + layBy.width) });
  for (const [from, to] of grown(road)) out.push({ from, to, a: -(road.strip?.half ?? 0) - 0.04, b: (road.strip?.half ?? 0) + 0.04 });
  for (const b of road.bays) out.push({ from: b.s - b.length / 2 - 0.2, to: b.s + b.length / 2 + 0.2, ...offsetOf(b.side, half - 0.36, half + b.bay) });
  if (road.id !== 'backLane') return out;
  for (const d of laneDrains(road)) out.push({ from: d.s - 0.9, to: d.s + 0.9, ...offsetOf(d.side, half - 1, half + 0.5) });
  for (const { s, facing } of laneSlows(road)) out.push({ from: Math.min(s, s + 3 * facing) - 0.3, to: Math.max(s, s + 3 * facing) + 0.3, ...whole });
  for (const g of laneGates(road)) out.push({ from: g.s - 10.5, to: g.s + 10.5, ...whole }); // the mud out of it (laneGateProps.ts `GATE_MUD`)
  const bed = fordBed(road);
  if (bed) out.push({ from: bed.from - 3.5, to: bed.to + 3.5, ...whole });
  const moor = moorStretch(road);
  for (const s of moor ? [moor.from, moor.to] : []) out.push({ from: s - 3, to: s + 3, ...whole });
  return out;
}

/** The stretches of a road grass grows down the middle of, as buildRoadMesh lays it. */
function grown(road: Road): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (const p of road.samples) {
    if (!road.strip?.rects.some(([x0, z0, x1, z1]) => p.x >= x0 && p.x <= x1 && p.z >= z0 && p.z <= z1)) continue;
    const last = out[out.length - 1];
    if (last && p.s - last[1] < 3) last[1] = p.s + 1;
    else out.push([p.s - 1, p.s + 1]);
  }
  return out;
}

/** How far along a road (x, z) is nearest. */
function alongOf(road: Pick<Road, 'samples'>, x: number, z: number): number {
  return road.samples.reduce((best, p) => (Math.hypot(p.x - x, p.z - z) < Math.hypot(best.x - x, best.z - z) ? p : best)).s;
}

/**
 * How road `id` has worn, for `buildRoadMesh`: its tone anywhere on it and its repairs, each from a stream of its own, so nothing else is dealt again. `heightAt` is the
 * ground's. Null for a road that isn't on `ROAD_WEAR`. Near a mouth, and where the road ends, its tone comes back to the plain tarmac the roads it meets have there.
 */
export function wearOf(net: Pick<RoadNetwork, 'roads' | 'road' | 'pointsAlong'>, id: string, heightAt: (x: number, z: number) => number, layBy: LayBy | null = null): RoadWear | null {
  const road = net.road(id);
  const kind = ROAD_WEAR[id];
  if (!road || !kind) return null;
  const half = road.halfWidth;
  const P: RoadSample[] = net.pointsAlong(id, { step: 1 });
  const at = (i: number): RoadSample => P[Math.max(0, Math.min(P.length - 1, i))];
  const rows = P.map((_, i) => {
    const [a, b] = [at(i - 4), at(i + 4)];
    const over = Math.max(1, b.s - a.s);
    const bend = clamp01((22 * Math.abs(Math.asin(Math.max(-1, Math.min(1, a.tz * b.tx - a.tx * b.tz))))) / over);
    const climb = clamp01(Math.abs(heightAt(b.x, b.z) - heightAt(a.x, a.z)) / over / 0.11);
    return { bend, climb };
  });
  const row = (s: number): { bend: number, climb: number } => rows[Math.max(0, Math.min(rows.length - 1, Math.round(s)))];
  const turns = [...road.bays.map((b) => b.s), ...(id === 'backLane' ? laneGates(road).map((g) => g.s) : [])];

  const random = streamFor(`roadWear:${id}`);
  const [slow, mid, quick, grit, left, right] = Array.from({ length: 6 }, () => unevenness(random));
  // Lengths of it laid in different years: each a tone of its own, met at a joint straight across.
  const laid: Array<{ to: number, tone: number }> = [];
  for (let s = 0; s < road.length;) laid.push({ to: (s += 45 + random() * 150), tone: (random() - 0.5) * 0.42 });
  const quiet: Array<[number, number]> = [[-1, 9], [road.length - 9, road.length + 1], ...keptMouths(net, road)];
  const settled = (s: number): number => Math.min(1, ...quiet.map(([from, to]) => smooth(clamp01(Math.max(from - s, s - to) / 12))));

  /** The tone at a point of the mesh's own grid, or out on a passing place past it. */
  const raw = (s: number, o: number): Shade => {
    const here = settled(s);
    if (here === 0) return PLAIN;
    const { bend, climb } = row(s);
    const out = Math.abs(o);
    let k = (laid.find((l) => s < l.to)?.tone ?? 0) + 0.12 * slow(s / 31) + 0.09 * mid(s / 11) + 0.06 * quick(s / 3.7 + 300) + 0.07 * (o < 0 ? left : right)(s / 5.3);
    const turning = turns.reduce((t, q) => Math.max(t, Math.exp(-(((s - q) / 9) ** 2))), 0);
    const track = kind.tracks.reduce((t, q) => t + Math.exp(-(((out - q) / (0.22 * half)) ** 2)), 0);
    k -= track * kind.track * (1 + 0.7 * bend + 0.4 * climb + 0.5 * turning) * (1 + 0.35 * slow(s / 17 + 500));
    k += 0.14 * Math.exp(-((out / (0.2 * half)) ** 2));
    const tarmac = half + bayWidening(road, s, o > 0 ? -1 : 1);
    const edge = clamp01(1 - (tarmac - out) / 0.5) * clamp01(0.68 + 0.5 * grit(s / 4.1 + (o < 0 ? 0 : 400)));
    const washed = edge * (0.58 + 0.5 * bend + 0.35 * climb);
    return mix(PLAIN, mix(times(PLAIN, 1 + k), SOIL, Math.min(0.85, washed)), here);
  };
  const step = (2 * half) / (kind.cols - 1);
  const tone = (s: number, o: number): Shade => {
    const i = Math.max(0, Math.min(P.length - 2, Math.floor(s)));
    const f = clamp01((s - P[i].s) / (P[i + 1].s - P[i].s));
    if (Math.abs(o) >= half) return f ? mix(raw(P[i].s, o), raw(P[i + 1].s, o), f) : raw(P[i].s, o);
    const c = Math.min(kind.cols - 2, Math.floor((o + half) / step));
    const g = (o + half) / step - c;
    const line = (q: number): Shade => mix(raw(q, c * step - half), raw(q, (c + 1) * step - half), g);
    return f ? mix(line(P[i].s), line(P[i + 1].s), f) : line(P[i].s); // as the mesh shows it between its points, so what laps it is the same
  };
  const worn = (s: number): number => Math.max(row(s).bend, row(s).climb);
  const deal = { halfWidth: half, length: road.length, kept: keptClear(net, road, layBy), turns, worn };
  const repairs = dealRepairs(streamFor(`roadRepairs:${id}`), kind, deal);
  return { cols: kind.cols, tone, repairs: [...repairs, ...dealTurf(streamFor(`roadTurf:${id}`), kind.turf, deal, repairs)] };
}

/** Where other roads open onto it, m along it: [from, to] of each mouth. */
function keptMouths(net: Pick<RoadNetwork, 'roads'>, road: Road): Array<[number, number]> {
  const meshed = junctionMouths(net, road).map((m): [number, number] => [m.from, m.to]);
  const painted = net.roads.filter((r) => r.draw === 'ground' && r.junctions.some((j) => j.onto === road.id) && !mouthsOf(r).length && r.fillets.length).map((r): [number, number] => {
    const ss = r.fillets.map((f) => alongOf(road, f.x, f.z));
    const r0 = Math.max(...r.fillets.map((f) => f.r));
    return [Math.min(...ss) - r0, Math.max(...ss) + r0];
  });
  return [...meshed, ...painted];
}
