import * as THREE from 'three';
import { quickRays } from './rays.js';

// Rays at a girl's hips, for what comes through the hem of what she has on over it (plaidOverShorts.test.js, giletHem.test.js).

/** A plain world-space copy of `mesh` as posed now, hit from both sides. */
function posed(mesh) {
  const pos = mesh.geometry.attributes.position;
  const out = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();
  mesh.skeleton.update();
  for (let i = 0; i < pos.count; i++) {
    mesh.getVertexPosition(i, v);
    v.applyMatrix4(mesh.matrixWorld).toArray(out, i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(out, 3));
  geo.setIndex([...mesh.geometry.index.array]);
  const copy = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  copy.updateMatrixWorld(true);
  return quickRays(copy);
}

/**
 * Of rays at her hips from in front and round her sides, how many meet `inner` before `outer` where `outer` lies just behind it
 * (within `within`: not its inside, met through an open front), from `low` to `high` about the top of her shorts. `round`: how far round from
 * her front to look, in degrees (180: her back as well); `past`: and how far
 * round to start (120: her back alone).
 */
export function through(rig, inner, outer, { within, low, high, round = 80, past = 0 }) {
  const parts = [];
  for (const part of rig.outfitParts) part.traverse((o) => o.isSkinnedMesh && o.geometry.index && parts.push(o));
  const under = posed(parts.find((m) => m.name === inner));
  const over = posed(parts.find((m) => m.name === outer));
  const at = (n) => rig.bones[n].getWorldPosition(new THREE.Vector3());
  const hips = at('Hips');
  const up = at('Neck').sub(hips).normalize();
  const left = at('LeftArm').sub(at('RightArm'));
  left.addScaledVector(up, -left.dot(up)).normalize();
  const front = new THREE.Vector3().crossVectors(left, up);
  const waist = (rig.bones.Spine ? at('Spine') : hips).y - 0.012; // the top of her shorts, as outfit.js has it
  const ray = new THREE.Raycaster();
  const first = (m) => ray.intersectObject(m)[0]?.distance ?? Infinity;
  let n = 0;
  for (let y = waist + low; y <= waist + high; y += 0.004) {
    for (let deg = -round; deg <= round; deg += 2) {
      if (Math.abs(deg) < past) continue;
      const a = (deg * Math.PI) / 180;
      const dir = front.clone().multiplyScalar(Math.cos(a)).addScaledVector(left, Math.sin(a));
      ray.set(new THREE.Vector3(hips.x, y, hips.z).addScaledVector(dir, 0.6), dir.clone().negate());
      ray.far = 1;
      const o = first(over), u = first(under);
      if (u < o - 0.0005 && o - u < within && u < 0.6) n++; // on her near side: not the far leg, seen past the hem
    }
  }
  return n;
}

/**
 * Her bottoms are left undrawn under a jumper (outfit.ts, hideBottom). Of rays at her hips from all round, how many would meet them whole with
 * none of it in front or just behind (that is them coming through it), and as drawn meet neither: a hole under its hem.
 */
export function holes(rig, inner = 'jeans', outer = 'jumper') {
  const parts = [];
  for (const part of rig.outfitParts) part.traverse((o) => o.isSkinnedMesh && o.geometry.index && parts.push(o));
  const jeans = parts.find((m) => m.name === inner);
  const drawn = posed(jeans), over = posed(parts.find((m) => m.name === outer));
  const index = jeans.geometry.index;
  jeans.geometry.setIndex(rig.wardrobe.get('shorts').made.tris.flat());
  const whole = posed(jeans);
  jeans.geometry.setIndex(index);
  const hips = rig.bones.Hips.getWorldPosition(new THREE.Vector3());
  const ray = new THREE.Raycaster();
  const first = (m) => ray.intersectObject(m)[0]?.distance ?? Infinity;
  let n = 0;
  for (let y = hips.y - 0.12; y <= hips.y + 0.16; y += 0.004) {
    for (let deg = 0; deg < 360; deg += 3) {
      const dir = new THREE.Vector3(Math.sin((deg * Math.PI) / 180), 0, Math.cos((deg * Math.PI) / 180));
      ray.set(new THREE.Vector3(hips.x, y, hips.z).addScaledVector(dir, 0.6), dir.clone().negate());
      ray.far = 0.6;
      const w = first(whole);
      if (w < Infinity && first(over) > w + 0.03 && first(drawn) > w + 0.003) n++;
    }
  }
  return n;
}

/**
 * A top's tail is left undrawn inside a gilet (outfit.ts, insideSkirt). Of rays at her hips from all round, how many would meet it whole with
 * none of the gilet in front or just behind, and as drawn meet neither it nor her bottoms there: a hole under the gilet's hem.
 */
export function tailHoles(rig, tail, bottoms = 'jeans', outer = 'gilet') {
  const parts = [];
  for (const part of rig.outfitParts) part.traverse((o) => o.isSkinnedMesh && o.geometry.index && parts.push(o));
  const mesh = parts.find((m) => m.name === tail);
  const shown = [tail, bottoms, outer].map((name) => posed(parts.find((m) => m.name === name)));
  const index = mesh.geometry.index;
  mesh.geometry.setIndex(mesh.userData.shellIndex);
  const whole = posed(mesh);
  mesh.geometry.setIndex(index);
  const hips = rig.bones.Hips.getWorldPosition(new THREE.Vector3());
  const ray = new THREE.Raycaster();
  const first = (m) => ray.intersectObject(m)[0]?.distance ?? Infinity;
  let n = 0;
  for (let y = hips.y - 0.12; y <= hips.y + 0.1; y += 0.004) {
    for (let deg = 0; deg < 360; deg += 3) {
      const dir = new THREE.Vector3(Math.sin((deg * Math.PI) / 180), 0, Math.cos((deg * Math.PI) / 180));
      ray.set(new THREE.Vector3(hips.x, y, hips.z).addScaledVector(dir, 0.6), dir.clone().negate());
      ray.far = 0.6;
      const w = first(whole);
      if (w < Infinity && Math.min(...shown.map(first)) > w + 0.1) n++; // (as her belly folds, sat, the gilet's front is up to 8 cm in from where a jumper's hem stuck out)
    }
  }
  return n;
}
