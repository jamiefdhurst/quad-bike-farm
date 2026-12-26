// After a Ford Fiesta Mk1.
// The Finch's numbers (TODO 102): a 1979-style three-door hatchback, the Thorne Finch (Amy's). Its outside (#2311) was measured off photos of one car:
// one square on from the side, one from the front and one from behind, and two from above its corners. Forty-three points seen in two or more of them
// (hubs, lamp corners, the ends of the shut lines) gave where each camera stood and where each point is, with the published wheelbase (2.286 m) as
// the rule, and FINCH_SKIN was fitted to those points and to the car's outline in all five. These numbers are the source now: the photos aren't in
// the repo (their links are in docs/decisions/vehicles.md). Every point is in the model's own frame (the ground at y 0 under the wheels at rest, +z
// forward, +x the driver's left; the driver sits on the right, at -x). Pure numbers and no materials, so a test can check them.

import type { Pad, FrontSeat } from './detail/carSeats.ts';
import type { CardShape } from './detail/doorCards.ts';
import type { HoodRing } from './detail/moulded.ts';
import type { SkinNumbers } from './carSkin.ts';

export const FINCH_R = 0.27; // 145 x 12 tyres
export const FINCH_TYRE_W = 0.145;
// The body sits this much higher on its wheels than the arches' first cut: 5 cm first (Jamie: it looked low, like a sports model),
// then 4 cm more (#612), as on its springs it settles 9.6 cm below where the model is drawn and the sills were 15 cm off the road.
export const FINCH_RIDE_LIFT = 0.09;
/** The wheel arches, their centres (z, y) and radius as measured: the front one's a little behind its wheel. */
export const FINCH_ARCH = { y: 0.262, r: 0.335, front: 1.105, rear: -1.135 };
export const FINCH_CLEARANCE = 0.13; // the lowest point of the body above the road at rest, mudflaps included (tests/carClearance.test.js)

/** The outside, as one smooth skin (carSkin.ts says what each line is). */
export const FINCH_SKIN: SkinNumbers = {
  plan: [[-1.75, 0.729], [-1.45, 0.764], [-1, 0.771], [-0.4, 0.773], [0.3, 0.774], [0.9, 0.768], [1.3, 0.756], [1.7, 0.716]],
  side: [[0.2, 0.115], [0.3, 0.09], [0.45, 0.043], [0.62, 0.01], [0.75, 0.021], [0.9, 0.084], [1.05, 0.138], [1.2, 0.192], [1.34, 0.247]],
  crease: { y: 0.7, step: 0.005, over: 0.014, from: -1.8, to: 1.7, fade: 0.25 },
  arches: [{ z: 1.105, y: 0.262, r: 0.335, lip: 0.014, fade: 0.06 }, { z: -1.135, y: 0.262, r: 0.335, lip: 0.014, fade: 0.06 }],
  top: [
    [-1.79, 0.821], [-1.7, 0.901], [-1.45, 1.097], [-1.217, 1.269], [-1.1, 1.334], [-0.8, 1.353], [-0.3, 1.358], [0.05, 1.337],
    [0.216, 1.305], [0.48, 1.118], [0.75, 0.931], [0.86, 0.896], [1.2, 0.863], [1.5, 0.826], [1.68, 0.803],
  ],
  crown: [[-1.7, 0.024], [-1.2, 0.027], [-0.5, 0.026], [0.2, 0.012], [0.75, 0], [1.2, 0.001], [1.68, 0.001]],
  sweep: [[-1.7, 0.006], [-1.2, 0.01], [-0.5, 0.036], [0.2, 0.081], [0.75, 0.131], [1.2, 0.07], [1.68, 0.067]],
  nose: [[0.25, 1.607], [0.31, 1.616], [0.45, 1.667], [0.62, 1.716], [0.71, 1.735], [0.79, 1.719]],
  noseBow: 0.021,
  tail: [[0.25, -1.617], [0.38, -1.708], [0.5, -1.738], [0.65, -1.769], [0.8, -1.775], [0.86, -1.761]],
  tailBow: 0.008,
  edge: [[-1.7, 0.022], [-1.2, 0.028], [-0.3, 0.044], [0.2, 0.035], [0.7, 0.022], [1.2, 0.046], [1.7, 0.051]],
  noseEdge: 0.043,
  tailEdge: 0.022,
  lipNose: 0.066,
  lipTail: 0.039,
};

/** The profile the rest of the game reads, the glasshouse and the seats (CARS.finch in carModel.ts is this). */
export const FINCH_BODY = {
  rim: 0.19, boss: 0.04, dials: 1.3 / 1.5, // the wheel's rim radius, how far its broad moulding stands over its middle, and the dials' size against the old ones, for the sight line through it (carDashThroughWheel)
  R: FINCH_R,
  lift: FINCH_RIDE_LIFT,
  arch: { y: FINCH_ARCH.y, r: FINCH_ARCH.r },
  clearance: FINCH_CLEARANCE,
  wheelbase: 2.29,
  track: 1.33,
  width: 1.57,
  nose: 1.735,
  tail: -1.775,
  sill: 0.2,
  // The top of the body's side from the nose back: it falls away round the corners at each end, where the nose and the tail take over.
  upper: [[1.735, 0.4], [1.69, 0.42], [1.64, 0.76], [1.5, 0.81], [1.2, 0.845], [0.86, 0.88], [0.56, 0.89], [-1.36, 0.92], [-1.64, 0.9], [-1.775, 0.8]],
  // The line the inside is set out from (the dash, the column, the cabin's box), and the glass in front of the driver to 1 cm at eye height. The glass itself is the skin's.
  screenBase: [0.7, 0.88],
  screenTop: [0.216, 1.31],
  roofRear: [-1.165, 1.3], // the hatch's hinge
  hatchBottom: [-1.69, 0.905], // the foot of its glass
  tumble: 0.36, // how far the glasshouse leans in, metres a metre up
  bPillar: -0.58, // the belts' posts, just behind the doors' rear edges
  wheelOut: 0.28, // the steering wheel along its column from the dash face
  columnY: 0.71, // and how high the column comes out of the face
  seats: { driver: { x: -0.36, y: 0.5, z: -0.4 }, left: { x: 0.36, y: 0.5, z: -0.4 } },
  rear: { rearLeft: { x: 0.33, y: 0.52, z: -1.1, door: 'left' }, rearRight: { x: -0.33, y: 0.52, z: -1.1, door: 'driver' } },
  plate: 'KPB 412V', // a V, 1979 to 1980
};

/** The doors: hinged near their front edge, `x` out from the middle, `rear` the back edge, `bottom` the lower edge above the sill. */
export const FINCH_DOOR = { hinge: 0.6, x: 0.7, rear: -0.525, bottom: 0.304, open: 1.1 };

/** The hatch: hinged along the roof's rear edge, `foot` the height of its lower edge on the tail, `open` how far it swings (radians, up and back). */
export const FINCH_HATCH = { foot: 0.566, open: 1.3 };

/** The cargo floor behind the rear seat (nothing over it: a parcel shelf would sit above the seat backs here). */
export const FINCH_BOOT = { floor: 0.5, front: -1.4 };

/**
 * Where the skin is cut, on the left side: each line's points as they are seen from the side (z, y), the front or the rear (x, y) or above (x, z), or
 * in full (x, y, z) where no one view shows them all. finchPanels.ts makes the panels between them.
 */
export const FINCH_LINES = {
  doorFront: [[0.599, 0.304], [0.618, 0.42], [0.625, 0.552], [0.624, 0.65], [0.615, 0.737], [0.591, 0.824], [0.564, 0.896]],
  doorPillar: [[0.564, 0.896], [0.475, 0.975], [0.381, 1.061], [0.284, 1.144], [0.167, 1.244], [0.115, 1.285]], // up the windscreen pillar
  gutter: [[0.115, 1.285], [-0.2, 1.3], [-0.531, 1.303], [-0.9, 1.296], [-1.159, 1.275]], // along the roof's edge, over the door and the quarter glass
  doorRear: [[-0.531, 1.303], [-0.509, 1.1], [-0.488, 0.888], [-0.518, 0.803], [-0.529, 0.708], [-0.53, 0.614], [-0.527, 0.497], [-0.52, 0.36], [-0.486, 0.304]],
  doorGlass: [[-0.471, 0.896], [-0.499, 1.28], [0.075, 1.264], [0.106, 1.247], [0.205, 1.168], [0.321, 1.075], [0.435, 0.978], [0.522, 0.901]],
  quarterLight: [[0.136, 1.22], [0.16, 0.899]], // the bar across the door's glass
  quarterGlass: [[-0.514, 0.9], [-0.553, 1.283], [-0.975, 1.277], [-1.023, 1.258], [-1.19, 1.135], [-1.299, 1.049], [-1.392, 0.968], [-1.35, 0.928]],
  screen: [
    [0, 1.31, 0.213], [0.225, 1.306, 0.198], [0.44, 1.296, 0.18], [0.492, 1.281, 0.195], [0.516, 1.263, 0.224], [0.544, 1.192, 0.304], [0.597, 1.049, 0.457],
    [0.63, 0.945, 0.595], [0.637, 0.922, 0.64], [0.625, 0.908, 0.675], [0.6, 0.906, 0.692], [0.368, 0.918, 0.733], [0, 0.925, 0.762],
  ],
  bonnetRear: [[0.655, 0.862], [0.6, 0.857], [0.37, 0.838], [0.223, 0.822], [0.12, 0.812], [0, 0.807]], // from above
  bonnetSide: [[0.641, 1.69], [0.6428, 1.68], [0.6444, 1.67], [0.646, 1.66], [0.6487, 1.63], [0.651, 1.6], [0.659, 1.49], [0.662, 1.33], [0.664, 1.16], [0.662, 0.97], [0.655, 0.862]],
  wingTop: [[0.655, 0.862], [0.65, 0.79], [0.648, 0.7]], // the bonnet's side line carried back to the screen's corner
  face: [ // the opening the grille and the lamps sit in, from the front: along its top from the middle, down outside the lamp and back along the foot
    [0, 0.718], [0.455, 0.718], [0.47, 0.724], [0.478, 0.742], [0.496, 0.753], [0.641, 0.752], [0.653, 0.7495], [0.663, 0.7435], [0.671, 0.7335], [0.676, 0.72], [0.686, 0.64], [0.688, 0.592], [0.6865, 0.578], [0.681, 0.5685], [0.67, 0.562], [0.655, 0.56], [0, 0.56],
  ],
  headlamp: [[0.483, 0.626], [0.483, 0.731], [0.499, 0.748], [0.648, 0.747], [0.668, 0.733], [0.681, 0.626]],
  indicator: [[0.477, 0.572], [0.477, 0.616], [0.677, 0.616], [0.676, 0.572]],
  valanceSide: [[0.655, 0.56], [0.645, 0.461], [0.626, 0.302]],
  hatchTop: [[0, 1.31, -1.156], [0.325, 1.305, -1.154], [0.45, 1.294, -1.164], [0.486, 1.275, -1.188]],
  hatchSide: [[0.486, 1.275, -1.188], [0.513, 1.226, -1.259], [0.57, 1.085, -1.443], [0.616, 0.937, -1.631], [0.632, 0.844, -1.74], [0.637, 0.819, -1.759], [0.637, 0.784, -1.766]],
  hatchGlass: [[0, 1.281, -1.198], [0.398, 1.274, -1.196], [0.442, 1.258, -1.216], [0.464, 1.216, -1.277], [0.52, 1.061, -1.478], [0.564, 0.951, -1.618], [0.564, 0.924, -1.653], [0.532, 0.903, -1.68], [0, 0.903, -1.698]],
  tailValanceSide: [[0.602, 0.566], [0.64, 0.56], [0.65, 0.47], [0.645, 0.385]],
} as const;

/** The scuttle's slots: midway between the bonnet's rear edge and the screen's rubber. */
export const FINCH_VENT_Z = 0.787;

/** What sits on the skin: the tail lamps (x from, z round to, and the heights of the amber's foot, where it meets the red, and the red's top), the stripe and the sill. */
export const FINCH_TRIM = {
  tailLamp: { x: 0.602, z: -1.724, foot: 0.584, meet: 0.647, top: 0.78 },
  stripe: 0.646,
  sill: { top: 0.304, foot: 0.235 },
  belt: { door: [0.512, -0.478], quarter: [-0.517, -1.35] },
  bumper: { cornerFrom: 1.6, square: { front: 2.9, rear: 4 }, y: 0.511, front: 1.782, rear: -1.798, frontEnd: 1.505, rearEnd: -1.488 },
  filler: { z: -0.63, y: 0.555, r: 0.045 }, // on the right here, as the game's Finch has always had it (the real one's is on the left)
};

type Line = readonly (readonly [number, number])[];

/** The seats' pads (detail/carSeats.ts): the front cushion and back, and the back bench shaped for two. */
const FRONT_CUSHION: Pad = { w: 0.5, len: 0.49, corner: [0.03, 0.1], narrow: 0.012, roll: 0.036, soft: 0.07, tuck: 0.02, swell: 0.02, bow: 0.022, thick: [0.055, 0.085, 0.1], cloth: [[-0.142, 0.142]] };
const FRONT_BACK: Pad = { w: 0.49, len: 0.585, corner: [0.03, 0.105], narrow: 0.03, roll: 0.034, soft: 0.07, tuck: 0.02, swell: 0.022, bow: 0.034, thick: [0.026, 0.1, 0.026], cloth: [[-0.138, 0.138]] };
const BENCH: Pad = { w: 1.06, len: 0.46, corner: [0.03, 0.08], roll: 0.034, soft: 0.06, tuck: 0.02, swell: 0.016, bow: 0.014, thick: [0.06, 0.08, 0.1], cloth: [[-0.42, -0.13], [0.13, 0.42]] };

/** The sections of the dash ([forward, up] points from the foot of the screen, over the top and down its face to underneath), each with as many points as the next. */
const TOP: Line = [[0.7, 0.866], [0.665, 0.882], [0.62, 0.888], [0.578, 0.886]];
const TRAY: Line = [[0.562, 0.876], [0.552, 0.845], [0.546, 0.8], [0.53, 0.777], [0.5, 0.768], [0.41, 0.761], [0.388, 0.766], [0.372, 0.763], [0.362, 0.75]]; // down in to the open tray and out over its lip
const FILLED: Line = [[0.58, 0.884], [0.5, 0.886], [0.44, 0.884], [0.412, 0.877], [0.398, 0.862], [0.392, 0.84], [0.384, 0.812], [0.376, 0.785], [0.368, 0.763], [0.362, 0.75]]; // the ends, where there is no tray: straight over and down
const FACE: Line = [[0.36, 0.735], [0.36, 0.7], [0.366, 0.684]];
const SHELF: Line = [[0.38, 0.676], [0.53, 0.668], [0.54, 0.59], [0.41, 0.578], [0.388, 0.582], [0.376, 0.572], [0.38, 0.552], [0.42, 0.538], [0.6, 0.52]]; // the open shelf under it
const PANEL: Line = [[0.368, 0.672], [0.37, 0.65], [0.373, 0.625], [0.377, 0.6], [0.381, 0.578], [0.386, 0.556], [0.396, 0.54], [0.43, 0.532], [0.6, 0.52]]; // the middle, which the radio and the heater are let in to
const UNDER: Line = [[0.374, 0.674], [0.384, 0.667], [0.4, 0.66], [0.43, 0.65], [0.46, 0.64], [0.49, 0.63], [0.52, 0.62], [0.56, 0.61], [0.6, 0.6]]; // and over the driver's knees

/**
 * The inside (#2313), measured off five photos of the real one from the doors and the driver's seat, their cameras worked out from the windows' edges and
 * the door openings (which the outside had already fixed). Its shapes are the real car's; its places are the game's: your eye, the seats, the wheel and
 * the dials were fixed before it, about 10 cm further back than the real one's, and stay (tests/fixedPoints.json).
 */
export const FINCH_CABIN = {
  seat: { cushion: FRONT_CUSHION, back: FRONT_BACK, hinge: [-0.01, -0.012], lean: 0.24, below: 0.045, foot: -0.197 } satisfies FrontSeat,
  bench: { cushion: BENCH, back: { ...BENCH, len: 0.41, corner: [0.03, 0.07], roll: 0.03, thick: [0.08, 0.1, 0.05] } satisfies Pad, lean: 0.2 },
  // The dash is one open moulding, the tray and the shelf (or the driver's knees) right across, with three solid blocks let in to it: its ends and its middle.
  dash: [
    { x: 0.65, section: [...TOP, ...TRAY, ...FACE, ...SHELF] }, { x: -0.12, section: [...TOP, ...TRAY, ...FACE, ...SHELF] },
    { x: -0.122, section: [...TOP, ...TRAY, ...FACE, ...UNDER] }, { x: -0.65, section: [...TOP, ...TRAY, ...FACE, ...UNDER] },
  ],
  blocks: [
    { x0: 0.574, x1: 0.655, section: [...FILLED, ...FACE, ...PANEL] }, { x0: -0.655, x1: -0.574, section: [...FILLED, ...FACE, ...UNDER] },
    { x0: -0.135, x1: 0.135, section: [[0.58, 0.69], ...FACE.slice(1), ...PANEL] satisfies Line },
  ],
  // The hood round the dials: out of the dash, over its rolled lip and back in to the cluster.
  hood: [
    { top: [0.61, 0.884], foot: [0.42, 0.715], w: 0.45, r: 0.04 }, { top: [0.43, 0.924], foot: [0.37, 0.716], w: 0.436, r: 0.046 }, { top: [0.285, 0.926], foot: [0.316, 0.724], w: 0.42, r: 0.05 },
    { top: [0.271, 0.918], foot: [0.303, 0.732], w: 0.406, r: 0.046 }, { top: [0.272, 0.906], foot: [0.304, 0.743], w: 0.388, r: 0.04 }, { top: [0.36, 0.888], foot: [0.326, 0.771], w: 0.33, r: 0.02 },
  ] satisfies HoodRing[],
  dials: 1.3, // how much bigger than drawn: 31 cm across, against the real one's 28 (it was 36)
  strip: { y: 0.719, h: 0.028, z: 0.3595 },
  // The door cards, their numbers in the car's own frame. The winder, catch, pocket and armrest are where the photos have them.
  door: {
    x: 0.665, from: -0.462, to: 0.552, foot: 0.338, top: 0.815, corner: 0.05, pleats: [-0.34, -0.21, -0.08, 0.055, 0.195, 0.33, 0.45], ribs: [0.5, 0.522],
    armrest: { from: -0.205, to: 0.0, y: 0.64, h: 0.036, out: 0.046 }, pocket: { from: 0.0, to: 0.5, foot: 0.352, top: 0.47, out: 0.034 }, winder: { z: 0.272, y: 0.685, arm: [0.066, -0.056] }, handle: { z: 0.14, y: 0.758, reach: 0.085 },
  } satisfies CardShape,
  quarter: { x: 0.665, from: -1.42, to: -0.62, foot: 0.5, top: 0.815, corner: 0.03, pleats: [-1.26, -1.1, -0.94, -0.78] } satisfies CardShape,
  arch: { x: 0.53, r: 0.344 }, // the wheel arches' inner faces, beside the bench and in the boot: over the liner the wheel turns in (FINCH_ARCH.r)
};
