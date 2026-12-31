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

/** One hand on a grip, all in the world: where the wrist goes, which ways the fingers and the palm point, the bends at each finger joint and the ways her thumb goes (THUMB's). */
export interface BarHold { wrist: THREE.Vector3, fingers: THREE.Vector3, palm: THREE.Vector3, curl: number[], thumb: readonly number[] }

/** A hold to fill in, frame after frame. */
export const newBarHold = (): BarHold => ({ wrist: new THREE.Vector3(), fingers: new THREE.Vector3(), palm: new THREE.Vector3(), curl: [0, 0, 0], thumb: THUMB });

/**
 * One of her hands round something round: a bar, or a friend's waist (friendHold.ts). `mid` is the middle of it where her palm goes, `axis` the way it runs,
 * `ahead` the way her fingers go over it (square to `axis`), `palm` the way her palm faces it (square to both). Her bones run round it `depth` from its
 * middle, her palm touching it `knuckle` short of her knuckles, her hand dipped `dip` about it. Fills in `out`; `out.wrist` may be `mid`.
 */
export function roundHold(out: BarHold, rig: Pick<GripRig, 'bones'>, side: number, mid: THREE.Vector3, ahead: THREE.Vector3, palm: THREE.Vector3, depth: number, knuckle: number, dip: number): BarHold {
  const b = rig.bones;
  const a = ARMS[side];
  // Her finger bones' own lengths, at the size she is drawn: each bone stands off the one before by its place in it.
  const size = b[a.hand].matrixWorld.getMaxScaleOnAxis();
  const palmLong = b[a.fingers[0]].position.length() * size;
  const half = (b[a.fingers[1]].position.length() * size) / 2;
  const next = (b[a.fingers[2]].position.length() * size) / 2;
  const cos = Math.cos(dip);
  const sin = Math.sin(dip);
  out.fingers.copy(ahead).multiplyScalar(cos).addScaledVector(palm, sin);
  out.palm.copy(palm).multiplyScalar(cos).addScaledVector(ahead, -sin);
  // The bones run round it `depth` from its middle: her palm touches that circle `knuckle` short of her knuckles and each piece of
  // her fingers touches it halfway along, so each joint turns by the angle between one touch and the next.
  const first = Math.atan(half / depth);
  const second = Math.atan(next / depth);
  out.curl[0] = Math.atan(knuckle / depth) + first;
  out.curl[1] = first + second;
  out.curl[2] = 2 * second;
  out.wrist.copy(mid).addScaledVector(out.fingers, knuckle - palmLong).addScaledVector(out.palm, -depth);
  return out;
}

/** Her hand closed on a handlebar's `grip`, wherever the bars are turned to: `side` 1 her left, `vehicle` its turn in the world. Fills in `out`. */
export function barHold(out: BarHold, rig: Pick<GripRig, 'bones'>, grip: THREE.Object3D, side: number, vehicle: THREE.Quaternion, p: BarParams = DEFAULT_COMPANION_PARAMS): BarHold {
  // Square across the grip, which runs out along its own y: level ahead over it, then dipped about it, her palm down on it.
  _axis.set(0, 1, 0).transformDirection(grip.matrixWorld);
  _a.set(0, 0, 1).applyQuaternion(vehicle);
  _a.addScaledVector(_axis, -_a.dot(_axis)).normalize();
  _b.crossVectors(_axis, _a).multiplyScalar(side);
  grip.localToWorld(out.wrist.set(0, MIDDLE, 0));
  return roundHold(out, rig, side, out.wrist, _a, _b, p.barDepth, p.barKnuckle, p.barDip);
}

/** Closes her fingers over the grip, or whatever she holds, and her thumb under it by `k`, once her hand is on it; `fingers` and `palm`, square to each other, are the ways her hand has really been turned. */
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
    _b.copy(fingers).multiplyScalar(Math.cos(hold.thumb[i])).addScaledVector(palm, Math.sin(hold.thumb[i]));
    rotateBoneWorld(bone, _q.setFromUnitVectors(_a, _b), k);
  }
}
