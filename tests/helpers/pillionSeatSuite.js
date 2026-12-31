import { describe, it, expect, beforeAll } from 'vitest';
import { RIDES, passengers, girlsAt, ride } from './passenger.js';
import { cushionOf, onSeat } from './onSeat.js';
import { CHARACTERS } from '../../src/npc/characters.ts';

// A girl on the back of each quad sits on its own cushion (after #2339): at one height for them all she hung up to 6 cm over some astride, and up to 13 side-saddle.

export const QUADS = ['farm300', 'bruin', 'ursa', 'rb300', 'hornet'];
export const SITS = {
  ...Object.fromEntries(Object.entries(RIDES).map(([name, r]) => [name, { ride: r }])),
  'nobody in front': { alone: true }, 'behind you': { you: true },
  'side-saddle behind you, to her left': { side: 1, you: true }, 'side-saddle behind you, to her right': { side: -1, you: true },
  ...Object.fromEntries(Object.entries(RIDES).filter(([name]) => /turn/.test(name)).flatMap(([name, r]) => [1, -1].map((side) => [`side-saddle to her ${side > 0 ? 'left' : 'right'}, ${name}`, { side, ride: r }]))),
  'side-saddle to her left': { side: 1 }, 'side-saddle to her right': { side: -1 }, 'side-saddle with nobody in front': { side: 1, alone: true },
};

// Metres she may be into it, by what is on her legs: the padding's give, and for shorts their loose legs, which lie under her.
const GIVE = { leggings: 0.03, jeans: 0.035, shorts: 0.05 };
const OVER = 0.004; // and over it: she is on it

/** Both girls on the back of every quad at one figure, in each of `bottoms` and sat each way of `sits`. */
export function pillionSeatSuite(figure, bottomsTried = Object.keys(GIVE), sits = Object.keys(SITS)) {
  describe(`on the back of a quad, at the figure ${figure}`, () => {
    let girls;
    let vehicles;
    beforeAll(async () => {
      vehicles = await passengers();
      girls = await girlsAt(figure);
    }, 120000);
    it.each(QUADS)('she is on the cushion, neither over it nor through it, however she sits: %s', async (quad) => {
      const { restyle, OUTFITS } = await import('../../src/npc/outfit.ts');
      const { completeStyle } = await import('../../src/npc/outfits.ts');
      const cushion = cushionOf(vehicles[quad].model);
      const wrong = [];
      for (const { id, rig } of girls) {
        const base = OUTFITS[CHARACTERS.find((c) => c.id === id).params.outfit];
        for (const bottoms of bottomsTried) {
          restyle(rig, { ...base, coat: null, jumper: null }, completeStyle({ kind: 'polo', bottoms }));
          for (const name of sits) {
            const { least, touching } = ride(id, vehicles[quad], SITS[name], ({ rig: hers }) => onSeat(hers, cushion));
            if (least < OVER && least > -GIVE[bottoms] && touching > (/side/.test(name) ? 10 : 20)) continue;
            wrong.push(`${id}, ${bottoms}, ${name}: ${(least * 100).toFixed(1)} cm over it, ${touching} square cm of it with her on it`);
          }
        }
      }
      expect(wrong).toEqual([]);
    }, 180000);
  });
}
