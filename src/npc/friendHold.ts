import * as THREE from 'three';
import { DEFAULT_PILLION_PARAMS } from './pillionParams.ts';
import { roundHold, type BarHold } from './barHold.ts';
import { ARMS, restOf, type GripRig } from './companionGrip.ts';

// Where a girl's hands go on the back of a quad with nobody but her friend in front, or nobody at all (after #2342). Her arms are 37 to 39 cm from shoulder
// to wrist, and sat up there a grab rail is 17 to 22 cm further from her shoulder than that and a seat's strap 26 to 29: leant as far as she goes she still
// falls short of both. So she holds her friend either side of her waist, as she holds you round yours, and on her own her hands lie on her thighs.

const FLAT = [0.1, -0.05, -0.05]; // her thumb beside her fingers, not under them: there is no getting it round either
const EASY = 0.95; // how much of her arm's length she lays a hand on her thigh with
const HOLLOW = 0.017; // metres her back is in from a circle, either side of her spine
const LEFT = new THREE.Vector3(1, 0, 0); // her left in the space her body is bound in, whichever way up that is
const _up = new THREE.Vector3();
const _out = new THREE.Vector3();
const _ahead = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _palm = new THREE.Vector3();
const _p = new THREE.Vector3();
const _way = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _m = new THREE.Matrix4();

/** A girl's bones and root, as they are posed. */
export type HeldRig = Pick<GripRig, 'bones'> & { root: THREE.Object3D };

/** Her waist as it is dressed, in metres: half its width, half its depth, and how far its middle is in front of her spine. */
export interface Waist { across: number, deep: number, ahead: number }

const THIGH_RISE = 6.5; // radians further round the outside of her thigh the far hand goes side-saddle, times the square of how steeply her thigh rises to her knee

type FriendParams = Pick<typeof DEFAULT_PILLION_PARAMS, 'waistUp' | 'waistSkin' | 'waistCurl' | 'thighAlong' | 'thighSkin'>;

/**
 * How big round her waist is with what she has on, `up` metres above the small of her back (Spine1): from the points of her clothes and body as they
 * were fitted to her, so it is asked once as her friend takes hold and not each frame. Fills in `out`.
 */
export function waistOf(out: Waist, rig: HeldRig, up: number): Waist {
  let [side, front, back] = [0, 0, 0];
  const size = rig.bones.Spine1.getWorldPosition(_mid).distanceTo(rig.bones.Spine2.getWorldPosition(_p));
  rig.root.traverse((o) => {
    if (!(o instanceof THREE.SkinnedMesh) || !o.visible) return;
    const names = o.skeleton.bones;
    const at = names.indexOf(rig.bones.Spine1);
    const over = names.indexOf(rig.bones.Spine2);
    if (at < 0 || over < 0) return;
    // Her spine as her clothes were bound to it, up it and out to her left and front.
    _mid.setFromMatrixPosition(_m.copy(o.skeleton.boneInverses[at]).invert());
    _up.setFromMatrixPosition(_m.copy(o.skeleton.boneInverses[over]).invert()).sub(_mid);
    const metres = size / _up.length();
    _up.normalize();
    _ahead.crossVectors(LEFT, _up).normalize();
    const { position, skinIndex } = o.geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      _p.fromBufferAttribute(position, i).applyMatrix4(o.bindMatrix).sub(_mid).multiplyScalar(metres);
      if (Math.abs(_p.dot(_up) - up) > 0.02 || !/Spine|Hips/.test(names[skinIndex.getX(i)].name)) continue;
      side = Math.max(side, Math.abs(_p.x));
      front = Math.max(front, _p.dot(_ahead));
      back = Math.max(back, -_p.dot(_ahead));
    }
  });
  out.across = Math.max(0.05, side);
  out.deep = Math.max(0.05, (front + back) / 2);
  out.ahead = (front - back) / 2;
  return out;
}

/** One hand on her friend's waist, wherever her friend leans: her palm at its side, her fingers going round to the front, or `back` radians
 * round behind her from there. `side` 1 her left. Fills in `out`. */
export function waistHold(out: BarHold, rig: Pick<GripRig, 'bones'>, side: number, friend: HeldRig, waist: Waist, p: FriendParams = DEFAULT_PILLION_PARAMS, back = 0): BarHold {
  const { Spine1, Spine2 } = friend.bones;
  Spine2.updateWorldMatrix(true, false);
  _mid.setFromMatrixPosition(Spine1.matrixWorld);
  _up.setFromMatrixPosition(Spine2.matrixWorld).sub(_mid).normalize();
  _out.setFromMatrixColumn(friend.root.matrixWorld, 0).normalize().multiplyScalar(side);
  _out.addScaledVector(_up, -_out.dot(_up)).normalize();
  _ahead.crossVectors(_out, _up).multiplyScalar(side);
  // As round there as a circle of this size, which is how her fingers bend.
  const round = (waist.deep * waist.deep) / waist.across;
  _mid.addScaledVector(_up, p.waistUp).addScaledVector(_ahead, waist.ahead);
  if (back) {
    _q.setFromAxisAngle(_up, side * back);
    _out.applyQuaternion(_q);
    _ahead.applyQuaternion(_q);
  }
  _mid.addScaledVector(_out, waist.across - round - (back ? HOLLOW : 0));
  out.thumb = FLAT;
  roundHold(out, rig, side, _mid, _ahead, _palm.copy(_out).negate(), round + p.waistSkin, 0, 0);
  for (let i = 0; i < out.curl.length; i++) out.curl[i] *= p.waistCurl; // her belly is flatter than a circle
  return out;
}

/** One hand laid on her own thigh, `p.thighAlong` of the way to her knee, her fingers towards it. `up` is her up. With `round` it goes that many
 * radians round the outside, for an arm that hangs straight down to it, or her wrist folds, and further as her knee is above her hip. Fills in `out`. */
export function thighRest(out: BarHold, rig: Pick<GripRig, 'bones'>, side: number, up: THREE.Vector3, p: FriendParams = DEFAULT_PILLION_PARAMS, round = 0): BarHold {
  const b = rig.bones;
  const knee = b[side > 0 ? 'LeftLeg' : 'RightLeg'];
  knee.updateWorldMatrix(true, false); // her feet have only just been put where they go
  _mid.setFromMatrixPosition(b[side > 0 ? 'LeftUpLeg' : 'RightUpLeg'].matrixWorld);
  _ahead.setFromMatrixPosition(knee.matrixWorld).sub(_mid);
  _mid.addScaledVector(_ahead, p.thighAlong);
  _ahead.normalize();
  _palm.copy(up).negate().addScaledVector(_ahead, up.dot(_ahead)).normalize();
  let nearer = 0;
  if (round) {
    // Round the thigh, and her fingers slanted down it as much.
    const far = round + THIGH_RISE * Math.max(0, up.dot(_ahead)) ** 2;
    nearer = 0.003 + 0.016 * (far - round); // she is flatter there
    _palm.applyQuaternion(_q.setFromAxisAngle(_ahead, -side * far));
    _way.copy(_ahead).applyQuaternion(_q.setFromAxisAngle(_palm, -side * far));
  } else _way.copy(_ahead);
  roundHold(out, rig, side, _mid, _way, _palm, p.thighSkin - nearer, 0, -0.18); // her fingers droop by themselves
  // Back along it to where her arm reaches, as her knee drops away from her or she leans off to one side.
  const a = ARMS[side];
  _p.setFromMatrixPosition(b[a.arm].matrixWorld);
  _up.setFromMatrixPosition(b[a.fore].matrixWorld);
  const arm = _p.distanceTo(_up) + _up.distanceTo(_out.setFromMatrixPosition(b[a.hand].matrixWorld));
  _p.subVectors(out.wrist, _p);
  const over = _p.lengthSq() - (arm * EASY) ** 2;
  if (over > 0) {
    const along = _p.dot(_ahead);
    out.wrist.addScaledVector(_ahead, -Math.max(0, along - Math.sqrt(Math.max(0, along * along - over))));
  }
  out.thumb = FLAT;
  out.curl.fill(round ? 0.05 : 0.03); // her thigh runs straight on under them: only as bent as a hand lies
  return out;
}

/**
 * Turns her forearm with the hand on the end of it, by half of what the hand is turned about it and `k` of the way, the hand staying as it is: all of
 * the turn at her wrist pinched it to a point.
 */
export function shareTwist(rig: GripRig, side: number, k: number): void {
  const fore = rig.bones[ARMS[side].fore];
  const hand = rig.bones[ARMS[side].hand];
  const rest = hand && restOf(rig, hand);
  if (!fore || !rest || k <= 0.001) return;
  _ahead.copy(hand.position).normalize(); // down her forearm, in its own space
  _q.copy(rest).invert().premultiply(hand.quaternion);
  let turn = 2 * Math.atan2(_q.x * _ahead.x + _q.y * _ahead.y + _q.z * _ahead.z, _q.w);
  if (turn > Math.PI) turn -= 2 * Math.PI;
  else if (turn < -Math.PI) turn += 2 * Math.PI;
  _q.setFromAxisAngle(_ahead, (turn / 2) * k);
  fore.quaternion.multiply(_q);
  hand.quaternion.premultiply(_q.invert());
  fore.updateMatrixWorld(true);
}
