import * as THREE from 'three';
import { DEFAULT_PILLION_PARAMS } from './pillionParams.ts';
import { roundHold, type BarHold } from './barHold.ts';
import type { GripRig } from './companionGrip.ts';

// Where a girl's hands go on the back of a quad with nobody but her friend in front, or nobody at all (after #2342). Her arms are 37 to 39 cm from shoulder
// to wrist, and sat up there a grab rail is 17 to 22 cm further from her shoulder than that and a seat's strap 26 to 29: leant as far as she goes she still
// falls short of both. So she holds her friend either side of her waist, as she holds you round yours, and on her own her hands lie on her thighs.

const FLAT = [0.1, -0.05, -0.05]; // her thumb beside her fingers, not under them: there is no getting it round either
const LEFT = new THREE.Vector3(1, 0, 0); // her left in the space her body is bound in, whichever way up that is
const _up = new THREE.Vector3();
const _out = new THREE.Vector3();
const _ahead = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _palm = new THREE.Vector3();
const _p = new THREE.Vector3();
const _m = new THREE.Matrix4();

/** A girl's bones and root, as they are posed. */
export type HeldRig = Pick<GripRig, 'bones'> & { root: THREE.Object3D };

/** Her waist as it is dressed, in metres: half its width, half its depth, and how far its middle is in front of her spine. */
export interface Waist { across: number, deep: number, ahead: number }

type FriendParams = Pick<typeof DEFAULT_PILLION_PARAMS, 'waistUp' | 'waistSkin' | 'waistCurl' | 'thighAlong' | 'thighDrop' | 'thighSkin'>;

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
  out.across = side;
  out.deep = (front + back) / 2;
  out.ahead = (front - back) / 2;
  return out;
}

/** One hand on her friend's waist, wherever her friend leans: her palm at its side, her fingers going round to the front. `side` 1 her left. Fills in `out`. */
export function waistHold(out: BarHold, rig: Pick<GripRig, 'bones'>, side: number, friend: HeldRig, waist: Waist, p: FriendParams = DEFAULT_PILLION_PARAMS): BarHold {
  const { Spine1, Spine2 } = friend.bones;
  Spine2.updateWorldMatrix(true, false);
  _mid.setFromMatrixPosition(Spine1.matrixWorld);
  _up.setFromMatrixPosition(Spine2.matrixWorld).sub(_mid).normalize();
  _out.setFromMatrixColumn(friend.root.matrixWorld, 0).normalize().multiplyScalar(side);
  _out.addScaledVector(_up, -_out.dot(_up)).normalize();
  _ahead.crossVectors(_out, _up).multiplyScalar(side);
  // As round there as a circle of this size, which is how her fingers bend.
  const round = (waist.deep * waist.deep) / waist.across;
  _mid.addScaledVector(_up, p.waistUp).addScaledVector(_ahead, waist.ahead).addScaledVector(_out, waist.across - round);
  out.thumb = FLAT;
  roundHold(out, rig, side, _mid, _ahead, _palm.copy(_out).negate(), round + p.waistSkin, 0, 0);
  for (let i = 0; i < out.curl.length; i++) out.curl[i] *= p.waistCurl; // her belly is flatter than a circle
  return out;
}

/** One hand laid on her own thigh, `p.thighAlong` of the way to her knee, her fingers towards it. `up` is her up. Fills in `out`. */
export function thighRest(out: BarHold, rig: Pick<GripRig, 'bones'>, side: number, up: THREE.Vector3, p: FriendParams = DEFAULT_PILLION_PARAMS): BarHold {
  const b = rig.bones;
  const knee = b[side > 0 ? 'LeftLeg' : 'RightLeg'];
  knee.updateWorldMatrix(true, false); // her feet have only just been put where they go
  _mid.setFromMatrixPosition(b[side > 0 ? 'LeftUpLeg' : 'RightUpLeg'].matrixWorld);
  _ahead.setFromMatrixPosition(knee.matrixWorld).sub(_mid);
  const long = _ahead.length();
  _ahead.normalize();
  _mid.addScaledVector(_ahead, long * (p.thighAlong - p.thighDrop * Math.max(0, -_ahead.dot(up)))); // nearer her as her knee drops away, or she couldn't reach
  _palm.copy(up).negate().addScaledVector(_ahead, up.dot(_ahead)).normalize();
  roundHold(out, rig, side, _mid, _ahead, _palm, p.thighSkin, 0, -0.18); // her fingers droop by themselves
  out.thumb = FLAT;
  out.curl.fill(0.03); // her thigh runs straight on under them: only as bent as a hand lies
  return out;
}
