import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { OUTFITS_TRIED, GROUPS, measureOutfit, oneGirl } from './helpers/clothesThrough.js';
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
});
