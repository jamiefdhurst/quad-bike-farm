// A quad's history: each game it turns up with some wear already on it, sometimes a fault already starting, sometimes the last
// person's tinkering left in (throttle stop screwed out, mixture rich), and someone having had it out the day before. The girls
// know some of it, as well as their `diagnoseAccuracy` lets them. Pure logic, from a seeded random so `?seed=` repeats it.

import { FAULT_KINDS, faultKindsFor } from './faults.ts';
import { SHED_KINDS } from './shedFaults.ts';

/** What of a spec the history reads: its wear range, whether anyone tinkers with it, and what faultKindsFor reads. */
export type HistorySpec = Parameters<typeof faultKindsFor>[0] & { wearRange?: number[]; tinkers?: boolean };

/** A fault a vehicle comes with, and how bad. */
export interface StartingFault { kind: string; level: number }

/** Someone's tinkering left in: throttle stop turns out and mixture clicks rich. (A type, so it reads as settings by name.) */
export type Tinker = { limiter: number; mixture: number };

/** A vehicle's history: its wear, the faults it comes with, the tinkering left in and who had it out last. */
export interface QuadHistory { wear: number; faults: StartingFault[]; tinker: Tinker | null; lastRider: 'amy' | 'jess' | null }

export const DEFAULT_HISTORY_PARAMS = {
  wearFromHours: 0.7, // how much of a quad's starting wear follows its hour meter (the rest is luck)
  faultChanceLow: 0.15, // each game the chance a quad starts with a fault is picked from this range, so some fleets are all sound...
  faultChanceHigh: 0.6, // ...and some are a wreck
  secondFault: 0.25, // chance a quad that has one fault has a second, of a different kind
  faultLevelLow: 0.15, // a starting fault's level is picked from this range (0.15 is just noticeable, 1 is its worst)
  faultLevelHigh: 0.55,
  tinkerChance: 0.25, // chance a quad starts with someone's tinkering left in
  tinkerBoth: 0.2, // of those, the chance it's both the throttle stop and the mixture
  stopTurnsMax: 3, // throttle stop turns out from stock (the toolbox's own limit)
  richClicksMax: 3, // mixture clicks rich from stock (the toolbox's own limit)
  riderNobody: 0.1, // chance nobody had it out yesterday
  riderJess: 0.5, // of the rest, the chance it was Jess (she gets about)
};

export const HISTORY_PARAM_RANGES = {
  wearFromHours: [0, 1, 0.05],
  faultChanceLow: [0, 1, 0.05],
  faultChanceHigh: [0, 1, 0.05],
  secondFault: [0, 1, 0.05],
  faultLevelLow: [0.15, 1, 0.05],
  faultLevelHigh: [0.15, 1, 0.05],
  tinkerChance: [0, 1, 0.05],
  tinkerBoth: [0, 1, 0.05],
  stopTurnsMax: [1, 6, 1],
  richClicksMax: [1, 5, 1],
  riderNobody: [0, 1, 0.05],
  riderJess: [0, 1, 0.05],
};

type HistoryParams = typeof DEFAULT_HISTORY_PARAMS;

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** This game's chance of a starting fault, shared by every quad: one roll for the fleet. */
export function pickFaultChance(random: () => number, P: HistoryParams = DEFAULT_HISTORY_PARAMS): number {
  return lerp(P.faultChanceLow, P.faultChanceHigh, random());
}

/**
 * One quad's history. `hoursT` is where its hour meter sits in the spec's range (0 low, 1 high), which pulls the wear up with it.
 * Returns { wear, faults: [{ kind, level }], tinker: { limiter, mixture } | null, lastRider: 'amy' | 'jess' | null }.
 */
export function pickHistory(
  spec: HistorySpec, random: () => number, { faultChance, hoursT = 0.5, P = DEFAULT_HISTORY_PARAMS }: { faultChance: number; hoursT?: number; P?: HistoryParams },
): QuadHistory {
  const [wearLo, wearHi] = spec.wearRange ?? [0, 0];
  const wear = Math.round(lerp(wearLo, wearHi, P.wearFromHours * hoursT + (1 - P.wearFromHours) * random()) * 1000) / 1000;

  const faults: StartingFault[] = [];
  if (random() < faultChance) {
    const can = faultKindsFor(spec); // only what it has the part for: no belt behind a gearbox, no valves on a two-stroke (#258)
    const pool = FAULT_KINDS.filter((k) => can.has(k) && !SHED_KINDS.includes(k) && k !== 'terminals' && k !== 'exhaustBlow' && k !== 'plastic');
    const count = random() < P.secondFault ? 2 : 1;
    for (let i = 0; i < count; i++) {
      const kind = pool.splice(Math.floor(random() * pool.length), 1)[0];
      faults.push({ kind, level: Math.round(lerp(P.faultLevelLow, P.faultLevelHigh, random()) * 100) / 100 });
    }
  }

  let tinker: Tinker | null = null;
  if (spec.tinkers !== false && random() < P.tinkerChance) {
    const both = random() < P.tinkerBoth;
    const stop = both || random() < 0.5;
    tinker = {
      limiter: stop ? 1 + Math.floor(random() * P.stopTurnsMax) : 0,
      mixture: both || !stop ? 1 + Math.floor(random() * P.richClicksMax) : 0,
    };
  }

  const lastRider = random() < P.riderNobody ? null : random() < P.riderJess ? 'jess' : 'amy';
  return { wear, faults, tinker, lastRider };
}

/**
 * What one girl believes about a quad's history, from its truth and how good she is (`accuracy`, her diagnoseAccuracy).
 * She may have missed a fault or the tinkering altogether, and misremember who had it out (naming the other girl).
 * Returns { rider: 'amy' | 'jess' | null, faults: kinds she knows, tinker: whether she's spotted it, tinkerKinds: 'limiter' | 'mixture' }.
 */
export function girlKnows(history: QuadHistory, accuracy: number, random: () => number): GirlKnows {
  let rider = history.lastRider;
  if (rider && random() >= accuracy) rider = rider === 'amy' ? 'jess' : 'amy';
  const faults = history.faults.filter(() => random() < accuracy).map((f) => f.kind);
  const tinker = history.tinker ? random() < accuracy : false;
  return { rider, faults, tinker };
}

/** What a girl believes of a vehicle's history (girlKnows). */
export interface GirlKnows { rider: 'amy' | 'jess' | null; faults: string[]; tinker: boolean }

/** Whether the tinkering is still there: any toolbox setting still off stock, in the way the history left it. */
export function stillTinkered(history: { tinker: Tinker | null }, settings: Readonly<Record<string, number>> | null | undefined): { limiter: boolean; mixture: boolean } {
  if (!history.tinker || !settings) return { limiter: false, mixture: false };
  return { limiter: history.tinker.limiter > 0 && settings.limiter > 0, mixture: history.tinker.mixture > 0 && settings.mixture > 0 };
}

/** Which topics a girl could bring up about a quad right now, in the order she'd mention them. Each is a line kind. */
export function historyTopics(
  knows: GirlKnows, history: { tinker: Tinker | null },
  { faultsNow, settingsNow }: { faultsNow: (kind: string) => unknown; settingsNow: Readonly<Record<string, number>> | null | undefined }, said: { has(topic: string): boolean },
): string[] {
  const topics: string[] = [];
  if (knows.rider) topics.push(knows.rider === 'amy' ? 'histRiderAmy' : 'histRiderJess');
  for (const kind of knows.faults) if (faultsNow(kind)) topics.push(FAULT_TOPICS[kind]);
  if (knows.tinker) {
    const t = stillTinkered(history, settingsNow);
    if (t.limiter) topics.push('histLimiter');
    if (t.mixture) topics.push('histMixture');
  }
  return topics.filter((t) => !said.has(t));
}

export const HISTORY_FAULT_KINDS = { puncture: 'histPuncture', belt: 'histBelt', cable: 'histCable', carb: 'histCarb', mounts: 'histMounts', chain: 'histChain', valves: 'histValves', rod: 'histRod', rim: 'histRim', leak: 'histLeak', clutch: 'histClutch' };
const FAULT_TOPICS: Record<string, string> = HISTORY_FAULT_KINDS;

// A project off the cork board (#1695, farm/classifieds.ts): very broken when it comes, and every bit of it fixable. Each fault it can be dealt
// is named with the bench or toolbox job that puts it right (workshop/benchJobs.ts JOBS; tests/projectHistory.test.js runs each), and the shed's
// faults are left out, as those need kit bought from the catalogue first.
export const PROJECT_FIX_JOB = {
  puncture: 'tyre', belt: 'newBelt', cable: 'cable', carb: 'carb', mounts: 'mounts', chain: 'chain', valves: 'valves', rod: 'crash', rim: 'crash',
  leak: 'boot', clutch: 'clutch', terminals: 'cleanTerminals', exhaustBlow: 'exhaustJoint', plastic: 'plasticTie',
};

export const DEFAULT_PROJECT_PARAMS = {
  faultsMin: 4, // a project comes with at least this many faults...
  faultsMax: 6, // ...and at most this many, as many as its parts allow
  levelLow: 0.6, // each at a level between these (1 is a fault at its worst): bad, but it still goes
  levelHigh: 0.95,
  wearLow: 0.85, // and its engine this worn
  wearHigh: 0.95,
  leakMax: 0.4, // a split intake boot no worse than this, or a carb engine stalls at idle and it doesn't run at all (#1702)
  chainMax: 0.75, // and a chain no slacker than this, under where it can jump the sprocket (faults.js chainJumpFrom)
  startsWithLeft: 2, // a non-runner project won't start while more than this many of the faults it came with are left (#1705)
  mendedWithLeft: 2, // a buyer counts it mended once no more than this many of the faults it came with are left (farm/boughtCondition.ts)
};

export const PROJECT_PARAM_RANGES = {
  faultsMin: [1, 8, 1],
  faultsMax: [1, 8, 1],
  levelLow: [0.15, 1, 0.05],
  levelHigh: [0.15, 1, 0.05],
  wearLow: [0, 1, 0.05],
  wearHigh: [0, 1, 0.05],
  leakMax: [0.1, 1, 0.05],
  chainMax: [0.1, 1, 0.05],
  startsWithLeft: [0, 8, 1],
  mendedWithLeft: [0, 8, 1],
};

/**
 * A project's history (#1695, #1702): four to six faults its spec has the parts for, at high levels, and a worn engine. It runs, badly: no
 * corroded terminals in the mix, so anything with only a starter still turns over, and nothing stops it catching.
 * `can` is the kinds the vehicle has the parts for: a built unit's own (`quad.faults.kinds`), or worked out from the spec.
 * Returns { wear, faults: [{ kind, level }], tinker: null, lastRider: null }.
 */
export function pickProjectHistory(
  spec: HistorySpec, random: () => number, P: typeof DEFAULT_PROJECT_PARAMS = DEFAULT_PROJECT_PARAMS, can: { has(kind: string): boolean } = faultKindsFor(spec),
): QuadHistory {
  const pool = Object.keys(PROJECT_FIX_JOB).filter((k) => can.has(k) && k !== 'terminals');
  const faults: StartingFault[] = [];
  const count = P.faultsMin + Math.floor(random() * (P.faultsMax - P.faultsMin + 1));
  while (faults.length < count && pool.length) {
    const kind = pool.splice(Math.floor(random() * pool.length), 1)[0];
    const cap = kind === 'leak' ? P.leakMax : kind === 'chain' ? P.chainMax : 1; // bad, but it still runs and drives
    faults.push({ kind, level: Math.min(cap, Math.round(lerp(P.levelLow, P.levelHigh, random()) * 100) / 100) });
  }
  const wear = Math.round(lerp(P.wearLow, P.wearHigh, random()) * 1000) / 1000;
  return { wear, faults, tinker: null, lastRider: null };
}

