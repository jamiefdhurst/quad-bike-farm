import * as THREE from 'three';
import { solveTwoBone, rotateBoneWorld } from './armIK.ts';
import { ControlHands, CONTROLS, controlPose, handFor, DEFAULT_CONTROL_HANDS_PARAMS, type Control, type ControlPose } from './controlHands.ts';
import { ridesAstride, ridingNow, type RidingQuad } from './ridingPose.ts';
import type { CharacterRig } from './characterRig.ts';
import type { Chances } from '../core/random.ts';

// Her hands and feet on the controls (#193, was TODO 302), as Companion methods mixed in by companion.js: each frame controlHands.js
// says which control her hand, her left foot and her eyes are on, and this reaches the limb to the part on the model (its name in
// CONTROLS, or where it would be on a quad without it). Runs as a rig poser after her hands go to the grips, so a hand that leaves the
// bars for the key or the choke goes from there and back. Only on a quad she sits astride or stands beside: a cab, a car and the
// tractor keep their own (carFeet.js, the reach in at the door).

const smooth = (t: number): number => t * t * (3 - 2 * t);
const PEG = new THREE.Vector3(0.15, -0.012, 0.075); // the Farm 300's shift lever's peg, from its boss (farm300Detail.js addShiftLever)
const _part = new THREE.Vector3();
const _off = new THREE.Vector3();
const _local = new THREE.Vector3();
const _target = new THREE.Vector3();
const _pole = new THREE.Vector3();
const _joint = new THREE.Vector3();
const _end = new THREE.Vector3();
const _axis = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _rootQ = new THREE.Quaternion();
const _modelQ = new THREE.Quaternion();
const _footQ = new THREE.Quaternion();
const _parentQ = new THREE.Quaternion();
const AXIS_X = new THREE.Vector3(1, 0, 0);

/** A control by name (CONTROLS): every name asked for is one of them. */
function controlOf(name: string): Control {
  const c = CONTROLS[name];
  if (!c) throw new TypeError(`no control called ${name}`);
  return c;
}

/** How a limb goes to a control (controlPose): every control asked for has one. */
function poseOf(control: string, t: number, dir: string | null, side?: number): ControlPose {
  const pose = controlPose(control, t, dir, side);
  if (!pose) throw new TypeError(`no way of working ${control}`);
  return pose;
}

/** A bone's parent: every bone of hers has one. */
function parentOf(o: THREE.Object3D): THREE.Object3D {
  if (!o.parent) throw new TypeError(`${o.name} has no parent`);
  return o.parent;
}

/** What finding a pull-cord's handle reads of a quad, and keeps on it. */
interface CordQuad {
  engine?: { params?: { pullStart?: unknown, noStarter?: unknown, kickStart?: unknown } | null, starterDead?: boolean } | null;
  model?: THREE.Object3D;
  cordAt?: THREE.Vector3 | null;
}

/** What measuring a vehicle's low outline reads of it, and keeps on it. */
interface EdgeQuad {
  model: THREE.Object3D;
  lowEdges?: Map<number, number>;
  proxy?: THREE.Object3D | null;
  groundOffset?: number;
}

/** The quad her hands and feet work, as this reads it and what it keeps on it. */
interface ControlQuad extends RidingQuad, EdgeQuad {
  controlParts?: Record<string, THREE.Object3D | null>;
  engine?: { params?: { kickStart?: unknown, pullSeconds?: number } | null } | null;
  cordBy?: object | null;
  cordDrawn?: THREE.Mesh;
  choke?: number;
  manual?: boolean;
  drivetrain: { gear?: number };
  forwardSpeed?: number;
  localToWorld(x: number, y: number, z: number): THREE.Vector3;
}

/** A starting attempt, as her hands read it. */
interface CtlAttempt { events: string[], done?: boolean, phase?: string, pulling?: boolean, timer?: number, starter?: unknown }

/** Her hand on a control: which hand, which way her arm and the part's side are, and the move. */
interface CtlHand { name: string, arm: number, side: number, control: string, t: number, dir: string | null }

/** Her foot on a control. */
interface CtlFoot { control: string, t: number, dir: string | null }

/**
 * Where a quad's pull-cord handle, or its kickstart's pedal, is in its own frame, if a girl who would pull it (`willPull`: her startPullWhenFlat, or no starter at
 * all) will have to (no starter, or a battery too flat to turn it) and the model has one standing out to a side; else null. Where she
 * stands to start it (Companion.startPoint). The handle's place is found once per quad.
 */
export function pullCordAt(quad: CordQuad | null | undefined, willPull = true): THREE.Vector3 | null | undefined {
  const e = quad?.engine;
  if (!e?.params?.pullStart || !quad?.model) return null;
  if (!(e.params.noStarter || (e.starterDead && willPull))) return null;
  if (!('cordAt' in quad)) {
    const model = quad.model;
    const part = controlOf(e.params.kickStart ? 'kick' : 'cord').parts.map((n) => model.getObjectByName(n)).find(Boolean);
    model.updateMatrixWorld(true);
    const at = part ? model.worldToLocal(part.getWorldPosition(new THREE.Vector3())) : null;
    quad.cordAt = at && Math.abs(at.x) > 0.08 ? at : null;
  }
  return quad.cordAt;
}

/**
 * How far out from its middle a vehicle reaches at `z` (its own frame), counting only what is below 0.55 m, where her shins and feet would
 * meet it: the wheels, the footboards, a mower's deck. Measured once per vehicle from its meshes' bounds, in 0.1 m slices along it.
 */
export function lowEdge(quad: EdgeQuad, z: number): number {
  if (!quad.lowEdges) {
    const slices = new Map<number, number>();
    const box = new THREE.Box3();
    const toModel = new THREE.Matrix4();
    quad.model.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(quad.model.matrixWorld).invert();
    quad.model.traverse((o) => {
      // Its own body as built: not the proxy, a girl sat on it (skinned), the drawn cord or light (beams, glass, smoke), whether or not the
      // far-detail level has hidden a part just now.
      if (!(o instanceof THREE.Mesh) || !o.geometry || o instanceof THREE.SkinnedMesh || o === quad.proxy || o.name === 'cordDrawn') return;
      const material: unknown = o.material;
      if (material instanceof THREE.Material && material.transparent) return; // a list of materials was never looked into
      const geometry: THREE.BufferGeometry = o.geometry;
      if (!geometry.boundingBox) geometry.computeBoundingBox();
      const bounds = geometry.boundingBox;
      if (!bounds) return; // never: computed just now
      box.copy(bounds).applyMatrix4(toModel.multiplyMatrices(inv, o.matrixWorld));
      if (box.min.y > (quad.groundOffset ?? 0) + 0.55 || box.isEmpty()) return; // the model's y = groundOffset is the ground
      const wide = Math.max(Math.abs(box.min.x), Math.abs(box.max.x));
      for (let i = Math.floor(box.min.z / 0.1); i <= Math.floor(box.max.z / 0.1); i++) slices.set(i, Math.max(slices.get(i) ?? 0, wide));
    });
    quad.lowEdges = slices;
  }
  return quad.lowEdges.get(Math.floor(z / 0.1)) ?? 0;
}

/**
 * The middle of what a part draws, in its own frame: a group's origin may be nowhere near its meshes (the Farm 300's dash group is
 * well forward of the dash on its nacelle, and her hand went to the air over the rack). Measured once and kept on the part.
 */
function drawnMiddle(part: THREE.Object3D): THREE.Vector3 {
  const kept: unknown = part.userData.ctlMiddle;
  if (kept instanceof THREE.Vector3) return kept;
  part.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(part);
  const middle = box.isEmpty() ? new THREE.Vector3() : part.worldToLocal(box.getCenter(new THREE.Vector3()));
  part.userData.ctlMiddle = middle;
  return middle;
}

/** Where a cord's handle rests on its quad, once she has had it out. */
function cordRestOf(part: THREE.Object3D): THREE.Vector3 | null {
  const rest: unknown = part.userData.cordRest;
  return rest instanceof THREE.Vector3 ? rest : null;
}

/** What the mixin adds to her. */
export interface ControlHandsMixin {
  readonly controlHandsP: typeof DEFAULT_CONTROL_HANDS_PARAMS;
  controlAttempt(): CtlAttempt | null;
  controlPoint(q: ControlQuad, control: string, out: THREE.Vector3): THREE.Vector3;
  controlsText(): string;
  poseControlHands(dt: number): void;
  drawCord(q: ControlQuad, hand: THREE.Object3D | null): void;
  letGoCord(): void;
  reachControlHand(q: ControlQuad, h: CtlHand, k: number): void;
  stoopTo(target: THREE.Vector3, arm: number, k: number): void;
  undoStoop(): void;
  reachControlToe(q: ControlQuad, f: CtlFoot, k: number): void;
}

/** The girl the methods are mixed into, as they read her. */
interface ControlHandsGirl extends ControlHandsMixin {
  chance: Chances;
  ground?: { controls?: typeof DEFAULT_CONTROL_HANDS_PARAMS } | null;
  quad: ControlQuad | null;
  fsm: { is(...states: string[]): boolean };
  attempt: CtlAttempt | null;
  drive?: { attempt?: CtlAttempt | null } | null;
  motoRide?: unknown;
  stranded?: unknown;
  controlHands?: ControlHands;
  ctlEvents?: string[] | null;
  ctlHand?: CtlHand | null;
  ctlHandK?: number;
  ctlFoot?: CtlFoot | null;
  ctlFootK?: number;
  ctlStoop?: { from: THREE.Vector3, to: THREE.Vector3, on: boolean };
  cordQuad?: ControlQuad | null;
  root: THREE.Object3D;
  rig: Pick<CharacterRig, 'bones' | 'rotateAboutRootAxis'>;
  attend(point: { x: number, y: number, z: number }, opts?: { weight?: number, seconds?: number }): void;
}

export const controlHandsMethods: ControlHandsMixin & ThisType<ControlHandsGirl> = {
  /** Her tuning: the game's shared copy (girlGround.js), or the defaults in a test. */
  get controlHandsP() {
    return this.ground?.controls ?? DEFAULT_CONTROL_HANDS_PARAMS;
  },

  /** The starting attempt she is in, if it is on a quad she works with her own hands: stood beside it, or sat astride it. */
  controlAttempt() {
    const q = this.quad;
    if (!q || q.tractor || q.driverStand || q.car) return null;
    if (this.fsm.is('starting')) return this.attempt;
    if (this.fsm.is('driving') && (ridesAstride(this, q) || q.unit?.spec.mower)) return this.drive?.attempt ?? null; // the mower's key and choke are in reach of its seat
    return null;
  },

  /** Where a control is in the world, from the part on the model or, on a quad without it, its place in CONTROLS. Sets `out`. */
  controlPoint(q, control, out) {
    const parts = (q.controlParts ??= {});
    if (!(control in parts)) parts[control] = controlOf(control).parts.map((n) => q.model.getObjectByName(n)).find(Boolean) ?? null;
    const part = parts[control];
    if (part && control === 'gearLever') return part.localToWorld(out.copy(PEG));
    const rest = part ? cordRestOf(part) : null;
    if (part && rest) return parentOf(part).localToWorld(out.copy(rest)); // where the handle rests, not where her hand has it
    if (part) return part.localToWorld(out.copy(drawnMiddle(part)));
    return out.copy(q.localToWorld(...controlOf(control).at));
  },

  /** What her hands and feet are on, in words (the panel and the console). */
  controlsText() {
    return this.controlHands?.describe() ?? 'nothing';
  },

  /** Each frame: what she is working, then her hand, toe and eyes to it. Runs as a rig poser. */
  poseControlHands(dt) {
    this.undoStoop();
    const hands = (this.controlHands ??= new ControlHands(this.controlHandsP, this.chance('controlHands')));
    const q = this.quad;
    const a = this.controlAttempt();
    // Only this update's events: the attempt makes a new list each step.
    const events = a && a.events !== this.ctlEvents ? a.events : [];
    this.ctlEvents = a?.events ?? null;
    const astride = !!q && ridingNow(this);
    hands.update(dt, {
      attempt: a,
      events,
      choke: q?.choke,
      gear: astride && q.manual ? q.drivetrain.gear : null,
      driving: astride && !a,
      speed: astride ? Math.abs(q.forwardSpeed ?? 0) : 0,
      kick: !!q?.engine?.params?.kickStart,
      kickSeconds: q?.engine?.params?.pullSeconds,
    });
    if (!q?.model) return;
    // Nothing on a control and nothing easing off one: no work this frame.
    if (!hands.hand && !hands.foot && !hands.eyes && (this.ctlHandK ?? 0) < 0.01 && (this.ctlFootK ?? 0) < 0.01) {
      this.ctlHand = this.ctlFoot = null;
      this.letGoCord();
      return;
    }
    q.model.updateMatrixWorld(true);
    q.model.getWorldQuaternion(_modelQ);
    this.root.getWorldQuaternion(_rootQ);

    // Her eyes to the dash.
    if (hands.eyes) this.attend(this.controlPoint(q, 'dash', _part), { weight: this.controlHandsP.dashWeight, seconds: 0.1 });

    // A hand to the key, the starter, the choke or the cord.
    const h = hands.hand;
    if (h) {
      const at = this.controlPoint(q, h.control, _part);
      const x = q.model.worldToLocal(_local.copy(at)).x; // the part's side of the vehicle, which way the cord comes out
      // Sat astride, her hand on the part's side; stood beside it, the hand on her side nearer it (+x is her left).
      const mine = this.fsm.is('starting') ? this.root.worldToLocal(_local.copy(at)).x : x;
      this.ctlHand = { name: handFor(mine), arm: mine > 0.02 ? 1 : -1, side: x > 0.02 ? 1 : -1, control: h.control, t: h.t, dir: h.dir };
    }
    this.ctlHandK = (this.ctlHandK ?? 0) + ((h ? 1 : 0) - (this.ctlHandK ?? 0)) * Math.min(1, dt * 8);
    if (this.ctlHand && this.ctlHandK > 0.01) this.reachControlHand(q, this.ctlHand, smooth(Math.min(1, this.ctlHandK)));
    else if (!h) this.ctlHand = null;
    // The cord's handle in her hand while she holds or yanks it, the cord drawn out behind it; back in its place when she lets go.
    const holder = h?.control === 'cord' && this.ctlHandK > 0.5 ? this.ctlHand : null; // set just above while her hand is on it
    this.drawCord(q, holder ? this.rig.bones[`${holder.name}Hand`] : null);

    // Her left toe to the gear lever, or her right boot on the kickstart.
    const f = hands.foot;
    if (f) this.ctlFoot = { control: f.control, t: f.t, dir: f.dir };
    this.ctlFootK = (this.ctlFootK ?? 0) + ((f ? 1 : 0) - (this.ctlFootK ?? 0)) * Math.min(1, dt * 10);
    if (this.ctlFoot && this.ctlFootK > 0.01) this.reachControlToe(q, this.ctlFoot, smooth(Math.min(1, this.ctlFootK)));
    else if (!f) this.ctlFoot = null;
  },

  /**
   * Puts the quad's cord handle in `hand` (a bone), with the cord drawn from where the handle rests to it, or with `hand` null puts it back
   * and winds the cord in. Nothing else moves the handle: yours stays put when you pull it, as it always has.
   */
  drawCord(q, hand) {
    if (!hand) return this.letGoCord();
    const part = q.controlParts?.cord;
    if (!part?.parent) return;
    const holder = part.parent;
    if (this.cordQuad && this.cordQuad !== q) this.letGoCord(); // she has moved on to another vehicle mid-pull
    if (q.cordBy && q.cordBy !== this) return; // the other girl has it
    q.cordBy = this;
    this.cordQuad = q;
    const rest = cordRestOf(part) ?? part.position.clone();
    part.userData.cordRest = rest;
    let cord = q.cordDrawn;
    if (!cord) {
      cord = q.cordDrawn = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 1, 6).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: 0x2a2a28, roughness: 0.8 }));
      cord.name = 'cordDrawn';
      holder.add(cord);
    }
    // The handle in her fist: a little past her wrist along her hand.
    hand.getWorldPosition(_end);
    parentOf(hand).getWorldPosition(_joint); // her forearm: the fist is on along the line from it
    _end.add(_off.subVectors(_end, _joint).normalize().multiplyScalar(0.06));
    const at = holder.worldToLocal(_end);
    part.position.copy(at);
    part.updateMatrixWorld(true);
    const len = at.distanceTo(rest);
    cord.visible = len > 0.01;
    cord.position.copy(rest);
    cord.quaternion.setFromUnitVectors(_axis.set(0, 1, 0), _off.subVectors(at, rest).normalize());
    cord.scale.set(1, Math.max(len, 1e-3), 1);
    cord.updateMatrixWorld(true);
  },

  /** Puts back the cord she has out, if she has one (only hers: the other girl may be pulling one on the same quad), and winds it in. */
  letGoCord() {
    const q = this.cordQuad;
    if (!q) return;
    this.cordQuad = null;
    if (q.cordBy !== this) return;
    q.cordBy = null;
    const part = q.controlParts?.cord;
    const rest = part ? cordRestOf(part) : null;
    if (part && rest) {
      part.position.copy(rest);
      part.updateMatrixWorld(true);
    }
    if (q.cordDrawn) q.cordDrawn.visible = false;
  },

  /** Reaches one hand to the control, through the move controlPose says, blended by `k`. */
  reachControlHand(q, h, k) {
    const b = this.rig.bones;
    const arm = b[`${h.name}Arm`];
    const fore = b[`${h.name}ForeArm`];
    const hand = b[`${h.name}Hand`];
    if (!arm || !fore || !hand) return;
    const pose = poseOf(h.control, h.t, h.dir, h.side);
    const reach = k * pose.reach;
    if (reach < 0.01) return;
    this.controlPoint(q, h.control, _target).add(_off.fromArray(pose.offset).applyQuaternion(_modelQ));
    // Stood beside it, she steps in to one out of reach and crouches and bends to a low one (the cord, a choke on the carb).
    if (this.fsm.is('starting')) this.stoopTo(_target, h.arm, reach);
    // Elbow out to her side and down, as you reach for something low in front of you.
    arm.getWorldPosition(_pole).add(_off.set(h.arm * 0.35, -0.3, -0.15).applyQuaternion(_rootQ));
    solveTwoBone(arm, fore, hand, _target, _pole, reach);
    // The key turning: her hand about her forearm.
    if (pose.twist) {
      hand.getWorldPosition(_end);
      fore.getWorldPosition(_joint);
      _axis.subVectors(_end, _joint).normalize();
      rotateBoneWorld(hand, _q.setFromAxisAngle(_axis, pose.twist * -h.arm), reach);
    }
  },

  /**
   * Stood beside the quad: a step in towards `target` (world) if it is out of reach in front of her, her knees bent to get down to a low
   * one, her feet put back on the ground under her, and the rest from the waist. `arm` is the side of the hand (+1 her left).
   */
  stoopTo(target, arm, k) {
    const b = this.rig.bones;
    const hips = b.Hips;
    if (!hips?.parent) return;
    const t = this.root.worldToLocal(_local.copy(target));
    // In front of her, the part about a forearm's length past her hip on its side; down, as far as it is under where her hand hangs.
    const dz = Math.max(0, Math.min(0.6, t.z - 0.38));
    const wantX = t.x - arm * 0.18;
    const dx = Math.abs(wantX) > 0.12 ? Math.max(-0.35, Math.min(0.35, wantX - Math.sign(wantX) * 0.12)) : 0;
    const drop = Math.max(0, Math.min(0.38, (0.75 - t.y) * 0.65));
    if (dz < 1e-3 && Math.abs(dx) < 1e-3 && drop < 1e-3) return;
    const feet = ['Left', 'Right'].map((side) => b[`${side}Foot`]?.getWorldPosition(new THREE.Vector3()) ?? null);
    const step = _off.set(dx, 0, dz).multiplyScalar(k).applyQuaternion(_rootQ);
    // Never in over the vehicle: her feet stop 0.1 m short of its outline at shin height, whatever stands out there (the mower's deck).
    const q = this.quad;
    if (q?.model) {
      const inv = _q.copy(_modelQ).invert();
      const v = _part.copy(step).applyQuaternion(inv);
      for (const f of feet) {
        if (!f) continue;
        const at = q.model.worldToLocal(_local.copy(f));
        const side = Math.sign(at.x) || 1;
        const edge = lowEdge(q, at.z + v.z) + 0.1;
        // In towards the middle only as far as the edge, and not at all if she is already within it.
        if (side > 0) v.x = Math.max(v.x, Math.min(edge - at.x, 0));
        else v.x = Math.min(v.x, Math.max(-edge - at.x, 0));
      }
      step.copy(v.applyQuaternion(_modelQ));
    }
    const stoop = (this.ctlStoop ??= { from: new THREE.Vector3(), to: new THREE.Vector3(), on: false });
    stoop.from.copy(hips.position);
    hips.getWorldPosition(_joint).add(step);
    _joint.y -= drop * k;
    hips.position.copy(hips.parent.worldToLocal(_joint));
    hips.updateMatrixWorld(true);
    stoop.to.copy(hips.position);
    stoop.on = true;
    // Her feet a step in with her, flat where they were, knees forward and a little out.
    for (const [i, side] of ['Left', 'Right'].entries()) {
      const foot = feet[i];
      if (!foot || !b[`${side}UpLeg`]) continue;
      _end.copy(foot).add(step);
      b[`${side}UpLeg`].getWorldPosition(_pole).add(_axis.set(i === 0 ? 0.2 : -0.2, 0, 1).applyQuaternion(_rootQ));
      solveTwoBone(b[`${side}UpLeg`], b[`${side}Leg`], b[`${side}Foot`], _end, _pole, 1);
    }
    // And the rest from the waist: bent over a little at a time until her shoulder is within her arm's length of it (her arms are short).
    const shoulder = b[arm > 0 ? 'LeftArm' : 'RightArm'];
    const fore = b[arm > 0 ? 'LeftForeArm' : 'RightForeArm'];
    const hand = b[arm > 0 ? 'LeftHand' : 'RightHand'];
    if (!shoulder || !fore || !hand) return;
    const length = shoulder.getWorldPosition(_joint).distanceTo(fore.getWorldPosition(_end)) + _end.distanceTo(hand.getWorldPosition(_pole));
    for (let i = 0; i < 11 && shoulder.getWorldPosition(_joint).distanceTo(target) > length * 0.95; i++) {
      this.rig.rotateAboutRootAxis(i % 2 ? b.Spine1 : b.Spine, AXIS_X, 0.16 * k);
    }
  },

  /** Takes last frame's stoop off her hips if nothing has set them since (a clip with no track for them leaves them where they were put). */
  undoStoop() {
    const s = this.ctlStoop;
    if (!s?.on) return;
    s.on = false;
    const hips = this.rig.bones.Hips;
    if (hips && hips.position.distanceToSquared(s.to) < 1e-12) hips.position.copy(s.from);
  },

  /** Reaches her left foot to the gear lever's peg, toe under it or on it, or her right one to the kickstart's pedal, blended by `k`. */
  reachControlToe(q, f, k) {
    const b = this.rig.bones;
    const left = f.control !== 'kick';
    const upper = left ? b.LeftUpLeg : b.RightUpLeg;
    const lower = left ? b.LeftLeg : b.RightLeg;
    const foot = left ? b.LeftFoot : b.RightFoot;
    if (!upper || !lower || !foot) return;
    const pose = poseOf(f.control, f.t, f.dir, left ? 1 : -1);
    const reach = k * pose.reach;
    if (reach < 0.01) return;
    // The peg, and her ankle behind it by the length of her foot: the toe is what touches it.
    this.controlPoint(q, f.control, _target).add(_off.fromArray(pose.offset).applyQuaternion(left ? _modelQ : _rootQ));
    upper.getWorldPosition(_pole).add(_off.set(left ? 0.25 : -0.25, 0, 1).applyQuaternion(_rootQ)); // knee forward and a little out
    foot.getWorldQuaternion(_footQ); // flat on the board, as the riding pose left it
    solveTwoBone(upper, lower, foot, _target, _pole, reach);
    // Flat as it was, then the toe tipped up under the peg or down on it, about her side-to-side axis (a turn about +x tips it down).
    _axis.set(1, 0, 0).applyQuaternion(_rootQ);
    _q.setFromAxisAngle(_axis, -(pose.toe ?? NaN)).multiply(_footQ);
    parentOf(foot).getWorldQuaternion(_parentQ).invert();
    foot.quaternion.slerp(_parentQ.multiply(_q), reach);
    foot.updateMatrixWorld(true);
  },
};
