// Between the street's buildings and its pavement (#1537): where the pavement's back edge is at any x along the street, how far the street is turned there, and the
// paving from each front to that edge. The street bends and the buildings stand square to the map, so what runs from one to the other ends at the pavement's edge at
// its own x, its end cut to the angle. The front gardens' hedges (#1528) run along the same edge. Pure: no Three.js, no DOM.

import { frontDoorX, houseToWorld } from './houseGarden.ts';
import { BENCH_PAD } from './streetCastings.ts';
import type { VillageShape } from './village.ts';

type Street = Pick<VillageShape, 'road' | 'curb' | 'eastward'>;

/** The z of the back edge of the pavement at `x`, on the street's south side or its north: the drawn edge itself, straight between the street's samples (roadMesh.ts `roadStrip`). */
export function pavementEdgeAt(S: Street, x: number, south: boolean): number {
  const off = (south === S.eastward ? 1 : -1) * S.curb; // positive is the right of the way the street runs
  const at = (i: number): { x: number, z: number } => ({ x: S.road[i].x - S.road[i].tz * off, z: S.road[i].z + S.road[i].tx * off });
  const way = S.eastward ? 1 : -1;
  let [lo, hi] = [0, S.road.length - 1]; // the edge runs on along x all the way: its tightest bend is many times the street's width
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if ((at(mid).x - x) * way <= 0) lo = mid;
    else hi = mid;
  }
  const [a, b] = [at(lo), at(hi)];
  const t = Math.min(1, Math.max(0, (x - a.x) / (b.x - a.x)));
  return a.z + (b.z - a.z) * t;
}

/** How far the street is turned from square to the map at `x`, as a `rotation.y`: what stands at the pavement (the phone box, the bus shelter, a bench) is turned by it, to stand along the kerb. */
export function streetTurnAt(S: Street, x: number): number {
  const p = S.road.reduce((best, q) => (Math.abs(q.x - x) < Math.abs(best.x - x) ? q : best));
  const way = S.eastward ? 1 : -1;
  return Math.atan2(-p.tz * way, p.tx * way);
}

/** A piece of paving before a building: `minX` to `maxX`, from `from` (a z, by the building's front) to `to(x)` (a z, towards the street), and whether that is the pavement's edge (`meets`). */
export interface FrontPaving { id: string; part: 'terrace' | 'path'; minX: number; maxX: number; from: number; to(x: number): number; meets: boolean }

/** m: how deep the paving is before each kind of front, or as far as the pavement where that is nearer; a path runs on across the rest of a deeper garden. */
const TERRACE = { pub: 7, shop: 5, cottage: 3 } as const;
/** m: how far a terrace runs past each end of its building and in under its front, a path's half width, and how far it starts back in its terrace. */
const PAVED = { past: 0.3, under: 0.1, half: 0.8, lap: 0.1 };

/** The paving from each building on the street to its pavement: a terrace along the front and, where the building stands well back, a path from its door across the rest. */
export function frontPaving(S: Street & Pick<VillageShape, 'buildings'>): FrontPaving[] {
  return S.buildings.flatMap((b): FrontPaving[] => {
    if (b.kind === 'garage') return [];
    const south = Math.cos(b.yaw) < 0; // on the south side, its front to the north
    const face = south ? -1 : 1;
    const front = south ? b.outer.minZ : b.outer.maxZ;
    const edge = (x: number): number => pavementEdgeAt(S, x, south);
    const gap = (x: number): number => (edge(x) - front) * face;
    const deep = TERRACE[b.kind];
    const [minX, maxX] = [b.outer.minX - PAVED.past, b.outer.maxX + PAVED.past];
    const out: FrontPaving[] = [{ id: b.id, part: 'terrace', minX, maxX, from: front - face * PAVED.under, to: (x) => front + face * Math.min(gap(x), deep), meets: Math.max(gap(minX), gap(maxX)) <= deep }];
    const door = 'door' in b && typeof b.door === 'object' ? b.door.x : houseToWorld(b, frontDoorX(b), 0).x; // a cottage's `door` is its paint, and its place is its design's
    if (gap(door) > deep + 0.2) out.push({ id: b.id, part: 'path', minX: door - PAVED.half, maxX: door + PAVED.half, from: front + face * (deep - PAVED.lap), to: edge, meets: true });
    return out;
  });
}

/** m: how far the paving before a building goes in under the pavement's edge, and how far below its top. */
export const UNDER_PAVEMENT = { in: 0.04, below: 0.006 };

/** How many rows, about a metre each, a piece of paving is drawn in from its building to its end; where it `meets` the pavement the last comes up to it. */
export const pavingRows = (p: FrontPaving): number => Math.max(1, Math.ceil(Math.max(Math.abs(p.to(p.minX) - p.from), Math.abs(p.to(p.maxX) - p.from))));

/**
 * How far over the ground a piece of paving is drawn at (x, z) (villageProps.ts `groundPatch`), and what the physics ground is raised by for it (#1562): `lift` on it, and
 * over its last row, where it `meets` the pavement, up to `kerb`. `off` is how far (x, z) is outside it, where the lift is its nearest edge's, and `past` how far beyond its end.
 */
export function pavingLiftAt(p: FrontPaving, x: number, z: number, lift: number, kerb: number): { off: number, past: number, lift: number } {
  const at = Math.min(p.maxX, Math.max(p.minX, x));
  const end = p.to(at);
  const way = end > p.from ? 1 : -1;
  const [long, out] = [(end - p.from) * way, (z - p.from) * way];
  const t = p.meets ? Math.min(1, Math.max(0, (out / long) * pavingRows(p) - pavingRows(p) + 1)) : 0;
  return { off: Math.hypot(x - at, Math.max(-out, 0, out - long)), past: out - long, lift: lift + (kerb - lift) * t };
}

/** How far over the ground the far bench's pad is drawn `out` m behind the pavement's back edge (villageProps.ts `benchPad`): `kerb` where it comes out from under the pavement, up to `lift`. */
export const benchPadLift = (out: number, lift: number, kerb: number): number => kerb + (lift - kerb) * Math.max(0, Math.min(1, out / 0.3));

/** The far bench's pad at (x, z), as `pavingLiftAt` gives a piece of paving (#1566): how far outside it, how far past its end at the pavement, and its lift there. */
export function benchPadAt(S: Street & Pick<VillageShape, 'v'>, x: number, z: number, lift: number, kerb: number): { off: number, past: number, lift: number } {
  const { half, deep } = BENCH_PAD;
  const at = Math.max(S.v.farBench.x - half, Math.min(S.v.farBench.x + half, x));
  const out = pavementEdgeAt(S, at, false) - z;
  return { off: Math.hypot(x - at, Math.max(-out, 0, out - deep)), past: -out, lift: benchPadLift(out, lift, kerb) };
}
