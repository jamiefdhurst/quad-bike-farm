import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { loadCompanionGltf } from './helpers/girlModels.js';
import { measureOutfit } from './helpers/clothesThrough.js';

// Bev's uniform on her (#1553): as matt as the girls' clothes, nothing left of the model's jeans round her bare legs, a zipped waterproof and a zipped
// fleece of her own with the post's horn on them, and neither coming through what is under it.

const DRY = { temperature: 20, rain: 0 };
const COOL = { temperature: 10, rain: 0 };
const COLD = { temperature: 2, rain: 0 };

let gltf;
let PostieFigure;
let outfits;
let postieOutfit;
beforeAll(async () => {
  gltf = await loadCompanionGltf({ paint: true });
  ({ PostieFigure } = await import('../src/visitors/postieView.ts'));
  ({ postieOutfit } = await import('../src/world/postRound.ts'));
  outfits = await import('../src/npc/outfit.ts');
}, 60000);

function bevIn(weather) {
  const bev = new PostieFigure(gltf, new THREE.Scene());
  bev.dress(weather);
  bev.rig.root.updateMatrixWorld(true);
  return bev;
}
const meshes = (rig) => {
  const out = new Map();
  rig.root.traverse((o) => { if (o.isMesh) out.set(o.name, o); });
  return out;
};

describe('Bev\'s uniform (#1553)', () => {
  it('is as matt as Amy\'s clothes, in the polo, the fleece and the jacket', async () => {
    const { CharacterRig } = await import('../src/npc/characterRig.ts');
    const amy = new CharacterRig(gltf, 1.7);
    outfits.applyOutfit(amy, outfits.OUTFITS.farmPolo);
    outfits.refitOutfit(amy, outfits.OUTFITS.farmPolo);
    const hers = meshes(amy);
    for (const weather of [DRY, COOL, COLD]) {
      const on = meshes(bevIn(weather).rig);
      for (const name of ['Woman', 'polo', 'shorts']) {
        for (const key of ['roughness', 'metalness', 'envMapIntensity']) expect(on.get(name).material[key], `${name}'s ${key}`).toBe(hers.get(name).material[key]);
      }
      for (const name of ['coat', 'coatPlacket', 'coatPockets', 'coatCollar', 'jumper', 'jumperCollar']) {
        const m = on.get(name);
        if (!m) continue;
        expect(m.material.metalness, name).toBe(0);
        // The zip's tapes are the one thing on it with less, and hers are no shinier than her skin is.
        expect(m.material.roughness, name).toBeGreaterThanOrEqual(name === 'coatPlacket' ? 0.75 : 0.85);
      }
    }
  });

  it('draws nothing of her bare legs below her boots\' tops, where the model\'s jeans had their hems', () => {
    const { rig } = bevIn(DRY);
    const body = outfits.bodyMesh(rig);
    const { index } = body.geometry;
    const at = (name) => rig.bones[name].getWorldPosition(new THREE.Vector3());
    const p = new THREE.Vector3();
    for (const side of ['Left', 'Right']) {
      const knee = at(`${side}Leg`);
      const shin = at(`${side}Foot`).sub(knee);
      const boot = rig.root.getObjectByName(`${side.toLowerCase()}Boot`);
      const top = new THREE.Box3().setFromObject(boot).max.y;
      let lowest = Infinity;
      for (let i = 0; i < Math.min(index.count, body.geometry.drawRange.count); i++) {
        body.getVertexPosition(index.getX(i), p).applyMatrix4(body.matrixWorld);
        const along = p.clone().sub(knee).dot(shin) / shin.lengthSq();
        const off = p.clone().sub(knee).addScaledVector(shin, -along).length();
        if (along > 0.1 && along < 1.4 && off < 0.09) lowest = Math.min(lowest, p.y);
      }
      expect(lowest, `${side} leg stops inside its boot`).toBeLessThan(top);
      expect(lowest, `${side} leg's hem at her ankle is not drawn`).toBeGreaterThan(knee.y + shin.y * 0.8);
    }
    // And no other garment of hers reaches down there.
    for (const [name, m] of meshes(rig)) {
      if (!m.isSkinnedMesh || name === body.name) continue;
      m.computeBoundingBox();
      expect(m.boundingBox.clone().applyMatrix4(m.matrixWorld).min.y, name).toBeGreaterThan(at('LeftLeg').y);
    }
  });

  it('zips the jacket and the fleece up the front, each with a stand collar, pockets and the post\'s horn, and no hood', () => {
    for (const [weather, name] of [[COLD, 'coat'], [COOL, 'jumper']]) {
      const on = meshes(bevIn(weather).rig);
      for (const part of ['', 'Placket', 'Collar', 'Pockets', 'Logo']) expect(on.has(`${name}${part}`), `${name}${part}`).toBe(true);
      expect(on.has('coatHood')).toBe(false);
    }
    expect(meshes(bevIn(DRY).rig).has('poloLogo')).toBe(true);
    expect(postieOutfit(DRY).outfit.logo.horn).toBe(true);
  });

  it('has no slit up the hem of either, her shorts showing in it', async () => {
    const { buildTop, WATERPROOF, FLEECE } = await import('../src/npc/polo.ts');
    const { openEdges } = await import('../src/npc/garmentMesh.ts');
    const { rig } = bevIn(DRY);
    const data = outfits.bodyData(rig, outfits.bodyMesh(rig));
    for (const cut of [WATERPROOF, FLEECE]) {
      const { shell } = buildTop(data, { ...cut, hemBand: 0, lips: [] }); // the skirt alone, without its turned-up hem's own edges
      const top = data.waist - cut.hemDrop;
      const slits = openEdges(shell).map((e) => e.map((i) => shell.verts[i].rest)).filter(([a, b]) => Math.min(a[1], b[1]) < top - 0.005 && Math.abs(a[1] - b[1]) > Math.max(0.002, Math.hypot(a[0] - b[0], a[2] - b[2])));
      expect(slits.map((s) => s.map((p) => p.map((x) => x.toFixed(4)).join(' ')).join(' > ')), String(cut.skirt)).toEqual([]);
    }
  });

  for (const [name, weather] of [['jumper', COOL], ['coat', COLD]]) {
    it(`lies outside what is under it, however she stands or sits: ${name === 'coat' ? 'the jacket' : 'the fleece'}`, async () => {
      const { rig } = bevIn(weather);
      const { jumper, coat, ...base } = postieOutfit(weather).outfit;
      const fails = await measureOutfit(rig, { ...base, fleece: true, waterproof: true }, name);
      expect(jumper ?? coat).toBeTruthy();
      expect(fails, fails.join('\n')).toEqual([]);
    }, 60000);
  }
});
