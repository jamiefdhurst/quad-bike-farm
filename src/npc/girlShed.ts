// A girl at the compressor or the parts washer (#328). With the piece standing in the barn and a vehicle parked near it that needs it, a free
// girl may take it on herself (an offer each, chooser.js): the tyre pressures after a cold morning at the compressor; a gummed carb, a
// gritty chain, caked brakes or a clogged fuel tap at the washer. She does the shed job's own steps (workshop/shedJobs.ts) one at a time.
// Amy takes her time and seldom slips; Jess rushes, skips looking first and often botches a "snug, not tight" step, so the fault comes back
// part way, as it does when you botch it. Pure: the host (girlShedHost.js) says what is where, walks her there and finishes the job on the vehicle.

import { BenchJob, DEFAULT_BENCH_PARAMS, type BenchParams } from '../workshop/benchJobs.ts';
import { SHED_JOBS, SHED_JOB_FAULT } from '../workshop/shedJobs.ts';

/** What a step of a shed job says happened, read off the job itself so npc imports nothing more from the workshop's layer. */
type JobEvent = ReturnType<BenchJob['press']>[number];

export const DEFAULT_GIRL_SHED_PARAMS = {
  startAfter: 90, // seconds into the game before a girl thinks of it herself
  weight: 0.75, // how keen she is (times her own shedWeight, and weighed against everything else she could do)
  cooldown: 600, // seconds after one before either girl offers another (the panel can still send her)
  girlRange: 45, // metres: she is this close to the piece for her to think of it
  walkTimeout: 90, // seconds she has to get there
  stepSeconds: 2.6, // seconds she takes over a step at her own pace (a hold takes its own time as well)
  minLevel: 0.15, // how far a washer fault has got before she thinks it worth doing
  favourDone: 1, // favour for a job done right
  sideClear: 1.4, // metres from a vehicle's middle to where she stands off its side at the compressor
};

export const GIRL_SHED_PARAM_RANGES = {
  startAfter: [0, 900, 10],
  weight: [0, 3, 0.05],
  cooldown: [0, 1800, 10],
  girlRange: [5, 100, 1],
  walkTimeout: [10, 300, 5],
  stepSeconds: [0.5, 10, 0.1],
  minLevel: [0, 1, 0.05],
  favourDone: [0, 10, 0.1],
  sideClear: [0.8, 3, 0.05],
};

/** The jobs a girl takes on herself at each piece, most wanted first. The bead and the valve core take the wheels off or a part: those stay yours. */
export const GIRL_SHED_JOBS: Record<string, string[] | undefined> = { compressor: ['pressures'], washer: ['degum', 'brakeWash', 'chainWash', 'tap'] };

/** The offer kind for each piece (chooser.js OFFER_KINDS). */
export const SHED_OFFER: Record<string, string> = { compressor: 'shedCompressor', washer: 'shedWasher' };

/** A vehicle's faults as the pick reads them (vehicle/faults.ts). */
export interface ShedFaults { started: Record<string, unknown>, levels: Record<string, number | undefined> }

/** A job she has at a piece: which vehicle (its id) and which job. */
export interface ShedJobAt { unit: string, kind: string }

/** A girl as the offers read her: how far she is from each piece, how keen, and how she works. */
export interface ShedGirl { id: string, free: boolean, distance: Record<string, number | undefined>, weight: number, slip?: number, haste?: number }

/** A shed job she could choose. */
export interface ShedOffer { key: string, girl: string, piece: string, unit: string, kind: string, slip: number, haste: number, weight: number }

/** One under way: on her way, or working through the job's steps. */
export interface ShedSession { girl: string, piece: string, unit: string, kind: string, how: string, job: BenchJob, slip: number, haste: number, phase: string, t: number }

/** What the host acts on. */
export interface ShedEvent { type: string, girl: string, piece?: string, unit?: string, kind?: string, how?: string, line?: string, job?: BenchJob, botched?: boolean, why?: string }

/**
 * The job a vehicle wants at this piece, or null. `faults`: the vehicle's (vehicle/faults.ts: `started`, `levels`); `can(kind)`: whether the
 * bench would let the job be done on it (the piece is here, it has a carb, a chain and so on).
 */
export function pickShedJob(piece: string, faults: ShedFaults, can: (kind: string) => boolean = () => true, minLevel: number = DEFAULT_GIRL_SHED_PARAMS.minLevel): string | null {
  const wants = (kind: string) => {
    if (kind === 'pressures') return !!(faults.started.tyreCold || faults.started.tyreUneven);
    const f = SHED_JOB_FAULT[kind];
    return !!faults.started[f] && (faults.levels[f] ?? 0) >= minLevel;
  };
  return (GIRL_SHED_JOBS[piece] ?? []).find((k) => wants(k) && can(k)) ?? null;
}

export class GirlShed {
  declare p: typeof DEFAULT_GIRL_SHED_PARAMS;
  declare benchParams: BenchParams;
  declare random: () => number;
  declare clock: number;
  declare cooldownUntil: number;
  declare session: ShedSession | null;

  /**
   * `benchParams`: the bench's own (its hold scale), shared so the panel's changes count. Without them, the bench's defaults (they were
   * an empty object; every caller passes the bench's own, and a session can't start without a bench to ask).
   */
  constructor(params: typeof DEFAULT_GIRL_SHED_PARAMS = { ...DEFAULT_GIRL_SHED_PARAMS }, benchParams: BenchParams = DEFAULT_BENCH_PARAMS, random: () => number = Math.random) {
    this.p = params;
    this.benchParams = benchParams;
    this.random = random;
    this.clock = 0;
    this.cooldownUntil = 0;
    this.session = null; // { girl, piece, unit, kind, how, job, slip, haste, phase: 'going' | 'working', t }
  }

  get active(): boolean {
    return !!this.session;
  }

  get girl(): string | null {
    return this.session?.girl ?? null;
  }

  /**
   * Each free girl's offers: [{ key, girl, piece, unit, kind, slip, haste, weight }]. `ctx`: { girls: [{ id, free, distance: { compressor,
   * washer }, weight, slip, haste }], jobs: { compressor: { unit, kind } | null, washer: { unit, kind } | null } }.
   */
  offers(ctx: { girls: ShedGirl[], jobs: Record<string, ShedJobAt | null | undefined> }): ShedOffer[] {
    const p = this.p;
    if (this.session || this.clock < p.startAfter || this.clock < this.cooldownUntil) return [];
    const out: ShedOffer[] = [];
    for (const piece of Object.keys(SHED_OFFER)) {
      const job = ctx.jobs[piece];
      if (!job) continue;
      for (const g of ctx.girls) {
        if (!g.free || g.weight <= 0 || (g.distance[piece] ?? Infinity) > p.girlRange) continue;
        out.push({ key: SHED_OFFER[piece], girl: g.id, piece, unit: job.unit, kind: job.kind, slip: g.slip ?? 0, haste: g.haste ?? 1, weight: p.weight * g.weight });
      }
    }
    return out;
  }

  take(o: ShedOffer): ShedEvent | null {
    return this.begin(o.girl, o.piece, o.unit, o.kind, 'offer', { slip: o.slip, haste: o.haste });
  }

  /** Starts it (her choice, or the panel's). Returns { type: 'go', girl, piece, unit, kind, how }, or null if one is on or the job isn't a shed one. */
  begin(girl: string, piece: string, unit: string, kind: string, how: string, { slip = 0, haste = 1 }: { slip?: number, haste?: number } = {}): ShedEvent | null {
    if (this.session || SHED_JOBS[kind]?.piece !== piece) return null;
    this.session = { girl, piece, unit, kind, how, job: new BenchJob(kind, this.benchParams), slip, haste, phase: 'going', t: 0 };
    return { type: 'go', girl, piece, unit, kind, how };
  }

  cancel(): void {
    this.session = null;
  }

  describe(): string {
    const s = this.session;
    if (s) return `${s.girl} at the ${s.piece === 'washer' ? 'parts washer' : 'compressor'}: ${s.phase === 'going' ? 'on her way' : `${SHED_JOBS[s.kind].name.toLowerCase()}, step ${s.job.index + 1} of ${s.job.def.steps.length}`}`;
    return this.clock < this.cooldownUntil ? `no (again in ${Math.round(this.cooldownUntil - this.clock)} s)` : 'no';
  }

  /** How long she takes over the step she is on: a hasty girl rushes, and doesn't stop to look at all. */
  stepTime(s: ShedSession): number {
    const step = s.job.stepNow; // there while the job isn't done, as it always is here
    if (step.inspect && s.haste < 1) return 0;
    return this.p.stepSeconds * s.haste + (step.kind === 'hold' ? s.job.needSeconds : 0);
  }

  /** Does the step: a press, a hold she sees through, or a slip on a window (let go too soon). */
  doStep(s: ShedSession): JobEvent[] {
    const job = s.job;
    const step = job.stepNow;
    if (step.kind === 'press') return job.press();
    job.startHold();
    if (step.limit && this.random() < s.slip) return job.releaseHold();
    const out = job.update(job.needSeconds + 0.05);
    return step.limit && !out.some((e) => e.type === 'step' || e.type === 'done') ? job.releaseHold() : out;
  }

  /**
   * `ctx`: { girl: { there (stood at her spot) } | null, unitOk (the vehicle is still parked there, off, and the piece still here) }.
   * Events: { type: 'say', girl, line }, { type: 'start', girl, piece }, { type: 'finish', girl, piece, unit, kind, job, botched },
   * { type: 'end', girl, why }.
   */
  update(dt: number, ctx: { girl: { there: boolean } | null, unitOk: boolean }): ShedEvent[] {
    this.clock += dt;
    const s = this.session;
    if (!s) return [];
    const out: ShedEvent[] = [];
    const end = (why: string) => {
      this.session = null;
      this.cooldownUntil = this.clock + this.p.cooldown;
      out.push({ type: 'end', girl: s.girl, why });
    };
    s.t += dt;
    if (!ctx.girl || !ctx.unitOk) {
      end('lost');
      return out;
    }
    if (s.phase === 'going') {
      if (ctx.girl.there) {
        s.phase = 'working';
        s.t = 0;
        out.push({ type: 'start', girl: s.girl, piece: s.piece });
      } else if (s.t >= this.p.walkTimeout) end('lost');
      return out;
    }
    if (s.t < this.stepTime(s)) return out;
    s.t = 0;
    const events = this.doStep(s);
    if (events.some((e) => e.type === 'flaw')) out.push({ type: 'say', girl: s.girl, line: 'benchGirlSlip' });
    if (s.job.done) {
      out.push({ type: 'finish', girl: s.girl, piece: s.piece, unit: s.unit, kind: s.kind, job: s.job, botched: s.job.botched });
      end('done');
    }
    return out;
  }
}
