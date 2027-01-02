// Where a drystone wall's pieces stand, as numbers (#1227): the walls kit's `drystoneWall` (kits/walls.ts) lays its stone on these, and the farm's
// list of placed things (farmPlacement.ts) reads the same pieces of the garden's wall. Pure: no Three.js.

/** A side of a drystone wall, from one end to the other, with a gap for a gate at `gate.x` if it has one. */
export interface WallSide { from: readonly number[]; to: readonly number[]; gate?: { x: number; width: number } | null }

/**
 * How a drystone wall is laid, m. Where a piece stands (`footing`): `ends` from the lower of the ground at its two ends to the higher, so it climbs a
 * slope (the garden's); `middle` on the ground at its middle; `highest` on the highest of its middle and its ends.
 */
export interface DrystoneLook {
  height: number; // above the ground
  thickness: number;
  piece: number; // the longest a piece is
  sink: number; // how far it goes into the ground
  tile: number; // the stone's texture, m a tile
  coping: number; // the coping's depth
  copingOver: number; // how much wider the coping is than the wall, its two faces together
  copingLonger: number; // how much longer the coping is than its piece
  copingEnds: number; // how much further the coping goes at the two ends of a side than between its pieces, so it still oversails a corner where the pieces don't lap
  stoneLonger: number; // how much longer its stone is than the piece's own length, which laps the next by 2 cm: -0.02 where the lap would show
  copingSink: number; // how far the coping sits down into the wall's top
  copingTile: number; // the coping's texture, m a tile
  footing: 'ends' | 'middle' | 'highest';
  throughStones: boolean; // two stones standing out of each face of a piece
}

/** The garden's drystone wall, the kit's own: what a wall is laid as when a caller gives nothing else. */
export const DRYSTONE: DrystoneLook = {
  height: 1.1, thickness: 0.45, piece: 2.6, sink: 0.45, tile: 2, coping: 0.08, copingOver: 0.12, copingLonger: 0, copingEnds: 0, stoneLonger: 0, copingSink: 0.01, copingTile: 1, footing: 'ends', throughStones: true,
};

/**
 * A piece of a wall along a side: its side's start (`x0`, `z0`), the way along it (`ux`, `uz`) and out of its face (`nx`, `nz`), the side's turn
 * (`yaw`, a box's length along its x), where along the side it runs from and to (`a`, `b`), its middle (`mx`, `mz`) and its length with the overlap
 * the kit gives each piece (`length`), and if it is the one at its side's start (`first`) or its end (`last`).
 */
export interface LaidPiece { x0: number; z0: number; ux: number; uz: number; nx: number; nz: number; yaw: number; a: number; b: number; mx: number; mz: number; length: number; first: boolean; last: boolean }

/**
 * The pieces of a wall along each of `sides`, none longer than `piece` m, a side's pieces all one length, in the order they are laid; on a side with a
 * `gate`, a piece that would clip its gap is left out.
 */
export function piecesAlong(sides: readonly WallSide[], piece: number): LaidPiece[] {
  const out: LaidPiece[] = [];
  for (const side of sides) {
    const [x0 = NaN, z0 = NaN] = side.from;
    const [x1 = NaN, z1 = NaN] = side.to;
    const len = Math.hypot(x1 - x0, z1 - z0);
    const yaw = Math.atan2(x1 - x0, z1 - z0) - Math.PI / 2; // a box's length is along its x
    const n = Math.ceil(len / piece);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * len;
      const b = ((i + 1) / n) * len;
      const mid = (a + b) / 2;
      const ux = (x1 - x0) / len;
      const uz = (z1 - z0) / len;
      const mx = x0 + ux * mid;
      const mz = z0 + uz * mid;
      if (side.gate && Math.abs(mx - side.gate.x) < side.gate.width / 2 + (b - a) / 2) continue; // the gap for the gate (a piece it would clip is left out)
      out.push({ x0, z0, ux, uz, nx: (z1 - z0) / len, nz: -(x1 - x0) / len, yaw, a, b, mx, mz, length: b - a + 0.02, first: i === 0, last: i === n - 1 });
    }
  }
  return out;
}
