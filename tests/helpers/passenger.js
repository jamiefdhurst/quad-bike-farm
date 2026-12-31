import * as THREE from 'three';
import { buildAllGirls } from './girlModels.js';
import { buildAllModels } from './vehicleModels.js';
import { drivingMethods } from '../../src/npc/companionDriving.ts';
import { reactingMethods } from '../../src/npc/companionReacting.ts';
import { donningMethods } from '../../src/npc/companionDonning.ts';
import { Companion } from '../../src/npc/companion.ts';
import { PillionPose } from '../../src/npc/pillionPose.ts';
import { SEAT_POSES } from '../../src/npc/poseMoves.ts';
import { DEFAULT_COMPANION_PARAMS } from '../../src/npc/companionParams.ts';
import { CHARACTERS } from '../../src/npc/characters.ts';
import { pillionOffset } from '../../src/npc/sitSpots.ts';
import { footMarksFor, placeFeet } from '../../src/npc/carFeet.ts';
import { chances } from '../../src/core/random.ts';

// A girl on the back of any vehicle that carries a passenger, run through the game's own posers (passengerHold.test.js, passengerArms.test.js).

export const SEATS = ['bruin', 'farm300', 'hornet', 'rb300', 'shepherd', 'ursa'];
export const STEP = 1 / 60;
export const v = () => new THREE.Vector3();
export const HANDS = ['Left', 'Right'];
// How the driver sits, and what the quad does under the two of them: [the driver's stance, the body's own speed and turn].
export const RIDES = {
  sat: [{}, {}],
  'the driver stood': [{ stand: 1 }, {}],
  'the driver sat back': [{ sitBack: 1 }, {}],
  'leant into a left turn': [{ lean: 0.25 }, { forward: 8, yaw: 0.6 }],
  'leant into a right turn': [{ lean: -0.25 }, { forward: 8, yaw: -0.6 }],
};
let girls;

/** Builds both girls and every vehicle; returns the vehicles by id. */
export async function passengers() {
  girls = await buildAllGirls();
  return Object.fromEntries((await buildAllModels()).map((m) => [m.id, m]));
}

/** Builds the girls again at one of the figures the game offers, their clothes with their textures, to be dressed; returns them. */
export async function girlsAt(figure) {
  girls = await buildAllGirls({ paint: true, figure });
  return girls;
}

const paramsOf = (id) => ({ ...DEFAULT_COMPANION_PARAMS, ...(CHARACTERS.find((c) => c.id === id)?.params ?? {}) });

function onSeat(rig, anchor, params) {
  anchor.add(rig.root);
  rig.root.quaternion.identity();
  rig.mixer.stopAllAction();
  rig.currentAction = null;
  rig.play('SitIdle', { fade: 0 });
  rig.legSpread = params.legSpread;
  rig.pose = SEAT_POSES.astride;
  rig.posers.length = 0;
  rig.gripSlide = undefined;
}

/** A stand-in girl with the game's own drive, reactions, helmet and seat. */
function girl() {
  const c = Object.create(Object.defineProperties({}, Object.assign({}, ...[drivingMethods, reactingMethods, donningMethods].map((m) => Object.getOwnPropertyDescriptors(m)))));
  for (const k of ['behindSomeone', 'atControls', 'claimedSeat', 'claimedQuad', 'fidgetFits', 'updateFidget', 'isSeated']) { const d = Object.getOwnPropertyDescriptor(Companion.prototype, k); if (d) Object.defineProperty(c, k, d); }
  return Object.assign(c, { reaction: null, donning: null, others: () => [], gripReach: 0, scene: new THREE.Scene() });
}

/** `who` on the back of `vehicle` for two seconds, her friend driving it as `ride` says, `you` or nobody in front of her. Runs `see` on them
 * as they sit. `act`: something she does then, { seconds, start(her, her friend driving), before(her) each step, each(what `see` is given) }, before it. */
export function ride(who, { model }, { ride: [stance, motion] = [{}, {}], alone = false, side = 0, fidget = null, bump = false, you = false, act = null }, see) {
  const her = girls.find((g) => g.id === who);
  const friend = alone || you ? null : girls.find((g) => g.id !== who);
  const at = { x: 0, y: 0, z: motion.forward ?? 0 };
  const quad = {
    model, rider: you ? { lookBack: 0 } : null, frontGirl: null, pillionAnchor: model.getObjectByName('pillionAnchor'), forwardSpeed: at.z,
    physics: { body: { linvel: () => at, angvel: () => ({ x: 0, y: motion.yaw ?? 0, z: 0 }) } },
  };
  let front = null;
  if (friend) {
    const params = paramsOf(friend.id);
    const { rig } = friend;
    const anchor = model.getObjectByName('riderAnchor');
    onSeat(rig, anchor, params);
    const hips = rig.measureHips('SitIdle', 0);
    const seat = v().set(-hips.x, -hips.y + params.driveSeatRaise - (anchor.userData.perch?.drop ?? 0), -hips.z + params.driveSeatForward);
    front = Object.assign(girl(), {
      chance: chances(1, 'test'), rig, root: rig.root, params, character: { id: friend.id }, quad,
      fsm: { is: (...s) => s.includes('driving'), time: 1, data: {} },
      ridingStance: { lean: 0, stand: 0, sitBack: 0, ...stance, live: true, update() {}, reset() {} },
    });
    rig.posers.push((dt) => front.poseDriving(dt), () => front.poseReacting());
    front.step = () => { front.updateReaction(STEP); rig.root.position.copy(seat); rig.mixer.update(STEP); rig.applyProcedural(STEP); placeFeet(rig, footMarksFor(anchor)); };
    quad.frontGirl = front;
  }
  const params = paramsOf(who);
  const { rig } = her;
  onSeat(rig, quad.pillionAnchor, params);
  const o = pillionOffset(rig.measureHips('SitIdle', 0), params, side, quad.pillionAnchor.userData.perch);
  if (side) { rig.legSpread = 0; rig.pose = SEAT_POSES.side ?? SEAT_POSES.astride; rig.root.rotation.y = side * params.sideSaddleTurn; }
  const feet = () => placeFeet(rig, footMarksFor(quad.pillionAnchor, side ? (side > 0 ? 'sideL' : 'sideR') : ''));
  const c = girl();
  Object.assign(c, {
    chance: chances(1, 'test'), rig, root: rig.root, quad, fidgetTimer: 9, fidget, sideAngle: side * params.sideSaddleTurn, params, poseCarFeet: feet, character: { id: who },
    fsm: { is: (...is) => is.includes('seated') }, seatKind: 'pillion', setUnderHelmet() {}, dozeK: 0, isDozing: false, reach: 0,
  });
  const pose = new PillionPose(c);
  pose.engage();
  rig.posers.push((dt) => pose.apply(dt), () => { if (!pose.footed) feet(); }, (dt) => c.poseDonning(dt), () => c.poseReacting());
  const step = (t) => {
    if (bump) at.y = 0.6 * Math.sin(t * 14);
    act?.before?.(c, t);
    front?.step();
    rig.root.position.set(o.x, o.y, o.z);
    pose.update(STEP);
    rig.mixer.update(STEP);
    c.updateReaction(STEP);
    rig.applyProcedural(STEP);
  };
  for (let t = 0; t < 2; t += STEP) step(t);
  model.updateMatrixWorld(true);
  const all = { rig, pose, friend: friend?.rig, model, her: c, front };
  if (act) {
    act.start?.(c, front);
    for (let t = 0; t < act.seconds; t += STEP) {
      step(2 + t);
      model.updateMatrixWorld(true);
      act.each(all, t);
    }
  }
  const out = see?.(all);
  for (const g of [her, friend]) if (g) { g.rig.posers.length = 0; g.rig.root.removeFromParent(); g.rig.root.rotation.set(0, 0, 0); }
  return out;
}

export const bodyOf = (rig) => { let mesh; rig.root.traverse((o) => { if (o.isSkinnedMesh && o.name === 'Woman') mesh ??= o; }); return mesh; };

/** What she shows, posed, as one list of triangles' corners in the world, only where `bone` says of the bone a corner most goes with. */
export function skinOf(rig, bone, only = null) {
  const out = [];
  const p = v();
  rig.root.traverse((o) => {
    if (!o.isSkinnedMesh || !o.visible || (only && o.name !== only)) return;
    const { position, skinIndex, skinWeight } = o.geometry.attributes;
    const names = o.skeleton.bones.map((b) => b.name);
    const most = (i) => names[skinIndex.getComponent(i, [0, 1, 2, 3].reduce((m, n) => (skinWeight.getComponent(i, n) > skinWeight.getComponent(i, m) ? n : m), 0))];
    const at = new Map();
    const place = (i) => { if (!at.has(i)) at.set(i, bone.test(most(i)) ? o.getVertexPosition(i, p).applyMatrix4(o.matrixWorld).clone() : null); return at.get(i); };
    const index = o.geometry.index?.array ?? [...Array(position.count).keys()];
    for (let t = 0; t < index.length; t += 3) {
      const tri = [place(index[t]), place(index[t + 1]), place(index[t + 2])];
      if (tri.every(Boolean)) out.push(tri);
    }
  });
  return out;
}

/** How far `point` is from the nearest of `tris`. */
export function gap(point, tris) {
  const tri = new THREE.Triangle();
  const on = v();
  let off = Infinity;
  for (const [a, b, c] of tris) off = Math.min(off, tri.set(a, b, c).closestPointToPoint(point, on).distanceTo(point));
  return off;
}

/** How far `point` is inside `tris`: what of them is still beyond it going `out`, or 0 with nothing there. */
export function inside(point, tris, out) {
  const ray = new THREE.Ray(point, out);
  const on = v();
  let far = 0;
  for (const [a, b, c] of tris) if (ray.intersectTriangle(a, b, c, false, on)) far = Math.max(far, on.distanceTo(point));
  return far;
}
