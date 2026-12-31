import * as THREE from 'three';
import { describe, it, expect, beforeAll } from 'vitest';
import { quickRays } from './rays.js';
import { buildAllGirls } from './girlModels.js';

// Clothes poking through (#199, was TODO 308): each girl dressed as the game dresses her, posed as the game poses her, and how far
// any of her cloth goes inside her or inside the layer of cloth under it, measured in node with no WebGL.
//
// Every point of cloth is pinned, in the rest pose the clothes are fitted in, to the surface straight under it along its normal: her
// skin, or the cloth it lies on (a polo under a plaid, a jumper under a coat). In each pose that spot of the surface is found again
// on its posed triangle, and how far the cloth point is behind it is how far it pokes in. Pinned rather than fired at afresh in each
// pose, so her own body crossing itself (a hand pressed to her hip, her arm into her side, her thighs into her belly sat down) is not
// taken for cloth poking through: only the surface a piece covers counts.
//
// Two measures, each with its limit (the girls' decisions file, "A test for clothes poking through (#199, was TODO 308)"):
// - as made: in the rest pose, the share of each piece more than BEHIND inside her: a garment (a top, a jumper, a coat, the
//   shorts) or a trim (a collar, a placket, buttons, a tie, wellies), each with its limit. A share, not its deepest point: a top
//   bridging under her bust is behind the underside of it by design (nothing shows there), but that is a small part of the top, and
//   a garment pushed into her is nearly all of it.
// - posed: how much further any piece (trims too: collars, plackets, buttons, a tie, a hood, wellies) goes behind the surface it covers
//   than it was as made, in each pose. What moving does.
// The limits are a little over the worst of today's clothes, so anything that makes them worse fails. `CLOTHES_REPORT=1 npx vitest run
// tests/clothesThrough` prints every reading, the worst first, to set them again by when clothes are changed on purpose.

const BELOW = 0.05; // metres in from a cloth point to look for the surface it covers
const ABOVE = 0.03; // and out from it, for her skin it is already behind as made (a garment cut too tight, or pushed in)
const MOVES_WITH = 0.25; // skin weight for a bone to count as one a point moves with
const PINNED_AT_LEAST = 0.5; // of a garment's drawn points: one that found what it covers for fewer is not being measured
const TRIM_PINNED_AT_LEAST = 0.3; // of a trim's: a collar's stand and a placket's edges reach past what they lie on
const UNMEASURED = /^hood(Up|Down)$/; // a hood stands well off her head, so most of it finds nothing under it
// Not cloth: a trainer (#183) is a shoe of its own standing off her foot, its top closed round her ankle, so its top lies inside her leg by
// design and its sides find nothing under them. Her foot staying inside it is checked instead (clothesThrough.test.js, "keeps her feet inside").
export const SOLID = /Trainer$/;
const BEHIND = 0.005; // metres behind what it covers for a point of a garment to count as inside, as made

/** A garment held to its own limit in a pose. A coat with her arms up: 40 mm, Amy's wax jacket over a cardigan or a rugby shirt, in the crease of her armpit (#2302). */
const POSED_OWN = { armsUp: { coat: 0.041 } };

/** The garments as a whole; the rest (collars, plackets, buttons, a tie, a hood, wellies) are trims, each with its own as-made limit. */
export const GARMENTS = /^(polo|overPolo|plaid|shirt|cropTop|cardigan|rugby|jumper|gilet|coat|shorts|jeans|leggings|joggers|boilerSuit|boiler|dungarees)$/;

/**
 * `made`: the share of a garment that may be inside her as made. `posed`: metres each pose may add to how far any piece is behind what
 * it covers. Each is a little over the worst of today's clothes, in the comment (both girls, every outfit in OUTFITS_TRIED).
 */
export const LIMITS = {
  made: 0.05, // 2%: Jess's jumper, under her bust
  // A trim's share inside her as made: 5% unless named. A collar's wall stands round her neck and part of its inside faces the same way
  // as her neck under it, so it reads as behind it.
  trimMade: { default: 0.05, poloCollar: 0.32, shirtCollar: 0.25, coatCollar: 0.25, doublePoloCollar: 0.16, plaidCollar: 0.15, boilerCollar: 0.1, rugbyCollar: 0.3 }, // a boiler suit's: 8% over the crop-top, round her bare neck (#185); a rugby shirt's (#869): its stand round her neck, as the polo's
  posed: {
    stood: 0.003, // nothing
    astride: 0.04, // 37 mm: Jess's wax jacket into her shorts, at the top of her thigh
    driving: 0.044, // 40 mm: Amy's second polo into her belly, leant to the bars
    armsUp: 0.031, // 30 mm: Jess's gilet over an open plaid
    gripping: 0.04, // 37 mm: Jess's wax jacket into her shorts, as astride
    sideSaddle: 0.04, // 37 mm: Jess's wax jacket into her shorts
  },
  shaken: 0.048, // 46 mm: Jess's tie into her shirt's placket. How much further the shake at its furthest takes a piece in than held still (#1696)
};

// The body shake at its furthest each way (bodyShakeView.js), in the poses she shakes in: stood (running) and driving (#1696).
const SHAKE_WAYS = { up: [0, 1, 0], down: [0, -1, 0], forward: [0, 0, 1], back: [0, 0, -1], left: [1, 0, 0], right: [-1, 0, 0] };
const SHAKE_POSES = ['stood', 'driving'];

// Poses as the game makes them: the model's clips, the thighs swung out to straddle a seat (Companion `legSpread`, 0.38), leant to
// the bars as `poseDriving` does (0.18), and hands placed by the same two-bone reach the game uses, from her shoulders in her own frame
// (x to her left, y up, z forward): on the grips, on the pillion's rails, and up as Jess cheers (`poseReacting`, `reactCheerArms` 1). Side-saddle is sat with
// her legs together (`seatSpread` is 0 for it); turning her on the seat turns all of her and changes nothing here.
export const POSES = {
  stood: { clip: 'Idle' },
  astride: { clip: 'SitIdle', spread: 0.38 },
  driving: { clip: 'SitIdle', spread: 0.38, lean: 0.18, hands: { at: [-0.08, -0.3, 0.42], pole: [0.35, -0.25, -0.1] } },
  armsUp: { clip: 'Idle', hands: { at: [0.28, 0.5, 0.1], pole: [0.5, 0, -0.1] } },
  // Her hands down beside her hips, as low as they go, her elbows out and back (#306): how she sat on the back alone until her hands went on her
  // thighs (friendHold.ts), and still the hardest her clothes are pulled that way.
  gripping: { clip: 'SitIdle', spread: 0.38, hands: { at: [0.05, -0.47, 0.05], pole: [0.3, 0, -0.3] } },
  sideSaddle: { clip: 'SitIdle', spread: 0 },
};

const ARMS = [
  ['LeftArm', 'LeftForeArm', 'LeftHand', 1],
  ['RightArm', 'RightForeArm', 'RightHand', -1],
];

/** Puts her in one of POSES. */
export async function pose(rig, { clip, spread = 0, lean = 0, hands = null }) {
  const { solveTwoBone } = await import('../../src/npc/armIK.ts');
  rig.mixer.stopAllAction();
  rig.currentAction = null;
  rig.play(clip, { fade: 0 });
  rig.mixer.update(0);
  rig.legSpread = spread;
  rig.applyProcedural(0);
  if (lean) rig.rotateAboutRootAxis(rig.bones.Spine1, new THREE.Vector3(1, 0, 0), lean);
  if (hands) {
    rig.root.updateMatrixWorld(true);
    for (const [arm, fore, hand, s] of ARMS) {
      const shoulder = rig.root.worldToLocal(rig.bones[arm].getWorldPosition(new THREE.Vector3()));
      const place = ([x, y, z]) => rig.root.localToWorld(shoulder.clone().add(new THREE.Vector3(s * x, y, z)));
      solveTwoBone(rig.bones[arm], rig.bones[fore], rig.bones[hand], place(hands.at), place(hands.pole), 1);
    }
  }
  rig.root.updateMatrixWorld(true);
}

/**
 * The outfits tried: every kind of top she is dealt (outfits.js), a shirt and tie both ways, and the layers over them (a jumper, a wax
 * jacket over a jumper, and one with its hood up). Each is [layers, style, hood up].
 */
export const OUTFITS_TRIED = {
  polo: [{}, { kind: 'polo' }],
  plaid: [{}, { kind: 'plaid' }],
  plaidOpen: [{}, { kind: 'plaid', plaidOpen: true }],
  doublePolo: [{}, { kind: 'doublePolo' }],
  cropTop: [{}, { kind: 'cropTop' }],
  shirtTie: [{}, { kind: 'shirtTie' }],
  shirtTieLoose: [{}, { kind: 'shirtTie', shirtOverPolo: true, tieLoose: true, shirtButtons: 2 }],
  jumper: [{ jumper: '#5a4636' }, { kind: 'polo' }],
  coat: [{ jumper: '#5a4636', coat: '#4a4a32' }, { kind: 'polo' }],
  coatHood: [{ coat: '#4a4a32' }, { kind: 'polo' }, true],
  // Her bottoms for the weather (#183): jeans tucked into her wellies, leggings over trainers, joggers with socks over her welly tops,
  // jeans under a wax jacket, and shorts with trainers.
  jeans: [{}, { kind: 'polo', bottoms: 'jeans' }],
  leggingsTrainers: [{}, { kind: 'polo', bottoms: 'leggings', trainers: true }],
  shortsTrainers: [{}, { kind: 'polo', trainers: true }],
  joggersSocks: [{}, { kind: 'polo', bottoms: 'joggers', socks: '#d8cfbd' }],
  jeansCoat: [{ coat: '#4a4a32' }, { kind: 'polo', bottoms: 'jeans' }],
  // A gilet on a cool day (#184): over her polo with a chest pocket, over a plaid, over a jumper under a wax jacket, under one alone, and over an open plaid, a shirt and tie and two polos.
  gilet: [{}, { kind: 'polo', gilet: '#232c40', quilt: 'diamond', giletChest: true }],
  giletPlaid: [{}, { kind: 'plaid', gilet: '#1f3a2c', quilt: 'channel' }],
  giletJumperCoat: [{ jumper: '#5a4636', coat: '#4a4a32' }, { kind: 'polo', gilet: '#46472f', quilt: 'channel', giletChest: true }],
  giletCoat: [{ coat: '#4a4a32' }, { kind: 'polo', gilet: '#232c40', giletChest: true }],
  giletPlaidOpen: [{}, { kind: 'plaid', plaidOpen: true, gilet: '#1f3a2c' }],
  giletShirtTie: [{}, { kind: 'shirtTie', gilet: '#46472f' }],
  giletDoublePolo: [{}, { kind: 'doublePolo', gilet: '#232c40' }],
  // Her boiler suit at the bench (#185): over her polo with jeans under it, over a buttoned plaid, an open plaid, a shirt and tie, two polos,
  // and the crop-top, and with a jumper and wax jacket hung up while it is on.
  suit: [{ overalls: '#2f3d5c' }, { kind: 'polo', bottoms: 'jeans' }],
  suitPlaid: [{ overalls: '#2f3d5c' }, { kind: 'plaid' }],
  suitPlaidOpen: [{ overalls: '#2e4634' }, { kind: 'plaid', plaidOpen: true }],
  suitShirtTie: [{ overalls: '#2f3d5c' }, { kind: 'shirtTie' }],
  suitDoublePolo: [{ overalls: '#2e4634' }, { kind: 'doublePolo' }],
  suitCropTop: [{ overalls: '#2e4634' }, { kind: 'cropTop' }],
  suitOverCoat: [{ overalls: '#2f3d5c', jumper: '#5a4636', coat: '#4a4a32' }, { kind: 'polo', trainers: true }],
  // Layers that come off (#186): a jumper's sleeves pushed up over her polo, over a buttoned plaid and over a shirt and tie (rolled with it), a
  // shirt and tie done up with its sleeves rolled; and a jumper tied round her waist over her polo and shorts, an untucked plaid, an open
  // plaid with jeans, and the crop-top.
  jumperUp: [{ jumper: '#5a4636', sleevesUp: true }, { kind: 'polo' }],
  jumperUpPlaid: [{ jumper: '#5a4636', sleevesUp: true }, { kind: 'plaid' }],
  jumperUpShirtTie: [{ jumper: '#5a4636', sleevesUp: true }, { kind: 'shirtTie' }],
  shirtTieUp: [{ sleevesUp: true }, { kind: 'shirtTie' }],
  tied: [{ jumperTied: '#5a4636' }, { kind: 'polo' }],
  tiedPlaid: [{ jumperTied: '#5a4636' }, { kind: 'plaid' }],
  tiedPlaidOpenJeans: [{ jumperTied: '#5a4636' }, { kind: 'plaid', plaidOpen: true, bottoms: 'jeans' }],
  tiedCropTop: [{ jumperTied: '#5a4636' }, { kind: 'cropTop' }],
  // A cardigan on a cool day (#868): buttoned and open over her polo, a shirt and a buttoned plaid, open with its sleeves pushed up, over
  // jeans, and under a jumper, a wax jacket, both, and a gilet.
  cardigan: [{}, { kind: 'cardigan', cardiganOver: 'polo', cardiganButtons: 1 }],
  cardiganOpen: [{}, { kind: 'cardigan', cardiganOver: 'polo', cardiganOpen: true, cardiganPushed: true }],
  cardiganShirt: [{}, { kind: 'cardigan', cardiganOver: 'shirt', cardiganButtons: 2, shirtButtons: 1 }],
  cardiganShirtOpen: [{}, { kind: 'cardigan', cardiganOver: 'shirt', cardiganOpen: true, cardiganPushed: true }],
  cardiganPlaid: [{}, { kind: 'cardigan', cardiganOver: 'plaid', cardiganButtons: 1 }],
  cardiganPlaidOpen: [{}, { kind: 'cardigan', cardiganOver: 'plaid', cardiganOpen: true }],
  cardiganJeans: [{}, { kind: 'cardigan', cardiganOver: 'polo', cardiganOpen: true, bottoms: 'jeans' }],
  cardiganJumper: [{ jumper: '#5a4636' }, { kind: 'cardigan', cardiganOver: 'polo', cardiganButtons: 1 }],
  cardiganCoat: [{ coat: '#4a4a32' }, { kind: 'cardigan', cardiganOver: 'shirt', cardiganOpen: true, cardiganPushed: true }],
  cardiganJumperCoat: [{ jumper: '#5a4636', coat: '#4a4a32' }, { kind: 'cardigan', cardiganOver: 'plaid', cardiganButtons: 2 }],
  cardiganGilet: [{}, { kind: 'cardigan', cardiganOver: 'polo', cardiganOpen: true, gilet: '#232c40' }],
  // A rugby shirt in place of her polo (#869): done up and with both buttons undone over jeans, and under a jumper, a wax jacket, both, a
  // gilet and the boiler suit, and with a jumper tied round her waist.
  rugby: [{}, { kind: 'rugby', rugbyButtons: 0 }],
  rugbyOpenJeans: [{}, { kind: 'rugby', rugbyButtons: 2, bottoms: 'jeans' }],
  rugbyJumper: [{ jumper: '#5a4636' }, { kind: 'rugby', rugbyButtons: 2 }],
  rugbyCoat: [{ coat: '#4a4a32' }, { kind: 'rugby', rugbyButtons: 0 }],
  rugbyJumperCoat: [{ jumper: '#5a4636', coat: '#4a4a32' }, { kind: 'rugby', rugbyButtons: 2 }],
  rugbyGilet: [{}, { kind: 'rugby', rugbyButtons: 2, gilet: '#232c40' }],
  rugbySuit: [{ overalls: '#2c3a5a' }, { kind: 'rugby', rugbyButtons: 2 }],
  rugbyTied: [{ jumperTied: '#5a4636' }, { kind: 'rugby', rugbyButtons: 0 }],
  rugbyJumperUp: [{ jumper: '#5a4636', sleevesUp: true }, { kind: 'rugby', rugbyButtons: 2 }],
  // Dungarees in place of her bottoms (#870): over her polo, over an open plaid with a strap down and a side undone, over a rugby shirt and
  // two polos; and under a jumper, a wax jacket, both, and a gilet.
  // (the strap let down first: the sit-spots test sits her in the first dungarees alone)
  dungareesPlaidOpen: [{}, { kind: 'plaid', plaidOpen: true, bottoms: 'jeans', dungarees: true, strapDown: true, sideOpen: true }],
  dungarees: [{}, { kind: 'polo', bottoms: 'jeans', dungarees: true }],
  dungareesRugby: [{}, { kind: 'rugby', rugbyButtons: 2, bottoms: 'joggers', dungarees: true, sideOpen: true }],
  dungareesDoublePolo: [{}, { kind: 'doublePolo', bottoms: 'jeans', dungarees: true, strapDown: true }],
  dungareesJumper: [{ jumper: '#5a4636' }, { kind: 'polo', bottoms: 'jeans', dungarees: true }],
  dungareesCoat: [{ coat: '#4a4a32' }, { kind: 'plaid', bottoms: 'jeans', dungarees: true, strapDown: true }],
  dungareesJumperCoat: [{ jumper: '#5a4636', coat: '#4a4a32' }, { kind: 'polo', bottoms: 'leggings', dungarees: true, sideOpen: true }],
  dungareesGilet: [{}, { kind: 'polo', bottoms: 'jeans', dungarees: true, gilet: '#232c40', strapDown: true }],
};

/** OUTFITS_TRIED split between the test files, one file for each girl and group, so each file takes a few seconds. */
export const GROUPS = [
  ['polo', 'cropTop', 'shirtTie', 'jumper'],
  ['plaid', 'plaidOpen'],
  ['doublePolo', 'shirtTieLoose'],
  ['coat', 'coatHood'],
  ['jeans', 'leggingsTrainers', 'joggersSocks', 'jeansCoat', 'shortsTrainers'],
  ['gilet', 'giletPlaid', 'giletJumperCoat', 'giletCoat'],
  ['giletPlaidOpen', 'giletShirtTie', 'giletDoublePolo'],
  ['suit', 'suitPlaid', 'suitPlaidOpen', 'suitShirtTie'],
  ['suitDoublePolo', 'suitCropTop', 'suitOverCoat'],
  ['jumperUp', 'jumperUpPlaid', 'jumperUpShirtTie', 'shirtTieUp'],
  ['tied', 'tiedPlaid', 'tiedPlaidOpenJeans', 'tiedCropTop'],
  ['cardigan', 'cardiganOpen', 'cardiganShirt', 'cardiganShirtOpen'],
  ['cardiganPlaid', 'cardiganPlaidOpen', 'cardiganJeans'],
  ['cardiganJumper', 'cardiganCoat', 'cardiganJumperCoat', 'cardiganGilet'],
  ['rugby', 'rugbyOpenJeans', 'rugbyJumper', 'rugbyCoat'],
  ['rugbyJumperCoat', 'rugbyGilet', 'rugbySuit', 'rugbyTied', 'rugbyJumperUp'],
  ['dungarees', 'dungareesPlaidOpen', 'dungareesRugby', 'dungareesDoublePolo'],
  ['dungareesJumper', 'dungareesCoat', 'dungareesJumperCoat', 'dungareesGilet'],
];

/** Dresses her in one of OUTFITS_TRIED over her own outfit (her shorts, wellies and colours). */
export async function dress(rig, base, name) {
  const { restyle, withJumper, withCoat, withOveralls, withTiedJumper, withSleevesUp, setHood } = await import('../../src/npc/outfit.ts');
  const { completeStyle } = await import('../../src/npc/outfits.ts');
  const [layers, style, hood = false] = OUTFITS_TRIED[name];
  const worn = withOveralls(withCoat(withJumper(base, layers.jumper ?? null), layers.coat ?? null), layers.overalls ?? null);
  restyle(rig, withSleevesUp(withTiedJumper(worn, layers.jumperTied ?? null), !!layers.sleevesUp), completeStyle(style));
  setHood(rig, hood);
  rig.root.updateMatrixWorld(true);
}

let shaking = null; // the shake's offsets for each region (bodyShakeView.js's uniform), or null for none

/** Her body's shake laid on every point measured from now on, as the game draws it: `offsets` is a BodyShake's `uniform.value`, or null. */
export function shakeWith(offsets) {
  shaking = offsets;
}

/** The world positions of a mesh's points as posed now (a skinned mesh as the game draws it). */
export function posedPoints(mesh) {
  const pos = mesh.geometry.attributes.position;
  const out = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();
  const { shakeA: A, shakeB: B, shakeC: C } = mesh.geometry.attributes;
  const off = shaking && A ? shaking : null;
  for (let i = 0; i < pos.count; i++) {
    if (off) {
      // Her body's shake as the shader lays it on (bodyShakeView.js patch): each region's offset by the point's weight, before skinning.
      v.fromBufferAttribute(pos, i);
      const w = [A.getX(i), A.getY(i), B.getX(i), B.getY(i), A.getZ(i), C.getX(i), C.getY(i)];
      w.forEach((k, r) => v.addScaledVector(off[r], k));
      mesh.applyBoneTransform(i, v);
    } else if (mesh.isSkinnedMesh) mesh.getVertexPosition(i, v);
    else v.fromBufferAttribute(pos, i);
    v.applyMatrix4(mesh.matrixWorld).toArray(out, i * 3);
  }
  return out;
}

/** The points a mesh draws (those its index uses: a top under a jumper leaves the triangles it hides out of its index). */
function drawn(geo) {
  return geo.index ? [...new Set(geo.index.array)] : Array.from({ length: geo.attributes.position.count }, (_, i) => i);
}

/** A plain world-space mesh of `mesh` as posed now, hit from both sides, with only the triangles it draws. */
function surface(mesh) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(posedPoints(mesh), 3));
  if (mesh.geometry.index) geo.setIndex(mesh.geometry.index.clone());
  geo.computeVertexNormals();
  const copy = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  copy.name = mesh.name;
  copy.updateMatrixWorld(true);
  return quickRays(copy);
}

/** Every piece of cloth she has on and shows: the meshes the outfit added that are drawn. */
export function clothOn(rig) {
  const out = [];
  for (const part of rig.outfitParts ?? []) {
    part.traverse((o) => {
      if (!o.isMesh || !o.geometry.attributes.position) return;
      let shown = true;
      for (let p = o; p; p = p.parent) if (!p.visible) shown = false;
      if (shown) out.push(o);
    });
  }
  return out;
}

/** The bones a mesh's point moves with: its skin weights over MOVES_WITH, or the bone a rigid piece (a welly) is carried on. */
function bonesOf(mesh, i) {
  if (!mesh.isSkinnedMesh) {
    for (let p = mesh.parent; p; p = p.parent) if (p.isBone) return [p.name];
    return [];
  }
  const si = mesh.geometry.attributes.skinIndex;
  const sw = mesh.geometry.attributes.skinWeight;
  const out = [];
  for (let k = 0; k < 4; k++) if (sw.getComponent(i, k) >= MOVES_WITH) out.push(mesh.skeleton.bones[si.getComponent(i, k)].name);
  return out;
}

const caster = new THREE.Raycaster();
const _o = new THREE.Vector3();
const _n = new THREE.Vector3();
const _f = new THREE.Vector3();

/**
 * Pins every drawn point of every piece of cloth to the surface under it, in her rest pose. `body` is her own body's mesh, and
 * `skip(tri)` says which of its triangles don't count as what cloth covers (her hair, hanging over a collar). Returns
 * [{ cloth, drawn, pins: [{ i, under, tri, bary, made }] }]: `under` the mesh it lies on, `tri` that mesh's triangle (its three
 * point indices), `bary` where on it, and `made` how far behind it the point is as made (less than 0 is in front, as it should be).
 */
export function pinCloth(rig, body, skip = () => false) {
  let out;
  rig.withRestPose(() => {
    rig.root.updateMatrixWorld(true);
    const cloth = clothOn(rig);
    const surfaces = new Map([body, ...cloth].map((m) => [m, surface(m)]));
    const owner = new Map([...surfaces].map(([m, s]) => [s, m]));
    out = cloth.map((mesh) => {
      const own = surfaces.get(mesh);
      const others = [...surfaces].filter(([m]) => m !== mesh).map(([, s]) => s);
      const pos = own.geometry.attributes.position;
      const nrm = own.geometry.attributes.normal;
      const points = drawn(own.geometry);
      const pins = [];
      for (const i of points) {
        _n.fromBufferAttribute(nrm, i);
        if (_n.lengthSq() < 1e-12) continue;
        _n.normalize();
        const mine = bonesOf(mesh, i);
        // The nearest surface facing the same way as the cloth along its normal: in under it (what it covers), or her skin out over it
        // within ABOVE (it is inside her already; out over it, another layer is only one worn over it). Facing the other way is the
        // far side of something, not what it covers. And one moving with the same bones: in the rest pose her hands hang beside her
        // hips, and her shorts are not worn on her hands.
        let best = null;
        for (const [dir, far, among] of [[-1, BELOW, others], [1, ABOVE, [surfaces.get(body)]]]) {
          caster.set(_o.fromBufferAttribute(pos, i), _f.copy(_n).multiplyScalar(dir));
          caster.far = far;
          for (const hit of caster.intersectObjects(among, false)) {
            if (hit.face.normal.dot(_n) <= 0) continue;
            const under = owner.get(hit.object);
            const tri = [hit.face.a, hit.face.b, hit.face.c];
            if (under === body && skip(tri)) continue;
            const theirs = tri.flatMap((k) => bonesOf(under, k));
            if (!mine.some((b) => theirs.includes(b))) continue;
            if (!best || hit.distance < best.hit.distance) best = { hit, dir };
            break;
          }
        }
        if (!best) continue;
        const { hit, dir } = best;
        const g = hit.object.geometry;
        const tri = [hit.face.a, hit.face.b, hit.face.c];
        const corners = tri.map((k) => new THREE.Vector3().fromBufferAttribute(g.attributes.position, k));
        const bary = new THREE.Triangle(...corners).getBarycoord(hit.point, new THREE.Vector3()).toArray();
        pins.push({ i, under: owner.get(hit.object), tri, bary, made: dir * hit.distance });
      }
      return { cloth: mesh, drawn: points.length, pins };
    });
  });
  return out;
}

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _q = new THREE.Vector3();
const _p = new THREE.Vector3();
const _t = new THREE.Triangle();
const mm = (x) => Math.round(x * 1000) / 1000;

/**
 * As she is posed now, for each piece against each surface it covers: `depth`, the furthest any point is behind it, and `added`, the
 * most any point has gone further behind it than as made. [{ cloth, under, depth, added, at, addedAt }] in metres, the places the
 * spots on the surface it covers.
 */
export function poking(pinned) {
  const posed = new Map();
  const pointsOf = (m) => posed.get(m) ?? posed.set(m, posedPoints(m)).get(m);
  const out = [];
  for (const { cloth, pins } of pinned) {
    const mine = pointsOf(cloth);
    const worst = new Map();
    for (const { i, under, tri, bary, made } of pins) {
      const pts = pointsOf(under);
      _a.fromArray(pts, tri[0] * 3);
      _b.fromArray(pts, tri[1] * 3);
      _c.fromArray(pts, tri[2] * 3);
      _t.set(_a, _b, _c).getNormal(_n);
      _q.set(0, 0, 0).addScaledVector(_a, bary[0]).addScaledVector(_b, bary[1]).addScaledVector(_c, bary[2]);
      const depth = -_p.fromArray(mine, i * 3).sub(_q).dot(_n);
      const added = depth - Math.max(0, made);
      if (!worst.has(under)) worst.set(under, { cloth: cloth.name, under: under.name, depth: 0, added: 0, at: null, addedAt: null });
      const w = worst.get(under);
      if (depth > w.depth) Object.assign(w, { depth: mm(depth), at: _q.toArray().map(mm) });
      if (added > w.added) Object.assign(w, { added: mm(added), addedAt: _q.toArray().map(mm) });
    }
    out.push(...worst.values());
  }
  return out;
}

/** Each pin's depth behind what it covers as she is now, in `pinned`'s order. */
function pinDepths(pinned) {
  const posed = new Map();
  const pointsOf = (m) => posed.get(m) ?? posed.set(m, posedPoints(m)).get(m);
  return pinned.map(({ cloth, pins }) => {
    const mine = pointsOf(cloth);
    return pins.map(({ i, under, tri, bary }) => {
      const pts = pointsOf(under);
      _a.fromArray(pts, tri[0] * 3);
      _b.fromArray(pts, tri[1] * 3);
      _c.fromArray(pts, tri[2] * 3);
      _t.set(_a, _b, _c).getNormal(_n);
      _q.set(0, 0, 0).addScaledVector(_a, bary[0]).addScaledVector(_b, bary[1]).addScaledVector(_c, bary[2]);
      return -_p.fromArray(mine, i * 3).sub(_q).dot(_n);
    });
  });
}

/**
 * How much further than held still in this pose the body shake at its furthest takes any piece into what it covers: for each way in
 * SHAKE_WAYS, `shaker` (a BodyShake on her) thrown that way and laid on. [{ cloth, under, way, added, at }] in metres, the worst of each.
 */
export function shakeAdds(pinned, shaker) {
  const still = pinDepths(pinned);
  const worst = new Map();
  for (const [way, dir] of Object.entries(SHAKE_WAYS)) {
    for (const spring of Object.values(shaker.state)) spring.x = dir.map((d) => d * 100); // far past where the offset tops out
    shaker.update(0);
    shakeWith(shaker.uniform.value);
    pinDepths(pinned).forEach((depths, k) => {
      const { cloth, pins } = pinned[k];
      depths.forEach((d, n) => {
        const added = d - Math.max(0, still[k][n]);
        const key = `${cloth.name}|${pins[n].under.name}`;
        if (added > (worst.get(key)?.added ?? 0)) worst.set(key, { cloth: cloth.name, under: pins[n].under.name, way, added: mm(added), i: pins[n].i, cl: cloth });
      });
    });
    shakeWith(null);
  }
  for (const spring of Object.values(shaker.state)) spring.x = [0, 0, 0];
  shaker.update(0);
  return [...worst.values()].map(({ cl, i, ...w }) => ({ ...w, at: _p.fromArray(posedPoints(cl), i * 3).toArray().map(mm) }));
}

/** For each piece but a hood, the share of its drawn points that found what it covers. */
export function pinnedShare(pinned) {
  const measured = pinned.filter((p) => !UNMEASURED.test(p.cloth.name));
  return Object.fromEntries(measured.map((p) => [p.cloth.name, p.pins.length / Math.max(1, p.drawn)]));
}

const say = (m) => Math.round(m * 1000);

/**
 * Dresses her in one of OUTFITS_TRIED, runs `change(rig)` if given (the test of the test pushes a garment into her with it), pins her
 * cloth and measures it as made and in every pose. What breaks a limit, as strings saying what, how far and where. `report(measure,
 * what, value)` is told every reading.
 */
export async function measureOutfit(rig, base, name, change = null, report = null, figure = null) {
  const { bodyMesh, bodyData } = await import('../../src/npc/outfit.ts');
  await dress(rig, base, name);
  change?.(rig);
  const body = bodyMesh(rig);
  const { paint } = bodyData(rig, body);
  const pinned = pinCloth(rig, body, (tri) => tri.some((k) => paint(k) === 'hair')).filter((p) => !SOLID.test(p.cloth.name));
  const fails = [];
  for (const [cloth, share] of Object.entries(pinnedShare(pinned))) {
    if (share >= (GARMENTS.test(cloth) ? PINNED_AT_LEAST : TRIM_PINNED_AT_LEAST)) continue;
    fails.push(`${cloth}: only ${Math.round(share * 100)}% of it found what it covers, so it isn't being measured`);
  }
  // As made: the share of each piece inside her.
  for (const { cloth, pins, drawn: n } of pinned) {
    if (!pins.length) continue;
    const share = pins.filter((p) => p.made > BEHIND).length / pins.length;
    report?.('made', cloth.name, share);
    report?.('pinned', cloth.name, pins.length / n);
    const limit = GARMENTS.test(cloth.name) ? LIMITS.made : LIMITS.trimMade[cloth.name] ?? LIMITS.trimMade.default;
    if (share > limit) fails.push(`as made: ${Math.round(share * 100)}% of ${cloth.name} is more than ${say(BEHIND)} mm inside her`);
  }
  // As she moves: what each pose adds, any piece against whatever it covers.
  for (const [poseName, p] of Object.entries(POSES)) {
    await pose(rig, p);
    for (const f of poking(pinned)) {
      report?.(poseName, `${f.cloth} into ${f.under} at ${f.addedAt}`, f.added);
      if (f.added <= (POSED_OWN[poseName]?.[f.cloth] ?? LIMITS.posed[poseName])) continue;
      fails.push(`${poseName}: ${f.cloth} goes ${say(f.added)} mm further into ${f.under} than as made, at ${f.addedAt}`);
    }
  }
  // As her body gives with the shake, at its furthest: what it adds over her held still in the poses she shakes in (#1696).
  if (figure) {
    const { BodyShake } = await import('../../src/npc/bodyShakeView.ts');
    const shaker = new BodyShake(rig, { figure: () => figure });
    for (const poseName of SHAKE_POSES) {
      await pose(rig, POSES[poseName]);
      for (const f of shakeAdds(pinned, shaker)) {
        report?.('shaken', `${f.cloth} into ${f.under}, ${poseName} shaken ${f.way}, at ${f.at}`, f.added);
        if (f.added <= LIMITS.shaken) continue;
        fails.push(`shaken: ${f.cloth} goes ${say(f.added)} mm further into ${f.under} than held still, ${poseName} shaken ${f.way}, at ${f.at}`);
      }
    }
  }
  return fails;
}

/**
 * The checks for one girl in some of OUTFITS_TRIED, split between files so each runs in a few seconds (the checking rules,
 * "The unit tests' time").
 */
export function clothesSuite(id, group, { figure: named = null, names = GROUPS[group - 1] } = {}) { // numbered from 1, as the files are
  describe(`${id}'s clothes don't poke through her or each other${named ? `, ${named}` : ''}`, () => {
    let girl;
    let base;
    let figure;
    beforeAll(async () => {
      const { OUTFITS } = await import('../../src/npc/outfit.ts');
      const { CHARACTERS } = await import('../../src/npc/characters.ts');
      const { figureOf } = await import('../../src/npc/figures.ts');
      [girl] = await buildAllGirls({ paint: true, only: id, ...(named ? { figure: named } : {}) });
      const { params: own } = CHARACTERS.find((c) => c.id === id);
      const params = named ? { ...own, ...figureOf(id, named) } : own;
      base = OUTFITS[params.outfit];
      figure = { bust: params.bust, waist: params.waist, hips: params.hips };
    }, 60000);

    for (const name of names) {
      it(`in ${name}, as made and stood, astride, driving, arms up, gripping and side-saddle, and shaken`, async () => {
        const readings = [];
        const report = process.env.CLOTHES_REPORT ? (measure, what, value) => readings.push({ measure, what, value }) : null;
        const fails = await measureOutfit(girl.rig, base, name, null, report, figure);
        if (report) printReadings(`${id} in ${name}`, readings);
        expect(fails, fails.join('\n')).toEqual([]);
      }, 60000);
    }
  });
}

/** The worst readings of each measure, to stderr (vitest keeps console.log to itself for a passing test). */
function printReadings(title, readings) {
  const lines = [title];
  for (const measure of ['made', 'pinned', ...Object.keys(POSES), 'shaken']) {
    const shares = measure === 'made' || measure === 'pinned';
    const order = (a, b) => (measure === 'pinned' ? a.value - b.value : b.value - a.value); // the fewest pinned first
    const worst = readings.filter((r) => r.measure === measure).sort(order).slice(0, shares ? 12 : 3);
    const show = (r) => (shares ? `${Math.round(r.value * 100)}% ${r.what}` : `${say(r.value)} mm ${r.what}`);
    lines.push(`  ${measure.padEnd(10)} ${worst.map(show).join(' | ')}`);
  }
  process.stderr.write(lines.join('\n') + '\n');
}

/** A girl built for the test of the test, and her own outfit. */
export async function oneGirl(id) {
  const { OUTFITS } = await import('../../src/npc/outfit.ts');
  const { CHARACTERS } = await import('../../src/npc/characters.ts');
  const [girl] = await buildAllGirls({ paint: true, only: id });
  return { rig: girl.rig, base: OUTFITS[CHARACTERS.find((c) => c.id === id).params.outfit] };
}
