// The physics ground under drawn hard standing (#392). Pure: no Three.js, no DOM.
//
// The lane, the A-road, Back Lane, the village street, its pavements, the car park and the garage's forecourt are drawn a few centimetres over the
// ground (roadMesh.ts, villageProps.ts, villageBuildings.ts), so they never flicker against it, while the heightfield the wheels stand on is the ground
// itself. A parked car's tyres went 7 cm into the tarmac, and 16 cm into a pavement. So the heightfield is raised under them by as much as they are
// drawn over it, at each of its 1 m points: on the surface by its own lift, and out `HARD_REACH` m past its edge by the edge's, so a wheel at the edge
// of the road is on the road's height and the slope down to the grass is beyond it. The drawn ground keeps its own heights. A pavement is a step a
// 1 m heightfield can only ramp, so under one the ground comes up to the street's level and the pavement is solid blocks of its own on that.

import { roadNetwork } from './roads.ts';
import { villageShape, pavementBlocks, type PavementBlock } from './village.ts';

export const HARD_REACH = 1; // m past a drawn surface's edge that the physics ground is still raised to it: a grid square across

/**
 * Metres the drawn hard standing stands over `heightAt` at (x, z), from the layout's roads and its village, or 0. Where (x, z) is on a surface it
 * is that surface's lift (so a road beside a pavement keeps the road's, and the kerb is crossed in the square between them); only off every surface
 * is the nearest edge's within `HARD_REACH` taken.
 */
type HeightAt = (x: number, z: number) => number;
type Box = { minX: number, maxX: number, minZ: number, maxZ: number };

/** How far the drawn hard standing lifts the ground at a point, and the boxes outside which it never does. */
export interface HardLift {
  liftAt(x: number, z: number): number;
  boxes(): Box[];
}

export function createHardLift(layout: object, heightAt: HeightAt): HardLift {
  const roads = roadNetwork(layout);
  const village = villageShape(layout);
  const none = { on: 0, near: 0 };
  const liftAt = (x: number, z: number): number => {
    const r = roads.drawnLiftAt(x, z, HARD_REACH);
    const v = village ? village.drawnLiftAt(x, z, heightAt, HARD_REACH) : none;
    return Math.max(r.on, v.on) || Math.max(r.near, v.near);
  };
  /** Boxes that hold every place `liftAt` can be more than 0: along the drawn roads and the village's street, and round its hard standing. */
  const boxes = (): Box[] => {
    const out: Box[] = roads.drawnBoxes(HARD_REACH);
    if (village) out.push(...village.drawnBoxes(HARD_REACH));
    return out;
  };
  return { liftAt, boxes };
}

/**
 * A copy of the ground grid's heights (`grid` as GroundGrid: minX, minZ, nx, nz, rows along z) with each point raised by `lift.liftAt`, looked at
 * only inside `lift.boxes()`. For the heightfield the wheels stand on; the drawn ground keeps the heights it was given.
 */
export function raiseUnderHard(heights: ArrayLike<number>, grid: { minX: number, minZ: number, nx: number, nz: number }, lift: HardLift): Float32Array {
  const out = Float32Array.from(heights);
  const stride = grid.nz + 1;
  const done = new Uint8Array(out.length);
  for (const b of lift.boxes()) {
    const ix0 = Math.max(0, Math.ceil(b.minX - grid.minX));
    const ix1 = Math.min(grid.nx, Math.floor(b.maxX - grid.minX));
    const iz0 = Math.max(0, Math.ceil(b.minZ - grid.minZ));
    const iz1 = Math.min(grid.nz, Math.floor(b.maxZ - grid.minZ));
    for (let ix = ix0; ix <= ix1; ix++) {
      for (let iz = iz0; iz <= iz1; iz++) {
        const i = ix * stride + iz;
        if (done[i]) continue;
        done[i] = 1;
        out[i] += lift.liftAt(grid.minX + ix, grid.minZ + iz);
      }
    }
  }
  return out;
}

type Vec3 = [number, number, number];
type Quat = { x: number, y: number, z: number, w: number };

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec3): Vec3 => {
  const l = Math.hypot(a[0], a[1], a[2]);
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const BLOCK_DEPTH = 0.3; // m a pavement block reaches down from its top, well into the ground under it
const BLOCK_OVERLAP = 0.03; // m each block runs on past its metre, so a bend leaves no gap between two
const STRIP_OVERLAP = 0.01; // m the same for a strip: where the ground dips across it dips along too, and one run on further stands over the next one's start

/**
 * A pavement block (village.ts `pavementBlocks`: its top's four corners, inner and outer at its start, then at its end) as a box: { centre, half,
 * rotation } (rotation a quaternion { x, y, z, w }), its top through the corners' middle and tipped with them along and across.
 */
export function blockBox({ corners: [i0, o0, i1, o1], strip = false }: PavementBlock & { strip?: boolean }): { centre: Vec3, half: Vec3, rotation: Quat } {
  const mid = (a: number[], b: number[]): Vec3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  const along = sub(mid(i1, o1), mid(i0, o0));
  const across = sub(mid(o0, o1), mid(i0, i1));
  const ex = unit(along);
  let ey = unit(cross(across, ex));
  if (ey[1] < 0) ey = [-ey[0], -ey[1], -ey[2]];
  const ez = cross(ex, ey);
  const top = mid(mid(i0, o0), mid(i1, o1));
  const hy = BLOCK_DEPTH / 2;
  const centre: Vec3 = [top[0] - ey[0] * hy, top[1] - ey[1] * hy, top[2] - ey[2] * hy];
  const half: Vec3 = [Math.hypot(...along) / 2 + (strip ? STRIP_OVERLAP : BLOCK_OVERLAP), hy, Math.abs(across[0] * ez[0] + across[1] * ez[1] + across[2] * ez[2]) / 2];
  return { centre, half, rotation: quatFromBasis(ex, ey, ez) };
}

/** The quaternion turning x, y and z onto the unit axes `ex`, `ey`, `ez` (a right-handed basis). */
function quatFromBasis(ex: Vec3, ey: Vec3, ez: Vec3): Quat {
  const [m00, m10, m20] = ex;
  const [m01, m11, m21] = ey;
  const [m02, m12, m22] = ez;
  const tr = m00 + m11 + m22;
  if (tr > 0) {
    const s = 0.5 / Math.sqrt(tr + 1);
    return { w: 0.25 / s, x: (m21 - m12) * s, y: (m02 - m20) * s, z: (m10 - m01) * s };
  }
  if (m00 > m11 && m00 > m22) {
    const s = 2 * Math.sqrt(1 + m00 - m11 - m22);
    return { w: (m21 - m12) / s, x: 0.25 * s, y: (m01 + m10) / s, z: (m02 + m20) / s };
  }
  if (m11 > m22) {
    const s = 2 * Math.sqrt(1 + m11 - m00 - m22);
    return { w: (m02 - m20) / s, x: (m01 + m10) / s, y: 0.25 * s, z: (m12 + m21) / s };
  }
  const s = 2 * Math.sqrt(1 + m22 - m00 - m11);
  return { w: (m10 - m01) / s, x: (m02 + m20) / s, y: (m12 + m21) / s, z: 0.25 * s };
}

const BLOCK_OFF = 0.005; // m a block's flat top may lie off the paving drawn over it before it is laid in strips

/**
 * A pavement block as the strips it takes to follow the paving drawn on it: itself where the ground lies flat across it, else cut along its length into 2, 4 or
 * more, as the paving has a point at each of its `cols` parts and dips with the ground between the kerb and its back edge (#1567). One flat top across a dip
 * left a wheel up to 7 cm off what is drawn.
 */
export function blockStrips(block: PavementBlock, heightAt: HeightAt): Array<PavementBlock & { strip?: boolean }> {
  const { corners: [i0, o0, i1, o1], cols = 1, fromInner = false, straight } = block;
  /** The paving `t` of the way across one end, from its inner corner to its outer: on the ground there, as high over it as the corners are. */
  const across = (a: number[], b: number[], t: number, bows: boolean): number[] => {
    const at = (k: number): number => a[k] + (b[k] - a[k]) * t;
    const over = (c: number[]): number => c[1] - heightAt(c[0], c[2]);
    if (!bows) return [at(0), at(1), at(2)];
    return [at(0), heightAt(at(0), at(2)) + over(a) + (over(b) - over(a)) * t, at(2)];
  };
  const ends = ([[i0, o0, 'start'], [i1, o1, 'end']] as const).map(([a, b, end]) => Array.from({ length: cols + 1 }, (_, k) => across(a, b, k / cols, end !== straight)));
  const follows = (parts: number): boolean => ends.every((row) => row.every((p, k) => {
    const step = cols / parts;
    const from = Math.min(parts - 1, Math.floor(k / step)) * step;
    const [a, b] = [row[from], row[from + step]];
    return Math.abs(p[1] - (a[1] + ((b[1] - a[1]) * (k - from)) / step)) <= BLOCK_OFF;
  }));
  let parts = 1;
  while (parts * 2 <= cols && !follows(parts)) parts *= 2;
  if (parts === 1) return [block];
  const step = cols / parts;
  const strips = Array.from({ length: parts }, (_, k) => [ends[0][k * step], ends[0][(k + 1) * step], ends[1][k * step], ends[1][(k + 1) * step]]);
  return strips.flatMap((s) => (parts === cols ? quarters(s, fromInner) : [s])).map((s) => ({ corners: s, strip: true }));
}

const TWIST_OFF = 0.012; // m a strip's flat top may lie off the two triangles drawn over it, where they fold along their shared edge, before it is quartered

/** One part of the paving, its two triangles folded along the line from its start's inner corner to its end's outer (`fromInner`) or the other: itself, or where they fold too far for one flat top, its quarters. */
function quarters([i0, o0, i1, o1]: number[][], fromInner: boolean): number[][][] {
  if (Math.abs(i0[1] + o1[1] - o0[1] - i1[1]) / 4 <= TWIST_OFF) return [[i0, o0, i1, o1]];
  const mid = (a: number[], b: number[]): number[] => a.map((v, k) => (v + b[k]) / 2);
  const [start, end, inner, outer] = [mid(i0, o0), mid(i1, o1), mid(i0, i1), mid(o0, o1)];
  const middle = fromInner ? mid(i0, o1) : mid(o0, i1);
  return [[i0, start, inner, middle], [start, o0, middle, outer], [inner, middle, i1, end], [middle, outer, end, o1]];
}

/** The village's pavements as fixed boxes in the physics world, with the ground's friction: what terrain.ts adds beside the heightfield. */
interface ColliderDesc {
  setTranslation(x: number, y: number, z: number): ColliderDesc;
  setRotation(q: Quat): ColliderDesc;
  setFriction(f: number): ColliderDesc;
}

export function addPavementColliders<C>(
  physics: { createCollider(desc: ColliderDesc): C }, RAPIER: { ColliderDesc: { cuboid(hx: number, hy: number, hz: number): ColliderDesc } },
  layout: object, heightAt: HeightAt, friction = 0.9,
): C[] {
  return pavementBlocks(layout, heightAt).flatMap((b) => blockStrips(b, heightAt)).map((b) => {
    const { centre, half, rotation } = blockBox(b);
    return physics.createCollider(RAPIER.ColliderDesc.cuboid(...half).setTranslation(...centre).setRotation(rotation).setFriction(friction));
  });
}
