// The yard's animals: four hens loose in a run and a pig in her sty (the feeding job is one of the chalkboard's, world/farmJobs.js). Pure
// logic, no Three.js: the game says where the vehicles and you are, this moves the animals and says what they did (a cluck, a scatter, a
// squeal), and world/farmAnimalsView.ts draws them. Tested in tests/farmAnimals.test.js.
//
// Each lot (the hens, the pig) has a hunger that rises over the game and goes to nothing when fed. A hungry pig squeals when you are near and
// the hens crowd the fence nearest you; nothing is lost if you never feed them. A vehicle with its engine running close to the hens
// scatters them (flapping, squawking); the pig only grunts at it.

export const HEN_COUNT = 4;

export const DEFAULT_ANIMAL_PARAMS = {
  startHunger: 0.35, // how hungry they are at the start of a day (0 fed, 1 starving)
  hungerSeconds: 900, // seconds for a fed lot to go from fed to starving
  hungryAt: 0.6, // hungry enough to crowd the fence and squeal
  feedSeconds: 4, // holding E at the run or the sty feeds them in this long
  feedReach: 2.4, // metres from the fence you can still feed over it
  feedUse: 0.45, // how much of a full bucket one lot takes
  troughReach: 1.4, // m from the pig's trough you can pour into it from, over her fence (#1399)
  troughEatSeconds: 45, // s the pig takes to eat a full trough down
  scatterRadius: 9, // m: a vehicle with its engine running this close to the hens scatters them (a moving one, further, below)
  scatterPerSpeed: 1.2, // m more per m/s a vehicle is moving
  panicSeconds: 3, // how long a scattered hen keeps running after the scare is over
  scatterCool: 6, // s between one scatter being announced and the next
  henWalk: 0.5, // m/s strolling
  henRun: 3.6, // m/s scattering
  henGap: 0.32, // m: two hens' middles are kept at least this far apart, a body's width and a little room; closer, one is nudged aside (#1397)
  henNudge: 1.2, // m/s: how fast a hen is nudged aside while another is on her
  henTurn: 4, // rad/s: the fastest a walking or pecking hen turns; she turns on the spot before she walks off
  henTurnRun: 10, // rad/s: the fastest a scattering hen turns
  crowdReach: 12, // m: how close you are for the hens to crowd you and the pig to squeal for you
  pigWalk: 0.7, // m/s
  squealEvery: 9, // s between a hungry pig's squeals (it varies by half)
  gruntEvery: 6, // s between a content pig's grunts (it varies by half), so one is heard within a few seconds of her fence (#1398)
  snortEvery: 2.5, // s between her snorts and snuffles while she roots or walks (it varies by half)
  pigGreetReach: 3, // m: you this close to the sty's fence have come to it: she grunts once and looks up at you
  pigLookSeconds: 6, // s she stands and looks at you when you come to her fence
  cluckEvery: 7, // s between a hen's clucks (it varies by half)
};

export const ANIMAL_PARAM_RANGES = {
  startHunger: [0, 1, 0.05],
  hungerSeconds: [60, 3600, 30],
  hungryAt: [0.2, 1, 0.05],
  feedSeconds: [0.5, 20, 0.5],
  feedReach: [0.5, 6, 0.1],
  feedUse: [0.1, 1, 0.05],
  troughReach: [0.5, 4, 0.1],
  troughEatSeconds: [5, 300, 5],
  scatterRadius: [2, 30, 0.5],
  scatterPerSpeed: [0, 4, 0.1],
  panicSeconds: [0.5, 10, 0.5],
  scatterCool: [1, 30, 1],
  henWalk: [0.1, 2, 0.05],
  henRun: [1, 8, 0.1],
  henGap: [0.2, 0.6, 0.01],
  henNudge: [0.2, 4, 0.1],
  henTurn: [0.5, 12, 0.5],
  henTurnRun: [2, 30, 1],
  crowdReach: [3, 40, 1],
  pigWalk: [0.1, 2, 0.05],
  squealEvery: [2, 40, 1],
  gruntEvery: [5, 90, 1],
  snortEvery: [0.5, 20, 0.5],
  pigGreetReach: [0.5, 12, 0.5],
  pigLookSeconds: [0, 30, 1],
  cluckEvery: [2, 40, 1],
};

/** Metres from (x, z) to a rectangle { minX, maxX, minZ, maxZ } (0 inside it). */
type Rect = { minX: number, maxX: number, minZ: number, maxZ: number };
type XZ = { x: number, z: number };

/** The pig's trough (#1399): 1.2 m long along x and 0.44 m across with its rim, as the stock gear kit's feed trough is built. */
export const PIG_TROUGH = { halfLength: 0.6, halfWidth: 0.22 };

/** Where the pig's trough stands (its middle): inside the sty along its south fence, near the east end, where #1396 stood it, so you pour into it over the rails. */
export function troughSpot(sty: Rect): XZ {
  return { x: sty.maxX - 0.9, z: sty.minZ + 0.6 };
}

/** Where the pig stands to eat at her trough: her middle behind it, facing it, so her snout is over the feed. */
export function troughEatSpot(sty: Rect): XZ {
  const t = troughSpot(sty);
  return { x: t.x, z: t.z + 0.85 };
}

export function distanceToRect(r: Rect, x: number, z: number): number {
  return Math.hypot(Math.max(r.minX - x, 0, x - r.maxX), Math.max(r.minZ - z, 0, z - r.maxZ));
}

/** The point on a rectangle's edge (pulled `inset` m inside) nearest (x, z): where animals crowd to be next to you. */
export function nearestEdge(r: Rect, x: number, z: number, inset = 0.4): XZ {
  return { x: Math.min(r.maxX - inset, Math.max(r.minX + inset, x)), z: Math.min(r.maxZ - inset, Math.max(r.minZ + inset, z)) };
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** The heading `from` turned toward `to` the short way round, by at most `most` radians (#1397). */
export function turnToward(from: number, to: number, most: number): number {
  return wrap(from + clamp(wrap(to - from), -most, most));
}

const within = (r: Rect, x: number, z: number): boolean => x > r.minX && x < r.maxX && z > r.minZ && z < r.maxZ;

/** Whether (x, z) is inside any of `keepOut`'s rectangles. */
export function keptOut(keepOut: readonly Rect[], x: number, z: number): boolean {
  return keepOut.some((r) => within(r, x, z));
}

/** `p` moved to the nearest edge of any keep-out rectangle it is inside, twice round so one pushed into the next comes out of that too. */
function pushOut(keepOut: readonly Rect[], p: XZ): void {
  for (let pass = 0; pass < 2; pass++) {
    for (const r of keepOut) {
      if (!within(r, p.x, p.z)) continue;
      const out: Array<[number, number]> = [[r.maxX - p.x, 0], [0, r.minZ - p.z], [0, r.maxZ - p.z]];
      let best: [number, number] = [r.minX - p.x, 0];
      for (const o of out) if (Math.abs(o[0]) + Math.abs(o[1]) < Math.abs(best[0]) + Math.abs(best[1])) best = o;
      p.x += best[0] * 1.001;
      p.z += best[1] * 1.001;
    }
  }
}

/** Whether the straight way from (ax, az) to (bx, bz) misses every keep-out rectangle (looked at every 10 cm). */
function wayClear(keepOut: readonly Rect[], ax: number, az: number, bx: number, bz: number): boolean {
  const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.1));
  for (let i = 1; i <= n; i++) if (keptOut(keepOut, ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n)) return false;
  return true;
}

/**
 * Where `n` hungry hens stand along the fence nearest you (#1397): spots `gap` x 1.5 apart along that fence, 40 cm in, the nearest to you first,
 * none in a keep-out rectangle; returned in order along the fence (`along`, the fence's direction), so hens taken in the same order never cross
 * each other to reach theirs. On main every hen took a new random spot near one point every frame, so they spun and piled on each other.
 */
export function crowdSlots(pen: Rect, you: XZ, n: number, gap: number, keepOut: readonly Rect[] = []): { slots: XZ[], along: XZ } {
  const e = nearestEdge(pen, you.x, you.z);
  const outX = Math.max(pen.minX - you.x, 0, you.x - pen.maxX);
  const outZ = Math.max(pen.minZ - you.z, 0, you.z - pen.maxZ);
  const along = outX >= outZ ? { x: 0, z: 1 } : { x: 1, z: 0 };
  const slots: XZ[] = [];
  for (let k = 0; slots.length < n && k < 40; k++) {
    const step = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * gap * 1.5; // 0, +1, -1, +2, -2 ... spots out from the nearest
    const s = nearestEdge(pen, e.x + along.x * step, e.z + along.z * step);
    if (keptOut(keepOut, s.x, s.z) || slots.some((o) => Math.hypot(o.x - s.x, o.z - s.z) < gap * 1.2)) continue;
    slots.push(s);
  }
  slots.sort((a, b) => a.x * along.x + a.z * along.z - (b.x * along.x + b.z * along.z));
  return { slots, along };
}

const LOTS: Lot[] = ['hens', 'pig'];

export type AnimalParams = typeof DEFAULT_ANIMAL_PARAMS;

/** Which lot: the hens or the pig. */
export type Lot = 'hens' | 'pig';

/** A hen: where, which way, what she is doing and where to, how frightened, and when she next clucks. */
export interface Hen { x: number; z: number; heading: number; mode: string; timer: number; tx: number; tz: number; panic: number; speed: number; cluck: number; flee?: number }

/**
 * The pig: where, which way, what she is doing and where to, when she next grunts (`sound`) and snorts (`snort`), how long she has yet to look
 * at you (`look`, s) and her head's turn toward you (`lookYaw`, radians from her heading), and whether you were at her fence (`atFence`).
 */
export interface Pig {
  x: number; z: number; heading: number; mode: string; timer: number; tx: number; tz: number; speed: number; sound: number;
  snort: number; look: number; lookYaw: number; atFence: boolean;
}

/** Something the animals did: a cluck, a scatter, a squeal or a grunt at (x, z), or a feed done (`which`) or the bucket empty. */
export type AnimalEvent = { type: 'cluck' | 'scatter' | 'squeal' | 'grunt' | 'snort' | 'snuffle', x: number, z: number } | { type: 'fed', which: Lot } | { type: 'empty' };

/** What is about this step: the vehicles that might frighten them, where you are, and whether you are near enough to hear a squeal. */
export interface AnimalContext { threats?: Array<XZ & { running?: unknown, speed?: number | null }> | null; you?: XZ | null; near?: boolean | null }

export class FarmAnimals {
  declare p: AnimalParams;
  declare pen: Rect;
  declare sty: Rect;
  declare random: () => number;
  declare pigRandom: () => number;
  declare henKeepOut: readonly Rect[];
  declare henClock: number;
  declare hens: Hen[];
  declare pig: Pig;
  declare hunger: Record<Lot, number>;
  declare progress: Record<Lot, number>;
  declare fed: Record<Lot, boolean>;
  declare scatterCool: number;
  declare emptyWarned: boolean;
  declare touched: Record<Lot, boolean>;
  declare troughFeed: number;

  /**
   * `pen` and `sty` are rectangles { minX, maxX, minZ, maxZ }; `random` returns 0..1, and `pigRandom` too for the pig's snorts (#1398), so
   * they move nothing else's draws. `henKeepOut`: rectangles in the run the hens keep out of
   * (their house, its ramp, the feeder and the drinker: runGround.ts `henKeepOut`), each already wide enough for half a hen (#1397).
   */
  constructor({ pen, sty, random, pigRandom, henKeepOut = [], params = { ...DEFAULT_ANIMAL_PARAMS } }: {
    pen: Rect, sty: Rect, random: () => number, pigRandom: () => number, henKeepOut?: readonly Rect[], params?: AnimalParams,
  }) {
    this.p = params;
    this.pen = pen;
    this.sty = sty;
    this.random = random;
    this.pigRandom = pigRandom;
    this.henKeepOut = henKeepOut;
    this.henClock = 0;
    this.hens = Array.from({ length: HEN_COUNT }, () => ({ x: 0, z: 0, heading: 0, mode: 'peck', timer: 0, tx: 0, tz: 0, panic: 0, speed: 0, cluck: 0 }));
    this.pig = { x: 0, z: 0, heading: 0, mode: 'rest', timer: 0, tx: 0, tz: 0, speed: 0, sound: 0, snort: 0, look: 0, lookYaw: 0, atFence: false };
    this.hunger = { hens: params.startHunger, pig: params.startHunger };
    this.progress = { hens: 0, pig: 0 }; // 0..1 of a feed in hand
    this.fed = { hens: false, pig: false }; // fed since the day began (what the job counts)
    this.scatterCool = 0;
    this.emptyWarned = false;
    this.touched = { hens: false, pig: false }; // fed this frame (so the progress does not ebb)
    this.troughFeed = 0; // how full the pig's trough is, 0 empty to 1 a whole feed (#1399); not kept: a fresh load starts it empty
    this.reset();
  }

  /** Back to the start of a day: everyone fed-or-not as at dawn, in a scatter of places. */
  reset(): void {
    const r = this.random;
    const { pen, sty } = this;
    this.hens.forEach((h, i) => {
      // Somewhere in the run clear of the house and the others (a few tries, then wherever the last one fell).
      for (let tries = 0; tries < 12; tries++) {
        h.x = pen.minX + 0.6 + r() * (pen.maxX - pen.minX - 1.2);
        h.z = pen.minZ + 0.6 + r() * (pen.maxZ - pen.minZ - 1.2);
        if (!keptOut(this.henKeepOut, h.x, h.z) && this.hens.slice(0, i).every((o) => Math.hypot(o.x - h.x, o.z - h.z) >= this.p.henGap * 1.5)) break;
      }
      h.heading = wrap(r() * Math.PI * 2);
      h.mode = 'peck';
      h.timer = 1 + r() * 4;
      h.panic = 0;
      h.speed = 0;
      h.cluck = 1 + r() * this.p.cluckEvery;
    });
    this.henClock = 0;
    this.pig.x = (sty.minX + sty.maxX) / 2;
    this.pig.z = (sty.minZ + sty.maxZ) / 2;
    this.pig.heading = r() * Math.PI * 2;
    this.pig.mode = 'rest';
    this.pig.timer = 3 + r() * 6;
    this.pig.speed = 0;
    this.pig.sound = 4 + r() * this.p.gruntEvery;
    this.pig.snort = 1 + this.pigRandom() * this.p.snortEvery;
    this.pig.look = 0;
    this.pig.lookYaw = 0;
    this.pig.atFence = false;
    this.hunger = { hens: this.p.startHunger, pig: this.p.startHunger };
    this.progress = { hens: 0, pig: 0 };
    this.fed = { hens: false, pig: false };
    this.scatterCool = 0;
    this.emptyWarned = false;
    this.troughFeed = 0;
  }

  /** Wakes the pig and sets her rooting about for a while (the debug panel's and console's, for the pig's scene). */
  wakePig(): void {
    this.pig.mode = 'root';
    this.pig.timer = 12;
  }

  hungry(which: Lot): boolean {
    return this.hunger[which] >= this.p.hungryAt;
  }

  /** Both lots fed since the day began. */
  get allFed(): boolean {
    return this.fed.hens && this.fed.pig;
  }

  rectOf(which: Lot): Rect {
    return which === 'hens' ? this.pen : this.sty;
  }

  /** Whether (x, z) is close enough to the run or the sty to feed over its fence. */
  canFeed(which: Lot, x: number, z: number): boolean {
    return distanceToRect(this.rectOf(which), x, z) <= this.p.feedReach;
  }

  /** Whether (x, z) is close enough to the pig's trough to pour into it over her fence (#1399). */
  atTrough(x: number, z: number): boolean {
    const t = troughSpot(this.sty);
    const trough = { minX: t.x - PIG_TROUGH.halfLength, maxX: t.x + PIG_TROUGH.halfLength, minZ: t.z - PIG_TROUGH.halfWidth, maxZ: t.z + PIG_TROUGH.halfWidth };
    return distanceToRect(trough, x, z) <= this.p.troughReach;
  }

  /**
   * One step of holding E at a fence with the bucket. `bucketFeed` is what is in it (0..1). Returns { used, events }: how much of the
   * bucket went, and 'fed' (with which) when they have had enough, 'empty' once when the bucket runs out. `at` is where you stand: the pig is
   * fed only by pouring into her trough (#1399), so from anywhere else along her fence nothing goes.
   */
  feeding(which: Lot, dt: number, bucketFeed: number, at: XZ | null = null): { used: number, events: AnimalEvent[] } {
    const p = this.p;
    const events: AnimalEvent[] = [];
    if (which === 'pig' && at && !this.atTrough(at.x, at.z)) return { used: 0, events };
    if (this.hunger[which] <= 0.02) return { used: 0, events }; // she has just had it
    if (bucketFeed <= 0.0001) {
      if (!this.emptyWarned) events.push({ type: 'empty' });
      this.emptyWarned = true;
      return { used: 0, events };
    }
    this.emptyWarned = false;
    this.touched[which] = true;
    const step = dt / p.feedSeconds;
    const used = Math.min(bucketFeed, step * p.feedUse);
    this.progress[which] = Math.min(1, this.progress[which] + used / p.feedUse);
    if (which === 'pig') this.troughFeed = Math.min(1, this.troughFeed + used / p.feedUse); // it goes into her trough
    if (this.progress[which] >= 1) {
      this.hunger[which] = 0;
      this.progress[which] = 0;
      this.fed[which] = true;
      events.push({ type: 'fed', which });
    }
    return { used, events };
  }

  /**
   * One step. `ctx`: `threats` (vehicles: { x, z, running, speed }), `you` ({ x, z } on foot or on a quad: where hungry animals look
   * for you) and `near` (whether you are close enough that a squeal is worth making). Returns events: { type: 'cluck' | 'scatter' |
   * 'squeal' | 'grunt', x, z }.
   */
  update(dt: number, ctx: AnimalContext = {}): AnimalEvent[] {
    const p = this.p;
    const events: AnimalEvent[] = [];
    this.scatterCool = Math.max(0, this.scatterCool - dt);
    for (const k of LOTS) this.hunger[k] = Math.min(1, this.hunger[k] + dt / p.hungerSeconds);
    for (const k of LOTS) {
      if (!this.touched[k]) this.progress[k] = Math.max(0, this.progress[k] - dt * 0.3); // let go of the fence and a half-done feed is lost
      this.touched[k] = false;
    }
    this.updateHens(dt, ctx, events);
    this.updatePig(dt, ctx, events);
    return events;
  }

  updateHens(dt: number, ctx: AnimalContext, events: AnimalEvent[]): void {
    const p = this.p;
    const r = this.random;
    const pen = this.pen;
    const keepOut = this.henKeepOut;
    this.henClock += dt;
    const threats = (ctx.threats ?? []).filter((t) => t.running || (t.speed ?? NaN) > 1);
    const you = ctx.you ?? null;
    const crowding = you && this.hungry('hens') && distanceToRect(pen, you.x, you.z) <= p.crowdReach ? you : null;
    // Hungry, each has her own spot along the fence nearest you, taken in order along it so none crosses another to reach hers.
    const slotOf = new Map<Hen, XZ>();
    if (crowding) {
      const { slots, along } = crowdSlots(pen, crowding, this.hens.length, p.henGap, keepOut);
      const order = [...this.hens].sort((a, b) => a.x * along.x + a.z * along.z - (b.x * along.x + b.z * along.z));
      order.forEach((h, k) => slots[k] && slotOf.set(h, slots[k]));
    }
    let scattered: XZ | null = null;
    for (const [i, h] of this.hens.entries()) {
      // The nearest thing that frightens her.
      let scare: XZ | null = null;
      let scareD = Infinity;
      for (const t of threats) {
        const d = Math.hypot(t.x - h.x, t.z - h.z);
        const reach = p.scatterRadius + Math.abs(t.speed ?? 0) * p.scatterPerSpeed;
        if (d < reach && d < scareD) {
          scare = t;
          scareD = d;
        }
      }
      if (scare) {
        if (h.panic <= 0) scattered = scattered ?? { x: h.x, z: h.z };
        h.panic = p.panicSeconds;
        h.flee = Math.atan2(h.x - scare.x, h.z - scare.z); // straight away from it
      } else h.panic = Math.max(0, h.panic - dt);

      h.timer -= dt;
      const slot = slotOf.get(h) ?? null;
      let want = h.heading; // where she turns to: standing still, she keeps the way she faces
      if (h.panic > 0) {
        h.mode = 'run';
        want = (h.flee ?? h.heading) + Math.sin(this.henClock * 2.3 + i * 1.9) * 0.5; // a hen does not run straight, but she doesn't spin either
      } else if (h.mode === 'run') {
        h.mode = 'peck';
        h.timer = 1 + r() * 2;
      } else if (slot) {
        const d = Math.hypot(slot.x - h.x, slot.z - h.z);
        if (d > (h.mode === 'walk' ? 0.15 : 0.35)) { // at her spot she stays put until you have moved off a little
          h.mode = 'walk';
          h.tx = slot.x;
          h.tz = slot.z;
          h.timer = 4;
        } else h.mode = 'peck';
      } else if (h.timer <= 0) {
        const to = h.mode === 'peck' && r() < 0.6 ? this.wanderTo(h) : null;
        if (to) {
          h.mode = 'walk';
          h.tx = to.x;
          h.tz = to.z;
          h.timer = 6;
        } else {
          h.mode = 'peck';
          h.timer = 1.5 + r() * 5;
        }
      }

      if (h.mode === 'walk') {
        const dx = h.tx - h.x;
        const dz = h.tz - h.z;
        if (Math.hypot(dx, dz) < 0.15) {
          h.mode = 'peck';
          h.timer = 1.5 + r() * 4;
        } else want = Math.atan2(dx, dz);
      }
      if (slot && h.mode === 'peck' && crowding) want = Math.atan2(crowding.x - h.x, crowding.z - h.z); // at the fence she faces you
      h.heading = turnToward(h.heading, want, (h.mode === 'run' ? p.henTurnRun : p.henTurn) * dt);

      // She sets off only as she comes round to face the way (a hen turns on the spot, she doesn't wheel), runs along a fence rather than into
      // it, and never steps onto another hen: the part of her step toward one within reach is taken off.
      const pace = h.mode === 'run' ? p.henRun : h.mode === 'walk' ? p.henWalk : 0;
      const step = pace * Math.max(0, Math.cos(wrap(want - h.heading))) * dt;
      let sx = Math.sin(h.heading) * step;
      let sz = Math.cos(h.heading) * step;
      if (h.mode === 'run') {
        if ((h.x - pen.minX < 0.45 && sx < 0) || (pen.maxX - h.x < 0.45 && sx > 0)) sx = 0;
        if ((h.z - pen.minZ < 0.45 && sz < 0) || (pen.maxZ - h.z < 0.45 && sz > 0)) sz = 0;
      }
      for (const o of this.hens) {
        if (o === h) continue;
        const ox = o.x - h.x;
        const oz = o.z - h.z;
        const d = Math.hypot(ox, oz);
        if (d < 1e-6 || d > p.henGap * 1.25) continue;
        const onto = (sx * ox + sz * oz) / d;
        if (onto > 0) {
          sx -= (ox / d) * onto;
          sz -= (oz / d) * onto;
        }
      }
      const moved = Math.hypot(sx, sz);
      if (h.mode === 'walk' && !slot && step > 0 && moved < step * 0.25) h.timer = Math.min(h.timer, 0.6); // blocked: she soon gives up and pecks
      h.speed = moved / Math.max(dt, 1e-6);
      h.x = clamp(h.x + sx, pen.minX + 0.2, pen.maxX - 0.2);
      h.z = clamp(h.z + sz, pen.minZ + 0.2, pen.maxZ - 0.2);
      pushOut(keepOut, h);

      h.cluck -= dt;
      if (h.cluck <= 0) {
        h.cluck = p.cluckEvery * (0.5 + r());
        if (h.mode !== 'run') events.push({ type: 'cluck', x: h.x, z: h.z });
      }
    }
    this.spaceHens(dt);
    if (scattered && this.scatterCool <= 0) {
      this.scatterCool = p.scatterCool;
      events.push({ type: 'scatter', x: scattered.x, z: scattered.z });
    }
  }

  /** Somewhere in the run for `h` to wander to, clear of the house and with a clear way there, or null if a few tries find nowhere. */
  wanderTo(h: Hen): XZ | null {
    const { pen, henKeepOut: keepOut } = this;
    const r = this.random;
    for (let tries = 0; tries < 6; tries++) {
      const x = pen.minX + 0.5 + r() * (pen.maxX - pen.minX - 1);
      const z = pen.minZ + 0.5 + r() * (pen.maxZ - pen.minZ - 1);
      if (!keptOut(keepOut, x, z) && wayClear(keepOut, h.x, h.z, x, z)) return { x, z };
    }
    return null;
  }

  /**
   * Two hens closer than `henGap` are nudged apart along the line between them, each by half of what is wanted and at most `henNudge` m/s, so
   * a bump is a shuffle aside rather than a jump (#1397). Two in the same spot part by their numbers' own fixed direction.
   */
  spaceHens(dt: number): void {
    const { henGap: gap, henNudge } = this.p;
    const pen = this.pen;
    const most = henNudge * dt;
    const hens = this.hens;
    for (let i = 0; i < hens.length; i++) {
      for (let j = i + 1; j < hens.length; j++) {
        const a = hens[i];
        const b = hens[j];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const d = Math.hypot(dx, dz);
        if (d >= gap) continue;
        const ux = d > 1e-6 ? dx / d : Math.sin(i * 2.4 + j);
        const uz = d > 1e-6 ? dz / d : Math.cos(i * 2.4 + j);
        const push = Math.min((gap - d) / 2, most);
        for (const [h, s] of [[a, -1], [b, 1]] as const) {
          h.x = clamp(h.x + ux * push * s, pen.minX + 0.2, pen.maxX - 0.2);
          h.z = clamp(h.z + uz * push * s, pen.minZ + 0.2, pen.maxZ - 0.2);
          pushOut(this.henKeepOut, h);
        }
      }
    }
  }

  updatePig(dt: number, ctx: AnimalContext, events: AnimalEvent[]): void {
    const p = this.p;
    const r = this.random;
    const sty = this.sty;
    const pig = this.pig;
    const you = ctx.you ?? null;
    const calling = you && this.hungry('pig') && distanceToRect(sty, you.x, you.z) <= p.crowdReach;
    pig.timer -= dt;
    const fedTrough = this.troughFeed > 0.001;
    const eatAt = troughEatSpot(sty);
    if (fedTrough) { // feed in her trough: she goes to it before anything, and stays at it till it is gone (#1399)
      if (pig.mode !== 'eat') {
        pig.mode = 'walk';
        pig.tx = eatAt.x;
        pig.tz = eatAt.z;
      }
    } else if (calling) {
      const t = nearestEdge(sty, you.x, you.z, 0.6);
      pig.mode = 'walk';
      pig.tx = t.x;
      pig.tz = t.z;
    } else if (pig.timer <= 0) {
      if (pig.mode === 'rest' && r() < 0.5) {
        pig.mode = 'walk';
        pig.tx = sty.minX + 0.7 + r() * (sty.maxX - sty.minX - 1.4);
        pig.tz = sty.minZ + 0.7 + r() * (sty.maxZ - sty.minZ - 1.4);
        pig.timer = 10;
      } else {
        pig.mode = pig.mode === 'rest' ? 'root' : 'rest';
        pig.timer = 4 + r() * 8;
      }
    }
    // You come to her fence: she grunts at you, once, if she isn't hungry (a hungry one squeals), and stands and looks up at you a while.
    const atFence = !!you && distanceToRect(sty, you.x, you.z) <= p.pigGreetReach;
    if (atFence && !pig.atFence && pig.mode !== 'eat') { // eating, she keeps her nose in the trough
      pig.look = p.pigLookSeconds;
      if (!this.hungry('pig')) {
        events.push({ type: 'grunt', x: pig.x, z: pig.z });
        pig.sound = Math.max(pig.sound, p.gruntEvery * 0.5);
      }
    }
    pig.atFence = atFence;
    pig.look = Math.max(0, pig.look - dt);
    if (pig.mode === 'eat') pig.look = 0;
    pig.lookYaw = pig.look > 0 && you ? clamp(wrap(Math.atan2(you.x - pig.x, you.z - pig.z) - pig.heading), -0.8, 0.8) : 0;
    pig.speed = 0;
    if (pig.mode === 'walk' && !(pig.look > 0 && !calling && !fedTrough)) {
      const dx = pig.tx - pig.x;
      const dz = pig.tz - pig.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.15 && fedTrough) { // at her trough: she faces it and eats (no draw, so the stream is as it was for a farm nobody feeds)
        pig.mode = 'eat';
        pig.heading = Math.atan2(troughSpot(sty).x - pig.x, troughSpot(sty).z - pig.z);
      } else if (d < 0.15) {
        pig.mode = calling ? 'root' : 'rest';
        pig.timer = 3 + r() * 5;
      } else {
        pig.heading = Math.atan2(dx, dz);
        pig.speed = p.pigWalk;
        pig.x = clamp(pig.x + (dx / d) * pig.speed * dt, sty.minX + 0.5, sty.maxX - 0.5);
        pig.z = clamp(pig.z + (dz / d) * pig.speed * dt, sty.minZ + 0.5, sty.maxZ - 0.5);
      }
    }
    if (pig.mode === 'eat') { // eating it down; when it is gone she lies down a while
      this.troughFeed = Math.max(0, this.troughFeed - dt / p.troughEatSeconds);
      if (this.troughFeed <= 0.001) {
        this.troughFeed = 0;
        pig.mode = 'rest';
        pig.timer = 6;
      }
    }
    pig.sound -= dt;
    if (pig.sound <= 0) {
      const hungry = this.hungry('pig');
      pig.sound = (hungry ? p.squealEvery : p.gruntEvery) * (0.5 + r());
      const near = ctx.near ?? true;
      // She grunts at an engine too, but only squeals for food.
      if (hungry && near) events.push({ type: 'squeal', x: pig.x, z: pig.z });
      else if (!hungry) events.push({ type: 'grunt', x: pig.x, z: pig.z });
    }
    // Snorts and snuffles as she roots and walks about, from her own stream: snuffling mostly with her nose in the ground.
    if (pig.mode === 'root' || pig.mode === 'walk' || pig.mode === 'eat') {
      pig.snort -= dt;
      if (pig.snort <= 0) {
        const pr = this.pigRandom;
        pig.snort = p.snortEvery * (0.5 + pr());
        const snuffle = pr() < (pig.mode === 'walk' ? 0.35 : 0.65); // rooting or eating, mostly snuffles
        events.push({ type: snuffle ? 'snuffle' : 'snort', x: pig.x, z: pig.z });
      }
    }
  }
}
