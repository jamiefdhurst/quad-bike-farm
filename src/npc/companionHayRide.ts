import * as THREE from 'three';
import { attachKeepingSize } from './attachKeepingSize.ts';
import { StartingAttempt, DEFAULT_STARTING_PARAMS, type StartQuad } from './startingAttempt.ts';
import { footMarksFor, placeFeet, type FeetRig } from './carFeet.ts';
import { DOOR_WAIT } from '../vehicle/doorSwing.ts';
import type { GirlData, GirlLook, GirlState, RideSlot, RideMount, DoorSlot } from './girlState.ts';
import type { MoveAsk, Moving } from './companionMoves.ts';
import type { SampledMove } from './poseMoves.ts';
import type { CharacterRig } from './characterRig.ts';
import type { Chances } from '../core/random.ts';

// A girl on the bale trailer (hayRide.js decides when): walking over, climbing on, sitting up on the bales and holding on, lying back,
// and going off the side into the mud. As Companion states and methods, mixed in by companion.js.

const smooth = (t: number): number => t * t * (3 - 2 * t);
const UP = new THREE.Vector3(0, 1, 0);

export const DEFAULT_HAYSEAT_PARAMS = {
  seatRaise: 0.06, // metres: fine-tunes how high she sits on the bales
  climbSeconds: 1.8, // climbing up onto the bed, an arch or the bales, or down again
  stepSeconds: 2.0, // stepping into the UTV's, Tor's or Crag's bench, or out again
  backStepScale: 1.4, // into the 200TDi's back bench takes this much longer, past the tipped front seat
  climbLift: 0.55, // how high she lifts over the edge on the way, unless the seat says otherwise
  leanBack: 1.15, // radians she lies back from sitting
  leanSpeed: 1.6, // how fast she goes down or comes up, per second
  chaseSpeed: 1.7, // times her walking speed, after a trailer she's fallen off
  fallSeconds: 0.75,
  fallOut: 3.2, // metres from the middle of the trailer to her feet where she lands: feet first, so she lies with her head toward the trailer
  lieSeconds: 1.5, // how long she lies there in the mud
  riseSeconds: 0.8,
};

export const HAYSEAT_PARAM_RANGES = {
  seatRaise: [-0.3, 0.3, 0.005],
  climbSeconds: [0.2, 4, 0.05],
  stepSeconds: [0.2, 4, 0.05],
  backStepScale: [1, 3, 0.05],
  climbLift: [0, 1.2, 0.05],
  leanBack: [0, 1.5, 0.05],
  leanSpeed: [0.3, 6, 0.1],
  chaseSpeed: [1, 3, 0.1],
  fallSeconds: [0.2, 2, 0.05],
  fallOut: [2.2, 5, 0.1],
  lieSeconds: [0, 6, 0.1],
  riseSeconds: [0.2, 3, 0.05],
};

export type { RideSlot, RideMount };

/** A quad she starts from its seat, as that reads and marks it. */
interface SeatStartQuad extends StartQuad {
  rider?: unknown;
  isTipped?: boolean;
  helperStarter?: boolean;
  startTrouble?: number;
}

/** A start from the seat: the quad, when to leave it to idle, what to do after, and the attempt once it is under way. */
export interface SeatStart { quad: SeatStartQuad, settleAt: number | null, then: ((ran: boolean) => void) | null, attempt: StartingAttempt | null }

/** A seat's anchor: every seat she gets onto has one. */
function anchorOf(slot: RideSlot): THREE.Object3D {
  if (!slot.anchor) throw new TypeError('a seat with no anchor');
  return slot.anchor;
}

/** A thing that has to be there by now (her seat, the thing she rides): it always is in the states that read it. */
function needs<T>(x: T | null | undefined, what: string): T {
  if (x === null || x === undefined) throw new TypeError(`no ${what}`);
  return x;
}

/** What the mixin adds to her. */
export interface HayRideMixin {
  haySeatOffset(): THREE.Vector3;
  haySeatEnd(): { root: THREE.Vector3, heading: number };
  beginBoardMove(dir: number): void;
  boardTrailer(trailer: RideMount, slot: RideSlot | null | undefined, opts?: { chase?: boolean }): boolean;
  sitInNow(trailer: RideMount, slot: RideSlot | null | undefined): boolean;
  freeTrailerSlot(): void;
  startFromSeat(quad: SeatStartQuad, opts?: { settleAt?: number | null, then?: ((ran: boolean) => void) | null }): void;
  runSeatStart(dt: number, leaving: unknown): void;
  doorOpenFor(dt: number, data: GirlData, mount?: RideMount | null, slot?: DoorSlot | null): boolean;
  readonly onHayRide: boolean;
  abortBoarding(): void;
  leaveTrailer(): boolean;
  hayLie(on: boolean): void;
  hayFlail(): void;
  slideOffTrailer(side: number, out?: THREE.Vector3 | null): boolean;
  poseHayRide(_dt?: number): void;
  seatAnchorNow(): THREE.Object3D | null;
  poseCarFeet(): void;
  carFeetWeight(): number;
  climbDown(data: GirlData, dt: number): void;
}

/** The girl the methods and states are mixed into, as they read her. */
export interface HayGirl extends HayRideMixin {
  chance: Chances;
  hay: typeof DEFAULT_HAYSEAT_PARAMS;
  traSlot: RideSlot | null;
  trailer: RideMount | null;
  sitHips: THREE.Vector3;
  movingSeatPose?: string | null;
  sittingPose?: string | null;
  fsm: { is(...states: string[]): boolean, transition(name: string, data?: GirlData): void, data: GirlData | null, time: number };
  paceBoost: number;
  seatStart?: SeatStart | null;
  startEvents: string[];
  heading: number;
  hayFlailT?: number;
  hayPivot?: THREE.Object3D;
  hayFell?: boolean;
  hayLanded?: boolean;
  leaveWhenUp?: boolean;
  afterClimb?: (() => void) | null;
  moving: Moving | null;
  moveFrame: SampledMove | null;
  root: THREE.Object3D;
  scene: THREE.Object3D;
  world: { heightAt(x: number, z: number): number };
  seatKind?: string | null;
  sideSaddle?: number;
  sideBlend: number;
  startPos: THREE.Vector3;
  startHeading: number;
  landing: THREE.Vector3;
  fallOut: THREE.Vector3;
  rig: Pick<CharacterRig, 'bones' | 'play' | 'legSpread' | 'spineSway' | 'rotateAboutRootAxis'> & FeetRig;
  setColliderEnabled(on: boolean): void;
  beginMove(o: MoveAsk): unknown;
  stepMove(dt: number): boolean;
  endMove(): void;
}

export const hayRideMethods: HayRideMixin & ThisType<HayGirl> = {
  /** Where her root goes so her hips are on the seat anchor (the root is a child of her pivot there). */
  haySeatOffset() {
    const p = this.hay;
    // A seat that wants her forward of its anchor and lower (the tractor's arch: tractorModel.js) says so on the anchor.
    const perch: unknown = this.traSlot?.anchor?.userData.perch;
    const drop = perch && typeof perch === 'object' && 'drop' in perch && typeof perch.drop === 'number' ? perch.drop : 0;
    const forward = perch && typeof perch === 'object' && 'forward' in perch && typeof perch.forward === 'number' ? perch.forward : 0;
    return new THREE.Vector3(-this.sitHips.x, -this.sitHips.y + p.seatRaise - drop, -this.sitHips.z + forward);
  },

  /** Where her root goes sat on the seat she's riding, and the way it faces (world), for getting on and off. */
  haySeatEnd() {
    const anchor = anchorOf(needs(this.traSlot, 'seat'));
    const root = anchor.localToWorld(this.haySeatOffset());
    const heading = new THREE.Euler().setFromQuaternion(anchor.getWorldQuaternion(new THREE.Quaternion()), 'YXZ').y;
    return { root, heading };
  },

  /** Starts climbing onto (`dir` 1) or off (-1) her seat: stepping into a bench, or climbing up onto anything else (companionMoves.js). */
  beginBoardMove(dir) {
    const slot = needs(this.traSlot, 'seat');
    const trailer = needs(this.trailer, 'thing to ride on');
    const kind = slot.move ?? 'climbUp';
    const stand = () => trailer.standPoint(slot.side, slot);
    // Which side of it she's on, so the move is mirrored to suit.
    const local = trailer.model.worldToLocal(stand().position.clone());
    const side = local.x >= 0 ? 1 : -1;
    const bench = kind === 'stepIn' || kind === 'stepInBack';
    this.movingSeatPose = bench ? 'bench' : null;
    this.beginMove({
      kind, side, dir, seat: slot.anchor ?? null, seatEnd: () => this.haySeatEnd(), standEnd: stand,
      duration: kind === 'stepInBack' ? this.hay.stepSeconds * this.hay.backStepScale : bench ? this.hay.stepSeconds : this.hay.climbSeconds,
      lift: kind === 'climbUp' ? slot.lift ?? this.hay.climbLift : undefined,
    });
  },

  /** Walks over to the trailer to climb on. Only when she's stood about; returns whether she set off. */
  boardTrailer(trailer, slot, { chase = false } = {}) {
    if (!this.fsm.is('idle') || !slot || slot.girl) return false;
    slot.girl = this;
    this.trailer = trailer;
    this.traSlot = slot;
    this.paceBoost = chase ? this.hay.chaseSpeed : 1;
    this.fsm.transition('walking', { goal: 'board', target: () => trailer.standPoint(slot.side, slot) });
    return true;
  },

  /** Already sat in it, without walking over or climbing in: where the morning puts her (farm/arrival.ts). Only when she's stood about. */
  sitInNow(trailer, slot) {
    if (!this.fsm.is('idle') || !slot || slot.girl) return false;
    slot.girl = this;
    this.trailer = trailer;
    this.traSlot = slot;
    this.setColliderEnabled(false);
    this.fsm.transition('onTrailer', {});
    return true;
  },

  /** She was on her way, or on, and now isn't: give the seat back. */
  freeTrailerSlot() {
    if (this.traSlot?.girl === this) this.traSlot.girl = null;
    this.traSlot = null;
    this.paceBoost = 1;
  },

  /**
   * Once she is sat in the cab she starts it from the seat (key, choke, starter, minding the choke), instead of stood out in the cold.
   * `then(ran)` is called when she is done. Dropped if she is moved off the seat first.
   */
  startFromSeat(quad, { settleAt = null, then = null } = {}) {
    this.seatStart = { quad, settleAt, then, attempt: null };
  },

  /** Each frame on the seat: carries on with the start she was given, if any. */
  runSeatStart(dt, leaving) {
    const s = this.seatStart;
    if (!s) return;
    s.attempt ??= new StartingAttempt(s.quad, { random: this.chance('seatStart'), params: { ...DEFAULT_STARTING_PARAMS, settleAt: s.settleAt } });
    const a = s.attempt;
    if (leaving || s.quad.rider || s.quad.isTipped) a.abandon();
    for (const e of a.update(dt)) this.startEvents.push(e);
    s.quad.helperStarter = a.starter;
    if (!a.done) return;
    this.seatStart = null;
    s.quad.helperStarter = false;
    s.quad.startTrouble = a.result === 'running' ? (a.bursts ?? 0) + (a.pulls ?? 0) : 0;
    if (a.result === 'running' && !s.quad.rider) this.startEvents.push('warmedUp');
    s.then?.(s.quad.engine.isRunning);
  },

  /**
   * Whether the door to her seat (`slot` of `mount`: utvMount.js DRIVER for the wheel) is open far enough to go through (utvMount.js
   * doorReady, #309), counting `data.doorWait` up while it
   * isn't: past DOOR_WAIT seconds she goes anyway, so a door held shut by something else never keeps her in or out.
   */
  doorOpenFor(this: HayGirl, dt: number, data: GirlData, mount = this.trailer, slot: DoorSlot | null = this.traSlot) {
    if (mount?.doorReady?.(slot) ?? true) return true;
    data.doorWait = (data.doorWait ?? 0) + dt;
    return data.doorWait > DOOR_WAIT;
  },

  /** She's walking over or aboard (so the game counts her in the ride). */
  get onHayRide() {
    return this.fsm.is('boarding', 'onTrailer') || (this.fsm.is('walking') && this.fsm.data?.goal === 'board');
  },

  /** Stops her walking over, if you've driven off. */
  abortBoarding() {
    if (this.fsm.is('walking') && this.fsm.data?.goal === 'board') {
      this.freeTrailerSlot();
      this.fsm.transition('idle', { facing: this.heading });
    }
  },

  /** Climbs down, if she's up there. */
  leaveTrailer() {
    if (!this.fsm.is('onTrailer')) return false;
    needs(this.fsm.data, 'state data').leaving = true;
    return true;
  },

  /** Lies back on the bales (true) or sits up again. */
  hayLie(on) {
    if (this.fsm.is('onTrailer')) needs(this.fsm.data, 'state data').lie = on;
  },

  /** A bump: arms up for a moment. */
  hayFlail() {
    if (this.fsm.is('onTrailer')) this.hayFlailT = 0.7;
  },

  /** Off the side into the mud, on `side` (+1 left). `out` is which way she goes in the trailer's own frame, if not straight out sideways (off the back of the UTV's bed). */
  slideOffTrailer(side, out = null) {
    if (!this.fsm.is('onTrailer')) return false;
    this.fsm.transition('sliding', { side, out });
    return true;
  },

  /** Arms for the pose: up and out when she's flailing, behind her head when she's lying back. */
  poseHayRide(_dt) {
    if (!this.fsm.is('onTrailer')) return;
    const d = needs(this.fsm.data, 'state data');
    const lie = d.leanK ?? 0;
    const flail = Math.max(0, this.hayFlailT ?? 0);
    const out = Math.max(flail > 0 ? 1.2 * Math.min(1, flail / 0.3) : 0, 1.5 * lie);
    const elbow = Math.max(flail > 0 ? 0.5 * Math.min(1, flail / 0.3) : 0, 1.4 * lie);
    if (out < 0.01) return;
    const rig = this.rig;
    rig.rotateAboutRootAxis(rig.bones.LeftArm, new THREE.Vector3(0, 0, 1), out);
    rig.rotateAboutRootAxis(rig.bones.RightArm, new THREE.Vector3(0, 0, 1), -out);
    rig.rotateAboutRootAxis(rig.bones.LeftForeArm, new THREE.Vector3(1, 0, 0), -elbow);
    rig.rotateAboutRootAxis(rig.bones.RightForeArm, new THREE.Vector3(1, 0, 0), -elbow);
  },

  /** The seat she's in, or getting into or out of: its anchor, whether she's at a car's wheel or in one of its other seats. */
  seatAnchorNow() {
    if (this.moving) return this.moving.seat ?? null;
    const parent = this.root.parent;
    return parent && parent === this.hayPivot ? parent.parent : parent;
  },

  /**
   * Her feet on a car's floor or its pedals (carFeet.js, #610), in any seat whose vehicle has foot marks (a pillion, a front rack, the hay
   * trailer's bales too, #611): sat, all the way; getting in or out, only once she's mostly sat, so the step in and out keeps its own legs.
   */
  poseCarFeet() {
    const anchor = this.seatAnchorNow();
    // Side-saddle on a pillion, her feet go on that side's marks as she turns to sit that way (#611).
    const side = anchor?.name === 'pillionAnchor' && this.seatKind === 'pillion' && this.sideSaddle ? (this.sideSaddle > 0 ? 'sideL' : 'sideR') : '';
    const marks = footMarksFor(anchor, side);
    if (marks) placeFeet(this.rig, marks, this.carFeetWeight() * (side ? this.sideBlend : 1));
  },

  /** How far her feet are on their marks: all the way sat, and getting in or out only past half sat (the move's `sit`). */
  carFeetWeight() {
    return this.moving ? smooth(Math.min(1, Math.max(0, ((this.moveFrame?.sit ?? 0) - 0.5) / 0.5))) : 1;
  },

  climbDown(data, dt) {
    finishClimbDown(this, data, dt);
  },
};

export const hayRideStates: Record<string, GirlState<HayGirl>> = {
  // Climbing from the ground up onto the bales.
  boarding: {
    look(): GirlLook {
      const t = this.trailer?.model?.position;
      return t ? { x: t.x, y: t.y + 0.6, z: t.z, weight: 2 } : null;
    },
    enter() {
      this.setColliderEnabled(false);
      this.paceBoost = 1;
      this.hayFell = false;
      this.beginBoardMove(1);
    },
    update(dt, data) {
      // At a door, she waits for it to swing open before she steps in (#309).
      if (!this.doorOpenFor(dt, data)) return void this.stepMove(0);
      if (this.stepMove(dt)) this.fsm.transition('onTrailer');
    },
    exit() {
      this.endMove();
      this.movingSeatPose = null;
    },
  },

  // Sitting up on the bales (or lying back), bouncing with the trailer.
  onTrailer: {
    look: 'free',
    enter(data) {
      const slot = needs(this.traSlot, 'seat');
      const anchor = anchorOf(slot);
      const pivot = (this.hayPivot ??= new THREE.Object3D());
      anchor.add(pivot);
      pivot.position.set(0, 0, 0);
      pivot.rotation.set(0, 0, 0);
      pivot.add(this.root);
      this.root.position.copy(this.haySeatOffset());
      this.root.quaternion.identity();
      this.rig.play('SitIdle', { fade: 0.4 });
      this.rig.legSpread = 0;
      this.sittingPose = slot.move === 'stepIn' || slot.move === 'stepInBack' ? 'bench' : null;
      data.leanK = 0;
      data.lie = false;
      data.phase = 'up';
      if (this.leaveWhenUp) { // called away while she was climbing on: straight back down
        this.leaveWhenUp = false;
        data.leaving = true;
      }
      this.hayFlailT = 0;
    },
    update(dt, data) {
      const p = this.hay;
      if (data.fromWorld) return this.climbDown(data, dt); // on her way down
      this.hayFlailT = Math.max(0, (this.hayFlailT ?? 0) - dt);
      this.runSeatStart(dt, data.leaving);
      this.root.position.copy(this.haySeatOffset());
      const want = data.lie && !data.leaving ? 1 : 0;
      const was = data.leanK ?? NaN;
      data.leanK = was + Math.sign(want - was) * Math.min(Math.abs(want - was), p.leanSpeed * dt);
      // Thrown about with the trailer: the body's springs already move the anchor, so this is a little more, from how hard it's going.
      const jolt = Math.min(1, (this.trailer?.motion?.jolt ?? 0) * 0.8);
      const sway = (this.trailer?.motion?.omega ?? 0) * -0.4;
      const pivot = needs(this.hayPivot, 'seat pivot');
      pivot.rotation.x = -p.leanBack * smooth(data.leanK) + jolt * 0.08 * Math.sin(this.fsm.time * 21);
      pivot.rotation.z = sway + jolt * 0.1 * Math.sin(this.fsm.time * 17 + 1);
      pivot.position.y = jolt * 0.05 * Math.abs(Math.sin(this.fsm.time * 13));
      this.rig.spineSway.pitch = 0;
      this.rig.spineSway.roll = 0;
      if (data.leaving && data.leanK < 0.02 && this.doorOpenFor(dt, data)) {
        this.climbDown(data, dt);
      }
    },
    exit() {
      if (this.seatStart) this.seatStart.quad.helperStarter = false;
      this.seatStart = null;
      const pivot = needs(this.hayPivot, 'seat pivot');
      pivot.rotation.set(0, 0, 0);
      pivot.position.set(0, 0, 0);
      this.rig.legSpread = 0;
      this.sittingPose = null;
      if (this.moving) this.endMove();
      this.movingSeatPose = null;
    },
  },

  // Off the side: a slide, a tumble, a moment in the mud, and up again.
  sliding: {
    look: 'free',
    enter(data) {
      attachKeepingSize(this.scene, this.root); // keeps where she is
      this.hayPivot?.rotation.set(0, 0, 0);
      this.startPos = this.root.position.clone();
      const e = new THREE.Euler().setFromQuaternion(this.root.quaternion, 'YXZ');
      this.startHeading = this.heading = e.y;
      this.root.rotation.set(0, e.y, 0);
      // Where she lands: out from the middle of the trailer on her side.
      const side = data.side ?? NaN;
      const trailer = needs(this.trailer, 'thing to ride on');
      const way = data.out instanceof THREE.Vector3 ? data.out.clone() : new THREE.Vector3(side, 0, 0); // slideOffTrailer's, or none
      const out = way.applyQuaternion(trailer.model.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize();
      const mid = trailer.model.position;
      this.landing = new THREE.Vector3(mid.x + out.x * this.hay.fallOut, 0, mid.z + out.z * this.hay.fallOut);
      this.landing.y = this.world.heightAt(this.landing.x, this.landing.z);
      this.fallOut = out;
      data.phase = 'fall';
      this.rig.play('Idle', { fade: 0.15 });
      this.rig.legSpread = 0;
      this.freeTrailerSlot();
      this.afterClimb = null; // the next nudge finds her on her feet
      this.hayFell = true;
    },
    update(dt, data) {
      const p = this.hay;
      const side = data.side ?? NaN;
      const roll = (k: number) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), side * (Math.PI / 2) * k);
      const yawQ = new THREE.Quaternion().setFromAxisAngle(UP, this.heading);
      if (data.phase === 'fall') {
        const t = Math.min(1, this.fsm.time / p.fallSeconds);
        const k = smooth(t);
        this.root.position.lerpVectors(this.startPos, this.landing, k);
        // Over the edge in an arc: up a touch, then down.
        this.root.position.y += Math.sin(Math.PI * k) * 0.25;
        this.root.position.y = Math.max(this.root.position.y, this.landing.y + 0.18 * k);
        this.root.quaternion.copy(yawQ).multiply(roll(k));
        if (t >= 1) {
          data.phase = 'lie';
          data.lieFor = p.lieSeconds * (0.8 + this.chance('hayFall')() * 0.4);
          this.hayLanded = true;
        }
        return;
      }
      if (data.phase === 'lie') {
        this.root.position.copy(this.landing);
        this.root.position.y = this.landing.y + 0.18;
        this.root.quaternion.copy(yawQ).multiply(roll(1));
        data.lieFor = (data.lieFor ?? NaN) - dt;
        if (data.lieFor <= 0) {
          data.phase = 'rise';
          data.riseAt = this.fsm.time;
        }
        return;
      }
      const t = Math.min(1, (this.fsm.time - (data.riseAt ?? NaN)) / p.riseSeconds);
      const k = smooth(t);
      this.root.position.copy(this.landing);
      this.root.position.y = this.landing.y + 0.18 * (1 - k);
      this.root.quaternion.copy(yawQ).multiply(roll(1 - k));
      if (t >= 1) {
        this.root.rotation.set(0, this.heading, 0);
        this.setColliderEnabled(true);
        this.hayLanded = false;
        this.fsm.transition('idle', { facing: this.heading });
      }
    },
  },
};

/** Leaving: off the seat and down beside it, run back through the move she got on with, then she's stood about. */
export function finishClimbDown(c: HayGirl, data: GirlData, dt: number): void {
  if (!data.fromWorld) {
    data.fromWorld = true;
    c.hayPivot?.rotation.set(0, 0, 0);
    attachKeepingSize(c.scene, c.root);
    const e = new THREE.Euler().setFromQuaternion(c.root.quaternion, 'YXZ');
    c.heading = e.y;
    c.root.rotation.set(0, e.y, 0);
    c.beginBoardMove(-1);
    return;
  }
  if (!c.stepMove(dt)) return;
  c.endMove();
  c.movingSeatPose = null;
  c.setColliderEnabled(true);
  const slot = needs(c.traSlot, 'seat');
  const facing = needs(c.trailer, 'thing to ride on').standPoint(slot.side, slot).facing;
  c.freeTrailerSlot();
  c.fsm.transition('idle', { facing });
  const next = c.afterClimb; // called away from the seat (recallPlan.js): on her way now she's on the ground
  c.afterClimb = null;
  next?.();
}
