import * as THREE from 'three';
import { solveTwoBone, rotateBoneWorld } from './armIK.ts';
import { footMarkName } from '../vehicle/footMarks.ts';

// Her feet in a car (#610). The sitting clip hangs her shins straight down, which on a quad's seat or a cab's bench finds the footrest or the
// floor, but a car's seat is only about 22 cm above its floor, and her feet went 20 cm through it. In a seat whose car has foot marks
// (vehicle/footMarks.ts) each leg is reached to its mark with the arms' two-bone IK, the knee kept as near where the clip has it as the
// reach allows (her thighs stay on the seat, where her worn belt is laid over them), and the foot turned so it lies as it does stood on
// the ground: flat on the floor in front of the passenger's seat, and on the pads of the clutch and the accelerator at the wheel, its heel
// down on the floor; in a car's back seats on the floor behind the front seats, her knees up (#1608). Nothing changes in a seat without marks.

/** One foot as she stands (footShape). */
export interface FootShape { ahead: number, up: number, lift: number, across: THREE.Vector3 }

/** Both feet as she stands, by side. */
export interface FootShapes { L: FootShape, R: FootShape }

/** A seat's foot marks (footMarksFor): the left and right, how far out her knees go if the seat says, and how far both lean over to her left. */
export interface FootMarks { L: THREE.Object3D, R: THREE.Object3D, kneesOut?: number, kneesOver?: number }

/** What her feet read and keep on her rig (npc/characterRig.ts). */
export interface FeetRig {
  model: THREE.Object3D,
  root: THREE.Object3D,
  bones: Partial<Record<string, THREE.Object3D>>,
  footShape?: FootShapes,
  withRestPose(fn: () => void): void,
}

const SIDES: readonly (readonly ['L' | 'R', string, number])[] = [['L', 'Left', 1], ['R', 'Right', -1]];
const KNEES_OUT = 0.08; // metres each knee's pole is out to its side from where the clip has it, unless the marks say otherwise
const SOLE_CLEAR = 0.012; // metres her ball is put above the mark, as the edge of her sole rolls a little lower than the ball
const _rq = new THREE.Quaternion();
const _mq = new THREE.Quaternion();
const _q = new THREE.Quaternion();
const _fwd0 = new THREE.Vector3();
const _left = new THREE.Vector3();
const _up = new THREE.Vector3();
const _n = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _ball = new THREE.Vector3();
const _ankle = new THREE.Vector3();
const _pole = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _u = new THREE.Vector3();
const _v = new THREE.Vector3();
const _w = new THREE.Vector3();

const boneOf = (rig: FeetRig, name: string): THREE.Object3D | undefined => rig.bones[name] ?? rig.model.getObjectByName(name);

/** A bone she must have: as the old code, which read its place straight away, a missing one is an error. */
function mustBone(rig: FeetRig, name: string): THREE.Object3D {
  const bone = boneOf(rig, name);
  if (!bone) throw new TypeError(`footShape: her rig has no ${name}`);
  return bone;
}

/** The marks for the seat whose anchor is `anchor` (an Object3D in a vehicle's model), { L, R }, or null where it has none. Kept on the anchor. */
export function footMarksFor(anchor: THREE.Object3D | null | undefined, variant = ''): FootMarks | null {
  if (!anchor?.parent) return null;
  const kept: Record<string, FootMarks | null | undefined> = (anchor.userData.footMarks ??= {});
  let marks = kept[variant];
  if (marks === undefined) {
    const L = anchor.parent.getObjectByName(footMarkName(anchor.name, 'L', variant));
    const R = anchor.parent.getObjectByName(footMarkName(anchor.name, 'R', variant));
    marks = kept[variant] = L && R ? { L, R, kneesOut: L.userData.kneesOut, kneesOver: L.userData.kneesOver } : null; // a seat whose knees go together (side-saddle) says so on its left mark
  }
  return marks;
}

/**
 * Her foot as she stands, from her rest pose, per side: `ahead` (the ball, her ToeBase, in front of the ankle), `up` (the ankle above the
 * ball) and `lift` (the ball above her soles, the ground she stands on), in metres, and `across` (her left, in the foot bone's own frame,
 * for keeping the sole flat rather than rolled onto an edge). Measured once and kept on the rig.
 */
export function footShape(rig: FeetRig): FootShapes {
  if (rig.footShape) return rig.footShape;
  const out: Partial<FootShapes> = {};
  rig.withRestPose(() => {
    rig.root.getWorldQuaternion(_rq).invert();
    const ground = rig.root.getWorldPosition(new THREE.Vector3());
    for (const [s, name] of SIDES) {
      const ankle = mustBone(rig, `${name}Foot`).getWorldPosition(new THREE.Vector3());
      const ball = mustBone(rig, `${name}ToeBase`).getWorldPosition(new THREE.Vector3());
      const d = ball.clone().sub(ankle).applyQuaternion(_rq);
      const footQ = mustBone(rig, `${name}Foot`).getWorldQuaternion(new THREE.Quaternion());
      const across = new THREE.Vector3(1, 0, 0).applyQuaternion(_rq.clone().invert()).applyQuaternion(footQ.invert());
      out[s] = { ahead: Math.hypot(d.x, d.z), up: -d.y, lift: ball.sub(ground).applyQuaternion(_rq).y, across };
    }
  });
  const { L, R } = out;
  if (!L || !R) throw new TypeError('footShape: her rest pose was not run');
  return (rig.footShape = { L, R });
}

/** Puts her feet on `marks` ({ L, R }, footMarksFor), by `weight` (0 leaves the clip's legs, 1 is on the marks). Run after her pose is set. */
export function placeFeet(rig: FeetRig, marks: FootMarks | null | undefined, weight = 1): void {
  if (!marks || weight <= 0.001) return;
  const shape = footShape(rig);
  rig.root.getWorldQuaternion(_rq);
  _fwd0.set(0, 0, 1).applyQuaternion(_rq);
  _left.set(1, 0, 0).applyQuaternion(_rq);
  _up.set(0, 1, 0).applyQuaternion(_rq);
  for (const [s, name, side] of SIDES) {
    const upper = boneOf(rig, `${name}UpLeg`);
    const lower = boneOf(rig, `${name}Leg`);
    const foot = boneOf(rig, `${name}Foot`);
    const toe = boneOf(rig, `${name}ToeBase`);
    if (!upper || !lower || !foot || !toe) continue;
    const f = shape[s];
    const mark = marks[s];
    // The face the sole goes on, and her forward along it (up the pedal's pad, flat along the floor).
    mark.getWorldPosition(_ball);
    _n.set(0, 1, 0).applyQuaternion(mark.getWorldQuaternion(_mq));
    _fwd.copy(_fwd0).addScaledVector(_n, -_fwd0.dot(_n)).normalize();
    _ball.addScaledVector(_n, f.lift + SOLE_CLEAR);
    _ankle.copy(_ball).addScaledVector(_fwd, -f.ahead).addScaledVector(_n, f.up);
    // The knee kept where the sitting clip has it, as near as the reach allows: her thighs stay on the seat as her worn belt was laid for.
    lower.getWorldPosition(_pole).addScaledVector(_up, 0.05).addScaledVector(_left, side * (marks.kneesOut ?? KNEES_OUT) + (marks.kneesOver ?? 0));
    solveTwoBone(upper, lower, foot, _ankle, _pole, weight);
    // The foot turned so its ball comes down on the mark: flat, as she'd put it on the ground.
    foot.getWorldPosition(_a);
    toe.getWorldPosition(_b);
    _u.copy(_b).sub(_a).normalize();
    _v.copy(_ball).sub(_a).normalize();
    rotateBoneWorld(foot, _q.setFromUnitVectors(_u, _v), weight);
    // And turned about its length so the sole lies flat on it, not rolled onto an edge as her knees go out.
    _u.copy(f.across).applyQuaternion(foot.getWorldQuaternion(_mq));
    _w.crossVectors(_n, _v);
    _u.addScaledVector(_v, -_u.dot(_v));
    _w.addScaledVector(_v, -_w.dot(_v));
    if (_u.lengthSq() > 1e-8 && _w.lengthSq() > 1e-8) rotateBoneWorld(foot, _q.setFromUnitVectors(_u.normalize(), _w.normalize()), weight);
    foot.updateMatrixWorld(true);
  }
}
