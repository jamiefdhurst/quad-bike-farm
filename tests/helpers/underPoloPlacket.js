import * as THREE from 'three';
import { describe, it, expect, beforeAll } from 'vitest';
import { buildAllGirls } from './girlModels.js';
import { pose, POSES } from './clothesThrough.js';
import { quickRays } from './rays.js';

let bodyMesh; // outfit.js's, loaded with it

// Her polo's placket and buttons under a shirt or a second polo (#1657). Her polo's cloth is pulled back inside the layer over it
// (polo.js, tuckSleeves) and hidden where that covers it (outfit.js, hideUnder), but its placket and buttons, built on the cloth before
// the tuck, stood where they were and came out through the layer's closed front just below its V: a small square of placket beside the
// tie. They are hidden with the cloth now. Rays come at her chest from in front, as she stands, on both girls: where the layer is
// closed, none may meet the placket or a button with the layer just behind it (within `CLOSE`).
//
// Split between files by girl and by layer, so each runs in a few seconds (#2022): tests/underPoloPlacket.test.js is Amy under a shirt,
// the rest are underPoloPlacket<Girl><part>. A look fitted on a fresh girl comes out the same as fitted after the looks before it (#2022).

const CLOSE = 0.012; // metres behind the placket or a button that the layer's closed front counts as just behind it
const SIDE = 0.02; // metres either side of her middle: just past her placket's edges (2.4 cm wide)
export const LOOKS = [
  ...Array.from({ length: 8 }, (_, n) => ({ name: `a shirt over it, ${n} undone`, layer: 'shirt', style: { kind: 'shirtTie', shirtOverPolo: true, tieLoose: n > 0, shirtButtons: n } })),
  ...Array.from({ length: 6 }, (_, n) => ({ name: `a second polo, ${n} undone`, layer: 'overPolo', style: { kind: 'doublePolo' }, poloOpen: n })),
];

/** A plain world-space mesh of `mesh` as posed now, of the triangles it draws, hit from both sides. */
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
  if (mesh.geometry.index) geo.setIndex([...mesh.geometry.index.array]);
  const copy = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  copy.updateMatrixWorld(true);
  return quickRays(copy);
}

/**
 * Of rays at her chest from in front, how many meet her polo's placket or a button with the layer just behind it, at a height where the
 * layer is closed: rays just either side of her placket meet the layer (its cloth or its own placket) before her polo or her body. Up
 * the V the layer's edges lie behind her placket by design (#1602), and rays beside it meet her polo.
 */
function placketThrough(rig, layer) {
  const parts = [];
  for (const part of rig.outfitParts) part.traverse((o) => o.isSkinnedMesh && parts.push(o));
  const named = (n) => parts.filter((m) => m.name === n).map(posed);
  const mine = [...named('poloPlacket'), ...named('poloButtons')];
  const over = [...named(layer), ...named(`${layer}Placket`)];
  const under = [...named('polo'), posed(bodyMesh(rig))];
  const at = (n) => rig.bones[n].getWorldPosition(new THREE.Vector3());
  const hips = at('Hips');
  const neck = at('Neck');
  const up = neck.clone().sub(hips).normalize();
  const left = at('LeftArm').sub(at('RightArm'));
  left.addScaledVector(up, -left.dot(up)).normalize();
  const front = new THREE.Vector3().crossVectors(left, up);
  const unit = neck.distanceTo(hips);
  const ray = new THREE.Raycaster();
  const first = (ms) => Math.min(...ms.map((m) => ray.intersectObject(m)[0]?.distance ?? Infinity));
  const aim = (y, x) => {
    ray.set(hips.clone().addScaledVector(up, y).addScaledVector(left, x).addScaledVector(front, unit), front.clone().negate());
    ray.far = 2 * unit;
  };
  let n = 0;
  for (let y = 0.3 * unit; y <= 1.05 * unit; y += 0.002) {
    const closed = [-SIDE, SIDE].every((x) => {
      aim(y, x);
      return first(over) < first(under);
    });
    if (!closed) continue;
    for (let x = -SIDE; x <= SIDE; x += 0.002) {
      aim(y, x);
      // A ray that meets neither her placket nor a button is none of these, so the layer need not be looked for (#2022).
      const p = first(mine);
      if (p === Infinity) continue;
      const o = first(over);
      if (p < o && o - p < CLOSE) n++;
    }
  }
  return n;
}

/** The checks for one girl under one layer: 'shirt' or 'overPolo'. */
export function underPoloPlacketSuite(id, layer) {
  const looks = LOOKS.filter((l) => l.layer === layer);
  describe("her polo's placket under a shirt or a second polo (#1657)", () => {
    const found = {};
    beforeAll(async () => {
      const outfit = await import('../../src/npc/outfit.ts');
      bodyMesh = outfit.bodyMesh;
      const { completeStyle } = await import('../../src/npc/outfits.ts');
      const { CHARACTERS } = await import('../../src/npc/characters.ts');
      const [{ rig }] = await buildAllGirls({ paint: true, only: id });
      const base = outfit.OUTFITS[CHARACTERS.find((c) => c.id === id).params.outfit];
      for (const look of looks) {
        outfit.restyle(rig, { ...base, poloOpen: look.poloOpen ?? base.poloOpen, jumper: null, coat: null }, completeStyle(look.style));
        await pose(rig, POSES.stood);
        found[`${id}, ${look.name}`] = placketThrough(rig, look.layer);
      }
    }, 600000);

    for (const look of looks) {
      it(`${id}, ${look.name}: her placket and buttons stay behind its closed front`, () => {
        expect(found[`${id}, ${look.name}`], 'rays meeting her placket or a button with the layer just behind').toBe(0);
      });
    }
  });
}
