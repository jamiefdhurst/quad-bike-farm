import * as THREE from 'three';
import { PillionDynamics } from './pillionDynamics.ts';
import { DEFAULT_PILLION_PARAMS } from './pillionParams.ts';
import { solveTwoBone, orientHand } from './armIK.ts';
import { ARMS, type GripRig } from './companionGrip.ts';
import { closeOnBar, newBarHold, type BarHold } from './barHold.ts';
import { reachForGrips, type GripParams, type GripRig as ReachRig } from './gripReach.ts';
import { shareTwist, thighRest, waistHold, waistOf, type HeldRig, type Waist } from './friendHold.ts';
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
  { side: 1, arm: 'LeftArm', fore: 'LeftForeArm', hand: 'LeftHand', finger: 'LeftHandIndex1', thumb: 'LeftHandThumb1', clavicle: 'LeftShoulder' },
  { side: -1, arm: 'RightArm', fore: 'RightForeArm', hand: 'RightHand', finger: 'RightHandIndex1', thumb: 'RightHandThumb1', clavicle: 'RightShoulder' },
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
const _up = new THREE.Vector3();
const _wrists: (THREE.Vector3 | null)[] = [null, null];
const _holds = [newBarHold(), newBarHold()];
const _rests = [newBarHold(), newBarHold()];
const BOTH = [ARMS[1], ARMS[-1]];
const _ahead = new THREE.Vector3();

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
  /** her friend sat driving it, for her to hold round the waist (companionDriving.ts) */
  frontGirl?: FrontGirl | null;
}

/** Her friend in front of her, as she holds on to her: her rig, and whether she is stood up on the quad waving for help (nothing to hold then). */
export interface FrontGirl { rig: HeldRig, stranded?: unknown }

/** Her rig as the pose turns it. */
export interface PillionRig extends Pick<GripRig, 'restPose' | 'restTurns'>, Pick<ReachRig, 'armLengths' | 'gripSlide'> {
  root: THREE.Object3D;
  bones: Record<string, THREE.Bone>;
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
  donning?: unknown;
  fidgetFits?(type: string): boolean;
  params: { sideSaddleTwist: number };
  /** Puts her feet where they go on this seat (companionHayRide.ts), for her hands to lie on her thighs as they will be. */
  poseCarFeet?(): void;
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
  pos: THREE.Vector3;
  weight: number;
  aim: number;
}

/** The seat she is sat on: the quad's pillion anchor, which every quad she rides pillion on has. */
function seatOf(quad: PillionQuad): THREE.Object3D {
  if (!quad.pillionAnchor) throw new TypeError('her quad has no pillion seat');
  return quad.pillionAnchor;
}

/** Adds `k` of a hold to where her hand is going and which ways it points. */
function addHold(h: BarHold, k: number): void {
  _target.addScaledVector(h.wrist, k);
  _fingers.addScaledVector(h.fingers, k);
  _palm.addScaledVector(h.palm, k);
}

/** A bone she has, by name: one the pose turns without asking. */
function boneOf(rig: PillionRig, name: string): THREE.Object3D {
  const bone = rig.bones[name];
  if (!bone) throw new TypeError(`her rig has no ${name} bone`);
  return bone;
}

/**
 * Her body language sitting pillion: arms round your waist when you're in
 * front, round her friend's when she is, hands on her thighs when nobody is, leaning with the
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
  declare near: number;
  declare footed: boolean;
  declare friend: FrontGirl | null;
  declare waist: Waist;
  declare reach: GripParams;
  declare nap: number;
  declare napSide: number;
  declare throttleReach: number;
  declare upright: number;

  constructor(companion: PillionGirl, params: typeof DEFAULT_PILLION_PARAMS = { ...DEFAULT_PILLION_PARAMS }) {
    this.companion = companion;
    this.rig = companion.rig;
    this.params = params;
    this.dynamics = new PillionDynamics(params);
    this.active = false;
    this.attend = null; // what has caught her eye (attention.js), set by the companion each frame
    this.weight = 0; // overall, fades in on the seat and out when she gets off
    this.together = 0; // 0 alone on the back, 1 arms round you
    this.near = 0; // 0 alone, 1 holding her friend round the waist (friendHold.ts)
    this.footed = false; // whether this frame's pose has put her feet on their marks already
    this.friend = null; // her friend she is holding, or was until just now
    this.waist = { across: 0.12, deep: 0.12, ahead: 0.04 }; // her friend's, measured as she takes hold
    this.reach = { gripSlideMax: 0, gripLeanMax: 0, gripShoulderMax: 0, gripSlack: 0.985 }; // how far she may come forward to her
    this.arms = SIDES.map((s) => ({ ...s, pos: new THREE.Vector3(), weight: 0, aim: 0 }));
    this.head = { yaw: 0, pitch: 0, lean: 0 };
    this.glance = { kind: 'ahead', side: 1, left: 0, timer: 2 };
    this.lookBack = 0; // how much she's looking at you looking back at her
    this.nap = 0; // 0..1: her head down on your shoulder and her grip going slack (backNap.js)
    this.napSide = 1; // which shoulder it's on: 1 her left, -1 her right
    this.upright = 0; // 0..1: sat up off you, both hands on the helmet she is putting on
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
    this.friend = null; // measured again, as she may have put a coat on since
    this.near = this.takeHold(quad) ? 1 : 0;
    // Start with her hands wherever the hold wants them, so she doesn't swing in from nowhere.
    for (const a of this.arms) {
      this.hug(a, a.pos);
      a.weight = 0;
    }
  }

  /** Whether her friend is sat in front for her to hold; her waist is measured as she first takes hold. */
  takeHold(quad: PillionQuad): boolean {
    const friend = quad.frontGirl;
    if (!friend || friend.stranded || quad.rider) return false;
    if (friend !== this.friend) {
      this.friend = friend;
      waistOf(this.waist, friend.rig, this.params.waistUp);
    }
    return true;
  }

  /** She's getting off; her body language fades back to the clips. */
  release(): void {
    this.active = false;
  }

  /** Where one hand goes round you, in seat space. */
  hug(arm: PillionArm, out: THREE.Vector3): THREE.Vector3 {
    const p = this.params;
    return out.set(arm.side * p.hugGap, p.hugHeight, p.hugAhead);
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
    this.near = clamp(this.near + (this.takeHold(quad) ? blend : -blend), 0, 1);
    if (this.near === 0) this.friend = null; // measured again the next time: she may have changed

    // Holding on to you she glances about instead of fidgeting.
    if (rider) c.fidgetTimer = Math.max(c.fidgetTimer, 1);
    // A fidget can take a hand off her friend, or her own thigh, while the quad's parked.
    const f = c.fidget;
    let freeSide = 0;
    let free = 0;
    if (f && !rider && Math.abs(quad.forwardSpeed) < 1 && (f.type === 'arm' || f.type === 'stretch') && (c.fidgetFits?.(f.type) ?? true)) {
      free = smooth(Math.min(1, f.t / 0.3)) * smooth(Math.min(1, (1 - f.t) / 0.3));
      freeSide = f.type === 'stretch' ? 0 : f.side;
    }
    if (c.donning) {
      free = 1; // both on her helmet: she sits up from whoever is in front to put it on
      freeSide = 0;
    }
    this.upright = clamp(this.upright + (c.donning ? blend : -blend), 0, 1);
    const follow = Math.min(1, (dt * 3) / Math.max(0.01, p.gripBlendTime));
    for (const a of this.arms) {
      let want = 1;
      this.hug(a, _target);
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
    // (side-saddle too, though she sits further back there: on the Shepherd she is on the top of its hump, and stays there.)
    const perch = quad.pillionAnchor?.userData.perch;
    const slide = Math.max(0, p.hugSlide - (perch?.forward ?? 0)) * smooth(this.together) * (1 - smooth(this.upright)); // where a seat has her nearer you as it is, she has less far to go
    c.root.position.z += slide;
    c.root.position.y -= slide * (perch?.slope ?? 0); // down with the cushion, as she goes up to a friend (reachFriend)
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
    this.footed = false;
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
    const pitch = (d.pitch.x + hold * p.hugLean * (1 - 0.6 * lb) * (1 - smooth(this.upright)) - d.heave.x * p.bounceSlump + nap * 0.2) * W;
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

    // Arms: round you, on her friend's waist, or on her own thighs, and on the way from one to another.
    const near = smooth(this.near) * (1 - hold);
    const away = this.awaySide();
    // Side-saddle, the hand on the side away from her friend can't get to her: it lies on her thigh.
    const rest = Math.max(0, 1 - hold - (away ? 0 : near));
    // Up to her by as much as she has a hand on her: sat up again to stretch.
    if (near > 0.001) this.reachFriend(near * smooth(Math.max(this.arms[0].weight, this.arms[1].weight)) * W, seat);
    // Her hands lie on her thighs, so her feet go on their marks first and her thighs with them, and not again after (companion.ts).
    this.footed = rest > 0.001 && !!this.companion.poseCarFeet;
    if (this.footed) this.companion.poseCarFeet?.();
    const seatQ = seat.getWorldQuaternion(_q);
    _up.set(0, 1, 0).applyQuaternion(seatQ);
    for (let i = 0; i < this.arms.length; i++) {
      const a = this.arms[i];
      const w = a.weight * W;
      if (w < 0.002) continue;
      const onHer = a.side === away ? 0 : near;
      const onThigh = Math.max(0, 1 - hold - onHer);
      // Shoulders come forward to reach round you.
      rig.rotateAboutRootAxis(b[a.clavicle], AXIS_Y, -a.side * 0.3 * hold * W);
      const shoulder = boneOf(rig, a.arm).getWorldPosition(_s);
      seat.worldToLocal(shoulder);
      // Elbows out round your waist or hers; out and back with her hands on her thighs.
      const round = hold + onHer;
      _pole.set(a.side * (0.3 + 0.15 * round), -0.12 - 0.1 * round, -0.25 + 0.2 * round).add(shoulder);
      seat.localToWorld(_pole);
      seat.localToWorld(_target.copy(a.pos));
      // Fingers round your middle and palms against you.
      _fingers.set(-a.side * 0.9, -0.15, 0.4).normalize().applyQuaternion(seatQ);
      _palm.set(0, 0, -1).applyQuaternion(seatQ);
      if (hold < 1) {
        _target.multiplyScalar(hold);
        _fingers.multiplyScalar(hold);
        _palm.multiplyScalar(hold);
        if (onHer > 0) addHold(_holds[i], onHer);
        if (onThigh > 0) addHold(thighRest(_rests[i], rig, a.side, _up, p, away && this.friend ? p.thighRound : 0), onThigh);
        // Lifted clear of her thigh on the way between holds, and sagging as she nods off.
        _target.addScaledVector(_up, 0.2 * (round * onThigh) - 0.05 * this.nap * (1 - hold));
        _fingers.normalize();
        _palm.addScaledVector(_fingers, -_palm.dot(_fingers)).normalize();
      }
      solveTwoBone(boneOf(rig, a.arm), boneOf(rig, a.fore), boneOf(rig, a.hand), _target, _pole, w);
      orientHand(boneOf(rig, a.hand), boneOf(rig, a.finger), boneOf(rig, a.thumb), _fingers, _palm, a.side, w);
      if (onThigh > 0) shareTwist(rig, a.side, onThigh * w);
      if (hold < 1) closeOnBar(rig, a.side, onHer > onThigh ? _holds[i] : _rests[i], _fingers, _palm, w * Math.max(onHer, onThigh));
    }
  }

  /** Which of her arms is on the far side from her friend as she sits side-saddle: 1 her left, -1 her right, 0 astride. */
  awaySide(): number {
    return Math.abs(this.companion.sideAngle) > 0.3 ? Math.sign(this.companion.sideAngle) : 0;
  }

  /** Up the seat to her friend and leant to her, by no more than gets her hands to her waist, her head kept up. */
  reachFriend(k: number, seat: THREE.Object3D): void {
    const friend = this.friend;
    if (!friend) return;
    const { rig, params: p, reach } = this;
    const away = this.awaySide();
    for (let i = 0; i < BOTH.length; i++) _wrists[i] = BOTH[i].side === away ? null : waistHold(_holds[i], rig, BOTH[i].side, friend.rig, this.waist, p, away ? p.waistSideBack : 0).wrist;
    // Sat sideways she goes along the seat, and down one that falls away in front of her, in whatever she is a child of: the quad, or the farm once she is getting off.
    const slope: number = seat.userData.perch?.slope ?? 0;
    if (away || slope) {
      _ahead.set(0, -slope, 1).normalize().applyQuaternion(seat.getWorldQuaternion(_q));
      if (rig.root.parent) _ahead.applyQuaternion(rig.root.parent.getWorldQuaternion(_q).invert());
    }
    reach.gripSlideMax = p.waistSlideMax;
    reach.gripLeanMax = away ? p.waistSideLean : p.waistLeanMax; // sideways any further would put her helmet on her friend's
    reach.gripShoulderMax = p.waistShoulderMax;
    const lean = reachForGrips(rig, BOTH, _wrists, k, reach, away || slope ? _ahead : null) * k * reach.gripLeanMax * 0.7;
    rig.rotateAboutRootAxis(rig.bones.Neck, AXIS_X, -lean * 0.4 * (away ? 0 : 1));
    rig.rotateAboutRootAxis(rig.bones.Head, AXIS_X, -lean * 0.6 * (away ? 0 : 1));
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
