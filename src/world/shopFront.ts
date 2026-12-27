// What stands before Pargeter's Stores (#1544), as numbers in the shop's own frame (x along its front, z out from its middle): the vegetable stand between the window and the door, the
// coal and the netted logs under the window, the bike rack past it, and the newspaper board and the litter bin past the door. shopFrontProps.ts draws it and villagePlaces.ts lists what
// is solid. Pure: no Three.js, no DOM.

/** Something of the shop's outside its walls: its middle, its half sizes and its height, m. */
export interface ShopThing { name: string; x: number; z: number; hx: number; hz: number; h: number }

/** m: the stand's three shelves from the wall out: each one's middle and its height there, with its fall towards you, and a crate as the trade's are made, 600 by 400 mm. */
export const STAND = { long: 2.0, wall: 0.04, tiers: [{ out: 0.25, y: 0.8 }, { out: 0.58, y: 0.52 }, { out: 0.91, y: 0.24 }], tilt: 0.25, crate: { w: 0.6, d: 0.4, h: 0.15, pitch: 0.645 } };

/** What each crate holds, by shelf from the wall out, left to right as you face it, and its ticket. */
export const PRODUCE = [
  ['apples', 'tomatoes', 'satsumas'],
  ['leeks', 'cabbages', 'onions'],
  ['potatoes', 'carrots', 'swedes'],
] as const;
export type Produce = (typeof PRODUCE)[number][number];
export const TICKETS: Record<Produce, string> = {
  apples: '£1.60 kg', tomatoes: '£2.20 kg', satsumas: '5 for £1', leeks: '60p each', cabbages: '85p each', onions: '90p kg', potatoes: '70p kg', carrots: '65p kg', swedes: '80p each',
};

/** The local paper's bill for the board: its name, what kind of day it has been, and the headline. */
export const NEWS = { paper: 'Thornby Herald', kicker: 'Village show', headline: ['PRIZE', 'MARROW', 'HOLDS', 'UP BUS'] };

/** m: the board's leaf (its frame's outside), how far each leans, a bike hoop, and the bin. */
export const NEWS_BOARD = { w: 0.56, h: 0.92, lean: 0.17 };
export const HOOP = { long: 0.8, h: 0.75, r: 0.024, round: 0.14 };
export const BIN = { r: 0.23, h: 1.02 };

/** Everything that stands before the shop, along the front `halfZ` out from its middle. */
export function shopFrontThings(b: { halfZ: number }): ShopThing[] {
  const f = b.halfZ;
  return [
    { name: 'vegetable stand', x: 1.15, z: f + 0.59, hx: 1.0, hz: 0.55, h: 0.98 },
    { name: 'coal', x: -1.75, z: f + 1.13, hx: 0.6, hz: 0.5, h: 0.6 },
    { name: 'logs', x: -3.05, z: f + 1.13, hx: 0.6, hz: 0.5, h: 0.66 },
    { name: 'bike rack', x: -4.5, z: f + 1.6, hx: 0.05, hz: 0.43, h: HOOP.h },
    { name: 'bike rack', x: -5.2, z: f + 1.6, hx: 0.05, hz: 0.43, h: HOOP.h },
    { name: 'newspaper board', x: 5.0, z: f + 2.0, hx: 0.29, hz: 0.19, h: 0.93 },
    { name: 'litter bin', x: 5.15, z: f + 0.85, hx: BIN.r, hz: BIN.r, h: BIN.h },
  ];
}

/** m: the post office's sign over the street: how far along the front, its arm's height and length, and the panel's middle out from the wall and its top. */
export const OFFICE_SIGN = { x: 4.85, arm: 4.62, long: 0.98, out: 0.54, top: 4.5, thick: 0.03 };
/** m: its panel on the name board: its middle along the front and up the wall, and how far it stands off the board; and how far the shop's name is moved along to make room. */
export const OFFICE_BOARD = { x: 4.2, y: 3.4, proud: 0.03, name: -0.75 };
