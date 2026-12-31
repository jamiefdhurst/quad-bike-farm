import { describe, it, expect, beforeAll } from 'vitest';
import { loadCompanionGltf } from './girlModels.js';
import { measureOutfit } from './clothesThrough.js';

// Everyone else wears the girls' clothes on the girls' model as it comes, without either girl's figure (#867): the same measure as theirs
// (#199, clothesThrough.js), with the same limits, as made and stood, astride, driving, arms up, gripping and side-saddle. `names` are
// OUTFITS_TRIED's, the tops and layers the role is dealt, over her role's own outfit with her buttons undone as far as her role goes.
export function roleClothesSuite(id, names) {
  describe(`${id === 'kid' ? 'a lane kid' : `the ${id}`}'s clothes don't poke through her or each other`, () => {
    let rig;
    let base;
    beforeAll(async () => {
      const gltf = await loadCompanionGltf({ paint: true });
      const { CharacterRig } = await import('../../src/npc/characterRig.ts');
      const { applyOutfit } = await import('../../src/npc/outfit.ts');
      const { ROLES, dealRole, roleOutfit } = await import('../../src/npc/roles.ts');
      const { neighbourOutfit } = await import('../../src/world/neighbourLook.ts');
      const { createRandom } = await import('../../src/core/random.ts');
      const role = ROLES[id];
      const { outfit } = roleOutfit(role, dealRole(role, createRandom(5)), { temperature: 20, rain: 0 }, id === 'neighbour' ? neighbourOutfit() : {});
      const { style, ...rest } = outfit;
      base = { ...rest, poloOpen: role.poloOpen[1], ...(role.workJacket ? { workJacket: true } : {}) };
      rig = new CharacterRig(gltf, role.height);
      applyOutfit(rig, base);
      rig.root.updateMatrixWorld(true);
    }, 60000);

    for (const name of names) {
      it(`in ${name}`, async () => {
        const fails = await measureOutfit(rig, base, name);
        expect(fails, fails.join('\n')).toEqual([]);
      }, 60000);
    }
  });
}
