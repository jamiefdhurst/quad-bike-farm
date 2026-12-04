import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { buildAllGirls } from './helpers/girlModels.js';
import { pose, POSES } from './helpers/clothesThrough.js';
import { quickRays } from './helpers/rays.js';

// A plaid shirt worn untucked hangs over her shorts (#1636). Fitted closer, the top of her shorts came through it either side of its
// buttons at her hips, on both girls (on main a little too, smaller), and the clothes test missed it: as made it counts a share of the
// whole top, and the band over her waistband is a small part of it. Here rays come at her hips from in front and round both sides, as
// she stands, and none may meet her shorts before the shirt where the shirt is there.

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

/** Of rays at her hips from in front and round her sides, how many meet her shorts before the shirt, where the shirt is behind them. */
function shortsThrough(rig) {
  const parts = [];
  for (const part of rig.outfitParts) part.traverse((o) => o.isSkinnedMesh && o.geometry.index && parts.push(o));
  const shirt = posed(parts.find((m) => m.name === 'plaid'));
  const shorts = posed(parts.find((m) => m.name === 'shorts'));
  const at = (n) => rig.bones[n].getWorldPosition(new THREE.Vector3());
  const hips = at('Hips');
  const up = at('Neck').sub(hips).normalize();
  const left = at('LeftArm').sub(at('RightArm'));
  left.addScaledVector(up, -left.dot(up)).normalize();
  const front = new THREE.Vector3().crossVectors(left, up);
  const waist = (rig.bones.Spine ? at('Spine') : hips).y - 0.012; // the top of her shorts, as outfit.js has it
  const ray = new THREE.Raycaster();
  const first = (m) => ray.intersectObject(m)[0]?.distance ?? Infinity;
  let through = 0;
  for (let y = waist - 0.05; y <= waist + 0.02; y += 0.004) {
    for (let deg = -80; deg <= 80; deg += 2) {
      const a = (deg * Math.PI) / 180;
      const dir = front.clone().multiplyScalar(Math.cos(a)).addScaledVector(left, Math.sin(a));
      const from = new THREE.Vector3(hips.x, y, hips.z).addScaledVector(dir, 0.6);
      ray.set(from, dir.clone().negate());
      ray.far = 1;
      // The shirt just behind the shorts there (they came through by up to 3 mm): not its inside, met through an open front.
      const s = first(shirt), sh = first(shorts);
      if (sh < s - 0.0005 && s - sh < 0.015) through++;
    }
  }
  return through;
}

describe('a plaid shirt over her shorts (#1636)', () => {
  const found = {};
  beforeAll(async () => {
    const outfit = await import('../src/npc/outfit.js');
    const { completeStyle } = await import('../src/npc/outfits.js');
    const { CHARACTERS } = await import('../src/npc/characters.js');
    for (const id of ['amy', 'jess']) {
      const [{ rig }] = await buildAllGirls({ paint: true, only: id });
      const base = outfit.OUTFITS[CHARACTERS.find((c) => c.id === id).params.outfit];
      for (const look of LOOKS) {
        outfit.restyle(rig, { ...base, jumper: null, coat: null }, completeStyle(look.style));
        await pose(rig, POSES.stood);
        found[`${id}, ${look.name}`] = shortsThrough(rig);
      }
    }
  }, 300000);

  for (const id of ['amy', 'jess']) {
    for (const look of LOOKS) {
      it(`${id}, ${look.name}: her shorts don't come through it at her hips`, () => {
        expect(found[`${id}, ${look.name}`], 'rays meeting her shorts before the shirt over them').toBe(0);
      });
    }
  }
});
