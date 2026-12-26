// Nether Thornby's sound (#1027): the village heard as you come into it, over the same kind of 40 m fade as the wood's and the pit's, each place
// along it with something of its own. The brook under the lane's bridge, a car going through now and then, the A-road's hum at the street's east end,
// the pub's murmur and clink (louder at evening) and its door, the bell on the shop door, the pumps' click and the garage's compressor (in its hours),
// a dog in a cottage garden, rooks in the street's oaks and the wind in the slates.
// Pure: the village's layout, the brook, the road network, where you are, the hour and the weather in, how much of each out; the sound is made on the
// spot by `audio/villageAudio.ts`.

import { roadNetwork } from './roads.ts';
import type { VillageShapeLayout } from './village.ts';

type XZ = { x: number, z: number };

export const DEFAULT_VILLAGE_SOUND_PARAMS = {
  fade: 40, // m outside the village's area over which its sound comes in
  brookReach: 30, // m from the lane's bridge at which the brook under it has fallen to nothing
  pubReach: 45, // m from the pub's door at which its murmur has fallen to nothing
  doorEvery: 40, // seconds between the pub's door opening at its busiest, stood by it
  shopReach: 25, // m from the shop's door at which its bell has fallen to nothing
  bellEvery: 35, // seconds between the shop door's bell while the shop is open, stood by it
  garageReach: 50, // m from the pumps at which the garage's sounds have fallen to nothing
  pumpEvery: 18, // seconds between a pump's nozzle clicking off in the garage's hours, stood by it
  compressorOn: 0.3, // share of the garage's hours its compressor is running
  roadReach: 150, // m from the A-road's junction at which its hum has fallen to nothing
  carsEvery: 40, // seconds between cars going through the village by day (half as many at night)
  carReach: 60, // m from the street at which a car going through it has fallen to nothing
  dogEvery: 30, // seconds between the dog's barks by day, stood by its garden
  dogReach: 60, // m from the dog's garden at which its bark has fallen to nothing
  rooksEvery: 9, // seconds between rooks' caws in the street's oaks by day
  slatesWind: 1, // how much the roofs' slates tick and the wind whistles over them in a full wind
};

export type VillageSoundParams = typeof DEFAULT_VILLAGE_SOUND_PARAMS;

/** Where each of the village's sounds comes from: see `villageSpots`. */
export interface VillageSpots {
  area: { minX: number, maxX: number, minZ: number, maxZ: number };
  bridge: XZ | null; pub: XZ; shop: XZ; pumps: XZ; garage: XZ; road: XZ | null; street: XZ[]; dog: XZ; oaks: XZ[];
}

/** What to play in the village: see `villageHeard`. */
export interface VillageHeard {
  level: number; brook: number; bridgeAt: XZ | null; pub: number; pubAt: XZ | null; doorEvery: number; bell: number; shopAt: XZ | null; bellEvery: number;
  pumps: number; pumpAt: XZ | null; pumpEvery: number; compressor: number; garageAt: XZ | null; road: number; roadAt: XZ | null; cars: number; carsEvery: number;
  streetAt: XZ | null; dog: number; dogAt: XZ | null; dogEvery: number; rooks: number; rooksEvery: number; oakAt: XZ | null; slates: number;
}

/** The parts of the village's sound that have a loudness of their own, as `VillageHeard` names them. */
const PARTS = ['brook', 'pub', 'bell', 'pumps', 'compressor', 'road', 'dog', 'rooks', 'slates'] as const;

export const VILLAGE_SOUND_RANGES = {
  fade: [5, 120, 1],
  brookReach: [5, 80, 1],
  pubReach: [10, 120, 1],
  doorEvery: [5, 300, 1],
  shopReach: [5, 80, 1],
  bellEvery: [5, 300, 1],
  garageReach: [10, 150, 1],
  pumpEvery: [3, 120, 1],
  compressorOn: [0, 1, 0.05],
  roadReach: [30, 400, 5],
  carsEvery: [5, 300, 1],
  carReach: [10, 200, 1],
  dogEvery: [5, 300, 1],
  dogReach: [10, 150, 1],
  rooksEvery: [2, 60, 0.5],
  slatesWind: [0, 2, 0.05],
};

/** The cottage whose garden the dog is in: a north-side one partway along the street. */
export const DOG_COTTAGE = 'n4';

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const smoothstep = (a: number, b: number, x: number): number => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const every = (base: number, share: number): number => (share > 0.05 ? base / share : Infinity);
const near = (at: XZ | null, x: number, z: number, reach: number): number => (at ? (1 - clamp01(Math.hypot(x - at.x, z - at.z) / reach)) ** 2 : 0);
const outside = (r: VillageSpots['area'], x: number, z: number): number => Math.hypot(Math.max(r.minX - x, 0, x - r.maxX), Math.max(r.minZ - z, 0, z - r.maxZ));

/**
 * How busy the pub is at `hour` (0..24), 0..1: shut until 11:00, a lunchtime trade (0.35) to 14:30, quiet in the afternoon (0.15), filling from 17:00
 * to full from 19:00 to 22:30, and empty after last orders by 23:30.
 */
export function pubLevel(hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  if (h < 11 || h >= 23.5) return 0;
  if (h < 12) return 0.35 * smoothstep(11, 12, h);
  if (h < 14.5) return 0.35;
  if (h < 17) return 0.15 + 0.2 * (1 - smoothstep(14.5, 15.5, h));
  if (h < 19) return 0.15 + 0.85 * smoothstep(17, 19, h);
  if (h < 22.5) return 1;
  return 1 - smoothstep(22.5, 23.5, h);
}

/** Whether the garage (and the shop, which keeps its hours) is open at `hour`: 08:00 to 18:00, 0..1 with half an hour either side. */
export function garageLevel(hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  return smoothstep(7.75, 8.25, h) * (1 - smoothstep(17.75, 18.25, h));
}

/**
 * Where each of the village's sounds comes from, in game metres, worked out once from the layout: null on a farm without the new village. `brook`
 * is the farm's (brook.js), for where it passes under the lane.
 */
export function villageSpots(layout: VillageShapeLayout | null | undefined, brook: { culvert?: unknown, zAt(x: number): number } | null = null): VillageSpots | null {
  if (!layout) return null;
  const v = layout.village;
  if (!v?.garage?.forecourt) return null;
  const roads = roadNetwork(layout);
  const street = roads.road('street')?.samples ?? [];
  const end = roads.road('streetEnd')?.samples ?? [];
  const lane = layout.publicLane;
  const pumps = v.garage.pumps;
  const bridge = brook?.culvert ? { x: laneOf(lane).x, z: brook.zAt(laneOf(lane).x) } : null;
  const dog = v.cottages.find((c) => c.id === DOG_COTTAGE) ?? v.cottages[0];
  // The dog's garden is behind its cottage, on the side away from the street.
  const back = Math.cos(dog.yaw ?? 0) > 0 ? -1 : 1;
  return {
    area: { ...v.area, minZ: Math.min(v.area.minZ, bridge?.z ?? Infinity) }, // the brook is heard whole from its bridge, which is just outside the village (#1520)
    bridge,
    pub: doorAt(v.pub),
    shop: doorAt(v.shop),
    pumps: { ...pumps.spots[Math.floor(pumps.spots.length / 2)] },
    garage: { x: v.garage.x, z: v.garage.z },
    road: end.length ? { x: end[end.length - 1].x, z: end[end.length - 1].z } : null,
    street: street.map((p) => ({ x: p.x, z: p.z })),
    dog: { x: dog.x, z: dog.z + back * (dog.halfZ + 5) },
    oaks: v.trees.map((t) => ({ x: t.x, z: t.z })),
  };
}

/** The lane the village turns off, which a farm with a village has. */
function laneOf(lane: { x: number } | null | undefined): { x: number } {
  if (!lane) throw new TypeError('the village has no lane'); // reading its x threw
  return lane;
}

/** Where a building's door is, or its middle: a door given as a word (the side it is on) is not a spot. */
function doorAt(b: { x: number, z: number, door?: XZ | string | null }): XZ {
  const d = typeof b.door === 'object' ? b.door : null;
  return { x: d?.x ?? b.x, z: d?.z ?? b.z };
}

/** The point on the street nearest (x, z), from its samples. */
function nearestOn(points: XZ[], x: number, z: number): XZ | null {
  let best: XZ | null = null;
  let bd = Infinity;
  for (const p of points) {
    const d = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

const QUIET: VillageHeard = {
  level: 0, brook: 0, bridgeAt: null, pub: 0, pubAt: null, doorEvery: Infinity, bell: 0, shopAt: null, bellEvery: Infinity, pumps: 0, pumpAt: null, pumpEvery: Infinity,
  compressor: 0, garageAt: null, road: 0, roadAt: null, cars: 0, carsEvery: Infinity, streetAt: null, dog: 0, dogAt: null, dogEvery: Infinity, rooks: 0, rooksEvery: Infinity, oakAt: null, slates: 0,
};

/**
 * What to play at (x, z): `level` 0..1 how far into the village you are; then for each part its loudness 0..1, the seconds between its calls (`...Every`,
 * Infinity when none) and where it comes from (`...At`, null when not heard). `state` is { hour, darkness 0..1, wind 0..1, rain 0..1 }. `compressor` is
 * how loud it is when running: it cuts in and out on a clock of its own in `audio/villageAudio.ts` (`compressorOn` of the garage's hours).
 */
export function villageHeard(
  spots: VillageSpots | null | undefined, x: number, z: number, state: { hour?: number, darkness?: number, wind?: number, rain?: number } = {},
  p: VillageSoundParams = DEFAULT_VILLAGE_SOUND_PARAMS,
): VillageHeard {
  if (!spots) return QUIET;
  const level = 1 - clamp01(outside(spots.area, x, z) / p.fade);
  if (level <= 0) return QUIET;
  const { hour = 12, darkness = 0, wind = 0, rain = 0 } = state;
  const day = 1 - smoothstep(0.35, 0.6, darkness);
  const wet = 1 - 0.7 * clamp01(rain);
  const gust = clamp01(wind);
  const brook = near(spots.bridge, x, z, p.brookReach) * (1 + 0.4 * clamp01(rain));
  const busy = pubLevel(hour);
  const pubNear = near(spots.pub, x, z, p.pubReach);
  const pub = pubNear * busy;
  const open = garageLevel(hour);
  const bell = near(spots.shop, x, z, p.shopReach) * open;
  const garageNear = near(spots.pumps, x, z, p.garageReach);
  const pumps = garageNear * open;
  const compressor = near(spots.garage, x, z, p.garageReach) * open;
  const road = near(spots.road, x, z, p.roadReach) * (0.4 + 0.6 * day);
  const streetAt = nearestOn(spots.street, x, z);
  const cars = level * near(streetAt, x, z, p.carReach) * (0.5 + 0.5 * day); // heard from the street, so faint at the garage and the bridge
  const dog = near(spots.dog, x, z, p.dogReach) * day;
  const oak = nearestOn(spots.oaks, x, z);
  const rooks = level * near(oak, x, z, 60) * day * wet;
  return {
    level,
    brook: Math.min(1, brook),
    bridgeAt: brook > 0 ? spots.bridge : null,
    pub,
    pubAt: pub > 0 ? spots.pub : null,
    doorEvery: every(p.doorEvery, pubNear * busy),
    bell,
    shopAt: bell > 0 ? spots.shop : null,
    bellEvery: every(p.bellEvery, bell),
    pumps,
    pumpAt: pumps > 0 ? spots.pumps : null,
    pumpEvery: every(p.pumpEvery, pumps),
    compressor,
    garageAt: compressor > 0 ? spots.garage : null,
    road,
    roadAt: road > 0 ? spots.road : null,
    cars,
    carsEvery: every(p.carsEvery, cars),
    streetAt: cars > 0 ? streetAt : null,
    dog,
    dogAt: dog > 0 ? spots.dog : null,
    dogEvery: every(p.dogEvery, dog),
    rooks,
    rooksEvery: every(p.rooksEvery, rooks),
    oakAt: rooks > 0 ? oak : null,
    slates: level * p.slatesWind * gust * gust,
  };
}

/** The loudest of the village's parts where `heard` was worked out, by name: what that spot sounds most of (the console, the panel and the tests). */
export function loudestPart(heard: VillageHeard): string | null {
  let best: typeof PARTS[number] | null = null;
  for (const k of PARTS) if (heard[k] > 0.02 && (!best || heard[k] > heard[best])) best = k;
  return best;
}

/** One line for the console and the panel: how far in you are and what is loudest. */
export function describeVillageSound(heard: VillageHeard): string {
  if (!heard.level) return 'not heard here';
  const pct = (v: number): string => `${Math.round(v * 100)}%`;
  const parts = ([['brook', 'the brook'], ['pub', 'the pub'], ['bell', 'the shop bell'], ['pumps', 'the pumps'], ['compressor', 'the compressor'], ['road', 'the A-road'], ['dog', 'the dog'], ['rooks', 'the rooks'], ['slates', 'the slates']] as const)
    .filter(([k]) => heard[k] > 0.02)
    .map(([k, name]) => `${name} ${pct(heard[k])}`);
  return `${pct(heard.level)} in${parts.length ? `: ${parts.join(', ')}` : ''}`;
}
