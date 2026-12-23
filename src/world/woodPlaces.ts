// Where Hollow Wood's fittings stand (#1229), pure: no Three.js. The trail's roots and the log to hop lie across it where the wood dealt them
// (woods.ts `createWoods`), the way-marker posts stand along it, and the marker at its start looks back up the lead-in; the woodpile's lean-to, its
// stack and the chopping block stand where the layout puts its scenery (`layout.logYard.scenery`); the veteran oak stands in its glade. Their builders
// (trailProps.ts, logYardProps.ts, woodsProps.ts) read the sizes and turns here, and `woodThings` hands the same to the placement list.

import { oakTrunk, OAK_SCALE } from './fieldLandmarks.ts';
import type { KitThing } from './yardPlaces.ts';

export const POST_BAND = 0.114; // m: the blue band round a way-marker post

/** The marker's size in metres (the post's face, its bands and plate), which the lettering's boxes are checked against (tests/trailMarkers.test.js). */
export const MARKER = {
  w: 0.26, d: 0.14, h: 1.2, below: 0.15, // the post: its face is w by h, and it is set `below` m into the ground
  name: { lines: ['FERN', 'TRAIL'], box: [0.04, 0.4] }, // the routed name, as fractions of the face's height from the top
  band: { y: 0.62, h: POST_BAND }, // the blue band's middle, above the ground
  plate: { w: 0.19, h: 0.07, y: 0.43, text: 'Two-wheelers' }, // no longer than a hand
};

/** m: half a way-marker post's side, as its collider stands. */
export const WAY_POST_HALF = 0.055;

/** The way the marker's face looks: towards the lead-in point 5 m up it towards the gate, which is where you come from. */
export function faceYaw(x: number, z: number, leadIn: readonly (readonly number[])[]): number {
  let best: { d: number, x: number, z: number, dx?: number, dz?: number, len?: number } = { d: Infinity, x: leadIn[0][0], z: leadIn[0][1] };
  for (let i = 0; i + 1 < leadIn.length; i++) {
    const [ax, az] = leadIn[i];
    const [bx, bz] = leadIn[i + 1];
    const len2 = (bx - ax) ** 2 + (bz - az) ** 2 || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / len2));
    const px = ax + (bx - ax) * t;
    const pz = az + (bz - az) * t;
    const d = Math.hypot(px - x, pz - z);
    if (d < best.d) best = { d, x: px, z: pz, dx: ax - bx, dz: az - bz, len: Math.sqrt(len2) };
  }
  const k = best.len ? 5 / best.len : 0; // towards the start of the lead-in, the gate
  return Math.atan2(best.x + (best.dx ?? 0) * k - x, best.z + (best.dz ?? 0) * k - z);
}

/** The woodpile's lean-to as the layout places it: its middle, its turn, and its length along the hedge and depth from it, m. */
export interface LeanTo { x: number; z: number; yaw: number; length: number; depth: number }

/** m: half a lean-to post's side. */
export const LEAN_TO_POST = 0.07;

/** The log stack under the lean-to, in its frame: how far from the middle towards the front (`z`), and its width and height, m. */
export function logStack(leanTo: Pick<LeanTo, 'length' | 'depth'>): { z: number, w: number, h: number } {
  return { z: -leanTo.depth / 2 + 0.95, w: leanTo.length - 0.7, h: 1.55 };
}

/** A box on the ground: `hx` by `hz` either side of (x, z), turned `turn`. */
export interface GroundBox { x: number; z: number; hx: number; hz: number; turn: number }

/** The woodpile's colliders on the ground: the stack, the lean-to's four posts and the chopping block (`block` at its place). */
export function logYardBoxes(leanTo: LeanTo, block: { x: number, z: number }): { stack: GroundBox, posts: GroundBox[], block: GroundBox } {
  const cos = Math.cos(leanTo.yaw);
  const sin = Math.sin(leanTo.yaw);
  const at = (lx: number, lz: number): [number, number] => [leanTo.x + lx * cos + lz * sin, leanTo.z - lx * sin + lz * cos];
  const L = leanTo.length;
  const D = leanTo.depth;
  const s = logStack(leanTo);
  const [sx, sz] = at(0, s.z - 0.2);
  const posts = [[-L / 2, -D / 2], [L / 2, -D / 2], [-L / 2, D / 2], [L / 2, D / 2]].map(([lx = NaN, lz = NaN]) => {
    const [x, z] = at(lx, lz);
    return { x, z, hx: LEAN_TO_POST, hz: LEAN_TO_POST, turn: 0 };
  });
  return { stack: { x: sx, z: sz, hx: s.w / 2, hz: 0.5, turn: leanTo.yaw }, posts, block: { x: block.x, z: block.z, hx: 0.27, hz: 0.27, turn: 0 } };
}

/** What of the wood (woods.ts `createWoods`) its fittings read. */
export interface WoodFittingSpots {
  trail?: {
    entrance: { x: number, z: number },
    roots: ReadonlyArray<{ x: number, z: number, yaw: number, len: number, r: number }>,
    hop: { x: number, z: number, yaw: number, len: number, r: number } | null,
    posts: ReadonlyArray<{ x: number, z: number }>,
  } | null;
  leadIn: readonly (readonly number[])[];
}

/**
 * Everything Hollow Wood stands with a collider but its trees and logs (#1229): the trail's roots and the log to hop (lying across it, a wheel rolls
 * over them), its way-marker posts and the marker at its start; the woodpile's stack, its lean-to's posts and the block; and the veteran oak's trunk.
 */
export function woodThings(
  woods: WoodFittingSpots | null, scenery: { leanTo: LeanTo, block: { x: number, z: number } } | null | undefined, oak: { x: number, z: number } | null | undefined,
  yardField: string | null = null,
): KitThing[] {
  const out: KitThing[] = [];
  const owner = { owner: 'wood' };
  const add = (kind: string, name: string, b: GroundBox): number => out.push({ kind, name, ...b, solid: true, ...owner });
  const trail = woods?.trail;
  if (woods && trail) {
    for (const r of trail.roots) add('prop', 'a root across the Fern Trail', { x: r.x, z: r.z, hx: r.len / 2 - 0.5, hz: r.r, turn: r.yaw });
    if (trail.hop) add('prop', "the Fern Trail's log to hop", { x: trail.hop.x, z: trail.hop.z, hx: trail.hop.len / 2, hz: trail.hop.r, turn: trail.hop.yaw });
    for (const p of trail.posts) add('post', "a way-marker post on the Fern Trail", { x: p.x, z: p.z, hx: WAY_POST_HALF, hz: WAY_POST_HALF, turn: 0 });
    const { x, z } = trail.entrance;
    add('post', "the Fern Trail's marker", { x, z, hx: MARKER.w / 2, hz: MARKER.d / 2, turn: faceYaw(x, z, woods.leadIn) });
  }
  if (scenery) { // the woodpile stands outside the wood, in the field `yardField` (the Wet Meadow, layout.ts `logYard`)
    const b = logYardBoxes(scenery.leanTo, scenery.block);
    const yard = (kind: string, name: string, g: GroundBox): number => out.push({ kind, name, ...g, solid: true, ...(yardField ? { owner: yardField } : {}) });
    yard('prop', "the woodpile's stack", b.stack);
    for (const p of b.posts) yard('post', "a post of the woodpile's lean-to", p);
    yard('prop', "the woodpile's chopping block", b.block);
    // And the lean-to under its roof, which nothing else may be put in, though its posts are all of it that is solid.
    const { leanTo: l } = scenery;
    out.push({ kind: 'prop', name: "the woodpile's lean-to", x: l.x, z: l.z, hx: l.length / 2, hz: l.depth / 2, turn: l.yaw, solid: false, ...(yardField ? { owner: yardField } : {}) });
  }
  if (oak) {
    const r = oakTrunk(OAK_SCALE.veteranOak);
    out.push({ kind: 'tree', name: "the wood's veteran oak", x: oak.x, z: oak.z, hx: r, hz: r, turn: 0, solid: true, round: true, ...owner });
  }
  return out;
}
