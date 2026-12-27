// What stands outside the Plough & Harrow (#1543), as numbers: its sign on a post by the pavement, the round tables and their chairs among the picnic tables, where the
// parasols are, and what is chalked on the board by the door each day of the week. pubGardenProps.ts draws it, villagePlaces.ts lists what is solid.
// Pure: no Three.js, no DOM.

import { pavementEdgeAt, streetTurnAt } from './villageFronts.ts';
import type { VillageShape } from './village.ts';

type Spot = { x: number; z: number };

/** m: the painted board the pub hangs twice, on its wall and on its post: the picture, and the frame round it. */
export const PUB_BOARD = { w: 0.95, h: 1.25, frame: 0.06 };

/**
 * m: the sign's post, over its foot: how far east of the pub's middle it stands and how far its middle is behind the pavement, its thickness and height, the arm's length from the post's
 * middle, its underside and its depth, and the board's middle along it, with the underside of its frame, which you walk below on the pavement.
 */
export const POST_SIGN = { along: 3.5, behind: 0.35, post: 0.2, high: 4.72, arm: { long: 1.72, under: 4.28, deep: 0.14 }, board: { out: 1.1, under: 2.65 }, chains: 0.36 };

/** Where the post stands and how it is turned: its arm (local +z) out over the pavement square to the street, so the board's two faces look along it each way. */
export function postSign(S: Pick<VillageShape, 'pub' | 'road' | 'curb' | 'eastward'>): Spot & { yaw: number } {
  if (!S.pub) throw new TypeError('a pub sign with no pub');
  const x = S.pub.x + POST_SIGN.along;
  return { x, z: pavementEdgeAt(S, x, false) - POST_SIGN.behind, yaw: streetTurnAt(S, x) };
}

/** m: a round table's top, and a chair's seat: its width, its depth and its height. */
export const ROUND_TABLE = { r: 0.45, h: 0.74 };
export const GARDEN_CHAIR = { w: 0.42, d: 0.4, seat: 0.45, back: 0.88 };

export interface GardenChair extends Spot { yaw: number }
export interface RoundTable extends Spot { parasol: 'up' | 'furled'; chairs: GardenChair[] }

/** The round tables from the pub's middle, clear of the way from the car park's steps to the door and of the path to the street. Each chair is how far round the table it is, how far out, and how far it was left turned. */
const ROUND_TABLES: ReadonlyArray<{ at: readonly [number, number], parasol: RoundTable['parasol'], chairs: ReadonlyArray<readonly [number, number, number]> }> = [
  { at: [-3.6, 11.1], parasol: 'up', chairs: [[0.5, 0.62, 0.06], [2.1, 0.66, -0.1], [3.7, 0.6, 0], [5.25, 0.74, 0.35]] },
  { at: [3.2, 10.9], parasol: 'up', chairs: [[0.1, 0.62, 0.05], [2.2, 0.7, -0.25], [4.25, 0.6, 0.04]] },
  { at: [5.4, 8.1], parasol: 'furled', chairs: [[1.2, 0.58, 0], [4.35, 0.6, -0.08]] },
];

/** The beer garden's round tables, each chair facing its table. */
export function roundTables(pub: Spot): RoundTable[] {
  return ROUND_TABLES.map(({ at: [dx, dz], parasol, chairs }) => {
    const [x, z] = [pub.x + dx, pub.z + dz];
    return { x, z, parasol, chairs: chairs.map(([a, out, turn]) => ({ x: x + Math.sin(a) * out, z: z + Math.cos(a) * out, yaw: a + Math.PI + turn })) };
  });
}

/** m: a parasol over its foot: the pole, the canopy's crown, its edge and how far out that is, how many panels it has, the valance's depth, and its base. */
export const PARASOL = { pole: 0.024, crown: 2.46, edge: 2.12, r: 1.35, panels: 8, valance: 0.17, base: 0.25 };

/** The night of the pub's quiz, Monday being 0: the board by the door has said Thursday since it was first stood there. */
export const QUIZ_NIGHT = 3;

/** What is chalked on the board by the door, Monday first (`farmDate`'s `weekday`): the day, then what is on. The roast is Sunday's alone. */
export const BOARD_WEEK: ReadonlyArray<readonly string[]> = [
  ['Monday', 'Soup of the Day', 'leek & potato', 'Real Ales'],
  ['Tuesday', 'Steak & Ale Pie', 'chips and peas', 'Real Ales'],
  ['Wednesday', 'Bangers & Mash', 'onion gravy', 'Real Ales'],
  ['Thursday', 'Quiz Night', 'eight o\'clock', 'teams of four'],
  ['Friday', 'Fish & Chips', 'mushy peas', 'Real Ales'],
  ['Saturday', 'Ham, Egg & Chips', 'farm eggs', 'Real Ales'],
  ['Sunday', 'Sunday Roast', 'all the trimmings', 'Real Ales'],
];

/** The board's lines on a day of the week, 0 (Monday) to 6 (Sunday). */
export function boardLines(weekday: number): readonly string[] {
  const lines = BOARD_WEEK[weekday];
  if (!lines) throw new RangeError(`no day ${weekday} in the pub's week`);
  return lines;
}
