import { describe, it, expect, beforeAll } from 'vitest';
import { cars, sit, herSurfaces, inside, moveOn } from './helpers/beltWorn.js';
import { buildAllGirls } from './helpers/girlModels.js';
import { dress } from './helpers/clothesThrough.js';

// The girls' worn belts as they sit on (#305): laid when the belt goes on, then the sitting clip sways her and her own ways of sitting a
// while in a bench seat (slouching, hands behind her head, on her knees) move her. The belt follows her bones, so it stays out of her.
// In a polo and in a wax jacket, in the Finch's passenger and driver's seats; every outfit and seat as laid is in beltWorn<Girl><n>.

const OUTFITS_MOVING = ['polo', 'coat'];
// Metres her moving may press into the webbing: an arm swung out under the sash where it comes off her shoulder. The clothes test lets each
// pose push a garment 37 to 44 mm further in than as made (clothesThrough.js LIMITS.posed); a belt is held to far less.
const PRESSED_IN = 0.012;

for (const id of ['amy', 'jess']) {
  describe(`${id}'s belt as she sits on`, () => {
    let girl;
    let base;
    let idles;
    beforeAll(async () => {
      await cars();
      const { OUTFITS } = await import('../src/npc/outfit.js');
      const { CHARACTERS } = await import('../src/npc/characters.js');
      const { SEATED_IDLES, seatedIdlesFor } = await import('../src/npc/poseMoves.js');
      [girl] = await buildAllGirls({ paint: true, only: id });
      const character = CHARACTERS.find((c) => c.id === id);
      base = OUTFITS[character.params.outfit];
      idles = seatedIdlesFor(character.seatedIdles ?? [], 'bench', true).map((name) => [name, SEATED_IDLES[name].hold]);
    }, 60000);

    for (const outfit of OUTFITS_MOVING) {
      it(`in ${outfit}, through the sitting clip and each of her ways of sitting, in the Finch`, async () => {
        const { fitBeltTo } = await import('../src/npc/beltSurface.js');
        const [{ model }] = await cars();
        await dress(girl.rig, base, outfit);
        expect(idles.length).toBeGreaterThan(2);
        const fails = [];
        for (const seat of ['left', 'driver']) {
          for (const [name, pose] of [['the clip', null], ...idles]) {
            const stand = await sit(girl.rig, model, seat);
            const belt = model.getObjectByName(`belt_${seat}`);
            belt.userData.fittedTo = null;
            fitBeltTo(belt, girl.rig, {});
            await moveOn(girl.rig, model, belt, {
              seconds: 2.6,
              pose,
              at: [1, 2.5],
              look: async (t) => {
                const deep = inside(belt, (await herSurfaces(girl.rig, belt)).solid).filter((d) => d.depth > PRESSED_IN);
                if (deep.length) fails.push(`${seat}, ${name} at ${t} s: ${deep.length} points inside her, ${Math.round(Math.max(...deep.map((d) => d.depth)) * 1000)} mm`);
              },
            });
            stand();
          }
        }
        expect(fails, fails.join('\n')).toEqual([]);
      }, 120000);
    }
  });
}
