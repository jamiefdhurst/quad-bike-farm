// The cattle grid in the farm road's gateway, or the drive's at the lane (layout.road.grid): where it is, which bars a wheel has rolled over and how hard it rattles
// the vehicle. Pure logic, no Three.js; the pit and its bars are built in props.ts, the shake is in vibration/vibrationModel.js and the
// sound in audio/rideAudio.ts.

import { gridWidth, moorGrids, MOOR_GRID_LENGTH, MOOR_GRID_PITCH } from './moorPlaces.ts';
import type { Road } from './roads.ts';

/**
 * The grid as a rectangle on the ground, or null if the layout has none. It sits across the drive by the lane, the
 * bars lying across the road (along z) with `pitch` metres from one to the next, and `margin` of pit either side of the tarmac.
 */
export function createCattleGrid(layout: { road?: { z: number, halfWidth: number, grid?: { x: number, margin: number, length: number, pitch: number } | null } | null }): CattleGrid | null {
  const road = layout.road;
  const g = road?.grid;
  if (!road || !g) return null;
  const x = g.x; // where the drive has it, at the lane
  const half = road.halfWidth + g.margin;
  const box = { minX: x - g.length / 2, maxX: x + g.length / 2, minZ: road.z - half, maxZ: road.z + half, pitch: g.pitch, x, z: road.z, half };
  const grid: CattleGrid = {
    ...box,
    /** Whether (x, z) is over the bars. */
    onGrid: (px, pz) => px >= grid.minX && px <= grid.maxX && pz >= grid.minZ && pz <= grid.maxZ,
    /** Whole bars a wheel has crossed going from x0 to x1 (z being over the grid), 0 if it isn't on it. */
    barsBetween: (x0, x1, pz) => {
      if (pz < grid.minZ || pz > grid.maxZ) return 0;
      const a = Math.min(Math.max(x0, grid.minX), grid.maxX);
      const b = Math.min(Math.max(x1, grid.minX), grid.maxX);
      return Math.abs(Math.floor((b - grid.minX) / grid.pitch) - Math.floor((a - grid.minX) / grid.pitch));
    },
  };
  return grid;
}

/** The farm road's grid: see `createCattleGrid`. */
export interface CattleGrid {
  minX: number; maxX: number; minZ: number; maxZ: number; pitch: number; x: number; z: number; half: number;
  onGrid(px: number, pz: number): boolean;
  barsBetween(x0: number, x1: number, pz: number): number;
}

/** A grid across a lane at an angle: see `createLaneGrid`. */
export interface LaneGrid {
  id: string; x: number; z: number; tx: number; tz: number; length: number; width: number; half: number; pitch: number;
  onGrid(px: number, pz: number): boolean;
  barsAlong(ax: number, az: number, bx: number, bz: number): number;
}

/**
 * A grid across a lane that runs at an angle (the Moor's two on Back Lane, #821): the same questions as `createCattleGrid`'s, asked along the lane's
 * direction (`tx`, `tz`, a unit vector) from its middle (`x`, `z`), `length` of bars along it and `width` across it. `barsAlong` is `barsBetween` for a wheel
 * going from one point to another.
 */
export function createLaneGrid({ id, x, z, tx, tz, length, width, pitch }: {
  id: string, x: number, z: number, tx: number, tz: number, length: number, width: number, pitch: number,
}): LaneGrid {
  const local = (px: number, pz: number): { u: number, v: number } => ({ u: (px - x) * tx + (pz - z) * tz, v: -(px - x) * tz + (pz - z) * tx });
  return {
    id, x, z, tx, tz, length, width, half: width / 2, pitch,
    /** Whether (px, pz) is over the bars. */
    onGrid: (px, pz) => {
      const { u, v } = local(px, pz);
      return Math.abs(u) <= length / 2 && Math.abs(v) <= width / 2;
    },
    /** Whole bars a wheel has crossed going from (ax, az) to (bx, bz), 0 if it isn't across the lane on it. */
    barsAlong: (ax, az, bx, bz) => {
      const a = local(ax, az);
      const b = local(bx, bz);
      if (Math.abs(a.v) > width / 2 || Math.abs(b.v) > width / 2) return 0;
      const bar = (u: number): number => Math.floor((Math.min(Math.max(u, -length / 2), length / 2) + length / 2) / pitch);
      return Math.abs(bar(b.u) - bar(a.u));
    },
  };
}

/**
 * The Moor's grids on Back Lane as the wheels meet them (#821, #1090), each the size it is built (moorProps.ts `buildMoorGrid`): what the world rattles a quad over, and
 * where the ground and the tarmac are not drawn, for the pits under them (#1760). None without the lane. `roads` is the layout's `roadNetwork`.
 */
export function laneGridsFor(layout: Parameters<typeof moorGrids>[1], roads: { road(id: string): Road | null | undefined }): LaneGrid[] {
  const lane = roads.road('backLane');
  if (!lane) return [];
  return moorGrids(lane, layout).map((g) => createLaneGrid({ id: g.id, x: g.x, z: g.z, tx: g.tx, tz: g.tz, length: MOOR_GRID_LENGTH, width: gridWidth(lane), pitch: MOOR_GRID_PITCH }));
}

/** The grid nearest (x, z) of `grids` that is within `reach` metres of its middle, or null. */
export function gridNear<G extends { x: number, z: number }>(grids: Iterable<G>, x: number, z: number, reach = 8): G | null {
  let best: G | null = null;
  let bestD = reach;
  for (const g of grids) {
    const d = Math.hypot(x - g.x, z - g.z);
    if (d < bestD) [best, bestD] = [g, d];
  }
  return best;
}

/**
 * The rattle of crossing the grid at `speed` m/s with `share` (0..1) of the wheels on it: knocks a second and their size in pulse
 * kicks. A wheel meets a bar every pitch/speed seconds, but the springs can't tell more than `maxRate` of them apart, so the rate
 * stops there and the size carries on with speed.
 */
export function gridRumble(speed: number, share: number, pitch: number, p: { gridMaxRate: number, gridGain: number, gridFullSpeed: number }): { rate: number, size: number } {
  const v = Math.abs(speed);
  if (share <= 0 || v < 0.3) return { rate: 0, size: 0 };
  return { rate: Math.min(p.gridMaxRate, v / pitch), size: p.gridGain * share * Math.min(1.5, v / p.gridFullSpeed) };
}
