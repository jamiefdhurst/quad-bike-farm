import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { OUTFITS_TRIED, GROUPS, measureOutfit, oneGirl, dress, pose, POSES } from './helpers/clothesThrough.js';
import { OUTFIT_KINDS } from '../src/npc/outfits.js';

// The test for clothes poking through (#199) itself: it tries every outfit, and it fails a garment pushed into her. The checks of each
// girl's outfits are in clothesThroughAmy1 to Jess4.

describe('the clothes test', () => {
  it('tries every outfit, each in one group, and every kind of top she can be dealt', () => {
    const grouped = GROUPS.flat();
    expect([...grouped].sort()).toEqual(Object.keys(OUTFITS_TRIED).sort());
    expect(new Set(grouped).size).toBe(grouped.length);
    const kinds = new Set(Object.values(OUTFITS_TRIED).map(([, style]) => style.kind));
    for (const kind of Object.keys(OUTFIT_KINDS)) expect(kinds, kind).toContain(kind);
  });

  describe('fails a throwaway outfit pushed inside her', () => {
    let girl;
    beforeAll(async () => {
      girl = await oneGirl('amy');
    }, 60000);

    // A piece moved in along its own normals, as one fitted too tight or to the wrong side of her would be.
    const pushIn = (by, name = 'shorts') => (rig) => {
      const piece = rig.outfitParts.find((m) => m.name === name);
      const pos = piece.geometry.attributes.position;
      const nrm = piece.geometry.attributes.normal;
      const v = new THREE.Vector3();
      piece.updateMatrixWorld(true);
      const metre = 1 / piece.matrixWorld.getMaxScaleOnAxis(); // the mesh's own units are scaled with the model
      for (let i = 0; i < pos.count; i++) {
        const along = v.clone().fromBufferAttribute(nrm, i);
        pos.setXYZ(i, ...v.fromBufferAttribute(pos, i).addScaledVector(along, -by * metre).toArray());
      }
      pos.needsUpdate = true;
    };

    it('passes her polo as it is, and fails it with the shorts pushed 2 cm into her', async () => {
      expect(await measureOutfit(girl.rig, girl.base, 'polo')).toEqual([]);
      const fails = await measureOutfit(girl.rig, girl.base, 'polo', pushIn(0.02));
      expect(fails.some((f) => /^as made: \d+% of shorts is more than 5 mm inside her$/.test(f)), fails.join('\n')).toBe(true);
    }, 60000);

    // Deeper than the look out for her skin reaches, the shorts find nothing they cover: not measured, which fails as well.
    it('fails it with the shorts pushed 4 cm into her', async () => {
      const fails = await measureOutfit(girl.rig, girl.base, 'polo', pushIn(0.04));
      expect(fails.some((f) => f.startsWith('shorts:') || (f.startsWith('as made: ') && f.includes('shorts'))), fails.join('\n')).toBe(true);
    }, 60000);

    // A trim too: the tie on a shirt and tie, pushed 2 cm in.
    it('fails a shirt and tie with the tie pushed 2 cm into her', async () => {
      const fails = await measureOutfit(girl.rig, girl.base, 'shirtTie', pushIn(0.02, 'tie'));
      expect(fails.some((f) => f.includes(' tie')), fails.join('\n')).toBe(true);
    }, 60000);
  });

  // The trainers (#183) are shoes of their own, not measured as cloth: her foot and lower shin up to just under the collar stay inside each,
  // stood and in every pose, in shorts and in leggings, and one moved off her foot fails.
  describe('keeps her feet inside her trainers', () => {
    const outside = (rig) => {
      let body = null;
      rig.model.traverse((o) => { if (o.isSkinnedMesh && !body) body = o; });
      const ray = new THREE.Raycaster();
      const dir = new THREE.Vector3(0.3, 1, 0.2).normalize();
      const out = [];
      rig.root.updateMatrixWorld(true);
      for (const side of ['left', 'right']) {
        const shoe = rig.outfitParts.find((m) => m.name === `${side}Trainer`);
        const skin = body.geometry.attributes.skinIndex;
        const wt = body.geometry.attributes.skinWeight;
        const ankleY = rig.bones[`${side[0].toUpperCase()}${side.slice(1)}Foot`].getWorldPosition(new THREE.Vector3()).y;
        const want = new RegExp(`^${side[0].toUpperCase()}${side.slice(1)}(Foot|ToeBase|Toe_End|Leg)$`);
        let n = 0;
        let bad = 0;
        const p = new THREE.Vector3();
        for (let i = 0; i < skin.count; i += 3) {
          let best = 0;
          let bone = -1;
          for (let k = 0; k < 4; k++) if (wt.getComponent(i, k) > best) [best, bone] = [wt.getComponent(i, k), skin.getComponent(i, k)];
          if (!want.test(body.skeleton.bones[bone]?.name ?? '')) continue;
          body.getVertexPosition(i, p);
          p.applyMatrix4(body.matrixWorld);
          if (p.y > ankleY + 0.025) continue; // her leg comes up out of the shoe's top 3 cm over her ankle bone; up to just under it, she is inside
          ray.set(p, dir);
          const hits = ray.intersectObject(shoe, false).filter((h, j, all) => j === 0 || h.distance - all[j - 1].distance > 1e-5);
          n++;
          if (hits.length % 2 === 0) bad++;
        }
        if (!n || bad / n > 0.02) out.push(`${side}: ${bad} of ${n} points of her foot outside her trainer`);
      }
      return out;
    };

    it.each(['amy', 'jess'])('%s, stood and in every pose', async (id) => {
      const girl = await oneGirl(id);
      for (const outfit of ['shortsTrainers', 'leggingsTrainers']) {
        await dress(girl.rig, girl.base, outfit);
        for (const [name, p] of Object.entries(POSES)) {
          await pose(girl.rig, p);
          expect(outside(girl.rig), `${outfit} ${name}`).toEqual([]);
        }
      }
      // A trainer moved 6 cm off her foot leaves it outside.
      const shoe = girl.rig.outfitParts.find((m) => m.name === 'leftTrainer');
      shoe.position.y += 0.06 / shoe.parent.getWorldScale(new THREE.Vector3()).y;
      expect(outside(girl.rig).some((f) => f.startsWith('left:'))).toBe(true);
    }, 60000);
  });
});
