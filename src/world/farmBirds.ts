// The farm's birds by day (#124): a dawn chorus from the hedges round you as the light comes, thinning to the odd song by mid-morning, and rooks
// going over in a loose flock in the hour before sunset. Pure: the hour, the day's sunrise and sunset, the month and the rain in, which birds are
// due and how thick (`birdsDue`); then `FarmBirds` picks who sings where and when, and sends a flock across, as events for
// audio/farmBirdsAudio.ts to play. The barn's swallows on a warm day and its bats at dusk (#1246) are on the same schedule (`barnBirdsDue`),
// flown round the barn's own walls by `BarnBirds`; the night's birds (#1248) join it too.

import { barnShape, barnFrame, type BarnFrame, type BarnLayout, type BarnShape } from './barn.ts';

export const DEFAULT_FARM_BIRD_PARAMS = {
  volume: 1, // the farm's birds' loudness, on top of the wildlife's own
  chorusEvery: 0.8, // seconds between one bird starting a song and the next at the chorus's thickest (fewer as it thins)
  rookEvery: 200, // seconds between rook flocks going over at the thick of the evening
  maxVoices: 6, // birds sounding at once, at most, wherever you stand
  singerReach: 90, // metres: how far off a singing bird can be (beyond about 120 m nothing is started anyway)
  swallowVolume: 1, // the barn's swallows' loudness, on top of `volume`
  batVolume: 1, // the barn's bats' loudness, on top of `volume`: faint at 1 already
  swallowWarm: 17, // °C: the day's warmest at or above which swallows work round the barn from mid-morning to sunset
  swallowEvery: 2.5, // seconds between one swallow's pass round the barn and the next, at the thick of it
  batEvery: 3, // seconds between one bat's flit round the barn's ends and the next, in the hour after sunset
  owlVolume: 1, // the night's tawny owls' loudness, on top of `volume`
  foxVolume: 1, // a vixen's scream's loudness, on top of `volume`
  owlEvery: 70, // seconds between one owl pair's calls and the next through the night, on average
  foxEvery: 600, // seconds between a vixen's screams in full dark, on average: a few a night
};

export const FARM_BIRD_PARAM_RANGES = {
  volume: [0, 3, 0.05],
  chorusEvery: [0.2, 5, 0.1],
  rookEvery: [20, 900, 10],
  maxVoices: [2, 12, 1], // a passing flock is two voices, so fewer than two would keep the rooks away for good
  singerReach: [20, 120, 5],
  swallowVolume: [0, 3, 0.05],
  batVolume: [0, 3, 0.05],
  swallowWarm: [5, 30, 0.5],
  swallowEvery: [0.5, 20, 0.5],
  batEvery: [0.5, 20, 0.5],
  owlVolume: [0, 3, 0.05],
  foxVolume: [0, 3, 0.05],
  owlEvery: [10, 600, 5],
  foxEvery: [30, 3600, 30],
};

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a: number, b: number, v: number): number => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export const ODD_SONG = 0.12; // how thick the morning's odd song is after the chorus has gone: a song every several seconds
export const ODD_SONG_UNTIL = 10; // the hour by which the odd song has stopped too (it fades over the half hour before)

/** How full the chorus is in a month (0 for January): spring is the thick of it; robins and wrens keep singing through the winter; late summer is the moult's quiet. */
export function chorusSeason(month: number): number {
  if (month >= 2 && month <= 5) return 1;
  if (month === 6) return 0.6;
  if (month === 7 || month === 8) return 0.35;
  return 0.5;
}

/**
 * Which of the farm's birds are due at `hour` (hours after midnight, past 24 the same night going on), 0..1 each:
 * `chorus` from about half an hour before `sunrise` (rising from an hour before), full until three quarters of an hour after and thinning to
 * nothing two hours after, then the odd song (`ODD_SONG`) from sunrise until mid-morning by the clock (`ODD_SONG_UNTIL`), so a game that starts
 * at eight in a summer's morning, long after the chorus, still hears a bird or two; `rooks` in the hour before `sunset`. Rain quietens both, the chorus more.
 */
export function birdsDue(
  hour: number, { sunrise, sunset }: { sunrise: number, sunset: number }, { month = 4, rain = 0 }: { month?: number, rain?: number } = {},
): { chorus: number, rooks: number } {
  const r = clamp01(rain);
  const chorus = smooth(sunrise - 1, sunrise - 0.5, hour) * (1 - smooth(sunrise + 0.75, sunrise + 2, hour));
  const rooks = smooth(sunset - 1, sunset - 0.8, hour) * (1 - smooth(sunset - 0.1, sunset, hour));
  const odd = ODD_SONG * smooth(sunrise, sunrise + 0.25, hour) * (1 - smooth(ODD_SONG_UNTIL - 0.5, ODD_SONG_UNTIL, hour));
  return { chorus: Math.max(chorus * chorusSeason(month), odd) * (1 - 0.7 * r), rooks: rooks * (1 - 0.5 * r) };
}

/**
 * Where a bird can sing from: a point every `every` m along each hedge (fields.js's hedges, straight lines with gaps; none in a gap), and the
 * trees in `trees` ([x, z] each). [{ x, z }].
 */
type XZ = { x: number, z: number };
type XYZ = { x: number, y: number, z: number };
type Random = () => number;

/** A hedge as fields.js draws it: a straight line from (x1, z1), `length` m along the unit way (dx, dz). */
export interface BirdHedge { x1: number; z1: number; dx: number; dz: number; length: number }

export function songSpots<H extends BirdHedge>(hedges: H[], inGap: (h: H, s: number) => boolean, trees: number[][] = [], every = 15): XZ[] {
  const out: XZ[] = [];
  for (const h of hedges) {
    for (let s = every / 2; s < h.length; s += every) if (!inGap(h, s)) out.push({ x: h.x1 + h.dx * s, z: h.z1 + h.dz * s });
  }
  for (const [x, z] of trees) out.push({ x, z });
  return out;
}

/** The species of the chorus, each with how often it is the one to start a song and how long its songs run (seconds). */
export const SINGERS: Record<string, { weight: number, len: number[] }> = {
  blackbird: { weight: 0.35, len: [2, 3.2] },
  robin: { weight: 0.35, len: [1.6, 2.6] },
  wren: { weight: 0.3, len: [3.5, 5] },
};

const ROOK_SPEED = 12; // m/s, a rook's easy flight
const ROOK_HALF_PATH = 100; // m either side of you that a flock's caws are placed along its line
const FORCED_CHORUS = 90; // seconds a forced chorus sings for

export type FarmBirdParams = typeof DEFAULT_FARM_BIRD_PARAMS;

/** A bird starting a song at (x, z), `len` s long. */
export interface SongEvent { kind: 'song'; species: string; x: number; z: number; len: number }

/** A loose flock of rooks going over: its line, height, how long it takes, and its caws `at` seconds after it starts. */
export interface FlockEvent { kind: 'flock'; species: 'rook'; heading: number; height: number; len: number; caws: Array<XZ & { at: number, double: boolean }> }

export class FarmBirds {
  declare spots: XZ[];
  declare p: FarmBirdParams;
  declare random: Random;
  declare t: number;
  declare nextSong: number;
  declare nextFlock: number | null;
  declare voices: number[];
  declare chorusFor: number;
  declare flockNow: boolean;
  declare last: { chorus: number, rooks: number };

  /** `spots` from `songSpots`; `params` a DEFAULT_FARM_BIRD_PARAMS copy (read live, so the panel's changes take). */
  constructor({ spots, params = { ...DEFAULT_FARM_BIRD_PARAMS }, random = Math.random }: { spots: XZ[], params?: FarmBirdParams, random?: Random }) {
    this.spots = spots;
    this.p = params;
    this.random = random;
    this.t = 0;
    this.nextSong = 0;
    this.nextFlock = null; // seconds until the next flock while rooks are due; null until the evening starts
    this.voices = []; // when each sounding bird stops, in this.t's seconds
    this.chorusFor = 0; // seconds of forced chorus left (`force('chorus')`)
    this.flockNow = false; // a flock forced over on the next update
    this.last = { chorus: 0, rooks: 0 };
  }

  /** Starts one now, whatever the hour: 'chorus' sings round you for a minute and a half, 'rooks' sends one flock over. False for anything else. */
  force(kind: unknown): boolean {
    if (kind === 'chorus') this.chorusFor = FORCED_CHORUS;
    else if (kind === 'rooks') this.flockNow = true;
    else return false;
    return true;
  }

  /** How many birds are sounding now. */
  sounding(): number {
    return this.voices.filter((end) => end > this.t).length;
  }

  /** A spot within `singerReach` of (x, z), at random, or null if there is none. */
  singerNear(x: number, z: number): XZ | null {
    const r2 = this.p.singerReach * this.p.singerReach;
    const near = this.spots.filter((s) => (s.x - x) ** 2 + (s.z - z) ** 2 <= r2);
    return near.length ? near[Math.floor(this.random() * near.length)] : null;
  }

  pickSpecies(): string {
    let r = this.random();
    for (const [name, s] of Object.entries(SINGERS)) {
      r -= s.weight;
      if (r < 0) return name;
    }
    return 'wren';
  }

  /** A loose flock of rooks over you: a line across the sky passing 15 to 60 m to one side, its caws along it in the order they fly. */
  flock(you: XZ): FlockEvent {
    const { random } = this;
    const heading = random() * Math.PI * 2;
    const dx = Math.cos(heading);
    const dz = Math.sin(heading);
    const off = (15 + random() * 45) * (random() < 0.5 ? -1 : 1);
    const height = 30 + random() * 20;
    const from = { x: you.x - dx * ROOK_HALF_PATH - dz * off, z: you.z - dz * ROOK_HALF_PATH + dx * off };
    const len = (2 * ROOK_HALF_PATH) / ROOK_SPEED;
    const n = 8 + Math.floor(random() * 11);
    const caws: FlockEvent['caws'] = [];
    for (let i = 0; i < n; i++) {
      const at = ((i + random() * 0.8) / n) * len; // spread along the flight, in order
      const k = at / len;
      caws.push({ at, x: from.x + dx * 2 * ROOK_HALF_PATH * k + (random() - 0.5) * 16, z: from.z + dz * 2 * ROOK_HALF_PATH * k + (random() - 0.5) * 16, double: random() < 0.35 });
    }
    return { kind: 'flock', species: 'rook', heading, height, len, caws };
  }

  /**
   * One frame: `due` from `birdsDue`, `you` the listener's { x, z }. The birds that start now: [{ kind: 'song', species, x, z, len }] and
   * [{ kind: 'flock', species: 'rook', heading, height, len, caws: [{ at, x, z, double }] }] (each caw `at` seconds after it starts).
   */
  update(dt: number, due: { chorus: number, rooks: number }, you: XZ): Array<SongEvent | FlockEvent> {
    const p = this.p;
    this.t += dt;
    this.chorusFor = Math.max(0, this.chorusFor - dt);
    const chorus = Math.max(due.chorus, this.chorusFor > 0 ? 1 : 0);
    this.last = { chorus, rooks: due.rooks };
    this.voices = this.voices.filter((end) => end > this.t);
    const out: Array<SongEvent | FlockEvent> = [];
    if (chorus > 0.05) {
      this.nextSong -= dt;
      if (this.nextSong <= 0) {
        this.nextSong = (p.chorusEvery / chorus) * (0.5 + this.random());
        const spot = this.voices.length < p.maxVoices ? this.singerNear(you.x, you.z) : null;
        if (spot) {
          const species = this.pickSpecies();
          const [a, b] = SINGERS[species].len;
          const len = a + this.random() * (b - a);
          this.voices.push(this.t + len);
          out.push({ kind: 'song', species, x: spot.x, z: spot.z, len });
        }
      }
    } else this.nextSong = this.random() * p.chorusEvery; // the first song of the next chorus comes soon after it starts
    if (due.rooks > 0.05) this.nextFlock ??= this.random() * p.rookEvery * 0.5;
    else this.nextFlock = null;
    if (this.nextFlock !== null) this.nextFlock -= dt;
    const room = this.voices.length <= p.maxVoices - 2; // a flock waits for two voices to be free, a forced one too
    if (!room && this.nextFlock !== null && this.nextFlock <= 0) this.nextFlock = 2;
    if (room && (this.flockNow || (this.nextFlock !== null && this.nextFlock <= 0))) {
      if (!this.flockNow) this.nextFlock = (p.rookEvery / Math.max(0.05, due.rooks)) * (0.6 + this.random() * 0.8);
      this.flockNow = false;
      const f = this.flock(you);
      this.voices.push(this.t + f.len, this.t + f.len); // a flock is two voices while it passes: a caw or two at a time
      out.push(f);
    }
    return out;
  }

  /** One line for the panel and the console: what is due and how many are sounding. */
  describe(): string {
    const pc = (v: number): string => `${Math.round(v * 100)}%`;
    return `dawn chorus ${pc(this.last.chorus)}${this.chorusFor > 0 ? ' (started by hand)' : ''}, rooks ${pc(this.last.rooks)}; ${this.sounding()} sounding`;
  }
}

// The barn's swallows and bats (#1246).

export const SWALLOWS_FROM = 10; // the hour by the clock swallows are working round the barn from (mid-morning), fading in over the half hour before
export const SWALLOW_MONTHS = [3, 8]; // April to September (0 for January): here from Africa for the summer
export const BAT_MONTHS = [3, 9]; // April to October: hibernating the rest of the year
export const BARN_HEARD = 40; // metres from the barn's middle within which a swallow or a bat is started
export const MAX_SWALLOWS = 3; // swallow voices at once, at most
export const MAX_BATS = 2; // bats at once, at most
const FORCED_BARN = 90; // seconds a forced run of swallows or bats goes on for

const inMonths = (month: number, [a, b]: number[]): boolean => month >= a && month <= b;

/**
 * The barn's birds due at `hour`, 0..1 each: `swallows` from mid-morning (`SWALLOWS_FROM`) to `sunset`, fading over the last 20 minutes, in
 * their months and only when `warmest` (the day's warmest, °C) is at or above `warm`; `bats` from `sunset` to an hour after, in theirs. Rain
 * takes up to 70% off both.
 */
export function barnBirdsDue(
  hour: number, { sunset }: { sunset: number }, { month = 6, rain = 0, warmest = 20 }: { month?: number, rain?: number, warmest?: number } = {},
  warm: number = DEFAULT_FARM_BIRD_PARAMS.swallowWarm,
): { swallows: number, bats: number } {
  const wet = 1 - 0.7 * clamp01(rain);
  const swallows = warmest >= warm && inMonths(month, SWALLOW_MONTHS) ? smooth(SWALLOWS_FROM - 0.5, SWALLOWS_FROM, hour) * (1 - smooth(sunset - 0.33, sunset, hour)) : 0;
  const bats = inMonths(month, BAT_MONTHS) ? smooth(sunset, sunset + 0.15, hour) * (1 - smooth(sunset + 0.85, sunset + 1, hour)) : 0;
  return { swallows: swallows * wet, bats: bats * wet };
}

const SWALLOW_SPEED = 9; // m/s, a swallow hawking round a building
const BAT_SPEED = 5; // m/s, a pipistrelle's flit

/**
 * A flight through `pts` (barn-frame points { x, y, z }, y above the barn's floor) at `speed`, as world points { t, x, y, z }, `t` seconds from
 * its start. `toWorld` takes a barn-frame point to the world's.
 */
/** A point on a flyer's path: `t` s after it starts, and where, `y` above the barn's floor. */
export interface PathPoint { t: number; x: number; y: number; z: number }

/** A swallow's pass or a bat's flit round the barn: its path and how long it takes. */
export interface FlyerEvent { kind: 'swallow' | 'bat'; path: PathPoint[]; len: number }

function fly(pts: XYZ[], speed: number, toWorld: (x: number, z: number) => XZ): PathPoint[] {
  const out: PathPoint[] = [];
  let t = 0;
  for (let i = 0; i < pts.length; i++) {
    if (i) t += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y, pts[i].z - pts[i - 1].z) / speed;
    const w = toWorld(pts[i].x, pts[i].z);
    out.push({ t, x: w.x, y: pts[i].y, z: w.z });
  }
  return out;
}

type Flyer = 'swallow' | 'bat';

export class BarnBirds {
  declare shape: BarnShape;
  declare frame: BarnFrame;
  declare p: FarmBirdParams;
  declare random: Random;
  declare t: number;
  declare next: Record<Flyer, number>;
  declare voices: Record<Flyer, number[]>;
  declare forcedFor: Record<Flyer, number>;
  declare last: { swallows: number, bats: number };

  /** `layout` has the barn (`layout.barn`, as barn.js reads it); `params` the farm birds' (read live). */
  constructor({ layout, params = { ...DEFAULT_FARM_BIRD_PARAMS }, random = Math.random }: { layout: BarnLayout, params?: FarmBirdParams, random?: Random }) {
    this.shape = barnShape(layout);
    this.frame = barnFrame(layout);
    this.p = params;
    this.random = random;
    this.t = 0;
    this.next = { swallow: 0, bat: 0 };
    this.voices = { swallow: [], bat: [] }; // when each sounding one stops, in this.t's seconds
    this.forcedFor = { swallow: 0, bat: 0 };
    this.last = { swallows: 0, bats: 0 };
  }

  /** Starts swallows ('swallows') or bats ('bats') round the barn for a minute and a half, whatever the hour or the warmth. False for anything else. */
  force(kind: unknown): boolean {
    const k = kind === 'swallows' ? 'swallow' : kind === 'bats' ? 'bat' : null;
    if (!k) return false;
    this.forcedFor[k] = FORCED_BARN;
    return true;
  }

  sounding(kind: Flyer): number {
    return this.voices[kind].filter((end) => end > this.t).length;
  }

  /** A swallow's pass, in one of three ways: along an eaves wall and away, in or out through the doorway, or a loop round a corner. */
  swallowPass(): PathPoint[] {
    const { random } = this;
    const s = this.shape;
    const o = s.outer;
    const eaves = s.wallHeight;
    const r = (a: number, b: number): number => a + random() * (b - a);
    const way = random();
    let pts: XYZ[];
    if (way < 0.4) {
      // Along one of the long eaves walls (the +x wall with the doors, or the back), swooping in and out from it, then banking away.
      const side = random() < 0.5 ? 1 : -1;
      const wallX = side > 0 ? o.maxX : o.minX;
      const dir = random() < 0.5 ? 1 : -1;
      const z0 = dir > 0 ? o.minZ - 4 : o.maxZ + 4;
      const z1 = dir > 0 ? o.maxZ + 4 : o.minZ - 4;
      pts = [];
      const n = 8;
      for (let i = 0; i <= n; i++) {
        const k = i / n;
        pts.push({ x: wallX + side * (0.6 + 1.6 * Math.abs(Math.sin(k * Math.PI * 2 + r(0, 1)))), y: eaves - 0.4 + r(-0.5, 0.5), z: z0 + (z1 - z0) * k });
      }
      pts.push({ x: wallX + side * r(8, 14), y: r(3, 7), z: z1 + dir * r(3, 8) });
    } else if (way < 0.75) {
      // Through the doorway: in from the yard, low over it and up into the rafters, or the other way out.
      const dz = r(-1, 1) * (s.door.maxZ - s.z) * 0.6;
      pts = [
        { x: o.maxX + r(14, 20), y: r(1.5, 3), z: s.z + r(-8, 8) },
        { x: o.maxX + r(5, 7), y: r(1.2, 2.2), z: s.z + dz * 1.5 },
        { x: s.door.x, y: Math.min(s.door.height - 0.6, r(1.8, 2.5)), z: s.z + dz },
        { x: s.x + r(0, 2), y: eaves - 0.3, z: s.z + r(-2.5, 2.5) },
        { x: s.x - r(1.5, 3), y: eaves + r(0.2, 1), z: s.z + r(-3, 3) },
      ];
      if (random() < 0.5) pts.reverse();
    } else {
      // A loop round one corner of the eaves, wide and quick.
      const cx = random() < 0.5 ? o.minX : o.maxX;
      const cz = random() < 0.5 ? o.minZ : o.maxZ;
      const rad = r(3, 6);
      const a0 = random() * Math.PI * 2;
      const turn = (random() < 0.5 ? 1 : -1) * Math.PI * 1.5;
      pts = [];
      for (let i = 0; i <= 10; i++) {
        const a = a0 + (turn * i) / 10;
        pts.push({ x: cx + Math.cos(a) * rad, y: eaves + r(-1, 1.5), z: cz + Math.sin(a) * rad });
      }
    }
    return fly(pts, SWALLOW_SPEED * r(0.85, 1.15), this.frame.toWorld);
  }

  /** A bat's flit round one of the barn's gable ends: quick turns this way and that, 3 to 6 m up, a few metres off the end wall. */
  batPass(): PathPoint[] {
    const { random } = this;
    const s = this.shape;
    const o = s.outer;
    const end = random() < 0.5 ? 1 : -1;
    const wallZ = end > 0 ? o.maxZ : o.minZ;
    const n = 4 + Math.floor(random() * 5); // a few quick turns, 6 to 10 s, so bats come and go and `batEvery` tells
    const pts: XYZ[] = [];
    for (let i = 0; i < n; i++) {
      pts.push({ x: s.x + (random() * 2 - 1) * (o.maxX - s.x + 2), y: 3 + random() * 3, z: wallZ + end * (1 + random() * 4) });
    }
    return fly(pts, BAT_SPEED, this.frame.toWorld);
  }

  /**
   * One frame: `due` from `barnBirdsDue`, `you` the listener's { x, z }. What starts now: [{ kind: 'swallow' or 'bat', path: [{ t, x, y, z }], len }],
   * y above the barn's floor. Nothing is started beyond `BARN_HEARD` of the barn.
   */
  update(dt: number, due: { swallows: number, bats: number }, you: XZ): FlyerEvent[] {
    const p = this.p;
    this.t += dt;
    const out: FlyerEvent[] = [];
    const near = Math.hypot(you.x - this.frame.x, you.z - this.frame.z) <= BARN_HEARD;
    const run = (kind: Flyer, dueNow: number, every: number, max: number, pass: () => PathPoint[]): number => {
      this.forcedFor[kind] = Math.max(0, this.forcedFor[kind] - dt);
      this.voices[kind] = this.voices[kind].filter((end) => end > this.t);
      const level = Math.max(dueNow, this.forcedFor[kind] > 0 ? 1 : 0);
      if (level <= 0.05) {
        this.next[kind] = this.random() * every; // the first comes soon after they start
        return level;
      }
      this.next[kind] -= dt;
      if (this.next[kind] > 0) return level;
      this.next[kind] = (every / level) * (0.5 + this.random());
      if (near && this.voices[kind].length < max) {
        const path = pass();
        const len = path[path.length - 1].t;
        this.voices[kind].push(this.t + len);
        out.push({ kind, path, len });
      }
      return level;
    };
    this.last = {
      swallows: run('swallow', due.swallows, p.swallowEvery, MAX_SWALLOWS, () => this.swallowPass()),
      bats: run('bat', due.bats, p.batEvery, MAX_BATS, () => this.batPass()),
    };
    return out;
  }

  /** The panel's and the console's part of the line: what is due round the barn and how many are about. */
  describe(): string {
    const pc = (v: number): string => `${Math.round(v * 100)}%`;
    const by = (k: Flyer): string => (this.forcedFor[k] > 0 ? ' (started by hand)' : '');
    return `swallows ${pc(this.last.swallows)}${by('swallow')} (on days of ${this.p.swallowWarm} °C or more), bats ${pc(this.last.bats)}${by('bat')}; ${this.sounding('swallow') + this.sounding('bat')} round the barn`;
  }
}

// Far off (#1247): someone else's tractor working a field beyond the farm's edge, and an aeroplane going over high up, so the farm isn't the
// only place in the valley. On the same schedule as the birds: `farSoundsDue` says which can come, `FarSounds` when and where, as events for
// audio/farSoundsAudio.ts. Counted in real seconds, not the game's hours (a game hour is five real minutes).

export const DEFAULT_FAR_SOUND_PARAMS = {
  tractorVolume: 1, // the far tractor's loudness
  planeVolume: 1, // the aeroplane's loudness
  tractorEvery: 480, // seconds from one far tractor's spell ending to the next starting, on average, in working hours and dry weather
  planeEvery: 900, // seconds between aeroplanes going over, on average: four an hour
};

export const FAR_SOUND_PARAM_RANGES = {
  tractorVolume: [0, 3, 0.05],
  planeVolume: [0, 3, 0.05],
  tractorEvery: [30, 3600, 30],
  planeEvery: [60, 7200, 60],
};

export const TRACTOR_FROM = 7; // the hour by the clock a neighbour's tractor starts work, until sunset
export const TRACTOR_REACH = [300, 800]; // metres beyond the farm's edge it works
export const TRACTOR_SPELL = [180, 420]; // seconds a spell of work lasts
export const TRACTOR_EAST_FROM = 480; // metres beyond the lane at the least to the east, past the neighbour's land, the village and the A-road
export const TRACTOR_SIDES = ['north', 'south', 'east']; // the far fields: rising fields north and south, the valley floor east (the moor is west)
export const PLANE_CROSS = 30; // seconds an aeroplane takes to cross the sky
const DRY = 0.05; // rain or snow under this is dry enough to work
const RUN = [40, 75]; // seconds a run up the field takes
const TURN = [8, 13]; // seconds a turn on the headland takes
const PLANE_SPEED = 180; // m/s
const PLANE_HEIGHT = [1500, 3000]; // metres up
const FADE = 6; // seconds a spell fades in and out over

/** The farm's edge as a box, { minX, maxX, minZ, maxZ }, from its outline's points ([x, z] in game metres). */
type Box = { minX: number, maxX: number, minZ: number, maxZ: number };

/** One leg of the far tractor's spell: a run up the field (towards you or away) or a headland turn, `at` s into the spell and `len` long. */
export interface TractorLeg { at: number; len: number; turn: boolean; toward?: boolean }

/** A spell of work in a far field: which side of the farm, how far out, where, how long, and its runs and turns. */
export interface TractorSpell { kind: 'tractor'; side: string; out: number; x: number; z: number; len: number; legs: TractorLeg[] }

/** An aeroplane's line across the sky. */
export interface PlanePass { kind: 'plane'; heading: number; height: number; from: XZ; to: XZ; len: number }

export function farmBox(points: number[][]): Box {
  const xs = points.map((p) => p[0]);
  const zs = points.map((p) => p[1]);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
}

/** Which far sounds can come at `hour`: `tractor` (1 or 0) from `TRACTOR_FROM` to `sunset` in dry weather (rain and snow under 5%), `plane` always. */
export function farSoundsDue(hour: number, { sunset }: { sunset: number }, { rain = 0, snow = 0 }: { rain?: number, snow?: number } = {}): { tractor: number, plane: number } {
  const dry = rain < DRY && snow < DRY; // `hour` past 24 is the same night going on (daylight.js), so no tractor till the next game
  return { tractor: dry && hour >= TRACTOR_FROM && hour < sunset ? 1 : 0, plane: 1 };
}

/**
 * How the far tractor sounds `t` seconds into `spell` (from `FarSounds.tractorSpell`): `revs` 1 working a run, dipping to about 0.65 and back
 * through each headland turn; `loud` 0..1, fading in and out at the spell's ends, a little louder on the runs it comes your way and swelling
 * as it swings round on the headland with its exhaust towards you. 0 for both outside the spell.
 */
export function tractorCurve(spell: { len: number, legs: TractorLeg[] }, t: number): { revs: number, loud: number } {
  if (t < 0 || t > spell.len) return { revs: 0, loud: 0 };
  const fade = smooth(0, FADE, t) * (1 - smooth(spell.len - FADE, spell.len, t));
  const leg = spell.legs.find((l) => t >= l.at && t < l.at + l.len) ?? spell.legs[spell.legs.length - 1];
  const k = clamp01((t - leg.at) / leg.len);
  if (leg.turn) {
    const dip = Math.sin(k * Math.PI);
    return { revs: 1 - 0.35 * dip, loud: fade * (0.8 + 0.2 * dip) };
  }
  return { revs: 1, loud: fade * (leg.toward ? 0.8 : 0.6) };
}

/** How loud the aeroplane is `k` (0..1) of the way across: faint at the ends, loudest just past the middle, as the sound lags the plane. */
export function planeLoud(k: number): number {
  if (k <= 0 || k >= 1) return 0;
  return Math.sin(Math.PI * k ** 1.1) ** 1.5;
}

export type FarSoundParams = typeof DEFAULT_FAR_SOUND_PARAMS;

export class FarSounds {
  declare box: Box;
  declare p: FarSoundParams;
  declare random: Random;
  declare t: number;
  declare nextTractor: number | null;
  declare nextPlane: number;
  declare tractor: (TractorSpell & { from: number, forced: boolean }) | null;
  declare plane: (Omit<PlanePass, 'from'> & { from: number }) | null; // `from` the time it set off, in place of where
  declare forced: { tractor: boolean, plane: boolean };
  declare last: { tractor: number };

  /** `box` the farm's edge from `farmBox`; `params` a DEFAULT_FAR_SOUND_PARAMS copy (read live). */
  constructor({ box, params = { ...DEFAULT_FAR_SOUND_PARAMS }, random = Math.random }: { box: Box, params?: FarSoundParams, random?: Random }) {
    this.box = box;
    this.p = params;
    this.random = random;
    this.t = 0;
    this.nextTractor = null; // seconds until the next spell while one can come; null while not
    this.nextPlane = random() * params.planeEvery;
    this.tractor = null; // the spell working now: { ...spell, from, forced }
    this.plane = null; // the aeroplane going over now: { ...pass, from }
    this.forced = { tractor: false, plane: false };
    this.last = { tractor: 0 };
  }

  /** Starts one now, whatever the hour or the weather: 'tractor' a spell of work, 'plane' one going over. False for anything else. */
  force(kind: string): boolean {
    if (!(kind in this.forced)) return false;
    Reflect.set(this.forced, kind, true); // `in` lets through what the object has from Object too, as it always did
    return true;
  }

  /** A spell of work in a far field: where (`TRACTOR_REACH` beyond one side of `box`), how long, and its runs and headland turns. */
  tractorSpell(): TractorSpell {
    const { random, box } = this;
    const r = (a: number, b: number): number => a + random() * (b - a);
    const side = TRACTOR_SIDES[Math.floor(random() * TRACTOR_SIDES.length)];
    const out = side === 'east' ? r(TRACTOR_EAST_FROM, TRACTOR_REACH[1]) : r(TRACTOR_REACH[0], TRACTOR_REACH[1]);
    const x = side === 'east' ? box.maxX + out : r(box.minX, box.maxX);
    const z = side === 'north' ? box.minZ - out : side === 'south' ? box.maxZ + out : r(box.minZ, box.maxZ);
    const len = r(TRACTOR_SPELL[0], TRACTOR_SPELL[1]);
    const legs: TractorLeg[] = [];
    let toward = random() < 0.5;
    for (let at = 0; at < len; ) {
      const run = r(RUN[0], RUN[1]);
      legs.push({ at, len: run, turn: false, toward });
      at += run;
      const turn = r(TURN[0], TURN[1]);
      legs.push({ at, len: turn, turn: true });
      at += turn;
      toward = !toward;
    }
    return { kind: 'tractor', side, out, x, z, len, legs };
  }

  /** An aeroplane's line across the sky over `you`, passing up to a couple of km to one side, high up, `PLANE_CROSS` s from end to end. */
  planePass(you: XZ): PlanePass {
    const { random } = this;
    const heading = random() * Math.PI * 2;
    const dx = Math.cos(heading);
    const dz = Math.sin(heading);
    const half = (PLANE_SPEED * PLANE_CROSS) / 2;
    const off = (random() * 2 - 1) * 2000;
    const height = PLANE_HEIGHT[0] + random() * (PLANE_HEIGHT[1] - PLANE_HEIGHT[0]);
    const from = { x: you.x - dx * half - dz * off, z: you.z - dz * half + dx * off };
    const to = { x: you.x + dx * half - dz * off, z: you.z + dz * half + dx * off };
    return { kind: 'plane', heading, height, from, to, len: PLANE_CROSS };
  }

  /**
   * One frame: `due` from `farSoundsDue`, `you` the listener's { x, z }. What starts now: [{ kind: 'tractor', x, z, len, legs }],
   * [{ kind: 'plane', from, to, height, len }], and { kind: 'stop', what: 'tractor' } when the tractor's hours end or the rain comes mid-spell.
   */
  update(dt: number, due: { tractor: number, plane: number }, you: XZ): Array<TractorSpell | PlanePass | { kind: 'stop', what: 'tractor' }> {
    const p = this.p;
    this.t += dt;
    this.last = { tractor: due.tractor };
    const out: Array<TractorSpell | PlanePass | { kind: 'stop', what: 'tractor' }> = [];
    if (this.tractor && this.t >= this.tractor.from + this.tractor.len) {
      this.tractor = null;
      this.nextTractor = p.tractorEvery * (0.5 + this.random());
    }
    if (this.tractor && ((!this.tractor.forced && due.tractor <= 0) || this.forced.tractor)) {
      this.tractor = null; // knocked off (sunset, or the rain came), or one started by hand in its place
      out.push({ kind: 'stop', what: 'tractor' });
    }
    if (due.tractor > 0) this.nextTractor ??= this.random() * p.tractorEvery * 0.5;
    else this.nextTractor = null;
    if (this.nextTractor !== null && !this.tractor) this.nextTractor -= dt;
    if (!this.tractor && (this.forced.tractor || (this.nextTractor !== null && this.nextTractor <= 0))) {
      const s = this.tractorSpell();
      this.tractor = { ...s, from: this.t, forced: this.forced.tractor };
      out.push(s);
    }
    this.forced.tractor = false;
    if (this.plane && this.t >= this.plane.from + this.plane.len) this.plane = null;
    if (!this.plane) this.nextPlane -= dt * (due.plane > 0 ? 1 : 0);
    if (!this.plane && (this.forced.plane || this.nextPlane <= 0)) {
      const s = this.planePass(you);
      this.plane = { ...s, from: this.t };
      if (!this.forced.plane) this.nextPlane = p.planeEvery * (0.5 + this.random());
      this.forced.plane = false; // one started by hand while another is going over waits for it, so there is one at a time
      out.push(s);
    }
    return out;
  }

  /** One line for the panel and the console: the far tractor and the aeroplane, now or next. */
  describe(): string {
    const min = (s: number): string => `${Math.max(1, Math.round(s / 60))} min`;
    const tractor = this.tractor
      ? `a tractor working ${Math.round(this.tractor.out)} m ${this.tractor.side} of the farm (${min(this.tractor.from + this.tractor.len - this.t)} left${this.tractor.forced ? ', started by hand' : ''})`
      : this.last.tractor > 0 ? `no tractor out (next in about ${min(this.nextTractor ?? 0)})` : 'no tractor out (out of hours or wet)';
    const plane = this.plane ? 'an aeroplane going over' : `next aeroplane in about ${min(this.nextPlane)}`;
    return `${tractor}; ${plane}`;
  }
}

// The night (#1248): a pair of tawny owls calling from the farm's trees, the male's hoot and the female's answering "ke-wick", from an hour after
// sunset to an hour before sunrise; and in full dark, now and then, a vixen screaming from a hedge close enough to make both girls jump. Counted
// in real seconds like the far sounds, so `owlEvery` and `foxEvery` are what you hear, not game hours.

export const OWLS_AFTER = 1; // hours after sunset the owls start calling, and before sunrise they stop
export const FOX_AFTER = 2; // hours after sunset a vixen may scream, and before sunrise she stops: full dark only
export const FOX_NEAR = [30, 70]; // metres from you a vixen screams from: close enough to jump at
export const OWL_REACH = 100; // metres from you the calling owl's tree can be (nothing is started beyond 120 m)
export const OWL_ANSWER = [15, 80]; // metres between the hooting male's tree and the answering female's
const FORCED_NIGHT = 90; // seconds a forced run of owls calls for
const HOOT_LEN = 5.7; // seconds a tawny's full hoot runs (audio/woodsAudio.ts's owlHoot)
const KEWICK_LEN = 0.45; // and the answering "ke-wick"
const SCREAM_LEN = [0.7, 1.2]; // seconds one scream lasts
const SCREAM_GAP = [1.2, 3.5]; // seconds between one scream and the next in a run

/** `hour` (0..24, or past 24 for the same night going on) as hours since the evening before, so a night runs on without a jump at midnight. */
const evening = (hour: number, sunrise: number): number => (hour < sunrise ? hour + 24 : hour);

/**
 * The night's calls due at `hour`, 0..1 each: `owls` from `OWLS_AFTER` after `sunset` to as long before `sunrise` (fading in and out over a
 * quarter of an hour), `fox` from `FOX_AFTER` after sunset to as long before sunrise. Rain quietens the owls by up to 60% and the fox by half.
 */
export function nightDue(hour: number, { sunrise, sunset }: { sunrise: number, sunset: number }, { rain = 0 }: { rain?: number } = {}): { owls: number, fox: number } {
  const h = evening(hour, sunrise);
  const r = clamp01(rain);
  const span = (after: number): number => smooth(sunset + after, sunset + after + 0.25, h) * (1 - smooth(sunrise + 24 - after - 0.25, sunrise + 24 - after, h));
  return { owls: span(OWLS_AFTER) * (1 - 0.6 * r), fox: span(FOX_AFTER) * (1 - 0.5 * r) };
}

/**
 * The notice a night event sends the girls (game.notice's kind, where and its options), or null: a vixen's scream is sudden enough to jump at,
 * at her height in the hedge, as strong as the tuning makes her (none turned off); the owls are only heard.
 */
export function nightNotice(
  e: NightEvent, foxVolume: number, groundAt: (x: number, z: number) => number,
): { kind: 'fox', at: XYZ, opts: { key: string, strength: number } } | null {
  if (e.kind !== 'fox' || !(foxVolume > 0)) return null;
  return { kind: 'fox', at: { x: e.x, y: groundAt(e.x, e.z) + 0.4, z: e.z }, opts: { key: 'fox', strength: Math.min(1.5, foxVolume) } };
}

/** A pair of owls calling: his hoot and her answer `at` s after it starts, `len` the whole. */
export interface OwlsEvent { kind: 'owls'; hoot: XZ; answer: XZ & { at: number }; len: number }
/** A vixen screaming from a hedge at (x, z): her screams `at` s after it starts. */
export interface FoxEvent { kind: 'fox'; x: number; z: number; screams: Array<{ at: number, len: number }>; len: number }
export type NightEvent = OwlsEvent | FoxEvent;

export class NightBirds {
  declare trees: XZ[];
  declare hedges: XZ[];
  declare p: FarmBirdParams;
  declare random: Random;
  declare t: number;
  declare next: { owls: number, fox: number | null };
  declare busy: { owls: number, fox: number };
  declare owlsFor: number;
  declare foxNow: boolean;
  declare foxNear: XZ | null;
  declare last: { owls: number, fox: number };

  /** `trees` [{ x, z }] the owls call from, `hedgeSpots` [{ x, z }] along the hedges the fox screams from; `params` the farm birds' (read live). */
  constructor({ trees, hedgeSpots, params = { ...DEFAULT_FARM_BIRD_PARAMS }, random = Math.random }: {
    trees: XZ[], hedgeSpots: XZ[], params?: FarmBirdParams, random?: Random,
  }) {
    this.trees = trees;
    this.hedges = hedgeSpots;
    this.p = params;
    this.random = random;
    this.t = 0;
    this.next = { owls: random() * params.owlEvery * 0.5, fox: null };
    this.busy = { owls: 0, fox: 0 }; // when the pair, or the vixen, sounding now stops, in this.t's seconds: one of each at a time
    this.owlsFor = 0; // seconds of forced owls left
    this.foxNow = false; // a vixen forced to scream on the next update
    this.foxNear = null; // and where she screams near, if not where you are ({ x, z }, for a scene that has just moved you)
    this.last = { owls: 0, fox: 0 };
  }

  /**
   * Starts one now, whatever the hour: 'owls' calls round you for a minute and a half, 'fox' screams once from a hedge near you (or near `near`,
   * { x, z }). False for anything else.
   */
  force(kind: unknown, near: XZ | null = null): boolean {
    if (kind === 'owls') this.owlsFor = FORCED_NIGHT;
    else if (kind === 'fox') {
      this.foxNow = true;
      this.foxNear = near;
    } else return false;
    return true;
  }

  /** A spot from `spots` between `near` and `far` metres of `you`, at random, or null. */
  pick(spots: XZ[], you: XZ, near: number, far: number): XZ | null {
    const ok = spots.filter((s) => {
      const d = Math.hypot(s.x - you.x, s.z - you.z);
      return d >= near && d <= far;
    });
    return ok.length ? ok[Math.floor(this.random() * ok.length)] : null;
  }

  /** The pair: the male hoots from a tree within `OWL_REACH`, the female answers "ke-wick" from another `OWL_ANSWER` off, a moment after his hoot ends. */
  owlPair(you: XZ): OwlsEvent | null {
    const hoot = this.pick(this.trees, you, 0, OWL_REACH);
    if (!hoot) return null;
    const other = this.pick(this.trees.filter((s) => s !== hoot && Math.hypot(s.x - you.x, s.z - you.z) <= 115), hoot, OWL_ANSWER[0], OWL_ANSWER[1]);
    const answer = other ?? { x: hoot.x + 6, z: hoot.z + 4 }; // a lone tree: she answers from the hedge beside it
    const at = HOOT_LEN + 0.5 + this.random() * 1.5;
    return { kind: 'owls', hoot: { x: hoot.x, z: hoot.z }, answer: { x: answer.x, z: answer.z, at }, len: at + KEWICK_LEN };
  }

  /** A vixen in a hedge `FOX_NEAR` from you: one to three screams. */
  vixen(you: XZ): FoxEvent | null {
    const spot = this.pick(this.hedges, you, FOX_NEAR[0], FOX_NEAR[1]) ?? this.pick(this.hedges, you, 0, 115); // no hedge that close: the nearest there is
    if (!spot) return null;
    const r = (a: number, b: number): number => a + this.random() * (b - a);
    const screams: FoxEvent['screams'] = [];
    const n = 1 + Math.floor(this.random() * 3);
    for (let i = 0, at = 0; i < n; i++) {
      const len = r(SCREAM_LEN[0], SCREAM_LEN[1]);
      screams.push({ at, len });
      at += len + r(SCREAM_GAP[0], SCREAM_GAP[1]);
    }
    const last = screams[screams.length - 1];
    return { kind: 'fox', x: spot.x, z: spot.z, screams, len: last.at + last.len };
  }

  /**
   * One frame: `due` from `nightDue`, `you` the listener's { x, z }. What starts now: [{ kind: 'owls', hoot: { x, z }, answer: { x, z, at }, len }]
   * and [{ kind: 'fox', x, z, screams: [{ at, len }], len }] (each `at` seconds after it starts). One pair and one vixen at most at a time.
   */
  update(dt: number, due: { owls: number, fox: number }, you: XZ): NightEvent[] {
    const p = this.p;
    this.t += dt;
    this.owlsFor = Math.max(0, this.owlsFor - dt);
    const owls = Math.max(due.owls, this.owlsFor > 0 ? 1 : 0);
    this.last = { owls, fox: due.fox };
    const out: NightEvent[] = [];
    if (owls > 0.05) {
      this.next.owls -= dt;
      if (this.next.owls <= 0 && this.t >= this.busy.owls) {
        this.next.owls = (p.owlEvery / owls) * (0.5 + this.random());
        const e = this.owlPair(you);
        if (e) {
          this.busy.owls = this.t + e.len;
          out.push(e);
        }
      }
    } else this.next.owls = this.random() * p.owlEvery * 0.5; // the first call comes soon after they start
    if (due.fox > 0.05) this.next.fox ??= this.random() * p.foxEvery;
    else this.next.fox = null;
    if (this.next.fox !== null) this.next.fox -= dt;
    if (this.t >= this.busy.fox && (this.foxNow || (this.next.fox !== null && this.next.fox <= 0))) {
      if (!this.foxNow) this.next.fox = (p.foxEvery / Math.max(0.05, due.fox)) * (0.5 + this.random());
      const e = this.vixen(this.foxNow && this.foxNear ? this.foxNear : you);
      this.foxNow = false;
      this.foxNear = null;
      if (e) {
        this.busy.fox = this.t + e.len;
        out.push(e);
      }
    }
    return out;
  }

  /** The panel's and the console's part of the line: the night's owls and fox. */
  describe(): string {
    const pc = (v: number): string => `${Math.round(v * 100)}%`;
    return `owls ${pc(this.last.owls)}${this.owlsFor > 0 ? ' (started by hand)' : ''}, fox ${pc(this.last.fox)}`;
  }
}
