// After a Yamaha YFM450 Kodiak.
import { DECK } from './quadDeck.ts';

// The loan quad's body numbers (TODO 96): the Tamura Ursa 450, after the photos in `.scratch/quads/tamura-loan/`
// (a side-on 450, the 2003 Ursa's front, the engine bay, the switchgear and the LCD). It is on the shared rolled decks (quadDeck.ts), and its racks,
// bumper, grille and tail are what the Bruin had until that was built again from photos (#2332), with its own numbers: a little taller at
// the front, a black flare along every fender's edge rather than painted ones, a black steel bumper, black alloy wheels and a bright
// silver muffler (the shared utility exhaust, its can left bright). Pure numbers, no materials, so a test can check them.

export const URSA_DECK = {
  ...DECK,
  front: { z0: 0.3, zf: 0.885, top: 0.755, crown: 0.035, dip: 0.03, faceH: 0.3, lean: 0.07 }, // the face leans: out at the bottom, back at the top, over a taller, rounder front
  rear: { z0: -0.3, zf: -0.9, top: 0.78, crown: 0.03, dip: 0, faceH: 0.2 },
  half: 0.57,
  rTop: 0.09,
  cornerR: 0.15,
  tailR: 0.12,
  edgeR: 0.09,
  edgeDrop: 0.04,
  flareW: 0.045, // the black strip along the top of each fender's edge
  flareTaper: 1.7, // the strip dies away to nothing a third of the way down the face's corner, before the rolled edge steepens and it sinks into it
  blackWalls: true, // the inner wings and the decks' end walls are black plastic
  paintedSkirt: true, // and the wall below it is painted: only the strip and the arch's trim are black
};

/**
 * The face's own numbers: the leaning face is further forward at the height of the grille (0.545) and the lamps (0.6) than at its top, by
 * `lean` times how far down the face that height is.
 */
export const URSA_FACE = { z: URSA_DECK.front.zf + 0.045, grilleY: 0.545, lampX: 0.265, lampY: 0.595, lampZ: URSA_DECK.front.zf + 0.03 };

/** The lamp's lens radius and the surround's control points ([u, v] from the lens's middle, u outwards): the blue's almond, but slimmer, more angular and swept up to a sharper point. */
export const URSA_LAMP = { r: 0.038 };
export function ursaLampOutline(): [number, number][] {
  return [[-0.06, 0.004], [-0.046, -0.034], [-0.004, -0.05], [0.06, -0.046], [0.13, -0.026], [0.19, 0.012], [0.215, 0.044], [0.16, 0.048], [0.08, 0.058], [0.0, 0.056], [-0.045, 0.034]];
}

/** The racks as the model has them: { z0, z1, y, slats, raised } (the front one's y and the rear one's are the fixed rackAnchor and mug heights). */
export const URSA_RACKS = {
  front: { z0: 0.46, z1: 0.99, y: 0.84, slats: 6, raised: 0.05 },
  rear: { z0: -0.78, z1: -1.04, y: 0.93, slats: 4, raised: 0.06 },
};

/** The front bumper: a steel cross bar, uprights from the rack's front rail down to it, and wings back to the fenders. */
export const URSA_BUMPER = {
  y: 0.5, // the cross bar's height
  z: 1.03, // and how far forward it stands
  upright: 0.17, // the uprights' x, under the rack's two black mounting blocks
  endX: 0.4, // where the cross bar ends, in the black end blocks
  rackTop: 0.835, // the rack's front rail, where the uprights begin
  rackZ: 0.985,
};

type Point3 = [number, number, number];
interface BumperSide { upper: Point3; knee: Point3; lower: Point3; end: Point3; wing: Point3 }

/** The bumper's points for each side: where an upright starts, bends and meets the bar, and where the wing goes back to the fender. */
export function bumperPoints(B: typeof URSA_BUMPER = URSA_BUMPER): { left: BumperSide; right: BumperSide } {
  const side = (s: number): BumperSide => ({
    upper: [s * B.upright, B.rackTop, B.rackZ],
    knee: [s * B.upright, B.y + 0.12, B.z - 0.005],
    lower: [s * B.upright, B.y, B.z],
    end: [s * B.endX, B.y, B.z - 0.04],
    wing: [s * (B.endX + 0.06), B.y + 0.02, B.z - 0.16],
  });
  return { left: side(1), right: side(-1) };
}
