// After a Land Rover Defender 90 station wagon (200Tdi).
// The Crag's numbers: a 1991 90 station wagon, the Moorland Crag, measured off photographs (#2329). The body is one dealer's gallery of a square-on side,
// a front, a back and four corners (kgfclassiccars.co.uk/vehicles/2672, a 2013 one, whose body is the 1991 one's but for its bonnet), the cameras worked
// out from 26 points marked in two photos or more with the wheelbase as the rule; the flat bonnet, the grille, the lamps and the wheels are a 1991 one's
// (a Commons photo, by link in the decisions), its camera worked out from the same points. docs/decisions/vehicles.md has the links.
// Every point is in the model's own frame (ground at y 0, +z forward, +x the driver's left; the driver sits on the right, at -x). Pure numbers and a few
// pure functions, no materials, so a test can check them (tests/cragShape.test.js).

import type { FloorFeet } from './footMarks.ts';
import type { Line, SkinNumbers } from './carSkin.ts';
import type { BoxSeat, Pad } from './detail/carSeats.ts';
import type { CardShape } from './detail/doorCards.ts';
import type { HoodRing } from './detail/moulded.ts';

type Pairs = readonly (readonly [number, number])[];

export const DEF_WHEELBASE = 2.36;
export const DEF_TRACK = 1.486;

/** The body's back face, and the spare wheel standing out of the back door: its hub, its tyre's radius and width. */
export const DEF_END = -1.8;
export const DEF_SPARE = { x: -0.03, y: 1.09, depth: 0.2, r: 0.385 };

/** The front: the bumper's face, the lamp panels and the grille on the body's front. */
export const DEF_FRONT = { bumper: 1.82, panel: 1.735, wingFace: 1.712 };

/** The wings: the top, the side, how far in under the bonnet the top runs, where it meets the bulkhead, and its foot. */
export const DEF_WING = { top: 1.09, outer: 0.8, inner: 0.41, scuttle: 0.583, bottom: 0.5 };

/** The windscreen's plane, from the bulkhead's top to the roof: the vents, the screen and its frame all lie on it. `baseY` is where the wipers' spindles are. */
export const DEF_SCREEN = { baseY: 1.345, baseZ: 0.487, rake: Math.atan(0.4405), topY: 1.765, half: 0.7 };
const screenH = (DEF_SCREEN.topY - DEF_SCREEN.baseY) / Math.cos(DEF_SCREEN.rake);
export const DEF_SCREEN_H = screenH;
export const DEF_SCREEN_TOP_Z = DEF_SCREEN.baseZ - screenH * Math.sin(DEF_SCREEN.rake);
/** Where the screen's raked edge is at height y (z). */
export const defScreenZ = (y: number): number => DEF_SCREEN.baseZ - (y - DEF_SCREEN.baseY) * Math.tan(DEF_SCREEN.rake);

/** The doors: hinged ahead of the front edge, swinging out `open` radians; a lower half up to the waist (`y1`) with the window frame above it. */
export const DEF_DOOR = { hinge: 0.515, rear: -0.386, y0: 0.567, y1: 1.215, glassTop: 1.663, open: 1.25, x: 0.812 };

/** The body side's top, at the gutter, and the roof. */
export const DEF_CAB = { top: 1.735, rear: DEF_END + 0.04 };
export const DEF_ROOF = { z0: DEF_SCREEN_TOP_Z + 0.02, z1: DEF_END, y0: 1.732, y1: 1.95, w: 1.43 };

/** The long window behind each door, in its rubber. */
export const DEF_SIDE_WINDOW = { z0: -0.565, z1: -1.637, y0: 1.262, y1: 1.703 };

/** The round hole in the rear wheel boxes inside: its radius (the tyre's is 0.38 and it rises 0.18 at full bump to 0.58 high) and its centre's height. */
export const DEF_ARCH = { r: 0.47, y: 0.58 };

/** The back door: hinged on the offside edge, swinging out behind; its foot and top, and the window in it. */
export const DEF_BACK_DOOR = { hingeX: -0.468, width: 0.936, y0: 0.705, y1: 1.85, window: { x0: -0.355, x1: 0.395, y0: 1.303, y1: 1.778 }, open: 1.75 };

// The shape -------------------------------------------------------------------------------

/**
 * The body, all but the bonnet, as one skin (carSkin.ts says what each line is): sides that fall flat from one crease at the foot of the windows and lean
 * in above it, the wings' tops, the bulkhead and screen in one plane, and the roof with its step up behind the front seats.
 */
export const CRAG_SKIN: SkinNumbers = {
  plan: [[-1.8, 0.827], [-0.4, 0.816], [0.5, 0.81], [1.0, 0.805], [1.4, 0.797], [1.72, 0.788]],
  side: [[0.5, 0.012], [0.56, 0.003], [0.62, 0], [0.9, 0.001], [1.06, 0.004], [1.082, 0.011], [1.098, 0.027], [1.115, 0.038], [1.2, 0.046], [1.265, 0.053], [1.45, 0.075], [1.771, 0.113], [2, 0.14]],
  crease: { y: 0.8, step: 0, over: 0.1, from: -3, to: 3, fade: 0.1 },
  arches: [],
  top: [[-1.85, 1.946], [-1.6, 1.95], [-1.0, 1.95], [-0.58, 1.946], [-0.47, 1.932], [-0.24, 1.905], [0, 1.873], [0.18, 1.847], [0.255, 1.832], [0.288, 1.803], [0.302, 1.765],
    [0.342, 1.6742], [0.4, 1.5425], [0.46, 1.4063], [0.52, 1.2701], [0.543, 1.218], [0.557, 1.15], [0.568, 1.097], [0.61, 1.0925], [1.2, 1.088], [1.5, 1.082], [1.72, 1.074]],
  crown: [[-1.85, 0.008], [-0.6, 0.012], [0.2, 0.02], [0.27, 0.018], [0.302, 0.004], [0.4, 0], [1.72, 0]],
  sweep: [[-1.85, 0], [1.72, 0]],
  nose: [[0.5, 1.704], [0.65, 1.71], [1.0, 1.712], [1.1, 1.71]],
  noseBow: 0,
  tail: [[0.5, -1.8], [2, -1.8]],
  tailBow: 0,
  edge: [[-1.85, 0.15], [-0.6, 0.15], [-0.3, 0.13], [0.1, 0.09], [0.25, 0.05], [0.3, 0.03], [0.54, 0.03], [0.58, 0.032], [0.65, 0.045], [1.72, 0.05]],
  noseEdge: 0.055,
  tailEdge: 0.018, roofCorner: { y: 1.755, r: 0.07 },
  lipNose: 0.05,
  lipTail: 0.045,
};

/** The bonnet: a flat lid standing a little above the wings, wider at the screen than at the nose, with its own rolled edges and rounded front corners. */
export const CRAG_BONNET: SkinNumbers = {
  plan: [[0.56, 0.676], [0.8, 0.636], [1.0, 0.592], [1.2, 0.543], [1.4, 0.492], [1.55, 0.457], [1.73, 0.424]],
  side: [[1.05, 0], [1.1, 0.003], [1.2, 0.034]],
  crease: { y: 1, step: 0, over: 0.1, from: -3, to: 3, fade: 0.1 },
  arches: [],
  top: [[0.55, 1.189], [0.62, 1.192], [0.9, 1.188], [1.225, 1.168], [1.45, 1.147], [1.62, 1.127], [1.73, 1.111]],
  crown: [[0.55, 0.008], [1.73, 0.008]],
  sweep: [[0.55, 0], [1.73, 0]],
  nose: [[1.05, 1.726], [1.071, 1.724], [1.1, 1.717], [1.2, 1.69]],
  noseBow: 0.006,
  tail: [[1.05, 0.572], [1.2, 0.578]],
  tailBow: 0,
  edge: [[0.55, 0.03], [1.73, 0.03]],
  noseEdge: 0.06,
  tailEdge: 0.05,
  lipNose: 0.028,
  lipTail: 0.025,
  middle: 1.1,
};

/** Lines on the body as they were read off the photos: [z, y] on the side, [x, y] on the front and the back, the left half where a line goes right across. */
export const CRAG_LINES: Record<
  'gutter' | 'door' | 'doorGlass' | 'sideWindow' | 'alpine' | 'backDoorTop' | 'backGlass' | 'narrowGlass' | 'vent' | 'wingVent' | 'filler' | 'lampPanel'
  | 'archFront' | 'archFrontIn' | 'archRear' | 'archRearIn', Pairs> = {
  gutter: [[0.302, 1.732], [0.176, 1.734], [-0.517, 1.746], [-1.451, 1.758], [-1.8, 1.761]],
  door: [[0.4975, 0.567], [0.4975, 1.205], [0.482, 1.235], [0.287, 1.712], [-0.386, 1.712], [-0.386, 0.567]],
  doorGlass: [[-0.302, 1.253], [-0.302, 1.663], [0.242, 1.663], [0.411, 1.253]],
  sideWindow: [[-1.637, 1.262], [-1.637, 1.703], [-0.565, 1.703], [-0.565, 1.262]],
  alpine: [[-1.545, 1.79], [-1.545, 1.89], [-0.665, 1.887], [-0.665, 1.79]],
  backDoorTop: [[0.468, 0.705], [0.468, 1.745], [0.458, 1.772], [0.443, 1.8], [0.42, 1.826], [0.392, 1.843], [0.355, 1.85], [0, 1.853]],
  backGlass: [[-0.355, 1.303], [-0.345, 1.778], [0.385, 1.778], [0.395, 1.303]],
  narrowGlass: [[0.528, 1.306], [0.522, 1.7], [0.682, 1.7], [0.7, 1.306]],
  vent: [[0.032, 1.237], [0.032, 1.329], [0.67, 1.329], [0.678, 1.237]],
  wingVent: [[0.603, 0.873], [0.592, 1.02], [0.74, 1.02], [0.71, 0.873]],
  filler: [[-1.683, 0.84], [-1.676, 1.052], [-1.558, 1.052], [-1.566, 0.84]],
  lampPanel: [[0.404, 0.7], [0.404, 1.018], [0.737, 1.018], [0.732, 0.7]],
  // The arches, [ahead of the wheel's middle, y] from behind the wheel over to in front of it: where the flare meets the body, and its inner edge.
  archFront: [[-0.5, 0.515], [-0.443, 0.734], [-0.376, 0.863], [-0.298, 0.923], [-0.17, 0.938], [0, 0.94], [0.167, 0.933], [0.245, 0.898], [0.326, 0.789], [0.4, 0.62]],
  archFrontIn: [[-0.431, 0.515], [-0.374, 0.713], [-0.306, 0.813], [-0.219, 0.846], [-0.12, 0.85], [0, 0.851], [0.17, 0.848], [0.248, 0.819], [0.319, 0.71], [0.351, 0.62]],
  archRear: [[-0.448, 0.55], [-0.362, 0.769], [-0.277, 0.889], [-0.196, 0.933], [-0.1, 0.944], [0.024, 0.947], [0.224, 0.938], [0.303, 0.909], [0.381, 0.824], [0.457, 0.661], [0.495, 0.522]],
  archRearIn: [[-0.424, 0.55], [-0.333, 0.748], [-0.25, 0.839], [-0.179, 0.852], [-0.09, 0.853], [0, 0.852], [0.241, 0.841], [0.3, 0.804], [0.357, 0.682], [0.42, 0.522]],
};

/**
 * How much higher the arches stand than the real ones, over their tops: the truck's springs hold its wheels 7.7 cm higher in the body than the real
 * one's (its ride height is as it was), and at full bump the tyre has to go up behind the flare's face, as the real one's does.
 */
export const CRAG_ARCH_UP = 0.04;
/** An arch's line, raised: [z, y] round the wheel at `zc`. */
export const cragArch = (line: Pairs, zc: number): Line => line.map(([z, y]) => [zc + z, y + CRAG_ARCH_UP * Math.max(0, Math.min(1, (y - 0.55) / 0.3))]);

/** Where the round lamps are: the headlamp, sidelamp and indicator on the front ([x, y, r]), and the back's: the stop and tail lamp over the indicator, and inboard of that the reversing lamp (left) or the fog lamp (right). */
export const CRAG_LAMPS = {
  head: [0.525, 0.878, 0.089], indicator: [0.688, 0.962, 0.036], side: [0.688, 0.816, 0.036],
  tail: [0.761, 1.087, 0.038], rearIndicator: [0.761, 0.762, 0.038], inner: [0.655, 0.762, 0.038],
} as const;

/**
 * The load space behind the back bench: where cargo stands on its carpet (two spots, side by side, the toolbox lying across), the room
 * there is for it (model frame: between the wheel boxes, from the bench's back to the back door's edge) and the box to look at to put
 * something in.
 */
export const DEF_LOAD_FLOOR = 0.918; // the carpet's top, with a centimetre under the load
export const DEF_LOAD_SPOTS = [-0.28, 0.28].map((x) => ({ x, z: -1.56 }));
export const DEF_LOAD_ROOM = { x0: -0.55, x1: 0.55, z0: DEF_END + 0.02, z1: -1.32 };
export const DEF_LOAD_YAWS = { toolbox: 0 }; // by the item's model name; everything else lies along the car
export const DEF_LOAD_YAW = Math.PI / 2;
export const DEF_LOAD_PROXY = { w: 1.1, h: 0.5, d: 0.46, y: 0.906 + 0.28, z: -1.545 };

/** The rear number plate: on the body's left corner between the lamps, where the real one's is, clear of the tow jaw. */
export const DEF_PLATE = { x: 0.625, y: 0.925 };

/** The tow jaw under the rear crossmember, a fixed point. */
export const DEF_HITCH = { x: 0, y: 0.56, z: -2.02 };

/**
 * The dash, off the photo of the 1991 truck's from its driver's door (#2330; its camera worked out from that door's window, the screen and the lens it
 * records): a padded roll along the foot of the screen, an open shelf under it on the passenger's side with its face down to `face`, and the square
 * instrument box standing out of it in front of the driver, the dials let in to it at `pod`.
 */
export const DEF_DASH = {
  top: 1.345, z0: 0.54, z1: 0.333, half: 0.735, face: 1.05, // nothing under `face`: the feet and knees are there
  pod: { x: -0.374, y: 1.252, z: 0.366, tilt: 0.08 },
  glove: { x0: 0.29, x1: 0.69, y0: 1.068, h: 0.092 }, // the glovebox's lid, inside the shelf's face
};

const ROUND = { roll: 0.028, soft: 0.055, swell: 0.014, cord: 3 };
const SEAT_BACK_PAD: Pad = { ...ROUND, w: 0.43, len: 0.5, corner: [0.03, 0.12], narrow: 0.03, bow: 0.02, thick: [0.055, 0.075, 0.04], cloth: [[-0.125, 0.125]] };
const SEAT_PAD: Pad = { ...ROUND, w: 0.43, len: 0.485, corner: [0.03, 0.1], bow: 0.014, thick: [0.05, 0.068, 0.068], cloth: [[-0.125, 0.125]] };
const THREE_ACROSS: Pad['cloth'] = [[-0.48, -0.24], [-0.115, 0.115], [0.24, 0.48]];

/** The inside's numbers, in the body's frame. */
export const CRAG_CABIN = {
  // Sections are [ahead, up], from the foot of the screen over the top and down the face to underneath.
  pad: [[0.474, 1.336], [0.42, 1.345], [0.372, 1.343], [0.355, 1.334], [0.351, 1.318], [0.359, 1.304], [0.38, 1.299], [0.472, 1.296]] satisfies Line,
  shelf: [[0.545, 1.162], [0.365, 1.162], [0.354, 1.168], [0.351, 1.18], [0.343, 1.184], [0.335, 1.178], [0.333, 1.166], [0.339, 1.062], [0.345, 1.052], [0.358, 1.05], [0.362, 1.145], [0.54, 1.145]] satisfies Line,
  shelfEnd: -0.2, // where it runs in behind the instrument box
  // The instrument box: back from the pad, over its edge and in to the dials.
  box: { x: -0.395, rings: [
    { top: [0.452, 1.37], foot: [0.452, 1.135], w: 0.47, r: 0.012 }, { top: [0.336, 1.38], foot: [0.353, 1.125], w: 0.47, r: 0.016 }, { top: [0.324, 1.374], foot: [0.341, 1.131], w: 0.458, r: 0.014 },
    { top: [0.323, 1.362], foot: [0.34, 1.143], w: 0.436, r: 0.012 }, { top: [0.352, 1.357], foot: [0.366, 1.148], w: 0.43, r: 0.01 },
  ] satisfies HoodRing[] },
  dials: 1.58, // how much bigger than drawn
  heater: { x: -0.59, w: 0.046 }, // the pillar down the box's outer edge, with the heater's strip on it
  // The steering wheel's rim, where its column starts ([up, ahead]), how far up the column it is and the column's lean: worked out so that from
  // your eye it hides no needle, whatever it reads, and no lamp. Any higher and it is over the dials' middles, any lower and over the lamps.
  wheel: { r: 0.2, foot: [0.938, 0.491], out: 0.42, rake: 1.2 },
  // The seats: on square boxes, the back turning about [up, ahead] from the cushion's back edge, its pad `out` ahead of that.
  seat: { cushion: SEAT_PAD, back: SEAT_BACK_PAD, hinge: [-0.006, -0.015], lean: 0.1, below: 0.04, out: 0.035, headrest: { cord: 3, w: 0.27, len: 0.185, corner: [0.05, 0.125], roll: 0.026, soft: 0.05, swell: 0, bow: 0.012, thick: [0.03, 0.045, 0.03], cloth: [[-0.03, 0.03]] }, gap: 0.035 } satisfies BoxSeat,
  middle: { cushion: { ...SEAT_PAD, w: 0.335, cloth: [[-0.095, 0.095]] }, back: { ...SEAT_BACK_PAD, w: 0.335, cloth: [[-0.095, 0.095]] }, hinge: [-0.006, -0.015], lean: 0.1, below: 0.04, out: 0.035 } satisfies BoxSeat,
  bench: { cushion: { ...ROUND, w: 1.1, len: 0.43, corner: [0.03, 0.07], bow: 0.014, thick: [0.05, 0.065, 0.065], cloth: THREE_ACROSS } satisfies Pad, back: { ...ROUND, w: 1.1, len: 0.5, corner: [0.03, 0.09], bow: 0.02, thick: [0.045, 0.06, 0.035], cloth: THREE_ACROSS } satisfies Pad, lean: 0.1 },
  pleat: 0.045, // the stitched rolls across the seats' middles, one to the next
  tunnel: { half: 0.168, top: 0.862, from: 0.52, to: -0.06 }, // the gearbox's cover between the footwells
  door: {
    x: 0.736, from: -0.345, to: 0.45, foot: 0.61, top: 1.196, corner: 0.03, ribs: [0.975],
    pocket: { from: -0.24, to: 0.3, foot: 0.625, top: 0.76, out: 0.03 }, winder: { z: 0.34, y: 0.88, arm: [-0.052, 0.05] }, handle: { z: -0.23, y: 1.15, reach: 0.07 },
  } satisfies CardShape,
  pull: { z0: -0.09, z1: 0.07, y: 1.085 }, // the handle you shut the door by
};

/** The top of the rubber on the cabin's floor. */
export const CRAG_FLOOR_TOP = 0.635;

/**
 * Where a girl's feet go on it from each seat but the driver's, hers being on the pedals (footMarks.ts). The middle one's both go on the
 * passenger's side of the gearbox's cover, clear of the levers and the driver's clutch foot, and the passenger's over towards her door to
 * make room; in the back the outer two keep in from the boxes over the wheels.
 */
export const CRAG_FEET: Record<string, FloorFeet> = {
  seatMid: { x: 0.28, z: 0.39, apart: 0.05, kneesOut: -0.03, kneesOver: 0.21 },
  seatLeft: { x: 0.51, z: 0.4, apart: 0.075, kneesOut: 0, kneesOver: 0.05 },
  seatRearLeft: { x: 0.32, z: -0.6, apart: 0.085, kneesOut: -0.02, kneesOver: -0.045 },
  seatRearMid: { x: 0, z: -0.6, apart: 0.075, kneesOut: -0.03 },
  seatRearRight: { x: -0.32, z: -0.6, apart: 0.085, kneesOut: -0.02, kneesOver: 0.045 },
};
