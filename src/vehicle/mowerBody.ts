// After a Westwood T1200 garden tractor.
// The ride-on mower's numbers (#76, built again from photos in #2342): the Ridgeback Clipper 12, a small garden tractor of the late '80s in folded steel. Measured
// off seven photos of real ones of the one model with their cameras worked out together, the published length as the rule: a real one's wheelbase comes out at 1,147 mm and the game's is
// 1,120, so everything is 0.976 of life size. Pure numbers, no materials, so a test can check them (tests/mowerShape.test.js). +z is forward and +x the rider's left.
// Heights are off the ground as it stands in play, but for what the game fixes in the body's own frame (MOWER_STEER, MOWER_RIDER, MOWER_FOOT): the springs sit
// down by MOWER_STOOD under its weight, and mowerModel.ts lifts all the rest by that.

import type { Vec3 } from './detail/moulded.ts';

/** A line down a side view, as [z, y]. */
type Line = readonly (readonly [number, number])[];

/** How far the wheels stand up into the body at rest in play, metres. */
export const MOWER_STOOD = 0.055;

/** The wheels (the layout in mowerModel.ts has the same numbers): small fronts and fat rears, as the handling has them, where the real one's are 0.372 and 0.446 across. */
export const MOWER_WHEELS = {
  frontR: 0.17, frontW: 0.13, frontRim: 0.1, frontX: 0.36, frontZ: 0.62,
  rearR: 0.24, rearW: 0.22, rearRim: 0.135, rearX: 0.39, rearZ: -0.5,
};

/**
 * The tower, the bonnet's back edge and what stands on them are this much further forward than the real one's: the driver's place is fixed 20 cm ahead of the
 * real seat's, and their legs go each side of it.
 */
export const MOWER_FORWARD = 0.05;

/** The bonnet: its half-width, crown and foot at its back and at the black nose; the line its back edge takes down the side, [z, y], and where the nose starts at the crown and at the foot. */
export const MOWER_BONNET = { half: [0.146, 0.172], crown: [0.862, 0.846], low: [0.545, 0.555], front: [0.768, 0.694] } as const;
export const MOWER_BONNET_BACK: Line = [[0.150, 0.870], [0.148, 0.840], [0.131, 0.785], [0.176, 0.690], [0.258, 0.545]];
/** The pressing down each side: its top edge, how far it stands out, and where it starts and stops. */
export const MOWER_SWAGE = { y: 0.696, out: 0.014, back: 0.236 } as const;
/** The five louvres in it, from the top one down. */
export const MOWER_LOUVRES = { z0: 0.262, z1: 0.402, top: 0.668, foot: 0.592, count: 5 } as const;
/** The hump at the back of the bonnet's top. */
export const MOWER_HUMP = { z0: 0.165, z1: 0.330, half: 0.058, high: 0.016 } as const;

/** The top of the black nose, the left half of it from the middle out and round to its back edge: where it meets the bonnet, and the two rows it rounds over by. */
export const MOWER_NOSE_TOP: readonly (readonly Vec3[])[] = [
  [[0, 0.846, 0.766], [0.086, 0.846, 0.766], [0.122, 0.8445, 0.766], [0.144, 0.8385, 0.766], [0.160, 0.8275, 0.764], [0.169, 0.8135, 0.761], [0.172, 0.7955, 0.757]],
  [[0, 0.838, 0.808], [0.080, 0.838, 0.807], [0.122, 0.836, 0.801], [0.148, 0.829, 0.790], [0.164, 0.816, 0.777], [0.171, 0.803, 0.766], [0.1725, 0.792, 0.756]],
  [[0, 0.815, 0.826], [0.080, 0.815, 0.825], [0.130, 0.814, 0.819], [0.158, 0.811, 0.804], [0.171, 0.804, 0.784], [0.1735, 0.796, 0.768], [0.1735, 0.782, 0.753]],
];
/** And on down, ring by ring: how far forward it is in the middle, its half-width, and where its back edge is on the side. */
export const MOWER_NOSE = [
  { y: 0.785, front: 0.832, half: 0.174, back: 0.752 },
  { y: 0.710, front: 0.846, half: 0.177, back: 0.734 },
  { y: 0.701, front: 0.860, half: 0.186, back: 0.732 }, // the lip along over the lamps
  { y: 0.560, front: 0.862, half: 0.181, back: 0.696 },
  { y: 0.546, front: 0.846, half: 0.172, back: 0.690 },
  { y: 0.538, front: 0.824, half: 0.166, back: 0.686 }, // and under them the four ribs, set back
] as const;
export const MOWER_GRILLE = { top: 0.530, foot: 0.354, front: [0.812, 0.738], half: [0.164, 0.130], back: [0.690, 0.672], ribs: 4 } as const;
/** The lamps, side by side in the nose with the badge between: where each one's middle is, and its size. */
export const MOWER_LAMP = { x: 0.118, y: 0.630, z: 0.862, w: 0.084, h: 0.082 } as const;

/** The tower's side plate and the tunnel's behind it, in one: from the top of the tower's back round by its front. */
export const MOWER_TOWER: { side: Line; x: number; back: Line } = {
  x: 0.146,
  side: [[-0.046, 0.856], [0.020, 0.886], [0.075, 0.800], [0.158, 0.680], [0.228, 0.600], [0.238, 0.545], [0.196, 0.462], [0.186, 0.384], [-0.600, 0.384], [-0.600, 0.552], [-0.020, 0.560], [0.000, 0.640]],
  back: [[-0.044, 0.862], [0.000, 0.640], [-0.020, 0.560]],
};
/** The black moulding on its top, front to back from the bonnet to over the tower's back: [z, y]. */
export const MOWER_TOP: Line = [[0.162, 0.866], [0.140, 0.893], [0.108, 0.922], [0.070, 0.930], [0.020, 0.914], [-0.040, 0.886], [-0.054, 0.876], [-0.054, 0.862]];

/** The footboard on the left, and the right one its mirror image but for a third mat: each corner's x, y and z, from its front flap back to the mudguard. */
export const MOWER_BOARD = {
  front: { inner: [0.150, 0.438, 0.290], outer: [0.269, 0.424, 0.282] },
  knee: { inner: [0.150, 0.342, 0.090], outer: [0.298, 0.339, 0.085] },
  heel: { inner: [0.150, 0.345, -0.235], outer: [0.318, 0.343, -0.237] },
  up: { inner: [0.150, 0.538, -0.372], outer: [0.460, 0.536, -0.376] },
} as const satisfies Record<string, { inner: Vec3; outer: Vec3 }>;
/** The flat mudguard behind it: wider than the real one's 0.353, as our back tyres stand 15 cm further out. */
export const MOWER_MUDGUARD = { x0: 0.146, x1: 0.462, y: 0.540, z0: -0.374, z1: -0.612, lip: 0.046 } as const;

/** The frame: two folded channels, their middle lines at `x`. */
export const MOWER_FRAME = { x: 0.130, y0: 0.316, y1: 0.384, z0: 0.700, z1: -0.640 } as const;

/** The seat's outline down the middle, from under its front lip over the cushion to the top of its back: [z, y]. The real one's is 20 cm further back and 4 cm higher. */
export const MOWER_SEAT: Line = [[-0.150, 0.655], [-0.124, 0.684], [-0.150, 0.706], [-0.220, 0.706], [-0.330, 0.694], [-0.420, 0.696], [-0.474, 0.722], [-0.500, 0.780], [-0.520, 0.850], [-0.545, 0.925], [-0.566, 0.952], [-0.588, 0.944]];
export const MOWER_SEAT_HALF = 0.215;

/** The footplates' flat part, in the body's own frame, where a girl's boots go. */
export const MOWER_FOOT = { x: 0.225, y: 0.394, z0: 0.090, z1: -0.235, w: 0.15 };

/** The steering column: up out of the top of the tower and back towards the rider, tilted this far from upright, and the wheel at its top. In the body's own frame. */
export const MOWER_STEER = { base: [0, 0.8, 0.09], tilt: 0.4, length: 0.22, wheelR: 0.17 };

/** The cutter deck: a pan 38 inches across, round in front. `z` is where its group stands. */
export const MOWER_DECK = { z: 0.05, half: 0.470, front: 0.265, back: -0.252, top: 0.275, foot: 0.135 } as const;
/** The height lever outside the right footboard, from its foot in the notched plate up to its knob. */
export const MOWER_HEIGHT = { foot: [-0.372, 0.300, -0.084], bend: [-0.392, 0.375, -0.150], knob: [-0.392, 0.630, -0.330] } as const;

/** The sweeper behind, and the net collector it throws into, as long as the real one: its sides' outline and, slung between them, its net, from the sweeper's hood up over the top, down the back and under. */
export const MOWER_SWEEPER = {
  x: 0.360,
  side: [[-0.776, 0.562], [-0.830, 0.462], [-0.908, 0.411], [-0.979, 0.342], [-1.018, 0.278], [-1.020, 0.225], [-0.988, 0.186], [-0.942, 0.171], [-0.852, 0.170], [-0.783, 0.181], [-0.766, 0.270], [-0.780, 0.342], [-0.713, 0.456], [-0.714, 0.500]],
  /** The upright plate behind its side that the hoop and the collector's arm are bolted to. */
  arm: [[-0.860, 0.462], [-0.901, 0.531], [-1.079, 0.531], [-1.093, 0.427], [-1.068, 0.313], [-1.092, 0.205], [-1.078, 0.178], [-1.045, 0.176], [-1.010, 0.196], [-0.960, 0.327]],
  hoop: [[0.345, 0.400, -0.944], [0.345, 0.661, -0.938], [0.345, 0.862, -0.795]],
  collector: [[-1.067, 0.300], [-1.098, 0.491], [-1.105, 0.583], [-1.112, 0.656], [-1.124, 0.736], [-1.136, 0.803], [-1.167, 0.838], [-1.209, 0.851], [-1.322, 0.844], [-1.462, 0.833], [-1.517, 0.809], [-1.575, 0.729], [-1.610, 0.630], [-1.659, 0.519], [-1.674, 0.453], [-1.674, 0.386], [-1.661, 0.308], [-1.604, 0.249], [-1.523, 0.225], [-1.311, 0.224], [-1.164, 0.226], [-1.110, 0.246]],
  net: [[-0.826, 0.472], [-0.888, 0.516], [-1.055, 0.690], [-1.150, 0.824], [-1.206, 0.848], [-1.322, 0.842], [-1.458, 0.831], [-1.514, 0.806], [-1.571, 0.728], [-1.606, 0.630], [-1.655, 0.518], [-1.670, 0.452], [-1.670, 0.386], [-1.657, 0.310], [-1.602, 0.253], [-1.523, 0.229], [-1.164, 0.230]],
} as const satisfies { x: number; side: Line; arm: Line; hoop: readonly Vec3[]; collector: Line; net: Line };
/** How far behind its middle the collector's back is: what people walk round (mowerModel.ts). */
export const MOWER_TAIL = 1.68;

/** Where the rider sits and the camera, after the other vehicles, in the body's own frame; `drop` is how far down onto the seat a girl goes, up here, as it is higher than the old one. */
export const MOWER_RIDER = { y: 0.64, z: -0.22, camera: 1.4, drop: -0.150 };

/** The engine under the bonnet: a single on its side with an upright shaft, its head to the front, its silencer low on the left of that. */
export const MOWER_ENGINE = { shaft: [0, 0.330], barrelY: 0.490, silencer: [0.150, 0.452, 0.640] } as const;

/** The tank cap up through the tower's top, over the tank, and the tap on the left under the back of the bonnet. */
export const MOWER_FUEL = { cap: [-0.098, 0.916, 0.082], tap: [0.166, 0.500, 0.262] } as const satisfies Record<string, Vec3>;

/** Where the game stands the dash, in the body's own frame (a fixed point): mowerDash.ts sets its panel, its key and its switch out from there. */
export const MOWER_DASH_AT = { at: [0.1, 0.882, 0.085], tilt: 1.1, scale: 1.7 } as const;
/** What is on the tower's back, up it from the choke's slot to the switch over the key, and the panel on its top beside the wheel: x to the left, heights off the ground. */
export const MOWER_FACE = { x: 0.090, choke: 0.690, key: 0.784, rocker: 0.826, panel: [0.082, 0.9150, -0.004], panelTilt: 1.13 } as const;
