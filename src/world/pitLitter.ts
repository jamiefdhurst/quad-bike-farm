// The litter at the Old Pit's lane entrance stood where it lies (#1568): `entrancePlan` (pitEntrance.ts) says what there is and about where, and this
// puts each piece on what is there. A bag or a packet caught in the hedge finds the hedge's leaves, as the hedge is built, with a ray from the lane and is
// set a little inside them; everything else lies on the ground as it is drawn, tilted with it, in a tuft of grass. A snagged piece with no leaves
// near its place is left out rather than hung in the air. Built once, as the farm loads: one mesh for all of it, and the grass.

import * as THREE from 'three';
import { litterGeometry, litterMaterials, isLitterKind, type LeafFront, type LitterKind } from './entranceKit.ts';
import { litFromAbove, plantMaterial, tussockModel } from './kits/nature.ts';
import { placeInNumbers } from './kits/inNumbers.ts';
import { matrixAt } from './tiledInstances.ts';
import { Parts } from './parts.ts';
import { streamFor } from './propStreams.ts';
import { ENTRANCE, type EntrancePlan, type EntranceThing } from './pitEntrance.ts';
import { snowPlant } from './snowCoat.ts';

type At = (x: number, z: number) => number;

/** How far inside the hedge's leaves a snagged piece is caught (m). */
export const SNAG_DEPTH = 0.045;
const LANE_SIDE = 2.6; // m out from the hedge's line a ray starts, clear of its leaves
const SLIDE = [0, 0.1, -0.1, 0.2, -0.2, 0.3, -0.3, 0.4, -0.4, 0.5, -0.5, 0.6, -0.6]; // m along the hedge a piece may move to where the leaves stand forward
const LEAVES_WITHIN = 1.7; // m from the hedge's line back towards the lane that leaves are looked for: past the line itself is its other side
const LEAF_SPRAY = 0.25; // of a leaf card's picture from its middle, all leaf
const LEAF_TIPS = 0.47; // and as far as its longest leaves reach: between the two it is notched, and a ray may be going past a leaf or into it

/** Where a piece ended up: `at` is where it is caught or the middle of where it lies, `from` and `count` its vertices in the litter's mesh. */
export interface StoodLitter { kind: LitterKind; snagged: boolean; at: THREE.Vector3; from: number; count: number }

/** The height at (x, z) of the ground as it is drawn: 1 m squares of `ground`, each two triangles split as the ground's finest tiles are (groundTiles.ts `surfaceAt`). */
export function drawnGround(ground: At, x: number, z: number): number {
  const [x0, z0] = [Math.floor(x), Math.floor(z)];
  const [fx, fz] = [x - x0, z - z0];
  const [a, b, c, d] = [ground(x0, z0), ground(x0, z0 + 1), ground(x0 + 1, z0), ground(x0 + 1, z0 + 1)];
  return fx + fz <= 1 ? a + (c - a) * fx + (b - a) * fz : d + (b - d) * (1 - fx) + (c - d) * (1 - fz);
}

/** The drawn ground about something stood at `at` and turned by `yaw`, in its own frame and over the height its origin stands at, `down` m under the ground's there. */
export function groundAbout(ground: At, at: { x: number, z: number, yaw: number }, down = 0): (x: number, z: number) => number {
  const [sin, cos] = [Math.sin(at.yaw), Math.cos(at.yaw)];
  const y = ground(at.x, at.z) - down;
  return (x, z) => drawnGround(ground, at.x + x * cos + z * sin, at.z - x * sin + z * cos) - y;
}

/**
 * How far out from the gate's line (the frame's `u`) the hedge's leaves first are for someone looking level from the lane at `v` along and height `y`, or null for none.
 * `sure` is false where a card's notched edge stands more than a centimetre in front of them, which may be leaf or may be clear.
 */
export function leavesAt(hedge: THREE.Object3D, plan: Pick<EntrancePlan, 'frame'>, v: number, y: number): { u: number, sure: boolean } | null {
  const u = ENTRANCE.hedge.u + LANE_SIDE;
  const from = plan.frame.at(u, v);
  const to = plan.frame.at(u - 1, v);
  const ray = new THREE.Raycaster(new THREE.Vector3(from.x, y, from.z), new THREE.Vector3(to.x - from.x, 0, to.z - from.z).normalize(), 0, LEAVES_WITHIN + 0.9);
  let edge = Infinity;
  for (const h of ray.intersectObject(hedge, true)) {
    const off = h.uv ? Math.hypot(h.uv.x - 0.5, h.uv.y - 0.5) : 0;
    if (off < LEAF_SPRAY) return { u: u - h.distance, sure: edge > h.distance - 0.01 };
    if (off < LEAF_TIPS) edge = Math.min(edge, h.distance);
  }
  return null;
}

/** The leaves round (v, y) as the piece hung there lies against them: how far they stand out past the middle, off a 5 by 6 grid of rays, smoothed between. */
function frontOf(hedge: THREE.Object3D, plan: Pick<EntrancePlan, 'frame'>, v: number, y: number, u: number, across: number): LeafFront {
  const [x0, dx, y0, dy] = [-0.18, 0.09, -0.5, 0.1];
  const grid = Array.from({ length: 6 }, (_, j) => Array.from({ length: 5 }, (_, i) => (leavesAt(hedge, plan, v + across * (x0 + i * dx), y + y0 + j * dy)?.u ?? u - 0.1) - u));
  const out = (i: number, j: number): number => grid[Math.max(0, Math.min(5, j))]?.[Math.max(0, Math.min(4, i))] ?? 0;
  const cell = (i: number, j: number): number => Math.max(out(i, j), 0.7 * Math.max(out(i - 1, j), out(i + 1, j), out(i, j + 1))); // film lies over what stands out, not down into the gaps
  return (x, h) => {
    const [i, j] = [Math.max(0, Math.min(4, (x - x0) / dx)), Math.max(0, Math.min(5, (h - y0) / dy))];
    const [i0, j0] = [Math.floor(i), Math.floor(j)];
    const row = (k: number): number => cell(i0, k) * (1 - i + i0) + cell(i0 + 1, k) * (i - i0);
    return row(j0) * (1 - j + j0) + row(j0 + 1) * (j - j0);
  };
}

const UP = new THREE.Vector3(0, 1, 0);
/** The grass round a lying piece: which way off it from the lane's side (radians), how big and how far off (m), thick behind it and at its ends, and low and thin before it. */
const TUFTS = [[2.35, 0.8, 0.17], [3.7, 0.74, 0.18], [1.4, 0.5, 0.2], [4.8, 0.52, 0.2], [3.0, 0.62, 0.42]] as const;
/** A tuft of the verge's long grass at its full size: the Moor's tussock, lower and coarser and with no straw in it. The weeds' grass is leaning cards, whose feet show as notches from above. */
const LONG_GRASS = { height: 0.38, blades: 50, width: 0.019, straw: 0, base: true } as const;

/** Moves `geo`, lying about its origin, to (x, z) with its lowest point just in the drawn ground under it, tilted as the ground is there and turned `yaw`. */
function lay(geo: THREE.BufferGeometry, x: number, z: number, yaw: number, roll: number, ground: At): THREE.Vector3 {
  const e = 0.15;
  const normal = new THREE.Vector3(drawnGround(ground, x - e, z) - drawnGround(ground, x + e, z), 2 * e, drawnGround(ground, x, z - e) - drawnGround(ground, x, z + e)).normalize();
  const turn = new THREE.Quaternion().setFromUnitVectors(UP, normal).multiply(new THREE.Quaternion().setFromAxisAngle(UP, yaw)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), roll));
  geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), turn, new THREE.Vector3(1, 1, 1)));
  const p = geo.getAttribute('position');
  let clear = Infinity;
  for (let i = 0; i < p.count; i++) clear = Math.min(clear, p.getY(i) - drawnGround(ground, p.getX(i), p.getZ(i)));
  geo.translate(0, -clear - 0.008, 0); // pressed 8 mm into the turf
  return new THREE.Vector3(x, drawnGround(ground, x, z), z);
}

/** Hangs `l` in `hedge`, or returns null where there are no leaves for it. */
function hang(l: EntranceThing, kind: LitterKind, print: number, plan: EntrancePlan, ground: At, hedge: THREE.Object3D): { geo: THREE.BufferGeometry, at: THREE.Vector3 } | null {
  const height = (v: number): number => {
    const foot = plan.frame.at(l.u, v);
    return ground(foot.x, foot.z) + (l.y ?? 0);
  };
  // Where the leaves stand furthest forward near its place, as a slot between two of the hedge's blocks would hide it.
  let best: { u: number, v: number, y: number } | null = null;
  for (const s of SLIDE) {
    const [v, y] = [l.v + s, height(l.v + s)];
    const leaves = leavesAt(hedge, plan, v, y);
    if (leaves?.sure && (!best || leaves.u > best.u + 0.05)) best = { u: leaves.u, v, y };
  }
  if (!best) return null;
  const { u, v, y } = best;
  const caught = plan.frame.at(u - SNAG_DEPTH, v);
  const at = new THREE.Vector3(caught.x, y, caught.z);
  const out = plan.frame.at(u, v);
  const z = new THREE.Vector3(out.x - caught.x, 0, out.z - caught.z).normalize();
  const x = new THREE.Vector3().crossVectors(UP, z);
  const ahead = plan.frame.at(u, v + 1);
  const across = Math.sign((ahead.x - out.x) * x.x + (ahead.z - out.z) * x.z);
  const hung = new THREE.Matrix4().makeBasis(x, UP, z).setPosition(at);
  const tip = l.tip ?? 0;
  if (kind === 'bag') return { geo: litterGeometry(kind, tip, { front: frontOf(hedge, plan, v, y, u, across) }).applyMatrix4(hung), at };
  // A packet is caught by its sealed end, the rest of it leaning out and down over the leaves with its print to the lane.
  const geo = litterGeometry(kind, tip, { print }).translate(0, 0, 0.075);
  const lean = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.75 + tip * 0.3).premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), (tip - 0.5) * 1.3));
  return { geo: geo.applyQuaternion(lean).applyMatrix4(hung), at };
}

/**
 * Stands the plan's litter in `group`, each piece caught in `hedge` (the entrance's hedge as built, or null) or lying on `ground` in the grass. Its `userData.stood` lists
 * where each ended up (`StoodLitter`), one short for each snagged piece the hedge has no leaves for.
 */
export function standLitter(group: THREE.Group, plan: EntrancePlan, ground: At, hedge: THREE.Object3D | null): void {
  const parts = new Parts();
  const { litter: material } = litterMaterials();
  const stood: StoodLitter[] = [];
  const tufts: THREE.Matrix4[] = [];
  const random = streamFor('pitEntranceLitterGrass');
  hedge?.updateMatrixWorld(true);
  let from = 0;
  let packets = 0;
  for (const l of plan.litter) {
    if (!isLitterKind(l.kind)) throw new TypeError(`no litter called ${l.kind}`);
    const snagged = (l.y ?? 0) > 0;
    const tip = l.tip ?? 0;
    const print = l.kind === 'packet' ? packets++ % 2 : 0; // the two prints turn about
    let piece: { geo: THREE.BufferGeometry, at: THREE.Vector3 } | null;
    if (snagged) piece = hedge ? hang(l, l.kind, print, plan, ground, hedge) : null;
    else {
      const geo = litterGeometry(l.kind, tip, { flat: tip < 0.5, print });
      piece = { geo, at: lay(geo, l.x, l.z, l.yaw, l.kind === 'bottle' ? -1.1 : 0, ground) };
      // Grass grown up round it: thick behind it and at its ends, and one low tuft before it, so it is half hidden and not buried.
      const lane = Math.atan2(plan.frame.at(l.u + 1, l.v).z - l.z, plan.frame.at(l.u + 1, l.v).x - l.x);
      for (const [turn, size, far] of TUFTS) {
        const a = lane + turn + (random() - 0.5) * 0.5;
        const off = far * (0.85 + random() * 0.3) + (l.kind === 'bottle' ? 0.05 : 0);
        const [x, z] = [l.x + Math.cos(a) * off, l.z + Math.sin(a) * off];
        tufts.push(matrixAt(x, drawnGround(ground, x, z) - 0.08 * size, z, random() * Math.PI * 2, size * (0.85 + random() * 0.3)));
      }
    }
    if (!piece) continue;
    const { count } = piece.geo.getAttribute('position');
    parts.add(material, piece.geo);
    stood.push({ kind: l.kind, snagged, at: piece.at, from, count });
    from += count;
  }
  group.add(...parts.build({ castShadow: true }).children);
  group.userData.stood = stood;
  if (tufts.length) group.add(placeInNumbers({ geometry: tussockModel(streamFor('pitEntranceLitterTuft'), LONG_GRASS), material: snowPlant(litFromAbove(plantMaterial())) }, tufts, { name: 'pitEntranceLitterGrass', receiveShadow: false }));
}
