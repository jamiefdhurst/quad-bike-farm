import * as THREE from 'three';
import { bodyMesh, hairMask } from './outfit.js';
import { fitWornBelt } from '../vehicle/detail/beltFit.js';
import { wornBeltGeometry, seatBeltWornGeometry } from '../vehicle/detail/belts.js';

// A girl's shape for her seat belt to lie on (#305, vehicle/detail/beltFit.js): the points of her skin and whatever she has on, posed as
// she sits now, in the vehicle's frame. Only her body from the hips to the neck and the tops of her arms and thighs: her head and the
// ponytail are above anything a belt crosses, it may pass through her hair as her collar does (the clothes test, #199), and her forearms
// and hands rest on the lap belt.

/** The bones a point of her skin counts for: what a belt crosses. */
export const BELT_BONES = new Set(['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'LeftShoulder', 'RightShoulder', 'LeftArm', 'RightArm', 'LeftUpLeg', 'RightUpLeg']);
/** The bones a point of her clothes doesn't count for: her sleeves move with her forearms, which rest on the lap belt. */
export const OFF_BELT = /ForeArm|Hand/;
/**
 * Soft things she has on that a belt presses flat rather than lies over: her hood, up or bunched behind her neck, and her tie, which
 * hangs down over the lap belt (the sash lies over it, flat on her shirt).
 */
export const PRESSED = { sash: /^hood(Up|Down)$/, lap: /^(hood(Up|Down)|tie)$/ };
/**
 * Metres over her hips the lap belt's triangles stop: over that is her bust, which it goes under, and what hangs from it (her top's or coat's
 * front, a placket), which hangs over it.
 */
export const LAP_TOP = 0.12;


const _v = new THREE.Vector3();
const _f = new THREE.Vector3();
const _a = new THREE.Vector3();
const _m = new THREE.Matrix4();

function shown(o) {
  for (let p = o; p; p = p.parent) if (!p.visible) return false;
  return true;
}

/** The bone a point mostly moves with (a skinned mesh's heaviest weight), or the bone a rigid piece hangs from. */
export function boneOf(mesh, i) {
  if (!mesh.isSkinnedMesh) {
    for (let p = mesh.parent; p; p = p.parent) if (p.isBone) return p.name;
    return null;
  }
  const si = mesh.geometry.attributes.skinIndex;
  const sw = mesh.geometry.attributes.skinWeight;
  let best = 0;
  for (let k = 1; k < 4; k++) if (sw.getComponent(i, k) > sw.getComponent(i, best)) best = k;
  return mesh.skeleton.bones[si.getComponent(i, best)]?.name ?? null;
}

/** Her skin and every piece she has on and shows (a hood down, not up). */
function meshesOf(rig) {
  const out = [bodyMesh(rig)];
  for (const part of rig.outfitParts ?? []) {
    part.traverse((o) => {
      if (o.isMesh && o.geometry.attributes.position && !/^ponytail/.test(o.name) && shown(o)) out.push(o);
    });
  }
  return out.filter(Boolean);
}

/**
 * What a belt lies on, as she is posed now: the triangles of her skin and everything she has on that a belt crosses, as { sash, lap },
 * each { positions, tris }: flat [x, y, z, ...] points in `frame`'s coordinates (the vehicle's) and three indices to a triangle.
 */
export function beltShape(rig, frame) {
  rig.root.updateMatrixWorld(true);
  frame.updateMatrixWorld(true);
  const toFrame = _m.copy(frame.matrixWorld).invert();
  const body = bodyMesh(rig);
  const top = hipsIn(rig, frame)[1] + LAP_TOP;
  const positions = [];
  const sash = [];
  const lap = [];
  for (const mesh of meshesOf(rig)) {
    const geo = mesh.geometry;
    const pos = geo.attributes.position;
    const hair = mesh === body ? hairMask(body) : null;
    const counts = mesh === body ? (i) => !hair[i] && BELT_BONES.has(boneOf(mesh, i)) : (i) => !OFF_BELT.test(boneOf(mesh, i) ?? '');
    const pressed = { sash: PRESSED.sash.test(mesh.name), lap: PRESSED.lap.test(mesh.name) };
    const at = new Map(); // her point -> its place in `positions`, for the points a belt crosses
    const place = (i) => {
      if (at.has(i)) return at.get(i);
      let k = -1;
      if (counts(i)) {
        if (mesh.isSkinnedMesh) mesh.getVertexPosition(i, _v);
        else _v.fromBufferAttribute(pos, i);
        _v.applyMatrix4(mesh.matrixWorld).applyMatrix4(toFrame);
        k = positions.length / 3;
        positions.push(_v.x, _v.y, _v.z);
      }
      at.set(i, k);
      return k;
    };
    const index = geo.index?.array;
    const n = index ? index.length : pos.count;
    for (let t = 0; t + 2 < n; t += 3) {
      const tri = [0, 1, 2].map((c) => place(index ? index[t + c] : t + c));
      if (tri.some((k) => k < 0)) continue;
      if (!pressed.sash) sash.push(...tri);
      // Her skin up to her bust; her clothes only where they don't hang from over it (a coat's front, a placket), which go over the lap belt.
      const under = mesh === body ? tri.some((k) => positions[k * 3 + 1] < top) : tri.every((k) => positions[k * 3 + 1] < top);
      if (!pressed.lap && under) lap.push(...tri);
    }
  }
  return { sash: { positions, tris: sash }, lap: { positions, tris: lap } };
}

/** Her hips in `frame`'s coordinates. */
export function hipsIn(rig, frame) {
  return frame.worldToLocal(rig.bones.Hips.getWorldPosition(new THREE.Vector3())).toArray();
}

/** The bones a laid point of the belt moves with, the nearest of them: her spine, her hips and her shoulders. */
export const FOLLOW_BONES = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'LeftShoulder', 'RightShoulder'];
/** And near the top of an arm, partly the arm too, so the belt rides up on her shoulder as she lifts it: up to ARM_SHARE within ARM_NEAR m of it. */
export const ARM_BONES = ['LeftArm', 'RightArm'];
export const ARM_NEAR = 0.1;
export const ARM_SHARE = 0.6;

/**
 * Lays a seat's worn belt (belts.js buildSeatBelt) over the girl sat in it, once for her as she is dressed: again only if someone else
 * sits there, or she puts on or takes off a layer or her hood. Each laid point is tied to the nearest of her FOLLOW_BONES (and partly to
 * the top of her arm, by her shoulder), so the belt moves with her as she sits (followBelt). Returns whether it was laid just now. `outfit`: what she has on (a new object whenever that
 * changes).
 */
export function fitBeltTo(belt, rig, outfit) {
  const run = belt?.userData.beltRun;
  if (!run) return false;
  const was = belt.userData.fittedTo;
  if (was && was.rig === rig && was.outfit === outfit && was.hood === !!rig.hoodIsUp) return false;
  const frame = belt; // the webbing is drawn in the belt group's own frame (the vehicle's: the group sits at its origin)
  const neck = rig.bones.Neck ? frame.worldToLocal(rig.bones.Neck.getWorldPosition(new THREE.Vector3())).toArray() : null;
  const runs = fitWornBelt(run, hipsIn(rig, frame), run.out, beltShape(rig, frame), undefined, neck);
  // Each laid point (not the ends, on the car) in the frame of the bone nearest it, with the way it faces.
  frame.updateMatrixWorld(true);
  const bones = FOLLOW_BONES.map((n) => rig.bones[n]).filter(Boolean);
  const arms = ARM_BONES.map((n) => rig.bones[n]).filter(Boolean);
  const tie = ({ points, faces }) =>
    points.map((p, i) => {
      if (i === 0 || i === points.length - 1) return { at: p, face: faces[i] };
      const world = frame.localToWorld(new THREE.Vector3(...p));
      let bone = bones[0];
      for (const b of bones) if (b.getWorldPosition(_v).distanceTo(world) < bone.getWorldPosition(_v).distanceTo(world)) bone = b;
      const local = (b) => {
        const inv = new THREE.Matrix4().copy(b.matrixWorld).invert();
        return { at: world.clone().applyMatrix4(inv), face: new THREE.Vector3(...faces[i]).transformDirection(frame.matrixWorld).transformDirection(inv) };
      };
      const arm = arms.reduce((a, b) => (!a || b.getWorldPosition(_v).distanceTo(world) < a.getWorldPosition(_f).distanceTo(world) ? b : a), null);
      const share = arm ? ARM_SHARE * Math.max(0, 1 - arm.getWorldPosition(_v).distanceTo(world) / ARM_NEAR) : 0;
      return { bone, ...local(bone), arm: share > 0 ? { bone: arm, share, ...local(arm) } : null };
    });
  belt.userData.follow = { diagonal: runs.diagonal && tie(runs.diagonal), lap: tie(runs.lap) };
  belt.userData.fittedTo = { rig, outfit, hood: !!rig.hoodIsUp };
  followBelt(belt);
  return true;
}

/** Draws a laid belt where her bones have carried its points this frame, its ends where they are on the car. */
export function followBelt(belt) {
  const follow = belt.userData.follow;
  if (!follow) return;
  const toFrame = _m.copy(belt.matrixWorld).invert();
  const place = (tied) => {
    const points = [];
    const faces = [];
    for (const t of tied) {
      if (!t.bone) {
        points.push(t.at);
        faces.push(t.face);
        continue;
      }
      _v.copy(t.at).applyMatrix4(t.bone.matrixWorld);
      _f.copy(t.face).transformDirection(t.bone.matrixWorld);
      if (t.arm) {
        _v.lerp(_a.copy(t.arm.at).applyMatrix4(t.arm.bone.matrixWorld), t.arm.share);
        _f.lerp(_a.copy(t.arm.face).transformDirection(t.arm.bone.matrixWorld), t.arm.share).normalize();
      }
      points.push(_v.applyMatrix4(toFrame).toArray());
      faces.push(_f.transformDirection(toFrame).toArray());
    }
    return { points, faces };
  };
  const made = wornBeltGeometry({ diagonal: follow.diagonal && place(follow.diagonal), lap: place(follow.lap) });
  const mesh = belt.getObjectByName('beltWorn');
  const pos = mesh.geometry.attributes.position;
  if (pos && pos.count === made.attributes.position.count && mesh.userData.laid) {
    // The same shape each frame: its points moved in place, not a new geometry.
    pos.array.set(made.attributes.position.array);
    pos.needsUpdate = true;
    mesh.geometry.attributes.normal.array.set(made.attributes.normal.array);
    mesh.geometry.attributes.normal.needsUpdate = true;
    mesh.geometry.computeBoundingSphere();
    made.dispose();
  } else {
    mesh.geometry.dispose();
    mesh.geometry = made;
    mesh.userData.laid = true;
  }
}

/** Puts a belt a girl wore back to the seat's own shape (yours, or nobody's), as buildSeatBelt made it. */
export function unlayBelt(belt) {
  if (!belt?.userData.fittedTo) return;
  const run = belt.userData.beltRun;
  const mesh = belt.getObjectByName('beltWorn');
  mesh.geometry.dispose();
  mesh.geometry = seatBeltWornGeometry(run);
  mesh.userData.laid = false;
  belt.userData.fittedTo = null;
  belt.userData.follow = null;
}

/**
 * Which girl is sat in which of a vehicle's belted seats (those in `seats`): at the wheel of `q` driving it, or sat in a seat of its
 * `mount`. Seat -> the girl.
 */
export function girlsSeated(q, mount, companions, seats) {
  const out = {};
  for (const c of companions) {
    const seat = c.fsm.is('driving') && c.quad === q ? 'driver' : c.fsm.is('onTrailer') && c.trailer === mount ? c.traSlot?.name ?? null : null;
    if (seat && seat in seats) out[seat] = c;
  }
  return out;
}

/**
 * Each frame: lays each girl's worn belt in a vehicle over her (fitBeltTo) and moves it with her (followBelt), and puts a belt back to
 * the seat's own shape once she has gone from the seat. `girlIn` is seat -> the girl sat there; the belts are found as poseUtvBelts found
 * them, on the model.
 */
export function fitGirlsBelts(q, girlIn) {
  const worn = q.belts.worn();
  for (const [seat, p] of Object.entries(q.model.userData.belts ?? {})) {
    const belt = p?.worn?.parent;
    if (!belt) continue;
    const c = girlIn[seat];
    if (!c || !worn[seat]) {
      if (!c) unlayBelt(belt); // you, or nobody: the seat's own shape again
      continue;
    }
    if (!fitBeltTo(belt, c.rig, c.outfit)) followBelt(belt);
  }
}
