import { describe, it, expect, beforeAll } from 'vitest';
import { buildAllGirls } from './helpers/girlModels.js';
import { pose, POSES } from './helpers/clothesThrough.js';
import { holes, through } from './helpers/hems.js';

// A plaid shirt worn untucked hangs over her shorts (#1636). The top of her shorts comes through it at her hips, either side of its
// buttons and round her sides, on both girls, and the clothes test misses it: as made it counts a share of the whole top, and the band
// over her waistband is a small part of it. Here rays come at her hips from in front and round both sides, as she stands. Fitted
// closer in #1636 it came through further; stood a fixed distance further off, it came out through a jumper over it. It is stood
// clear of her shorts by as much as each spot needs now (polo.js, clearOf, #1660): none may come through, and it must stay inside a
// jumper or a wax jacket over it.

const LOOKS = [
  { name: 'a plaid buttoned over her polo', style: { kind: 'plaid', plaidOpen: false } },
  { name: 'a plaid worn open', style: { kind: 'plaid', plaidOpen: true } },
];

describe('a plaid shirt over her shorts (#1636)', () => {
  const found = {};
  beforeAll(async () => {
    const outfit = await import('../src/npc/outfit.ts');
    const { completeStyle } = await import('../src/npc/outfits.ts');
    const { CHARACTERS } = await import('../src/npc/characters.ts');
    for (const id of ['amy', 'jess']) {
      const [{ rig }] = await buildAllGirls({ paint: true, only: id });
      const base = outfit.OUTFITS[CHARACTERS.find((c) => c.id === id).params.outfit];
      for (const look of LOOKS) {
        // Her shorts through the shirt (they came through by up to 3 mm), above its turned-in hem, which meets her by design.
        outfit.restyle(rig, { ...base, jumper: null, coat: null }, completeStyle(look.style));
        await pose(rig, POSES.stood);
        found[`${id}, ${look.name}`] = through(rig, 'shorts', 'plaid', { within: 0.015, low: -0.05, high: 0.02 });
        // And the shirt through a jumper or a wax jacket over it: stood off her hips, it came out through a jumper (#1636).
        for (const layer of ['jumper', 'coat']) {
          outfit.restyle(rig, { ...base, jumper: layer === 'jumper' ? '#5a4632' : null, coat: layer === 'coat' ? '#4a4030' : null }, completeStyle(look.style));
          await pose(rig, POSES.stood);
          found[`${id}, ${look.name}, under a ${layer}`] = through(rig, 'plaid', layer, { within: 0.03, low: -0.08, high: 0.06 });
        }
      }
    }
  }, 300000);

  for (const id of ['amy', 'jess']) {
    for (const look of LOOKS) {
      it(`${id}, ${look.name}: her shorts don't come through it at her hips`, () => {
        expect(found[`${id}, ${look.name}`], 'rays meeting her shorts before the shirt over them').toBe(0);
      });
      for (const layer of ['jumper', 'coat']) {
        it(`${id}, ${look.name}: it doesn't come through a ${layer} over it at her hips`, () => {
          expect(found[`${id}, ${look.name}, under a ${layer}`], `rays meeting the shirt before the ${layer} over it`).toBe(0);
        });
      }
    }
  }
});

// Sat down, her thighs come up and her jeans came out through a jumper just above its hem, in a car and on a quad (#2302).
describe('a jumper over her jeans as she sits (#2302)', () => {
  const found = {};
  beforeAll(async () => {
    const outfit = await import('../src/npc/outfit.ts');
    const { completeStyle } = await import('../src/npc/outfits.ts');
    const { CHARACTERS } = await import('../src/npc/characters.ts');
    for (const id of ['amy', 'jess']) {
      const [{ rig }] = await buildAllGirls({ paint: true, only: id });
      const base = outfit.OUTFITS[CHARACTERS.find((c) => c.id === id).params.outfit];
      outfit.restyle(rig, { ...base, jumper: '#5a4632', coat: null }, completeStyle({ kind: 'polo', bottoms: 'jeans' }));
      for (const how of Object.keys(POSES)) {
        await pose(rig, POSES[how]);
        found[`${id}, ${how}`] = through(rig, 'jeans', 'jumper', { within: 0.03, low: -0.08, high: 0.06 });
      }
      const leant = { ...POSES, 'leant right over': { ...POSES.driving, lean: 0.6 } };
      found[`${id}, holes`] = {};
      for (const [how, p] of Object.entries(leant)) {
        await pose(rig, p);
        found[`${id}, holes`][how] = holes(rig);
      }
    }
  }, 300000);
  // It was 39 to 97 of the 2,900 rays in every sitting pose. Sat on a seat, none; holding the rails behind her or side-saddle, a sliver.
  for (const id of ['amy', 'jess']) {
    for (const [how, most] of [['stood', 2], ['astride', 0], ['driving', 0], ['gripping', 15], ['sideSaddle', 20]]) {
      it(`${id}, ${how}`, () => expect(found[`${id}, ${how}`], 'rays meeting her jeans before the jumper over them').toBeLessThanOrEqual(most));
    }
    // Of 8,520 rays. Jess has a sliver under the hem at her front hip, only met level with it: hidden from higher up, her jeans came through.
    it(`${id}, with no hole under its hem in any pose`, () => expect(Object.entries(found[`${id}, holes`]).filter(([, n]) => n > (id === 'jess' ? 5 : 0))).toEqual([]));
  }
});
