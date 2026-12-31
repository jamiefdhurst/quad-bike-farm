import { appendFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, it, expect, beforeAll } from 'vitest';
import { sit } from './helpers/beltWorn.js';
import { buildAllModels } from './helpers/vehicleModels.js';
import { buildAllGirls } from './helpers/girlModels.js';
import { bodyMesh, restyle, OUTFITS } from '../src/npc/outfit.ts';
import { withDungarees } from '../src/npc/bottoms.ts';
import { CHARACTERS } from '../src/npc/characters.ts';
import { footMarkName } from '../src/vehicle/footMarks.ts';

// Nothing of a girl's own legs, nor of what she has on them, comes out through her wellies in any seat with marks for her feet, whatever she wears; and nothing of
// her hands is drawn inside her gloves. (After #2342: in most cars her shins and ankles came through by up to 12 mm, and her skin showed in the fold of her thumb.)

const STYLES = {
  shorts: { bottoms: 'shorts' },
  'shorts and socks': { bottoms: 'shorts', socks: '#d9d4c7' },
  jeans: { bottoms: 'jeans' },
  leggings: { bottoms: 'leggings' },
  joggers: { bottoms: 'joggers', socks: '#d9d4c7' },
  dungarees: null,
};
let girls;
let models;

const outfitOf = (id) => OUTFITS[CHARACTERS.find((c) => c.id === id).params.outfit] ?? OUTFITS.original;
const styleOf = (name) => (STYLES[name] ? { kind: 'polo', ...STYLES[name] } : withDungarees({ kind: 'polo', bottoms: 'jeans' }));

/** The corners a mesh really draws. */
function drawn({ geometry: { index, drawRange } }) {
  const out = new Set();
  for (let i = 0; i < Math.min(index.count, drawRange.count); i++) out.add(index.getX(i));
  return out;
}

/** The furthest anything drawn on her legs comes out through her wellies as she is posed, in metres, and where. */
function through(rig) {
  const ray = new THREE.Raycaster();
  const p = new THREE.Vector3();
  const out = { deep: 0, where: '' };
  rig.root.updateMatrixWorld(true);
  const worn = [];
  rig.root.traverse((o) => o.isSkinnedMesh && o.visible && o.geometry.index && worn.push(o));
  for (const side of ['Left', 'Right']) {
    const boot = rig.root.getObjectByName(`${side.toLowerCase()}Welly`);
    const knee = rig.bones[`${side}Leg`].getWorldPosition(new THREE.Vector3());
    const shin = rig.bones[`${side}Foot`].getWorldPosition(new THREE.Vector3()).sub(knee);
    for (const mesh of worn) {
      const names = mesh.skeleton.bones.map((b) => b.name);
      for (const i of drawn(mesh)) {
        if (!names[mesh.geometry.attributes.skinIndex.getX(i)].match(`^${side}(Leg|Foot|ToeBase)$`)) continue;
        mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld);
        const t = p.clone().sub(knee).dot(shin) / shin.lengthSq();
        if (t < 0.3 || t > 0.98) continue;
        const middle = knee.clone().addScaledVector(shin, t);
        const far = p.distanceTo(middle);
        ray.set(middle, p.clone().sub(middle).normalize());
        const hit = ray.intersectObject(boot, false).at(-1);
        if (hit && far - hit.distance > out.deep) Object.assign(out, { deep: far - hit.distance, where: `${mesh.name} ${t.toFixed(2)} down her ${side} shin` });
      }
    }
  }
  return out;
}

describe('her legs in her wellies', () => {
  beforeAll(async () => {
    models = await buildAllModels();
    girls = await buildAllGirls(); // after them: her paint needs her own stand-in canvas
  }, 120000);

  it.each(Object.keys(STYLES))('stay in them in every seat, in %s', async (name) => {
    let seats = 0;
    for (const { id: who, rig } of girls) {
      restyle(rig, outfitOf(who), styleOf(name));
      for (const { id, model } of models) {
        const with_ = [];
        model.traverse((o) => o.name && model.getObjectByName(footMarkName(o.name, 'L')) && with_.push(o.name));
        for (const seat of new Set(with_)) {
          const stand = await sit(rig, model, seat);
          const { deep, where } = through(rig);
          stand();
          seats++;
          if (process.env.SAY && deep > 0) appendFileSync(process.env.SAY, `${name} ${who} ${id} ${seat}: ${where} ${(deep * 1000).toFixed(1)}\n`);
          expect.soft(deep, `${who} in the ${id}'s ${seat}: ${where}`).toBeLessThan(0.001);
        }
      }
    }
    expect(seats).toBeGreaterThan(40);
  }, 120000);

  it('are drawn again, every triangle of them, in trainers', () => {
    for (const { id, rig } of girls) {
      const { geometry } = bodyMesh(rig);
      restyle(rig, outfitOf(id), { kind: 'polo', bottoms: 'jeans' });
      expect(geometry.drawRange.count, id).toBeLessThan(geometry.index.count);
      restyle(rig, outfitOf(id), { kind: 'polo', bottoms: 'jeans', trainers: true });
      expect(geometry.drawRange.count, id).toBe(Infinity);
    }
  });
});

describe('her hands in her gloves', () => {
  it('are not drawn where the gloves are, and are again without them', async () => {
    for (const { id, rig } of await buildAllGirls({ paint: true })) {
      const names = bodyMesh(rig).skeleton.bones.map((b) => b.name);
      const hands = () => {
        const { geometry } = bodyMesh(rig);
        const { skinIndex, skinWeight } = geometry.attributes;
        const hand = (i) => [0, 1, 2, 3].reduce((s, k) => s + (/Hand/.test(names[skinIndex.getComponent(i, k)]) ? skinWeight.getComponent(i, k) : 0), 0) >= 0.5;
        let n = 0;
        for (let t = 0; t < Math.min(geometry.index.count, geometry.drawRange.count); t += 3) if ([0, 1, 2].every((k) => hand(geometry.index.getX(t + k)))) n++;
        return n;
      };
      const bare = hands();
      expect(bare, id).toBeGreaterThan(1000);
      restyle(rig, outfitOf(id), { kind: 'polo', bottoms: 'jeans', gloves: '#262629' });
      expect(hands(), id).toBe(0);
      restyle(rig, outfitOf(id), { kind: 'polo', bottoms: 'jeans' });
      expect(hands(), id).toBe(bare);
    }
  }, 60000);
});
