// A sold vehicle collected the same day (#1348): when the vehicle mover comes for it, what keeps her waiting, the way she brings it to her trailer and how it
// goes up the tilt bed. Pure: no Three.js. visitors/collectionHost.ts drives her visit and poses the vehicle from these; farm/collectionJoin.ts takes it off the
// farm. The sale is in the farm save already (Market.sold, or a bought one left out of Market.bought), so a day that ends before she comes has it gone the
// next morning as before; the collection hour itself is not saved, since the next load is always the next day.

import { DEFAULT_DELIVERY_PARAMS, dealDelivery, type DeliveryParams } from './delivery.ts';
import type { Random } from '../core/saveData.ts';

type Point = { x: number, z: number };

/** The hour the mover comes for a vehicle sold at `hour` (the delivery's rules: 1.5 to 4 hours on, none after `lastHour`), or null: it goes in the morning. */
export function dealCollection(random: Random, hour: number, P: Pick<DeliveryParams, 'soonest' | 'spread' | 'lastHour'> = DEFAULT_DELIVERY_PARAMS): number | null {
  return dealDelivery(random, hour, P);
}

export type CollectHold = 'you' | 'driving' | 'girl' | 'loaded' | 'moving';

/**
 * Why the mover cannot take the vehicle yet, or null when she can: `you` sat on it (front or back), `driving` a girl driving it, `girl` a girl sat on it
 * (she is asked off), `moving` it is still rolling, `loaded` it is on the bale trailer. Only `you` puts her line up.
 */
export function collectHold(
  { youOn = false, girlDriving = false, girlOn = false, speed = 0, loadedOn = false }: { youOn?: boolean, girlDriving?: boolean, girlOn?: boolean, speed?: number, loadedOn?: boolean },
): CollectHold | null {
  if (youOn) return 'you';
  if (girlDriving) return 'driving';
  if (girlOn) return 'girl';
  if (loadedOn) return 'loaded';
  if (speed > 0.5) return 'moving';
  return null;
}

/** What the mover says while you sit on the vehicle she has come for: the words alone (a caption), as a visitor's are. */
export const WAIT_LINES = [
  'I\'ve come for that one. Hop off when you\'re ready, love.',
  'Can\'t strap it down with you on it.',
  'Whenever you\'re done. I\'m on the clock, mind.',
  'Off you get. It\'s sold, it\'s mine now.',
];

/**
 * The way the vehicle comes from where it was left (`from` { x, z }) to just behind the trailer's tail (`behind` { x, z }, the trailer facing `yaw`): in a straight
 * line to the turning circle's edge if it is outside (`circle` { x, z, r }), then round to a point `run` m behind `behind` along the trailer's line, and on
 * straight to it, so it arrives facing the ramp. Returns the points, the first `from`.
 */
export function bringPath(from: Point, behind: Point, yaw: number, circle: Point & { r: number }, run = 5): Point[] {
  const lead = { x: behind.x - Math.sin(yaw) * run, z: behind.z - Math.cos(yaw) * run };
  const path = [{ x: from.x, z: from.z }];
  const out = Math.hypot(from.x - circle.x, from.z - circle.z);
  if (out > circle.r + 1) {
    const k = circle.r / out;
    path.push({ x: circle.x + (from.x - circle.x) * k, z: circle.z + (from.z - circle.z) * k });
  }
  path.push(lead, { x: behind.x, z: behind.z });
  return path;
}

/** Where `s` m along `path` is, and which way it faces there: { x, z, yaw, done }. Pure. */
export function alongPath(path: Point[], s: number): Point & { yaw: number, done: boolean } {
  let left = Math.max(0, s);
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const yaw = Math.atan2(b.x - a.x, b.z - a.z);
    if (left <= len || i === path.length - 1) {
      const t = len > 0 ? Math.min(1, left / len) : 1;
      return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, yaw, done: i === path.length - 1 && left >= len };
    }
    left -= len;
  }
  const p = path[path.length - 1];
  return { x: p.x, z: p.z, yaw: 0, done: true };
}

export type LoadPhase = 'tip' | 'winch' | 'level' | 'strap' | 'done';
export type LoadEvent = 'winching' | 'up' | 'level' | 'strapped';

/**
 * The vehicle going on: the bed tipped back, winched up it from `from` (its wheels' middle behind the tail, on the yard) to `to` on the deck, the bed brought
 * level, then strapped. update(dt) moves it on and returns its events: 'winching', 'up' (on the deck), 'level', 'strapped' (done). `angle` and `z` are what to draw.
 */
export class Loading {
  declare from: number;
  declare to: number;
  declare tilt: number;
  declare p: DeliveryParams;
  declare phase: LoadPhase;
  declare t: number;
  declare angle: number;
  declare z: number;

  constructor({ from, to, tilt, params = DEFAULT_DELIVERY_PARAMS }: { from: number, to: number, tilt: number, params?: DeliveryParams }) {
    Object.assign(this, { from, to, tilt, p: params });
    this.phase = 'tip';
    this.t = 0;
    this.angle = 0;
    this.z = from;
  }

  get done(): boolean {
    return this.phase === 'done';
  }

  update(dt: number): LoadEvent[] {
    const p = this.p;
    const events: LoadEvent[] = [];
    this.t += dt;
    if (this.phase === 'tip') {
      this.angle = Math.min(this.tilt, (this.t / p.tiltSeconds) * this.tilt);
      if (this.angle >= this.tilt) this.next('winch', events, 'winching');
    } else if (this.phase === 'winch') {
      this.z = Math.min(this.to, this.z + p.winchSpeed * dt);
      if (this.z >= this.to) this.next('level', events, 'up');
    } else if (this.phase === 'level') {
      this.angle = Math.max(0, this.tilt * (1 - this.t / p.tiltSeconds));
      if (this.angle <= 0) this.next('strap', events, 'level');
    } else if (this.phase === 'strap') {
      if (this.t >= p.unstrapSeconds) this.next('done', events, 'strapped');
    }
    return events;
  }

  next(phase: LoadPhase, events: LoadEvent[], event: LoadEvent): void {
    this.phase = phase;
    this.t = 0;
    events.push(event);
  }
}
