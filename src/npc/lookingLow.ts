// Getting down to look (#197, was TODO 306): kneeling by a wheel to squeeze the tyre, ducking to look under the engine, crouching at
// the fuel tap's sediment bowl. Which of them the walk-round, the diagnosis and the bench call for, and each one's shape. Pure (no
// Three.js): companionLowLook.js poses her from it, the game says when.

/**
 * Each way of getting down, for the rig (companionLowLook.js):
 *   drop   metres her hips go down
 *   back   metres her hips go back, to keep her weight over her feet
 *   kneel  'Left' or 'Right': that knee goes to the ground with its foot behind her; none and she squats on both feet
 *   lean   radians forward at the waist (Spine), and `chest` more higher up (Spine1)
 *   neck   radians her head goes down, and `cock` over to one side (looking in under something)
 *   reach  whether her near hand goes out to what she's looking at (a tyre to squeeze)
 *   near   metres from it (across the ground) she gets down; further and she steps in toward it, up to half a metre
 *   at     where she looks, in the vehicle's own frame (x out to the side she's on, y up from its ground, z forward)
 */
export interface LowLook { drop: number, back: number, kneel: string | null, lean: number, chest: number, neck: number, cock: number, reach: boolean, near: number, at: number[] }

export const LOW_LOOKS: Record<string, LowLook | undefined> = {
  kneelWheel: { drop: 0.44, back: 0.14, kneel: 'Right', lean: 0.22, chest: 0.08, neck: 0.15, cock: 0, reach: true, near: 0.5, at: [0.5, 0.52, 0.58] },
  duckUnder: { drop: 0.5, back: 0.18, kneel: 'Right', lean: 0.62, chest: 0.22, neck: 0.3, cock: 0.32, reach: false, near: 0.78, at: [0.22, 0.22, 0.12] },
  crouchLow: { drop: 0.46, back: 0.12, kneel: null, lean: 0.38, chest: 0.12, neck: 0.25, cock: 0, reach: true, near: 0.7, at: [0.3, 0.38, 0.2] },
};

export const DEFAULT_LOW_LOOK_PARAMS = {
  lowBlend: 0.6, // seconds to get down, and as long to get up again
  lowWalkRound: 3.2, // seconds Amy is down by the wheel (or under it, or at the bowl) on her walk-round before she gets on
  lowDiagnose: 3.5, // seconds a girl is down by the engine when she says what she thinks is wrong with it
  lowDiagnoseWithin: 2.5, // metres: she gets down by it only this close; further off she says it stood
  lowDepth: 1, // times each pose's drop: how far down she gets
};

export const LOW_LOOK_PARAM_RANGES = {
  lowBlend: [0.1, 2, 0.05],
  lowWalkRound: [0, 10, 0.1],
  lowDiagnose: [0, 10, 0.1],
  lowDiagnoseWithin: [0, 6, 0.1],
  lowDepth: [0, 1.5, 0.05],
};

const TYRE_OUT = 0.1; // metres from a wheel's centre out to its tyre's outer face
const TYRE_FINDINGS = ['walkPuncture', 'walkSoftTyre'];
const UNDER_FINDINGS = ['walkBelt', 'walkCarb'];

/**
 * Where Amy gets down on her walk-round, given what it found (walkRound.js, most important first) and whether the fuel tap's bowl
 * wants draining (`bowl`). A tyre and she kneels at it; the belt or the carb and she ducks to look under; else the bowl and she crouches
 * at it; and with nothing to show for it, she kneels to squeeze a tyre anyway, as she always does. A throttle cable she finds at the
 * bars, stood, so it doesn't count.
 */
export function walkRoundLow(found: string[] = [], { bowl = false } = {}): string {
  const first = found.find((f) => TYRE_FINDINGS.includes(f) || UNDER_FINDINGS.includes(f));
  if (first && TYRE_FINDINGS.includes(first)) return 'kneelWheel';
  if (first) return 'duckUnder';
  return bowl ? 'crouchLow' : 'kneelWheel';
}

/** What a girl listening to a running engine does with what she makes of it (diagnosis.js): down by it for a plug, a mixture or a tired engine, stood for a cold one or one that sounds fine. */
export function diagnosisLow(guess: string | null | undefined): string | null {
  return guess != null && ['fouled', 'rich', 'worn'].includes(guess) ? 'duckUnder' : null;
}

/** Where a girl's jobs at the bench have her (girlBench.js GIRL_JOBS, by step id): a wheel off, under the carb, at the plug; the tank's oil and the bars' cable are done stood. */
const BENCH_LOW: Record<string, Record<string, string | undefined> | undefined> = {
  plug: { lead: 'crouchLow', out: 'crouchLow', look: 'crouchLow', fit: 'crouchLow', tight: 'crouchLow' },
  carb: { bowl: 'duckUnder', jets: 'duckUnder', refit: 'duckUnder', tight: 'duckUnder' },
  tyre: { jack: 'crouchLow', off: 'kneelWheel', patch: 'kneelWheel', on: 'kneelWheel', pump: 'kneelWheel' },
};

/** The low pose for a step of a bench job, or null if it's done stood. */
export function benchLow(kind: string, step: string): string | null {
  return BENCH_LOW[kind]?.[step] ?? null;
}

/** A wheel as the low look finds it: where, whether it's a front one, and whether it's an outrigger (not a real wheel). */
interface LookWheel { x: number, z: number, front?: boolean, outrigger?: boolean }

/**
 * Where she looks for a pose, in the vehicle's own frame, on `side` (+1 its +x side, -1 the other). With its `wheels` ([{ x, z, front }],
 * quad.wheels): the front wheel on her side for a wheel, and halfway between the axles, in from her side, for the engine and the bowl.
 * Without them, the pose's own point.
 */
export function lowTarget(name: string, side = 1, wheels: LookWheel[] | null = null): number[] | null {
  const pose = LOW_LOOKS[name];
  if (!pose) return null;
  const at = pose.at;
  const real = wheels?.filter((w) => !w.outrigger) ?? [];
  if (real.length < 2) return [at[0] * side, at[1], at[2]];
  const front = real.filter((w, i) => w.front ?? i < 2);
  const rear = real.filter((w, i) => !(w.front ?? i < 2));
  if (name === 'kneelWheel') {
    const w = front.find((f) => Math.sign(f.x || 1) === side) ?? front[0] ?? real[0];
    return [w.x + side * TYRE_OUT, at[1], w.z]; // its outer face, where she squeezes it
  }
  const mean = (list: LookWheel[]) => list.reduce((sum, w) => sum + w.z, 0) / Math.max(1, list.length);
  return [at[0] * side, at[1], front.length && rear.length ? (mean(front) + mean(rear)) / 2 : at[2]];
}
