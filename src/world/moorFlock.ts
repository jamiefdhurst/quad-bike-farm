// The Moor's summer flock (#821): a stand-in for the stock year (#707), which replaces it. A flock of its own grazes the common from May to September and is
// not there the rest of the year; the hill's and the sheep field's flocks stay where they are. It lives west of Back Lane, away from the flushes, the outcrops, the
// peat and the ridge wall, and may drift onto the lane itself between the two cattle grids, where Back Lane is open to the common. The moor gate stays shut.
// Pure: no Three.js.

/** The farm months (0 for January) the flock is on the Moor: May to September. */
export const MOOR_FLOCK_MONTHS: number[] = [4, 8];

/** What the flock reads of the Moor (moor.ts `createMoor`). */
export interface FlockMoor {
  inside(x: number, z: number): boolean;
  wetAt(x: number, z: number): number;
  reliefAt(x: number, z: number): number;
  laneEdge(z: number): number;
  clear(x: number, z: number): boolean;
}

/** Whether the flock is up on the Moor on the farm's date (`seasons.ts`'s date, of which only `month` is read). */
export const moorFlockOn = (date: { month: number }): boolean => date.month >= MOOR_FLOCK_MONTHS[0] && date.month <= MOOR_FLOCK_MONTHS[1];

/** How far past the lane's middle a sheep may stand where the lane is open to the common: onto the tarmac of its west half, no further. */
export const LANE_FLOCK_REACH = 1.5;

/** A cattle grid as the flock minds it (moorPlaces.ts `MoorGridPlace`): its middle, the lane's way there, and which way along it leads off the common. */
export interface FlockGrid { x: number; z: number; tx: number; tz: number; out: number }
const GRID_KEEP = 2.3; // m short of a grid's line a sheep stops: clear of its bars
const GRID_PAST = 30; // m past it the lane is no place for the flock

/** How far from the lane's middle, on the common's side, the flock may graze its verge between the grids. */
export const LANE_BAND = 9;

/**
 * Whether a sheep may stand at (x, z): on the common (`moor.clear`) or the lane's verge and west half between the grids, and out of the flushes, the outcrops' humps and
 * any water, the stream at the lane's ford included (`gridZ` is [lowest, highest] z of the two, `waterAt` the hill's). `grids` are the two as they stand: no sheep goes past
 * the line its grid, gate and rails close across the lane (#1760), which runs at a slant to the map.
 */
export function moorFlockAllowed(
  moor: FlockMoor, gridZ: number[], waterAt: (x: number, z: number) => number, grids: readonly FlockGrid[] = [],
): (x: number, z: number) => boolean {
  const [z0, z1] = gridZ;
  return (x, z) => {
    if (!moor.inside(x, z) || moor.wetAt(x, z) > 0.3 || moor.reliefAt(x, z) > 0.25) return false;
    if (waterAt(x, z) >= 0.05) return false; // as the hill's flocks: before the lane's band, or they stood in the ford (#1090)
    for (const g of grids) {
      const [dx, dz] = [x - g.x, z - g.z];
      const out = (dx * g.tx + dz * g.tz) * g.out;
      if (out > -GRID_KEEP && out < GRID_PAST && Math.abs(dz * g.tx - dx * g.tz) < LANE_BAND) return false;
    }
    const edge = moor.laneEdge(z);
    // `moor.clear` keeps 9 m off the lane (it is the plants' and rocks' rule), but the flock may graze its verge and cross it between the grids.
    if (z > z0 && z < z1 && x >= edge - LANE_BAND && x < edge + LANE_FLOCK_REACH) return true;
    return moor.clear(x, z);
  };
}

/** Where the flock is put down: on the common a few metres west of the lane, level with the moor gate. */
export const moorFlockCentre = (moor: Pick<FlockMoor, 'laneEdge'>, gate: { z: number }): { x: number; z: number } => ({ x: moor.laneEdge(gate.z) - 5, z: gate.z });
