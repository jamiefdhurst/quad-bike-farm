// A boiler suit for the bench (#185). Amy pulls hers on over everything before a messy job at the bench and takes it off after; Jess
// doesn't bother, and gets grease on her clothes (npc/muddiness.js keeps how much, effects/girlMud.js draws it). Who suits up is a chance
// in characters.js (`overallsOdds`), not a rule; the bench (girlBench.js) says when. The suit itself is outfit.js and polo.js BOILER.
// Pure. docs/decisions/girls.md, "Overalls for the bench (#185, was TODO 294)".

import { CHARACTERS } from './characters.js';

/** The colours a boiler suit comes in: navy, and bottle green. */
export const SUIT_COLOURS = [
  { name: 'navy', colour: '#2f3d5c' },
  { name: 'green', colour: '#2e4634' },
];

/** Each girl's own suit: hers is the same every day. */
export const SUIT_OF = { amy: 'navy', jess: 'green' };

/** The colour of a girl's suit (navy for anyone not named). */
export function suitColour(id) {
  const name = SUIT_OF[id] ?? 'navy';
  return SUIT_COLOURS.find((c) => c.name === name).colour;
}

/** A girl's own chance of suiting up for a job at the bench (characters.js `overallsOdds`), 0 for anyone not named. */
export function overallsOddsOf(id) {
  return CHARACTERS.find((c) => c.id === id)?.overallsOdds ?? 0;
}

/** Whether she puts her suit on for this job: `odds` is her `overallsOdds` (0 never, 1 always), `random` a 0..1 draw. */
export function suitsUp(odds = 0, random = Math.random) {
  return odds > 0 && random() < odds;
}
