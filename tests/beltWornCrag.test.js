import { describe, it, expect, beforeAll } from 'vitest';
import { measureBelts } from './helpers/beltWorn.js';
import { buildAllModels } from './helpers/vehicleModels.js';
import { buildAllGirls } from './helpers/girlModels.js';
import { dress } from './helpers/clothesThrough.js';

// Both girls' worn belts in all six of the Crag's seats (#2330), by the cars' own measure (#305, tests/helpers/beltWorn.js): the sash over her
// shoulder and across her chest from the loop on the pillar, the lap belt across her lap, none of it inside her or standing off her. The two
// middle seats have a lap belt alone. And in the Tor's three (#2345). In a polo and a wax jacket: the thinnest and the thickest she drives in.

const FRONT = [['driver', 'driver'], ['mid', 'seatMid'], ['left', 'seatLeft']];
const SEATS = { tor: FRONT, crag: [...FRONT, ['rearLeft', 'seatRearLeft'], ['rearMid', 'seatRearMid'], ['rearRight', 'seatRearRight']] };

let models;
beforeAll(async () => {
  models = await buildAllModels(Object.keys(SEATS));
  for (const { model } of models) model.updateMatrixWorld(true);
}, 60000);

for (const truck of Object.keys(SEATS)) for (const id of ['amy', 'jess']) {
  describe(`${id}'s belts in the ${truck}`, () => {
    for (const outfit of ['polo', 'coat']) {
      it(`lie over her in every seat, in ${outfit}`, async () => {
        const { OUTFITS } = await import('../src/npc/outfit.ts');
        const { CHARACTERS } = await import('../src/npc/characters.ts');
        const [girl] = await buildAllGirls({ paint: true, only: id });
        await dress(girl.rig, OUTFITS[CHARACTERS.find((c) => c.id === id).params.outfit], outfit);
        const fails = await measureBelts(girl.rig, {}, { models: models.filter((m) => m.id === truck), seats: SEATS[truck] });
        expect(fails, fails.join('\n')).toEqual([]);
      }, 120000);
    }
  });
}
