import * as THREE from 'three';
import { pathAt } from './restPath.ts';
import { wakesOf, wakesHer, type DEFAULT_DOZE_PARAMS } from './dozing.ts';
import { perchOf, restFeet } from './sitSpots.ts';
import { placeFeet, type FeetRig } from './carFeet.ts';
import type { GirlData, GirlRestSpot, GirlState } from './girlState.ts';
import type { CharacterRig } from './characterRig.ts';

// Her sitting about somewhere on the farm: on the straw bales or the paddock fence
// when it's fine, on the bales in the barn when it rains (places.js decides where and
// when). As Companion states and methods, mixed in by companion.js.

const angleTo = (from: number, to: number): number => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const smooth = (t: number): number => t * t * (3 - 2 * t);
const UP = new THREE.Vector3(0, 1, 0);

/** Which way a spot faces (every spot she rests at has one; NaN, as the arithmetic always gave, for one without). */
const yawOf = (spot: GirlRestSpot): number => spot.yaw ?? NaN;

/** The spot a resting state was started with: it always has one (goRest gives it). */
function spotOf(data: GirlData): GirlRestSpot {
  if (!data.spot) throw new TypeError('resting with no spot');
  return data.spot;
}

/** What the mixin adds to her. */
export interface RestingMixin {
  restStandPoint(spot: GirlRestSpot): THREE.Vector3;
  restSeatPoint(spot: GirlRestSpot): THREE.Vector3;
  goRest(spot: GirlRestSpot, opts?: { stay?: number, doze?: boolean }): boolean;
  readonly isResting: boolean;
  leaveRest(then?: (() => void) | null): boolean;
  readonly isDozing: boolean;
  readonly isAsleep: boolean;
  wakeUp(how: string): boolean;
  wakeToNotice(n: { kind: string, x: number, z: number, strength?: number | null }): void;
  poseRestFeet(): void;
  currentSpot(): GirlRestSpot | null;
}

/** The girl the methods and states are mixed into, as they read her. */
export interface RestingGirl extends RestingMixin {
  world: { heightAt(x: number, z: number): number };
  sitHips: THREE.Vector3;
  root: THREE.Object3D;
  heading: number;
  fsm: { is(...states: string[]): boolean, transition(name: string, data?: GirlData): void, data: GirlData | null, time: number };
  restSpot: GirlRestSpot | null;
  pendingSpot: GirlRestSpot | null;
  restPhase: string | null;
  restFor: number;
  restFeetWeight?: number;
  restFootMarks?: { L: THREE.Object3D, R: THREE.Object3D };
  dozeT: number;
  dozeParams: typeof DEFAULT_DOZE_PARAMS;
  dozeSunny?: (() => boolean) | null;
  needs: { sleep: number };
  selfEvents: string[];
  startPos: THREE.Vector3;
  startHeading: number;
  downAt: number;
  viaClimbing: boolean;
  params: { mountDuration: number, dismountDuration: number };
  rig: Pick<CharacterRig, 'play' | 'legSpread'> & FeetRig;
  onWoken?: ((how: string) => void) | null;
  react(type: string, opts?: { force?: boolean, strength?: number }): boolean;
  setColliderEnabled(on: boolean): void;
  turnToward(dt: number, yaw: number): void;
}

/**
 * Where she stands to climb up onto a spot, on the flat: the foot of the hut's steps, or back from the seat (behind a bale, so she climbs over it), or for
 * shelter with no seat the spot itself. Her way in has to be clear for her to get there (the barn's bales, #1410).
 */
export function restStandAt(spot: GirlRestSpot): { x: number, z: number } {
  if (spot.stand) return { x: spot.stand.x, z: spot.stand.z }; // the foot of the hut's steps
  if (spot.kind === 'shelter' && spot.seat === undefined) return { x: spot.x, z: spot.z }; // shelter without a seat: she just stands there
  const back = spot.kind === 'bale' || spot.kind === 'shelter' ? 1.65 : 0.9;
  return { x: spot.x - Math.sin(yawOf(spot)) * back, z: spot.z - Math.cos(yawOf(spot)) * back };
}

export const restingMethods: RestingMixin & ThisType<RestingGirl> = {
  /** Where she stands to climb up (or, for shelter, where she stands). */
  restStandPoint(spot) {
    const { x, z } = restStandAt(spot);
    return new THREE.Vector3(x, this.world.heightAt(x, z), z);
  },

  /** Where her root goes when she's sat on a spot, so her hips are on it: forward of the spot's point where its surface wants (sitSpots.js). */
  restSeatPoint(spot) {
    const hips = this.sitHips;
    const perch = perchOf(spot);
    const offset = new THREE.Vector3(-hips.x, -hips.y, perch.forward - hips.z).applyAxisAngle(UP, yawOf(spot));
    return new THREE.Vector3(spot.x + offset.x, this.world.heightAt(spot.x, spot.z) + perch.up + offset.y, spot.z + offset.z);
  },

  /** Walks over to a spot and settles there. Only when she's stood about; returns whether she set off. */
  goRest(spot, { stay = Infinity, doze = false } = {}) {
    if (!this.fsm.is('idle')) return false;
    this.restSpot = spot;
    this.pendingSpot = null;
    const stand = this.restStandPoint(spot);
    // A spot inside a building has a `door`, a point outside the way in, to walk to first (unless she's nearer in than that already).
    const door = spot.door ? new THREE.Vector3(spot.door.x, this.world.heightAt(spot.door.x, spot.door.z), spot.door.z) : null;
    let through = !door || this.root.position.distanceTo(stand) < door.distanceTo(stand);
    const target = () => {
      if (!through && door && door.distanceTo(this.root.position) < 0.9) through = true;
      return { position: through || !door ? stand : door, facing: yawOf(spot) };
    };
    this.fsm.transition('walking', { goal: 'rest', spot, stay, doze, target });
    return true;
  },

  /** Whether she's at a spot, settled, so you can talk to her or send her off. */
  get isResting() {
    return this.fsm.is('resting');
  },

  /** She gets up (a moment to climb down) and does `then` once she's on her feet. */
  leaveRest(then = null) {
    if (!this.fsm.is('resting')) return false;
    const d = this.fsm.data;
    if (!d) throw new TypeError('resting with no state data');
    d.leaving = true;
    d.then = then;
    return true;
  },

  /** Sat on a spot and nodding off or asleep (dozing.js): the sleep need falls, her head droops, and she can be woken. */
  get isDozing() {
    const d = this.fsm.data;
    return this.fsm.is('resting') && this.restPhase === 'sat' && !!d?.doze && !d.woken;
  },

  /** Properly asleep, not just nodding. */
  get isAsleep() {
    return this.isDozing && this.dozeT >= this.dozeParams.dozeDropSeconds;
  },

  /**
   * Wakes her: 'gentle' (you talked to her) or 'startled' (a noise, a rev beside her). She stays sat a few more seconds, and a startled
   * one flinches and may take it badly (onWoken is the game's hook for the favour). Returns whether she was dozing.
   */
  wakeUp(how) {
    if (!this.isDozing) return false;
    const d = this.fsm.data;
    if (!d) throw new TypeError('dozing with no state data');
    d.woken = true;
    this.restFor = Math.min(this.restFor, 12);
    this.selfEvents.push(how === 'startled' ? 'dozeStartled' : 'dozeWakeGentle');
    if (how === 'startled') this.react('flinch', { force: true, strength: 1.2 });
    this.onWoken?.(how);
    return true;
  },

  /** A notice (attention.js) near her while she dozes: a rev, a horn, a bang wakes her (dozing.js has how near). */
  wakeToNotice(n) {
    if (!this.isDozing) return;
    const at = this.root.position;
    if (wakesHer(n, Math.hypot(n.x - at.x, n.z - at.z), this.isAsleep)) this.wakeUp('startled');
  },

  /**
   * Her feet on the ground in front of a low seat (a log, a bench, the bunk: sitSpots.js restFeet), by how far she has sat down: the sitting
   * clip's shins leave them in the air there. A rig poser, after the clip.
   */
  poseRestFeet() {
    const w = this.fsm.is('resting') ? this.restFeetWeight ?? 0 : 0;
    const spot = this.fsm.data?.spot;
    const feet = w > 0.001 && spot ? restFeet(spot) : null;
    if (!feet || !spot) return;
    const marks = (this.restFootMarks ??= { L: new THREE.Object3D(), R: new THREE.Object3D() });
    const ground = this.world.heightAt(spot.x, spot.z);
    for (const side of ['L', 'R'] as const) {
      const m = marks[side];
      m.position.set(...feet[side]).applyAxisAngle(UP, yawOf(spot));
      m.position.x += spot.x;
      m.position.y += ground;
      m.position.z += spot.z;
      m.rotation.set(0, yawOf(spot), 0);
      m.updateMatrixWorld(true);
    }
    placeFeet(this.rig, marks, w);
  },

  /** The spot she's at or on her way to, if any. */
  currentSpot() {
    if (this.pendingSpot) return this.pendingSpot; // told to go there, still getting up
    const s = this.fsm;
    if (s.is('resting') || (s.is('walking') && s.data?.goal === 'rest')) return this.restSpot ?? null;
    return null;
  },
};

export const restingStates: Record<string, GirlState<RestingGirl>> = {
  resting: {
    look: 'free',
    enter(data) {
      const spot = spotOf(data);
      const sit = spot.seat !== undefined;
      this.restPhase = sit ? 'up' : 'sat';
      this.startPos = this.root.position.clone();
      this.startHeading = this.heading;
      if (sit) {
        this.setColliderEnabled(false);
        this.rig.play(spot.via ? 'Walking' : 'Sitting', spot.via ? { fade: 0.3 } : { once: true, fade: 0.3 });
        this.viaClimbing = !!spot.via;
      } else {
        this.rig.play('Idle', { fade: 0.3 });
      }
      this.restFor = data.stay ?? NaN;
      this.restFeetWeight = 0;
      this.dozeT = 0;
      if (data.doze) this.selfEvents.push('dozeOff');
    },
    update(dt, data) {
      const p = this.params;
      const spot = spotOf(data);
      const sit = spot.seat !== undefined;
      if (!sit) {
        this.turnToward(dt, yawOf(spot));
        if (data.leaving) finishRest(this, data);
        return;
      }
      const seat = this.restSeatPoint(spot);
      if (spot.via && this.restPhase !== 'sat') {
        this.restFeetWeight = 0; // up the steps and in at the door on her own feet
        restViaPath(this, spot, spot.via, seat, data);
        return;
      }
      const tall = Math.max(0.15, Math.min(0.5, (spot.seat ?? NaN) * 0.35)); // how high she lifts over the edge on the way up
      if (this.restPhase === 'up') {
        const t = Math.min(1, this.fsm.time / p.mountDuration);
        const k = smooth(t);
        this.root.position.lerpVectors(this.startPos, seat, k);
        this.root.position.y += Math.sin(Math.PI * k) * tall;
        this.heading = this.startHeading + angleTo(this.startHeading, yawOf(spot)) * k;
        this.root.rotation.y = this.heading;
        this.restFeetWeight = k;
        if (t >= 1) {
          this.restPhase = 'sat';
          this.rig.play('SitIdle', { fade: 0.4 });
          this.rig.legSpread = 0;
        }
        return;
      }
      if (this.restPhase === 'sat') {
        this.root.position.copy(seat);
        this.restFeetWeight = Math.min(1, (this.restFeetWeight ?? 0) + dt * 2); // eased in after the hut's steps, already 1 after a climb up
        this.restFor -= dt;
        if (data.doze && !data.woken) {
          this.dozeT += dt;
          // She wakes of her own accord once she's rested, her time is up, or the sun goes in.
          const why = this.dozeT > this.dozeParams.dozeDropSeconds ? wakesOf({ sleep: this.needs.sleep, stayLeft: this.restFor, sunny: this.dozeSunny?.() ?? true }, this.dozeParams) : null;
          if (why) {
            data.woken = true;
            this.selfEvents.push('dozeWake');
            if (why === 'sun') this.restFor = Math.min(this.restFor, 6);
            else this.restFor = Math.min(this.restFor, 10);
          }
        }
        if (data.leaving || this.restFor <= 0) {
          this.restPhase = 'down';
          this.downAt = this.fsm.time;
          if (spot.via) this.rig.play('Walking', { fade: 0.3 });
          else this.rig.play('Sitting', { once: true, timeScale: -1, fade: 0.2 });
        }
        return;
      }
      // Climbing down to where she stood.
      const stand = this.restStandPoint(spot);
      const t = Math.min(1, (this.fsm.time - this.downAt) / p.dismountDuration);
      const k = smooth(t);
      this.root.position.lerpVectors(seat, stand, k);
      this.root.position.y += Math.sin(Math.PI * k) * tall * 0.5;
      this.restFeetWeight = 1 - k;
      this.root.rotation.y = this.heading;
      if (t >= 1) finishRest(this, data);
    },
    exit() {
      this.rig.legSpread = 0;
    },
  },
};

/**
 * Up to a raised seat, and back down: she walks from where she stood through the points in `spot.via` (the hut's steps, then in at its
 * door) to her seat over `spot.climbSeconds`, and the same in reverse to get down.
 */
function restViaPath(c: RestingGirl, spot: GirlRestSpot, via: { x: number, z: number, rise: number }[], seat: THREE.Vector3, data: GirlData): void {
  const up = c.restPhase === 'up';
  const points = [
    c.restStandPoint(spot),
    ...via.map((v) => ({ x: v.x, y: c.world.heightAt(v.x, v.z) + v.rise, z: v.z })),
    seat,
  ];
  const t = Math.min(1, (up ? c.fsm.time : c.fsm.time - c.downAt) / (spot.climbSeconds ?? NaN));
  const k = up ? smooth(t) : 1 - smooth(t);
  const at = pathAt(points, k);
  c.root.position.set(at.x, at.y, at.z);
  const ahead = pathAt(points, Math.min(1, Math.max(0, k + (up ? 0.02 : -0.02))));
  const dx = ahead.x - at.x;
  const dz = ahead.z - at.z;
  if (Math.hypot(dx, dz) > 1e-4) c.heading = Math.atan2(dx, dz);
  c.root.rotation.y = c.heading;
  if (up && !at.climbing && c.viaClimbing) {
    c.viaClimbing = false;
    c.rig.play('Sitting', { once: true, fade: 0.3 });
  }
  if (t < 1) return;
  if (up) {
    c.restPhase = 'sat';
    c.rig.play('SitIdle', { fade: 0.4 });
    c.rig.legSpread = 0;
    c.heading = yawOf(spot);
    c.root.rotation.y = yawOf(spot);
  } else finishRest(c, data);
}

/** Back on her feet at the end of a rest: collider on, stood about, and whatever was waiting for her. */
export function finishRest(companion: Pick<RestingGirl, 'setColliderEnabled' | 'restSpot' | 'fsm' | 'heading'>, data: GirlData): void {
  companion.setColliderEnabled(true);
  companion.restSpot = null;
  companion.fsm.transition('idle', { facing: companion.heading });
  data.then?.();
}
