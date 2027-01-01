// Traffic along Back Lane (#686). Pure: no Three.js. A vehicle is a `LaneDrive`, which has the same face as traffic.ts's `Drive` (x, z, yaw, speed, update(dt),
// arrived) so the lane's view draws it, but moves by how far along the road it is (`s`), keeping to the left. On a single track two vehicles that meet cannot
// pass except at a passing place, so the one with a bay on its left, nearer, before they would meet, pulls in and waits until the other has gone by. The
// rest is in `shouldYield`. One going the same way as a vehicle ahead keeps its distance behind it, waits behind it while it waits in a passing place, and
// never takes a bay another has taken (#1015). Tested in tests/backLane.test.js.

import { pointAt, KEEP_LEFT, type RoadSample } from './roads.ts';

export const BACK_LANE_TRAFFIC = {
  sight: 90, // m: how far ahead a driver sees an oncoming vehicle
  bayRoom: 6, // m short of where they would meet that a bay must be, to be worth pulling into
  stopAt: 0.3, // m short of the bay's middle: where it stops
  creep: 2.2, // m/s: when there is no bay to pull into, they edge past
  pullIn: 0.9, // m: how far into the bay a waiting vehicle stands, over its usual keep-left
  swingIn: 6, // m before the bay's middle that it starts to steer in: no more than `bayRoom`, or one called in close to a bay would jump sideways (#1743)
  swingOut: 6, // m past the bay's middle that it is back on the road: with `swingIn`, as long a turn as the bay's tapered ends leave every wheel tarmac for
  followGap: 8, // m: the least room a driver leaves to the vehicle ahead going the same way, stood still
  followTime: 1, // s: and this much more room for each m/s it is doing
  followBrake: 3, // m/s2: how hard it plans to slow for the vehicle ahead (it can brake at 5, so it always has some in hand)
};

export type LaneParams = typeof BACK_LANE_TRAFFIC;

/** A passing place: how far along the road its middle is, and which side (1 on the left going along +s). */
export interface Bay { s: number; side: number }

/** A road as the lane's traffic reads it (roads.js's, with the passing places laneHedges.js adds). */
export interface LaneRoad { halfWidth: number; length: number; bays: Bay[]; samples: RoadSample[] }

/** A vehicle as `shouldYield` weighs it: where along the road, which way, which was dealt first, and the bays it may use. */
export interface LaneCar { id: number; s: number; dir: number; canUse?: (bay: Bay) => boolean }

/** The point and heading of a vehicle at `s` m along the road, `dir` its way, keeping left, plus `aside` m more to its left (into a bay), which grows by `slope` m a metre. */
export function placeOnLane(road: LaneRoad, s: number, dir: number, aside = 0, slope = 0): { x: number, z: number, yaw: number } {
  const p: { x: number, z: number, tx: number, tz: number } = pointAt(road, s);
  const off = road.halfWidth * KEEP_LEFT + aside;
  return { x: p.x + p.tz * dir * off, z: p.z - p.tx * dir * off, yaw: Math.atan2(dir * p.tx, dir * p.tz) + Math.atan(slope) };
}

/**
 * The way into a passing place and out again (#1743), by distance alone, so a vehicle stood still is never moved sideways: how far aside it is `d` m past the
 * bay's middle (`order` 0), how fast that grows a metre (1) and how fast that does (2). In over `swingIn` less `stopAt`, held from where it stops to the middle, and
 * out over `swingOut`, each a step with no slope and no curve at its two ends, so neither the heading nor the front wheels jump.
 */
export function bayPath(d: number, order: 0 | 1 | 2 = 0, p: Pick<LaneParams, 'stopAt' | 'pullIn' | 'swingIn' | 'swingOut'> = BACK_LANE_TRAFFIC): number {
  if (d <= -p.swingIn || d >= p.swingOut) return 0;
  if (d >= -p.stopAt && d <= 0) return order === 0 ? p.pullIn : 0;
  const long = d < 0 ? p.swingIn - p.stopAt : p.swingOut;
  const t = d < 0 ? (d + p.swingIn) / long : 1 - d / long; // out is in, run backwards
  if (order === 0) return p.pullIn * t * t * t * (t * (6 * t - 15) + 10);
  if (order === 1) return ((d < 0 ? 1 : -1) * p.pullIn * 30 * (t * (1 - t)) ** 2) / long;
  return (p.pullIn * 60 * t * (1 - t) * (1 - 2 * t)) / long ** 2;
}

const wrap = (a: number): number => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));

/** The road's own heading `s` m along. A number alone, as it is asked every frame. */
function headingAt(road: Pick<LaneRoad, 'samples'>, s: number): number {
  const S = road.samples;
  let [lo, hi] = [0, S.length - 1];
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (S[mid].s <= s) lo = mid;
    else hi = mid;
  }
  const f = Math.max(0, Math.min(1, (s - S[lo].s) / ((S[hi].s - S[lo].s) || 1)));
  return Math.atan2(S[lo].tx + (S[hi].tx - S[lo].tx) * f, S[lo].tz + (S[hi].tz - S[lo].tz) * f);
}

const BEND_OVER = 2; // m each way that a road's bend is taken over

/** How sharply the road bends `s` m along, in radians a metre, more than 0 to the left of a vehicle going `dir`. */
export function roadBend(road: Pick<LaneRoad, 'samples' | 'length'>, s: number, dir: number): number {
  const from = Math.max(0, s - BEND_OVER);
  const to = Math.min(road.length, s + BEND_OVER);
  return to > from ? (dir * wrap(headingAt(road, to) - headingAt(road, from))) / (to - from) : 0;
}

/** The angle a vehicle's front wheels stand at to go round a bend of `bend` radians a metre (left more than 0) with its axles `wheelbase` m apart, no further than `most`. */
export const steerAngle = (bend: number, wheelbase: number, most: number): number => Math.max(-most, Math.min(most, Math.atan(wheelbase * bend)));

/** The passing place on the left of a vehicle heading `dir` that is nearest ahead between `from` and `to` (m along), and that `ok` allows: the bay, or null. */
export function bayAhead(road: Pick<LaneRoad, 'bays'>, from: number, to: number, dir: number, ok: (bay: Bay) => boolean = () => true): Bay | null {
  const lo = Math.min(from, to);
  const hi = Math.max(from, to);
  let best: Bay | null = null;
  for (const b of road.bays) {
    if (b.side !== dir || b.s < lo || b.s > hi || !ok(b)) continue; // a bay on the left of travel along +s is side 1 (laneHedges.js)
    if (!best || Math.abs(b.s - from) < Math.abs(best.s - from)) best = b;
  }
  return best;
}

/**
 * Whether `a` should pull in for `b`, which it will meet head on: the one with a bay on its left before they meet, and the nearer such bay, goes in; if
 * neither has one the lower `id` just goes on and the other creeps. Both run this each tick on the same numbers, so they agree. A bay counts for a vehicle
 * only if its `canUse` allows it (a LaneDrive's: no other has taken it, and it is short of the one ahead), so a follower whose bay is taken has none.
 */
export function shouldYield(
  road: Pick<LaneRoad, 'bays'>, a: LaneCar, b: LaneCar, p: Pick<LaneParams, 'sight' | 'bayRoom'> = BACK_LANE_TRAFFIC,
): { bay: Bay | null, yields: boolean } | null {
  const gap = (b.s - a.s) * a.dir; // m between them, positive when b is ahead of a
  if (gap <= 0 || gap > p.sight || b.dir === a.dir) return null;
  const meet = a.s + (gap / 2) * a.dir; // about where they meet, if neither slows
  const free = (v: LaneCar) => (bay: Bay): boolean => !v.canUse || v.canUse(bay);
  const mine = bayAhead(road, a.s + p.bayRoom * a.dir, meet + p.bayRoom * a.dir, a.dir, free(a));
  const theirs = bayAhead(road, b.s + p.bayRoom * b.dir, meet + p.bayRoom * b.dir, b.dir, free(b));
  const myCost = mine ? Math.abs(mine.s - a.s) : Infinity;
  const theirCost = theirs ? Math.abs(theirs.s - b.s) : Infinity;
  if (myCost === Infinity && theirCost === Infinity) return { bay: null, yields: a.id > b.id }; // neither: the later-dealt one creeps
  return myCost < theirCost || (myCost === theirCost && a.id < b.id) ? { bay: mine, yields: true } : { bay: mine, yields: false };
}

/** One vehicle on the lane. Its `drive` is itself, as traffic.ts's vehicles have a `drive`. */
export class LaneDrive {
  declare id: number;
  declare road: LaneRoad;
  declare all: LaneDrive[];
  declare dir: number;
  declare cruise: number;
  declare speed: number;
  declare p: LaneParams;
  declare s: number;
  declare aside: number;
  declare state: 'driving' | 'pulling' | 'waiting';
  declare bay: Bay | null;
  declare path: Bay | null;
  declare bend: number;
  declare arrived: boolean;
  declare waited: number;
  declare blocked: boolean;
  declare x: number;
  declare z: number;
  declare yaw: number;

  constructor({ id, road, all, dir, speed, p = BACK_LANE_TRAFFIC }: { id: number, road: LaneRoad, all: LaneDrive[], dir: number, speed: number, p?: LaneParams }) {
    Object.assign(this, { id, road, all, dir, cruise: speed, speed, p });
    this.s = dir > 0 ? 0 : road.length;
    this.aside = 0; // m into a bay
    this.state = 'driving'; // 'driving' | 'pulling' (heading for a bay) | 'waiting' (in it)
    this.bay = null;
    this.path = null; // the bay whose way in and out it is on: still set once it has left the bay to the next, until it is back on the road
    this.bend = 0; // how sharply it is turning, in radians a metre, more than 0 to its left: what its front wheels are steered by
    this.arrived = false;
    this.waited = 0;
    this.blocked = false;
    this.refresh();
  }

  refresh(): void {
    const d = this.path ? (this.s - this.path.s) * this.dir : Infinity; // m past the bay's middle
    const slope = bayPath(d, 1, this.p);
    this.aside = bayPath(d, 0, this.p);
    this.bend = roadBend(this.road, this.s, this.dir) + bayPath(d, 2, this.p) / (1 + slope * slope);
    Object.assign(this, placeOnLane(this.road, this.s, this.dir, this.aside, slope));
  }

  /** The vehicle coming the other way that matters most: the nearest one ahead within sight. */
  oncoming(): LaneDrive | null {
    let best: LaneDrive | null = null;
    for (const o of this.all) {
      if (o === this || o.dir === this.dir || o.arrived) continue;
      const gap = (o.s - this.s) * this.dir;
      if (gap > -3 && gap < this.p.sight && (!best || gap < (best.s - this.s) * this.dir)) best = o;
    }
    return best;
  }

  /** The nearest vehicle ahead going the same way, within sight, or null. Of two at the same place, the earlier-dealt one is ahead. */
  leader(): LaneDrive | null {
    let best: LaneDrive | null = null;
    let bestGap = Infinity;
    for (const o of this.all) {
      if (o === this || o.dir !== this.dir || o.arrived) continue;
      const gap = (o.s - this.s) * this.dir;
      if ((gap > 0 || (gap === 0 && o.id < this.id)) && gap < this.p.sight && gap < bestGap) [best, bestGap] = [o, gap];
    }
    return best;
  }

  /** Whether it may pull into `bay`: it can stop in it, no other has taken it, and it is short of the vehicle ahead, so it would not have to go through that one to reach it. */
  canUse(bay: Bay): boolean {
    if (this.speed ** 2 / 10 > (bay.s - this.s) * this.dir) return false; // braking at 5 m/s2, as `update` does, it would run on past the bay's middle
    if (this.all.some((o) => o !== this && o.bay === bay && !o.arrived)) return false;
    const lead = this.leader();
    return !lead || (lead.s - bay.s) * this.dir > this.p.followGap;
  }

  /** The speed it can do behind `lead`: closing on it no faster than it could brake back to its speed by `followGap` plus `followTime` a m/s behind it. */
  followSpeed(lead: Pick<LaneDrive, 's' | 'state' | 'speed'>): number {
    const p = this.p;
    const gap = (lead.s - this.s) * this.dir;
    const ahead = lead.state === 'waiting' ? 0 : lead.speed; // one waiting in a bay is in the way as if stopped on the road: it waits behind it
    const room = gap - p.followGap - this.speed * p.followTime;
    return room >= 0 ? ahead + Math.sqrt(2 * p.followBrake * room) : ahead * Math.max(0, 1 + room / p.followGap);
  }

  /** Whether something in `blockers` ({ x, z }: you, the quads, the girls) is in the way ahead, within the stopping room and not off to the side. */
  inTheWay(blockers: Array<{ x: number, z: number }>): boolean {
    const reach = 5 + this.speed * 1.2;
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    return blockers.some((b) => {
      const dx = b.x - this.x;
      const dz = b.z - this.z;
      const ahead = dx * fx + dz * fz;
      return ahead > 0.5 && ahead < reach && Math.abs(dx * fz - dz * fx) < 1.6;
    });
  }

  update(dt: number, blockers: Array<{ x: number, z: number }> = []): void {
    if (this.arrived) return;
    const other = this.oncoming();
    let want = this.cruise;
    if (this.state === 'driving' && other) {
      const call = shouldYield(this.road, this, other, this.p);
      if (call?.yields && call.bay && !this.path) { // (still steering out of the last one, it edges on until it is out)
        this.state = 'pulling';
        this.bay = call.bay;
        this.path = call.bay;
      } else if (call?.yields) want = this.p.creep; // no bay either side: edge past
    }
    if (this.state === 'pulling') {
      if (!this.bay) throw new TypeError('pulling in with no bay'); // never: it pulls in only for a bay, as the JavaScript read it
      const left = (this.bay.s - this.s) * this.dir;
      want = left <= this.p.stopAt ? 0 : Math.min(this.cruise, Math.sqrt(2 * 4 * (left - this.p.stopAt)) + 0.4);
      if (left <= this.p.stopAt && this.speed < 0.2) this.state = 'waiting';
    } else if (this.state === 'waiting') {
      want = 0;
      this.waited += dt;
      const gone = !other || (other.s - this.s) * this.dir < -2.5; // it has gone by, or is not there
      if (gone) {
        this.state = 'driving';
        this.waited = 0;
        this.bay = null; // free for the next one
      }
    } else if (this.path && (this.s - this.path.s) * this.dir >= this.p.swingOut) this.path = null; // back on the road
    const lead = this.leader();
    if (lead) want = Math.min(want, this.followSpeed(lead)); // keep its distance behind one going the same way
    if (this.inTheWay(blockers)) want = 0; // you, a quad or a girl on the road: it stops and waits for you to move
    this.blocked = this.state === 'waiting' || want === 0;
    this.speed = this.speed < want ? Math.min(want, this.speed + 2 * dt) : Math.max(want, this.speed - 5 * dt);
    this.s += this.dir * this.speed * dt;
    if ((this.dir > 0 && this.s >= this.road.length) || (this.dir < 0 && this.s <= 0)) this.arrived = true;
    this.s = Math.max(0, Math.min(this.road.length, this.s));
    this.refresh();
  }
}
