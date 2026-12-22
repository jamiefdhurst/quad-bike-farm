// A bought vehicle delivered the same day (#1347): when the vehicle mover comes, how its trailer follows the pickup, and how the vehicle comes off the tilt bed.
// Pure: no Three.js. visitors/deliveryHost.ts drives the pickup in as a visit (traffic.ts), poses the trailer and the vehicle from these, and hands the vehicle
// to the farm (farm/deliveryJoin.ts) once it is down. One bought too late in the day for the mover is there the next morning, as before: the bought record
// is kept by the farm save either way (farm/classifieds.ts), so whatever has not been unloaded by the end of the day is built with the fleet at the next load.

import type { Random } from '../core/saveData.ts';

export const DEFAULT_DELIVERY_PARAMS = {
  soonest: 1.5, // game hours after you buy before the mover can come
  spread: 2.5, // ...and up to this many hours more, dealt
  lastHour: 17, // the latest hour the mover sets off; a delivery dealt after it comes the next morning instead
  tiltSeconds: 4, // the bed tipping back to the ground, or coming level again
  unstrapSeconds: 5, // the straps and the winch's rope coming off before it tips
  rollSpeed: 0.6, // m/s the vehicle rolls back down the bed, held on the brake
  clearBehind: 1.2, // m it rolls on past the bed's tail onto the yard before it is let go
  winchSpeed: 0.35, // m/s a sold vehicle is winched up the tipped bed when she collects it (#1348)
  bringSpeed: 1.4, // m/s she wheels a sold quad, bike or mower over to her trailer, walking beside it
  driveSpeed: 3, // m/s she drives a sold tractor, UTV or car over to it
  nagSeconds: 20, // how often she says her line while you sit on the one she has come for
};

export type DeliveryParams = typeof DEFAULT_DELIVERY_PARAMS;

export const DELIVERY_PARAM_RANGES = {
  soonest: [0, 6, 0.25],
  spread: [0, 6, 0.25],
  lastHour: [10, 21, 0.25],
  tiltSeconds: [1, 12, 0.5],
  unstrapSeconds: [0, 20, 0.5],
  rollSpeed: [0.2, 2, 0.05],
  clearBehind: [0.3, 4, 0.1],
  winchSpeed: [0.1, 1.5, 0.05],
  bringSpeed: [0.5, 3, 0.1],
  driveSpeed: [1, 8, 0.25],
  nagSeconds: [5, 120, 1],
};

/** A pose on the ground: where, and which way it faces (0 is +z). */
export interface Pose { x: number, z: number, yaw: number }
/** The tilt bed, in the trailer's frame. */
export interface Bed { deckY: number, rear: number, front: number, pivot: { y: number, z: number } }
/** What a wheel stands on (bedSurface). */
export interface Surface { at(z: number): number, tail: { y: number, z: number }, head: { y: number, z: number } }

/** The hour the mover comes for a vehicle bought at `hour`, dealt from `random`: later the same day, or null if that would be after `lastHour` (it comes the next morning). */
export function dealDelivery(random: Random, hour: number, P: Pick<DeliveryParams, 'soonest' | 'spread' | 'lastHour'> = DEFAULT_DELIVERY_PARAMS): number | null {
  const due = hour + P.soonest + random() * P.spread;
  return due <= P.lastHour ? Math.round(due * 4) / 4 : null;
}

/** "about 3 this afternoon" for a due hour, or "in the morning" for none: what the toast says when you buy. */
export function dueText(due: number | null | undefined): string {
  if (due === null || due === undefined) return 'in the morning';
  const h = Math.round(due);
  const twelve = ((h + 11) % 12) + 1;
  return `about ${twelve} ${h < 12 ? 'this morning' : h < 18 ? 'this afternoon' : 'this evening'}`;
}

/**
 * A trailer pulled by its ball: `trailer` { x, z, yaw } is the middle of its axles and its heading (0 is +z, as the game's), `hitch` { x, z } the tow ball now, and
 * `length` the drawbar from the axles to the coupling. The trailer turns to point at the ball and is drawn along behind it, as a real one tracks inside the pickup's
 * turn. Returns the new pose. Pure.
 */
export function towTrailer(trailer: { x: number, z: number }, hitch: { x: number, z: number }, length: number): Pose {
  const yaw = Math.atan2(hitch.x - trailer.x, hitch.z - trailer.z);
  return { x: hitch.x - Math.sin(yaw) * length, z: hitch.z - Math.cos(yaw) * length, yaw };
}

/**
 * The tilt bed's surface in the trailer's frame (z forward, y up from the ground under it), tipped back by `angle` radians about `pivot` { y, z }: the deck's top
 * is `deckY` high when level and runs from `rear` to `front`. Returns { at(z): the height of what a wheel there stands on (the deck where the deck is, the ground
 * behind its tail), tail: { y, z } the tail's edge }.
 */
export function bedSurface({ deckY, rear, front, pivot }: Bed, angle: number): Surface {
  const s = Math.sin(angle);
  const c = Math.cos(angle);
  const up = deckY - pivot.y; // the deck's top above the pivot, in the bed's own frame
  // A point (along, up) of the bed from the pivot, tipped back: the tail goes down and the front up.
  const point = (along: number): { z: number, y: number } => ({ z: pivot.z + along * c - up * s, y: pivot.y + along * s + up * c });
  const tail = point(rear - pivot.z);
  const head = point(front - pivot.z);
  const at = (z: number): number => {
    if (z < tail.z) return 0;
    const y = tail.y + ((Math.min(z, head.z) - tail.z) * (head.y - tail.y)) / (head.z - tail.z);
    return Math.max(0, y);
  };
  return { at, tail, head };
}

/** The angle the bed tips back to for its tail to reach the ground (`clear` m off it), found by halving: the most a tilt bed tips. */
export function tiltToGround(bed: Bed, clear = 0.03): number {
  let lo = 0;
  let hi = Math.PI / 3;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (bedSurface(bed, mid).tail.y > clear) lo = mid;
    else hi = mid;
  }
  return hi;
}

/**
 * Where a vehicle stands on the bed or behind it, in the trailer's frame: its wheels' middle at `z`, its axles `half` m either side, `mid` how far the wheels' middle
 * is ahead of its own origin. Returns { y: the ground under the wheels' middle, pitch: nose up, positive, z: its origin's place }.
 */
export function standOn(surface: Pick<Surface, 'at'>, z: number, half: number, mid = 0): { y: number, pitch: number, z: number } {
  const front = surface.at(z + half);
  const back = surface.at(z - half);
  const pitch = Math.atan2(front - back, 2 * half);
  return { y: (front + back) / 2, pitch, z: z - mid * Math.cos(pitch) };
}

export type UnloadPhase = 'unstrap' | 'tip' | 'roll' | 'level' | 'done';
export type UnloadEvent = 'unstrapped' | 'down' | 'done';

/**
 * The vehicle coming off: unstrapped, the bed tipped back, rolled down onto the yard behind it, let go, and the bed brought level again. `from` is the wheels' middle
 * on the deck, `to` where they end behind the tail, `tilt` the angle the bed tips to. update(dt) moves it on and returns its events: 'unstrapped', 'down' (it is on
 * the yard and may be let go), 'done' (the bed is level). `angle` and `z` are what to draw.
 */
export class Unloading {
  declare from: number;
  declare to: number;
  declare tilt: number;
  declare p: DeliveryParams;
  declare phase: UnloadPhase;
  declare t: number;
  declare angle: number;
  declare z: number;

  constructor({ from, to, tilt, params = DEFAULT_DELIVERY_PARAMS }: { from: number, to: number, tilt: number, params?: DeliveryParams }) {
    Object.assign(this, { from, to, tilt, p: params });
    this.phase = 'unstrap';
    this.t = 0;
    this.angle = 0;
    this.z = from;
  }

  get done(): boolean {
    return this.phase === 'done';
  }

  update(dt: number): UnloadEvent[] {
    const p = this.p;
    const events: UnloadEvent[] = [];
    this.t += dt;
    if (this.phase === 'unstrap') {
      if (this.t >= p.unstrapSeconds) this.next('tip', events, 'unstrapped');
    } else if (this.phase === 'tip') {
      this.angle = Math.min(this.tilt, (this.t / p.tiltSeconds) * this.tilt);
      if (this.angle >= this.tilt) this.next('roll', events);
    } else if (this.phase === 'roll') {
      this.z = Math.max(this.to, this.z - p.rollSpeed * dt);
      if (this.z <= this.to) this.next('level', events, 'down');
    } else if (this.phase === 'level') {
      this.angle = Math.max(0, this.tilt * (1 - this.t / p.tiltSeconds));
      if (this.angle <= 0) this.next('done', events, 'done');
    }
    return events;
  }

  next(phase: UnloadPhase, events: UnloadEvent[], event: UnloadEvent | null = null): void {
    this.phase = phase;
    this.t = 0;
    if (event) events.push(event);
  }
}

/** Where on the deck a vehicle's wheels' middle stands for the trip (`deck` the trailer's { rear, front, winch }): as far forward as its wheels allow short of the winch post. */
export function deckPlace(deck: { rear: number, front: number, winch: number }, half: number, radius: number): number {
  const forward = deck.winch - 0.35 - radius - half; // the front tyre a little behind the winch post
  const back = deck.rear + 0.15 + radius + half; // the rear tyre on the deck
  return Math.max(back, Math.min(forward, -0.25));
}
