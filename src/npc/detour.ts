// Walking round a building. The girls steer by ray probes ahead of them, which cannot see round a whole barn: with the barn between her
// and where she is going she tries one way, then the other, and shuffles about at its back wall. So a walk that would cross a building's
// footprint is first aimed at one of its corners (and a walk into or out of one that has a doorway goes through the doorway). Pure and tested.
// A building is { minX, maxX, minZ, maxZ, door?: { x, z, halfWidth, out? } } where the door is in the wall `out` points out of ({ x, z }, a unit step: +x if it
// is not given), centred on (x, z), which is the middle of the wall's outer face.

export const DEFAULT_DETOUR_PARAMS = {
  body: 0.6, // metres from a wall at which the straight way counts as blocked
  corner: 1.5, // metres out from the walls the corners she is aimed at sit
  doorOut: 1.8, // metres in front of the doorway the point she lines up on sits
  doorIn: 1.2, // metres inside the doorway, for the way out from the back
  reach: 1.2, // metres from a corner at which she counts as having got there and goes for the next
};

export const DETOUR_PARAM_RANGES = {
  body: [0.1, 2, 0.1],
  corner: [0.5, 4, 0.1],
  doorOut: [0.5, 5, 0.1],
  doorIn: [0.5, 3, 0.1],
  reach: [0.3, 3, 0.1],
};

/** A point on the ground. */
export interface Spot { x: number, z: number }

/** A rectangle on the ground. */
export interface Rect { minX: number, maxX: number, minZ: number, maxZ: number }

/** A building: its footprint, and its doorway if it has one (see the top of this file). */
export interface Building extends Rect { door?: { x: number, z: number, halfWidth: number, out?: Spot } | null }

const grown = (b: Rect, m: number): Rect => ({ minX: b.minX - m, maxX: b.maxX + m, minZ: b.minZ - m, maxZ: b.maxZ + m });
const inside = (r: Rect, p: Spot) => p.x > r.minX && p.x < r.maxX && p.z > r.minZ && p.z < r.maxZ;

/** Whether the segment a to b passes through the rectangle r (the slab method). */
export function segmentHits(r: Rect, a: Spot, b: Spot): boolean {
  let t0 = 0;
  let t1 = 1;
  for (const [lo, hi, from, to] of [[r.minX, r.maxX, a.x, b.x], [r.minZ, r.maxZ, a.z, b.z]]) {
    const d = to - from;
    if (Math.abs(d) < 1e-9) {
      if (from <= lo || from >= hi) return false;
      continue;
    }
    let near = (lo - from) / d;
    let far = (hi - from) / d;
    if (near > far) [near, far] = [far, near];
    t0 = Math.max(t0, near);
    t1 = Math.min(t1, far);
    if (t0 >= t1) return false;
  }
  return true;
}

/** A doorway's frame: metres out of its wall (negative: inside), metres along the wall from its middle, and the point `d` metres out of its middle. */
function doorway(door: NonNullable<Building['door']>): { dist: (p: Spot) => number, across: (p: Spot) => number, at: (d: number) => Spot } {
  const out = door.out ?? { x: 1, z: 0 };
  return {
    dist: (p) => (p.x - door.x) * out.x + (p.z - door.z) * out.z,
    across: (p) => -(p.x - door.x) * out.z + (p.z - door.z) * out.x,
    at: (d) => ({ x: door.x + out.x * d, z: door.z + out.z * d }),
  };
}

/** The first point to head for to get from `from` to `to` round the buildings, or null if the straight way is fine. `prefer` is the corner chosen last time (kept, so she doesn't change her mind). */
export function detourVia(
  from: Spot,
  to: Spot,
  buildings: Iterable<Building>,
  P: typeof DEFAULT_DETOUR_PARAMS = DEFAULT_DETOUR_PARAMS,
  prefer: Spot | null = null,
): Spot | null {
  for (const b of buildings) {
    const wall = grown(b, P.body);
    const fromIn = inside(b, from);
    const toIn = inside(grown(b, 0.2), to);
    if (b.door && !fromIn && !toIn) {
      // Just out of the doorway, with the way on back through the building: out to where she lines up first, then round it. Here she
      // counted as hard against the wall and went straight for the way on, back in through the doorway, and out again (#615).
      const { dist, across, at } = doorway(b.door);
      const out = dist(from);
      if (Math.abs(across(from)) < b.door.halfWidth && out > -0.05 && out < P.doorOut - 0.3 && segmentHits(b, from, to)) return at(P.doorOut);
    }
    if (b.door && (fromIn || toIn)) {
      const door = b.door;
      const { dist, across, at } = doorway(door);
      const inCone = Math.abs(across(from)) < door.halfWidth && dist(from) > -P.doorIn - 0.4;
      if (fromIn && toIn) continue; // the way about inside is her own (the bales, the bench)
      if (fromIn) return inCone && dist(from) < 0.3 ? at(P.doorOut) : inCone ? null : at(-P.doorIn);
      // On the way in: line up on the doorway first, going round the building to get there if she is at the back.
      if (dist(from) > -0.3 && Math.abs(across(from)) < door.halfWidth + 0.6) return null;
      const lineUp = at(P.doorOut);
      return detourVia(from, lineUp, [b], P, prefer) ?? lineUp;
    }
    if (fromIn || toIn || inside(wall, from)) continue; // hard against a wall already: her own steering's
    // A spot hard against a wall is reached round the building if the way there crosses it, not for the sake of the margin.
    if (!segmentHits(inside(wall, to) ? b : wall, from, to)) continue;
    const c = grown(b, P.corner);
    const corners = [{ x: c.minX, z: c.minZ }, { x: c.maxX, z: c.minZ }, { x: c.maxX, z: c.maxZ }, { x: c.minX, z: c.maxZ }];
    // Rounding a corner: within `reach` of it, the way on is judged from the corner, as she is there or as good as. From where she stands, a
    // step short of it, the way to the end or to the next corner still clipped the wall, and the only corner left clear was the one behind her:
    // she paced between two corners for good (#615, the Dutch barn's back and its front). If it is clear from the corner, on to the corner.
    const at = corners.find((p) => Math.hypot(p.x - from.x, p.z - from.z) <= P.reach) ?? null;
    if (at && !segmentHits(wall, at, to)) return at;
    const origin = at ?? from;
    // Not the corner she is at (she has passed it: aiming at her own feet would stop her), nor one the wall is in the way of.
    const clear = corners.filter((p) => p !== at && !segmentHits(wall, origin, p));
    const pool = clear.length ? clear : corners;
    const kept = prefer && pool.find((p) => p.x === prefer.x && p.z === prefer.z);
    if (kept) return kept;
    let best = pool[0];
    let bestLen = Infinity;
    for (const p of pool) {
      const len = Math.hypot(p.x - from.x, p.z - from.z) + Math.hypot(to.x - p.x, to.z - p.z);
      if (len < bestLen) [best, bestLen] = [p, len];
    }
    return best;
  }
  return null;
}
