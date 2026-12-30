import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { buildAllGirls } from './helpers/girlModels.js';
import { pose, POSES } from './helpers/clothesThrough.js';
import { quickRays } from './helpers/rays.js';

// A plaid shirt worn untucked hangs over her shorts (#1636). The top of her shorts comes through it at her hips, either side of its
// buttons and round her sides, on both girls, and the clothes test misses it: as made it counts a share of the whole top, and the band
// over her waistband is a small part of it. Here rays come at her hips from in front and round both sides, as she stands. Fitted
// closer in #1636 it came through further; stood a fixed distance further off, it came out through a jumper over it. It is stood
// clear of her shorts by as much as each spot needs now (polo.js, clearOf, #1660): none may come through, and it must stay inside a
// jumper or a wax jacket over it.

const LOOKS = [
  { name: 'a plaid buttoned over her polo', style: { kind: 'plaid', plaidOpen: false } },
  { name: 'a plaid worn open', style: { kind: 'plaid', plaidOpen: true } },
];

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
 * (within `within`: not its inside, met through an open front), from `low` to `high` about the top of her shorts.
 */
function through(rig, inner, outer, { within, low, high }) {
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
    for (let deg = -80; deg <= 80; deg += 2) {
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

describe('a plaid shirt over her shorts (#1636)', () => {
  const found = {};
  beforeAll(async () => {
    const outfit = await import('../src/npc/outfit.ts');
    const { completeStyle } = await import('../src/npc/outfits.ts');
    const { CHARACTERS } = await import('../src/npc/characters.ts');
    for (const id of ['amy', 'jess']) {
      const [{ rig }] = await buildAllGirls({ paint: true, only: id });
      const base = outfit.OUTFITS[CHARACTERS.find((c) => c.id === id).params.outfit];
      for (const look of LOOKS) {
        // Her shorts through the shirt (they came through by up to 3 mm), above its turned-in hem, which meets her by design.
        outfit.restyle(rig, { ...base, jumper: null, coat: null }, completeStyle(look.style));
        await pose(rig, POSES.stood);
        found[`${id}, ${look.name}`] = through(rig, 'shorts', 'plaid', { within: 0.015, low: -0.05, high: 0.02 });
        // And the shirt through a jumper or a wax jacket over it: stood off her hips, it came out through a jumper (#1636).
        for (const layer of ['jumper', 'coat']) {
          outfit.restyle(rig, { ...base, jumper: layer === 'jumper' ? '#5a4632' : null, coat: layer === 'coat' ? '#4a4030' : null }, completeStyle(look.style));
          await pose(rig, POSES.stood);
          found[`${id}, ${look.name}, under a ${layer}`] = through(rig, 'plaid', layer, { within: 0.03, low: -0.08, high: 0.06 });
        }
      }
    }
  }, 300000);

  for (const id of ['amy', 'jess']) {
    for (const look of LOOKS) {
      it(`${id}, ${look.name}: her shorts don't come through it at her hips`, () => {
        expect(found[`${id}, ${look.name}`], 'rays meeting her shorts before the shirt over them').toBe(0);
      });
      for (const layer of ['jumper', 'coat']) {
        it(`${id}, ${look.name}: it doesn't come through a ${layer} over it at her hips`, () => {
          expect(found[`${id}, ${look.name}, under a ${layer}`], `rays meeting the shirt before the ${layer} over it`).toBe(0);
        });
      }
    }
  }
});

// Sat down, her thighs come up and her jeans came out through a jumper just above its hem, in a car and on a quad (#2302).
/**
 * Her jeans are left undrawn under a jumper (outfit.ts, hideBottom). Of rays at her hips from all round, how many would meet them whole with
 * no jumper in front or just behind (that is them coming through it), and as drawn meet neither: a hole under its hem.
 */
function holes(rig) {
  const parts = [];
  for (const part of rig.outfitParts) part.traverse((o) => o.isSkinnedMesh && o.geometry.index && parts.push(o));
  const jeans = parts.find((m) => m.name === 'jeans');
  const drawn = posed(jeans), over = posed(parts.find((m) => m.name === 'jumper'));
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

describe('a jumper over her jeans as she sits (#2302)', () => {
  const found = {};
  beforeAll(async () => {
    const outfit = await import('../src/npc/outfit.ts');
    const { completeStyle } = await import('../src/npc/outfits.ts');
    const { CHARACTERS } = await import('../src/npc/characters.ts');
    for (const id of ['amy', 'jess']) {
      const [{ rig }] = await buildAllGirls({ paint: true, only: id });
      const base = outfit.OUTFITS[CHARACTERS.find((c) => c.id === id).params.outfit];
      outfit.restyle(rig, { ...base, jumper: '#5a4632', coat: null }, completeStyle({ kind: 'polo', bottoms: 'jeans' }));
      for (const how of Object.keys(POSES)) {
        await pose(rig, POSES[how]);
        found[`${id}, ${how}`] = through(rig, 'jeans', 'jumper', { within: 0.03, low: -0.08, high: 0.06 });
      }
      const leant = { ...POSES, 'leant right over': { ...POSES.driving, lean: 0.6 } };
      found[`${id}, holes`] = {};
      for (const [how, p] of Object.entries(leant)) {
        await pose(rig, p);
        found[`${id}, holes`][how] = holes(rig);
      }
    }
  }, 300000);
  // It was 39 to 97 of the 2,900 rays in every sitting pose. Sat on a seat, none; holding the rails behind her or side-saddle, a sliver.
  for (const id of ['amy', 'jess']) {
    for (const [how, most] of [['stood', 2], ['astride', 0], ['driving', 0], ['gripping', 15], ['sideSaddle', 20]]) {
      it(`${id}, ${how}`, () => expect(found[`${id}, ${how}`], 'rays meeting her jeans before the jumper over them').toBeLessThanOrEqual(most));
    }
    // Of 8,520 rays. Jess has a sliver under the hem at her front hip, only met level with it: hidden from higher up, her jeans came through.
    it(`${id}, with no hole under its hem in any pose`, () => expect(Object.entries(found[`${id}, holes`]).filter(([, n]) => n > (id === 'jess' ? 5 : 0))).toEqual([]));
  }
});
