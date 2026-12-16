// The barn find: in some games an old brown quad stands under a tarp at the back of the barn, a copy of one of the regular quads, not run for
// years. It comes back to life at the bench: the tarp off first, then whichever of fuel, carb, plug, brake, tyres and battery this one needs
// (picked from the seed). It won't catch until every one is done. The battery is the ordinary one (items/battery.ts): lift it out at the bench,
// charge it on the bench charger (which needs the generator), fit it back; the find only checks it is in and charged enough. Pure logic, no Three.js; the look is in rustyLook.js.

import { prop } from '../core/saveData.ts';

export const DEFAULT_BARN_FIND_PARAMS = {
  chance: 0.2, // chance a game has one
  minJobs: 3, // how many of the six jobs it needs, at least...
  maxJobs: 4, // ...and at most
  startBattery: 0.03, // charge it comes with: flat
  readyAt: 0.6, // charge its fitted battery needs before it will start (a jump from a running quad gets it there too)
  waterChance: 0.5, // chance its old tank has water in it, which the sediment bowl on the tap shows and a drain there clears
  tankWater: 0.06, // water fraction of what is in it
  smokeSeconds: 4, // how long the first start smokes
  wear: [0.55, 0.8], // engine wear it comes with: a lot of years
  hours: [1900, 2800], // hour meter
  odoMiles: [4200, 7800], // odometer
  classicMinJobs: 4, // the old bike (always in the barn, ploverBody.js) needs at least this many of its seven jobs...
  classicMaxJobs: 5, // ...and at most this many
  bodyWear: 0.95, // how worn its body looks (the wear layer, effects/wearLayer.ts): rust in every fold, the edges rubbed bare
};

export const BARN_FIND_RANGES = {
  chance: [0, 1, 0.05],
  minJobs: [1, 6, 1],
  classicMinJobs: [1, 7, 1],
  classicMaxJobs: [1, 7, 1],
  maxJobs: [1, 6, 1],
  startBattery: [0, 0.2, 0.01],
  readyAt: [0.1, 1, 0.05],
  waterChance: [0, 1, 0.05],
  tankWater: [0, 0.3, 0.005],
  smokeSeconds: [0, 12, 0.5],
  bodyWear: [0, 1, 0.05],
};

/** The jobs it might need, in the order the bench lists them. 'tarp' always comes first and isn't one of these. */
export const RUSTY_JOBS = ['fuel', 'carb', 'plug', 'brake', 'tyre', 'battery'];

export const RUSTY_ID = 'rusty';

/** The old bike's jobs (the Plover): the quads' list less the battery (it has none), plus the points to clean and gap and the seized kickstart. */
export const CLASSIC_JOBS = ['fuel', 'carb', 'plug', 'points', 'brake', 'tyre', 'kick'];

/** The old bike's id: its restoration is a BarnFind like the rusty quad's, always present, with these jobs. */
export const PLOVER_ID = 'plover';

/** The jobs a given donor spec can need: a pull-start-only quad has no battery to charge. */
export function jobsFor(spec: FindSpec): string[] {
  if (spec.classicBike) return CLASSIC_JOBS;
  return RUSTY_JOBS.filter((k) => !(k === 'battery' && prop(spec.engine, 'noStarter')));
}

/** A spec, as the find reads it: whether it is the old bike, and whether its engine has no starter. */
interface FindSpec { classicBike?: unknown; engine?: object | null } // (its engine's noStarter, read by name)

type FindParams = typeof DEFAULT_BARN_FIND_PARAMS;

/** A find's plan: which vehicle it copies, and the jobs it needs. */
export interface FindPlan<S = unknown> { donor: S; jobs: string[] }

/**
 * Whether this game has a barn find, which regular quad it copies and which jobs it needs: { donor, jobs } or null.
 * The same random numbers give the same plan.
 */
export function pickBarnFind<S extends FindSpec>(random: () => number, regulars: readonly S[], P: FindParams = DEFAULT_BARN_FIND_PARAMS): FindPlan<S> | null {
  if (random() >= P.chance) return null;
  const donor = regulars[Math.floor(random() * regulars.length)];
  const options = jobsFor(donor);
  const want = Math.min(options.length, P.minJobs + Math.floor(random() * (Math.max(P.maxJobs, P.minJobs) - P.minJobs + 1)));
  const left = options.slice();
  while (left.length > want) left.splice(Math.floor(random() * left.length), 1);
  return { donor, jobs: RUSTY_JOBS.filter((k) => left.includes(k)) }; // listed in the bench's order
}

/**
 * The old bike's restoration: it is always there, `classicMinJobs` to `classicMaxJobs` of its seven jobs, drawn from its own stream. { donor, jobs }.
 * The same random numbers give the same plan.
 */
export function pickClassicFind<S extends FindSpec>(random: () => number, spec: S, P: FindParams = DEFAULT_BARN_FIND_PARAMS): FindPlan<S> {
  const options = jobsFor(spec);
  const want = Math.min(options.length, P.classicMinJobs + Math.floor(random() * (Math.max(P.classicMaxJobs, P.classicMinJobs) - P.classicMinJobs + 1)));
  const left = options.slice();
  while (left.length > want) left.splice(Math.floor(random() * left.length), 1);
  return { donor: spec, jobs: options.filter((k) => left.includes(k)) };
}

/** What the engine does when it won't catch yet, for a toast while you crank it. */
const BLOCKED_BY: Record<string, string> = {
  fuel: 'It cranks, but the old varnished fuel will not burn',
  carb: 'It cranks, but the carb is gummed solid',
  plug: 'It cranks, but there is no spark from that old plug',
  battery: 'The battery is flat or out: it only clicks. Charge it on the bench charger',
  brake: 'It cranks, but the seized brake is dragging it down',
  tyre: 'It cranks, but it is not safe to start it on a flat tyre',
  points: 'It turns over, but the old points are pitted and there is no spark. Clean and gap them at the bench',
  kick: 'The kickstart will not move: it is seized solid. Free it at the bench',
};

export class BarnFind {
  declare plan: FindPlan;
  declare params: FindParams;
  declare jobs: string[];
  declare tarpOff: boolean;
  declare finished: Set<string>;
  declare batteryOk: boolean;
  declare started: boolean;

  constructor(plan: FindPlan, P: FindParams = DEFAULT_BARN_FIND_PARAMS) {
    this.plan = plan;
    this.params = P;
    this.jobs = plan.jobs;
    this.tarpOff = false;
    this.finished = new Set();
    this.batteryOk = false; // its battery is fitted and charged enough (set each frame by setBattery)
    this.started = false; // it has had its first start
  }

  /** The kinds the bench lists for it: the tarp, then what it needs. The battery has no job of its own: the bench's charger rows (lift out, fit back) do it. */
  get kinds(): string[] {
    return ['tarp', ...this.jobs.filter((k) => k !== 'battery')];
  }

  /** Whether a job can be started now: nothing but the tarp until the tarp is off, and not what it doesn't need. */
  available(kind: string): boolean {
    if (kind === 'tarp') return !this.tarpOff;
    return this.tarpOff && kind !== 'battery' && this.jobs.includes(kind) && !this.isDone(kind);
  }

  isDone(kind: string): boolean {
    if (kind === 'tarp') return this.tarpOff;
    if (kind === 'battery') return this.batteryOk;
    return this.finished.has(kind);
  }

  /** A bench job was finished. */
  finish(kind: string): void {
    if (kind === 'tarp') this.tarpOff = true;
    else if (kind !== 'battery' && this.jobs.includes(kind)) this.finished.add(kind);
  }

  /** Whether its battery is in the vehicle and holds enough charge to turn it over. Returns true on the step it becomes so. */
  setBattery(level: number, fitted: boolean): boolean {
    const was = this.batteryOk;
    this.batteryOk = fitted && level >= this.params.readyAt;
    return this.batteryOk && !was;
  }

  /** Every job done: it can start. */
  get ready(): boolean {
    return this.tarpOff && this.jobs.every((k) => this.isDone(k));
  }

  /** It won't catch until it's ready. */
  get startBlocked(): boolean {
    return !this.ready;
  }

  /** The seized brake holds it on while it's still to do. */
  get brakeSeized(): boolean {
    return this.jobs.includes('brake') && !this.finished.has('brake');
  }

  /** The kickstart is seized until freed (the old bike's job): a kick does nothing. */
  get kickSeized(): boolean {
    return this.jobs.includes('kick') && !this.finished.has('kick');
  }

  get remaining(): string[] {
    return this.jobs.filter((k) => !this.isDone(k));
  }

  /** Its progress as plain data, for the farm's save. */
  toJSON(): { tarpOff: boolean; finished: string[]; started: boolean } {
    return { tarpOff: this.tarpOff, finished: [...this.finished], started: this.started };
  }

  /**
   * Puts saved progress back (see toJSON); jobs this plan doesn't have are ignored. `s` is from the save: its finished list is filtered
   * against this plan's jobs, as it was, so only a job name it has comes back.
   */
  restore(s: unknown): void {
    if (!s) return;
    this.tarpOff = !!prop(s, 'tarpOff');
    const finished: unknown = prop(s, 'finished') ?? [];
    if (!Array.isArray(finished)) throw new TypeError('a barn find\'s finished jobs are not a list'); // (the JavaScript threw here too)
    this.finished = new Set(finished.filter((k: unknown): k is string => this.jobs.some((j) => j === k)));
    this.started = !!prop(s, 'started');
  }

  /** What stops it starting, said once the tarp is off. */
  blockedReason(): string | null {
    const first = this.remaining[0];
    return first ? BLOCKED_BY[first] : null;
  }
}
