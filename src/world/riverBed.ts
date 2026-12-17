// The river's sound (#999): water over stones at the crossing and the other riffles (#1000) and a murmur along the deep pools, from the nearest point of
// the river, louder when the stream is up and in rain, heard from about 40 m; and by day rooks, a pied wagtail, a moorhen and the willows' leaves in the
// wind. Pure: where you are, the river (brook.js) and the weather in, how much of each out; the sound itself is made on the spot by `audio/riverAudio.ts`.

export const DEFAULT_RIVER_SOUND_PARAMS = {
  heardFrom: 40, // m from the river's water at which its sound has fallen to nothing
  crossingBoost: 0.9, // how much more babble the crossing's riffle has than a reach of deep water
  crossingReach: 14, // m either side of the crossing over which its babble fades into the rest
  riffleBoost: 0.35, // how much more babble each of the other riffles has than a pool: less than the crossing's, the widest and most stony (#1000)
  riffleReach: 6, // m either side of a riffle over which its babble fades into the pools'
  upBoost: 0.8, // how much louder it runs with the stream full (`streamLevel` 1) than low
  rainBoost: 0.35, // and how much louder again in steady rain (the rain on the water and the run-off)
  birdsEvery: 9, // seconds between one bird's calls and the next, near the water by day, on average
  willowWind: 1, // how much the willows' leaves rustle in a full wind
};

export const RIVER_SOUND_RANGES = {
  heardFrom: [10, 120, 1],
  crossingBoost: [0, 3, 0.05],
  crossingReach: [2, 40, 1],
  riffleBoost: [0, 3, 0.05],
  riffleReach: [1, 20, 0.5],
  upBoost: [0, 3, 0.05],
  rainBoost: [0, 2, 0.05],
  birdsEvery: [2, 60, 1],
  willowWind: [0, 2, 0.05],
};

/** What the river's sound reads of the brook (brook.ts `createBrook`). */
export interface HeardBrook {
  river?: unknown;
  minX: number;
  maxX: number;
  riverK(x: number): number;
  zAt(x: number): number;
  halfAt(x: number): number;
  crossing(): { x: number } | null;
  riffles?: () => Array<{ crossing: boolean; x: number }>;
}

/** What the river sounds like at a point (`riverHeard`). */
export interface RiverSound { level: number; babble: number; murmur: number; at: { x: number; z: number } | null; birdsEvery: number; birds: number; willows: number }

type Bounds = { minX: number; maxX: number; minZ: number; maxZ: number };

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const boxes = new WeakMap<HeardBrook, Bounds>(); // brook -> the box round its river's water
const riffleXs = new WeakMap<HeardBrook, number[]>(); // brook -> the middles of its riffles but the crossing's (#1000), worked out once: the sound asks every frame

/**
 * The nearest point of the river's water to (x, z): { x, z, d } with `d` the metres from (x, z) to the water's edge there (0 on or in it), or null if the
 * river is further than `within` m. Only the river (`riverK` over a tenth), not the narrow brook either end of it.
 */
export function nearestRiver(brook: HeardBrook | null | undefined, x: number, z: number, within = 60): { x: number; z: number; d: number } | null {
  if (!brook?.river) return null;
  // Most of the farm is nowhere near it: a box round the river's water, worked out once, says so before the search along it (it runs every frame).
  if (!boxes.has(brook)) {
    const b = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
    for (let xx = brook.minX; xx <= brook.maxX; xx += 1) {
      if (brook.riverK(xx) < 0.1) continue;
      const zc = brook.zAt(xx);
      const half = brook.halfAt(xx);
      b.minX = Math.min(b.minX, xx); b.maxX = Math.max(b.maxX, xx);
      b.minZ = Math.min(b.minZ, zc - half); b.maxZ = Math.max(b.maxZ, zc + half);
    }
    boxes.set(brook, b);
  }
  const box = boxes.get(brook);
  if (!box) return null; // set just above
  if (x < box.minX - within - 1 || x > box.maxX + within + 1 || z < box.minZ - within - 1 || z > box.maxZ + within + 1) return null;
  // The best so far as numbers, not an object a try: this runs every frame.
  let bx = 0;
  let bz = 0;
  let bd = Infinity;
  const span = (from: number, to: number, step: number): void => {
    for (let xx = from; xx <= to; xx += step) {
      if (xx < brook.minX || xx > brook.maxX || brook.riverK(xx) < 0.1) continue;
      const zc = brook.zAt(xx);
      const half = brook.halfAt(xx);
      const d = Math.max(0, Math.hypot(x - xx, z - zc) - half);
      if (d < bd) { bd = d; bx = xx; bz = zc + Math.max(-half, Math.min(half, z - zc)); }
    }
  };
  span(x - within, x + within, 1);
  if (bd === Infinity) return null;
  span(bx - 1, bx + 1, 0.1);
  return bd <= within ? { x: bx, z: bz, d: bd } : null;
}

/** 0..1 how much the birds are about by the water at this darkness (0 day, 1 full dark): all day, fewer at dusk, none at night. */
export const dayBirds = (darkness = 0): number => 1 - clamp01((darkness - 0.2) / 0.4);

/**
 * What to play at (x, z): `level` 0..1 how near the river is (1 on its water, nothing from `heardFrom` m), `babble` the bright water over stones (most
 * at the crossing), `murmur` the low run of the deep reaches, both louder with the stream up and in rain; `at` the nearest point of the river to pan
 * them to; `birdsEvery` the seconds between bird calls (Infinity at night or out of earshot); `willows` how much their leaves rustle (the wind, by day).
 * `weather` is { streamLevel 0..1, rain 0..1, darkness 0..1, wind 0..1 }.
 */
export function riverHeard(
  brook: HeardBrook | null | undefined,
  x: number,
  z: number,
  weather: { streamLevel?: number; rain?: number; darkness?: number; wind?: number } = {},
  p: typeof DEFAULT_RIVER_SOUND_PARAMS = DEFAULT_RIVER_SOUND_PARAMS,
): RiverSound {
  const quiet: RiverSound = { level: 0, babble: 0, murmur: 0, at: null, birdsEvery: Infinity, birds: 0, willows: 0 };
  const near = nearestRiver(brook, x, z, p.heardFrom);
  if (!near || !brook) return quiet; // (no brook has no near)
  const { streamLevel = 0, rain = 0, darkness = 0, wind = 0 } = weather;
  const level = (1 - clamp01(near.d / p.heardFrom)) ** 2 * clamp01(brook.riverK(near.x) * 1.5);
  if (level <= 0) return quiet;
  const swell = 1 + p.upBoost * clamp01(streamLevel) + p.rainBoost * clamp01(rain);
  const cross = brook.crossing();
  const riffle = cross ? clamp01(1 - Math.abs(near.x - cross.x) / p.crossingReach) : 0;
  // The other riffles (#1000), each babbling over its own stones; the crossing's stays the loudest.
  if (!riffleXs.has(brook)) riffleXs.set(brook, (brook.riffles?.() ?? []).filter((r) => !r.crossing).map((r) => r.x));
  let other = 0;
  for (const rx of riffleXs.get(brook) ?? []) other = Math.max(other, 1 - Math.abs(near.x - rx) / p.riffleReach);
  const day = dayBirds(darkness);
  const birds = level > 0.05 ? day * clamp01(1 - rain * 0.7) : 0; // fewer calls in the rain
  return {
    level,
    babble: level * swell * (0.35 + Math.max(p.crossingBoost * riffle, p.riffleBoost * clamp01(other))),
    murmur: level * swell * 0.55,
    at: { x: near.x, z: near.z },
    birds,
    birdsEvery: birds > 0.05 ? p.birdsEvery / birds : Infinity,
    willows: level * day * clamp01(wind) * p.willowWind,
  };
}
