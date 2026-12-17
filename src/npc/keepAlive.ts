// Keeping a sick one alive. A quad that is hard to keep going (it took a few goes to start, the plug is fouled, the battery is weak,
// it is worn out, or its choke creeps on) won't be switched off by the girl who got it going, because if it dies it won't start again.
// She sits on the pillion seat, leaning forward with a hand on the throttle, holding a fast idle and catching it when it falters, and
// leaves it when you take it or she has had enough. Pure logic: `sickness` scores a quad, `KeepAlive` is the hand on the throttle.

export const DEFAULT_KEEPALIVE_PARAMS = {
  sickFrom: 0.5, // sickness score at which a quad counts as sick (any one heavy cause does it; two light ones do)
  hardStartCranks: 2, // goes at the starter or cord (a start that took this many) that make it hard to start
  hardStartScore: 0.5,
  foulFrom: 0.3, // plug fouling past which it counts
  foulScore: 0.35,
  weakBatteryBelow: 0.45, // battery charge below which it counts
  weakBatteryScore: 0.5, // heavy enough alone: a jumped or flat battery is the main reason to hold the revs
  wornFrom: 0.5, // engine wear past which it is worn out
  wornScore: 0.5,
  chokeCreepScore: 0.5, // the choke-creeps quirk
  erraticFrom: 0.3, // erratic running (it wants a service)
  erraticScore: 0.3,
  goRange: 14, // how far from the quad she is when she goes over to sit on it, in metres
  goChance: 0.5, // per second, once she is free and it is running unattended
  fastIdle: 1.5, // the revs she holds, as a multiple of its idle
  holdBase: 0.1, // throttle she keeps on even when it is happy
  holdGain: 1.6, // how hard she opens it per fraction of the target rpm it is short by
  falterBelow: 0.85, // below this fraction of idle it is faltering and she catches it
  catchHold: 0.4, // seconds she gives it a handful when she catches it
  catchGap: 3, // and the least between catches
  truthAfterJess: 40, // seconds sat there before Jess owns up to why she is really on the back
  truthAfterAmy: 90, // and before Amy would, if you are near enough to catch her
  truthRange: 4, // how near you have to be, in metres
  chargeRevs: 2, // the revs she holds to charge a weak battery, as a multiple of idle (more than for a sick engine; the alternator wants revs)
  chargeDone: 0.85, // she stops once the battery is back to this
  chargeHoldAmy: 720, // seconds Amy sits there charging it, if it takes that long (ten minutes or so)
  chargeBoredJess: 60, // seconds before Jess gets bored and lets it idle, so it goes flat again later
  chargeGoJess: 0.3, // how readily Jess volunteers for a weak battery she did not have last, against Amy (1)
  giveUpAfter: 180, // seconds she sits there with nobody coming before she has had enough
  keyOffChance: 0.15, // when she gives up, the chance she switches it off (mostly she just gets off and leaves it to its luck)
  letGoStall: 0.6, // when she lets go of a sick one (you take it, or she gets off), the chance it dies, at full sickness
  letGoAfter: 4, // she has to have been holding it this many seconds for that to matter
  cooldown: 240, // seconds before she will do it again after giving up
};

export const KEEPALIVE_PARAM_RANGES = {
  sickFrom: [0.1, 1, 0.05],
  hardStartCranks: [1, 6, 1],
  hardStartScore: [0, 1, 0.05],
  foulFrom: [0, 1, 0.05],
  foulScore: [0, 1, 0.05],
  weakBatteryBelow: [0, 1, 0.05],
  weakBatteryScore: [0, 1, 0.05],
  wornFrom: [0, 1, 0.05],
  wornScore: [0, 1, 0.05],
  chokeCreepScore: [0, 1, 0.05],
  erraticFrom: [0, 1, 0.05],
  erraticScore: [0, 1, 0.05],
  goRange: [3, 40, 1],
  goChance: [0, 2, 0.05],
  fastIdle: [1, 3, 0.05],
  holdBase: [0, 0.5, 0.01],
  holdGain: [0, 5, 0.05],
  falterBelow: [0.3, 1, 0.01],
  catchHold: [0.1, 2, 0.05],
  catchGap: [0.5, 20, 0.5],
  truthAfterJess: [5, 300, 5],
  truthAfterAmy: [5, 600, 5],
  truthRange: [1, 15, 0.5],
  chargeRevs: [1, 4, 0.05],
  chargeDone: [0.5, 1, 0.01],
  chargeHoldAmy: [30, 1800, 10],
  chargeBoredJess: [10, 600, 5],
  chargeGoJess: [0, 1, 0.05],
  giveUpAfter: [20, 900, 10],
  keyOffChance: [0, 1, 0.01],
  letGoStall: [0, 1, 0.05],
  letGoAfter: [0, 30, 0.5],
  cooldown: [0, 1200, 10],
};

type KeepAliveParams = typeof DEFAULT_KEEPALIVE_PARAMS;

/** What `sickness` reads of a quad. */
export interface SickEvidence { cranks?: number, fouling?: number, battery?: number, wear?: number, chokeCreeps?: boolean, erratic?: number }

/** What the hand on the throttle is told each step (KeepAlive.update). */
export interface KeepAliveNow {
  running: boolean;
  sick: boolean;
  score: number;
  unattended: boolean;
  rpm: number;
  idleRpm: number;
  youDistance: number;
  id: string;
  battery?: number;
}

/** What happened this step: she sat, caught it, owned up, it died, she let go, gave up or charged it. */
export interface KeepAliveEvent { type: string, charging?: boolean, heldFor?: number, stalls?: boolean, keyOff?: boolean }

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

/**
 * How sick a quad is, 0..1, and why. `s` is { cranks (goes the last start took), fouling, battery, wear, chokeCreeps, erratic }.
 * Returns { score, sick, reasons }, the reasons being 'hardStart', 'fouled', 'weakBattery', 'worn', 'chokeCreeps' and 'erratic'.
 */
export function sickness(s: SickEvidence, P: KeepAliveParams = DEFAULT_KEEPALIVE_PARAMS): { score: number, sick: boolean, reasons: string[] } {
  const reasons: string[] = [];
  let score = 0;
  const add = (reason: string, points: number) => {
    reasons.push(reason);
    score += points;
  };
  if ((s.cranks ?? 0) >= P.hardStartCranks) add('hardStart', P.hardStartScore);
  if ((s.fouling ?? 0) >= P.foulFrom) add('fouled', P.foulScore);
  if ((s.battery ?? 1) < P.weakBatteryBelow) add('weakBattery', P.weakBatteryScore);
  if ((s.wear ?? 0) >= P.wornFrom) add('worn', P.wornScore);
  if (s.chokeCreeps) add('chokeCreeps', P.chokeCreepScore);
  if ((s.erratic ?? 0) >= P.erraticFrom) add('erratic', P.erraticScore);
  score = clamp(score, 0, 1);
  return { score, sick: score >= P.sickFrom, reasons };
}

/** What `sickness` reads off a quad (anything with engine, quirks and startTrouble). */
export function sickEvidence(quad: {
  engine: { fouling?: number, battery?: number, wear?: number, erratic?: number };
  startTrouble?: number | null;
  quirks?: { has(name: string): boolean } | null;
}): SickEvidence {
  const e = quad.engine;
  return { cranks: quad.startTrouble ?? 0, fouling: e.fouling, battery: e.battery, wear: e.wear, chokeCreeps: !!quad.quirks?.has('chokeCreeps'), erratic: e.erratic };
}

/** Whether a sick quad dies when she lets go of it, having held it for `heldFor` seconds. */
export function letGoStalls(score: number, heldFor: number, random: () => number, P: Pick<KeepAliveParams, 'letGoAfter' | 'letGoStall'> = DEFAULT_KEEPALIVE_PARAMS): boolean {
  if (heldFor < P.letGoAfter) return false;
  return random() < P.letGoStall * clamp(score, 0, 1);
}

/** The hand on the throttle. One per girl; she is `holding` while it is running, sick and nobody is on it. */
export class KeepAlive {
  declare p: KeepAliveParams;
  declare random: () => number;
  declare coolFor: number;
  declare holding: boolean;
  declare heldFor: number;
  declare throttle: number;
  declare catching: number;
  declare sinceCatch: number;
  declare saidTruth: boolean;
  declare charging: boolean;

  constructor({ params = DEFAULT_KEEPALIVE_PARAMS, random = Math.random }: { params?: KeepAliveParams, random?: () => number } = {}) {
    this.p = params;
    this.random = random;
    this.reset();
    this.coolFor = 0;
  }

  /** Counts down the time before she will go and do it again (the game calls this every frame, wherever she is). */
  cool(dt: number): void {
    this.coolFor = Math.max(0, this.coolFor - dt);
  }

  reset(): void {
    this.holding = false;
    this.heldFor = 0;
    this.throttle = 0;
    this.catching = 0; // seconds left of a handful of throttle
    this.sinceCatch = Infinity;
    this.saidTruth = false;
    this.charging = false; // she is here to charge a weak battery, not (only) to hold a sick engine
  }

  /** Whether she would go over and sit on it: it is sick, running and unattended, she is free and not cooling off. */
  wouldGo(ctx: { sick: boolean, running: boolean, unattended: boolean, distance: number }): boolean {
    return this.coolFor <= 0 && ctx.sick && ctx.running && ctx.unattended && ctx.distance <= this.p.goRange;
  }

  /**
   * One step while she is sat on the quad. `ctx` is { running, sick, score, unattended, rpm, idleRpm, youDistance, id }. Returns events:
   * { type: 'sit' } once she is holding it, 'catch', 'truth' (she owns up), 'died' (it stalled under her), 'letGo' (with heldFor and
   * whether it stalls), and 'giveUp' (with whether she switches it off).
   */
  update(dt: number, ctx: KeepAliveNow): KeepAliveEvent[] {
    const p = this.p;
    const events: KeepAliveEvent[] = [];
    // A weak battery wants charging until it is back up, even once it is no longer weak enough to count as sick.
    const weak = (ctx.battery ?? 1) < p.weakBatteryBelow;
    const charging = ctx.running && ctx.unattended && (weak || (this.charging && (ctx.battery ?? 1) < p.chargeDone));
    const on = ctx.running && ctx.unattended && (ctx.sick || charging);
    if (!on) {
      if (this.holding) {
        if (this.charging && ctx.running && ctx.unattended && (ctx.battery ?? 1) >= p.chargeDone) events.push({ type: 'charged' });
        else if (!ctx.running && ctx.unattended) events.push({ type: 'died' });
        else if (!ctx.unattended) events.push({ type: 'letGo', heldFor: this.heldFor, stalls: letGoStalls(ctx.score, this.heldFor, this.random, p) });
      }
      this.reset();
      return events;
    }
    if (!this.holding) {
      this.holding = true;
      this.charging = charging;
      events.push({ type: 'sit', charging });
    }
    if (this.charging && (ctx.battery ?? 1) >= p.chargeDone) {
      this.reset();
      events.push({ type: 'charged' });
      return events;
    }
    this.heldFor += dt;
    this.sinceCatch += dt;
    const target = ctx.idleRpm * (this.charging ? p.chargeRevs : p.fastIdle);
    let t = p.holdBase + Math.max(0, (target - ctx.rpm) / target) * p.holdGain;
    if (this.catching > 0) {
      this.catching -= dt;
      t = 1;
    } else if (ctx.rpm < ctx.idleRpm * p.falterBelow && this.sinceCatch >= p.catchGap) {
      this.catching = p.catchHold;
      this.sinceCatch = 0;
      events.push({ type: 'catch' });
      t = 1;
    }
    this.throttle = clamp(t, 0, 1);

    const after = ctx.id === 'jess' ? p.truthAfterJess : p.truthAfterAmy;
    const caught = ctx.id === 'jess' || ctx.youDistance <= p.truthRange;
    if (!this.saidTruth && this.heldFor >= after && caught) {
      this.saidTruth = true;
      events.push({ type: 'truth' });
    }
    const limit = this.charging ? (ctx.id === 'jess' ? p.chargeBoredJess : p.chargeHoldAmy) : p.giveUpAfter;
    if (this.heldFor >= limit) {
      const keyOff = !this.charging && this.random() < p.keyOffChance;
      const stalls = !this.charging && !keyOff && letGoStalls(ctx.score, this.heldFor, this.random, p); // a charging one is left to the battery
      this.reset();
      this.coolFor = p.cooldown;
      events.push({ type: 'giveUp', keyOff, stalls });
    }
    return events;
  }
}
