// Checking the oil and dipping the tank by eye (#224, was TODO 333). Nothing tells you the answer: you pull the dipstick, wipe it on the
// rag, push it home, pull it again and look at the film against its two marks, its colour saying how old the oil is; and you take the
// tank's cap off and look in at the fuel slopping about, then dip a stick and see how far up it is wet. Pure, no Three.js: the steps and
// what each shows. items/dipView.ts draws them, items/toolsHost.ts works them from Y and U.

import { DEFAULT_SUMP_PARAMS } from './sump.ts';
import { DEFAULT_DIP_PARAMS } from './tankDip.ts';

type SumpParams = typeof DEFAULT_SUMP_PARAMS;
type DipParams = typeof DEFAULT_DIP_PARAMS;

/** The steps of the dipstick check, and of the tank check. */
export type OilStep = 'pulled' | 'wiped' | 'dipping' | 'read' | 'done';
export type TankStep = 'open' | 'stick' | 'done';

/** The dipstick's blade, in metres from its tip: the bottom (add) mark, the top (full) mark, and where the blade meets the handle. */
export const STICK = { lowMark: 0.03, highMark: 0.07, length: 0.3 };

/** How far up the blade the splash smears oil before it is wiped: the first pull, which tells you nothing. */
export const SMEAR = 0.12;

/** The stick you dip the tank with: a length of dowel, its wet line measured from the end that touched the floor of the tank. */
export const TANK_STICK = { length: 0.42 };

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

/**
 * How far up the blade from its tip the oil film comes for a sump `level` (1 the top mark, `minMark` the bottom one): on the bottom mark at
 * minMark, on the top one at 1, past it when overfilled, and dry at the very bottom of the sump.
 */
export function filmLength(level: number, P: Pick<SumpParams, 'minMark'> = DEFAULT_SUMP_PARAMS): number {
  if (level <= 0.03) return 0;
  if (level < P.minMark) return (STICK.lowMark * (level - 0.03)) / Math.max(0.01, P.minMark - 0.03);
  const perLevel = (STICK.highMark - STICK.lowMark) / Math.max(0.01, 1 - P.minMark);
  return Math.min(STICK.length * 0.6, STICK.lowMark + (level - P.minMark) * perLevel);
}

/** Which way a film of `length` reads against the marks, for the tests and the panel (never shown to you as words). */
export function filmAgainstMarks(length: number): 'dry' | 'below' | 'between' | 'over' {
  if (length <= 0) return 'dry';
  if (length < STICK.lowMark - 0.002) return 'below';
  if (length <= STICK.highMark + 0.002) return 'between';
  return 'over';
}

/**
 * How old the oil looks, 0 fresh to 1 black, from the engine's wear since its last service (a service clears both: the save keeps the wear,
 * so the colour needs nothing new kept). `blackAt` is the wear at which it is as dark as it gets.
 */
export function oilAge(wear: number | null | undefined, blackAt = DEFAULT_DIP_PARAMS.oilBlackAt): number {
  return clamp((wear ?? 0) / Math.max(0.01, blackAt), 0, 1);
}

// The oil's colour as it ages: new honey gold, then brown, then black.
const OIL_TINTS = [[0.78, 0.55, 0.16], [0.36, 0.22, 0.07], [0.07, 0.055, 0.04]];

/** The oil film's colour for its age, as [r, g, b] from 0 to 1. */
export function oilTint(age: number): number[] {
  const t = clamp(age, 0, 1) * (OIL_TINTS.length - 1);
  const i = Math.min(OIL_TINTS.length - 2, Math.floor(t));
  const f = t - i;
  return OIL_TINTS[i].map((v, k) => v + (OIL_TINTS[i + 1][k] - v) * f);
}

/** How far up the stick the wet line comes, in metres from its end: the fuel's depth in a tank `depth` deep. */
export function tankWetLine(share: number, P: Pick<DipParams, 'tankDepth'> = DEFAULT_DIP_PARAMS): number {
  return clamp(share, 0, 1) * P.tankDepth;
}

/** How far below the filler neck the fuel's surface lies, in metres, looking in. */
export function fuelBelowNeck(share: number, P: Pick<DipParams, 'tankDepth' | 'neckDepth'> = DEFAULT_DIP_PARAMS): number {
  return P.neckDepth + (1 - clamp(share, 0, 1)) * P.tankDepth;
}

/** How far the fuel slops either way, in radians, `t` seconds after the cap came off: a rock as the cap turns, dying away, and a ripple. */
export function slosh(t: number, P: Pick<DipParams, 'slosh'> = DEFAULT_DIP_PARAMS): number {
  return P.slosh * (Math.exp(-t / 1.5) * Math.sin(t * 7) + 0.15 * Math.sin(t * 2.3));
}

/** What Y says it does at each step of the dipstick check, in the prompt at the vehicle ('none': no check going). */
export const OIL_KEY = { none: 'Dipstick', pulled: 'Wipe the dipstick on the rag', wiped: 'Push it home and pull it again', dipping: 'Pulling it out again', read: 'Put the dipstick back' };

/** What U says it does at each step of the tank check. */
export const TANK_KEY = { none: 'Take the cap off and look in the tank', open: 'Dip a stick in the tank', stick: 'Put the cap back on' };

/** Whether a torch is wanted: it comes on once it is dark enough that you couldn't see into the tank or the film on the stick. */
export const torchOn = (darkness: number, P: Pick<DipParams, 'torchFrom'> = DEFAULT_DIP_PARAMS): boolean => darkness >= P.torchFrom;

const OIL_NEXT: Record<OilStep, OilStep> = { pulled: 'wiped', wiped: 'dipping', dipping: 'dipping', read: 'done', done: 'done' };
const TANK_NEXT: Record<TankStep, TankStep> = { open: 'stick', stick: 'done', done: 'done' };

/**
 * The dipstick check, a press of Y at each step: 'pulled' (smeared all the way up from the splash), 'wiped' (clean, the rag beside it),
 * 'dipping' (pushed home and pulled again, out of view for `dipSeconds`), 'read' (the film against the marks), then 'done' (back in).
 * `level` and `noise` (-1..1) are read as it is first pulled, and the second pull shows that level to within readNoise.
 */
export class OilCheck {
  declare P: SumpParams;
  declare D: DipParams;
  declare level: number;
  declare age: number;
  declare noise: number;
  declare step: OilStep;
  declare t: number;

  constructor(
    { level, wear = 0, noise = 0 }: { level: number; wear?: number; noise?: number },
    P: SumpParams = DEFAULT_SUMP_PARAMS,
    D: DipParams = DEFAULT_DIP_PARAMS,
  ) {
    this.P = P;
    this.D = D;
    this.level = level;
    this.age = oilAge(wear, D.oilBlackAt);
    this.noise = noise;
    this.step = 'pulled';
    this.t = 0; // seconds in this step
  }

  /** Y: on to the next step. Returns the step it is now on. */
  press(): OilStep {
    const next = OIL_NEXT[this.step];
    if (next !== this.step) {
      this.step = next;
      this.t = 0;
    }
    return this.step;
  }

  update(dt: number): void {
    this.t += dt;
    if (this.step === 'dipping' && this.t >= this.D.dipSeconds) {
      this.step = 'read';
      this.t = 0;
    }
  }

  /** How far up the blade the film comes at this step, in metres from the tip (the smear on the first pull, none once wiped). */
  get film(): number {
    if (this.step === 'pulled') return SMEAR;
    if (this.step === 'read') return filmLength(this.level + this.noise * this.P.readNoise, this.P);
    return 0;
  }

  /** How far the stick is out of the tube, 0 in to 1 held up: it slides down out of view and back up while it is dipped. */
  get out(): number {
    if (this.step !== 'dipping') return 1;
    const half = this.D.dipSeconds / 2;
    return Math.abs(this.t - half) / half;
  }
}

/**
 * The tank check, a press of U at each step: 'open' (the cap off, looking in at the fuel), 'stick' (a stick dipped and held up, wet to the
 * line), then 'done' (the cap back on). `share` is what is in it, read to within readNoise (`noise` -1..1).
 */
export class TankCheck {
  declare D: DipParams;
  declare share: number;
  declare diesel: boolean;
  declare step: TankStep;
  declare t: number;

  constructor({ share, noise = 0, diesel = false }: { share: number; noise?: number; diesel?: boolean }, D: DipParams = DEFAULT_DIP_PARAMS) {
    this.D = D;
    this.share = clamp(share + noise * D.readNoise, 0, 1);
    this.diesel = diesel;
    this.step = 'open';
    this.t = 0;
  }

  press(): TankStep {
    const next = TANK_NEXT[this.step];
    if (next !== this.step) {
      this.step = next;
      this.t = 0;
    }
    return this.step;
  }

  update(dt: number): void {
    this.t += dt;
  }

  /** How far up the stick it is wet, in metres from its end (none until it has been dipped). */
  get wet(): number {
    return this.step === 'stick' ? tankWetLine(this.share, this.D) : 0;
  }

  /** How far below the neck the fuel lies, and how far it is slopping, while you look in. */
  get surface(): { below: number; tilt: number; dry: boolean } {
    return { below: fuelBelowNeck(this.share, this.D), tilt: slosh(this.t, this.D), dry: this.share < 0.02 };
  }
}

/**
 * What Jess makes of a tank by rocking the quad and listening to it slosh: only 'low' (next to nothing, or nothing) or 'plenty'. She can't
 * tell a quarter from a half by ear.
 */
export function jessHears(share: number, D: Pick<DipParams, 'jessLowBelow'> = DEFAULT_DIP_PARAMS): 'low' | 'plenty' {
  return share < D.jessLowBelow ? 'low' : 'plenty';
}
