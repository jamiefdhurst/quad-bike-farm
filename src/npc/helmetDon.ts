// A girl putting her helmet on (#196, was TODO 305): both hands lift it up from in front of her and over her head and down onto it, then
// do the chin strap up, then pull the goggles down over her eyes (Amy) or push them into place up on the shell (Jess, who wears them up).
// Pure: where the helmet is, where her hands are and how far down the goggles are, at `t` seconds in. companionDonning.js poses her
// arms from it and npc/helmetView.ts moves the helmet and its goggles.

/** The steps, in order. */
export const DON_STEPS = ['lift', 'strap', 'goggles'];

/** What the debug panel and the console say she is doing. */
export const DON_LABELS: Record<string, string | undefined> = { lift: 'lifting it over her head', strap: 'doing the strap up', goggles: 'seeing to her goggles' };

interface Point { x: number, y: number, z: number }

/** Where the helmet is, from where it sits worn: up and forward in metres, and its tilt. */
export interface HelmetAt { y: number, z: number, tilt: number }

/** The pose `t` seconds into putting it on (donPose). */
export interface DonPose { step: string | null, done: boolean, k: number, helmet: HelmetAt, hand: Point, goggles: number }

/** The headgear params the putting on reads: seconds for each step. */
export interface DonParams { donLift: number, donStrap: number, donGoggles: number }

const smooth = (u: number) => {
  const x = Math.min(1, Math.max(0, u));
  return x * x * (3 - 2 * x);
};
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
const mix = (a: Point, b: Point, u: number): Point => ({ x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u), z: lerp(a.z, b.z, u) });

// The helmet's rim, in metres from where it sits when worn, in her own frame (y up, z forward): held in front of her chest, up over her
// head, then down onto it.
const HELMET_LOW = { y: -0.36, z: 0.42, tilt: 0.5 }; // in front of her chest, the opening turned towards her
const HELMET_HIGH = { y: 0.2, z: 0.05, tilt: -0.15 }; // up over her head, about to come down
// With somebody close in front of her: over the back of her head already, tipped back, and brought on from there.
const CLOSE_LOW = { y: 0.12, z: -0.2, tilt: -0.5 };
const CLOSE_HIGH = { y: 0.18, z: -0.1, tilt: -0.3 };

// Her left wrist, in metres from the middle of the helmet's rim in her own frame (x to her left); the right is the mirror. The IK aims the
// wrist, and the fingers reach on past it, up towards what she holds.
const HAND_LIFT = { x: 0.16, y: -0.06, z: 0.0 }; // either side of the shell
const HAND_STRAP = { x: 0.09, y: -0.14, z: 0.07 }; // under her chin, at the buckle
const HAND_GOGGLES_UP = { x: 0.15, y: 0.0, z: 0.08 }; // at the goggles up on the front of the shell
const HAND_GOGGLES_DOWN = { x: 0.15, y: -0.09, z: 0.08 }; // having pulled them down over her eyes
const BLEND = 0.2; // seconds her hands take to move from one step's place to the next

/** Seconds the whole thing takes, from the headgear params (`donLift`, `donStrap`, `donGoggles`). */
export function donLength(p: DonParams): number {
  return p.donLift + p.donStrap + p.donGoggles;
}

/** Where her left hand is at `step`, `u` (0..1) of the way through it. `goggles`: 'down' or 'up', how she wears them. */
function handAt(step: string | undefined, u: number, goggles: string, t: number): Point {
  if (step === 'lift') return HAND_LIFT;
  if (step === 'strap') {
    const h = { ...HAND_STRAP };
    h.y += 0.008 * Math.sin(t * 18); // fiddling with the buckle
    return h;
  }
  if (goggles === 'down') return mix(HAND_GOGGLES_UP, HAND_GOGGLES_DOWN, smooth((u - 0.15) / 0.6));
  const push = Math.sin(Math.min(1, u / 0.7) * Math.PI); // a push up and back into place
  return { x: HAND_GOGGLES_UP.x, y: HAND_GOGGLES_UP.y + 0.02 * push, z: HAND_GOGGLES_UP.z - 0.01 * push };
}

/**
 * The pose `t` seconds into putting it on. `p`: the headgear params. `goggles`: 'down' (she wears them over her eyes) or 'up'.
 * `close`: 1 with somebody sat close in front of her, with no room for a helmet between them, so it starts over her head; 0 with nobody.
 * Returns { step, done, k (how much her arms are posed, 0..1), helmet: { y, z, tilt } (from where it sits worn), hand: {x, y, z} (her
 * left wrist from the rim's middle), goggles (0 up on the shell, 1 down over her eyes) }.
 */
export function donPose(t: number, p: DonParams, goggles = 'down', close = 0): DonPose {
  const between = (a: HelmetAt, b: HelmetAt): HelmetAt => ({ y: lerp(a.y, b.y, close), z: lerp(a.z, b.z, close), tilt: lerp(a.tilt, b.tilt, close) });
  const low = between(HELMET_LOW, CLOSE_LOW);
  const high = between(HELMET_HIGH, CLOSE_HIGH);
  const ends = [p.donLift, p.donLift + p.donStrap, donLength(p)];
  const done = t >= ends[2];
  const i = done ? 2 : ends.findIndex((e) => t < e);
  const step = DON_STEPS[i];
  const start = i === 0 ? 0 : ends[i - 1];
  const u = Math.min(1, (t - start) / Math.max(1e-6, ends[i] - start));
  // The helmet: up from her chest and over her head for the first part of the lift, then down onto it.
  let helmet = { y: 0, z: 0, tilt: 0 };
  if (step === 'lift') {
    const up = 0.45;
    if (u < up) {
      const s = smooth(u / up);
      helmet = { y: lerp(low.y, high.y, s), z: lerp(low.z, high.z, s), tilt: lerp(low.tilt, high.tilt, s) };
    } else {
      const s = smooth((u - up) / (1 - up));
      helmet = { y: lerp(high.y, 0, s), z: lerp(high.z, 0, s), tilt: lerp(high.tilt, 0, s) };
    }
  }
  // Her hands, moving from the last step's place to this one's over the first BLEND seconds of it.
  let hand = handAt(step, u, goggles, t);
  if (i > 0 && t - start < BLEND) hand = mix(handAt(DON_STEPS[i - 1], 1, goggles, start), hand, smooth((t - start) / BLEND));
  // Her arms come up quickly to take it, and go back down at the end; slower from round somebody, as they go out past them on the way.
  const k = done ? 0 : Math.min(smooth(t / lerp(0.15, 0.2, close)), smooth((ends[2] - t) / 0.3));
  const g = goggles === 'down' ? (i < 2 ? 0 : smooth((u - 0.15) / 0.6)) : 0;
  return { step: done ? null : step, done, k, helmet, hand: { ...hand }, goggles: done && goggles === 'down' ? 1 : g };
}
