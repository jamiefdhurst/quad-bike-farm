// A house's own frame in the village (x along its front, z out from it) and the hedges round its gardens, as numbers. Under village.ts, which lays the paving
// before each house from them (#1562) as well as handing them on. Pure: no Three.js, no DOM.

import type { Bounds } from './polygons.ts';
import { FOOTWAY } from './laneFootway.ts';

/** What a house's gardens are laid out from. */
export interface GardenHouse { x: number; z: number; halfX: number; halfZ: number; yaw?: number | null; kind?: string; design?: string; approach?: boolean; plot?: { minZ: number, maxZ: number } | null }

/** A garden hedge box in its house's own frame. */
export interface GardenHedge { part: string; x: number; z: number; w: number; d: number; h: number; /** its height at its end by the lane, where that isn't `h` */ front?: number }

/** Where a house's front door is along its front (its own x), by design: what the front garden's gate and path line up with (villageHouses.ts draws the door there). */
export function frontDoorX(b: { design?: string, halfX: number }): number {
  if (b.design === 'gabled') return b.halfX * 0.48;
  if (b.design === 'bungalow') return b.halfX * 0.4 - 0.5;
  return 0;
}

/** m: how far a lane house's front hedge runs in behind its gatepost's middle, so no light shows between them (#1516). */
const HEDGE_TO_POST = 0.07;

/** A lane house's front garden: its hedge `depth` m out from the front wall, running `reach` m either side of the door and stopping `gap` m short of it for the gate. */
export const FRONT_GARDEN = { depth: 8.5, reach: 11.5, gap: 0.9 };

/** A lane house's front path in its own frame: flags `half` m either side of `x`, from `from` to `to` out from the house, and how far over the ground their tops are, `lift(z)`, with how much of that is the climb to the footway, `up(z)`. */
export interface FrontPath { x: number; half: number; from: number; to: number; flags: number; up(z: number): number; lift(z: number): number }

/** m: a flag's top over the ground it is laid on. */
const FLAG_TOP = 0.035;

/** The flagged path from a lane house's doorstep through its gate and on over the verge to the lane's footway, `way` (#1520), whose height its last metre and a half comes up to; only to the gate where there is none. */
export function frontPath(b: Pick<GardenHouse, 'x' | 'halfX' | 'halfZ' | 'design'>, way: { box: Bounds } | null | undefined): FrontPath {
  const from = b.halfZ + 0.8;
  const to = way ? b.x - way.box.maxX : from + Math.floor((FRONT_GARDEN.depth - 0.8) / 1.0);
  const up = (z: number): number => (way ? (FOOTWAY.lift - 0.045) * Math.max(0, 1 - (to - z) / 1.5) : 0);
  return { x: frontDoorX(b), half: 0.55, from, to, flags: Math.round(to - from), up, lift: (z) => FLAG_TOP + up(z) };
}

/** A point of the world in a building's own frame: `houseToWorld` the other way. */
export function worldToHouse(b: { x: number, z: number, yaw?: number | null }, x: number, z: number): { x: number, z: number } {
  const c = Math.cos(b.yaw ?? 0);
  const s = Math.sin(b.yaw ?? 0);
  return { x: (x - b.x) * c - (z - b.z) * s, z: (x - b.x) * s + (z - b.z) * c };
}

/** A point of a building's own frame (x along its front, z out from it) in the world, turned by its `yaw` as the house's group is. */
export function houseToWorld(b: { x: number, z: number, yaw?: number | null }, lx: number, lz: number): { x: number, z: number } {
  const c = Math.cos(b.yaw ?? 0);
  const s = Math.sin(b.yaw ?? 0);
  return { x: b.x + lx * c + lz * s, z: b.z - lx * s + lz * c };
}

/**
 * The hedges of a house's gardens (#1084), in its own frame: boxes { part, x, z, w, d, h } (`w` along its front, `d` out from it, `h` tall). A garden at the
 * back `depth` deep with a hedge down each side and across the end, but none for the small farm's farmhouse: its yard wall stands 4 m behind it and is the
 * garden's boundary. A lane house's hedges go all round its `laneGardenBox`, so none runs into the next plot or through the neighbour's hedge.
 */
export function gardenHedges(b: GardenHouse, depth: number): GardenHedge[] {
  const lane = laneGardenBox(b, depth);
  if (lane) {
    // Shut in all round (#1516): the front hedge between the plot's ends, but for the gate, and the back one run the garden's whole width, and the sides between them,
    // their ends 5 cm into both and their outer faces 1.5 cm inside the ends', so no two faces share a plane. A side falls from the back's height to the front's.
    const { minX, maxX, minZ, maxZ } = lane;
    const doorX = frontDoorX(b);
    const out: GardenHedge[] = [minX + 0.415, maxX - 0.415].map((x) => ({ part: 'side', x, z: (minZ + maxZ) / 2, w: 0.8, d: maxZ - minZ - 1.5, h: BACK_HEDGE, front: FRONT_HEDGE }));
    out.push({ part: 'back', x: (minX + maxX) / 2, z: minZ + 0.4, w: maxX - minX, d: 0.8, h: BACK_HEDGE });
    for (const [from, to] of [[minX, doorX - FRONT_GARDEN.gap - HEDGE_TO_POST], [doorX + FRONT_GARDEN.gap + HEDGE_TO_POST, maxX]]) {
      out.push({ part: 'front', x: (from + to) / 2, z: maxZ - 0.4, w: to - from, d: 0.8, h: FRONT_HEDGE });
    }
    return out;
  }
  if (b.kind === 'farmhouse') return [];
  const back = -b.halfZ;
  const out = [-1, 1].map((sx): GardenHedge => ({ part: 'side', x: sx * (b.halfX + 0.9), z: back - (depth - 1) / 2, w: 0.8, d: depth + 1, h: 1.5 }));
  out.push({ part: 'back', x: 0, z: back - depth, w: b.halfX * 2 + 2.8, d: 0.8, h: 1.62 });
  return out;
}

/** m: how tall a lane house's hedge is at the back and, low enough to see the house over, along the lane. */
const BACK_HEDGE = 1.6;
const FRONT_HEDGE = 1.3;

/**
 * A lane house's whole garden to its hedges' outer faces, in its own frame (#1516): `FRONT_GARDEN.reach` either side of the door or to the end of its `plot` (a world
 * { minZ, maxZ } along the lane, which its front faces with a quarter turn), `depth` m behind it and out to the front hedge. Null for any house but the lane's three.
 */
export function laneGardenBox(b: GardenHouse, depth: number): Bounds | null {
  if (!b.approach || b.design === 'farmhouse' || b.kind === 'farmhouse' || b.kind === 'barn') return null;
  const doorX = frontDoorX(b);
  let [lo, hi] = [-Infinity, Infinity];
  if (b.plot) {
    // The plot's ends along the lane in the house's own x: a quarter turn maps world z onto its x, one way or the other.
    const s = -Math.sin(b.yaw ?? 0);
    [lo, hi] = [(b.plot.minZ - b.z) * s, (b.plot.maxZ - b.z) * s].sort((p, q) => p - q);
  }
  const { depth: front, reach } = FRONT_GARDEN;
  return { minX: Math.max(lo, doorX - reach), maxX: Math.min(hi, doorX + reach), minZ: -b.halfZ - depth - 0.4, maxZ: b.halfZ + front + 0.4 };
}

/** A garden hedge box's four corners in the world, [x, z] each. */
export function hedgeCorners(b: { x: number, z: number, yaw?: number | null }, p: { x: number, z: number, w: number, d: number }): number[][] {
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, k]) => {
    const w = houseToWorld(b, p.x + (i * p.w) / 2, p.z + (k * p.d) / 2);
    return [w.x, w.z];
  });
}
