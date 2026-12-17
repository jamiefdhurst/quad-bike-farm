// Whether one person on the farm could see another: the straight line between their eyes, blocked by a hedge (but not through its
// gaps, shut gate or no: a gate is bars), by a building (but into the barn through its doorway), and by a vehicle, which the game asks
// the physics about (`blockedBy`). Pure: the game hands it the hedge lines (fields.js) and the buildings (detour.js).

import { segmentHits } from './detour.ts';
import type { Building, Rect, Spot } from './detour.ts';

/** A hedge line from (x1, z1), running along (dx, dz) for `length` metres, with its gaps (`at` metres along, `half` wide each way). */
export interface HedgeLine { x1: number, z1: number, dx: number, dz: number, length: number, gaps: { at: number, half: number }[] }

/** An eye: where someone looks from, or the eye of what she looks at. */
export interface Eye { x: number, y: number, z: number }

/** What blocks sight: the hedges, the buildings and, optionally, a vehicle the physics finds between two eyes. */
export interface SightWorld { hedges?: HedgeLine[], buildings?: Building[], blockedBy?: (from: Eye, to: Eye) => boolean }

/** Whether the segment a to b crosses a hedge line (any way it runs) anywhere that is not a gap. */
export function hedgeBlocks(hedges: HedgeLine[], a: Spot, b: Spot): boolean {
  for (const h of hedges) {
    // Which side of the line each end is on (positive to the left of the way it runs).
    const sa = (a.x - h.x1) * h.dz - (a.z - h.z1) * h.dx;
    const sb = (b.x - h.x1) * h.dz - (b.z - h.z1) * h.dx;
    if (sa * sb > 0 || sa === sb) continue; // both on one side, or running along it
    const t = sa / (sa - sb);
    const s = (a.x + (b.x - a.x) * t - h.x1) * h.dx + (a.z + (b.z - a.z) * t - h.z1) * h.dz;
    if (s < 0 || s > h.length) continue;
    if (h.gaps.some((g) => Math.abs(s - g.at) < g.half)) continue;
    return true;
  }
  return false;
}

const within = (r: Rect, p: Spot) => p.x > r.minX && p.x < r.maxX && p.z > r.minZ && p.z < r.maxZ;

/** Whether a building's walls are between a and b. The barn is open through its doorway (in the +x wall, centred on door.z). */
export function buildingBlocks(buildings: Building[], a: Spot, b: Spot): boolean {
  for (const r of buildings) {
    const aIn = within(r, a);
    const bIn = within(r, b);
    if (aIn && bIn) continue; // both inside: they can see each other
    if (!aIn && !bIn) {
      if (segmentHits(r, a, b)) return true;
      continue;
    }
    // One inside: the line leaves through a wall, and sees out only if that is the doorway.
    const [inside, out] = aIn ? [a, b] : [b, a];
    const d = r.door;
    if (!d || out.x <= r.maxX) return true;
    const t = (r.maxX - inside.x) / (out.x - inside.x);
    const z = inside.z + (out.z - inside.z) * t;
    if (Math.abs(z - d.z) >= d.halfWidth) return true;
  }
  return false;
}

/**
 * Could `from` see `to`? Both are { x, y, z } eyes. `world`: { hedges, buildings, blockedBy(from, to) }, the last optional (vehicles).
 */
export function canSee(from: Eye, to: Eye, world: SightWorld): boolean {
  if (hedgeBlocks(world.hedges ?? [], from, to)) return false;
  if (buildingBlocks(world.buildings ?? [], from, to)) return false;
  return !world.blockedBy?.(from, to);
}
