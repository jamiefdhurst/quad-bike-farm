import * as THREE from 'three';
import { bodyMesh, hairMask } from './outfit.js';
import { fitWornBelt } from '../vehicle/detail/beltFit.js';
import { wornBeltGeometry } from '../vehicle/detail/belts.js';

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
/** Metres over her hips the lap belt's triangles stop (a triangle wholly above): over that is her bust, which it goes under. */
export const LAP_TOP = 0.12;


const _v = new THREE.Vector3();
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
      if (!pressed.lap && tri.some((k) => positions[k * 3 + 1] < top)) lap.push(...tri);
    }
  }
  return { sash: { positions, tris: sash }, lap: { positions, tris: lap } };
}

/** Her hips in `frame`'s coordinates. */
export function hipsIn(rig, frame) {
  return frame.worldToLocal(rig.bones.Hips.getWorldPosition(new THREE.Vector3())).toArray();
}

/**
 * Lays a seat's worn belt (belts.js buildSeatBelt) over the girl sat in it, once for her as she is dressed: again only if someone else
 * sits there, or she puts on or takes off a layer or her hood. Returns whether it was laid just now. `outfit`: what she has on (it is a
 * new object whenever that changes).
 */
export function fitBeltTo(belt, rig, outfit) {
  const run = belt?.userData.beltRun;
  if (!run) return false;
  const was = belt.userData.fittedTo;
  if (was && was.rig === rig && was.outfit === outfit && was.hood === !!rig.hoodIsUp) return false;
  const frame = belt; // the webbing is drawn in the belt group's own frame (the vehicle's: the group sits at its origin)
  const hips = hipsIn(rig, frame);
  const runs = fitWornBelt(run, hips, run.out, beltShape(rig, frame));
  const mesh = belt.getObjectByName('beltWorn');
  mesh.geometry.dispose();
  mesh.geometry = wornBeltGeometry(runs);
  belt.userData.fittedTo = { rig, outfit, hood: !!rig.hoodIsUp };
  return true;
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
 * Lays each girl's worn belt in a vehicle over her (fitBeltTo), each frame it might need it: `girlIn` is seat -> the girl sat there. The
 * belts are found as poseUtvBelts found them, on the model.
 */
export function fitGirlsBelts(q, girlIn) {
  const worn = q.belts.worn();
  for (const [seat, c] of Object.entries(girlIn)) {
    if (!worn[seat]) continue;
    const belt = q.model.userData.belts?.[seat]?.worn?.parent;
    if (belt) fitBeltTo(belt, c.rig, c.outfit);
  }
}
