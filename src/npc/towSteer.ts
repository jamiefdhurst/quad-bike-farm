import { angleDiff, headingTo, steerFor } from './herDriving.ts';

// A girl sat on a dead quad on the end of the tow rope (items/towRope.ts), steering it after the one in front and working the brake. The
// engine's off, so there's no throttle: she aims the bars at the towing quad's hitch and brakes so as not to run into its back. Amy looks
// well ahead; Jess brakes later, and now and then looks away at something. It has the shape of HerDrive (controls, update, stop, done,
// result) so the driving state can run it in place.

export const DEFAULT_TOW_STEER_PARAMS = {
  steerGain: 1.6, // bars per radian of heading error to the hitch
  clearance: 0.4, // metres between the two hitches at which the quads touch
  easeClosing: 0.4, // m/s of closing in on a slack rope that gets a touch of brake
  easeBrake: 0.25, // how much
  holdBrake: 0.5, // brake while the towing quad is stopped and she's close
  holdSpeed: 0.3, // m/s the towing quad is under to count as stopped
  distractFor: 1.6, // seconds she looks away for (no steering, no braking)
  giveUpAfter: 25, // seconds with nobody on the towing quad before she gets off
  bumpClosing: 1.2, // m/s of closing at the moment they touch that counts as running into it
  bumpCooldown: 6, // seconds before she can say it again
};

export const TOW_STEER_RANGES = {
  steerGain: [0.5, 4, 0.1],
  clearance: [0, 1.5, 0.05],
  easeClosing: [0, 2, 0.05],
  easeBrake: [0, 1, 0.05],
  holdBrake: [0, 1, 0.05],
  holdSpeed: [0.05, 1.5, 0.05],
  distractFor: [0.2, 5, 0.1],
  giveUpAfter: [3, 120, 1],
  bumpClosing: [0.3, 4, 0.1],
  bumpCooldown: [0, 30, 1],
};

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

type TowSteerParams = typeof DEFAULT_TOW_STEER_PARAMS;

interface Flat { x: number, z: number }

/** The quad she sits on, as she steers it. */
export interface TowedQuad { yaw: number, position: Flat }

/** The tow rope, as she follows it (items/towRope.ts). */
export interface TowLine {
  state: string;
  target: unknown;
  puller: { rider?: unknown, driver?: unknown, speed?: number } | null; // null once it is unhooked
  length: number;
  gap(): number;
  pin(): Flat;
}

/** Her controls on a towed quad: no throttle, the brake and the bars. */
export interface TowControls { throttle: number, brake: number, steer: number, starter: boolean, reverse: boolean }

/**
 * Her controls. `room` is the metres between the quads' ends once the rope's slack is counted out (gap minus the clearance), `closing` how
 * fast that is shrinking (m/s), `horizon` how many seconds ahead she brakes for (Amy long, Jess short), `distracted` that she isn't looking.
 */
export function towControls({ room, closing, slack, error, leaderSpeed, horizon, distracted }: {
  room: number, closing: number, slack: number, error: number, leaderSpeed: number, horizon: number, distracted?: boolean,
}, p: TowSteerParams = DEFAULT_TOW_STEER_PARAMS): { throttle: number, brake: number, steer: number } {
  if (distracted) return { throttle: 0, brake: 0, steer: 0 };
  const steer = steerFor(error, { driveSteerGain: p.steerGain });
  const ttc = closing > 0.05 ? Math.max(0, room) / closing : Infinity;
  let brake = clamp(1 - ttc / horizon, 0, 1);
  if (slack > 0 && closing > p.easeClosing) brake = Math.max(brake, p.easeBrake);
  if (leaderSpeed < p.holdSpeed && room < slack + 0.5) brake = Math.max(brake, p.holdBrake);
  return { throttle: 0, brake, steer };
}

export class TowSteer {
  declare quad: TowedQuad;
  declare rope: TowLine;
  declare p: TowSteerParams;
  declare horizon: number;
  declare distractChance: number;
  declare random: () => number;
  declare controls: TowControls;
  declare phase: string;
  declare done: boolean;
  declare result: string | null;
  declare towing: boolean;
  declare follow: null;
  declare park: null;
  declare race: null;
  declare events: string[];
  declare distractLeft: number;
  declare bumpWait: number;
  declare lastRoom: number | null;
  declare alone: number;
  declare started: boolean;

  /** @param opts.horizon, opts.distractChance  Her habits: seconds ahead she brakes for, and the chance each second she looks away. */
  constructor(quad: TowedQuad, rope: TowLine, { params = { ...DEFAULT_TOW_STEER_PARAMS }, horizon = 1.8, distractChance = 0.02, random = Math.random }:
    { params?: TowSteerParams, horizon?: number, distractChance?: number, random?: () => number } = {}) {
    this.quad = quad;
    this.rope = rope;
    this.p = params;
    this.horizon = horizon;
    this.distractChance = distractChance;
    this.random = random;
    this.controls = { throttle: 0, brake: 1, steer: 0, starter: false, reverse: false };
    this.phase = 'drive';
    this.done = false;
    this.result = null;
    this.towing = true;
    this.follow = null;
    this.park = null;
    this.race = null;
    this.events = [];
    this.distractLeft = 0;
    this.bumpWait = 0;
    this.lastRoom = null;
    this.alone = 0;
    this.started = false;
  }

  coachable(): string[] {
    return [];
  }

  isMoment(): boolean {
    return false;
  }

  endActivity(): void {}

  stop(reason = 'asked'): void {
    this.finish(reason);
  }

  finish(result: string): void {
    if (this.done) return;
    this.done = true;
    this.result = result;
    this.controls.brake = 1;
    this.controls.steer = 0;
  }

  update(dt: number): string[] {
    const out = this.events;
    out.length = 0;
    if (this.done) return out;
    const rope = this.rope;
    const q = this.quad;
    if (rope.state !== 'hooked' || rope.target !== q) {
      this.finish('unhooked');
      return out;
    }
    if (!this.started) {
      this.started = true;
      out.push('towStart');
    }
    const lead = rope.puller;
    if (!lead) throw new TypeError('a hooked tow rope with nothing pulling it'); // (the JavaScript threw reading its rider)
    this.alone = lead.rider || lead.driver ? 0 : this.alone + dt;
    if (this.alone > this.p.giveUpAfter) {
      this.finish('bored');
      return out;
    }
    this.bumpWait = Math.max(0, this.bumpWait - dt);
    if (this.distractLeft > 0) this.distractLeft -= dt;
    else if (this.random() < this.distractChance * dt) this.distractLeft = this.p.distractFor * (0.6 + this.random() * 0.8);

    const gap = rope.gap();
    const room = gap - this.p.clearance;
    const closing = this.lastRoom === null ? 0 : (this.lastRoom - room) / dt;
    this.lastRoom = room;
    const hitch = rope.pin();
    const error = angleDiff(q.yaw, headingTo(q.position, hitch));
    this.controls = {
      ...this.controls,
      ...towControls({ room, closing, slack: rope.length - gap, error, leaderSpeed: lead.speed ?? 0, horizon: this.horizon, distracted: this.distractLeft > 0 }, this.p),
    };
    if (room <= 0 && closing >= this.p.bumpClosing && this.bumpWait <= 0) {
      this.bumpWait = this.p.bumpCooldown;
      out.push('bump');
    }
    return out;
  }
}
