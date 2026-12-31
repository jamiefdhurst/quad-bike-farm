// The post's driver and her round (#122): who she is and what she wears, the steps of her call at the barn (out of the cab, round to the back door, the
// parcel out, to the barn door, back in), when she waves as she drives by, and the running joke she has with Jess, which the farm keeps from day to day.
// Pure: no Three.js, no sound. traffic.ts plans the visit with `postSteps`; trafficView.ts poses her from `driver.action`; trafficHost.ts says the lines.

/**
 * The post's driver: a woman on the girls' model, a little older than them, with bright copper hair always tied back in a ponytail, so she is never
 * taken for either girl (Amy is fair, Jess black-haired, the neighbour grey).
 */
import { isFiniteNumber, isInteger, isObjectLike, prop } from '../core/saveData.ts';

type XZ = { x: number; z: number };
/** A van where it stands: (x, z) heading `yaw`. */
export interface Van { x: number; z: number; yaw: number }
/** A spot in the van's frame. */
export interface VanSpot { lx: number; lz: number }
/** One step of her call, in traffic.ts's step language plus `act` (see `postSteps`); a type, so it reads as a plain record where a visit's steps are listed. */
export type PostStep = {
  type: string;
  event?: string;
  act?: string;
  seconds?: string;
  doors?: Record<string, string>;
  startEvent?: string;
  endEvent?: string;
  carry?: boolean;
  at?: XZ;
  from?: XZ;
  move?: number[];
  into?: XZ;
  back?: number[];
  seat?: boolean;
  to?: XZ[];
  hold?: string;
};
/** Her outfit for outfit.js (a type, not an interface, so it reads as a plain record where roles take one). */
export type PostieOutfit = {
  colors: Record<string, string>;
  polo: string;
  shorts: string;
  style: { kind: string; ponytail: boolean; band: string };
  boots: string;
  logo: { horn: boolean; across: number; down: number; width: number; height: number; grid: number };
  levelCollar: boolean;
  poloCut: { hemDrop: number };
  jumper?: string;
  fleece?: boolean;
  coat?: string;
  waterproof?: boolean;
};
/** The joke as the farm keeps it. */
export interface Joke { step: number; day: number | null; told: number; last: number | null }

export const POSTIE = { id: 'postie', name: 'Bev', height: 1.64, hair: '#c8642c', band: '#151515' };

export const DEFAULT_POST_PARAMS = {
  climbSeconds: 2.4, // s to step down out of the cab, or up into it, the door held open
  doorStepSeconds: 1.6, // s to step back from the open driver's door as it shuts, or to open it and step up to it (#1707)
  backOpenSeconds: 1.2, // s to open the back door
  reachSeconds: 3.2, // s to step in to the back, take the parcel off the load and step out again with it
  backShutSeconds: 1.1, // s to swing the back door shut
  putDownSeconds: 1.2, // s to put the parcel down at the barn door
  waveRange: 20, // m: she waves at you or a girl within this as she drives by, near enough to see it (30 was too far, found testing #1204)
  waveEvery: 45, // s before she waves at the same one again
  waveSeconds: 2.2, // s a wave lasts
  waveSpeedMax: 11, // m/s: faster than this she keeps both hands on the wheel
  chatRange: 30, // m: Jess within this of the barn door comes over to meet her there, or has a word from where she is (Amy the same, without coming over)
  meetWeight: 4, // how keen Jess is to come over to the barn door as the van stops, against the rest of what she might do (npc/meetPost.ts, #1557)
  meetAhead: 1.6, // m in front of Bev Jess stands to meet her, facing her over the parcel
  meetThere: 1.5, // m from that spot that counts as there
  noticeSeconds: 8, // s Bev gives Jess, near and free, to choose to come over before she has the word with her from where she is
  fetchSeconds: 30, // s Bev keeps her word for Jess while she is off fetching a jumper or a coat, before she turns to Amy or you
  greetRange: 14, // m: you within this of the barn door get a word from her (when Jess isn't there)
  chatHoldSeconds: 14, // s at most she stays at the door for the word with Jess
  warmFrom: 15, // °C: from this she is in her polo alone; under it, her fleece over it
  jacketBelow: 7, // °C: under this, or in rain, her red jacket over everything
};

export const POST_PARAM_RANGES = {
  climbSeconds: [1, 6, 0.1],
  doorStepSeconds: [0.6, 4, 0.1],
  backOpenSeconds: [0.4, 4, 0.1],
  reachSeconds: [0.5, 5, 0.1],
  backShutSeconds: [0.4, 4, 0.1],
  putDownSeconds: [0.4, 4, 0.1],
  waveRange: [5, 80, 1],
  waveEvery: [5, 300, 5],
  waveSeconds: [0.5, 6, 0.1],
  waveSpeedMax: [2, 20, 0.5],
  chatRange: [5, 80, 1],
  meetWeight: [0, 10, 0.1],
  meetAhead: [0.8, 4, 0.1],
  meetThere: [0.5, 4, 0.1],
  noticeSeconds: [0, 30, 1],
  fetchSeconds: [0, 60, 1],
  greetRange: [3, 40, 1],
  chatHoldSeconds: [3, 40, 1],
  warmFrom: [0, 30, 1],
  jacketBelow: [-10, 20, 1],
};

const POLO = '#c8102e'; // the post's red
const FLEECE = '#1f2a44'; // navy
const JACKET = '#b3141f'; // a brighter red, the waterproof
const SHORTS = '#1f2a44';
const BOOTS = '#17181a'; // black walking boots: in the model's slip-ons the ends of its jeans, painted as her bare legs, stood off her ankles as cuffs (#1553)
// The post's horn on her polo's chest (world/postHorn.ts), not the farm's hare: on her right, where her satchel's strap, from her left shoulder, never crosses it.
const HORN = { horn: true, across: -0.08, down: 0.085, width: 0.04, height: 0.04, grid: 9 };
// Her polo's tail stops inside her waistband: at the girls' 3.5 cm its edge came through the back of her shorts as she squats, red on navy (#1562).
const SHORT_TAIL = { hemDrop: 0.018 };

/**
 * What she has on today, for the weather: her red uniform polo always and navy shorts and black boots in any weather (the post's way), her navy fleece over the polo when it
 * is cool, and her red waterproof over that when it is cold or wet. `wears` names the layers, for the panel and the tests; the rest is an outfit for outfit.js.
 */
export function postieOutfit(
  { temperature = 12, rain = 0 }: { temperature?: number; rain?: number } = {},
  p: Pick<typeof DEFAULT_POST_PARAMS, 'jacketBelow' | 'warmFrom'> = DEFAULT_POST_PARAMS,
): { outfit: PostieOutfit; wears: string[] } {
  const jacket = temperature < p.jacketBelow || rain > 0.1;
  const fleece = !jacket && temperature < p.warmFrom;
  const outfit: PostieOutfit = {
    colors: { hair: POSTIE.hair, shirt: POLO, shoes: '#1d1d1f', trousers: 'skin' },
    polo: POLO,
    shorts: SHORTS,
    boots: BOOTS,
    logo: HORN,
    levelCollar: true,
    poloCut: SHORT_TAIL,
    style: { kind: 'polo', ponytail: true, band: POSTIE.band }, // her hair tied back every day (outfit.js `addPonytail`)
    ...(fleece ? { jumper: FLEECE, fleece: true } : {}),
    ...(jacket ? { coat: JACKET, waterproof: true } : {}),
  };
  return { outfit, wears: ['polo', ...(fleece ? ['fleece'] : []), ...(jacket ? ['jacket'] : []), 'shorts', 'satchel'] };
}

/** Weather for each uniform she has, one of each (#1555): she is dressed in every one behind the start card, so none is fitted as she sets out. */
export function uniformWeathers({ jacketBelow, warmFrom }: Pick<typeof DEFAULT_POST_PARAMS, 'jacketBelow' | 'warmFrom'> = DEFAULT_POST_PARAMS): { temperature: number, rain: number }[] {
  return [jacketBelow, warmFrom, jacketBelow - 1].map((temperature) => ({ temperature, rain: 0 }));
}

/** A point `lx` along the van's +X (its nearside, the driver's left) and `lz` forward, from a van at (x, z) heading `yaw`, in the world. */
export function vanToWorld(van: Van, lx: number, lz: number): XZ {
  const c = Math.cos(van.yaw);
  const s = Math.sin(van.yaw);
  return { x: van.x + lx * c + lz * s, z: van.z - lx * s + lz * c };
}

/** A world point in the frame of a van at (x, z) heading `yaw`: { lx, lz }. */
export function worldToVan(van: Van, x: number, z: number): VanSpot {
  const dx = x - van.x;
  const dz = z - van.z;
  const c = Math.cos(van.yaw);
  const s = Math.sin(van.yaw);
  return { lx: dx * c - dz * s, lz: dx * s + dz * c };
}

/** Where the parcel for the farm stands across the load, in the van's frame: over to her side of the back, and in far enough that it and her hands come out clear of the opening's edge. */
export const LOAD_X = 0.16;

/** Where she stands round the post's Crag, in its frame: beside the driver's door, behind the back door, and the corners she walks round. */
export const VAN_SPOTS: Record<'door' | 'clear' | 'back' | 'load' | 'backCorner' | 'frontCorner' | 'nearBack' | 'nearFront', VanSpot> = {
  door: { lx: -1.45, lz: -0.15 }, // beside the open driver's door, about where the girls stand to step in (cabModel.js CAB_STAND), inside its swing
  clear: { lx: -1.45, lz: -0.7 }, // a step back from there, behind the door's swing, where she stands while it opens or shuts (#1707)
  back: { lx: 0.35, lz: -3.05 }, // behind the back door, on the side away from its hinge, so it swings past her
  load: { lx: LOAD_X, lz: -2.2 }, // stepped in to the open back, square to the parcel, near enough to lift it off the load (#1554)
  backCorner: { lx: -1.5, lz: -2.95 }, // the offside back corner, on her way round from the cab
  frontCorner: { lx: -1.5, lz: 3.0 }, // and the front one
  nearBack: { lx: 1.5, lz: -2.95 }, // the nearside's corners, if the barn door is that side
  nearFront: { lx: 1.5, lz: 3.0 },
};

/**
 * Her way from the back door to the barn door and back to the cab (behind its door's swing, `cabIn`), round whichever side of the van is nearer the door: { toDoor, toCab }, world points.
 * Neither cuts through the van.
 */
export function postRoutes(van: Van, door: XZ): { toDoor: XZ[]; toCab: XZ[] } {
  const d = worldToVan(van, door.x, door.z);
  const w = (s: VanSpot): XZ => vanToWorld(van, s.lx, s.lz);
  const near = d.lx > 0.3; // the barn door is off the nearside
  const ahead = d.lz > -1;
  const toDoor = near ? [w(VAN_SPOTS.nearBack), ...(ahead ? [w(VAN_SPOTS.nearFront)] : []), door] : [w(VAN_SPOTS.backCorner), ...(ahead ? [w(VAN_SPOTS.frontCorner)] : []), door];
  const toCab = near ? [...(ahead ? [w(VAN_SPOTS.nearFront)] : [w(VAN_SPOTS.nearBack)]), ...(ahead ? [w(VAN_SPOTS.frontCorner)] : [w(VAN_SPOTS.backCorner)]), w(VAN_SPOTS.clear)] : [...(ahead ? [w(VAN_SPOTS.frontCorner)] : [w(VAN_SPOTS.backCorner)]), w(VAN_SPOTS.clear)];
  return { toDoor, toCab };
}

/** Where Jess stands to meet her (#1557): `ahead` metres in front of her as she stands at the barn door, the parcel between them, facing her. */
export function meetSpot(van: Van, door: XZ, ahead: number = DEFAULT_POST_PARAMS.meetAhead): XZ & { facing: number } {
  const { toDoor } = postRoutes(van, door);
  const from = toDoor[toDoor.length - 2];
  const facing = Math.atan2(door.x - from.x, door.z - from.z);
  return { x: door.x + Math.sin(facing) * ahead, z: door.z + Math.cos(facing) * ahead, facing: Math.atan2(-Math.sin(facing), -Math.cos(facing)) };
}

/**
 * The steps of the post's call once the van has stopped at the barn (`van` { x, z, yaw } where it stands), in traffic.ts's step language plus `act`:
 * { type: 'act', act, seconds, doors: { driver | back: curve }, startEvent, endEvent, carry }. Acts: climbOut, stepBack, openBack, reach, shutBack, putDown, stepUp, climbIn. One with `from` moves her
 * from it to `at` over its `move` span (`actSpot`); one with `into` steps in from `at` over `move` and out again backwards over `back`, facing the van throughout.
 * The door curves: 'openShut' (opens at the start, shuts at the end), 'open', 'shut', and the cab's own (`doorAt`).
 */
export function postSteps(van: Van, door: XZ): PostStep[] {
  const w = (s: VanSpot): XZ => vanToWorld(van, s.lx, s.lz);
  const { toDoor, toCab } = postRoutes(van, door);
  return [
    { type: 'event', event: 'arrived' }, // the handbrake on and the engine off
    ...cabOut(van),
    { type: 'walk', to: [w(VAN_SPOTS.backCorner), w(VAN_SPOTS.back)] },
    { type: 'act', act: 'openBack', seconds: 'backOpenSeconds', doors: { back: 'open' }, startEvent: 'backOpen', at: w(VAN_SPOTS.back) },
    { type: 'act', act: 'reach', seconds: 'reachSeconds', carry: true, endEvent: 'takeParcel', at: w(VAN_SPOTS.back), into: w(VAN_SPOTS.load), move: [0, 0.3], back: [0.7, 1] },
    { type: 'act', act: 'shutBack', seconds: 'backShutSeconds', doors: { back: 'shut' }, endEvent: 'backShut', at: w(VAN_SPOTS.back) },
    { type: 'walk', to: toDoor },
    { type: 'act', act: 'putDown', seconds: 'putDownSeconds', carry: false, endEvent: 'parcel', at: door },
    { type: 'wait', seconds: 'parcelSeconds', event: 'atDoor', at: door, hold: 'chatHoldSeconds' }, // a word, or Jess on her way over for one, keeps her here
    { type: 'walk', to: toCab },
    ...cabIn(van),
    { type: 'event', event: 'started' }, // the engine on and the handbrake off
  ];
}

/**
 * Out of the cab (#1707): she climbs down with the driver's door held open, then steps back behind its swing as it shuts, so it never shuts through
 * her. Bev's and the tuner's (traffic.ts), ending at `VAN_SPOTS.clear`.
 */
export function cabOut(van: Van): PostStep[] {
  const w = (s: VanSpot): XZ => vanToWorld(van, s.lx, s.lz);
  return [
    { type: 'act', act: 'climbOut', seconds: 'climbSeconds', doors: { driver: 'openHold' }, startEvent: 'doorOpen', at: w(VAN_SPOTS.door) },
    { type: 'act', act: 'stepBack', seconds: 'doorStepSeconds', doors: { driver: 'shutAfter' }, endEvent: 'doorShut', from: w(VAN_SPOTS.door), at: w(VAN_SPOTS.clear), move: [0, 0.55] },
  ];
}

/** Back into the cab, from `VAN_SPOTS.clear`: she opens the door from behind its swing, steps up to it and climbs in, and it is shut from the seat. */
export function cabIn(van: Van): PostStep[] {
  const w = (s: VanSpot): XZ => vanToWorld(van, s.lx, s.lz);
  return [
    { type: 'act', act: 'stepUp', seconds: 'doorStepSeconds', doors: { driver: 'openFirst' }, startEvent: 'doorOpen', from: w(VAN_SPOTS.clear), at: w(VAN_SPOTS.door), move: [0.35, 0.8] },
    { type: 'act', act: 'climbIn', seconds: 'climbSeconds', doors: { driver: 'holdShut' }, endEvent: 'doorShut', at: w(VAN_SPOTS.door), seat: true },
  ];
}

/**
 * Where she is `k` (0..1) through an act: stood at `at`, or, for one with `from`, walking from it to `at` over its `move` span, or, for one with `into`, stepping
 * in to it over `move` and backwards out to `at` over `back`. { x, z, walking, backwards }.
 */
export function actSpot(s: { at: XZ; from?: XZ | null; move?: number[]; into?: XZ | null; back?: number[] }, k: number): XZ & { walking: boolean; backwards?: boolean } {
  if (s.into) {
    if (!s.move || !s.back) throw new TypeError('postRound: an act with `into` needs its `move` and `back` spans');
    const part = ([a, b]: number[]): number => Math.min(1, Math.max(0, (k - a) / (b - a)));
    const [go, out] = [part(s.move), part(s.back)];
    const f = go - out;
    const backwards = out > 0 && out < 1;
    return { x: s.at.x + (s.into.x - s.at.x) * f, z: s.at.z + (s.into.z - s.at.z) * f, walking: backwards || (go > 0 && go < 1), backwards };
  }
  if (!s.from) return { x: s.at.x, z: s.at.z, walking: false };
  if (!s.move) throw new TypeError('postRound: an act with `from` needs its `move` span');
  const [a, b] = s.move;
  const f = Math.min(1, Math.max(0, (k - a) / (b - a)));
  return { x: s.from.x + (s.at.x - s.from.x) * f, z: s.from.z + (s.at.z - s.from.z) * f, walking: f > 0 && f < 1 };
}

/** How open a door is (0 shut, 1 open) at `k` (0..1) through an act, by its curve. */
export function doorAt(curve: string, k: number): number {
  if (curve === 'open') return k;
  if (curve === 'openHold') return Math.min(1, k / 0.25); // opened as she starts, and left open
  if (curve === 'holdShut') return k > 0.78 ? Math.max(0, (1 - k) / 0.22) : 1; // open throughout, shut at the end
  if (curve === 'shutAfter') return k < 0.45 ? 1 : Math.max(0, (1 - k) / 0.55); // shut once she is nearly clear of it
  if (curve === 'openFirst') return Math.min(1, k / 0.35); // opened before she steps up
  if (curve === 'shut') return 1 - k;
  if (curve === 'openShut') return k < 0.25 ? k / 0.25 : k > 0.78 ? Math.max(0, (1 - k) / 0.22) : 1;
  return 0;
}

/**
 * Who she waves at as she drives by: the first of `watchers` ({ id, x, z }) within `waveRange` and not behind her, that she has not waved at in the last
 * `waveEvery` seconds (`waved` { id: time }), while she is driving no faster than `waveSpeedMax`. Null if nobody.
 */
export function waveAt<W extends { id: string; x: number; z: number }>({
  drive,
  watchers,
  waved = {},
  now,
  p = DEFAULT_POST_PARAMS,
}: {
  drive: { x: number; z: number; yaw: number; speed: number } | null | undefined;
  watchers: W[];
  waved?: Record<string, number | undefined>;
  now: number;
  p?: Pick<typeof DEFAULT_POST_PARAMS, 'waveSpeedMax' | 'waveRange' | 'waveEvery'>;
}): W | null {
  if (!drive || drive.speed < 0.5 || drive.speed > p.waveSpeedMax) return null;
  const fx = Math.sin(drive.yaw);
  const fz = Math.cos(drive.yaw);
  for (const w of watchers) {
    const dx = w.x - drive.x;
    const dz = w.z - drive.z;
    const d = Math.hypot(dx, dz);
    if (d > p.waveRange || d < 1.5) continue;
    if ((dx * fx + dz * fz) / d < -0.3) continue; // behind her: she'd not see them in time
    const was = waved[w.id];
    if (was !== undefined && now - was < p.waveEvery) continue;
    return w;
  }
  return null;
}

/**
 * The running joke with Jess (#122): Jess's pink wellies, ordered, waited for, come, too small, sent back and waited for again. One step a day they meet
 * at the door; after the last it goes back to `LOOP_TO` and runs on. Each step is a line key of Jess's (`postJess<n>`) and of the driver's (`joke<n>`).
 */
export const JOKE_STEPS = 8;
export const LOOP_TO = 1;

/** The joke as the farm keeps it: which step is next, and the day it was last told (so it moves on once a day). */
export function freshJoke(): Joke {
  return { step: 0, day: null, told: 0, last: null };
}

/** A saved joke made safe to use: anything missing or out of range starts it again. */
export function validJoke(saved: unknown): Joke {
  if (!isObjectLike(saved)) return freshJoke();
  const s = prop(saved, 'step');
  const l = prop(saved, 'last');
  const day = prop(saved, 'day');
  const told = prop(saved, 'told');
  const step = isInteger(s) && s >= 0 && s < JOKE_STEPS ? s : 0;
  const last = isInteger(l) && l >= 0 && l < JOKE_STEPS ? l : null;
  return { step, day: isFiniteNumber(day) ? day : null, told: isFiniteNumber(told) ? told : 0, last };
}

/**
 * Today's step of the joke: told once a day, so a second word on the same day repeats today's step with nothing new (`again`). Returns { step, again } and
 * moves the joke on (mutates it) the first time each day.
 */
export function tellJoke(joke: Joke, day: number): { step: number; again: boolean } {
  if (joke.day === day && joke.last !== null) return { step: joke.last, again: true };
  const step = joke.step;
  joke.last = step;
  joke.step = step + 1 >= JOKE_STEPS ? LOOP_TO : step + 1;
  joke.day = day;
  joke.told += 1;
  return { step, again: false };
}

/** Whether the post has called today already (`calledDay`), so it comes once a day. */
export const postDueToday = (calledDay: number | null | undefined, day: number): boolean => calledDay !== day;
