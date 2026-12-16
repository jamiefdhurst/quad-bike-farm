// Gamepad rumble, pure (no DOM): the seat's vibration (vibration/vibrationModel.js) turned into the pad's two motors. The big, low one
// carries what the whole machine feels (the engine's beat, the ground's jolts); the small, high one carries the buzz in the bars.
// `Rumble.update` takes one frame's vibration and says what the motors should do, or null when they should be still.

export const DEFAULT_RUMBLE_PARAMS = {
  enabled: 1, // 1 for rumble, 0 for none (some players find it tiring, and it is a drain on a wireless pad)
  strength: 1, // overall scale on both motors
  engineGain: 0.7, // low motor from the engine's beat: the smoothed shake level (about 0.5 at idle) times this
  groundGain: 0.5, // low motor kick for a ground jolt (one of a normal size is about 1)
  jolt: 0.18, // seconds a ground jolt's kick takes to die away
  barsGain: 1.5, // high motor from the bars' buzz: how fast they move (about 0.13 m/s at idle, 0.5 at the hardest) times this
  barsSmooth: 14, // how quickly the buzz follows the bars (per second); higher is twitchier
  pillionFeels: 0.6, // the share of the low motor you feel on the back, or any seat that isn't the rider's (no bars to hold)
  interval: 0.06, // seconds between updates sent to the pad; each replaces the last, and the browser stops one that is not renewed
};

export const RUMBLE_RANGES = {
  enabled: [0, 1, 1],
  strength: [0, 1.5, 0.05],
  engineGain: [0, 1.5, 0.05],
  groundGain: [0, 1.5, 0.05],
  jolt: [0.05, 0.6, 0.01],
  barsGain: [0, 4, 0.1],
  barsSmooth: [2, 40, 1],
  pillionFeels: [0, 1, 0.05],
  interval: [0.03, 0.2, 0.01],
};

export type RumbleParams = typeof DEFAULT_RUMBLE_PARAMS;

/** What the motors should do: each 0..1, for `duration` ms (0 lets go). */
export interface RumbleEffect {
  low: number;
  high: number;
  duration: number;
}

/** What of the ridden vehicle's VibrationModel the rumble reads. */
export interface RumbleVibration {
  intensity?: number;
  jolts?: number[];
  bars?: { x: number; y: number };
}

/** What of a browser Gamepad the rumble plays on. */
interface RumblePad {
  connected: boolean;
  vibrationActuator?: {
    playEffect?: (type: 'dual-rumble', params: { startDelay: number; duration: number; strongMagnitude: number; weakMagnitude: number }) => unknown;
    reset?: () => unknown;
  } | null;
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

export class Rumble {
  declare params: RumbleParams;
  declare low: number;
  declare high: number;
  declare kick: number;
  declare buzz: number;
  declare last: { x: number; y: number } | null;
  declare since: number;

  constructor(params: RumbleParams = { ...DEFAULT_RUMBLE_PARAMS }) {
    this.params = params;
    this.low = 0; // what the big motor is at now (0..1)
    this.high = 0;
    this.kick = 0; // the ground jolts' share of the low motor, dying away
    this.buzz = 0; // the bars' share of the high motor, smoothed
    this.last = null; // the bars last frame, to find how fast they move
    this.since = 0;
  }

  /** Lets go of everything (off the vehicle, paused, no pad). */
  reset(): void {
    this.low = this.high = this.kick = this.buzz = this.since = 0;
    this.last = null;
  }

  /**
   * @param dt
   * @param vib  The ridden vehicle's VibrationModel (intensity, jolts, bars), or null when not riding.
   * @param opts  { rider }: true when in the rider's seat, where the bars are in your hands.
   * @returns  What to send to the pad now, or null if not yet time (or nothing to do).
   */
  update(dt: number, vib: RumbleVibration | null | undefined, { rider = true }: { rider?: boolean } = {}): RumbleEffect | null {
    const p = this.params;
    if (!vib || !p.enabled || p.strength <= 0) {
      const was = this.low > 0 || this.high > 0;
      this.reset();
      return was ? { low: 0, high: 0, duration: 0 } : null;
    }
    let jolts = 0;
    for (const k of vib.jolts ?? []) jolts += Math.max(0, k);
    this.kick = Math.max(this.kick * Math.exp(-dt / Math.max(0.01, p.jolt)), clamp01(jolts * p.groundGain));

    const b = vib.bars ?? { x: 0, y: 0 };
    if (this.last && dt > 0) {
      const speed = Math.hypot(b.x - this.last.x, b.y - this.last.y) / dt;
      this.buzz += (clamp01(speed * p.barsGain) - this.buzz) * Math.min(1, p.barsSmooth * dt);
    }
    this.last = { x: b.x, y: b.y };

    const share = rider ? 1 : p.pillionFeels;
    this.low = clamp01((clamp01((vib.intensity ?? 0) * p.engineGain) + this.kick) * p.strength * share);
    this.high = rider ? clamp01(this.buzz * p.strength) : 0;

    this.since += dt;
    if (this.since < p.interval) return null;
    this.since = 0;
    // Overlap the next update a little so there is no gap between them.
    return { low: this.low, high: this.high, duration: Math.round(p.interval * 1500) };
  }
}

/** Plays an effect on the first connected pad that can rumble, if any. Returns whether it did. */
export function playRumble(effect: RumbleEffect, list: Iterable<RumblePad | null> | null | undefined): boolean {
  const pad = [...(list ?? [])].find((g) => g && g.connected && g.vibrationActuator?.playEffect);
  const act = pad?.vibrationActuator;
  if (!act?.playEffect) return false;
  if (!effect.duration) {
    act.reset?.();
    return true;
  }
  // 'dual-rumble': the strong magnitude drives the big, low motor; the weak one the small, high one.
  act.playEffect('dual-rumble', { startDelay: 0, duration: effect.duration, strongMagnitude: effect.low, weakMagnitude: effect.high });
  return true;
}
