// After a Vauxhall Corsa B.
// The Griffin's numbers (TODO 103): a 1993 Griffin B three-door, the Ashby Griffin (Jess's), after the photos in `.scratch/quads/griffin/` (a red, a
// blue, a purple, a green and a burgundy car from the front, side and rear, the dash and its cluster, the front and back seats). Every point is in
// the model's own frame (ground at y 0 under the wheels at rest, +z forward, +x the driver's left; the driver sits on the right, at -x), measured on
// the side photos with the wheelbase (2.443 m) as the rule. Pure numbers and a few pure functions, no materials, so a test can check them. The car used
// to be drawn at 1.15 times its size; this one is the real size.

import type { SkinNumbers } from './carSkin.ts';
import type { FrontSeat, Pad } from './detail/carSeats.ts';
import type { CardShape } from './detail/doorCards.ts';
import type { HoodRing } from './detail/moulded.ts';

export const GRIFFIN_R = 0.274; // 155/70 x 13 tyres
export const GRIFFIN_TYRE_W = 0.155;
// The body sits this much higher on its wheels than the arches' first cut: 5 cm first (Jamie: it looked low, like a sports model),
// then 4 cm more (#612), as on its springs it settles 9.6 cm below where the model is drawn and the sills were 15 cm off the road.
export const GRIFFIN_RIDE_LIFT = 0.09;
// The wheel arches: cut 4 cm lower in the body than at first, so they stay where they were round the tyres as the body rose (#612).
export const GRIFFIN_ARCH = { y: GRIFFIN_R + 0.03 - 0.04, r: GRIFFIN_R + 0.07 };
export const GRIFFIN_CLEARANCE = 0.13; // the lowest point of the body above the road at rest, mudflaps included (tests/carClearance.test.js)

/** The side profile, the glasshouse and the seats (CARS.griffin in carModel.js is this). `upper` is the top of the body's side from the nose back, a smooth curve through the points. */
export const GRIFFIN_BODY = {
  R: GRIFFIN_R,
  lift: GRIFFIN_RIDE_LIFT,
  arch: GRIFFIN_ARCH,
  clearance: GRIFFIN_CLEARANCE,
  wheelbase: 2.44,
  track: 1.39,
  width: 1.61,
  nose: 1.947,
  tail: -1.782,
  sill: 0.19,
  upper: [[1.88, 0.56], [1.86, 0.65], [1.78, 0.73], [1.55, 0.8], [0.8, 0.9], [-1.36, 1.0], [-1.5, 0.99], [-1.6, 0.93], [-1.68, 0.82]],
  round: true, // the upper line is a smooth curve through its points, not straight lines: the Griffin B is all curves
  screenBase: [0.8, 0.9],
  screenTop: [0.17, 1.335], // the glass itself is the skin's
  screenAt: 0.483, // as the built glass is (a test holds it to that)
  roofRear: [-1.14, 1.365], // the hatch's hinge
  hatchBottom: [-1.59, 0.958], // the foot of its glass
  tumble: 0.36,
  bPillar: -0.62,
  wheelOut: 0.32, // the steering wheel along its column from the dash face
  columnY: 0.71, // and how high the column comes out of the face (the dials show through the top of Jess's small wheel, above its boss: a test measures it)
  seats: { driver: { x: -0.37, y: 0.5, z: -0.34 }, left: { x: 0.37, y: 0.5, z: -0.34 } },
  rear: { rearLeft: { x: 0.34, y: 0.52, z: -1.14, door: 'left' }, rearRight: { x: -0.34, y: 0.52, z: -1.14, door: 'driver' } },
  plate: 'L238 FKR', // an L, 1993 to 1994
};

/** The doors: hinged near their front edge, `x` out from the middle, `rear` the back edge, `bottom` the lower edge above the sill. */
export const GRIFFIN_DOOR = { hinge: 0.775, x: 0.715, rear: -0.41, bottom: 0.315, open: 1.1 };

/** The hatch: hinged along the roof's rear edge, `foot` the height of its lower edge (above the bumper), `open` how far it swings (radians, up and back). */
export const GRIFFIN_HATCH = { foot: 0.636, open: 1.3 };

/** The cargo floor behind the rear seat. */
export const GRIFFIN_BOOT = { floor: 0.52, front: -1.42 };


/** The outside, as one smooth skin (carSkin.ts says what each line is). */
export const GRIFFIN_SKIN: SkinNumbers = {
  soft: 0.014, // over the tail lamps, where the side, the roof's line and the hatch meet
  plan: [[-1.7, 0.752], [-1.4, 0.8], [-1, 0.795], [-0.4, 0.803], [0.3, 0.814], [0.8, 0.799], [1.2, 0.802], [1.5, 0.794], [1.8, 0.734]],
  side: [[0.2, 0.15], [0.31, 0.093], [0.45, 0.054], [0.6, 0.036], [0.7, 0.038], [0.77, 0.056], [0.84, 0.071], [0.92, 0.102], [1.05, 0.144], [1.2, 0.191], [1.32, 0.227], [1.4, 0.227]],
  crease: { y: 0.7, step: 0, over: 0.02, from: -1.7, to: 1.7, fade: 0.2 }, // it has none: the sides swell from the sill to the waist in one curve
  arches: [],
  top: [[-1.74, 0.832], [-1.66, 0.904], [-1.45, 1.119], [-1.25, 1.303], [-1.12, 1.386], [-0.8, 1.404], [-0.4, 1.421], [0, 1.377], [0.2, 1.326], [0.45, 1.206], [0.7, 1.045], [0.95, 0.928], [1.2, 0.888], [1.5, 0.819], [1.7, 0.756], [1.85, 0.6]],
  crown: [[-1.7, 0.011], [-1.2, 0.027], [-0.5, 0.034], [0.2, 0.015], [0.8, 0.01], [1.2, 0.024], [1.7, 0.029]],
  sweep: [[-1.7, 0], [-1.2, 0.005], [-0.5, 0.001], [0.2, 0.019], [0.8, 0.065], [1.2, 0.003], [1.7, -0.033]],
  nose: [[0.2, 1.861], [0.3, 1.905], [0.42, 1.941], [0.55, 1.941], [0.65, 1.914], [0.75, 1.821]],
  tail: [[0.3, -1.703], [0.42, -1.761], [0.55, -1.776], [0.65, -1.742], [0.8, -1.737], [0.92, -1.73], [1, -1.711]],
  edge: [[-1.7, 0.145], [-1.2, 0.132], [-0.3, 0.093], [0.2, 0.053], [0.6, 0.036], [0.95, 0.07], [1.25, 0.104], [1.5, 0.086], [1.75, 0.049]],
  noseBow: 0.109, tailBow: 0.128, noseEdge: 0.192, tailEdge: 0.115, lipNose: 0.029, lipTail: 0.022,
};

/**
 * Where the skin is cut, on the left side: each line's points as they are seen from the side (z, y), the front or the rear (x, y) or above (x, z), or
 * in full (x, y, z) where no one view shows them all. griffinPanels.ts makes the panels between them.
 */
export const GRIFFIN_LINES = {
  doorFront: [[0.746, 0.308], [0.766, 0.387], [0.787, 0.49], [0.801, 0.583], [0.806, 0.677], [0.799, 0.77], [0.783, 0.863]],
  doorTop: [[0.783, 0.863], [0.739, 0.917], [0.655, 0.981], [0.561, 1.039], [0.466, 1.109], [0.371, 1.173], [0.277, 1.224], [0.182, 1.268], [0.087, 1.301], [-0.007, 1.328], [-0.102, 1.347], [-0.196, 1.359], [-0.29, 1.361], [-0.34, 1.358], [-0.372, 1.35], [-0.393, 1.335]],
  doorRear: [[-0.393, 1.335], [-0.407, 1.293], [-0.408, 1.198], [-0.4, 1.066], [-0.396, 0.973], [-0.392, 0.914], [-0.402, 0.879], [-0.409, 0.804], [-0.412, 0.711], [-0.41, 0.646], [-0.407, 0.544], [-0.395, 0.451], [-0.378, 0.395], [-0.35, 0.354], [-0.312, 0.331], [-0.266, 0.322]],
  doorFoot: [[-0.266, 0.322], [0.107, 0.319], [0.48, 0.313], [0.746, 0.308]],
  doorGlass: [[-0.314, 0.912], [-0.344, 1.275], [-0.335, 1.324], [-0.195, 1.323], [-0.1, 1.309], [0.013, 1.285], [0.126, 1.248], [0.24, 1.199], [0.353, 1.145], [0.467, 1.084], [0.551, 1.026], [0.64, 0.957], [0.712, 0.889], [0.704, 0.876], [0.47, 0.884]],
  mirrorSail: [[0.756, 0.87], [0.727, 0.906], [0.64, 0.968], [0.587, 1.006], [0.545, 0.992], [0.51, 0.93], [0.5, 0.876]], // the black plastic the mirror stands on, over the front corner of the window
  quarterGlass: [[-0.437, 0.926], [-0.447, 1.274], [-0.464, 1.325], [-0.5, 1.341], [-0.63, 1.341], [-0.742, 1.33], [-0.854, 1.305], [-0.947, 1.269], [-1.038, 1.217], [-1.128, 1.138], [-1.199, 1.051], [-1.225, 1.012], [-1.227, 0.987], [-1.206, 0.972], [-1.027, 0.956], [-0.839, 0.945], [-0.651, 0.931]],
  sillFoot: [[-0.803, 0.252], [-0.453, 0.247], [0.108, 0.24], [0.742, 0.233], [0.812, 0.236]],
  moulding: [[0.762, 0.609], [0.475, 0.617], [0.103, 0.629], [-0.41, 0.646], [-0.649, 0.653]],
  // The black trim round each wheel, its outer edge and its inner one, from the sill over the wheel to the bumper; then the bumper's own edge on down.
  archFrontOut: [[0.812, 0.236], [0.823, 0.341], [0.849, 0.417], [0.885, 0.482], [0.939, 0.548], [1.013, 0.605], [1.104, 0.648], [1.197, 0.666], [1.289, 0.664], [1.382, 0.638], [1.466, 0.598]],
  archFrontIn: [[0.85, 0.236], [0.878, 0.398], [0.922, 0.483], [0.995, 0.559], [1.087, 0.603], [1.197, 0.627], [1.29, 0.619], [1.383, 0.584], [1.449, 0.548]],
  bumperFrontSide: [[1.449, 0.548], [1.506, 0.484], [1.546, 0.373], [1.567, 0.203]],
  archRearOut: [[-0.803, 0.252], [-0.817, 0.35], [-0.844, 0.443], [-0.892, 0.526], [-0.958, 0.59], [-1.033, 0.63], [-1.145, 0.657], [-1.294, 0.668], [-1.425, 0.667], [-1.5, 0.668]],
  archRearIn: [[-0.836, 0.252], [-0.863, 0.349], [-0.91, 0.442], [-0.975, 0.515], [-1.05, 0.57], [-1.144, 0.605], [-1.256, 0.615], [-1.349, 0.607], [-1.423, 0.582], [-1.47, 0.549]],
  bumperRearSide: [[-1.47, 0.549], [-1.505, 0.45], [-1.525, 0.33]],
  // The screen's outer edge, from the middle of its top to the corner, down the pillar, and the bonnet's rear edge across to the middle; and the foot of its glass.
  screenTop: [[0, 1.345, 0.139], [0.25, 1.34, 0.143], [0.4, 1.333, 0.151], [0.5, 1.321, 0.168]],
  screenSide: [[0.5, 1.321, 0.168], [0.521, 1.317, 0.178], [0.549, 1.294, 0.232], [0.575, 1.237, 0.34], [0.6, 1.159, 0.466], [0.626, 1.062, 0.593], [0.64, 0.967, 0.75], [0.6435, 0.931, 0.832]],
  bonnetRear: [[0.638, 0.915, 0.89], [0.614, 0.912, 0.911], [0.36, 0.906, 1.024], [0, 0.905, 1.094]],
  screenFoot: [[0.6435, 0.931, 0.832], [0.612, 0.951, 0.794], [0.357, 0.945, 0.868], [0, 0.952, 0.88]],
  gutter: [[0.5, 0.168], [0.493, -0.25], [0.485, -0.7], [0.466, -1.13]], // from above: the black strip down each side of the roof
  bonnetSide: [[0.6, 1.735], [0.608, 1.667], [0.62, 1.513], [0.632, 1.299], [0.638, 1.1], [0.641, 0.98], [0.638, 0.89]], // from above
  bonnetFront: [[0, 0.616], [0.242, 0.612], [0.296, 0.609], [0.312, 0.601], [0.32, 0.588], [0.384, 0.588], [0.385, 0.599], [0.401, 0.623], [0.441, 0.66], [0.496, 0.6885], [0.5505, 0.701], [0.6, 0.6996]], // over the grille and the lamp
  lampSide: [[0.6, 0.6996], [0.639, 0.678], [0.6645, 0.6435], [0.6745, 0.595]],
  lampFoot: [[0.384, 0.588], [0.388, 0.574], [0.4015, 0.5605], [0.4335, 0.554], [0.5375, 0.5525], [0.6285, 0.557], [0.66, 0.572], [0.6745, 0.595]],
  grilleFoot: [[0, 0.525], [0.202, 0.532], [0.28, 0.543], [0.31, 0.565], [0.32, 0.588]],
  hatchTop: [[0, 1.377, -1.148], [0.21, 1.37, -1.152], [0.385, 1.362, -1.15], [0.466, 1.363, -1.13]],
  hatchSide: [[0.466, 1.363, -1.13], [0.52, 1.326, -1.146], [0.553, 1.25, -1.218], [0.596, 1.154, -1.313], [0.627, 1.062, -1.403], [0.643, 0.979, -1.479], [0.653, 0.908, -1.538]],
  hatchGlass: [[0, 1.343, -1.2], [0.209, 1.336, -1.205], [0.384, 1.323, -1.213], [0.443, 1.309, -1.227], [0.486, 1.278, -1.252], [0.522, 1.209, -1.323], [0.552, 1.131, -1.401], [0.57, 1.064, -1.466], [0.574, 1.02, -1.502], [0.559, 0.993, -1.527], [0.516, 0.968, -1.555], [0.452, 0.958, -1.573], [0, 0.957, -1.603]],
  tailInner: [[0.653, 0.908, -1.538], [0.616, 0.907, -1.579], [0.583, 0.885, -1.609], [0.561, 0.838, -1.624], [0.551, 0.764, -1.63], [0.533, 0.637, -1.644]], // the tail lamp's edges, from its top down either side
  tailOuter: [[0.653, 0.908, -1.538], [0.688, 0.888, -1.493], [0.716, 0.84, -1.471], [0.73, 0.787, -1.462], [0.731, 0.701, -1.497], [0.722, 0.639, -1.516]],
} as const;

/** What sits on the skin, and the grooves pressed into the bumpers (a height, how far out they run, and how high). */
export const GRIFFIN_TRIM = {
  grooves: { front: { y: 0.505, z: 1.573 }, frontLow: { y: 0.29, z: 1.52, slot: { x: 0.323, top: 0.341 } }, rear: { y: 0.575, z: -1.57 }, rearLow: { y: 0.36, z: -1.63 }, high: 0.008 },
  foot: { front: [[0.588, 0.16, 1.62], [0.3, 0.162, 1.82], [0, 0.166, 1.846]], rear: [[0.6, 0.33, -1.6], [0.3, 0.333, -1.69], [0, 0.335, -1.72]] },
  tailLamp: { smoke: [0.675, 0.759], reverse: [0.594, 0.731, 0.032] }, // the smoked band across it, and the clear lens in that: x, y and radius
  // The trim round the wheels and the bumpers' corners stand out from the paint, by this much at their widest: the trim's over the wheel and where it meets the
  // bumper, then the bumper's, how far along it that fades out, and [height, share] up its end.
  flare: {
    front: { trim: [0.038, 0.035], out: 0.03, over: 0.17, up: [[0.2, 0.1], [0.3, 0.25], [0.44, 0.6], [0.53, 1], [0.56, 1], [0.585, 0.8], [0.6, 0.3]] },
    rear: { trim: [0.031, 0.024], out: 0.018, over: 0.15, up: [[0.33, 0.2], [0.45, 0.6], [0.54, 1], [0.6, 1], [0.645, 0.8], [0.668, 0.3]] },
  },
  indicator: 0.622, // the outer part of the headlamp, from this far out
  filler: { z: -1.339, y: 0.87, r: 0.068 },
  recess: [[0.297, 0.655], [0.297, 0.784], [0.286, 0.812], [0.249, 0.823]], // the hatch pressed in round the plate
} as const;

type Line = readonly (readonly [number, number])[];

/** The seats' pads (detail/carSeats.ts): the front ones it left the factory with, Jess's buckets, and the back bench. */
const CUSHION: Pad = { w: 0.5, len: 0.49, corner: [0.03, 0.12], narrow: 0.02, roll: 0.036, soft: 0.075, tuck: 0.02, swell: 0.012, bow: 0.022, thick: [0.055, 0.085, 0.1], cloth: [[-0.2, 0.2]] };
const BACK: Pad = { w: 0.49, len: 0.57, corner: [0.03, 0.12], narrow: 0.045, roll: 0.034, soft: 0.075, tuck: 0.02, swell: 0.014, bow: 0.034, thick: [0.026, 0.1, 0.03], cloth: [[-0.19, 0.19]] };
const BENCH: Pad = { w: 1.05, len: 0.46, corner: [0.03, 0.09], roll: 0.034, soft: 0.06, tuck: 0.02, swell: 0.012, bow: 0.014, thick: [0.06, 0.08, 0.1], cloth: [[-0.49, -0.02], [0.02, 0.49]] };
const FITTED = { hinge: [-0.01, -0.012], lean: 0.24, below: 0.045, foot: -0.197 } as const; // where the back hinges, and how it leans

/** The dash's sections ([forward, up] points from the foot of the screen, over the top, round the fat roll along its front and down to underneath), each with as many points as the next. */
const OVER: Line = [[0.85, 0.906], [0.79, 0.921], [0.7, 0.918], [0.62, 0.9], [0.565, 0.878]];
const ROLL: Line = [[0.527, 0.861], [0.5, 0.867], [0.47, 0.859], [0.447, 0.837], [0.438, 0.805], [0.446, 0.775], [0.464, 0.754]];
const GLOVEBOX: Line = [[0.456, 0.746], [0.45, 0.71], [0.45, 0.66], [0.457, 0.62], [0.476, 0.59], [0.51, 0.575], [0.6, 0.57], [0.7, 0.6]];
const KNEES: Line = [[0.478, 0.744], [0.486, 0.71], [0.496, 0.66], [0.51, 0.62], [0.532, 0.59], [0.565, 0.575], [0.62, 0.57], [0.7, 0.6]];

/**
 * The inside, after the photos of the same car. Its shapes are the real one's; its places are the game's: your eye, the seats, the wheel and the dials
 * were fixed before it and stay (tests/fixedPoints.json).
 */
export const GRIFFIN_CABIN = {
  seat: { ...FITTED, cushion: CUSHION, back: BACK } satisfies FrontSeat,
  bucket: {
    ...FITTED, cushion: { ...CUSHION, corner: [0.03, 0.07], soft: 0.05, swell: 0.045, cloth: [[-0.135, 0.135]] },
    back: { w: 0.5, len: 0.77, corner: [0.03, 0.11], narrow: 0.115, roll: 0.034, soft: 0.05, tuck: 0.02, swell: 0.048, bow: 0.036, thick: [0.026, 0.1, 0.03], cloth: [[-0.13, 0.13]] },
  } satisfies FrontSeat,
  bench: { cushion: BENCH, back: { ...BENCH, len: 0.44, corner: [0.03, 0.08], roll: 0.03, thick: [0.08, 0.1, 0.05] } satisfies Pad, lean: 0.2 },
  dash: [
    { x: 0.68, section: [...OVER, ...ROLL, ...GLOVEBOX] }, { x: -0.12, section: [...OVER, ...ROLL, ...GLOVEBOX] },
    { x: -0.122, section: [...OVER, ...ROLL, ...KNEES] }, { x: -0.68, section: [...OVER, ...ROLL, ...KNEES] },
  ],
  roll: { z: 0.5, y: 0.805, r: 0.062, collars: [0.528, 0.158] },
  // The middle, standing out of it from over the vents to under the radio: `face` is its front, [forward, up] at its top and its foot.
  stack: { half: 0.145, section: [[0.58, 0.872], [0.5, 0.878], [0.446, 0.874], [0.424, 0.862], [0.414, 0.842], [0.413, 0.76], [0.419, 0.66], [0.426, 0.55], [0.431, 0.515], [0.446, 0.5], [0.6, 0.49]] satisfies Line, face: [[0.413, 0.76], [0.426, 0.55]] },
  clock: [
    { top: [0.7, 0.914], foot: [0.69, 0.895], w: 0.19, r: 0.006 }, { top: [0.6, 0.938], foot: [0.57, 0.872], w: 0.25, r: 0.024 }, { top: [0.513, 0.936], foot: [0.522, 0.868], w: 0.264, r: 0.028 },
    { top: [0.507, 0.928], foot: [0.516, 0.876], w: 0.248, r: 0.022 }, { top: [0.545, 0.92], foot: [0.545, 0.882], w: 0.224, r: 0.014 },
  ] satisfies HoodRing[],
  // The hood round the dials: a tall arch out of the dash, over its rolled lip and back in to them.
  hood: [
    { top: [0.76, 0.925], foot: [0.5, 0.75], w: 0.5, r: 0.07 }, { top: [0.6, 0.985], foot: [0.456, 0.735], w: 0.476, r: 0.12 }, { top: [0.43, 0.992], foot: [0.424, 0.733], w: 0.456, r: 0.125 },
    { top: [0.412, 0.982], foot: [0.416, 0.742], w: 0.438, r: 0.118 }, { top: [0.415, 0.968], foot: [0.42, 0.755], w: 0.41, r: 0.106 }, { top: [0.475, 0.952], foot: [0.45, 0.768], w: 0.38, r: 0.09 },
  ] satisfies HoodRing[],
  door: { x: 0.688, from: -0.395, to: 0.66, foot: 0.314, top: 0.858, corner: 0.05, ribs: [0.62, 0.63], winder: { z: 0.33, y: 0.665, arm: [-0.07, 0.04] } } satisfies CardShape,
  kick: { from: -0.385, to: 0.65, foot: 0.32, top: 0.505, grille: [0.36, 0.62] }, // the moulded plastic along its foot, and the slats over the speaker
  pull: { z: 0.14, y: 0.795, foot: [-0.045, 0.655] }, // the black catch and the handle that hooks down from it
  quarter: { x: 0.675, from: -1.36, to: -0.415, foot: 0.634, top: 0.915, corner: 0.012, ribs: [0.72, 0.73] } satisfies CardShape,
  quarterLow: { x: 0.675, from: -0.835, to: -0.415, foot: 0.27, top: 0.631, corner: 0.012 } satisfies CardShape, // ahead of the wheel arch, under that one
  arch: { x: 0.535, r: 0.386, z: -1.215, y: 0.25, back: -1.54 }, // the wheel arches' inner faces, beside the bench and in the boot
  console: [[0.44, 0.4], [0.33, 0.386], [0.25, 0.372], [0.05, 0.362], [-0.12, 0.354], [-0.19, 0.335]] satisfies Line, // along the tunnel: [forward, up]
};
