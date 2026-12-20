import * as THREE from 'three';
import { PillionDynamics } from './pillionDynamics.ts';
import { DEFAULT_PILLION_PARAMS } from './pillionParams.ts';
import { solveTwoBone, orientHand } from './armIK.ts';
import type { At } from './attention.ts';
import type { Chances } from '../core/random.ts';

const AXIS_X = new THREE.Vector3(1, 0, 0);
const AXIS_Y = new THREE.Vector3(0, 1, 0);
const AXIS_Z = new THREE.Vector3(0, 0, 1);
const smooth = (t: number): number => t * t * (3 - 2 * t);
const clamp = THREE.MathUtils.clamp;
// How a bend of the back is shared down the spine.
const SPINE = [
  ['Spine', 0.4],
  ['Spine1', 0.35],
  ['Spine2', 0.25],
] as const;
const SIDES = [
  { side: 1, arm: 'LeftArm', fore: 'LeftForeArm', hand: 'LeftHand', finger: 'LeftHandIndex1', thumb: 'LeftHandThumb1', clavicle: 'LeftShoulder', grip: 'pillionGripLeft' },
  { side: -1, arm: 'RightArm', fore: 'RightForeArm', hand: 'RightHand', finger: 'RightHandIndex1', thumb: 'RightHandThumb1', clavicle: 'RightShoulder', grip: 'pillionGripRight' },
];
// Where her head goes while riding behind you: [yaw, pitch, lean], with yaw and lean
// mirrored for the side. Lean tips her upper body over so she can see past you.
const GLANCES: Record<string, number[]> = {
  ahead: [0, 0, 0],
  overShoulder: [0.32, 0.12, 0.13],
  around: [1.0, 0.0, 0.03],
  down: [0.35, -0.3, 0.02],
};
const GLANCE_LIST = ['overShoulder', 'overShoulder', 'around', 'around', 'down', 'ahead'];

const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _s = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _target = new THREE.Vector3();
const _pole = new THREE.Vector3();
const _fingers = new THREE.Vector3();
const _palm = new THREE.Vector3();
const _hugFingers = new THREE.Vector3();
const _gripFingers = new THREE.Vector3();

/** You in front of her as she reads you: whether you're looking back at her, and where your eyes are. */
export interface PillionRider {
  lookBack?: number;
  vehicle?: { cameraAnchor?: THREE.Object3D | null } | null;
  lookBackOffset(out: THREE.Vector3): THREE.Vector3;
}

/** The quad she rides pillion on, as her pose reads it. */
export interface PillionQuad {
  rider?: PillionRider | null;
  model: THREE.Object3D;
  pillionAnchor: THREE.Object3D | null;
  forwardSpeed: number;
  physics: { body: { linvel(): { x: number, y: number, z: number }, angvel(): { x: number, y: number, z: number } } };
}

/** Her rig as the pose turns it. */
export interface PillionRig {
  root: THREE.Object3D;
  bones: Partial<Record<string, THREE.Object3D>>;
  rotateAboutRootAxis(bone: THREE.Object3D | null | undefined, axis: THREE.Vector3, angle: number): void;
}

/** Her as the pose reads her: her rig and root, the quad she's on, her fidgets and how she sits. */
export interface PillionGirl {
  chance: Chances;
  rig: PillionRig;
  root: THREE.Object3D;
  quad: PillionQuad | null;
  fidgetTimer: number;
  fidget: { type: string, t: number, side: number } | null | undefined;
  sideAngle: number;
  params: { sideSaddleTwist: number };
}

/** One of her arms: its bones by name, where its hand is going in seat space and how firmly. */
interface PillionArm {
  side: number;
  arm: string;
  fore: string;
  hand: string;
  finger: string;
  thumb: string;
  clavicle: string;
  grip: string;
  pos: THREE.Vector3;
  weight: number;
  aim: number;
}

/** A quad's two grip anchors, and whether they are a strap. */
interface Grips { left: THREE.Object3D, right: THREE.Object3D, strap: boolean }

/** The seat she is sat on: the quad's pillion anchor, which every quad she rides pillion on has. */
function seatOf(quad: PillionQuad): THREE.Object3D {
  if (!quad.pillionAnchor) throw new TypeError('her quad has no pillion seat');
  return quad.pillionAnchor;
}

/** A bone she has, by name: one the pose turns without asking. */
function boneOf(rig: PillionRig, name: string): THREE.Object3D {
  const bone = rig.bones[name];
  if (!bone) throw new TypeError(`her rig has no ${name} bone`);
  return bone;
}

/**
 * Her body language sitting pillion: arms round your waist when you're in
 * front, hands on the rails (or her thighs) when you're not, leaning with the
 * quad, bobbing over bumps and looking about. Layered on top of the sitting
 * clip by the rig, after its own procedural offsets.
 *
 * Positions are worked out in the pillion anchor's space ("seat space"),
 * which is her root's parent: +X her left, +Y up, +Z forward.
 */
export class PillionPose {
  declare companion: PillionGirl;
  declare rig: PillionRig;
  declare params: typeof DEFAULT_PILLION_PARAMS;
  declare dynamics: PillionDynamics;
  declare active: boolean;
  declare attend: (At & { kind: string }) | null;
  declare weight: number;
  declare together: number;
  declare arms: PillionArm[];
  declare head: { yaw: number, pitch: number, lean: number };
  declare glance: { kind: string, side: number, left: number, timer: number };
  declare lookBack: number;
  declare grips: WeakMap<PillionQuad, Grips | null>;
  declare nap: number;
  declare napSide: number;
  declare throttleReach: number;

  constructor(companion: PillionGirl, params: typeof DEFAULT_PILLION_PARAMS = { ...DEFAULT_PILLION_PARAMS }) {
    this.companion = companion;
    this.rig = companion.rig;
    this.params = params;
    this.dynamics = new PillionDynamics(params);
    this.active = false;
    this.attend = null; // what has caught her eye (attention.js), set by the companion each frame
    this.weight = 0; // overall, fades in on the seat and out when she gets off
    this.together = 0; // 0 alone on the back, 1 arms round you
    this.arms = SIDES.map((s) => ({ ...s, pos: new THREE.Vector3(), weight: 0, aim: 0 }));
    this.head = { yaw: 0, pitch: 0, lean: 0 };
    this.glance = { kind: 'ahead', side: 1, left: 0, timer: 2 };
    this.lookBack = 0; // how much she's looking at you looking back at her
    this.grips = new WeakMap();
    this.nap = 0; // 0..1: her head down on your shoulder and her grip going slack (backNap.js)
    this.napSide = 1; // which shoulder it's on: 1 her left, -1 her right
    this.throttleReach = 0; // 0..1: her right hand going round you to your throttle grip (throttleGrab.js)
  }

  /** The quad she's on: the pose runs only while she is on one. */
  quad(): PillionQuad {
    const quad = this.companion.quad;
    if (!quad) throw new TypeError('her pillion pose has no quad');
    return quad;
  }

  /** She's sat down on the pillion seat. */
  engage(): void {
    this.active = true;
    this.dynamics.reset();
    const quad = this.quad();
    this.together = quad.rider ? 1 : 0;
    // Start with her hands wherever the hold wants them, so she doesn't swing in from nowhere.
    for (const a of this.arms) {
      this.wantedHold(a, quad, a.pos);
      a.weight = 0;
    }
  }

  /** She's getting off; her body language fades back to the clips. */
  release(): void {
    this.active = false;
  }

  /** The quad's grip anchors, if it has any. */
  gripsOf(quad: PillionQuad): Grips | null | undefined {
    if (!this.grips.has(quad)) {
      const left = quad.model.getObjectByName('pillionGripLeft');
      const right = quad.model.getObjectByName('pillionGripRight');
      this.grips.set(quad, left && right ? { left, right, strap: !!left.userData.strap } : null);
    }
    return this.grips.get(quad);
  }

  /**
   * Where one hand wants to be with nobody in front, in seat space, and how
   * firmly (0 leaves it where the sitting clip puts it, on her thigh).
   */
  aloneHold(arm: PillionArm, quad: PillionQuad, out: THREE.Vector3): number {
    const grips = this.gripsOf(quad);
    if (!grips) return 0;
    // A strap between her knees is only worth leaning for when the quad's moving.
    if (grips.strap && Math.abs(quad.forwardSpeed) < 1.5) return 0;
    const g = arm.side > 0 ? grips.left : grips.right;
    g.getWorldPosition(out);
    seatOf(quad).worldToLocal(out);
    // The wrist sits above the rail with the fingers wrapped over it.
    out.y += 0.055;
    out.x -= arm.side * 0.025;
    return 1;
  }

  wantedHold(arm: PillionArm, quad: PillionQuad, out: THREE.Vector3): number {
    const p = this.params;
    const hug = _w.set(arm.side * p.hugGap, p.hugHeight, p.hugAhead);
    const aloneWeight = this.aloneHold(arm, quad, out);
    if (aloneWeight === 0) out.copy(hug);
    const k = smooth(clamp(this.together, 0, 1));
    out.lerp(hug, k);
    // Lift the hand clear of her thigh on the way between holds.
    out.y += 0.05 * Math.sin(Math.PI * k) * aloneWeight;
    return aloneWeight + (1 - aloneWeight) * k;
  }

  /** Called from the seated state every frame. */
  update(dt: number): void {
    const p = this.params;
    const c = this.companion;
    const quad = this.quad();
    seatOf(quad).updateWorldMatrix(true, false);

    // The quad's motion in its own frame, for the leaning and bouncing.
    const body = quad.physics.body;
    const lv = body.linvel();
    const av = body.angvel();
    const qq = quad.model.quaternion;
    const fwd = _v.set(0, 0, 1).applyQuaternion(qq);
    const up = _s.set(0, 1, 0).applyQuaternion(qq);
    this.dynamics.update(dt, {
      forward: lv.x * fwd.x + lv.y * fwd.y + lv.z * fwd.z,
      up: lv.x * up.x + lv.y * up.y + lv.z * up.z,
      yawRate: av.x * up.x + av.y * up.y + av.z * up.z,
    });

    // Arms round you when you're on in front.
    const rider = quad.rider;
    const blend = Math.min(1, dt / Math.max(0.01, p.gripBlendTime));
    this.together = clamp(this.together + (rider ? blend : -blend), 0, 1);

    // Holding on to you she glances about instead of fidgeting.
    if (rider) c.fidgetTimer = Math.max(c.fidgetTimer, 1);
    // A fidget can take a hand off the rails while the quad's parked.
    const f = c.fidget;
    let freeSide = 0;
    let free = 0;
    if (f && !rider && Math.abs(quad.forwardSpeed) < 1 && (f.type === 'arm' || f.type === 'stretch')) {
      free = smooth(Math.min(1, f.t / 0.3)) * smooth(Math.min(1, (1 - f.t) / 0.3));
      freeSide = f.type === 'stretch' ? 0 : f.side;
    }
    const follow = Math.min(1, (dt * 3) / Math.max(0.01, p.gripBlendTime));
    for (const a of this.arms) {
      let want = this.wantedHold(a, quad, _target);
      if (a.side < 0 && this.throttleReach > 0.01 && quad.rider) {
        // Reaching round you to the grip your hand is on: the right one.
        const grip = quad.model.getObjectByName('gripRight');
        if (grip) {
          grip.getWorldPosition(_v);
          seatOf(quad).worldToLocal(_v);
          _v.y += 0.07;
          _target.lerp(_v, smooth(this.throttleReach));
          want = Math.max(want, this.throttleReach);
        }
      }
      if (free && (freeSide === 0 || freeSide === a.side)) want *= 1 - free;
      // Asleep her grip goes slack: the hold eases off and the hands sag.
      want *= 1 - 0.5 * this.nap;
      _target.y -= 0.05 * this.nap;
      a.pos.lerp(_target, follow);
      a.weight += (want - a.weight) * follow;
    }

    this.updateHead(dt, rider);
    // She sinks into the seat a little as she's squashed down, and shuffles up to you.
    c.root.position.y += this.dynamics.heave.x * 0.4;
    c.root.position.z += p.hugSlide * smooth(this.together);
  }

  /** Glances about while riding behind you, and looks at you when you look back at her. */
  updateHead(dt: number, rider: PillionRider | null | undefined): void {
    const p = this.params;
    const g = this.glance;
    const looking = rider?.lookBack ?? 0;
    this.lookBack += ((looking > 0.6 ? 1 : 0) - this.lookBack) * Math.min(1, dt * p.headSpeed);
    let want = GLANCES.ahead;
    if (rider && this.nap < 0.2) {
      if (g.left > 0) {
        g.left -= dt;
        want = GLANCES[g.kind];
      } else if ((g.timer -= dt) <= 0) {
        const random = this.companion.chance('glance');
        g.kind = GLANCE_LIST[Math.floor(random() * GLANCE_LIST.length)];
        g.side = random() < 0.5 ? -1 : 1;
        g.left = p.glanceHoldMin + random() * Math.max(0, p.glanceHoldMax - p.glanceHoldMin);
        g.timer = p.glanceEveryMin + random() * Math.max(0, p.glanceEveryMax - p.glanceEveryMin);
      }
    }
    // Something has caught her eye (attention.js, set by the companion each frame): she turns to it instead, as far as sitting
    // behind you lets her. You she sees by looking back (above); gazing about is these glances already.
    const seen = this.attend;
    if (seen && this.nap < 0.2 && !['you', 'talking', 'about', 'focus', 'intent'].includes(seen.kind)) {
      const root = this.rig.root;
      const to = root.worldToLocal(_v.set(seen.x, seen.y, seen.z)).sub(root.worldToLocal(boneOf(this.rig, 'Head').getWorldPosition(_w)));
      const yaw = clamp(Math.atan2(to.x, to.z), -1.1, 1.1);
      g.side = yaw < 0 ? -1 : 1;
      want = [Math.abs(yaw), clamp(Math.atan2(to.y, Math.hypot(to.x, to.z)), -0.4, 0.4), 0.12 * Math.min(1, Math.abs(yaw))];
    }
    const k = Math.min(1, dt * p.headSpeed);
    const h = this.head;
    h.yaw += (want[0] * g.side - h.yaw) * k;
    h.pitch += (want[1] - h.pitch) * k;
    h.lean += (want[2] * g.side - h.lean) * k;
  }

  /** Poses the skeleton; the rig calls this after the clip and its own offsets. */
  apply(dt: number): void {
    const p = this.params;
    this.weight += ((this.active ? 1 : 0) - this.weight) * Math.min(1, dt * 5);
    if (this.weight < 0.002) return;
    const W = smooth(this.weight);
    const rig = this.rig;
    const b = rig.bones;
    const quad = this.quad();
    const seat = seatOf(quad);
    const d = this.dynamics;
    const hold = smooth(this.together);
    const lb = smooth(this.lookBack) * (1 - this.nap); // asleep she doesn't look at you
    const nap = smooth(this.nap);

    // Upper body: lean into the corner, over to glance past you, forward into you
    // and with the braking, slumping as the bumps squash her.
    const roll = (d.roll.x + this.head.lean * (1 - lb)) * W;
    // She sits up off your back to look at you when you turn round.
    const pitch = (d.pitch.x + hold * p.hugLean * (1 - 0.6 * lb) - d.heave.x * p.bounceSlump + nap * 0.2) * W;
    // Side-saddle her hips are turned to one side (companion.sideAngle); the back twists round to face forward again.
    const twist = -this.companion.sideAngle * this.companion.params.sideSaddleTwist * W;
    for (const [name, share] of SPINE) {
      rig.rotateAboutRootAxis(b[name], AXIS_Y, twist * share);
      rig.rotateAboutRootAxis(b[name], AXIS_X, pitch * share);
      // Positive roll leans to her left (+X), which is a negative turn about Z.
      rig.rotateAboutRootAxis(b[name], AXIS_Z, -roll * share);
    }

    // Head: keep her eyes up rather than following the lean, then turn to look.
    let yaw = this.head.yaw * (1 - lb);
    // Her head drops forward onto your shoulder, tilted over to one side, instead of staying level.
    let lookPitch = this.head.pitch * (1 - lb) - pitch * 0.7 - nap * 0.75;
    if (lb > 0.001) {
      const cam = this.lookAtAngles(quad.rider);
      if (cam) {
        yaw += cam.yaw * lb;
        lookPitch += cam.pitch * lb;
      }
    }
    yaw *= W;
    rig.rotateAboutRootAxis(b.Neck, AXIS_Y, yaw * 0.45);
    rig.rotateAboutRootAxis(b.Head, AXIS_Y, yaw * 0.55);
    rig.rotateAboutRootAxis(b.Neck, AXIS_X, -lookPitch * 0.4 * W);
    rig.rotateAboutRootAxis(b.Head, AXIS_X, -lookPitch * 0.6 * W);
    // A little tilt into the corner, against the lean, keeps her eyes level.
    rig.rotateAboutRootAxis(b.Head, AXIS_Z, roll * 0.5 - this.napSide * nap * 0.3 * W);

    // Arms.
    const seatQ = seat.getWorldQuaternion(_q);
    for (const a of this.arms) {
      const w = a.weight * W;
      if (w < 0.002) continue;
      // Shoulders come forward to reach round you.
      rig.rotateAboutRootAxis(b[a.clavicle], AXIS_Y, -a.side * 0.3 * hold * W);
      const shoulder = boneOf(rig, a.arm).getWorldPosition(_s);
      seat.worldToLocal(shoulder);
      // Elbows out round your waist when holding you; out and back holding the rails.
      _pole.set(a.side * (0.3 + 0.15 * hold), -0.12 - 0.1 * hold, -0.25 + 0.2 * hold).add(shoulder);
      seat.localToWorld(_pole);
      seat.localToWorld(_target.copy(a.pos));
      solveTwoBone(boneOf(rig, a.arm), boneOf(rig, a.fore), boneOf(rig, a.hand), _target, _pole, w);

      // Fingers round your middle and palms against you, or wrapped over the rail.
      _hugFingers.set(-a.side * 0.9, -0.15, 0.4);
      _gripFingers.set(a.side * 0.35, -0.55, 0.75);
      _fingers.lerpVectors(_gripFingers, _hugFingers, hold).normalize().applyQuaternion(seatQ);
      _palm.set(a.side * 0.3 * (1 - hold), -(1 - hold), -hold).normalize().applyQuaternion(seatQ);
      orientHand(boneOf(rig, a.hand), boneOf(rig, a.finger), boneOf(rig, a.thumb), _fingers, _palm, a.side, w);
    }
  }

  /** Head yaw and pitch, in her root's frame, to look at the rider's eyes. */
  lookAtAngles(rider: PillionRider | null | undefined): { yaw: number, pitch: number } | null {
    const anchor = rider?.vehicle?.cameraAnchor;
    if (!rider || !anchor) return null;
    const root = this.rig.root;
    const from = root.worldToLocal(boneOf(this.rig, 'Head').getWorldPosition(_v));
    // From the quad rather than the camera, which hasn't moved with it yet this frame.
    anchor.updateWorldMatrix(true, false);
    const eye = anchor.localToWorld(rider.lookBackOffset(_w));
    const to = root.worldToLocal(eye).sub(from);
    return {
      yaw: clamp(Math.atan2(to.x, to.z), -1.2, 1.2),
      pitch: clamp(Math.atan2(to.y, Math.hypot(to.x, to.z)), -0.6, 0.6),
    };
  }
}
