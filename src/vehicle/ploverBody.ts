// After a 1949 BSA D1 Bantam.
// The old bike's numbers (#38, TODO 143, built again from photos in #2340): the Ashby Plover 125, a single loop of tube with a sprung saddle and the sprung
// back end it could be had with, a 123 cc two-stroke single in one egg-shaped casing, telescopic forks in rubber gaiters, a deep valanced mudguard at
// each end, a teardrop tank and a kickstart on the right. The points were marked in photos of one machine, met in space, and brought to the game's
// size by the wheelbase (1.31 m to a real 1.245, #2340). Every point is in the model's own frame (ground at y 0, +z forward, +x the rider's left, so the
// right-hand side with the kickstart and exhaust is -x). Pure numbers, no materials, so a test can check them.

import type { Vec3 } from './detail/moulded.ts';

/** The wheels (the layout in ploverModel.ts has the same z): 19 inch spoked rims with 2.75 inch tyres, both ends. */
export const PLOVER_WHEELS = { radius: 0.31, frontZ: 0.655, rearZ: -0.655, width: 0.07, rim: 0.25 };

/** The forks lean back 30 degrees from the front axle, so the fork's axis at height y is at z = forkZ(y). */
export const PLOVER_RAKE = 0.575;
export const forkZ = (y: number): number => PLOVER_WHEELS.frontZ - PLOVER_RAKE * (y - PLOVER_WHEELS.radius);

/** The bars' group origin, which is also the upright axis the whole front end turns about: the fork's axis crosses it inside the head tube. */
export const PLOVER_BARS_AT: Vec3 = [0, 0.9, 0.355];

/** The telescopic fork: leg spread, the green shrouds from the gaiters up to the top yoke, the band round them half way, and the lower yoke. */
export const PLOVER_FORK = { x: 0.069, r: 0.0165, lowerTop: 0.62, gaiter: [0.365, 0.492], band: 0.669, upperTop: 0.893, yoke: 0.893, lowerYoke: 0.762 };
/** The head tube and the stem in it stand this far behind the fork's axis. */
export const PLOVER_STEM = 0.03;

/**
 * The left half of the bars in their own frame, from the outer end of the grip in: back along the grip to its inner end (the fixed point your hand is
 * on), forward round the levers and back again to the clips behind the top yoke.
 */
export const PLOVER_BAR: readonly Vec3[] = [
  [0.340, 0.047, -0.079], [0.250, 0.052, -0.040], [0.195, 0.052, -0.016], [0.148, 0.046, -0.014], [0.092, 0.022, -0.050], [0.052, 0.015, -0.066], [0, 0.015, -0.066],
];
export const PLOVER_BARS = { grip: PLOVER_BAR[1] };

/** The saddle in stations from its nose back (z, half width, the skirt's foot, the top), and the two springs under its tail. */
export const PLOVER_SEAT = [
  { z: -0.086, w: 0.026, y0: 0.668, y1: 0.688 },
  { z: -0.115, w: 0.052, y0: 0.660, y1: 0.700 },
  { z: -0.175, w: 0.088, y0: 0.650, y1: 0.705 },
  { z: -0.245, w: 0.140, y0: 0.638, y1: 0.705 },
  { z: -0.305, w: 0.171, y0: 0.630, y1: 0.707 },
  { z: -0.350, w: 0.166, y0: 0.630, y1: 0.708 },
  { z: -0.376, w: 0.126, y0: 0.640, y1: 0.700 },
];
export const PLOVER_SADDLE_SPRING = { x: 0.082, y0: 0.535, y1: 0.648, z: -0.334, r: 0.025 };

/** The tank from its tail forward: z, the top, the half width and the underside. It is highest and widest just behind the head. */
export const PLOVER_TANK = {
  stations: [
    { z: -0.122, y1: 0.655, w: 0.050, y0: 0.618 },
    { z: -0.100, y1: 0.688, w: 0.078, y0: 0.613 },
    { z: -0.060, y1: 0.732, w: 0.102, y0: 0.611 },
    { z: -0.010, y1: 0.767, w: 0.120, y0: 0.613 },
    { z: 0.060, y1: 0.800, w: 0.133, y0: 0.617 },
    { z: 0.130, y1: 0.823, w: 0.139, y0: 0.622 },
    { z: 0.190, y1: 0.830, w: 0.138, y0: 0.630 },
    { z: 0.235, y1: 0.821, w: 0.129, y0: 0.641 },
    { z: 0.268, y1: 0.801, w: 0.107, y0: 0.663 },
    { z: 0.284, y1: 0.774, w: 0.070, y0: 0.692 },
  ],
  nose: [0, 0.734, 0.289],
  tail: [0, 0.634, -0.129],
  cap: { x: 0.062, z: 0.151 },
};
/** The cream panel's outline on the tank's left side, [z, y], a teardrop with its point to the back. */
export const PLOVER_PANEL: readonly (readonly [number, number])[] = [
  [0.225, 0.735], [0.221, 0.710], [0.205, 0.686], [0.175, 0.669], [0.130, 0.662], [0.050, 0.657], [-0.030, 0.652], [-0.047, 0.658], [-0.040, 0.674], [0.000, 0.700], [0.050, 0.723], [0.100, 0.746],
  [0.150, 0.764], [0.185, 0.768], [0.212, 0.757],
];

/** A mudguard as an arc about (y, z) from its foot forward: degrees round from straight up (forward positive), the crown's and the lip's radius, and the half width. */
export interface GuardArc { y: number; z: number; rows: readonly (readonly [deg: number, crown: number, lip: number, half: number])[] }
/** The front one, bolted to the shrouds, so it steers but doesn't rise: 11 cm over the tyre for the wheel to come up in. It is drawn in where the fork passes it. */
/* Between 65 and 15 degrees back it stands up to 2 cm further off the wheel than the photos have it: ours has 10 cm to rise in, back along the fork's slope. */
export const PLOVER_FRONT_FENDER: GuardArc = {
  y: 0.31, z: 0.655,
  rows: [
    [-103, 0.396, 0.328, 0.055], [-92, 0.400, 0.330, 0.058], [-80, 0.402, 0.335, 0.060], [-65, 0.4140, 0.342, 0.060], [-50, 0.4245, 0.349, 0.0565], [-38, 0.4310, 0.349, 0.0500], [-28, 0.4325, 0.346, 0.0500],
    [-15, 0.4305, 0.342, 0.0560], [0, 0.428, 0.340, 0.0610], [14, 0.426, 0.342, 0.0620], [25, 0.415, 0.352, 0.0610], [31, 0.412, 0.360, 0.0610],
  ],
};
/** The rear one, on the frame, down to just behind the engine at the front and with a flick at its tail. */
export const PLOVER_REAR_FENDER: GuardArc = {
  y: 0.325, z: -0.655,
  rows: [
    [-86, 0.396, 0.352, 0.046], [-78, 0.381, 0.331, 0.052], [-66, 0.378, 0.313, 0.052], [-52, 0.381, 0.294, 0.052], [-38, 0.396, 0.283, 0.052], [-25, 0.405, 0.279, 0.052], [-10, 0.405, 0.280, 0.052],
    [10, 0.400, 0.282, 0.052], [30, 0.394, 0.278, 0.052], [50, 0.377, 0.263, 0.052], [70, 0.361, 0.262, 0.052], [90, 0.354, 0.272, 0.052], [106, 0.360, 0.284, 0.050],
  ],
};
/** The curved plate along each side of the front one: from and to in degrees, and its inner and outer radius. */
export const PLOVER_FRONT_PLATE = { from: -24, to: 17, inner: 0.342, outer: 0.396 };

/** The frame, in runs of [z, y]: one tube from the head under the tank, a pair from there to the back; one down in front, parting into the cradle's two. */
export const PLOVER_FRAME = {
  x: 0.055,
  top: [[0.300, 0.800], [0.060, 0.680], [-0.090, 0.605]],
  seatStay: [[-0.090, 0.605], [-0.345, 0.500], [-0.600, 0.372], [-0.655, 0.310]], // to the top of the spring's column, whose lug has the axle in it
  downtube: [[0.322, 0.775], [0.248, 0.630], [0.198, 0.490], [0.142, 0.320]],
  cradle: [[0.142, 0.320], [0.085, 0.235], [0.010, 0.205], [-0.300, 0.202], [-0.480, 0.222], [-0.600, 0.245], [-0.655, 0.310]],
  head: [0.752, 0.876],
  post: [[-0.262, 0.532], [-0.288, 0.480], [-0.292, 0.202]], // the strut behind the toolbox, in the middle
};
/** The sprung back end's upright columns: the axle's lug slides up and down on each. */
export const PLOVER_PLUNGER = { x: 0.081, z: -0.600, y0: 0.198, y1: 0.425, r: 0.0150 };
export const PLOVER_CHAIN = { x: 0.0605, front: { y: 0.312, z: -0.100, r: 0.034 }, rearR: 0.074 };

/** The engine: one casing with the gearbox in it, a domed cover each side, and an iron barrel leaning a little forward under an alloy head. */
type Outline = readonly (readonly [number, number])[];
export const PLOVER_ENGINE: {
  half: number; case: Outline; barrel: { z: number; y0: number; lean: number; fins: number; gap: number }; head: number; plug: { up: number; back: number; lean: number };
  magneto: { x: number; y: number; z: number }; cover: Outline; primary: { z: number; y: number; long: number; high: number };
} = {
  half: 0.072, // the casing's half width between the covers
  case: [[0.112, 0.352], [0.090, 0.392], [0.030, 0.402], [-0.060, 0.398], [-0.140, 0.386], [-0.215, 0.360], [-0.240, 0.315], [-0.222, 0.268], [-0.150, 0.240], [0.000, 0.234], [0.070, 0.246], [0.108, 0.290]],
  barrel: { z: 0.030, y0: 0.392, lean: 0.13, fins: 9, gap: 0.0118 },
  head: 0.112, // up the barrel's axis to the joint
  plug: { up: 0.146, back: -0.030, lean: -0.62 },
  magneto: { x: 0.087, y: 0.320, z: 0.022 }, // the points' plate, on the crank's end behind the left-hand cover
  cover: [[0.093, 0.335], [0.085, 0.365], [0.060, 0.390], [0.020, 0.399], [-0.030, 0.386], [-0.090, 0.356], [-0.138, 0.331], [-0.157, 0.311], [-0.146, 0.291], [-0.100, 0.268], [-0.040, 0.252], [0.020, 0.246], [0.064, 0.261], [0.088, 0.296]],
  primary: { z: -0.080, y: 0.324, long: 0.158, high: 0.071 }, // the right-hand egg, the clutch behind it and the kickstart's shaft through its back
};

/** The carb in the middle behind the barrel, its bowl on the left with the tickler on it, and the round filter behind it with the strangler at its right. */
export const PLOVER_CARB = { x: -0.004, y: 0.455, z: -0.043, bowl: [0.022, 0.440, -0.043], filter: { z: -0.084, r: 0.037 }, choke: -0.060 };

/** The fuel tap on the tank's underside at the back, on the left, its pipe down to the bowl. */
export const PLOVER_TAP = { pos: [0.040, 0.590, -0.074] };

/** The exhaust: out of the barrel's front on the right, round and down, back along the frame to a flat silencer with a fishtail. */
export const PLOVER_EXHAUST = {
  path: [[-0.028, 0.446, 0.092], [-0.044, 0.432, 0.132], [-0.078, 0.372, 0.178], [-0.106, 0.300, 0.170], [-0.120, 0.246, 0.112], [-0.121, 0.231, 0.030], [-0.121, 0.231, -0.100], [-0.125, 0.236, -0.275]],
  radii: [0.0165, 0.0165],
  can: { from: [-0.125, 0.236, -0.265], to: [-0.146, 0.276, -0.750], r0: 0.021, r1: 0.055 },
  /** The silencer's stations back along it: z, its middle's x and y, and its half width and half height. */
  body: [
    [-0.265, -0.1250, 0.236, 0.0205, 0.0205], [-0.330, -0.1270, 0.238, 0.0250, 0.0270], [-0.420, -0.1300, 0.243, 0.0300, 0.0410], [-0.520, -0.1350, 0.250, 0.0335, 0.0530], [-0.600, -0.1390, 0.256, 0.0330, 0.0600],
    [-0.650, -0.1410, 0.261, 0.0285, 0.0605], [-0.688, -0.1430, 0.266, 0.0170, 0.0530], [-0.716, -0.1445, 0.270, 0.0095, 0.0480], [-0.750, -0.1460, 0.276, 0.0080, 0.0560],
  ],
};

/** The front brake's bare wire, up from the drum's arm on the fork's slope: the arm's end, where the cable stops, and how far up inside it the wire goes. */
export const PLOVER_BRAKE_WIRE: { arm: Vec3; stop: Vec3; top: Vec3 } = { arm: [0.044, 0.402, 0.5912], stop: [0.044, 0.500, 0.5349], top: [0.044, 0.506, 0.5314] };

/** The kickstart on the shaft through the primary cover: it stands up at rest and swings down and back, and its foot lies back over the silencer. */
export const PLOVER_KICK = { x: -0.127, y: 0.323, z: -0.185, up: [-0.054, 0.133, -0.030], restAngle: 0, sweep: -1.35, foot: 0.076 };

/** How far the wheels go up against the body with the bike stood on them, as it is parked: it is drawn with its springs hanging (tests/ploverStand.test.js holds it to the physics). */
export const PLOVER_STOOD = 0.068;
/**
 * The centre stand, off two photos of it down: two legs on a pivot under the frame, a bar across them and a foot curled out at the end of each. `lean` is how
 * far past upright its legs go forward when it is down, and `up` how far back from upright when it is folded, radians. The real one lifts a wheel; ours is
 * parked with its springs down, 7 cm lower, so `long` (the pivot to the middle of a foot) is what reaches the ground there, a third shorter than the real leg.
 */
const [PIVOT_Y, STAND_LEAN, STAND_R] = [0.183, 0.285, 0.0100];
export const PLOVER_STAND = { y: PIVOT_Y, z: -0.088, lean: STAND_LEAN, up: 1.31, r: STAND_R, long: (PIVOT_Y - PLOVER_STOOD) / Math.cos(STAND_LEAN) - STAND_R, foot: 0.112 };

/** The foot rests' rubbers (fixed points: the real ones are 9 cm lower, under the engine), and the marks your soles go on. */
export const PLOVER_PEGS = { x: 0.19, y: 0.29, z: -0.12, r: 0.0165, long: 0.092 };
/** The toolbox on the right under the saddle's nose, [z, y] of its middle, its size and how far out its lid is. */
export const PLOVER_TOOLBOX = { z: -0.172, y: 0.466, w: 0.122, h: 0.150, x: -0.096, deep: 0.056 };
export const PLOVER_HORN = { x: 0.099, y: 0.462, z: -0.276, r: 0.044 };

/** The headlamp: its middle's height, where its rim stands, and its shell from the back forward as [radius, z]. */
export const PLOVER_LAMP = {
  y: 0.872, rimZ: 0.534, r: 0.077,
  shell: [[0.0001, 0.360], [0.0220, 0.364], [0.0450, 0.383], [0.0620, 0.414], [0.0705, 0.455], [0.0740, 0.500], [0.0740, 0.526]],
};

/** The carrier over the rear mudguard, a flat frame of rod, and the tail: the lamp on top of its black plate, which leans with its foot out. */
export const PLOVER_CARRIER = { front: [-0.395, 0.722], rear: [-0.812, 0.752], w: 0.094 };
export const PLOVER_TAIL: { lamp: Vec3; plate: Vec3; lean: number } = { lamp: [0, 0.606, -1.004], plate: [0, 0.487, -1.030], lean: 0.27 };

/** The rider's and the camera's places (the camera's eyes are 0.79 m above the seat's anchor, as on the other bikes); a girl sits `drop` below the anchor, on the saddle. */
export const PLOVER_RIDER = { y: 0.8, z: -0.24, camera: 1.59, drop: 0.062 };
