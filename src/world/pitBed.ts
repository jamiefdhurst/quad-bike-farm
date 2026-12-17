// The gravel pit's sound (#1005): it comes in over the same 40 m outside the pit's hedge as the pit's ground (`quarry.weight`), so you hear it
// riding up to the lane gate, and is gone out in the open. The wind over the lip, jackdaws and rooks off the walls by day (sand martins in summer),
// the screening plant's loose tin and the site cabin's door in the wind, the pond's drip and frogs, and a car now and then on the lane, faint.
// Pure: where you are, the pit (quarry.js), the day and the date in, how much of each out; the sound is made on the spot by `audio/pitAudio.ts`.

import { dayBirds } from './riverBed.ts';
import { pondEdge, FROG_MONTHS, type PondEllipse } from './woodsBed.ts';

export const DEFAULT_PIT_SOUND_PARAMS = {
  windCalm: 0.15, // how much the wind moans over the lip in a calm, as a share of a full wind's
  crowsEvery: 7, // seconds between one jackdaw's or rook's call and the next, in the pit by day, on average
  martinsEvery: 5, // seconds between sand martins' twitters over the pond in summer
  tinEvery: 6, // seconds between the plant's loose tin banging in a full wind, stood by it
  doorEvery: 14, // seconds between the cabin door's creaks in a full wind, stood by it
  plantReach: 60, // m from the plant at which its tin and the cabin's door have fallen to nothing
  pondReach: 30, // m from the pond's edge at which its drip and frogs have fallen to nothing
  dripEvery: 3, // seconds between drips into the pond, stood at its edge
  frogsEvery: 6, // seconds between frogs' croaks at the pond's edge on a spring evening
  carsEvery: 25, // seconds between cars heard passing on the lane by day, faint (half as many at night)
};

export const PIT_SOUND_RANGES = {
  windCalm: [0, 1, 0.05],
  crowsEvery: [1, 60, 0.5],
  martinsEvery: [1, 60, 0.5],
  tinEvery: [1, 60, 0.5],
  doorEvery: [2, 120, 1],
  plantReach: [10, 150, 1],
  pondReach: [5, 80, 1],
  dripEvery: [0.5, 20, 0.5],
  frogsEvery: [1, 60, 0.5],
  carsEvery: [4, 180, 1],
};

/** Farm months (0 for January) the sand martins are here, nesting in the pit's sand faces: April to August. */
export const MARTIN_MONTHS: number[] = [3, 7];

type XZ = { x: number; z: number };

/** What the pit's sound reads of the quarry (quarry.ts `createQuarry`). */
export interface HeardPit {
  weight(x: number, z: number): number;
  pit?: { plant?: XZ | null; pond?: PondEllipse | null } | null;
  pond?: PondEllipse | null;
  gate?: XZ | null;
}

/** What the pit sounds like at a point (`pitHeard`). */
export interface PitSound {
  level: number; wind: number; crows: number; crowsEvery: number; martins: number; martinsEvery: number; tin: number; tinEvery: number; door: number; doorEvery: number;
  plantAt: XZ | null; pond: number; pondAt: XZ | null; dripEvery: number; frogsEvery: number; cars: number; carsEvery: number; laneAt: XZ | null;
}

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const smoothstep = (a: number, b: number, x: number): number => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const every = (base: number, share: number): number => (share > 0.05 ? base / share : Infinity);

/**
 * What to play at (x, z): `level` 0..1 how far in you are (`quarry.weight`); `wind` the moan over the lip; `crows`, `martins`, `tin`, `door`, `pond`,
 * `frogs` and `cars` 0..1 each, with their `...Every` (seconds, Infinity when none) and where the plant, the pond and the lane gate are (`plantAt`,
 * `pondAt`, `laneAt`, null when not heard). `state` is { darkness 0..1, wind 0..1, month (0 January), rain 0..1 }.
 */
export function pitHeard(
  quarry: HeardPit | null | undefined,
  x: number,
  z: number,
  state: { darkness?: number; wind?: number; month?: number; rain?: number } = {},
  p: typeof DEFAULT_PIT_SOUND_PARAMS = DEFAULT_PIT_SOUND_PARAMS,
): PitSound {
  const quiet: PitSound = {
    level: 0, wind: 0, crows: 0, crowsEvery: Infinity, martins: 0, martinsEvery: Infinity, tin: 0, tinEvery: Infinity, door: 0, doorEvery: Infinity,
    plantAt: null, pond: 0, pondAt: null, dripEvery: Infinity, frogsEvery: Infinity, cars: 0, carsEvery: Infinity, laneAt: null,
  };
  const level = quarry ? quarry.weight(x, z) : 0;
  if (level <= 0 || !quarry) return quiet; // (no quarry is level 0)
  const { darkness = 0, wind = 0, month = 4, rain = 0 } = state;
  const heard = level > 0.05;
  const day = dayBirds(darkness);
  const wet = 1 - 0.7 * clamp01(rain);
  const crows = heard ? level * day * wet : 0;
  const martins = heard && month >= MARTIN_MONTHS[0] && month <= MARTIN_MONTHS[1] ? level * day * wet : 0;
  const plant = quarry.pit?.plant ?? null;
  const near = plant && heard ? (1 - clamp01(Math.hypot(x - plant.x, z - plant.z) / p.plantReach)) ** 2 : 0;
  const gust = clamp01(wind);
  const tin = near * smoothstep(0.1, 0.8, gust);
  const door = near * smoothstep(0.2, 0.9, gust);
  const pondShape = quarry.pit?.pond ?? quarry.pond ?? null;
  const pond = heard && pondShape ? (1 - clamp01(pondEdge(pondShape, x, z) / p.pondReach)) ** 2 : 0;
  const frogs = pond * (month >= FROG_MONTHS[0] && month <= FROG_MONTHS[1] ? 0.5 + 0.5 * smoothstep(0.2, 0.5, darkness) : 0);
  const cars = heard ? level * (0.5 + 0.5 * day) : 0;
  const lane = quarry.gate ?? null;
  return {
    level,
    wind: level * (p.windCalm + (1 - p.windCalm) * gust),
    crows,
    crowsEvery: every(p.crowsEvery, crows),
    martins,
    martinsEvery: every(p.martinsEvery, martins),
    tin,
    tinEvery: every(p.tinEvery, tin),
    door,
    doorEvery: every(p.doorEvery, door),
    plantAt: near > 0 && plant ? { x: plant.x, z: plant.z } : null,
    pond,
    pondAt: pond > 0 && pondShape ? { x: pondShape.x, z: pondShape.z } : null,
    dripEvery: every(p.dripEvery, pond),
    frogsEvery: every(p.frogsEvery, frogs),
    cars,
    carsEvery: every(p.carsEvery, cars),
    laneAt: cars > 0 && lane ? { x: lane.x, z: lane.z } : null,
  };
}
