import * as THREE from 'three';
import { DEFAULT_COMPANION_PARAMS } from './companionParams.ts';
import { rotateBoneWorld } from './armIK.ts';
import { ARMS, curlHand, type GripRig } from './companionGrip.ts';

// How a girl's hands go round a handlebar's grips as she drives (after #2342, which did a steering wheel's). Her palm is on the
// grip, her wrist behind it and a little above, and her fingers go over the front of it and back underneath, bent at each joint by as
// much as takes them round it at her hand's own size. With her wrist on the grip itself, as it was, they hung open in front of it.

const MIDDLE = 0.055; // metres out along a grip from its inner end: its middle, near enough, on every one
// Which way each piece of her thumb points, in radians from the way her fingers point to the way her palm faces: down behind the grip, forward under it, then along it.
const THUMB = [1.4, 0.85, 0];
const _axis = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _q = new THREE.Quaternion();

/** The numbers the hold goes by (companionParams.ts). */
export type BarParams = Pick<typeof DEFAULT_COMPANION_PARAMS, 'barDepth' | 'barKnuckle' | 'barDip'>;

/** One hand on a grip, all in the world: where the wrist goes, which ways the fingers and the palm point, and the bends at each finger joint. */
export interface BarHold { wrist: THREE.Vector3, fingers: THREE.Vector3, palm: THREE.Vector3, curl: number[] }

/** A hold to fill in, frame after frame. */
export const newBarHold = (): BarHold => ({ wrist: new THREE.Vector3(), fingers: new THREE.Vector3(), palm: new THREE.Vector3(), curl: [0, 0, 0] });

/** Her hand closed on a handlebar's `grip`, wherever the bars are turned to: `side` 1 her left, `vehicle` its turn in the world. Fills in `out`. */
export function barHold(out: BarHold, rig: Pick<GripRig, 'bones'>, grip: THREE.Object3D, side: number, vehicle: THREE.Quaternion, p: BarParams = DEFAULT_COMPANION_PARAMS): BarHold {
  const b = rig.bones;
  const a = ARMS[side];
  // Her finger bones' own lengths, at the size she is drawn: each bone stands off the one before by its place in it.
  const size = b[a.hand].matrixWorld.getMaxScaleOnAxis();
  const palmLong = b[a.fingers[0]].position.length() * size;
  const half = (b[a.fingers[1]].position.length() * size) / 2;
  const next = (b[a.fingers[2]].position.length() * size) / 2;
  // Square across the grip, which runs out along its own y: level ahead over it, then dipped about it, her palm down on it.
  _axis.set(0, 1, 0).transformDirection(grip.matrixWorld);
  _a.set(0, 0, 1).applyQuaternion(vehicle);
  _a.addScaledVector(_axis, -_a.dot(_axis)).normalize();
  _b.crossVectors(_axis, _a).multiplyScalar(side);
  const cos = Math.cos(p.barDip);
  const sin = Math.sin(p.barDip);
  out.fingers.copy(_a).multiplyScalar(cos).addScaledVector(_b, sin);
  out.palm.copy(_b).multiplyScalar(cos).addScaledVector(_a, -sin);
  // The bones run round it `barDepth` from its middle: her palm touches that circle `barKnuckle` short of her knuckles and each piece of
  // her fingers touches it halfway along, so each joint turns by the angle between one touch and the next.
  const first = Math.atan(half / p.barDepth);
  const second = Math.atan(next / p.barDepth);
  out.curl[0] = Math.atan(p.barKnuckle / p.barDepth) + first;
  out.curl[1] = first + second;
  out.curl[2] = 2 * second;
  grip.localToWorld(out.wrist.set(0, MIDDLE, 0)).addScaledVector(out.fingers, p.barKnuckle - palmLong).addScaledVector(out.palm, -p.barDepth);
  return out;
}

/** Closes her fingers over the grip and her thumb under it by `k`, once her hand is on it; `fingers` and `palm`, square to each other, are the ways her hand has really been turned. */
export function closeOnBar(rig: GripRig, side: number, hold: BarHold, fingers: THREE.Vector3, palm: THREE.Vector3, k: number): void {
  if (k <= 0.001) return;
  curlHand(rig, side, fingers, palm, hold.curl, k, false);
  const b = rig.bones;
  const thumb = ARMS[side].thumb;
  for (let i = 0; i < thumb.length; i++) {
    const bone = b[thumb[i]];
    const tip = bone?.children[0];
    if (!tip) continue;
    _a.subVectors(tip.getWorldPosition(_b), bone.getWorldPosition(_c)).normalize();
    _b.copy(fingers).multiplyScalar(Math.cos(THUMB[i])).addScaledVector(palm, Math.sin(THUMB[i]));
    rotateBoneWorld(bone, _q.setFromUnitVectors(_a, _b), k);
  }
}
