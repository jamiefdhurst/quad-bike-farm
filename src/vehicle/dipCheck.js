// Checking the oil and dipping the tank by eye (#224, was TODO 333). Nothing tells you the answer: you pull the dipstick, wipe it on the
// rag, push it home, pull it again and look at the film against its two marks, its colour saying how old the oil is; and you take the
// tank's cap off and look in at the fuel slopping about, then dip a stick and see how far up it is wet. Pure, no Three.js: the steps and
// what each shows. items/dipView.js draws them, items/toolsHost.js works them from Y and U.

import { DEFAULT_SUMP_PARAMS } from './sump.js';
import { DEFAULT_DIP_PARAMS } from './tankDip.js';

/** The dipstick's blade, in metres from its tip: the bottom (add) mark, the top (full) mark, and where the blade meets the handle. */
export const STICK = { lowMark: 0.03, highMark: 0.07, length: 0.3 };

/** How far up the blade the splash smears oil before it is wiped: the first pull, which tells you nothing. */
export const SMEAR = 0.12;

/** The stick you dip the tank with: a length of dowel, its wet line measured from the end that touched the floor of the tank. */
export const TANK_STICK = { length: 0.42 };

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/**
 * How far up the blade from its tip the oil film comes for a sump `level` (1 the top mark, `minMark` the bottom one): on the bottom mark at
 * minMark, on the top one at 1, past it when overfilled, and dry at the very bottom of the sump.
 */
export function filmLength(level, P = DEFAULT_SUMP_PARAMS) {
  if (level <= 0.03) return 0;
  if (level < P.minMark) return (STICK.lowMark * (level - 0.03)) / Math.max(0.01, P.minMark - 0.03);
  const perLevel = (STICK.highMark - STICK.lowMark) / Math.max(0.01, 1 - P.minMark);
  return Math.min(STICK.length * 0.6, STICK.lowMark + (level - P.minMark) * perLevel);
}

/** Which way a film of `length` reads against the marks, for the tests and the panel (never shown to you as words). */
export function filmAgainstMarks(length) {
  if (length <= 0) return 'dry';
  if (length < STICK.lowMark - 0.002) return 'below';
  if (length <= STICK.highMark + 0.002) return 'between';
  return 'over';
}

/**
 * How old the oil looks, 0 fresh to 1 black, from the engine's wear since its last service (a service clears both: the save keeps the wear,
 * so the colour needs nothing new kept). `blackAt` is the wear at which it is as dark as it gets.
 */
export function oilAge(wear, blackAt = DEFAULT_DIP_PARAMS.oilBlackAt) {
  return clamp((wear ?? 0) / Math.max(0.01, blackAt), 0, 1);
}

// The oil's colour as it ages: new honey gold, then brown, then black.
const OIL_TINTS = [[0.78, 0.55, 0.16], [0.36, 0.22, 0.07], [0.07, 0.055, 0.04]];

/** The oil film's colour for its age, as [r, g, b] from 0 to 1. */
export function oilTint(age) {
  const t = clamp(age, 0, 1) * (OIL_TINTS.length - 1);
  const i = Math.min(OIL_TINTS.length - 2, Math.floor(t));
  const f = t - i;
  return OIL_TINTS[i].map((v, k) => v + (OIL_TINTS[i + 1][k] - v) * f);
}

/** How far up the stick the wet line comes, in metres from its end: the fuel's depth in a tank `depth` deep. */
export function tankWetLine(share, P = DEFAULT_DIP_PARAMS) {
  return clamp(share, 0, 1) * P.tankDepth;
}

/** How far below the filler neck the fuel's surface lies, in metres, looking in. */
export function fuelBelowNeck(share, P = DEFAULT_DIP_PARAMS) {
  return P.neckDepth + (1 - clamp(share, 0, 1)) * P.tankDepth;
}

/** How far the fuel slops either way, in radians, `t` seconds after the cap came off: a rock as the cap turns, dying away, and a ripple. */
export function slosh(t, P = DEFAULT_DIP_PARAMS) {
  return P.slosh * (Math.exp(-t / 1.5) * Math.sin(t * 7) + 0.15 * Math.sin(t * 2.3));
}

/** What Y says it does at each step of the dipstick check, in the prompt at the vehicle ('none': no check going). */
export const OIL_KEY = { none: 'Dipstick', pulled: 'Wipe the dipstick on the rag', wiped: 'Push it home and pull it again', dipping: 'Push it home and pull it again', read: 'Put the dipstick back' };

/** What U says it does at each step of the tank check. */
export const TANK_KEY = { none: 'Take the cap off and look in the tank', open: 'Dip a stick in the tank', stick: 'Put the cap back on' };

/** Whether a torch is wanted: it comes on once it is dark enough that you couldn't see into the tank or the film on the stick. */
export const torchOn = (darkness, P = DEFAULT_DIP_PARAMS) => darkness >= P.torchFrom;

/**
 * The dipstick check, a press of Y at each step: 'pulled' (smeared all the way up from the splash), 'wiped' (clean, the rag beside it),
 * 'dipping' (pushed home and pulled again, out of view for `dipSeconds`), 'read' (the film against the marks), then 'done' (back in).
 * `level` and `noise` (-1..1) are read as it is first pulled, and the second pull shows that level to within readNoise.
 */
export class OilCheck {
  constructor({ level, wear = 0, noise = 0 }, P = DEFAULT_SUMP_PARAMS, D = DEFAULT_DIP_PARAMS) {
    this.P = P;
    this.D = D;
    this.level = level;
    this.age = oilAge(wear, D.oilBlackAt);
    this.noise = noise;
    this.step = 'pulled';
    this.t = 0; // seconds in this step
  }

  /** Y: on to the next step. Returns the step it is now on. */
  press() {
    const next = { pulled: 'wiped', wiped: 'dipping', dipping: 'dipping', read: 'done', done: 'done' }[this.step];
    if (next !== this.step) {
      this.step = next;
      this.t = 0;
    }
    return this.step;
  }

  update(dt) {
    this.t += dt;
    if (this.step === 'dipping' && this.t >= this.D.dipSeconds) {
      this.step = 'read';
      this.t = 0;
    }
  }

  /** How far up the blade the film comes at this step, in metres from the tip (the smear on the first pull, none once wiped). */
  get film() {
    if (this.step === 'pulled') return SMEAR;
    if (this.step === 'read') return filmLength(this.level + this.noise * this.P.readNoise, this.P);
    return 0;
  }

  /** How far the stick is out of the tube, 0 in to 1 held up: it slides down out of view and back up while it is dipped. */
  get out() {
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
  constructor({ share, noise = 0, diesel = false }, D = DEFAULT_DIP_PARAMS) {
    this.D = D;
    this.share = clamp(share + noise * D.readNoise, 0, 1);
    this.diesel = diesel;
    this.step = 'open';
    this.t = 0;
  }

  press() {
    const next = { open: 'stick', stick: 'done', done: 'done' }[this.step];
    if (next !== this.step) {
      this.step = next;
      this.t = 0;
    }
    return this.step;
  }

  update(dt) {
    this.t += dt;
  }

  /** How far up the stick it is wet, in metres from its end (none until it has been dipped). */
  get wet() {
    return this.step === 'stick' ? tankWetLine(this.share, this.D) : 0;
  }

  /** How far below the neck the fuel lies, and how far it is slopping, while you look in. */
  get surface() {
    return { below: fuelBelowNeck(this.share, this.D), tilt: slosh(this.t, this.D), dry: this.share < 0.02 };
  }
}

/**
 * What Jess makes of a tank by rocking the quad and listening to it slosh: only 'low' (next to nothing, or nothing) or 'plenty'. She can't
 * tell a quarter from a half by ear.
 */
export function jessHears(share, D = DEFAULT_DIP_PARAMS) {
  return share < D.jessLowBelow ? 'low' : 'plenty';
}
