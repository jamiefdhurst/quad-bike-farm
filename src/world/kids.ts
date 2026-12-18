// The neighbours' kids on mini motos, now and then along the public lane (#52). Pure: no Three.js, no sound. A `KidsGroup` is one to
// three riders in single file on the lane's near side. If you or one of the girls is within sight of the end of the drive as they come up
// to it (where it meets the lane, over the cattle grid) they stop outside, turn to look in and watch for a while, then ride on; otherwise they just go by. While they watch, the girls are
// keener on what shows off (`showOffBoost`). Traffic (traffic.ts) deals the groups and draws them with the lane's vehicles.

import { Drive, laneX, headingTo } from './traffic.ts';

type XZ = { x: number; z: number };
export type KidsParams = typeof DEFAULT_KIDS_PARAMS;
/** A rider's drive as the kids read it (traffic.ts `Drive`). */
export interface KidDrive extends XZ {
  yaw: number;
  speed: number;
  arrived: boolean;
  go(path: Array<XZ & { speed?: number; stop?: boolean }>): unknown;
  update(dt: number, blockers: unknown[]): unknown;
}
/** Where the kids ride: the lane's stretch and the end of the drive. */
export interface KidsPlaces { lane: { x: number; halfWidth: number; minZ?: number; maxZ?: number }; gate: XZ }
/** One rider of a group. */
export interface KidRider { id: number; drive: KidDrive; bike: number; stopAt: XZ }
/** What a group does this step. */
export interface KidsEvent { type: string; x?: number; z?: number }
/** What the kids are told each step. */
export interface KidsDay { darkness?: number; fine?: boolean; watchers?: XZ[]; blockers?: unknown[] }

/** A drive made by traffic.ts, checked as it is made: it is not typed yet. */
const isKidDrive = (d: unknown): d is KidDrive =>
  typeof d === 'object' && d !== null && 'x' in d && 'z' in d && 'yaw' in d && 'speed' in d && 'go' in d && 'update' in d;
const kidDrive = (d: unknown): KidDrive => {
  if (!isKidDrive(d)) throw new TypeError('kids: traffic.ts made a drive without its place or its steps');
  return d;
};

export const DEFAULT_KIDS_PARAMS = {
  kidsEvery: 720, // s: on average between groups of kids on the lane by day (0 turns them off)
  firstKids: 240, // s into a game before the first group can set out
  kidsMax: 3, // most riders in a group
  kidsSpeed: 5, // m/s: how fast they ride
  watchRange: 30, // m: how near the end of the drive you or a girl must be for them to stop and watch
  watchSeconds: 25, // s they watch for
  watchGrace: 6, // s they carry on watching after the last of you has gone out of range
  kidsShowOff: 1.5, // how much keener a girl is on showing off (the ramp, doughnuts, a race) while they watch: 1 is no change
};

export const KIDS_PARAM_RANGES = {
  kidsEvery: [0, 1800, 30],
  firstKids: [0, 900, 10],
  kidsMax: [1, 3, 1],
  kidsSpeed: [2, 9, 0.5],
  watchRange: [10, 60, 1],
  watchSeconds: [5, 90, 1],
  watchGrace: [0, 30, 1],
  kidsShowOff: [1, 4, 0.1],
};

/** The mini motos' paints, and the colours the riders' polos and jumpers are dealt from (npc/roles.ts `ROLES.kid`). */
export const KIDS_BIKES = [0xd2541c, 0x2e7d4f, 0xb8282a, 0x3f6fa8, 0xe0b422];
export const KIDS_TOPS = ['#c0392b', '#2a6f97', '#e0a21f', '#5b8c3a', '#8a4f9e'];

/** What a girl does on her own that someone could watch and be impressed by (offer keys, npc/chooser.ts). */
export const SHOWY_OFFERS = ['showOff', 'jumps', 'doughnuts', 'race', 'raceDare', 'climb', 'cones', 'bigGo'];

/** How much more weight an offer gets while kids are watching: `kidsShowOff` for a showy one, else 1. */
export function showOffBoost(key: string, watching: boolean, params: Pick<KidsParams, 'kidsShowOff'>): number {
  return watching && SHOWY_OFFERS.includes(key) ? params.kidsShowOff : 1;
}

const wrap = (a: number): number => ((((a + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;

/**
 * One group on the lane. `count` riders go `dir` (1 is towards +z) from the lane's end; the leader stops level with the end of the drive and each
 * of the others a bike's length or two behind. Phases: 'riding', then 'watching' (if anyone was near), then 'leaving'.
 */
export class KidsGroup {
  declare places: KidsPlaces;
  declare p: KidsParams;
  declare dir: number;
  declare phase: string;
  declare decided: boolean;
  declare t: number;
  declare lastSeen: number;
  declare endZ: number;
  declare riders: KidRider[];
  declare x: number;
  declare passedGate?: boolean;
  declare watchT?: number;
  declare done?: boolean;

  constructor({ places, params, dir, count, random }: { places: KidsPlaces; params: KidsParams; dir: number; count: number; random: () => number }) {
    this.places = places;
    this.p = params;
    this.dir = dir;
    this.phase = 'riding';
    this.decided = false;
    this.t = 0;
    this.lastSeen = 0; // s since a watcher was last in range
    const lane = places.lane;
    const x = laneX(lane, dir);
    // (a lane without its ends sends them nowhere, as it always did)
    const z0 = dir > 0 ? (lane.minZ ?? NaN) - 12 : (lane.maxZ ?? NaN) + 12;
    this.endZ = dir > 0 ? (lane.maxZ ?? NaN) + 30 : (lane.minZ ?? NaN) - 30;
    this.riders = [];
    for (let i = 0; i < count; i++) {
      const drive = kidDrive(new Drive({ x, z: z0 - dir * i * 3.5, yaw: dir > 0 ? 0 : Math.PI, speed: params.kidsSpeed, cruise: params.kidsSpeed, radius: 2, accel: 3, brake: 4 }));
      drive.go([{ x, z: this.endZ, speed: params.kidsSpeed }]);
      this.riders.push({
        id: i,
        drive,
        bike: KIDS_BIKES[Math.floor(random() * KIDS_BIKES.length)],
        // A rider's place in the line (`id`) has her clothes for the day, dealt from the lane kid's role (npc/roles.ts), so each of the three is
        // dressed once, ahead (trafficView.ts).
        stopAt: { x, z: places.gate.z - dir * i * 2.2 },
      });
    }
    this.x = x;
  }

  get leader(): KidRider {
    return this.riders[0];
  }

  /** Whether any of `watchers` ({ x, z }) is within sight of the end of the drive. */
  anyoneWatching(watchers: XZ[]): boolean {
    const g = this.places.gate;
    return watchers.some((w) => Math.hypot(w.x - g.x, w.z - g.z) < this.p.watchRange);
  }

  update(dt: number, ctx: KidsDay): KidsEvent[] {
    const events: KidsEvent[] = [];
    this.t += dt;
    const gate = this.places.gate;
    const toGate = this.dir * (gate.z - this.leader.drive.z); // metres left to the gate, negative once past it
    const watched = this.anyoneWatching(ctx.watchers ?? []);
    if (this.phase === 'riding') {
      if (!this.decided && toGate < 18 && toGate > 0) {
        this.decided = true;
        events.push({ type: 'kidsComing', x: this.leader.drive.x, z: this.leader.drive.z });
        if (watched) {
          for (const r of this.riders) r.drive.go([{ x: r.stopAt.x, z: r.stopAt.z, stop: true, speed: this.p.kidsSpeed * 0.7 }]);
          this.phase = 'arriving';
        }
      }
      if (!this.passedGate && toGate <= 0) {
        this.passedGate = true;
        events.push({ type: 'kidsPass', x: this.leader.drive.x, z: this.leader.drive.z });
      }
    } else if (this.phase === 'arriving') {
      if (this.riders.every((r) => r.drive.arrived)) {
        this.phase = 'watching';
        this.watchT = 0;
        this.lastSeen = 0;
        events.push({ type: 'kidsWatch', x: this.leader.drive.x, z: this.leader.drive.z });
      }
    } else if (this.phase === 'watching') {
      this.watchT = (this.watchT ?? NaN) + dt; // (set on arriving: `undefined + dt` was NaN)
      this.lastSeen = watched ? 0 : this.lastSeen + dt;
      if (this.watchT > this.p.watchSeconds || this.lastSeen > this.p.watchGrace) {
        this.phase = 'leaving';
        for (const r of this.riders) r.drive.go([{ x: this.x, z: this.endZ, speed: this.p.kidsSpeed }]);
        events.push({ type: 'kidsLeave', x: this.leader.drive.x, z: this.leader.drive.z });
      }
    }
    for (const r of this.riders) {
      const d = r.drive;
      if (this.phase === 'watching') {
        // Sat stopped, turned to look in through the gate.
        d.yaw = wrap(d.yaw + Math.max(-1.5 * dt, Math.min(1.5 * dt, wrap(headingTo(d.x, d.z, gate.x, gate.z) - d.yaw))));
        d.speed = 0;
      } else d.update(dt, ctx.blockers ?? []);
    }
    if (this.riders.every((r) => r.drive.arrived) && this.phase !== 'watching' && this.phase !== 'arriving') {
      this.done = true;
      events.push({ type: 'kidsGone' });
    }
    return events;
  }

  /** Watching right now: the girls are impressed by an audience. */
  get watching(): boolean {
    return this.phase === 'watching';
  }
}

/** When the next group sets out: a random wait around `kidsEvery`, never less than a fifth of it. */
export const nextKids = (every: number, random: () => number): number => Math.max(0.2 * every, -Math.log(1 - random() * 0.999) * every);

/** The kids on the lane: when the next group sets out, and the group out now (one at a time, by day, in fine weather). */
export class Kids {
  declare places: KidsPlaces;
  declare p: KidsParams;
  declare random: () => number;
  declare clock: number;
  declare group: KidsGroup | null;
  declare nextIn: number;
  declare ready: (rig: { model: string; colour: number; kid: number }) => boolean;

  constructor({ places, params = DEFAULT_KIDS_PARAMS, random = Math.random }: { places: KidsPlaces; params?: KidsParams; random?: () => number }) {
    this.places = places;
    this.p = params;
    this.random = random;
    this.clock = 0;
    this.group = null;
    this.nextIn = params.firstKids + nextKids(params.kidsEvery || 1, random) * 0.5;
    this.ready = () => true; // ({ model, colour, kid }) => whether a rider's bike and rig are built: a group the timer deals waits for them (trafficView.ts, #1783)
  }

  /** Sets a group off now if there is not one. `count` riders (1 to `kidsMax`), or dealt. */
  start(count?: number, { waitReady = false }: { waitReady?: boolean } = {}): KidsGroup | null {
    if (this.group) return null;
    const n = count ?? 1 + Math.floor(this.random() * this.p.kidsMax);
    const group = new KidsGroup({ places: this.places, params: this.p, dir: this.random() < 0.5 ? 1 : -1, count: Math.max(1, Math.min(this.p.kidsMax, n)), random: this.random });
    if (waitReady && !group.riders.every((r) => this.ready({ model: 'moto', colour: r.bike, kid: r.id }))) return null; // their bikes and riders built first (#1783)
    this.group = group;
    return group;
  }

  /** ctx: darkness (0..1), fine (no rain or frost), watchers ([{ x, z }]: you and the girls), blockers. Returns the group's events. */
  update(dt: number, ctx: KidsDay): KidsEvent[] {
    const events: KidsEvent[] = [];
    this.clock += dt;
    if (!this.group && this.p.kidsEvery > 0) {
      this.nextIn -= dt;
      if (this.nextIn <= 0) {
        if ((ctx.darkness ?? 0) < 0.3 && ctx.fine !== false) this.start(undefined, { waitReady: true });
        this.nextIn = nextKids(this.p.kidsEvery, this.random);
      }
    }
    if (this.group) {
      for (const e of this.group.update(dt, ctx)) {
        events.push(e);
        if (e.type === 'kidsGone') this.group = null;
      }
    }
    return events;
  }

  /** Whether a group is watching right now. */
  get watching(): boolean {
    return !!this.group?.watching;
  }
}
