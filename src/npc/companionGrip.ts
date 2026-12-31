import * as THREE from 'three';
import { solveTwoBone, orientHand, rotateBoneWorld } from './armIK.ts';
import { holdOffset, type Grip, type HoldReach } from './grips.ts';
import type { CharacterRig } from './characterRig.ts';

// A girl's hand closed on something she holds (#198): the wrist aimed so the inside of her closed hand lands on the thing's grip
// (grips.js), the hand turned to it, the fingers and thumb curled round it, and back where the inside of her hand really ended up, so
// the caller can put the thing there and her hand is round it even when her arm couldn't quite reach. Her model's hand is a mitten:
// the four fingers are one block on the index chain, so curling that chain closes them all.

/** One arm's bones by name: the arm, forearm and hand, the finger chain and the thumb chain. */
export interface GripArm { side: number, arm: string, fore: string, hand: string, fingers: string[], thumb: string[] }

export const ARMS: Record<number, GripArm> = {
  1: { side: 1, arm: 'LeftArm', fore: 'LeftForeArm', hand: 'LeftHand', fingers: ['LeftHandIndex1', 'LeftHandIndex2', 'LeftHandIndex3'], thumb: ['LeftHandThumb1', 'LeftHandThumb2', 'LeftHandThumb3'] },
  [-1]: { side: -1, arm: 'RightArm', fore: 'RightForeArm', hand: 'RightHand', fingers: ['RightHandIndex1', 'RightHandIndex2', 'RightHandIndex3'], thumb: ['RightHandThumb1', 'RightHandThumb2', 'RightHandThumb3'] },
};
const THUMB_CURL = 0.6; // the thumb closes this much of the fingers' curl

/** Her rig as her hands read it: the bones, and the rest pose (with the turns found from it once). */
export type GripRig = Pick<CharacterRig, 'bones' | 'restPose' | 'restTurns'>;

/** A grip in the world: where her hand closes, which ways her fingers and palm point there, and how far they curl. */
export interface WorldGrip { at: THREE.Vector3, fingers: THREE.Vector3, palm: THREE.Vector3, curl: number }

const _w = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _f = new THREE.Vector3();
const _p = new THREE.Vector3();
const _t = new THREE.Vector3();
const _axis = new THREE.Vector3();
const _target = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _rest = new THREE.Quaternion();
const _m1 = new THREE.Matrix4();
const _m2 = new THREE.Matrix4();
const _gf = new THREE.Vector3();
const _gp = new THREE.Vector3();
const _gz = new THREE.Vector3();
const _hf = new THREE.Vector3();
const _hp = new THREE.Vector3();

/** The inside of her closed hand from her wrist, at her size now: `reach` along the fingers, `depth` off the palm, in metres. */
export function handHold(rig: Pick<CharacterRig, 'bones'>, side: number): HoldReach {
  const b = rig.bones;
  const a = ARMS[side];
  const hand = b[a.hand].getWorldPosition(_w);
  const k1 = b[a.fingers[0]].getWorldPosition(_a);
  const k2 = b[a.fingers[1]].getWorldPosition(_b);
  return holdOffset(hand.distanceTo(k1), k1.distanceTo(k2));
}

/** The rest pose's local turn of a bone (characterRig.js keeps it), or null. */
export function restOf(rig: GripRig, bone: THREE.Object3D): THREE.Quaternion | null {
  rig.restTurns ??= new Map((rig.restPose ?? []).map(([b, , q]) => [b, q]));
  return rig.restTurns.get(bone) ?? null;
}

/**
 * Closes her hand by `curl` radians a finger joint, about the axis that takes her fingers (`fingers`) towards where her palm faces
 * (`palm`), both world directions; her thumb a little less, towards her palm. Each joint starts from its rest turn, as the clips don't
 * all set the fingers and a curl mustn't build up frame on frame. Blended by `k`. `curl` may be a bend for each finger joint in turn; the
 * thumb goes by the first. Without `thumb` her thumb is only put back to its rest, for the caller to place.
 */
export function curlHand(rig: GripRig, side: number, fingers: THREE.Vector3, palm: THREE.Vector3, curl: number | readonly number[], k = 1, thumb = true): void {
  if (k <= 0.001) return;
  const b = rig.bones;
  const a = ARMS[side];
  for (const name of [...a.fingers, ...a.thumb]) {
    const bone = b[name];
    const rest = bone && restOf(rig, bone);
    if (rest) bone.quaternion.slerp(_rest.copy(rest), k);
  }
  b[a.hand].updateMatrixWorld(true);
  _axis.crossVectors(fingers, palm).normalize();
  for (let i = 0; i < a.fingers.length; i++) {
    if (b[a.fingers[i]]) rotateBoneWorld(b[a.fingers[i]], _q.setFromAxisAngle(_axis, (typeof curl === 'number' ? curl : curl[i]) * k));
  }
  if (!thumb) return;
  // The thumb turns in towards the palm across its own line.
  const t1 = b[a.thumb[1]];
  const t2 = b[a.thumb[2]];
  if (t1 && t2) {
    _t.subVectors(t2.getWorldPosition(_a), t1.getWorldPosition(_b)).normalize();
    _axis.crossVectors(_t, palm).normalize();
    if (_axis.lengthSq() > 1e-8) for (const bone of [t1, t2]) rotateBoneWorld(bone, _q.setFromAxisAngle(_axis, (typeof curl === 'number' ? curl : curl[0]) * THUMB_CURL * k));
  }
}

/**
 * One hand onto a grip: `at` (a world point), `fingers` and `palm` (world directions) and `curl` (radians), with the elbow towards
 * `pole`, by `k`. Sets `out` to where the inside of her hand ended up (where `at` should be put) and returns how far short her wrist
 * fell, in metres.
 */
export function holdWith(rig: GripRig, side: number, { at, fingers, palm, curl }: WorldGrip, pole: THREE.Vector3, k = 1, out: THREE.Vector3 | null = null): number {
  const b = rig.bones;
  const a = ARMS[side];
  if (!b[a.arm] || !b[a.fore] || !b[a.hand] || !b[a.fingers[1]]) return 0;
  const hold = handHold(rig, side);
  _f.copy(fingers).normalize();
  _p.copy(palm).addScaledVector(_f, -palm.dot(_f)).normalize();
  _target.copy(at).addScaledVector(_f, -hold.reach).addScaledVector(_p, -hold.depth);
  const short = solveTwoBone(b[a.arm], b[a.fore], b[a.hand], _target, pole, k);
  orientHand(b[a.hand], b[a.fingers[0]], b[a.thumb[0]], _f, _p, side, k);
  curlHand(rig, side, _f, _p, curl, k);
  if (out) out.copy(b[a.hand].getWorldPosition(_w)).addScaledVector(_f, hold.reach).addScaledVector(_p, hold.depth);
  return short;
}

/** A grip from grips.js taken into the world by a thing's world position and turn: { at, fingers, palm, curl } of Vector3s. */
export function gripInWorld(grip: Grip, position: THREE.Vector3, quaternion: THREE.Quaternion,
  out: WorldGrip = { at: new THREE.Vector3(), fingers: new THREE.Vector3(), palm: new THREE.Vector3(), curl: 0 }): WorldGrip {
  out.at.fromArray(grip.at).applyQuaternion(quaternion).add(position);
  out.fingers.fromArray(grip.fingers).applyQuaternion(quaternion);
  out.palm.fromArray(grip.palm).applyQuaternion(quaternion);
  out.curl = grip.curl;
  return out;
}

/** Where a thing's origin goes so its grip point `at` (its own frame) is at `hold` (world), turned by `quaternion`. */
export function placeByGrip(grip: Pick<Grip, 'at'>, hold: THREE.Vector3, quaternion: THREE.Quaternion, out: THREE.Vector3): THREE.Vector3 {
  return out.fromArray(grip.at).applyQuaternion(quaternion).negate().add(hold);
}

/** Which ways her hand points as it is posed: `fingers` (wrist to knuckles) and `palm` (the way it faces), as orientHand reads them. */
export function handFrame(rig: Pick<CharacterRig, 'bones'>, side: number, fingers: THREE.Vector3, palm: THREE.Vector3): void {
  const b = rig.bones;
  const a = ARMS[side];
  const w = b[a.hand].getWorldPosition(_w);
  fingers.subVectors(b[a.fingers[0]].getWorldPosition(_a), w).normalize();
  _t.subVectors(b[a.thumb[0]].getWorldPosition(_b), w);
  _t.addScaledVector(fingers, -_t.dot(fingers));
  if (side > 0) palm.crossVectors(fingers, _t);
  else palm.crossVectors(_t, fingers);
  palm.normalize();
}

/**
 * A thing put into her hand as it is already posed (her phone, where the pose has her hand): turned so its grip's fingers and palm
 * lie along hers, placed so its grip is in the inside of her hand, and her hand closed on it by `k`. Sets `position` and `quaternion`.
 */
export function putInHand(rig: GripRig, side: number, grip: Grip, position: THREE.Vector3, quaternion: THREE.Quaternion, k = 1): boolean {
  const b = rig.bones;
  const a = ARMS[side];
  if (!b[a.hand] || !b[a.fingers[1]] || !b[a.thumb[0]]) return false;
  const f = _hf;
  const p = _hp;
  handFrame(rig, side, f, p);
  p.addScaledVector(f, -f.dot(p)).normalize();
  const hold = handHold(rig, side);
  // The turn taking the grip's own directions onto her hand's.
  _gf.fromArray(grip.fingers);
  _gp.fromArray(grip.palm);
  _gp.addScaledVector(_gf, -_gf.dot(_gp)).normalize();
  _m1.makeBasis(_gf, _gp, _gz.crossVectors(_gf, _gp));
  _m2.makeBasis(f, p, _gz.crossVectors(f, p));
  quaternion.setFromRotationMatrix(_m2.multiply(_m1.transpose()));
  const at = b[a.hand].getWorldPosition(_target).addScaledVector(f, hold.reach).addScaledVector(p, hold.depth);
  placeByGrip(grip, at, quaternion, position);
  curlHand(rig, side, f, p, grip.curl, k);
  return true;
}
