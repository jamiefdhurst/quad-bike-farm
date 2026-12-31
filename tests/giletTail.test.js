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

// Fitted with her arms at her sides, the inside of a sleeve is nearest the side of the gilet, and was left undrawn as if inside it: holes at her
// elbows and upper arms as soon as she lifted them (after #2423).
describe.concurrent('the sleeves of what she has on under a gilet', () => {
  for (const id of ['amy', 'jess']) {
    it(`${id}: drawn whole, as they are without it`, async () => {
      const outfit = await import('../src/npc/outfit.ts');
      const { completeStyle } = await import('../src/npc/outfits.ts');
      const { CHARACTERS } = await import('../src/npc/characters.ts');
      const [{ rig }] = await buildAllGirls({ paint: true, only: id });
      const base = outfit.OUTFITS[CHARACTERS.find((c) => c.id === id).params.outfit];
      const sleeves = (name) => {
        let cloth;
        rig.root.traverse((o) => { if (o.name === name) cloth = o; });
        const { index, attributes: { skinIndex, skinWeight } } = cloth.geometry;
        const arm = (i) => [0, 1, 2, 3].reduce((s, k) => s + (/Arm|Hand/.test(cloth.skeleton.bones[skinIndex.getComponent(i, k)].name) ? skinWeight.getComponent(i, k) : 0), 0);
        let drawn = 0;
        for (let t = 0; t < index.count; t += 3) if ([0, 1, 2].every((k) => arm(index.getX(t + k)) > 0.5)) drawn++;
        return drawn;
      };
      for (const [name, jumper, style] of [['jumper', '#5a4632', { kind: 'polo' }], ['cardigan', null, { kind: 'cardigan', cardiganOver: 'polo' }], ['plaid', null, { kind: 'plaid' }], ['polo', null, { kind: 'polo' }]]) {
        const drawn = [null, '#232c40'].map((gilet) => {
          outfit.restyle(rig, { ...base, coat: null, jumper }, completeStyle({ ...style, bottoms: 'jeans', gilet }));
          return sleeves(name);
        });
        expect(drawn[0], name).toBeGreaterThan(50);
        expect(drawn[1], `${name}: triangles of its sleeves drawn under a gilet`).toBe(drawn[0]);
      }
    }, 300000);
  }
});

// A shirt's hem is cut across at one height, which her sleeves cross as they hang, and what is by a hem stays drawn: a white patch of the shirt came
// through a cardigan's sleeve at her elbow (after #2423).
describe.concurrent("a shirt's sleeves under a cardigan", () => {
  for (const id of ['amy', 'jess']) {
    it(`${id}: hidden by its sleeves, but for the turned ends`, async () => {
      const outfit = await import('../src/npc/outfit.ts');
      const { completeStyle } = await import('../src/npc/outfits.ts');
      const { CHARACTERS } = await import('../src/npc/characters.ts');
      const [{ rig }] = await buildAllGirls({ paint: true, only: id });
      const base = outfit.OUTFITS[CHARACTERS.find((c) => c.id === id).params.outfit];
      const sleeves = (style) => {
        outfit.restyle(rig, { ...base, coat: null, jumper: null }, completeStyle({ ...style, bottoms: 'jeans', gilet: null }));
        let cloth;
        rig.root.traverse((o) => { if (o.name === 'shirt') cloth = o; });
        const { index, attributes: { skinIndex, skinWeight } } = cloth.geometry;
        const arm = (i) => [0, 1, 2, 3].reduce((s, k) => s + (/Arm|Hand/.test(cloth.skeleton.bones[skinIndex.getComponent(i, k)].name) ? skinWeight.getComponent(i, k) : 0), 0);
        let drawn = 0;
        for (let t = 0; t < index.count; t += 3) if ([0, 1, 2].every((k) => arm(index.getX(t + k)) > 0.5)) drawn++;
        return drawn;
      };
      const [alone, under] = [sleeves({ kind: 'shirtTie' }), sleeves({ kind: 'cardigan', cardiganOver: 'shirt' })];
      expect(alone).toBeGreaterThan(50);
      // Only their ends, by the cardigan's cuffs (8% and 7%; 25% and 28% when it went by the hem's line and drew all under the cuffs).
      expect(under / alone, `${under} of ${alone} triangles of its sleeves drawn`).toBeLessThan(0.12);
    }, 300000);
  }
});
