// Small things put down in the field and left. The jump leads and the three bottles lie where you set them (G); in long grass they sink
// into it, so only part shows and you have to come close to see them. The farm remembers where each one lies, and a girl who comes
// across one may carry it back to its place, or, if it's Jess, keep it until you ask. Pure logic: the game says what is lying where and
// who is free, and does the carrying. The offer is the chooser's (npc/chooser.js), as for every choice a girl makes.

import { isFiniteNumber, prop } from '../core/saveData.ts';

export const DEFAULT_LOST_PARAMS = {
  clearSight: 45, // metres you can see one lying on open ground (tarmac, a yard, the barn floor)
  grassSight: 2.5, // metres you can see one lying in long grass: you have to nearly tread on it
  stubbleCover: 0.35, // how much of the way to long grass the stubble is (0..1)
  sink: 0.7, // how much of a thing's height goes into the grass at full cover
  noticeRange: 14, // metres a girl notices one at, on open ground (long grass cuts it down the same way as it does your sight)
  cooldown: 120, // seconds after a girl has been to fetch one before either goes again
  firstDelay: 90, // seconds into a game before one of them looks about
  weightAmy: 1.1, // how keen Amy is to bring a lost thing back
  weightJess: 0.7, // how keen Jess is
  keepChance: 0.6, // the chance Jess keeps it and makes you ask, rather than putting it back
  keepFor: 600, // seconds Jess keeps it before she gives in and puts it back
  jobTimeout: 90, // seconds a girl has to reach it and carry it back before the job lapses
};

/** The lost things' tunings. */
export type LostParams = typeof DEFAULT_LOST_PARAMS;

/** Where a thing lies out in the field. */
interface Lying {
  x: number;
  z: number;
  yaw: number;
}

/** A girl going to fetch one: who, what, whether she means to keep it, and when the job lapses. */
interface FetchJob {
  girl: string;
  kind: string;
  keep: boolean;
  until: number;
}

/** What a girl could choose to go and fetch (npc/chooser.js). */
export interface FetchOffer {
  key: 'fetchLost';
  girl: string;
  kind: string;
  weight: number;
}

/** She went to fetch one: the game sends her. */
export interface FetchEvent {
  type: 'fetch';
  girl: string;
  kind: string;
  keep: boolean;
}

export const LOST_PARAM_RANGES: Record<keyof LostParams, [number, number, number]> = {
  clearSight: [10, 100, 1],
  grassSight: [0.5, 10, 0.1],
  stubbleCover: [0, 1, 0.05],
  sink: [0, 1, 0.05],
  noticeRange: [3, 50, 1],
  cooldown: [0, 600, 10],
  firstDelay: [0, 900, 10],
  weightAmy: [0, 3, 0.05],
  weightJess: [0, 3, 0.05],
  keepChance: [0, 1, 0.05],
  keepFor: [30, 1800, 10],
  jobTimeout: [20, 300, 5],
};

/** The things that can be lost, with how tall each is lying down (to sink it) and the sentence for the girl and the wheel. */
export const LOSABLE: Record<string, { name: string, height: number }> = {
  leads: { name: 'jump leads', height: 0.1 },
  oilBottle: { name: 'oil bottle', height: 0.27 },
  coolantBottle: { name: 'coolant bottle', height: 0.25 },
  antiGelBottle: { name: 'diesel anti-gel', height: 0.18 },
};

/** How much long grass is over a spot, 0..1, from what the ground is there (fields.areaOf and the tarmac and stubble amounts). */
export function coverAt(area: string, tarmac: number, stubble: number, p: Pick<LostParams, 'stubbleCover'> = DEFAULT_LOST_PARAMS): number {
  if (tarmac > 0.5) return 0;
  if (stubble > 0.5) return p.stubbleCover;
  return area === 'grass' || area === 'meadow' || area === 'sheep' || area === 'hill' || area === 'north' || area === 'south' ? 1 : area === 'lane' ? 0.5 : 0;
}

/** How far away you can see one lying under `cover`. */
export function sightRange(cover: number, p: Pick<LostParams, 'clearSight' | 'grassSight'> = DEFAULT_LOST_PARAMS): number {
  return p.clearSight + (p.grassSight - p.clearSight) * cover;
}

/** Metres of it that go into the ground under `cover`. */
export function sinkFor(kind: string, cover: number, p: Pick<LostParams, 'sink'> = DEFAULT_LOST_PARAMS): number {
  return (LOSABLE[kind]?.height ?? 0.2) * p.sink * cover;
}

/** Whether a thing at `distance` metres shows at all. */
export function seen(cover: number, distance: number, p: Pick<LostParams, 'clearSight' | 'grassSight'> = DEFAULT_LOST_PARAMS): boolean {
  return distance <= sightRange(cover, p);
}

/** How far off a girl notices one: the same cut by long grass as your own sight is, and never beyond it. */
export function noticeFrom(cover: number, p: Pick<LostParams, 'clearSight' | 'grassSight' | 'noticeRange'> = DEFAULT_LOST_PARAMS): number {
  return Math.min(p.noticeRange, sightRange(cover, p));
}

export class LostThings {
  declare p: LostParams;
  declare random: () => number;
  declare clock: number;
  declare lying: Record<string, Lying>;
  declare kept: Record<string, { girl: string, until: number }>;
  declare job: FetchJob | null;
  declare cooldownUntil: number;

  constructor(params: LostParams = { ...DEFAULT_LOST_PARAMS }, random: () => number = Math.random) {
    this.p = params;
    this.random = random;
    this.clock = 0;
    this.lying = {}; // kind -> { x, z, yaw }: set down out in the field
    this.kept = {}; // kind -> girl id: Jess has it and is waiting to be asked
    this.job = null; // { girl, kind, keep, until }
    this.cooldownUntil = 0;
  }

  /** One step. Returns the things Jess has kept long enough: [{ type: 'giveIn', kind, girl }], for the game to put back. */
  update(dt: number): { type: 'giveIn', kind: string, girl: string }[] {
    this.clock += dt;
    if (this.job && this.clock > this.job.until) this.finish();
    const events: { type: 'giveIn', kind: string, girl: string }[] = [];
    for (const [kind, k] of Object.entries(this.kept)) {
      if (this.clock <= k.until) continue;
      delete this.kept[kind];
      events.push({ type: 'giveIn', kind, girl: k.girl });
    }
    return events;
  }

  /** Records where each thing lies: `things` is [{ kind, x, z, yaw, out }], `out` true when it is on the ground away from its place. */
  sync(things: { kind: string, x: number, z: number, yaw: number, out: boolean }[]): void {
    for (const t of things) {
      if (t.out) this.lying[t.kind] = { x: t.x, z: t.z, yaw: t.yaw };
      else delete this.lying[t.kind];
    }
  }

  /** It is back in its place, or in your hands. */
  recovered(kind: string): void {
    delete this.lying[kind];
  }

  /** What she could go and fetch: `ctx.girls` [{ id, free, x, z, weight }], `ctx.cover(x, z)`. One offer per girl, for the nearest thing she notices. */
  offers(ctx: { girls: { id: string, free: boolean, x: number, z: number, weight: number }[], cover(x: number, z: number): number }): FetchOffer[] {
    if (this.job || this.clock < this.p.firstDelay || this.clock < this.cooldownUntil) return [];
    const out: FetchOffer[] = [];
    for (const g of ctx.girls) {
      if (!g.free || g.weight <= 0) continue;
      let best: { kind: string, d: number } | null = null;
      for (const [kind, at] of Object.entries(this.lying)) {
        const d = Math.hypot(g.x - at.x, g.z - at.z);
        if (d > noticeFrom(ctx.cover(at.x, at.z), this.p) || (best && d >= best.d)) continue;
        best = { kind, d };
      }
      if (best) out.push({ key: 'fetchLost', girl: g.id, kind: best.kind, weight: g.weight });
    }
    return out;
  }

  /** The weight for each girl: Amy brings it back more eagerly than Jess. */
  weightFor(girl: string): number {
    return girl === 'jess' ? this.p.weightJess : girl === 'amy' ? this.p.weightAmy : 0;
  }

  /** She chose to: { type: 'fetch', girl, kind, keep }. Jess may keep it; nobody else does. */
  take(offer: { girl: string, kind: string }): FetchEvent {
    const keep = offer.girl === 'jess' && this.random() < this.p.keepChance;
    this.job = { girl: offer.girl, kind: offer.kind, keep, until: this.clock + this.p.jobTimeout };
    return { type: 'fetch', girl: offer.girl, kind: offer.kind, keep };
  }

  /** For the debug panel: she goes for the first thing lying out now, whether or not she'd notice it. Returns the event or null. */
  force(girl: string, keep = false): FetchEvent | null {
    const kind = Object.keys(this.lying)[0];
    if (!kind || this.job) return null;
    this.job = { girl, kind, keep, until: this.clock + this.p.jobTimeout };
    return { type: 'fetch', girl, kind, keep };
  }

  /** The job is over, done or lapsed. */
  finish(): void {
    this.job = null;
    this.cooldownUntil = this.clock + this.p.cooldown;
  }

  /** She has picked it up and is going to keep it. */
  keep(kind: string, girl: string): void {
    delete this.lying[kind];
    this.kept[kind] = { girl, until: this.clock + this.p.keepFor };
  }

  /** What this girl is keeping, as kinds. */
  keeping(girl: string): string[] {
    return Object.entries(this.kept).filter(([, k]) => k.girl === girl).map(([kind]) => kind);
  }

  /** You asked for it: she hands it over. True if she had it. */
  askFor(kind: string, girl: string): boolean {
    if (this.kept[kind]?.girl !== girl) return false;
    delete this.kept[kind];
    return true;
  }

  toJSON(): { lying: Record<string, Lying> } {
    return { lying: { ...this.lying } };
  }

  /** Back from a save: unknown kinds and bad numbers are dropped, so an old save or a hand-edited one loads. */
  restore(data: unknown): void {
    this.lying = {};
    for (const [kind, at] of Object.entries<unknown>(Object(prop(data, 'lying') ?? {}))) {
      const x = prop(at, 'x');
      const z = prop(at, 'z');
      const yaw = prop(at, 'yaw');
      if (LOSABLE[kind] && isFiniteNumber(x) && isFiniteNumber(z)) this.lying[kind] = { x, z, yaw: isFiniteNumber(yaw) ? yaw : 0 };
    }
  }

  describe(): string {
    const lost = Object.keys(this.lying).map((k) => LOSABLE[k].name);
    const kept = Object.entries(this.kept).map(([k, v]) => `${LOSABLE[k].name} (${v.girl})`);
    return `${lost.length ? `lying out: ${lost.join(', ')}` : 'nothing lying out'}${kept.length ? `; kept: ${kept.join(', ')}` : ''}${this.job ? `; ${this.job.girl} fetching the ${LOSABLE[this.job.kind].name}` : ''}`;
  }
}
