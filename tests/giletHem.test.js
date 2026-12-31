import { describe, it, expect } from 'vitest';
import { buildAllGirls } from './helpers/girlModels.js';
import { pose, POSES } from './helpers/clothesThrough.js';
import { through } from './helpers/hems.js';

// Sat on a quad, her seat came out through the back of her gilet just above its hem, a patch of her jeans the size of a hand (after #2342).
// Its own ease only just cleared her as she stood; it is stood clear of her bottoms at her hips now, as a jumper is (polo.ts, GILET clearShorts).
const LEANT = { ...POSES.gripping, lean: 0.45 }; // a passenger with her arms round the one in front
const UPRIGHT = new Set(['stood', 'armsUp']); // looked at down to its hem, which is turned in to meet her by design; sat, past it
const OVER = { polo: { kind: 'polo' }, plaid: { kind: 'plaid' }, rugby: { kind: 'rugby' }, cardigan: { kind: 'cardigan', cardiganOver: 'polo' } };

// Stood clear of her, it came out through the back of a wax jacket over it, which stands further out over a gilet now (COAT_OVER_GILET).
describe.concurrent('a wax jacket over her gilet', () => {
  for (const id of ['amy', 'jess']) {
    it(id, async () => {
      const outfit = await import('../src/npc/outfit.ts');
      const { completeStyle } = await import('../src/npc/outfits.ts');
      const { CHARACTERS } = await import('../src/npc/characters.ts');
      const [{ rig }] = await buildAllGirls({ paint: true, only: id });
      const base = outfit.OUTFITS[CHARACTERS.find((c) => c.id === id).params.outfit];
      outfit.restyle(rig, { ...base, coat: '#3b3f2c', jumper: null }, completeStyle({ kind: 'polo', bottoms: 'jeans', gilet: '#232c40' }));
      const met = {};
      for (const how of ['stood', 'astride']) {
        await pose(rig, POSES[how]);
        met[how] = through(rig, 'gilet', 'coat', { within: 0.03, low: -0.12, high: 0.1, round: 180 });
      }
      expect(met.stood, 'rays meeting the gilet before the jacket').toBe(0);
      expect(met.astride, 'and astride, where it was over 1,100').toBeLessThanOrEqual(130);
    }, 300000);
  }
});

describe.concurrent('her gilet over her bottoms at the back of her hips', () => {
  for (const id of ['amy', 'jess']) {
    for (const figure of ['natural', 'medium', 'large', 'huge']) {
      it(`${id}, ${figure}: none of them come through it, stood or sat`, async () => {
        const outfit = await import('../src/npc/outfit.ts');
        const { completeStyle } = await import('../src/npc/outfits.ts');
        const { CHARACTERS } = await import('../src/npc/characters.ts');
        const [{ rig }] = await buildAllGirls({ paint: true, only: id, figure });
        const base = outfit.OUTFITS[CHARACTERS.find((c) => c.id === id).params.outfit];
        const looks = figure === 'natural'
          ? [...['jeans', 'leggings', 'joggers', 'shorts'].map((bottoms) => ['polo', bottoms, null]), ...['plaid', 'rugby', 'cardigan'].map((k) => [k, 'jeans', null]), ['polo', 'jeans', '#5a4632']]
          : [['polo', 'jeans', null]];
        const found = {};
        for (const [top, bottoms, jumper] of looks) {
          outfit.restyle(rig, { ...base, coat: null, jumper }, completeStyle({ ...OVER[top], bottoms, gilet: '#232c40' }));
          for (const [how, p] of Object.entries({ ...POSES, leant: LEANT })) {
            await pose(rig, p);
            const n = through(rig, bottoms, 'gilet', { within: 0.03, low: UPRIGHT.has(how) ? -0.088 : -0.12, high: 0.1, round: 180, past: 120 });
            if (n) found[`${bottoms}, ${jumper ? 'a jumper' : top}, ${how}`] = n;
          }
        }
        expect(found, 'rays from behind meeting her bottoms before the gilet over them').toEqual({});
      }, 300000);
    }
  }
});
