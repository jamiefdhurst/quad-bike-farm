import { flutterAt } from './ponytail.ts';
import { prop } from '../core/saveData.ts';

// Cloth in the wind (#188, was TODO 297). An open plaid's fronts hang free below her bust, so the air past her (ponytail.js's
// airPast: the day's wind less her own velocity) blows them out: each front is a simple bone, swung about a pivot at her side by an
// angle on a damped spring, held out as the air's speed squared, with a flutter that grows with it. Pure: the weights on the cloth
// and the bones on the model are clothWindView.js's.
//
// Her body frame (as figure.js): x to her left, y up, z to her front, in units of her hips to her neck. Air in it is m/s.

export const DEFAULT_CLOTH_WIND_PARAMS = {
  blow: 0.006, // radians a front is held open per (m/s) squared of air past her: about 0.6 riding at 10 m/s, 0.04 on an ordinary day
  most: 1.1, // radians: the furthest a front opens, a little past square to her front
  flutter: 0.022, // radians of flutter per m/s of air: about 0.2 either way at 10 m/s
  stiffness: 70, // the spring a front swings on (cloth is lighter than her ponytail, so quicker)
  damping: 7, // and what settles it
  shut: 0.75, // how much of it a front loses with the air coming at it from its own side (pressed back against her)
};

export const CLOTH_WIND_PARAM_RANGES = {
  blow: [0, 0.03, 0.0005],
  most: [0, 1.6, 0.05],
  flutter: [0, 0.08, 0.002],
  stiffness: [5, 200, 5],
  damping: [0, 30, 0.5],
  shut: [0, 1, 0.05],
};

/** Both fronts at rest, hanging. `t` is the flutter's clock: start the girls at different times so they don't flutter in step. */
export function stillCloth(t = 0): ClothState {
  return { t, fronts: [{ open: 0, vel: 0 }, { open: 0, vel: 0 }] };
}

/** Both fronts on their springs, and the flutter's clock. */
export interface ClothState { t: number, fronts: { open: number, vel: number }[] }

/** Air past her, [x, y, z] in her body frame, m/s. */
type Air = ArrayLike<number>;

/** A point in her body frame. */
interface BodyPoint { x: number, y: number, z: number }

/** Her left front is side 0 (x > 0), her right side 1. */
export const SIDES = [1, -1];

/**
 * How far front `side` (0 left, 1 right) is blown open, in radians, by `air` ([x, y, z] in her body frame, m/s) at time `t`: the speed
 * squared times `blow`, less on the side the air comes from (it presses that front against her), with a flutter, from 0 to `most`.
 */
export function clothTarget(air: Air, side: number, t: number, p: typeof DEFAULT_CLOTH_WIND_PARAMS = DEFAULT_CLOTH_WIND_PARAMS): number {
  const speed = Math.hypot(air[0], air[1], air[2]);
  if (speed < 1e-6) return 0;
  // Air going towards the other side came from this one: x times this side's sign is negative.
  const from = Math.max(0, -SIDES[side] * air[0]) / speed;
  const blown = p.blow * speed * speed * (1 - p.shut * from);
  const wobble = p.flutter * speed * flutterAt(t, side * 2.4 + 0.7);
  return Math.max(0, Math.min(p.most, blown + wobble));
}

/** One step of both fronts towards where the air holds them, on their springs, never shut past hanging or open past `most`. */
export function clothStep(state: ClothState, air: Air, dt: number, p: typeof DEFAULT_CLOTH_WIND_PARAMS = DEFAULT_CLOTH_WIND_PARAMS): ClothState {
  const t = state.t + dt;
  const fronts = state.fronts.map((f, side) => {
    const target = clothTarget(air, side, t, p);
    const vel = f.vel + (p.stiffness * (target - f.open) - p.damping * f.vel) * dt;
    let open = f.open + vel * dt;
    if (open < 0 || open > p.most) return { open: Math.max(0, Math.min(p.most, open)), vel: 0 };
    return { open, vel };
  });
  return { t, fronts };
}

/**
 * How an open angle is laid on a front's bone, from where the air comes: blown from behind she's pushed forward (`yaw`, about her up
 * axis at her side, the free edge coming forward and out); riding into it, it streams out sideways (`roll`, about her front axis at
 * her side, the hem lifting out). Each keeps a fifth of it at least: all sideways, the hem crossed her hands hanging at her sides.
 * Neither ever turns the cloth in towards her. Radians, both positive for opening.
 */
export function flapAngles(open: number, air: Air): { yaw: number, roll: number } {
  const speed = Math.hypot(air[0], air[1], air[2]);
  const into = speed < 1e-6 ? 0.5 : 0.5 - (0.3 * Math.max(-1, Math.min(1, air[2] / speed)));
  return { yaw: open * (1 - into), roll: open * into };
}

const smooth = (a: number, b: number, x: number) => {
  const u = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
};

/** Where the fronts are hinged: below her bust (`top`, body y) they come free, all of it by `full`. */
export const FLAP = { top: 0.55, full: 0.15, frontFrom: 0.9, frontTo: 1.35, pivotY: 0.6, pivotOut: 0.8 };

/**
 * How much a point of the open shirt (`q`, {x, y, z} in her body frame) moves with each front's bone, [left, right]: none above her
 * bust or round her back, rising to all of it at the hem, and on her front only (by the angle round her from straight ahead), so the
 * sides and back stay on her.
 */
export function flapWeights(q: BodyPoint, f: typeof FLAP = FLAP): [number, number] {
  const down = smooth(f.top, f.full, q.y);
  const round = Math.abs(Math.atan2(q.x, q.z)); // 0 straight ahead, pi straight behind
  const front = 1 - smooth(f.frontFrom, f.frontTo, round);
  const w = down * front;
  return q.x >= 0 ? [w, 0] : [0, w];
}

/** Each front's pivot, [left, right] as {x, y, z}: at her side (`pivotOut` of the shirt's half-width at her waist), below her bust. */
export function flapPivots(points: Iterable<BodyPoint>, f: typeof FLAP = FLAP): [BodyPoint, BodyPoint] {
  let half = 0;
  for (const q of points) if (q.y > 0.1 && q.y < 0.45 && Math.abs(q.z) < 0.15) half = Math.max(half, Math.abs(q.x));
  const x = (half || 0.3) * f.pivotOut;
  return [
    { x, y: f.pivotY, z: 0 },
    { x: -x, y: f.pivotY, z: 0 },
  ];
}

/** What the panel and the console show of her shirt in the wind (`view`, clothWindView.js's ClothWind, or nothing). */
export function clothWindText(view: unknown): string {
  const d = prop(view, 'openDeg');
  if (!d) return 'no open shirt on';
  // Number() is the coercion Math.round makes of its argument anyway.
  return `fronts out ${Math.round(Number(prop(d, '0')))}° left, ${Math.round(Number(prop(d, '1')))}° right`;
}
