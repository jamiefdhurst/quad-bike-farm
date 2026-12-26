// What the lie of the land says of a spot (mud, a bog, standing water, tarmac, stubble), kept for the spots last asked about. Pure.

/** Something the ground says of (x, z). */
type At = (x: number, z: number) => number;

/**
 * `at`, which must depend on nothing but the spot, worked out once for a spot asked about again and again: every wheel of every parked vehicle asks what it
 * stands on every physics step, sixty times a second, and most of them have not moved by as much as a rounding (#2289). Exactly what `at` says, as only the very
 * same numbers are answered from here. `slots` is how many spots are kept, a power of two; two that want the same slot take turns in it.
 */
export function remembered(at: At, slots = 1024): At {
  const xs = new Float64Array(slots).fill(NaN);
  const zs = new Float64Array(slots);
  const kept = new Float64Array(slots);
  return (x, z) => {
    let h = Math.imul((x * 4096) | 0, 73856093) ^ Math.imul((z * 4096) | 0, 19349663);
    h = Math.imul(h ^ (h >>> 13), 0x5bd1e995); // stirred down into the low bits, or spots whole metres apart would share a slot
    const i = (h ^ (h >>> 15)) & (slots - 1);
    if (xs[i] === x && zs[i] === z) return kept[i];
    const v = at(x, z);
    xs[i] = x;
    zs[i] = z;
    return (kept[i] = v);
  };
}
