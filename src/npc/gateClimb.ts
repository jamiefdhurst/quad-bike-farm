// Over a shut gate on foot (#191, was TODO 300). A girl walking somewhere whose way goes through a field gate that is shut climbs it rather
// than opening it, and leaves it shut: hands on the top bar, a foot on a bar, up, a leg over, sat astride the top a moment, the other leg
// over and down. Jess, now and then, vaults it instead: two hands on the top bar and her legs swung over together. Pure (no Three.js): which
// gate is ahead of her, which way she goes over, and the two moves as keys in poseMoves.js's shape. companionClimbing.js runs them.
//
// Which gates: those that swing (gates.js marks their gap `climb`). A shut gap that isn't a gate she can climb (the river's hurdles, the
// pit's chained lane gate) stays no way through. The way there goes over a shut gate only on foot (fieldMap.js `route`, `climb`), at a
// cost of `climbCost` metres, so an open gateway nearly as short is still the one she takes.

import type { Move } from './poseMoves.ts';

export const DEFAULT_CLIMB_PARAMS = {
  climbCost: 8, // m added to her way on foot for each shut gate on it, so an open gateway nearly as short is still taken
  reach: 0.75, // m from the gate's line at which she sets about going over
  railHeight: 1.12, // m: a five-bar gate's top bar, where her hands go
  climbSeconds: 3.4, // seconds for a climb, up, over and down
  vaultSeconds: 1.5, // seconds for a vault
  climbStand: 0.42, // m from the gate's line where her feet are at the start and the end of a climb
  vaultStand: 0.75, // m from the line at the start and the end of a vault (she lands further out)
  climbSeat: 0.08, // m her hips sit above the top bar, astride it
  vaultClear: 0.25, // m her hips go above the top bar at the top of a vault, pitched over her hands with her legs out to the side
};

export const CLIMB_PARAM_RANGES = {
  climbCost: [0, 40, 1],
  reach: [0.3, 1.5, 0.05],
  railHeight: [0.8, 1.5, 0.01],
  climbSeconds: [1.5, 6, 0.1],
  vaultSeconds: [0.8, 3, 0.1],
  climbStand: [0.25, 0.8, 0.01],
  vaultStand: [0.4, 1.2, 0.01],
  climbSeat: [-0.1, 0.3, 0.01],
  vaultClear: [0, 0.7, 0.01],
};

type ClimbParams = typeof DEFAULT_CLIMB_PARAMS;

interface Flat { x: number, z: number }

/** A gateway's gap as the climb reads it: whether it is shut, whether it is a gate she can climb, and half its width. */
export interface ClimbGap { shut?: boolean, climb?: boolean, half?: number }

/** A gateway (fields.js): its two posts and its gap. */
export interface ClimbGateway<G extends ClimbGap = ClimbGap> { pa: Flat, pb: Flat, gap?: G | null }

/** The gate ahead of her (gateAhead). */
export interface GateAhead<G extends ClimbGap = ClimbGap> { cross: Flat, dir: Flat, gap: G, ahead: number }

/** A go over a gate (climbPlan). */
export interface ClimbPlan<G extends ClimbGap = ClimbGap> {
  style: string;
  side: number;
  seconds: number;
  start: Flat;
  end: Flat;
  cross: Flat;
  gap: G;
  heading: number;
  top: number;
}

/**
 * The shut gate she is about to go over, or null: one of `gateways` (fields.js: { pa, pb, gap }) whose gap is a shut gate she can climb,
 * whose line she is within `reach` m of (the param, unless given), within its width, walking towards it (`heading`, radians, 0 along +z).
 * Only when `to` (where she is heading next), if given, is on the far side of it.
 * @returns where she crosses its line, the way across (a unit
 *   vector), and how far along her heading the line is
 */
export function gateAhead<G extends ClimbGap>(gateways: Iterable<ClimbGateway<G>> | null | undefined, pos: Flat, heading: number, p: Pick<ClimbParams, 'reach'> = DEFAULT_CLIMB_PARAMS, reach: number = p.reach, to: Flat | null = null): GateAhead<G> | null {
  const hx = Math.sin(heading);
  const hz = Math.cos(heading);
  for (const g of gateways ?? []) {
    const gap = g.gap;
    if (!gap?.shut || !gap.climb) continue;
    const mx = (g.pa.x + g.pb.x) / 2;
    const mz = (g.pa.z + g.pb.z) / 2;
    let nx = g.pb.x - g.pa.x;
    let nz = g.pb.z - g.pa.z;
    const len = Math.hypot(nx, nz) || 1;
    nx /= len;
    nz /= len;
    const along = (pos.x - mx) * nx + (pos.z - mz) * nz; // across the gate: negative on pa's side
    if (Math.abs(along) > reach) continue;
    const side = along < 0 ? 1 : -1; // the way over is towards the other side
    if (to && ((to.x - mx) * nx + (to.z - mz) * nz) * side <= 0) continue; // where she's going is this side of it: no reason to go over
    const dx = nx * side;
    const dz = nz * side;
    if (hx * dx + hz * dz < 0.3) continue; // not walking at it
    const lx = -nz;
    const lz = nx;
    const lateral = (pos.x - mx) * lx + (pos.z - mz) * lz; // along the gate's line from its middle
    if (Math.abs(lateral) > (gap.half ?? 2)) continue; // beside the gate, not at it
    const room = Math.max(0.2, (gap.half ?? 2) - 0.45); // clear of the posts
    const at = Math.max(-room, Math.min(room, lateral));
    const facing = hx * dx + hz * dz;
    return { cross: { x: mx + lx * at, z: mz + lz * at }, dir: { x: dx, z: dz }, gap, ahead: Math.abs(along) / facing };
  }
  return null;
}

/**
 * The nearest gate she could climb, from `gateways` (fields.js), and a spot `beyond` m past it on the side away from `from`, to send her to
 * so her way goes over it (the debug panel's and the console's "climb the gate"). Null on a farm with none.
 */
export function overGate<G extends ClimbGap>(gateways: Iterable<ClimbGateway<G>> | null | undefined, from: Flat, beyond = 3): { d: number, gap: G, to: Flat, facing: number } | null {
  let best: { d: number, gap: G, to: Flat, facing: number } | null = null;
  for (const g of gateways ?? []) {
    const gap = g.gap;
    if (!gap?.climb) continue;
    const da = Math.hypot(g.pa.x - from.x, g.pa.z - from.z);
    const db = Math.hypot(g.pb.x - from.x, g.pb.z - from.z);
    const d = Math.min(da, db);
    if (best && d >= best.d) continue;
    const [near, far] = da < db ? [g.pa, g.pb] : [g.pb, g.pa];
    const len = Math.hypot(far.x - near.x, far.z - near.z) || 1;
    const to = { x: far.x + ((far.x - near.x) / len) * beyond, z: far.z + ((far.z - near.z) / len) * beyond };
    best = { d, gap, to, facing: Math.atan2(far.x - near.x, far.z - near.z) };
  }
  return best;
}

/** Climb or vault: a vault `vaultChance` of the time (her param: Jess's, now and then; Amy's is 0). */
export function climbStyle(vaultChance: number, random: () => number = Math.random): 'vault' | 'climb' {
  return vaultChance > 0 && random() < vaultChance ? 'vault' : 'climb';
}

/**
 * Where a go over a gate starts and ends, and how long it takes. `ahead` from gateAhead; `side` +1 the right leg goes over first (the keys
 * are written for that), -1 the left.
 */
export function climbPlan<G extends ClimbGap>(ahead: Pick<GateAhead<G>, 'cross' | 'dir' | 'gap'>, style: string, side = 1, p: ClimbParams = DEFAULT_CLIMB_PARAMS): ClimbPlan<G> {
  const stand = style === 'vault' ? p.vaultStand : p.climbStand;
  const { cross, dir } = ahead;
  return {
    style,
    side,
    seconds: style === 'vault' ? p.vaultSeconds : p.climbSeconds,
    start: { x: cross.x - dir.x * stand, z: cross.z - dir.z * stand },
    end: { x: cross.x + dir.x * stand, z: cross.z + dir.z * stand },
    cross,
    gap: ahead.gap,
    heading: Math.atan2(dir.x, dir.z),
    top: p.railHeight + (style === 'vault' ? p.vaultClear : p.climbSeat), // her hips' height over the ground at the top
  };
}

// Hands on the top bar, in the bar's own frame (x along it to her left as she faces over, y up, z the way over). Her root sits at the
// bar's middle as she crosses, so `x` either way is a hand each side of her. Sat on the bar she can reach only just beside her (her
// arms are short of 0.24 m along it from her hips): in front of her astride it, either side of her sat facing over.
const HAND = (x: number, z: number, left: boolean, w = 1) => ({ frame: 'seat', at: [x, 0.02, z], pole: [x, -0.4, left ? -0.6 : 0.6], w, fingers: [0, 0, 1], palm: [0, -1, 0] });
const BAR = (x: number, w = 1) => ({ frame: 'seat', at: [x, 0.02, -0.02], pole: [x * 3, -0.4, -0.6], w, fingers: [0, 0, 1], palm: [0, -1, 0] });
const BOTH = (w = 1, x = 0.24) => ({ left: BAR(x, w), right: BAR(-x, w) });
const FRONT = (w = 1) => ({ left: HAND(0.22, -0.03, true, w), right: HAND(0.12, 0.03, false, w) }); // astride, facing along the bar (+x)
const BESIDE = (w = 1) => ({ left: HAND(0.17, -0.06, true, w), right: HAND(-0.17, -0.06, false, w) }); // sat on it facing over

/**
 * The two ways over, in poseMoves.js's shape. Besides its pose each key says:
 *   over  0..1 from where she stood to where she ends, on the far side
 *   lift  0..1 from her hips stood on the ground to their height at the top (the plan's `top`); below 0 she crouches
 *   sit   0..1 from the standing clip to the sitting one
 *   turn  0..1 of a quarter turn towards her leading side (sat astride the bar she faces along it)
 *   spread 0..1 of her legs' spread astride it
 * Her hips never go higher than the top: a leg comes over the bar by her drawing it up, not by her being lifted clear (#191's recheck).
 */
export const GATE_MOVES: Record<string, Move> = {
  climb: {
    keys: [
      { t: 0 },
      // Up to the bar, both hands on it, leaning in.
      { t: 0.12, over: 0.04, pose: { bones: { Spine: [0.18, 0, 0], Spine1: [0.1, 0, 0] }, hands: BOTH(0.9) } },
      // The left foot up on the second bar, knee bent, weight coming onto it.
      {
        t: 0.3, over: 0.14, lift: 0.3,
        pose: { bones: { Spine: [0.3, 0, 0], Spine1: [0.15, 0, 0], LeftUpLeg: [-1.2, 0, 0], LeftLeg: [1.5, 0, 0] }, hands: BOTH() },
      },
      // Stood up on it, the right leg swung up and out over the top bar.
      {
        t: 0.5, over: 0.4, lift: 0.85, sit: 0.25, turn: 0.45, spread: 0.4,
        pose: {
          bones: { Spine: [0.25, 0, -0.1], Spine1: [0.12, 0, 0], RightUpLeg: [-1.0, 0, -0.9], RightLeg: [1.1, 0, 0], LeftUpLeg: [-0.5, 0, 0], LeftLeg: [0.9, 0, 0] },
          hands: BOTH(),
        },
      },
      // Sat astride the top bar, a leg each side, leaning on her hands on it in front of her.
      { t: 0.62, over: 0.5, lift: 1, sit: 0.75, turn: 1, spread: 1, pose: { bones: { Spine: [0.3, 0, 0], Spine1: [0.1, 0, 0] }, hands: FRONT() } },
      // Still sat on it, the left knee drawn up to her chest and brought in over the bar.
      { t: 0.72, over: 0.5, lift: 1, sit: 0.75, turn: 1, spread: 0.6, pose: { bones: { Spine: [0.15, 0, 0], LeftUpLeg: [-2.0, 0, -0.3], LeftLeg: [2.3, 0, 0] }, hands: FRONT() } },
      // Swivelling round on her seat to face the way over, the knee still up, until the foot is over the bar.
      {
        t: 0.8, over: 0.5, lift: 1, sit: 0.75, turn: 0.45, spread: 0.3,
        pose: { bones: { Spine: [0.05, 0, 0], LeftUpLeg: [-1.8, 0, -0.7], LeftLeg: [2.2, 0, 0], RightUpLeg: [-0.3, 0, 0], RightLeg: [0.6, 0, 0] }, hands: BESIDE() },
      },
      {
        t: 0.84, over: 0.5, lift: 1, sit: 0.75, turn: 0.12, spread: 0.1,
        pose: { bones: { Spine: [0.05, 0, 0], LeftUpLeg: [-1.7, 0, -0.9], LeftLeg: [2.1, 0, 0], RightUpLeg: [-0.4, 0, 0], RightLeg: [0.7, 0, 0] }, hands: BESIDE() },
      },
      // Sat on the bar facing over, both legs down the far side, hands either side of her.
      {
        t: 0.89, over: 0.52, lift: 1, sit: 0.75,
        pose: { bones: { Spine: [0.1, 0, 0], LeftUpLeg: [-0.4, 0, 0], LeftLeg: [0.7, 0, 0], RightUpLeg: [-0.4, 0, 0], RightLeg: [0.7, 0, 0] }, hands: BESIDE() },
      },
      // Down off it: a foot on a bar, the other reaching for the ground, her hands last off the bar.
      {
        t: 0.95, over: 0.86, lift: 0.25, sit: 0.05,
        pose: { bones: { Spine: [0.1, 0, 0], RightUpLeg: [-0.9, 0, 0], RightLeg: [1.2, 0, 0], LeftLeg: [0.1, 0, 0] }, hands: BOTH(0.3) },
      },
      { t: 1, over: 1 },
    ],
  },
  vault: {
    keys: [
      { t: 0 },
      // Two quick steps in, hands onto the bar, down into a crouch to spring (a lift below 0), far enough back that her knees stay this side of the bars.
      {
        t: 0.28, over: 0.2, lift: -0.3,
        pose: { bones: { Spine: [0.35, 0, 0], Spine1: [0.15, 0, 0], LeftLeg: [0.5, 0, 0], RightLeg: [0.5, 0, 0], LeftUpLeg: [-0.3, 0, 0], RightUpLeg: [-0.3, 0, 0] }, hands: BOTH(1, 0.2) },
      },
      // Up on her arms, pitched forward over her hands, knees tucked, still her side of the bar until her feet are up.
      {
        t: 0.44, over: 0.12, lift: 1, turn: 0.15,
        pose: { bones: { Spine: [0.95, 0, 0.2], Spine1: [0.4, 0, 0.1], LeftUpLeg: [-1.7, 0, 0.5], RightUpLeg: [-1.7, 0, 0.3], LeftLeg: [2.1, 0, 0], RightLeg: [2.1, 0, 0] }, hands: BOTH(1, 0.2) },
      },
      // The legs swinging up as they start forward, so they're above the bar before they reach it.
      {
        t: 0.49, over: 0.28, lift: 1, turn: 0.22,
        pose: { bones: { Spine: [0.95, 0, 0.25], Spine1: [0.4, 0, 0.1], LeftUpLeg: [-2.0, 0, 0.55], RightUpLeg: [-2.0, 0, 0.3], LeftLeg: [1.3, 0, 0], RightLeg: [1.3, 0, 0] }, hands: BOTH(1, 0.2) },
      },
      // Her weight on her arms, hips just over the bar, both legs swung out together forward and to her left, over it.
      {
        t: 0.55, over: 0.4, lift: 1, turn: 0.3,
        pose: { bones: { Spine: [0.95, 0, 0.3], Spine1: [0.4, 0, 0.1], LeftUpLeg: [-2.0, 0, 0.6], RightUpLeg: [-2.0, 0, 0.3], LeftLeg: [0.2, 0, 0], RightLeg: [0.2, 0, 0] }, hands: BOTH(1, 0.2) },
      },
      // Across, legs still out, then swinging down the far side, her hands still on the bar.
      {
        t: 0.62, over: 0.55, lift: 0.95, turn: 0.35,
        pose: { bones: { Spine: [0.95, 0, 0.25], Spine1: [0.4, 0, 0.1], LeftUpLeg: [-1.8, 0, 0.5], RightUpLeg: [-1.8, 0, 0.3], LeftLeg: [0.25, 0, 0], RightLeg: [0.25, 0, 0] }, hands: BOTH(1, 0.2) },
      },
      {
        t: 0.7, over: 0.7, lift: 0.6, turn: 0.3,
        pose: { bones: { Spine: [0.35, 0, 0.15], Spine1: [0.1, 0, 0.05], LeftUpLeg: [-0.5, 0, 0.3], RightUpLeg: [-0.5, 0, 0.2], LeftLeg: [0.4, 0, 0], RightLeg: [0.4, 0, 0] }, hands: BOTH(0.8, 0.2) },
      },
      // Letting go and dropping, then landed on both feet, knees giving.
      {
        t: 0.78, over: 0.85, lift: 0.25, turn: 0.15,
        pose: { bones: { Spine: [0.2, 0, 0.05], LeftUpLeg: [-0.3, 0, 0], RightUpLeg: [-0.3, 0, 0], LeftLeg: [0.4, 0, 0], RightLeg: [0.4, 0, 0] }, hands: BOTH(0.4, 0.2) },
      },
      { t: 0.9, over: 0.96, lift: -0.3, pose: { bones: { Spine: [0.2, 0, 0], LeftLeg: [0.5, 0, 0], RightLeg: [0.5, 0, 0], LeftUpLeg: [-0.3, 0, 0], RightUpLeg: [-0.3, 0, 0] } } },
      { t: 1, over: 1 },
    ],
  },
};

/** A go over the gate under way: its plan and its clock. `frame(sample)` is poseMoves.js's sampleMove on the plan's keys. */
export class GateClimb {
  declare plan: ClimbPlan;
  declare t: number;

  constructor(plan: ClimbPlan) {
    this.plan = plan;
    this.t = 0;
  }

  /** 0..1 through it. */
  get k(): number {
    return Math.min(1, this.t / this.plan.seconds);
  }

  /** Steps the clock; returns true once she's down on the far side. */
  update(dt: number): boolean {
    this.t += dt;
    return this.t >= this.plan.seconds;
  }

  /**
   * Where she is on it from a sampled key `f` ({ over, lift, turn }): her hips' ground point (x, z), how far up from stood to the top
   * (0..1), and which way she faces.
   */
  place(f: { over: number, lift: number, turn: number }): { x: number, z: number, lift: number, heading: number } {
    const { start, end, heading, side } = this.plan;
    return {
      x: start.x + (end.x - start.x) * f.over,
      z: start.z + (end.z - start.z) * f.over,
      lift: f.lift,
      heading: heading + side * f.turn * (Math.PI / 2),
    };
  }
}
