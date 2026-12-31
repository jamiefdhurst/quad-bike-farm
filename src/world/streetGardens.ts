// The gardens of the twelve houses on the village street (#1528), as numbers in each house's own frame (x along its front, z out from it to the street): a hedge down each side
// and across the back, a low front of its own kind along the pavement's back edge, whatever the angle (villageFronts.ts), a gate opposite each path, the ground's kinds and the
// bins. streetGardenProps.ts draws it, villagePlaces.ts and farmPlacement.ts list it. The lane's three gardens are laneGardens.ts's. Pure: no Three.js.

import type { Bounds } from './polygons.ts';
import { frontDoorX, gardenHedges, houseToWorld, type GardenHedge, type GardenHouse } from './houseGarden.ts';
import type { VillageShape } from './village.ts';
import { pavementEdgeAt, type FrontPaving } from './villageFronts.ts';
import type { GardenStyle, GardenThing } from './laneGardens.ts';

/** What a garden has along the pavement: a drystone wall, a brick one with a coping, a clipped hedge, a picket fence or iron railings on a kerb. */
export type FrontKind = 'stone' | 'brick' | 'hedge' | 'picket' | 'railings';

/** m: how high and how thick each front is, and how wide its gateposts are. */
export const FRONTS: Record<FrontKind, { h: number, thick: number, post: number }> = {
  stone: { h: 0.72, thick: 0.34, post: 0.44 }, brick: { h: 0.66, thick: 0.23, post: 0.34 }, hedge: { h: 1.05, thick: 0.6, post: 0.14 },
  picket: { h: 0.92, thick: 0.1, post: 0.12 }, railings: { h: 1.08, thick: 0.24, post: 0.12 },
};

type Street = Pick<VillageShape, 'road' | 'curb' | 'eastward' | 'gardenDepth'>;
type Home = GardenHouse & { id: string };

/** A piece of a front, straight between two points of its line: its middle, its half length and half thickness, and how far it is turned (a `rotation.y`) in the house's frame. */
export interface FrontPiece { x: number; z: number; hx: number; hz: number; turn: number }
/** A gate in a front: its middle on the line, its posts' middles, and how far it is turned. */
export interface FrontGate { x: number; z: number; turn: number; posts: Array<{ x: number, z: number }> }

/** A street house's garden. */
export interface StreetGarden {
  kind: FrontKind; style: GardenStyle;
  /** The ground between its hedges, its far edge the furthest its front goes. */
  inner: Bounds; house: Bounds;
  /** The z of the pavement's back edge and of the middle of the front at x. */
  edge(x: number): number; line(x: number): number;
  hedges: GardenHedge[];
  /** The front's stretches between its ends and its gates, from x to x. */
  runs: Array<[number, number]>;
  pieces: FrontPiece[]; gates: FrontGate[];
  /** The paving before the door that is already there (villageFronts.ts), and the paths to a terrace's other gates. */
  terrace: Bounds; paths: Array<{ minX: number, maxX: number, own: boolean }>;
  /** Where there is a bed along the front, and the one along the back hedge. */
  frontBed: [number, number]; backBed: Bounds;
  /** Where the lawn is cut back round each gully behind the house. */
  bare: Bounds[];
  /** The paving round the front corner to the bins, carried on from the door's; none by a terrace, whose bins stand on that. */
  apron: Bounds[]; bins: GardenThing[]; shed: GardenThing | null;
}

/** m: how far a front stands back from the pavement, a hand's width. */
const OFF_PAVEMENT = 0.1;
/** m: a side hedge's width, how far its near face is from the wall, and from it on the side you walk round, past the bins. */
const SIDE = { w: 0.8, near: 0.5, walk: 2.1, bare: 1.35 };
const HEDGE = { side: 1.5, back: 1.62 };
/** m: how deep the paving by the door is and how far it runs past the house's ends (villageFronts.ts `frontPaving`), and a path's half width there. */
const PAVED = { deep: 3, past: 0.3, half: 0.8 };
/** m: how deep the beds are along the front and the back hedge, and how far the ground runs in under a hedge. */
export const STREET_BED = { front: 0.85, back: 0.9, under: 0.2 };
/** m: how long a piece of a front is at most, so it follows the pavement's bend; a hedge's are longer, as nothing listed as a hedge is under two. */
const PIECE = { wall: 1.6, hedge: 3 };
/** m: the paving by a door is a sheet laid over the ground, so the lawn runs in under its edge by this, or you saw the field between them. */
const LAP = 0.08;
/** m: the lawn is cut back round a downpipe's gully (villageKit.ts): its middle in from the house's corner and out from its back wall, and half as wide. */
const GULLY = { in: 0.2, out: 0.25, half: 0.2 };

/** Each house's own: its front, the side you walk round by (its own x), and its colours. No two neighbours have the same front. */
const OWN: Record<string, { kind: FrontKind; side: 1 | -1; style: GardenStyle }> = {
  n1: { kind: 'picket', side: 1, style: { bedding: 0, blossom: ['#d0608a', null, '#e9e2ee'], lids: ['#2d5fa8', '#25552c'] } },
  n2: { kind: 'stone', side: -1, style: { bedding: 2, blossom: ['#8a5fb0', null, '#e8d9c0'], lids: ['#5d3f2a', '#25552c'] } },
  n3: { kind: 'brick', side: 1, style: { bedding: 1, blossom: [null, '#c9584c', '#e9e2ee'], lids: ['#2d5fa8', '#5d3f2a'] } },
  n4: { kind: 'hedge', side: -1, style: { bedding: 3, blossom: ['#d8b13a', null], lids: ['#25552c', '#2d5fa8'] } },
  n5: { kind: 'brick', side: 1, style: { bedding: 0, blossom: ['#e8d9c0', '#d0608a', null], lids: ['#2d5fa8', '#25552c'] } },
  n6: { kind: 'railings', side: -1, style: { bedding: 2, blossom: [null, '#8a5fb0'], lids: ['#2d5fa8', '#5d3f2a'] } },
  n7: { kind: 'hedge', side: 1, style: { bedding: 1, blossom: ['#c9584c', null], lids: ['#5d3f2a', '#2d5fa8'] } },
  s1: { kind: 'hedge', side: 1, style: { bedding: 2, blossom: ['#e9e2ee', null], lids: ['#25552c', '#5d3f2a'] } },
  s2: { kind: 'brick', side: -1, style: { bedding: 3, blossom: ['#d0608a', null, '#d8b13a'], lids: ['#2d5fa8', '#25552c'] } },
  s3: { kind: 'picket', side: -1, style: { bedding: 0, blossom: ['#8a5fb0', '#e8d9c0', null], lids: ['#5d3f2a', '#2d5fa8'] } },
  s4: { kind: 'stone', side: 1, style: { bedding: 1, blossom: [null, '#e9e2ee', '#c9584c'], lids: ['#2d5fa8', '#25552c'] } },
  s5: { kind: 'brick', side: 1, style: { bedding: 2, blossom: ['#d8b13a', null, '#8a5fb0'], lids: ['#25552c', '#2d5fa8'] } },
};

const box = (minX: number, maxX: number, minZ: number, maxZ: number): Bounds => ({ minX, maxX, minZ, maxZ });

/** The local x of each door of a terrace of three (villageHouses.ts draws them there). */
export const terraceDoors = (halfX: number): number[] => [0, 1, 2].map((h) => -halfX + ((halfX * 2) / 3) * (h + 0.5) + 1.5);

/** The garden of a house on the street, or null for any other house. */
export function streetGarden(S: Street, b: Home): StreetGarden | null {
  const own = OWN[b.id];
  if (!own || b.approach || b.kind !== 'cottage') return null;
  const { kind, side, style } = own;
  const { h, thick, post } = FRONTS[kind];
  const south = Math.cos(b.yaw ?? 0) < 0;
  const edge = (x: number): number => Math.abs(pavementEdgeAt(S, houseToWorld(b, x, 0).x, south) - b.z);
  const slope = (x: number): number => edge(x + 0.5) - edge(x - 0.5);
  const line = (x: number): number => edge(x) - (OFF_PAVEMENT + thick / 2) * Math.hypot(1, slope(x));
  const turnAt = (x: number): number => -Math.atan(slope(x));

  const depth = S.gardenDepth(b);
  const back = -b.halfZ - depth;
  const terraced = b.design === 'terrace';
  const reach = (s: number): number => b.halfX + (s !== side ? SIDE.near : terraced ? SIDE.bare : SIDE.walk);
  const inner = box(-reach(-1), reach(1), back + 0.4, 0);
  inner.maxZ = Math.max(line(inner.minX), line(inner.maxX), line((inner.minX + inner.maxX) / 2));
  // The sides run from in the back hedge into the front, which goes across their ends; they come down to its height, or to a low hedge's over a wall.
  const hedges = [-1, 1].map((s): GardenHedge => {
    const x = s * (reach(s) + SIDE.w / 2);
    const to = Math.min(line(x - SIDE.w / 2), line(x + SIDE.w / 2)) + 0.01; // its box ends in the front all across, however that is turned
    return { part: 'side', x, z: (back + to) / 2, w: SIDE.w, d: to - back, h: HEDGE.side, front: Math.max(h - 0.03, 0.98) };
  });
  const [endL, endR] = [-reach(-1) - SIDE.w - 0.02, reach(1) + SIDE.w + 0.02];
  hedges.push({ part: 'back', x: (endL + endR) / 2, z: back, w: endR - endL, d: 0.8, h: HEDGE.back });

  // A gate opposite the path to the door; s5's outer two doors have one each of their own, where n6's share the paving along the front.
  const doors = [frontDoorX(b), ...(b.id === 's5' ? terraceDoors(b.halfX).filter((_, i) => i !== 1) : [])].sort((p, q) => p - q);
  const paths = doors.map((x) => ({ minX: x - PAVED.half, maxX: x + PAVED.half, own: x !== frontDoorX(b) }));
  const off = PAVED.half + post / 2 + 0.005;
  const gates = doors.map((x): FrontGate => ({ x, z: line(x), turn: turnAt(x), posts: [-1, 1].map((s) => ({ x: x + s * off, z: line(x + s * off) })) }));
  const ends = [endL, ...doors.flatMap((x) => [x - off, x + off]), endR];
  const runs: Array<[number, number]> = [];
  for (let i = 0; i < ends.length; i += 2) runs.push([ends[i], ends[i + 1]]);
  const pieces = runs.flatMap(([from, to]) => {
    const xs = along(from, to, kind === 'hedge' ? PIECE.hedge : PIECE.wall);
    return xs.slice(1).map((x1, i): FrontPiece => {
      const x0 = xs[i];
      const [z0, z1] = [line(x0), line(x1)];
      return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, hx: Math.hypot(x1 - x0, z1 - z0) / 2 + 0.02, hz: thick / 2, turn: -Math.atan2(z1 - z0, x1 - x0) };
    });
  });

  // Two bins a door: on flags by the house's front corner, or against a terrace's front between each door and its window.
  const front = b.halfZ;
  const apron: Bounds[] = [];
  const bins: GardenThing[] = [];
  if (terraced) {
    for (const door of terraceDoors(b.halfX)) for (const dx of [-2.05, -1.37]) bins.push({ kind: 'wheelie bin', x: door + dx, z: front + 0.5, yaw: 0, hx: 0.29, hz: 0.4 });
  } else {
    const strip = (from: number, z0: number, z1: number): Bounds => (side > 0 ? box(b.halfX + from, b.halfX + 1.4, z0, z1) : box(-b.halfX - 1.4, -b.halfX - from, z0, z1));
    apron.push(strip(0.02, front - 2.15, front - 0.1), strip(PAVED.past, front - 0.1, front + PAVED.deep));
    for (const dz of [-1.74, -0.96]) bins.push({ kind: 'wheelie bin', x: side * (b.halfX + 0.47), z: front + dz, yaw: (side * Math.PI) / 2, hx: 0.4, hz: 0.29 });
  }
  // The bed along the front is on the side away from the walk, up to its gate; the back hedge's is a part of its length, clear of the shed.
  const first = side > 0 ? doors[0] : doors[doors.length - 1];
  const frontBed: [number, number] = side > 0 ? [inner.minX - STREET_BED.under, first - off - 0.1] : [first + off + 0.1, inner.maxX + STREET_BED.under];
  const plain = b.design === undefined;
  const backBed = box(inner.minX - STREET_BED.under, plain ? b.halfX - 3.2 : b.halfX * 0.35, inner.minZ - STREET_BED.under, inner.minZ + STREET_BED.back);
  return {
    kind, style, inner, house: box(-b.halfX, b.halfX, -b.halfZ, b.halfZ), edge, line, hedges, runs, pieces, gates,
    terrace: box(-b.halfX - PAVED.past, b.halfX + PAVED.past, front - 0.1, front + PAVED.deep), paths, frontBed, backBed, apron, bins,
    bare: b.design === 'thatched' ? [] : [-1, 1].map((s) => { const x = s * (b.halfX - GULLY.in); return box(x - GULLY.half, x + GULLY.half, -b.halfZ - GULLY.out - GULLY.half, -b.halfZ); }),
    shed: plain && depth >= 4 ? { kind: 'shed', x: b.halfX - 1.4, z: -b.halfZ - depth * 0.6, yaw: 0, hx: 1.1, hz: 0.85 } : null,
  };
}

/** The hedges of any house's gardens in its own frame: a street house's are its garden's, and any other's `gardenHedges`. */
export function homeHedges(S: Street, b: Home): GardenHedge[] {
  return streetGarden(S, b)?.hedges ?? gardenHedges(b, S.gardenDepth(b));
}

/** The paths to a terrace's own gates, besides the one it has (villageFronts.ts `frontPaving`), as that lays them. */
export function gardenPaths(S: Street & Pick<VillageShape, 'buildings'>): FrontPaving[] {
  return S.buildings.flatMap((b): FrontPaving[] => {
    const g = b.kind === 'cottage' ? streetGarden(S, b) : null;
    if (!g) return [];
    const south = Math.cos(b.yaw) < 0;
    return g.paths.filter((p) => p.own).map((p) => {
      const [minX, maxX] = [houseToWorld(b, p.minX, 0).x, houseToWorld(b, p.maxX, 0).x].sort((q, r) => q - r);
      return { id: b.id, part: 'path', minX, maxX, from: houseToWorld(b, 0, g.terrace.maxZ - 0.1).z, to: (x) => pavementEdgeAt(S, x, south), meets: true };
    });
  });
}

/** The paving round each house's corner to its bins, as `frontPaving` lays the door's. */
export function gardenAprons(S: Street & Pick<VillageShape, 'buildings'>): FrontPaving[] {
  return S.buildings.flatMap((b): FrontPaving[] => (b.kind === 'cottage' ? streetGarden(S, b)?.apron ?? [] : []).map((r) => {
    const [p, q] = [houseToWorld(b, r.minX, r.minZ), houseToWorld(b, r.maxX, r.maxZ)];
    return { id: b.id, part: 'terrace', minX: Math.min(p.x, q.x), maxX: Math.max(p.x, q.x), from: p.z, to: () => q.z, meets: false };
  }));
}

/** All the paving in the gardens besides what is before every front (`frontPaving`): what is drawn, and what the physics ground is raised under (#1562). */
export const gardenPaving = (S: Street & Pick<VillageShape, 'buildings'>): FrontPaving[] => [...gardenPaths(S), ...gardenAprons(S)];

/** From `from` to `to` in equal steps of `step` m at the most. */
export function along(from: number, to: number, step: number): number[] {
  const n = Math.max(1, Math.ceil((to - from) / step));
  return Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);
}

/** The z the lawn runs to at x: under the front, or to the bed along it. `at` is an x in the same stretch, which says whether the bed is there. */
export function lawnTo(g: StreetGarden, x: number, at = x): number {
  return g.line(x) - (at > g.frontBed[0] && at < g.frontBed[1] ? STREET_BED.front : 0);
}

/** The paving that is there, as far in from its edges as the lawn runs under them. */
export function paved(g: StreetGarden): Bounds[] {
  const { minX, maxX, minZ, maxZ } = g.terrace;
  return [
    box(minX + LAP, maxX - LAP, minZ, maxZ - LAP), ...g.paths.map((p) => box(p.minX + LAP, p.maxX - LAP, maxZ - LAP - 0.01, Infinity)),
    ...g.apron.map((r) => (r.maxX > g.house.maxX ? { ...r, maxX: r.maxX - LAP } : { ...r, minX: r.minX + LAP })).map((r, i) => (i ? { ...r, maxZ: r.maxZ - LAP } : { ...r, minZ: r.minZ + LAP })),
  ];
}

/** What the ground is at (x, z) of a street garden, short of its front bed: null under the house, its paving or past the hedges. */
export function streetGround(g: StreetGarden, x: number, z: number): 'lawn' | 'bed' | 'flags' | null {
  const within = (r: Bounds): boolean => x > r.minX && x < r.maxX && z > r.minZ && z < r.maxZ;
  if (within(g.house)) return null;
  if (paved(g).some(within)) return 'flags';
  if (g.bare.some(within)) return null;
  if (within(g.backBed)) return 'bed';
  const m = STREET_BED.under;
  if (x < g.inner.minX - m || x > g.inner.maxX + m || z < g.inner.minZ - m || z > g.line(x)) return null;
  return z > lawnTo(g, x) ? 'bed' : 'lawn';
}
