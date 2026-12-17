import * as THREE from 'three';
import { solveTwoBone, orientHand } from './armIK.ts';
import { cupLift, patStroke, steamParams } from './steam.ts';
import { GRIPS, type Grip } from './grips.ts';
import { ARMS, gripInWorld, holdWith, type GripRig, type WorldGrip } from './companionGrip.ts';
import type { CharacterRig } from './characterRig.ts';
import type { Quad } from '../vehicle/quad.ts';

// Her hands on something at a sit-down moment (steam.js says when). As Companion methods, mixed in by companion.js:
//  - a mug of tea in both hands at her chest, lifted to drink now and then, while she sits at the flask, and the flask itself in both
//    hands while she pours (#198);
//  - a hand laid flat on the tank and patted, when Jess tells a quad that won't start to come on.

const smooth = (t: number): number => t * t * (3 - 2 * t);
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _target = new THREE.Vector3();
const _pole = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _palm = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _tilt = new THREE.Quaternion();
const _box = new THREE.Box3();
const AXIS_X = new THREE.Vector3(1, 0, 0);
const _mid = new THREE.Vector3();
const _shift = new THREE.Vector3();
const _out = new THREE.Vector3();
const _held: WorldGrip = { at: new THREE.Vector3(), fingers: new THREE.Vector3(), palm: new THREE.Vector3(), curl: 0 };
const PAT_SECONDS = 1.7;
const HOLD: [number, number, number] = [0, -0.12, 0.3]; // her local frame, from her chest bone: the middle of the mug or flask held in both hands, her wrists
// a hand's reach behind it (#198)
const MOUTH: [number, number, number] = [0, -0.1, 0.14]; // from her head bone: the mug at her lips
const POUR_TILT = 0.45; // radians the flask is tipped forward to pour

/** The grips of each thing she can hold, by its kind. */
const GRIPS_OF: Record<string, { hands: Grip[] } | undefined> = GRIPS;

/** A mug (or the flask) in both hands: how long she has had it and how far her hands are round it. */
export interface Cup { mug: THREE.Object3D, kind: string, t: number, k: number }

/** A pat on a tank: how far through, and the quad. */
export interface Pat { t: number, quad: Quad }

/** What the mixin adds to her. */
export interface CuppingMixin {
  startCup(mug: THREE.Object3D, kind?: string): boolean;
  stopCup(): THREE.Object3D | null;
  readonly drinking: boolean;
  poseCupping(dt: number): void;
  patTank(): boolean;
  tankTop(quad: Quad, out: THREE.Vector3): THREE.Vector3 | null;
  posePatting(dt: number): void;
}

/** The girl the methods are mixed into, as they read her. */
interface CuppingGirl extends CuppingMixin {
  cup: Cup | null;
  pat: Pat | null;
  scene: THREE.Object3D;
  root: THREE.Object3D;
  quad: Quad;
  attempt?: unknown;
  drive?: { attempt?: unknown } | null;
  restPhase?: string | null;
  fsm: { is(...states: string[]): boolean };
  rig: GripRig & Pick<CharacterRig, 'rotateAboutRootAxis'>;
  attend(point: { x: number, y: number, z: number }, opts?: { weight?: number, seconds?: number }): void;
}

export const cuppingMethods: CuppingMixin & ThisType<CuppingGirl> = {
  /** She takes this mug in both hands (it is poured, she is sat down), or the flask (`kind` 'flask') to pour from. */
  startCup(mug, kind = 'cup') {
    if (this.cup) return false;
    this.scene.attach(mug);
    mug.position.copy(this.root.position); // until her hands have come round it
    this.cup = { mug, kind, t: 0, k: 0 };
    return true;
  },

  /** Lets go of the mug, and returns it for the caller to put somewhere or take away. */
  stopCup() {
    const mug = this.cup?.mug ?? null;
    this.cup = null;
    return mug;
  },

  /** Whether the mug is up at her mouth now. */
  get drinking() {
    return !!this.cup && this.cup.kind === 'cup' && cupLift(this.cup.t, steamParams).drinking;
  },

  /**
   * Both hands round the mug at her chest, lifting it to her mouth to drink, or round the flask tipped forward to pour: the wrists aimed
   * by its grips (grips.js) so her hands close on it, and it put where they did. Runs as a rig poser.
   */
  poseCupping(dt) {
    const c = this.cup;
    if (!c) return;
    const sat = this.fsm.is('resting') && this.restPhase === 'sat';
    c.k += ((sat ? 1 : 0) - c.k) * Math.min(1, dt * 3);
    c.mug.visible = c.k >= 0.01; // only while her hands are round it, never left in the air where they were
    if (c.k < 0.01) return;
    const k = smooth(Math.min(1, c.k));
    if (sat) c.t += dt;
    const flask = c.kind === 'flask';
    const { lift, drinking } = flask ? { lift: 0, drinking: false } : cupLift(c.t, steamParams);
    const b = this.rig.bones;
    const chest = b.Spine2 ?? b.Spine1;
    if (!chest || !b.Head) return;
    this.root.updateMatrixWorld(true);
    // Where the middle of her hold is, in her frame: at her chest, or at her lips.
    this.root.worldToLocal(chest.getWorldPosition(_a)).add(_b.set(...HOLD));
    this.root.worldToLocal(b.Head.getWorldPosition(_target)).add(_b.set(...MOUTH));
    _a.lerp(_target, lift);
    if (drinking) this.attend(this.root.localToWorld(_target.set(0, _a.y + 0.1, 1.5)), { weight: 0.5, seconds: 0.5 });
    const tilt = flask ? POUR_TILT * smooth(Math.min(1, c.t / 1.5)) : -0.75 * lift; // the flask's top away from her to pour, the mug's to her lips
    this.root.localToWorld(_a);
    this.root.getWorldQuaternion(_q);
    c.mug.quaternion.copy(_q).multiply(_tilt.setFromAxisAngle(AXIS_X, tilt));
    // The thing placed so the middle of its grips is there.
    const grips = GRIPS_OF[c.kind];
    if (!grips) throw new TypeError(`no grips for holding ${c.kind}`);
    const hands = grips.hands;
    _mid.set(0, 0, 0);
    for (const h of hands) _mid.add(_b.fromArray(h.at));
    _mid.divideScalar(hands.length).applyQuaternion(c.mug.quaternion);
    c.mug.position.copy(_a).sub(_mid);
    // Each hand onto its grip, the elbows out and down; then the thing moved by however far the hands fell short, on the average.
    _shift.set(0, 0, 0);
    for (const h of hands) {
      const a = ARMS[h.side];
      if (!b[a.arm]) continue;
      gripInWorld(h, c.mug.position, c.mug.quaternion, _held);
      b[a.arm].getWorldPosition(_pole);
      _pole.add(_b.set(h.side * 0.25, -0.4, -0.05).applyQuaternion(_q));
      holdWith(this.rig, h.side, _held, _pole, k, _out);
      _shift.add(_out.sub(_held.at));
    }
    c.mug.position.addScaledVector(_shift, k / hands.length);
  },

  /** She lays her right hand flat on the tank and pats it, three times. Only while a quad is being started. Returns whether she did. */
  patTank() {
    const q = this.attempt ? this.quad : this.drive?.attempt ? this.quad : null;
    if (!q || this.pat) return false;
    this.pat = { t: 0, quad: q };
    return true;
  },

  /** The tank's top, in the world, or null when the model has none to find. */
  tankTop(quad, out) {
    const tank = quad.model?.getObjectByName('tank');
    if (!tank) return null;
    quad.model.updateMatrixWorld(true);
    _box.setFromObject(tank);
    return _box.isEmpty() ? null : out.set((_box.min.x + _box.max.x) / 2, _box.max.y, (_box.min.z + _box.max.z) / 2);
  },

  /** Her right hand down flat on the tank and up again, leaning in a little. Runs as a rig poser. */
  posePatting(dt) {
    const p = this.pat;
    if (!p) return;
    p.t += dt / PAT_SECONDS;
    if (p.t >= 1 || !this.tankTop(p.quad, _target)) {
      this.pat = null;
      return;
    }
    const b = this.rig.bones;
    if (!b.RightArm) return;
    const { press, reach } = patStroke(p.t, 3);
    const rig = this.rig;
    rig.rotateAboutRootAxis(b.Spine, AXIS_X, 0.18 * reach);
    // The palm lands on the metal and lifts a few centimetres between pats.
    _target.y += 0.045 * (1 - press) * reach + 0.035 * (1 - reach);
    b.RightArm.getWorldPosition(_pole);
    _pole.add(_b.set(-0.3, -0.3, 0).applyQuaternion(this.root.getWorldQuaternion(_q)));
    solveTwoBone(b.RightArm, b.RightForeArm, b.RightHand, _target, _pole, smooth(Math.min(1, reach * 2)));
    if (b.RightHandIndex1 && b.RightHandThumb1) {
      _dir.set(Math.sin(p.quad.yaw), 0, Math.cos(p.quad.yaw));
      _palm.set(0, -1, 0);
      orientHand(b.RightHand, b.RightHandIndex1, b.RightHandThumb1, _dir, _palm, -1, reach);
    }
  },
};
