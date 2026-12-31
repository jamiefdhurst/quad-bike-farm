import * as THREE from 'three';
import { describe, it, expect } from 'vitest';
import { buildAllGirls } from './helpers/girlModels.js';

// A welly is fitted round her foot and shin by rays. One or two at her heel passed over her ankle and met what is beyond it, so a point of the ring stood
// 30 mm out of it: a green spike at each inner ankle, seen looking down at her feet in a car (after #2342).

const AROUND = { WellyFoot: 15, Welly: 17 }; // points in each ring, the last the first again

/**
 * How far the worst point of a boot's rings stands out past the middle one of the five about it, and the
 * biggest step from one point to the next, in millimetres.
 */
function spike(boot, around) {
  const pos = boot.geometry.attributes.position;
  let worst = 0;
  let step = 0;
  for (let row = 0; (row + 1) * around <= pos.count; row++) {
    const points = Array.from({ length: around - 1 }, (_, i) => new THREE.Vector3().fromBufferAttribute(pos, row * around + i));
    const middle = points.reduce((sum, p) => sum.add(p), new THREE.Vector3()).divideScalar(points.length);
    const radii = points.map((p) => p.distanceTo(middle));
    radii.forEach((r, i) => {
      const near = [-2, -1, 0, 1, 2].map((k) => radii[(i + k + radii.length) % radii.length]).sort((a, b) => a - b);
      worst = Math.max(worst, (r - near[2]) * 1000);
      step = Math.max(step, Math.abs(r - radii[(i + 1) % radii.length]) * 1000);
    });
  }
  return { worst, step };
}

describe.concurrent('no point of her wellies stands out of its ring', () => {
  for (const id of ['amy', 'jess']) {
    for (const figure of ['natural', 'medium', 'large', 'huge']) {
      it(`${id}, ${figure}`, async () => {
        const outfit = await import('../src/npc/outfit.ts');
        const { completeStyle } = await import('../src/npc/outfits.ts');
        const { CHARACTERS } = await import('../src/npc/characters.ts');
        const [{ rig }] = await buildAllGirls({ paint: true, only: id, figure });
        const base = outfit.OUTFITS[CHARACTERS.find((c) => c.id === id).params.outfit];
        const found = {};
        for (const bottoms of ['jeans', 'shorts']) {
          outfit.restyle(rig, { ...base, jumper: null, coat: null }, completeStyle({ kind: 'polo', bottoms }));
          for (const side of ['left', 'right']) {
            for (const [part, around] of Object.entries(AROUND)) {
              const { worst, step } = spike(rig.root.getObjectByName(side + part), around);
              if (worst > 15 || step > 18) found[`${bottoms}, ${side}${part}`] = [Math.round(worst), Math.round(step)];
            }
          }
        }
        expect(found, 'mm a point stands out past those about it, and past the one beside it').toEqual({});
      }, 120000);
    }
  }
});
