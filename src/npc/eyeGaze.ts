// Where her eyes look (#179). Attention (attention.js) picks what she looks at and her head turns to it at its own pace (lookSweep and
// lookSpeed in companionParams.js). Her eyes go first: each frame they are aimed at the pick from where her head points now, and get
// there in a flick (a saccade) while her head is still turning. As the head catches up, what is left for the eyes to make up shrinks,
// so they come back to the middle on their own. Past what her head turns (its limits), they keep looking out of the corners.
// Pure: no Three.js. companion.js aims them from her Head bone, eyes.js slides the irises.

export const DEFAULT_EYE_GAZE_PARAMS = {
  gazeSeconds: 0.05, // seconds her eyes take to get most of the way to something new: well before her head
  gazeYaw: 0.5, // radians: the furthest her eyes look to the side of where her head faces
  gazePitch: 0.3, // and up or down
  gazeShift: 0.42, // how far the iris slides at the furthest, as a share of the white's half-width (and half-height)
};

export const EYE_GAZE_PARAM_RANGES = {
  gazeSeconds: [0.01, 0.5, 0.01],
  gazeYaw: [0, 1, 0.01],
  gazePitch: [0, 0.8, 0.01],
  gazeShift: [0, 0.8, 0.01],
};

/** The live tuning both girls' eyes share ("Eyes", registered by mindsHost.js), as each EyeGaze takes by default. */
export const GAZE_PARAMS = { ...DEFAULT_EYE_GAZE_PARAMS };

/** Holds for her eyes from the debug panel and the console: radians sideways (+ her left) and up. */
export const GAZE_HOLDS: Record<string, Gaze | null | undefined> = { auto: null, ahead: { yaw: 0, pitch: 0 }, left: { yaw: 1, pitch: 0 }, right: { yaw: -1, pitch: 0 }, up: { yaw: 0, pitch: 1 }, down: { yaw: 0, pitch: -1 } };

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Where her eyes point, in radians: sideways (+ her left) and up. */
export interface Gaze { yaw: number, pitch: number }

type GazeParams = typeof DEFAULT_EYE_GAZE_PARAMS;

/**
 * The aim for her eyes at something `dx`, `dy`, `dz` from them in her head's own space (+z out of her face, +y up, +x her left):
 * { yaw, pitch } in radians, before any limit.
 */
export function aimFrom(dx: number, dy: number, dz: number): Gaze {
  return { yaw: Math.atan2(dx, dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)) };
}

/** Where the iris sits for a gaze: { u, v }, each -1..1 times `gazeShift`, as a share of the white's half-width and half-height. */
export function irisOffset(gaze: Gaze, p: GazeParams = GAZE_PARAMS): { u: number, v: number } {
  const u = p.gazeYaw > 0 ? clamp(gaze.yaw / p.gazeYaw, -1, 1) : 0;
  const v = p.gazePitch > 0 ? clamp(gaze.pitch / p.gazePitch, -1, 1) : 0;
  return { u: u * p.gazeShift, v: v * p.gazeShift };
}

/** Her eyes' direction in words, for the debug panel and the console. */
export function describeGaze(gaze: Gaze, p: GazeParams = GAZE_PARAMS): string {
  const { u, v } = irisOffset(gaze, { ...p, gazeShift: 1 });
  const side = Math.abs(u) < 0.1 ? '' : `${Math.round(Math.abs(u) * 100)}% to her ${u > 0 ? 'left' : 'right'}`;
  const tip = Math.abs(v) < 0.1 ? '' : `${Math.round(Math.abs(v) * 100)}% ${v > 0 ? 'up' : 'down'}`;
  return [side, tip].filter(Boolean).join(', ') || 'ahead';
}

export class EyeGaze {
  declare p: GazeParams;
  declare yaw: number;
  declare pitch: number;
  declare held: string;

  constructor(params = GAZE_PARAMS) {
    this.p = params;
    this.yaw = 0;
    this.pitch = 0;
    this.held = 'auto'; // a GAZE_HOLDS key, to look at from the debug panel or the console; auto lets attention aim them
  }

  /** One step: `aim` is { yaw, pitch } from her head to what she looks at, or null (nothing picked, or asleep) for the middle. */
  update(dt: number, aim: Gaze | null | undefined): this {
    const p = this.p;
    const hold = GAZE_HOLDS[this.held];
    const to = hold ? { yaw: hold.yaw * p.gazeYaw, pitch: hold.pitch * p.gazePitch } : aim ?? { yaw: 0, pitch: 0 };
    // Most of the way (95%) in gazeSeconds.
    const k = 1 - Math.exp((-3 * dt) / Math.max(0.005, p.gazeSeconds));
    this.yaw += (clamp(to.yaw, -p.gazeYaw, p.gazeYaw) - this.yaw) * k;
    this.pitch += (clamp(to.pitch, -p.gazePitch, p.gazePitch) - this.pitch) * k;
    return this;
  }
}
