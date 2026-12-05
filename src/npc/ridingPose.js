import * as THREE from 'three';
import { RidingStance } from './ridingStance.js';
import { solveTwoBone } from './armIK.js';

// Puts ridingStance.js's lean, stand and sit-back on a girl driving a quad (#189). Her hips move (up off the seat, back on it, a little to
// the inside of a turn), her spine follows (into the turn, forward over the bars stood up, back going downhill), her head comes back
// toward level as a rider's does, and her legs are reached back to where the sitting clip had her feet, so they stay on the footboards
// with her knees bending to take the lift. Runs inside poseDriving, before her hands go to the grips, so her arms follow her body.

const AXIS_X = new THREE.Vector3(1, 0, 0);
const AXIS_Z = new THREE.Vector3(0, 0, 1);
const LEGS = [['Left', 1], ['Right', -1]];
const _rq = new THREE.Quaternion();
const _pq = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _off = new THREE.Vector3();
const _pole = new THREE.Vector3();
const _feet = { Left: { at: new THREE.Vector3(), q: new THREE.Quaternion() }, Right: { at: new THREE.Vector3(), q: new THREE.Quaternion() } };

/** A quad she sits astride and can ride properly on: not the tractor, a side-by-side, a car, the mini moto or the ride-on mower (a chair, #193). */
export const ridesAstride = (c, q) => !!q && !q.tractor && !q.driverStand && !q.car && !c.motoRide && !q.unit?.spec.mower;

/** Driving a quad she sits astride, so her stance is live. */
export const ridingNow = (c) => c.fsm.is('driving') && !c.stranded && ridesAstride(c, c.quad);

/** The quad's motion in its own frame, as ridingStance.js takes it. */
function motionOf(q) {
  const body = q.physics.body;
  const lv = body.linvel();
  const av = body.angvel();
  const qq = q.model.quaternion;
  const fwd = _v.set(0, 0, 1).applyQuaternion(qq);
  const forward = lv.x * fwd.x + lv.y * fwd.y + lv.z * fwd.z;
  const slope = Math.asin(Math.max(-1, Math.min(1, fwd.y)));
  const up = _off.set(0, 1, 0).applyQuaternion(qq);
  return { forward, slope, up: lv.x * up.x + lv.y * up.y + lv.z * up.z, yawRate: av.x * up.x + av.y * up.y + av.z * up.z };
}

/**
 * Runs her stance on and poses it, by `k` (her reach to the grips: 0 getting on, 1 driving). Returns the stance (for the panel).
 * @param {object} c  the companion
 */
export function poseRiding(c, dt, k) {
  const q = c.quad;
  const live = k > 0.01 && ridingNow(c);
  const s = (c.ridingStance ??= new RidingStance(c.params));
  if (!live) {
    undoLift(c);
    if (s.live) s.reset();
    return s;
  }
  undoLift(c);
  s.update(dt, motionOf(q));
  const p = c.params;
  const rig = c.rig;
  const b = rig.bones;
  const lean = s.lean * k;
  const stand = smooth(s.stand) * k;
  const back = smooth(s.sitBack) * k;
  if (Math.abs(lean) < 1e-3 && stand < 1e-3 && back < 1e-3) return s;

  // Where the clip has her feet, to put them back after her hips move.
  for (const [side] of LEGS) {
    const foot = b[`${side}Foot`];
    if (!foot) continue;
    foot.getWorldPosition(_feet[side].at);
    foot.getWorldQuaternion(_feet[side].q);
  }

  // Hips: up off the seat and a touch forward stood up, over to the inside of a turn.
  rig.root.getWorldQuaternion(_rq);
  const lift = (c.rideLift ??= { from: new THREE.Vector3(), to: new THREE.Vector3(), on: false });
  if (b.Hips?.parent) lift.from.copy(b.Hips.position);
  moveHips(c, _off.set(lean * 0.12, stand * p.rideStandLift, stand * 0.08));
  // Spine: into the turn (positive lean is to her left, a negative turn about Z), forward over the bars stood up.
  rig.rotateAboutRootAxis(b.Spine, AXIS_Z, -lean * 0.5);
  rig.rotateAboutRootAxis(b.Spine1, AXIS_Z, -lean * 0.5);
  rig.rotateAboutRootAxis(b.Spine, AXIS_X, stand * 0.5);
  // Downhill: her seat slides back on the seat and her body goes back.
  if (back > 1e-3) {
    moveHips(c, _off.set(0, 0, -back * p.rideSitBackSlide));
    rig.rotateAboutRootAxis(b.Spine, AXIS_X, -back * p.rideSitBackLean);
  }
  // Her head back toward level, as a rider keeps her eyes level through a turn.
  rig.rotateAboutRootAxis(b.Neck, AXIS_Z, lean * 0.6);
  rig.rotateAboutRootAxis(b.Neck, AXIS_X, -stand * 0.35 + back * p.rideSitBackLean * 0.5);
  if (b.Hips?.parent) {
    lift.to.copy(b.Hips.position);
    lift.on = true;
  }

  // Legs back to her feet on the footboards, knees forward and a little out.
  rig.root.getWorldQuaternion(_rq);
  for (const [side, sign] of LEGS) {
    const upper = b[`${side}UpLeg`];
    const lower = b[`${side}Leg`];
    const foot = b[`${side}Foot`];
    if (!upper || !lower || !foot) continue;
    lower.getWorldPosition(_pole).add(_off.set(sign * 0.12, 0.05, 0.3).applyQuaternion(_rq));
    solveTwoBone(upper, lower, foot, _feet[side].at, _pole, 1);
    // And the foot as it was, flat on the board.
    foot.parent.getWorldQuaternion(_pq).invert();
    foot.quaternion.copy(_pq.multiply(_feet[side].q));
    foot.updateMatrixWorld(true);
  }
  return s;
}

/** Moves her hips by `off` (metres, in her root's frame). */
function moveHips(c, off) {
  const hips = c.rig.bones.Hips;
  if (!hips?.parent || off.lengthSq() < 1e-10) return;
  hips.getWorldPosition(_v).add(off.applyQuaternion(_rq));
  hips.parent.worldToLocal(_v);
  hips.position.copy(_v);
  hips.updateMatrixWorld(true);
}

/** Takes last frame's lift off her hips if nothing has set them since (a clip with no track for them leaves them where they were put). */
function undoLift(c) {
  const lift = c.rideLift;
  if (!lift?.on) return;
  lift.on = false;
  const hips = c.rig.bones.Hips;
  if (hips && hips.position.distanceToSquared(lift.to) < 1e-12) hips.position.copy(lift.from);
}

function smooth(t) {
  return t * t * (3 - 2 * t);
}
