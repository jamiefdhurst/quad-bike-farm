// The bottle shelf in the barn (#246): a sturdy timber shelf against the bench's wall with a marked place for each of the four bottles and each
// of the three jerry cans. Pure: where each place is, in the shelf's own frame (x along the wall, z out from it, y up from the floor), which
// barnPlan.js turns into the bottles' homes and bottleShelfModel.js paints the outlines and names at. No Three.js.

/** The shelf's size: `length` along the wall, `depth` out from it, and the tops of its three boards above the floor. */
export const BOTTLE_SHELF = {
  length: 1.7,
  depth: 0.42,
  board: 0.032, // each board's thickness
  boards: [0.15, 1.1, 1.62], // the cans' board near the floor, the bottles' at chest height, the top one for odds
  height: 1.9, // the posts' tops
};

/**
 * Each marked place: `key` the thing it is for (the game's name for it), `label` the name painted under it, `x` along the shelf from its middle,
 * `board` which board (0 the cans', 1 the bottles'), and `w`, `d` the outline painted round it.
 */
export const SHELF_PLACES = [
  { key: 'oilBottle', label: 'OIL', x: -0.6, board: 1, w: 0.16, d: 0.12 },
  { key: 'coolantBottle', label: 'COOLANT', x: -0.2, board: 1, w: 0.2, d: 0.15 },
  { key: 'antiGelBottle', label: 'ANTI-GEL', x: 0.2, board: 1, w: 0.17, d: 0.13 },
  { key: 'plugAdditive', label: 'PLUG SAVER', x: 0.58, board: 1, w: 0.11, d: 0.09 },
  { key: 'petrolCan', label: 'PETROL', x: -0.52, board: 0, w: 0.4, d: 0.21 },
  { key: 'premixCan', label: 'PRE-MIX', x: 0, board: 0, w: 0.4, d: 0.21 },
  { key: 'dieselCan', label: 'DIESEL', x: 0.52, board: 0, w: 0.4, d: 0.21 },
];

export type ShelfPlace = typeof SHELF_PLACES[number];

/** How far out from the wall a thing stands on its place: the middle of the board, a little forward of it so the outline shows behind. */
export const PLACE_OUT = 0.2;

/** The place for `key`, or null. */
export function shelfPlace(key: string): ShelfPlace | null {
  return SHELF_PLACES.find((p) => p.key === key) ?? null;
}

/** Where the thing for `key` stands, in the frame the shelf's own `at` is in (x along the wall from `shelf.x`, z out from `shelf.z`), with `lift` its board's top. */
export function placeOnShelf(shelf: { x: number, z: number }, key: string): { x: number, z: number, yaw: number, lift: number } | null {
  const p = shelfPlace(key);
  if (!p) return null;
  return { x: shelf.x + p.x, z: shelf.z + PLACE_OUT, yaw: 0, lift: BOTTLE_SHELF.boards[p.board] };
}
