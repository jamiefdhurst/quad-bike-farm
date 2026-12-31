import { describe, it, expect } from 'vitest';
import { buildAllGirls } from './helpers/girlModels.js';
import { pose, POSES } from './helpers/clothesThrough.js';
import { through, tailHoles } from './helpers/hems.js';

// Sat, a gilet's skirt goes some of the way with her thighs and the tail of the top under it doesn't: it came out through the gilet all round, just
// above its hem (after #2416): a jumper in up to 353 of these rays, a cardigan in 161 and a plaid in 44. The tail is left undrawn in there. (Not
// gripping: her sleeves hang by her hips then, and the rays from her sides meet those.)
const LEANT = { ...POSES.gripping, lean: 0.45 }; // a passenger with her arms round the one in front
const OVER = { polo: { kind: 'polo' }, plaid: { kind: 'plaid' }, cardigan: { kind: 'cardigan', cardiganOver: 'polo' } };
const SAT = { astride: POSES.astride, driving: POSES.driving, sideSaddle: POSES.sideSaddle, leant: LEANT };
describe.concurrent('the tail of what is under her gilet, sat', () => {
  for (const id of ['amy', 'jess']) {
    for (const figure of ['natural', 'medium', 'large', 'huge']) {
      it(`${id}, ${figure}: none of it comes through, and it leaves no hole`, async () => {
        const outfit = await import('../src/npc/outfit.ts');
        const { completeStyle } = await import('../src/npc/outfits.ts');
        const { CHARACTERS } = await import('../src/npc/characters.ts');
        const [{ rig }] = await buildAllGirls({ paint: true, only: id, figure });
        const base = outfit.OUTFITS[CHARACTERS.find((c) => c.id === id).params.outfit];
        const looks = figure === 'natural' ? [['polo', '#5a4632'], ['plaid', null], ['cardigan', null]] : [['polo', '#5a4632']];
        const found = {}, holes = {};
        for (const [top, jumper] of looks) {
          const tail = jumper ? 'jumper' : top;
          outfit.restyle(rig, { ...base, coat: null, jumper }, completeStyle({ ...OVER[top], bottoms: 'jeans', gilet: '#232c40' }));
          for (const [how, p] of Object.entries(SAT)) {
            await pose(rig, p);
            const n = through(rig, tail, 'gilet', { within: 0.02, low: -0.12, high: -0.03, round: 180 });
            if (n) found[`${tail}, ${how}`] = n;
            const h = tailHoles(rig, tail);
            if (h) holes[`${tail}, ${how}`] = h;
          }
        }
        expect(found, 'rays from all round meeting it before the gilet over it').toEqual({});
        expect(holes, 'rays meeting nothing where it was').toEqual({});
      }, 300000);
    }
    it(`${id}: over dungarees, with and without a jumper, it opens no hole`, async () => {
      const outfit = await import('../src/npc/outfit.ts');
      const { completeStyle } = await import('../src/npc/outfits.ts');
      const { CHARACTERS } = await import('../src/npc/characters.ts');
      const [{ rig }] = await buildAllGirls({ paint: true, only: id, figure: 'natural' });
      const base = outfit.OUTFITS[CHARACTERS.find((c) => c.id === id).params.outfit];
      const holes = {};
      for (const jumper of [null, '#5a4632']) {
        outfit.restyle(rig, { ...base, coat: null, jumper }, completeStyle({ kind: 'polo', bottoms: 'dungarees', gilet: '#232c40' }));
        for (const [how, p] of Object.entries(SAT)) {
          await pose(rig, p);
          for (const piece of jumper ? ['jumper', 'dungarees'] : ['dungarees']) {
            const h = tailHoles(rig, piece, 'dungarees');
            if (h > 8) holes[`${piece}${jumper ? ' with a jumper' : ''}, ${how}`] = h; // (up to 8 at their open hips with the tail drawn too; 33 to 63 with theirs undrawn)
          }
        }
      }
      expect(holes, 'rays meeting nothing where it was').toEqual({});
    }, 300000);
  }
});
