// After a Peugeot 309 GLD three-door.
// Your car's numbers (#229, was TODO 338): a 1987-style three-door, the Vauclair 39D. Its outside is measured off photos of nine of the real ones (their
// links are on #2319): the cameras worked out from points marked in several of them, with the published wheelbase (2.469 m) as the rule, and every line
// put on one skin. Where the early and the late cars differ, the nose and the tail are the early one's, as an E plate's are. Every point is in the
// model's own frame (ground at y 0 under the wheels at rest, +z forward, +x the driver's left; the driver sits on the right, at -x). Pure numbers, no
// materials, so a test can check them. Longer and lower than the Finch, with a bustle: the glass stops at a short deck above the tail.

import type { SkinNumbers } from './carSkin.ts';
import type { FrontSeat, Pad } from './detail/carSeats.ts';
import type { CardShape } from './detail/doorCards.ts';
import type { HoodRing } from './detail/moulded.ts';

export const VAUCLAIR_R = 0.28; // 165/70 R13 tyres
export const VAUCLAIR_TYRE_W = 0.165;
// The body sits this much higher on its wheels than the arches' first cut: 5 cm first (Jamie: it looked low, like a sports model),
// then 6 cm more (#612), as on its springs it settles 9.6 cm below where the model is drawn and the sills were 15 cm off the road.
export const VAUCLAIR_RIDE_LIFT = 0.11;
// The wheel arches: cut 6 cm lower in the body than at first, so they stay where they were round the tyres as the body rose (#612).
export const VAUCLAIR_ARCH = { y: VAUCLAIR_R + 0.03 - 0.06, r: VAUCLAIR_R + 0.07 };
export const VAUCLAIR_CLEARANCE = 0.15; // the lowest point of the body above the road at rest, mudflaps included (tests/carClearance.test.js)

/** The side profile, the glasshouse and the seats (CARS.vauclair in carModel.js is this). `upper` is the top of the body's side from the nose back. */
export const VAUCLAIR_BODY = {
  R: VAUCLAIR_R,
  lift: VAUCLAIR_RIDE_LIFT,
  arch: VAUCLAIR_ARCH,
  clearance: VAUCLAIR_CLEARANCE,
  wheelbase: 2.47,
  track: 1.38,
  width: 1.57,
  nose: 1.99,
  tail: -2.075,
  sill: 0.2,
  // The top of the body's side: the bonnet's edge, the waist, then the bustle's deck out to the tail.
  upper: [[1.9, 0.7], [1.785, 0.74], [1.2, 0.87], [0.79, 0.918], [0.6, 0.93], [-1.53, 0.98], [-1.98, 0.95], [-2.04, 0.8], [-2.07, 0.6]],
  screenBase: [0.8, 0.89],
  screenTop: [0.2, 1.33], // the glass itself is the skin's
  screenAt: 0.571, // as the built glass is (a test holds it to that)
  roofRear: [-1.13, 1.36], // the hatch's hinge
  hatchBottom: [-1.86, 1.0], // the foot of its glass
  tumble: 0.33, // how far the glasshouse leans in, metres a metre up
  bPillar: -0.5,
  wheelOut: 0.3, // the steering wheel along its column from the dash face
  columnY: 0.68, // and how high the column comes out of the face
  rim: 0.19, // the wheel's rim radius (a big two-spoke wheel), and its boss's half height, for the sight line through it (carDashThroughWheel)
  boss: 0.03,
  seats: { driver: { x: -0.37, y: 0.46, z: -0.34 }, left: { x: 0.37, y: 0.46, z: -0.34 } },
  rear: { rearLeft: { x: 0.34, y: 0.48, z: -1.08, door: 'left' }, rearRight: { x: -0.34, y: 0.48, z: -1.08, door: 'driver' } },
  plate: 'E412 KTV', // an E, 1987 to 1988
};

/** The doors: hinged near their front edge, `x` out from the middle, `rear` the back edge, `bottom` the lower edge above the sill. */
export const VAUCLAIR_DOOR = { hinge: 0.75, x: 0.715, rear: -0.47, bottom: 0.335, open: 1.1 };

/** The hatch: hinged along the roof's rear edge, `foot` the height of its lower edge over the tail lamps (the early car's high boot lip), `open` how far it swings (radians, up and back). */
export const VAUCLAIR_HATCH = { foot: 0.787, open: 1.25 };

/** The cargo floor behind the rear seat. */
export const VAUCLAIR_BOOT = { floor: 0.52, front: -1.53 }; // full width only behind the rear tyres (their back edge is at z -1.515)

/** The parcel shelf: its height, front and back edges (z) and half width. Under the glass and the deck, behind the back seat's top, inside the belts. */
export const VAUCLAIR_SHELF = { y: 0.9, front: -1.39, back: -1.8, half: 0.588 };

/** The outside, as one smooth skin (carSkin.ts says what each line is). */
export const VAUCLAIR_SKIN: SkinNumbers = {
  soft: 0.004,
  plan: [[-1.95, 0.773], [-1.7, 0.791], [-1.4, 0.814], [-1, 0.802], [-0.4, 0.818], [0.3, 0.8], [0.8, 0.799], [1.2, 0.789], [1.5, 0.771], [1.8, 0.723]],
  side: [[0.2, 0.072], [0.31, 0.047], [0.4, 0.028], [0.5, 0.002], [0.6, 0], [0.68, 0.009], [0.76, 0.022], [0.84, 0.04], [0.9, 0.06], [1.05, 0.124], [1.2, 0.173], [1.3, 0.206], [1.38, 0.164]],
  crease: { y: 0.7, step: 0, over: 0.02, from: -1.7, to: 1.7, fade: 0.2 }, // it has none
  arches: [{ z: 1.2345, y: 0.3, r: 0.375, lip: 0.011, fade: 0.09 }, { z: -1.2345, y: 0.3, r: 0.375, lip: 0.0082, fade: 0.09 }],
  top: [[-2, 0.977], [-1.93, 0.98], [-1.86, 1.021], [-1.75, 1.088], [-1.62, 1.153], [-1.5, 1.203], [-1.35, 1.271], [-1.2, 1.337], [-1.08, 1.381], [-0.8, 1.399], [-0.4, 1.388], [0, 1.376], [0.2, 1.36], [0.32, 1.314], [0.5, 1.206], [0.7, 1.068], [0.82, 0.978], [1, 0.931], [1.25, 0.882], [1.5, 0.844], [1.75, 0.801], [1.88, 0.766]],
  crown: [[-1.9, 0.012], [-1.6, 0.015], [-1.35, 0.035], [-1.1, 0.038], [-0.5, 0.011], [0.2, 0.018], [0.8, 0.03], [1.2, 0.016], [1.8, 0.01]],
  sweep: [[-1.9, -0.055], [-1.6, -0.167], [-1.3, -0.039], [-1.1, 0.064], [-0.5, 0.071], [0.2, 0.056], [0.75, 0.087], [1.1, 0.032], [1.8, 0.052]],
  nose: [[0.2, 1.875], [0.3, 1.944], [0.42, 1.979], [0.52, 1.988], [0.56, 1.967], [0.62, 1.948], [0.7, 1.907], [0.76, 1.907]],
  tail: [[0.3, -1.963], [0.42, -2.035], [0.52, -2.064], [0.6, -2.071], [0.64, -2.045], [0.75, -2.063], [0.84, -2.065], [0.93, -2.057]],
  edge: [[-1.9, 0.059], [-1.6, 0.109], [-1.2, 0.091], [-0.5, 0.104], [0.2, 0.078], [0.7, 0.064], [1, 0.076], [1.4, 0.086], [1.8, 0.067]],
  noseBow: 0.105, tailBow: 0.063, noseEdge: 0.081, tailEdge: 0.04, lipNose: 0.034, lipTail: 0.015,
};

/**
 * Where the skin is cut, on the left side: each line's points as they are seen from the side (z, y), the front or the rear (x, y) or above (x, z), or
 * in full (x, y, z) where no one view shows them all. vauclairPanels.ts makes the panels between them.
 */
export const VAUCLAIR_LINES = {
  doorFront: [[0.753, 0.328], [0.765, 0.436], [0.766, 0.526], [0.76, 0.632], [0.741, 0.77], [0.707, 0.871], [0.649, 0.925]],
  doorTop: [[0.649, 0.925], [0.546, 1.013], [0.441, 1.1], [0.283, 1.236], [0.188, 1.303], [0.111, 1.333], [-0.05, 1.345], [-0.264, 1.35], [-0.486, 1.35]],
  doorRear: [[-0.486, 1.35], [-0.486, 1.27], [-0.483, 1.12], [-0.469, 0.993], [-0.465, 0.9], [-0.473, 0.81], [-0.473, 0.7], [-0.467, 0.6], [-0.46, 0.51], [-0.442, 0.42], [-0.434, 0.348]],
  doorFoot: [[-0.434, 0.348], [0, 0.344], [0.4, 0.337], [0.753, 0.328]],
  doorGlass: [[-0.425, 0.913], [-0.448, 1.09], [-0.466, 1.29], [-0.463, 1.322], [-0.2, 1.322], [-0.05, 1.317], [0.063, 1.305], [0.15, 1.27], [0.32, 1.14], [0.41, 1.055], [0.5, 0.97], [0.565, 0.902], [0.35, 0.904], [0, 0.907]],
  mirrorSail: [[0.628, 0.914], [0.56, 0.976], [0.474, 1.046], [0.43, 0.96], [0.415, 0.897], [0.61, 0.895]], // the black plastic the mirror stands on, over the front corner of the window
  quarterGlass: [[-0.532, 0.908], [-0.54, 1.12], [-0.556, 1.318], [-0.71, 1.326], [-0.87, 1.318], [-0.95, 1.28], [-1.043, 1.197], [-1.138, 1.086], [-1.215, 0.985], [-1.22, 0.942], [-1.17, 0.926], [-0.876, 0.917]],
  sillFoot: [[-0.855, 0.29], [-0.436, 0.285], [0.2, 0.275], [0.75, 0.266], [0.848, 0.265]],
  strip: [[0.872, 0.547], [0.764, 0.548], [0.4, 0.552], [-0.05, 0.557], [-0.461, 0.566], [-0.948, 0.576]],
  archFront: [[1.495, 0.538], [1.465, 0.6], [1.39, 0.655], [1.3, 0.679], [1.2, 0.676], [1.08, 0.64], [0.98, 0.565], [0.91, 0.46], [0.87, 0.36], [0.848, 0.265]], // from the bumper back over the wheel
  archRear: [[-0.855, 0.29], [-0.9, 0.4], [-0.965, 0.5], [-1.04, 0.565], [-1.11, 0.603], [-1.2, 0.622], [-1.29, 0.621], [-1.37, 0.601], [-1.44, 0.572], [-1.47, 0.558]],
  bumperFrontSide: [[1.495, 0.538], [1.515, 0.45], [1.545, 0.35], [1.58, 0.262]],
  bumperRearSide: [[-1.47, 0.558], [-1.505, 0.47], [-1.56, 0.39], [-1.65, 0.31]],
  // The screen's outer edge, from the middle of its top to the corner and down the pillar; the bonnet's rear edge out to the middle; the foot of its glass.
  screenTop: [[0, 1.353, 0.232], [0.26, 1.348, 0.226], [0.42, 1.342, 0.211], [0.506, 1.335, 0.2], [0.538, 1.325, 0.208]],
  screenSide: [[0.538, 1.325, 0.208], [0.556, 1.297, 0.25], [0.574, 1.26, 0.297], [0.621, 1.146, 0.444], [0.658, 1.036, 0.573], [0.679, 0.96, 0.664], [0.683, 0.93, 0.722]],
  bonnetRear: [[0.676, 0.92, 0.762], [0.652, 0.92, 0.808], [0.515, 0.927, 0.9], [0.32, 0.926, 0.974], [0, 0.927, 1.022]],
  screenFoot: [[0.668, 0.94, 0.712], [0.642, 0.938, 0.762], [0.47, 0.94, 0.876], [0.25, 0.944, 0.948], [0, 0.945, 0.978]],
  gutter: [[0.538, 0.208], [0.563, 0.12], [0.579, -0.058], [0.588, -0.48], [0.581, -0.83], [0.57, -1.05], [0.558, -1.135]], // from above: the drip rail down each side of the roof
  bonnetSide: [[0.63, 1.787], [0.636, 1.73], [0.648, 1.65], [0.658, 1.55], [0.665, 1.38], [0.668, 1.18], [0.671, 0.98], [0.676, 0.762]], // from above
  bonnetFront: [[0, 0.7295], [0.2, 0.7295], [0.392, 0.7275], [0.41, 0.7285], [0.55, 0.7325], [0.63, 0.7345]], // over the grille and the lamps
  grilleSide: [[0.392, 0.7275], [0.38, 0.66], [0.366, 0.591]],
  lampInner: [[0.402, 0.7285], [0.388, 0.66], [0.374, 0.589]],
  lampFoot: [[0, 0.592], [0.366, 0.59], [0.5, 0.589], [0.633, 0.5915]], // under the grille and the lamps
  indicator: [[0.633, 0.7345, 1.786], [0.692, 0.7345, 1.735], [0.704, 0.727, 1.723], [0.713, 0.7, 1.722], [0.726, 0.603, 1.742], [0.72, 0.5915, 1.756], [0.633, 0.5915, 1.84]], // round the corner, from its top inner corner
  apronJoin: [[0.633, 0.5915], [0.633, 0.542]], // where the wing meets the panel under the lamps
  bumperFront: [[0, 0.549, 1.972], [0.25, 0.549, 1.956], [0.485, 0.545, 1.904], [0.66, 0.542, 1.842], [0.735, 0.54, 1.69], [0.781, 0.538, 1.495]], // its top edge
  hatchTop: [[0, 1.372, -1.12], [0.21, 1.369, -1.12], [0.42, 1.36, -1.118], [0.52, 1.35, -1.122], [0.558, 1.333, -1.135]],
  hatchSide: [[0.558, 1.333, -1.135], [0.591, 1.265, -1.196], [0.631, 1.181, -1.295], [0.66, 1.102, -1.386], [0.686, 1.03, -1.475], [0.699, 0.985, -1.535], [0.692, 0.971, -1.592], [0.667, 0.975, -1.66]], // beside its glass
  deckSide: [[0.667, 0.975, -1.66], [0.64, 0.973, -1.74], [0.628, 0.971, -1.83], [0.633, 0.966, -1.93], [0.65, 0.952, -1.982], [0.65, 0.9, -1.988], [0.652, 0.804, -1.992]], // and on over the deck and down the tail
  glassFoot: [[0, 0.984, -1.918], [0.3, 0.981, -1.9], [0.45, 0.98, -1.868], [0.583, 0.978, -1.8], [0.64, 0.977, -1.725], [0.667, 0.975, -1.66]], // the back edge of the black round its glass
  hatchGlass: [[0, 1.328, -1.222], [0.3, 1.33, -1.2], [0.5, 1.326, -1.183], [0.536, 1.312, -1.19], [0.556, 1.285, -1.212], [0.588, 1.225, -1.28], [0.642, 1.1, -1.43], [0.662, 1.045, -1.505], [0.664, 1.018, -1.56], [0.642, 1.009, -1.635], [0.57, 1.01, -1.72], [0.42, 1.014, -1.81], [0.25, 1.016, -1.848], [0, 1.017, -1.865]],
  hatchFoot: [[0.652, 0.804], [0.345, 0.804], [0.331, 0.8], [0.323, 0.787], [0, 0.787]], // over the lamps, and the ribbed panel between them
  lampTop: [[0.652, 0.804, -1.992], [0.7, 0.802, -1.974], [0.735, 0.799, -1.942], [0.748, 0.79, -1.915]],
  lampOuter: [[0.748, 0.79, -1.915], [0.757, 0.755, -1.895], [0.764, 0.712, -1.883], [0.77, 0.67, -1.878], [0.773, 0.642, -1.88]],
  lampBottom: [[0.773, 0.642, -1.88], [0.762, 0.638, -1.92], [0.735, 0.638, -1.953], [0.6, 0.64, -1.985], [0.348, 0.641, -2.024]],
  lampRearInner: [[0.348, 0.641], [0.338, 0.72], [0.327, 0.787], [0.331, 0.8]],
  tailJoin: [[0.735, 0.638], [0.742, 0.582]], // where the side meets the panel under the lamps
  bumperRear: [[0, 0.585, -2.068], [0.4, 0.584, -2.04], [0.65, 0.583, -2.0], [0.742, 0.582, -1.966], [0.765, 0.575, -1.85], [0.785, 0.565, -1.6], [0.792, 0.558, -1.47]],
} as const;

/** What sits on the skin. */
export const VAUCLAIR_TRIM = {
  foot: { front: [[0.67, 0.262, 1.72], [0.545, 0.273, 1.84], [0.28, 0.31, 1.92], [0, 0.337, 1.957]], rear: [[0.739, 0.333, -1.83], [0.605, 0.335, -1.92], [0.2, 0.345, -1.99], [0, 0.347, -1.995]] }, // the bumpers' lower edges
  ridges: { front: { y: [0.447], x: 0.29, z: 1.54 }, rear: { y: [0.512, 0.478], x: 0.345, z: -1.56 } }, // the lines moulded along the bumpers, from beside the plate round to near the wheel
  recess: [[0.33, 0.532], [0.292, 0.382]], // the hollow in the back one for the plate: its top corner and its bottom one
  slots: { x: 0.335, y: [0.632, 0.6645, 0.697], high: 0.0135 }, // the dark slots across the grille, each `high`, out to `x`
  ribs: { from: 0.646, to: 0.783, n: 9 }, // the ribbed panel between the tail lamps
  bands: { amber: 0.745, clear: 0.708, corner: 0.705 }, // the tail lamps: amber down to here, then clear, then red; the clear stops this far out
  handle: { z: -0.335, y: 0.813, lock: [-0.42, 0.7] },
  filler: [[-1.235, 1.038], [-1.395, 1.038], [-1.47, 0.95], [-1.462, 0.939], [-1.305, 0.94], [-1.228, 1.02]], // the flap beside the glass, on the right
  repeater: { z: 0.8, y: 0.757 },
  hinge: 0.29, // the hatch's, either side of the middle
} as const;

type Line = readonly (readonly [number, number])[];

/** The seats' pads (detail/carSeats.ts): the front cushion and back, raised down each side round a middle of the checked cloth, and the back bench. */
const CUSHION: Pad = { w: 0.5, len: 0.49, corner: [0.03, 0.1], narrow: 0.012, roll: 0.036, soft: 0.06, tuck: 0.02, swell: 0.034, bow: 0.02, thick: [0.055, 0.085, 0.1], cloth: [[-0.145, 0.145]] };
const BACK: Pad = { w: 0.49, len: 0.585, corner: [0.03, 0.12], narrow: 0.06, roll: 0.034, soft: 0.06, tuck: 0.02, swell: 0.036, bow: 0.034, thick: [0.026, 0.1, 0.03], cloth: [[-0.135, 0.135]], footless: true };
const BENCH: Pad = { w: 1.05, len: 0.46, corner: [0.03, 0.09], roll: 0.034, soft: 0.06, tuck: 0.02, swell: 0.018, bow: 0.014, thick: [0.06, 0.08, 0.1], cloth: [[-0.42, -0.1], [0.1, 0.42]] };

/**
 * The dash's section at x, [forward, up] points with as many at each as the next: from the foot of the screen at `back`, over the top (let down by `dish`
 * for the tray in it), round its padded front and in to the seam under it, then down the glovebox or, in front of the driver, the panel over the knees.
 */
const GLOVEBOX: Line = [[0.478, 0.738], [0.466, 0.715], [0.468, 0.66], [0.482, 0.61], [0.505, 0.585], [0.545, 0.573], [0.62, 0.57], [0.7, 0.6]];
const KNEES: Line = [[0.49, 0.738], [0.496, 0.71], [0.505, 0.66], [0.52, 0.62], [0.545, 0.595], [0.58, 0.58], [0.63, 0.575], [0.7, 0.6]];
const dashAt = (x: number, back: number, low: Line, dish = 0): { x: number; section: Line } => {
  const fall = x > 0.16 ? 0.024 * ((x - 0.16) / 0.52) ** 2 : 0; // it slopes away towards the passenger's door
  const top: Line = [[back, 0.905], [back - 0.02, 0.918], [0.715, 0.924], [0.7, 0.924 - dish], [0.565, 0.918 - dish], [0.55, 0.918], [0.52, 0.912], [0.492, 0.893], [0.474, 0.862], [0.466, 0.82], [0.464, 0.785], [0.468, 0.762], [0.482, 0.748]];
  return { x, section: [...top.map(([z, y], i): [number, number] => [Math.min(z, back - i * 0.004), y > 0.8 ? y - fall : y]), ...low] };
};

/**
 * The inside, after the photos of two of the real ones. Its shapes are the real one's; its places are the game's: your eye, the seats, the wheel and the
 * dials were fixed before it and stay (tests/fixedPoints.json).
 */
export const VAUCLAIR_CABIN = {
  seat: { cushion: CUSHION, back: BACK, hinge: [-0.01, -0.012], lean: 0.24, below: 0.045, foot: -0.155 } satisfies FrontSeat,
  headrest: { gap: 0.022, w: 0.29, len: 0.145, corner: [0.05, 0.05], narrow: 0.015, roll: 0.04, soft: 0.05, tuck: 0.012, swell: 0, bow: 0.03, thick: [0.05, 0.07, 0.05], cloth: [[-0.01, 0.01]], cord: 0 } satisfies Pad & { gap: number }, // a fat pillow on two posts, this far over the back
  bench: { cushion: BENCH, back: { ...BENCH, len: 0.44, corner: [0.03, 0.08], roll: 0.03, thick: [0.08, 0.1, 0.05] } satisfies Pad, lean: 0.2 },
  dash: [
    dashAt(0.68, 0.7, GLOVEBOX), dashAt(0.6, 0.78, GLOVEBOX), dashAt(0.588, 0.79, GLOVEBOX), dashAt(0.578, 0.795, GLOVEBOX, 0.026), dashAt(0.4, 0.89, GLOVEBOX, 0.026), dashAt(0.21, 0.94, GLOVEBOX, 0.026), dashAt(0.2, 0.942, GLOVEBOX),
    dashAt(0, 0.965, GLOVEBOX), dashAt(-0.12, 0.955, GLOVEBOX), dashAt(-0.122, 0.955, KNEES), dashAt(-0.4, 0.89, KNEES), dashAt(-0.6, 0.78, KNEES), dashAt(-0.68, 0.7, KNEES),
  ],
  tray: { x: 0.39, half: 0.185, y: 0.896, z: 0.632 }, // the dish in its top, over the glovebox
  // The square-shouldered box standing out of the dash over the dials and the middle's vents: how far it runs each way, the arch of its top, its foot, and its
  // front, [forward, up] at the top and the foot. The dials look out through a hole in it.
  pod: { from: -0.605, to: 0.158, mid: 0.985, drop: 0.032, foot: 0.737, r: 0.042, face: [[0.4245, 0.98], [0.4125, 0.74]] satisfies Line, hole: { y: 0.845, w: 0.372, h: 0.146, r: 0.026 } },
  well: [{ top: [0.4225, 0.918], foot: [0.415, 0.772], w: 0.372, r: 0.026 }, { top: [0.478, 0.908], foot: [0.44, 0.781], w: 0.36, r: 0.022 }] satisfies HoodRing[], // in from the hole to the dials
  // The middle, on down from the box to the console.
  stack: { half: 0.15, section: [[0.6, 0.739], [0.44, 0.739], [0.428, 0.735], [0.424, 0.728], [0.429, 0.62], [0.436, 0.515], [0.446, 0.497], [0.47, 0.49], [0.6, 0.485]] satisfies Line, face: [[0.424, 0.728], [0.436, 0.515]] satisfies Line },
  door: { x: 0.688, from: -0.455, to: 0.655, foot: 0.35, top: 0.875, corner: 0.03, winder: { z: 0.27, y: 0.585, arm: [-0.07, 0.035] } } satisfies CardShape,
  insert: { from: -0.4, to: 0.45, foot: 0.545, top: 0.835 }, // the panel of the seats' cloth in it
  pocket: { from: 0.02, to: 0.62, foot: 0.365, top: 0.49, out: 0.08 },
  quarter: { x: 0.675, from: -1.36, to: -0.475, foot: 0.645, top: 0.905, corner: 0.012 } satisfies CardShape,
  quarterLow: { x: 0.675, from: -0.835, to: -0.475, foot: 0.27, top: 0.642, corner: 0.012 } satisfies CardShape, // ahead of the wheel arch, under that one
  arch: { x: 0.533, r: 0.414, z: -1.207, y: 0.26, back: -1.61 }, // the wheel arches' inner faces, beside the bench and in the boot
  console: [[0.5, 0.505], [0.447, 0.495], [0.41, 0.432], [0.36, 0.392], [0.27, 0.376], [0.05, 0.366], [-0.12, 0.364], [-0.155, 0.36]] satisfies Line, // along the tunnel: [forward, up]
};

/**
 * The dents and knocks it has picked up (Jamie: "some dents somewhere"): each on a side panel (`x` sign), at (z, y), its radius in metres and depth
 * 0 to 1. Drawn as a shallow bowl of paint shaded as if pushed in (vauclairOutside.ts), so they read without cutting the panel.
 */
export const VAUCLAIR_DENTS = [
  { side: -1, z: -0.92, y: 0.7, r: 0.08, depth: 0.6 }, // the driver's rear quarter, ahead of and above the arch: reversed into a gatepost
  { side: 1, z: 0.1, y: 0.56, r: 0.06, depth: 0.45 }, // the passenger's door: a car park's door ding
  { side: 1, z: -0.3, y: 0.66, r: 0.05, depth: 0.4 },
];
