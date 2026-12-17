// A girl at the bench. With a quad parked in the painted bay and the toolbox on the bench, a girl may decide to work on it herself (an
// offer, chooser.js). She does one of the bench's own jobs (workshop/benchJobs.ts) a step at a time. Amy asks you for things on the way
// ("Pass me the 10 mm", "Hold the torch": go to the bench and press E); help quick and she's glad, ignore her and she fetches it herself,
// slower and likelier to slip. Jess has a go, botches a step and asks you to finish: the half-done job waits at the bench for you to pick
// up from the step she got to, and is left if you don't come. Pure: the game says who and what is where and does the walking and the
// finishing of the job on the quad. Before a messy job a girl who bothers (Amy: characters.js overallsOdds) pulls her boiler suit on, and
// takes it off once it is done (#185); one who doesn't (Jess) gets grease on her clothes with each step.

import { BenchJob, JOBS, DEFAULT_BENCH_PARAMS, type BenchParams, type JobShelf } from '../workshop/benchJobs.ts';
import { suitsUp, overallsOddsOf } from './overalls.ts';

/** What a step of a bench job says happened, read off the job itself so npc imports nothing more from the workshop's layer. */
type JobEvent = ReturnType<BenchJob['press']>[number];

export const DEFAULT_GIRL_BENCH_PARAMS = {
  startAfter: 60, // seconds into the game before a girl thinks of it herself
  weight: 0.8, // how keen she is (times her own benchWeight, and weighed against everything else she could do, chooser.js)
  cooldown: 480, // seconds after one before either girl offers another (you can still ask)
  girlRange: 45, // metres: she is this close to the bench for her to think of it
  walkTimeout: 90, // seconds she has to get to the bench
  stepSeconds: 2.4, // seconds she takes over a step (a hold takes its own time as well)
  askChance: 0.8, // the chance Amy asks for a hand at a step that could use one
  maxAsks: 2, // most times she asks in one job
  askWait: 9, // seconds she waits for you to help before she fetches it herself
  fetchSeconds: 6, // extra seconds it takes when she has to go and get it herself
  helpRange: 3.5, // metres: you have to be this close to the bench to pass her something
  quickWithin: 4, // seconds: help this quick counts as quick
  amyBotch: 0.05, // the chance Amy slips on a step that has a window (snug, not tight)
  missedBotch: 0.3, // and when she had to fetch it herself
  jessStopFraction: 0.5, // how far through the job Jess gets before it goes wrong
  waitForYou: 240, // seconds Jess waits for you to finish her job before she gives up on it
  nagEvery: 70, // seconds between her reminding you
  favourQuick: 1.5, // favour for passing it quickly
  favourSlow: 0.5, // and for passing it late
  favourFinish: 2.5, // favour from Jess for finishing her job
  favourDone: 1, // favour from Amy for a job done and written up
  suitOnSeconds: 9, // seconds she takes pulling her boiler suit on over everything at the bench, before the first step (#185)
  suitOffSeconds: 7, // and taking it off again after
  greasePerStep: 0.07, // grease on her clothes for each step she does without one (0..1 of covered: npc/muddiness.ts)
  handsPerStep: 0.12, // grease on her hands for each step, suit or not: the suit covers her clothes, not her hands (#187)
};

export const GIRL_BENCH_PARAM_RANGES = {
  startAfter: [0, 900, 10],
  weight: [0, 3, 0.05],
  cooldown: [0, 1800, 10],
  girlRange: [5, 100, 1],
  walkTimeout: [10, 300, 5],
  stepSeconds: [0.5, 10, 0.1],
  askChance: [0, 1, 0.05],
  maxAsks: [0, 6, 1],
  askWait: [2, 40, 1],
  fetchSeconds: [0, 30, 1],
  helpRange: [1.5, 8, 0.25],
  quickWithin: [1, 20, 0.5],
  amyBotch: [0, 1, 0.01],
  missedBotch: [0, 1, 0.01],
  jessStopFraction: [0.2, 0.8, 0.05],
  waitForYou: [30, 900, 10],
  nagEvery: [10, 300, 5],
  favourQuick: [0, 10, 0.1],
  favourSlow: [0, 10, 0.1],
  favourFinish: [0, 10, 0.1],
  favourDone: [0, 10, 0.1],
  suitOnSeconds: [0, 40, 0.5],
  suitOffSeconds: [0, 40, 0.5],
  greasePerStep: [0, 0.5, 0.01],
  handsPerStep: [0, 0.5, 0.01],
};

/** The jobs a girl takes on herself: the short ones that need no kit (benchJobs.js has the rest). */
export const GIRL_JOBS = ['plug', 'carb', 'tyre', 'oil', 'cable'];

/** Jobs only the girl who found the fault takes on herself (the plan's `only`): Amy's sticky throttle cable from her walk-round (#251). */
export const FINDER_JOBS = ['cable'];

/** Steps where Amy could use a hand, and what for. */
export const ASK_STEPS: Record<string, AskType | undefined> = { out: 'spanner', tight: 'spanner', off: 'spanner', bowl: 'spanner', look: 'torch', jets: 'torch', patch: 'torch', pour: 'torch' };

/** What the prompt says when she's asking. */
export const ASK_PROMPT = { spanner: 'Pass {name} the 10 mm', torch: 'Hold the torch for {name}' };

/** What she asks you for. */
export type AskType = 'spanner' | 'torch';

/** What a quad needs, as the pick reads it (see pickJob). */
export interface BenchNeeds { puncture?: boolean, carb?: boolean, fouling?: number, wear?: number, oilLow?: boolean, twoStroke?: boolean, cableFound?: boolean }

/** A job under way at the bench (see the constructor). */
export interface BenchSession {
  girl: string;
  how: string;
  unit: string;
  kind: string;
  job: BenchJob;
  phase: string;
  t: number;
  extra: number;
  slips: boolean;
  suit: boolean;
  suited: boolean;
  asks: number;
  askedAt: number;
  ask: { type: AskType, t: number, helped: boolean } | null;
  missed: boolean;
  said: Set<string>;
}

/** Jess's half-done job, waiting for you. */
export interface BenchPending { girl: string, unit: string, kind: string, job: BenchJob, since: number, nagged: number }

/** A girl as the offers read her: how far from the bench, how keen, how likely to make a hash of it, and her boiler-suit odds. */
export interface BenchOfferGirl { id: string, free: boolean, distance: number, weight: number, slip?: number, overalls?: number }

/** A job at the bench she could choose. */
export interface BenchOffer { key: string, girl: string, unit: string, kind: string, slips: boolean, suit: boolean, weight: number }

/** What the game acts on (see update). */
export interface GirlBenchEvent {
  type: string;
  girl: string;
  unit?: string;
  kind?: string;
  how?: string;
  line?: string;
  why?: string;
  job?: BenchJob;
  botched?: boolean;
  quick?: boolean;
  on?: boolean;
  amount?: number;
}

/** What she is asking for: there whenever she is asking. */
function askOf(s: BenchSession): { type: AskType, t: number, helped: boolean } {
  if (!s.ask) throw new TypeError('GirlBench: asking, with nothing asked for'); // as reading it would have thrown
  return s.ask;
}

/**
 * Which job she would do on a quad: what it needs most. `s`: { puncture, carb (faults started), fouling, wear, oilLow (a two-stroke with
 * little oil in the mix), twoStroke, cableFound (a sticky throttle cable Amy has in her logbook) }. `can(kind)`: whether the quad can have that job. A plug is the fallback: it is never wasted.
 */
export function pickJob(s: BenchNeeds, can: (kind: string) => boolean = () => true): string | null {
  const want: string[] = [];
  if (s.puncture) want.push('tyre');
  if (s.carb) want.push('carb');
  if (s.cableFound) want.push('cable');
  if (s.twoStroke && s.oilLow) want.push('oil');
  if ((s.fouling ?? NaN) >= 0.25 || (s.wear ?? NaN) >= 0.35) want.push('plug');
  want.push('plug');
  return want.find((k) => GIRL_JOBS.includes(k) && can(k)) ?? null;
}

/** Where she stands to work: beside the quad in the bay, towards the bench end, facing the quad. `bay`: layout.bay. Heading as atan2(dx, dz). */
export function workSpot(bay: { x: number, z: number, yaw?: number, halfX: number, halfZ: number }): { x: number, z: number, yaw: number } {
  const c = Math.cos(bay.yaw ?? 0); // the bay turns with the barn: its offsets are along its own axes
  const s = Math.sin(bay.yaw ?? 0);
  const ox = bay.halfX - 0.35;
  const oz = -bay.halfZ * 0.3;
  const x = bay.x + ox * c + oz * s;
  const z = bay.z - ox * s + oz * c;
  return { x, z, yaw: Math.atan2(bay.x - x, bay.z - z) };
}

export class GirlBench {
  declare p: typeof DEFAULT_GIRL_BENCH_PARAMS;
  declare benchParams: BenchParams;
  declare random: () => number;
  declare clock: number;
  declare cooldownUntil: number;
  declare session: BenchSession | null;
  declare pending: BenchPending | null;
  declare spares: JobShelf | null;

  /**
   * `benchParams`: the bench's own (hold scale and so on), shared so the debug panel's changes count. Without them, the bench's defaults
   * (they were an empty object; the game always passes the bench's own).
   */
  constructor(params: typeof DEFAULT_GIRL_BENCH_PARAMS = { ...DEFAULT_GIRL_BENCH_PARAMS }, benchParams: BenchParams = DEFAULT_BENCH_PARAMS, random: () => number = Math.random) {
    this.p = params;
    this.benchParams = benchParams;
    this.random = random;
    this.clock = 0;
    this.cooldownUntil = 0;
    this.session = null; // { girl, how, unit, kind, job, slips (she will make a hash of it), suit (she puts her boiler suit on), suited (it is on), phase: 'going' | 'suitingUp' | 'working' | 'asking' | 'suitingOff', t, extra, asks, askedAt, ask, missed, said }
    this.pending = null; // Jess's half-done job: { girl, unit, kind, job, since, nagged }
    this.spares = null; // the spares shelf (workshop/spares.ts), set by the game: the plug, tube or piston she fits comes off it
  }

  get girl(): string | null {
    return this.session?.girl ?? null;
  }

  get active(): boolean {
    return !!this.session;
  }

  /** What she is asking you for now: { girl, type } or null. */
  get asking(): { girl: string, type: AskType } | null {
    const s = this.session;
    return s?.phase === 'asking' ? { girl: s.girl, type: askOf(s).type } : null;
  }

  /** Where each free girl could take it on: [{ key: 'benchWork', girl, unit, kind, weight }]. `ctx`: { girls: [{ id, free, distance, weight, slip (the chance she makes a hash of it) }], bay: { unit, kind, only (the one girl who would) } | null }. */
  offers(ctx: { girls: BenchOfferGirl[], bay: { unit: string, kind: string, only?: string | null } | null }): BenchOffer[] {
    const p = this.p;
    const bay = ctx.bay;
    if (this.session || this.pending || !bay || this.clock < p.startAfter || this.clock < this.cooldownUntil) return [];
    return ctx.girls.filter((g) => g.free && g.distance <= p.girlRange && g.weight > 0 && (!bay.only || g.id === bay.only)).map((g) => ({ key: 'benchWork', girl: g.id, unit: bay.unit, kind: bay.kind, slips: this.random() < (g.slip ?? 0), suit: suitsUp(g.overalls ?? overallsOddsOf(g.id), this.random), weight: p.weight * g.weight }));
  }

  take(o: BenchOffer): GirlBenchEvent | null {
    return this.begin(o.girl, o.unit, o.kind, 'offer', { slips: o.slips, suit: o.suit });
  }

  /** Starts it (her choice, or the debug panel's). Returns { type: 'go', girl, unit, kind, how }, or null if it is already on. */
  begin(girl: string, unit: string, kind: string, how: string, { slips = false, suit = null }: { slips?: boolean, suit?: boolean | null } = {}): GirlBenchEvent | null {
    if (this.session || this.pending || !JOBS[kind]) return null;
    const suited = suit ?? suitsUp(overallsOddsOf(girl), this.random); // asked, rather than offered: her own odds (#185)
    this.session = { girl, how, unit, kind, job: new BenchJob(kind, this.benchParams, this.spares), phase: 'going', t: 0, extra: 0, slips, suit: suited, suited: false, asks: 0, askedAt: -1, ask: null, missed: false, said: new Set() };
    return { type: 'go', girl, unit, kind, how };
  }

  cancel(): void {
    this.session = null;
  }

  /** You pass her what she asked for. Returns true if she was asking. */
  help(): boolean {
    const s = this.session;
    if (s?.phase !== 'asking' || askOf(s).helped) return false;
    askOf(s).helped = true;
    return true;
  }

  /** Whether the half-done job is for this unit (the bench picks it up). */
  pendingFor(unit: string): BenchPending | null {
    return this.pending && this.pending.unit === unit ? this.pending : null;
  }

  /** The bench finished the job she left (or you dropped it): forget it. */
  settle(): void {
    this.pending = null;
    this.cooldownUntil = this.clock + this.p.cooldown;
  }

  /** The job as it stands for the toast and the logbook. */
  describe(): string {
    const s = this.session;
    const pn = this.pending;
    if (s?.phase === 'suitingUp') return `${s.girl}: pulling her boiler suit on`;
    if (s?.phase === 'suitingOff') return `${s.girl}: taking her boiler suit off`;
    if (s) return `${s.girl}: ${s.phase === 'going' ? 'on her way to the bench' : `${JOBS[s.kind].name.toLowerCase()}, step ${s.job.index + 1} of ${s.job.def.steps.length}`}${s.phase === 'asking' ? `, asking for the ${askOf(s).type}` : ''}`;
    if (pn) return `${pn.girl} left ${JOBS[pn.kind].name.toLowerCase()} for you to finish (step ${pn.job.index + 1})`;
    return this.clock < this.cooldownUntil ? `no (again in ${Math.round(this.cooldownUntil - this.clock)} s)` : 'no';
  }

  /** How long she takes over the step she is on. */
  stepTime(job: BenchJob): number {
    const step = job.stepNow; // there while the job isn't done, as it always is here
    return this.p.stepSeconds + (step.kind === 'hold' ? job.needSeconds : 0);
  }

  /** Does the step now: a clean one, or a slip (a window she lets go of at once). */
  doStep(job: BenchJob, slip: boolean): JobEvent[] {
    const step = job.stepNow;
    if (step.kind === 'press') return job.press();
    job.startHold();
    if (slip && step.limit) return job.releaseHold();
    const out = job.update(job.needSeconds + 0.05);
    return step.limit && !out.some((e) => e.type === 'step' || e.type === 'done') ? job.releaseHold() : out;
  }

  /**
   * One step. `ctx`: { girl: { free (asked, her own hold not counted), there (stood at the bench) } | null, unitOk (the quad is still in
   * the bay with the engine off), benchOpen }. Whether she botches it (and hands it over) was settled when she began.
   * Events: { type: 'say', girl, line }, { type: 'finish', girl, unit, job, botched, helped } (Amy: apply the job to the quad),
   * { type: 'handover', girl, unit, kind } (Jess leaves it for you), { type: 'gaveUp', girl }, { type: 'help', girl, quick }, { type: 'end', girl, why },
   * { type: 'suit', girl, on } (her boiler suit on or off, #185), { type: 'grease', girl, amount } (a step done without one), { type: 'hands', girl, amount } (grease on her hands from
   * every step, #187).
   */
  update(dt: number, ctx: { girl: { free?: boolean, there: boolean } | null, unitOk: boolean, benchOpen: boolean }): GirlBenchEvent[] {
    const p = this.p;
    this.clock += dt;
    const out: GirlBenchEvent[] = [];
    const pn = this.pending;
    if (pn) {
      pn.since += dt;
      if (!ctx.unitOk && !ctx.benchOpen) {
        this.pending = null;
        out.push({ type: 'gaveUp', girl: pn.girl, why: 'moved' });
      } else if (!ctx.benchOpen) {
        if (pn.since - pn.nagged >= p.nagEvery) {
          pn.nagged = pn.since;
          out.push({ type: 'say', girl: pn.girl, line: 'benchNag' });
        }
        if (pn.since >= p.waitForYou) {
          this.settle();
          out.push({ type: 'gaveUp', girl: pn.girl, why: 'waited' });
        }
      }
    }
    const s = this.session;
    if (!s) return out;
    const end = (why: string) => {
      // A job lost part way, she takes the suit off there and then.
      if (s.suited) out.push({ type: 'suit', girl: s.girl, on: false });
      s.suited = false;
      this.session = null;
      this.cooldownUntil = this.clock + p.cooldown;
      out.push({ type: 'end', girl: s.girl, why });
    };
    s.t += dt;
    if (s.phase === 'suitingOff') {
      // The job is done and on the quad: nothing at the bench can lose it now.
      if (s.t >= p.suitOffSeconds || !ctx.girl) end('done');
      return out;
    }
    if (!ctx.girl || !ctx.unitOk || ctx.benchOpen) {
      end('lost');
      return out;
    }
    if (s.phase === 'going') {
      if (ctx.girl.there) {
        s.phase = s.suit ? 'suitingUp' : 'working';
        s.t = 0;
        if (!s.suit) out.push({ type: 'say', girl: s.girl, line: 'benchGirlStart' });
      } else if (s.t >= p.walkTimeout) end('lost');
      return out;
    }
    if (s.phase === 'suitingUp') {
      // Pulled on over everything before the first step, then to work.
      if (s.t >= p.suitOnSeconds) {
        s.suited = true;
        s.phase = 'working';
        s.t = 0;
        out.push({ type: 'suit', girl: s.girl, on: true });
        out.push({ type: 'say', girl: s.girl, line: 'benchGirlStart' });
      }
      return out;
    }
    const job = s.job;
    if (s.phase === 'asking') {
      const ask = askOf(s);
      ask.t += dt;
      if (ask.helped) {
        const quick = ask.t <= p.quickWithin;
        out.push({ type: 'help', girl: s.girl, quick });
        out.push({ type: 'say', girl: s.girl, line: quick ? 'benchThanks' : 'benchThanksLate' });
        s.phase = 'working';
        s.t = 0;
      } else if (ask.t >= p.askWait) {
        s.missed = true;
        s.extra = p.fetchSeconds;
        out.push({ type: 'say', girl: s.girl, line: 'benchMissed' });
        s.phase = 'working';
        s.t = 0;
      }
      return out;
    }
    // Working. Amy stops to ask on the steps that could use a hand, once as the step starts.
    const step = job.stepNow;
    if (!s.slips && s.askedAt !== job.index) {
      s.askedAt = job.index;
      const type = ASK_STEPS[step.id];
      if (type && s.asks < p.maxAsks && this.random() < p.askChance) {
        s.asks++;
        s.ask = { type, t: 0, helped: false };
        s.phase = 'asking';
        out.push({ type: 'say', girl: s.girl, line: type === 'spanner' ? 'benchAskSpanner' : 'benchAskTorch' });
        return out;
      }
    }
    if (s.t < this.stepTime(job) + s.extra) return out;
    s.t = 0;
    s.extra = 0;
    const slip = s.slips ? false : !!step.limit && this.random() < (s.missed ? p.missedBotch : p.amyBotch);
    s.missed = false;
    const events = this.doStep(job, slip);
    if (events.some((e) => e.type === 'noPart')) {
      // The shelf ran out under her (you used the last one meanwhile).
      out.push({ type: 'say', girl: s.girl, line: 'benchGirlStep' });
      end('lost');
      return out;
    }
    // Without a suit, every step puts a bit more grease on her clothes.
    if (!s.suited && p.greasePerStep > 0) out.push({ type: 'grease', girl: s.girl, amount: p.greasePerStep });
    // And on her hands, suit or not (#187).
    if (p.handsPerStep > 0) out.push({ type: 'hands', girl: s.girl, amount: p.handsPerStep });
    if (events.some((e) => e.type === 'flaw')) out.push({ type: 'say', girl: s.girl, line: 'benchGirlSlip' });
    else if (!job.done && this.random() < 0.3) out.push({ type: 'say', girl: s.girl, line: 'benchGirlStep' });
    if (job.done) {
      out.push({ type: 'finish', girl: s.girl, unit: s.unit, kind: s.kind, job, botched: job.botched });
      if (s.suited) {
        // Done: the suit comes off before she goes.
        s.phase = 'suitingOff';
        s.t = 0;
      } else end('done');
      return out;
    }
    // Jess gets so far, then it goes wrong and she asks you to finish.
    if (s.slips && job.index >= Math.max(2, Math.floor(job.def.steps.length * p.jessStopFraction))) {
      if (!job.botched) job.flaws.push({ step: job.def.steps[job.index - 1].id, how: 'short' });
      this.pending = { girl: s.girl, unit: s.unit, kind: s.kind, job, since: 0, nagged: 0 };
      out.push({ type: 'say', girl: s.girl, line: 'benchGirlSlip' });
      out.push({ type: 'handover', girl: s.girl, unit: s.unit, kind: s.kind });
      end('handover');
    }
    return out;
  }
}
