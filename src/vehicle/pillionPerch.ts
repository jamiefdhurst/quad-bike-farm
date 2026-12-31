// How a girl on the back of each quad sits on its own cushion (after #2339). One height for them all had her up to 6 cm over some, and up to 13 side-saddle.

/** Where she sits, from her pillion anchor, as `pillionOffset` in src/npc/sitSpots.ts reads it off the anchor's `userData.perch`. */
export interface PillionPerch {
  /** metres forward along the seat */
  forward: number;
  /** metres down from a pillion's usual height */
  drop: number;
  /** metres down for each metre she slides up to whoever is in front, where the cushion falls away */
  slope?: number;
  /** the same side-saddle, and how far she sits towards the side her legs are, in place of `sideSaddleShift` */
  side: { forward: number; across: number; drop: number };
}

/**
 * Measured off the cushions by `tests/pillionSeats.test.js`, which holds her within the padding's give of each. Side-saddle she sits lower, as her seat is on the cushion
 * there and not the insides of her thighs, and forward far enough that her legs go over the grab rails in front of their bends.
 */
export const PILLION_PERCH = {
  farm300: { forward: 0.05, drop: 0.043, side: { forward: 0.1, across: 0.13, drop: 0.075 } }, // a flat pad between two rails
  bruin: { forward: 0.03, drop: 0.06, slope: 0.25, side: { forward: 0.03, across: 0.1, drop: 0.098 } }, // the back of one long seat, which falls away in front of her
  ursa: { forward: 0.05, drop: 0.058, slope: 0.1, side: { forward: 0.07, across: 0.11, drop: 0.094 } },
  rb300: { forward: 0.05, drop: 0.013, slope: 0.015, side: { forward: 0.05, across: 0.13, drop: 0.056 } }, // a pad 2 to 3 cm higher than the others'
  hornet: { forward: 0.05, drop: 0.058, slope: 0.35, side: { forward: 0.03, across: 0.08, drop: 0.08 } }, // a short narrow pad, with a step down off its front
} satisfies Record<string, PillionPerch>;
