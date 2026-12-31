// After a Yamaha AG200.
// The farm bike's numbers (#75, built again from photos in #2339): the Ridgeback Shepherd 200, the shepherd's trail bike: a slab-sided tank, a seat that
// dips and rises to a hump, a high mudguard and a flap at each end, tubular racks front and back, a loop of tube round each lever, a small air-cooled
// single, a black pipe up the right under a pierced guard, the chain shut in a case, and a stand each side. The points were marked in photos of one
// machine, met in space, and brought to the game's size by the wheelbase (1.33 m to a real 1.345). Every point is in the model's own frame (ground at
// y 0, +z forward, +x the rider's left, so the right-hand side with the kickstart and exhaust is -x). Pure numbers, no materials, so a test can check them.

import type { Vec3 } from './detail/moulded.ts';

type Outline = readonly (readonly [number, number])[];

/** The wheels (the layout in shepherdModel.ts has the same z): a 21 inch spoked front and an 18 inch rear, both knobbly, about 0.335 m out. */
export const AG_WHEELS = { radius: 0.335, frontZ: 0.68, rearZ: -0.65, width: 0.09, rim: 0.272, rimRear: 0.236 };

/**
 * The forks lean back 24 degrees from the front axle (tan 0.45), so the fork's axis at height y is at z = forkZ(y). The real one's are 7 cm further back, with the
 * axle on the front of them: ours cross the upright axis the bars turn about, which is where the hands are.
 */
export const AG_RAKE = 0.45;
export const forkZ = (y: number): number => AG_WHEELS.frontZ - AG_RAKE * (y - AG_WHEELS.radius);

/** The bars' group origin, which is also the steering axis the whole front end turns about (on the fork's axis). */
export const AG_BARS_AT: Vec3 = [0, 1.0, forkZ(1.0)];

/** The fork: silver lower legs, rubber gaiters, chrome stanchions, and the two yokes, by their heights; the head tube stands this far behind it. */
export const AG_FORK = { x: 0.086, lowerTop: 0.64, gaiter: [0.592, 0.806], yoke: 0.968, lowerYoke: 0.838, upperTop: 0.985, stem: 0.036 };

/** The left half of the bars in their own frame: from the outer end of the grip, through its inner end (a fixed point), in and down to the clamps. */
export const AG_BAR: readonly Vec3[] = [
  [0.420, 0.075, -0.070], [0.300, 0.060, -0.030], [0.210, 0.052, -0.004], [0.120, 0.014, 0.002], [0.066, -0.010, -0.006], [0, -0.010, -0.006],
];
export const AG_BARS = { grip: AG_BAR[1], brace: { x: 0.172, y: 0.060, z: 0.018 } };

/** The seat in stations from its nose back: z, half width, the skirt's foot, the top. It dips under you and rises to a hump behind. */
export const AG_SEAT = [
  { z: -0.112, w: 0.066, y0: 0.712, y1: 0.806 },
  { z: -0.150, w: 0.084, y0: 0.700, y1: 0.814 },
  { z: -0.220, w: 0.101, y0: 0.688, y1: 0.815 },
  { z: -0.300, w: 0.122, y0: 0.671, y1: 0.8145 },
  { z: -0.380, w: 0.142, y0: 0.656, y1: 0.829 },
  { z: -0.440, w: 0.154, y0: 0.661, y1: 0.851 },
  { z: -0.500, w: 0.158, y0: 0.689, y1: 0.874 },
  { z: -0.548, w: 0.157, y0: 0.727, y1: 0.886 },
  { z: -0.582, w: 0.148, y0: 0.766, y1: 0.881 },
  { z: -0.604, w: 0.124, y0: 0.800, y1: 0.858 },
];
/** Which of the seat's stations, counted from its tail, her half of it ends at. */
export const AG_SEAT_SPLIT = 5;
/** The strap across the seat for her hands (fixed points). */
export const AG_STRAP = { z: -0.4, y: 0.839, half: 0.1 };

/** The tank from its tail forward: z, the top, the half width, the height it is widest at, the underside, and the roof of the tunnel under it where the frame's top tube comes out. */
export const AG_TANK: { stations: readonly { z: number; y1: number; w: number; mid: number; y0: number; roof?: number }[]; cap: { x: number; z: number; r: number } } = {
  stations: [
    { z: -0.142, y1: 0.806, w: 0.090, mid: 0.752, y0: 0.703 },
    { z: -0.108, y1: 0.846, w: 0.106, mid: 0.770, y0: 0.700 },
    { z: -0.060, y1: 0.882, w: 0.120, mid: 0.785, y0: 0.706 },
    { z: 0.000, y1: 0.914, w: 0.132, mid: 0.798, y0: 0.722 },
    { z: 0.060, y1: 0.942, w: 0.139, mid: 0.808, y0: 0.726 },
    { z: 0.125, y1: 0.959, w: 0.141, mid: 0.815, y0: 0.708 },
    { z: 0.180, y1: 0.962, w: 0.136, mid: 0.820, y0: 0.702, roof: 0.780 },
    { z: 0.216, y1: 0.950, w: 0.128, mid: 0.826, y0: 0.716, roof: 0.862 },
    { z: 0.240, y1: 0.920, w: 0.110, mid: 0.832, y0: 0.750, roof: 0.871 },
    { z: 0.250, y1: 0.886, w: 0.082, mid: 0.836, y0: 0.786, roof: 0.874 },
  ],
  cap: { x: 0.030, z: 0.098, r: 0.038 },
};

/** A cover under the seat, on the left: its outline [z, y, x] from its front top corner round by its foot to the point at the back. */
export const AG_PANEL: { top: readonly Vec3[]; foot: readonly Vec3[] } = {
  top: [[0.094, 0.700, -0.138], [0.112, 0.690, -0.210], [0.136, 0.675, -0.300], [0.155, 0.662, -0.385], [0.160, 0.655, -0.414]],
  foot: [[0.117, 0.541, -0.174], [0.130, 0.549, -0.225], [0.146, 0.563, -0.300], [0.156, 0.583, -0.366], [0.160, 0.636, -0.410]],
};

/** A mudguard by its middle line from its foot or front on, [z, y], with its half width and how far its edge hangs. */
export type GuardRow = readonly [z: number, y: number, half: number, drop: number];
/** The high front one, bolted under the lower yoke, so it turns with the bars and the wheel comes up under it. It is drawn in where the legs pass it. */
export const AG_FRONT_FENDER: readonly GuardRow[] = [
  [0.234, 0.468, 0.044, 0.014], [0.243, 0.530, 0.052, 0.022], [0.262, 0.600, 0.056, 0.026], [0.296, 0.672, 0.056, 0.028], [0.342, 0.740, 0.054, 0.028], [0.396, 0.795, 0.052, 0.026],
  [0.455, 0.829, 0.052, 0.024], [0.505, 0.847, 0.054, 0.026], [0.560, 0.857, 0.070, 0.036], [0.625, 0.857, 0.080, 0.044], [0.664, 0.8505, 0.081, 0.045], [0.700, 0.840, 0.082, 0.045], [0.736, 0.8245, 0.081, 0.043], [0.770, 0.805, 0.080, 0.040],
  [0.804, 0.783, 0.081, 0.035],
  [0.835, 0.757, 0.081, 0.030], [0.880, 0.714, 0.077, 0.020], [0.898, 0.692, 0.068, 0.012], [0.905, 0.683, 0.052, 0.006],
];
/** The black flap on its foot, and the one behind the back wheel: from the top down, [z, y] and the half width. */
export const AG_FRONT_FLAP = [[0.2465, 0.494, 0.032], [0.2425, 0.452, 0.040], [0.2360, 0.416, 0.064], [0.2235, 0.350, 0.080], [0.2175, 0.288, 0.088], [0.2160, 0.256, 0.076], [0.2160, 0.240, 0.050]] as const;
export const AG_REAR_FLAP = [[-0.949, 0.724, 0.062], [-0.971, 0.692, 0.068], [-1.006, 0.650, 0.084], [-1.060, 0.560, 0.094], [-1.118, 0.444, 0.098], [-1.136, 0.410, 0.092]] as const;
/** The rear one, on the frame, from under the seat to the tail. */
export const AG_REAR_FENDER: readonly GuardRow[] = [
  [-0.440, 0.742, 0.080, 0.030], [-0.540, 0.796, 0.092, 0.036], [-0.640, 0.822, 0.094, 0.040], [-0.750, 0.820, 0.094, 0.044], [-0.840, 0.809, 0.092, 0.048], [-0.898, 0.788, 0.088, 0.048], [-0.940, 0.748, 0.082, 0.040], [-0.974, 0.704, 0.072, 0.024],
];

/** The frame, each run a list of [z, y]: one tube back under the tank, a pair of rails to the tail, the tubes down to the swing arm's pivot and it back to the axle, and one down in front. */
export const AG_FRAME = {
  x: 0.074,
  top: [[0.300, 0.870], [0.100, 0.800], [-0.130, 0.700]],
  seatRail: [[-0.130, 0.700], [-0.450, 0.722], [-0.860, 0.776]],
  seatStay: [[-0.130, 0.700], [-0.190, 0.500], [-0.240, 0.360], [-0.650, 0.335]],
  brace: [[-0.250, 0.372], [-0.330, 0.500], [-0.430, 0.640], [-0.530, 0.728]],
  downtube: [[0.284, 0.830], [0.203, 0.590], [0.158, 0.430]],
  cradle: [[0.158, 0.430], [0.190, 0.380], [0.150, 0.284], [-0.060, 0.274], [-0.190, 0.300]], // the bright tubes the engine sits behind, bolted to its foot
  head: [0.835, 0.955],
};

/** The swing arm: from its pivot [z, y] to the axle, with a stay from there up to the spring. */
export const AG_SWINGARM = { x: 0.103, w: 0.022, h: 0.046, pivot: [-0.240, 0.365], axle: [-0.650, 0.335], brace: [-0.364, 0.574] };
/** The single spring under the seat, from the top of the arm's stays forward and up to the frame. */
export const AG_SHOCK = { bottom: [-0.292, 0.618], top: [-0.176, 0.680] };
/** The case the chain runs in, on the left, [z, y], and the rubber bellows between it and the engine. */
export const AG_CHAIN = { x: 0.0665, front: { y: 0.352, z: -0.170, r: 0.030 }, rearR: 0.078 };
export const AG_CHAINCASE: Outline = [
  [-0.330, 0.462], [-0.420, 0.470], [-0.560, 0.468], [-0.625, 0.460], [-0.676, 0.443], [-0.713, 0.416], [-0.738, 0.383], [-0.749, 0.345], [-0.746, 0.307], [-0.729, 0.273], [-0.700, 0.246], [-0.664, 0.231], [-0.630, 0.226], [-0.520, 0.236], [-0.400, 0.254], [-0.330, 0.268],
];

/** The engine: the case with a cover each side, and a finned barrel leaning a little forward. */
export const AG_ENGINE: {
  half: number; case: Outline; right: Outline; left: Outline; cylinder: { y: number; z: number; lean: number; fins: number; gap: number };
  clutch: { x: number; y: number; z: number; r: number }; generator: { x: number; y: number; z: number; r: number }; sprocket: { x: number; y: number; z: number; r: number };
} = {
  half: 0.078,
  case: [[0.104, 0.440], [0.090, 0.492], [0.050, 0.520], [-0.040, 0.524], [-0.110, 0.496], [-0.176, 0.440], [-0.196, 0.390], [-0.180, 0.326], [-0.120, 0.298], [0.020, 0.292], [0.070, 0.316], [0.100, 0.376]],
  right: [[0.058, 0.430], [0.052, 0.486], [0.020, 0.512], [-0.050, 0.514], [-0.110, 0.496], [-0.148, 0.452], [-0.160, 0.400], [-0.146, 0.346], [-0.100, 0.314], [-0.010, 0.306], [0.036, 0.338]],
  left: [[0.098, 0.430], [0.080, 0.478], [0.040, 0.500], [-0.030, 0.490], [-0.110, 0.462], [-0.170, 0.432], [-0.176, 0.370], [-0.140, 0.332], [-0.040, 0.318], [0.050, 0.330], [0.088, 0.374]],
  cylinder: { y: 0.518, z: 0.034, lean: 0.11, fins: 9, gap: 0.0135 },
  clutch: { x: -0.131, y: 0.412, z: -0.070, r: 0.078 }, // the round boss of the right-hand cover
  generator: { x: 0.128, y: 0.404, z: 0.022, r: 0.060 }, // and of the left-hand one
  sprocket: { x: 0.0665, y: 0.352, z: -0.170, r: 0.030 },
};

/** The carb behind the barrel, its choke plunger and the fuel tap under the tank on the left. */
export const AG_CARB = { x: 0.0, y: 0.612, z: -0.082, r: 0.022, len: 0.074 };
export const AG_TAP = { pos: [0.064, 0.690, -0.012] };

/** The exhaust: out of the front of the head, down round the right of the frame's tube, back up along the engine and into a silencer slung under the rack. */
export const AG_EXHAUST: { path: readonly Vec3[]; r: number; can: { from: Vec3; to: Vec3; r0: number; r1: number }; shield: { from: Vec3; to: Vec3 } } = {
  path: [[-0.030, 0.612, 0.112], [-0.046, 0.606, 0.150], [-0.078, 0.560, 0.180], [-0.106, 0.496, 0.182], [-0.122, 0.452, 0.150], [-0.130, 0.462, 0.100], [-0.134, 0.500, 0.036], [-0.118, 0.547, -0.056], [-0.080, 0.576, -0.140], [-0.080, 0.588, -0.240], [-0.106, 0.599, -0.330], [-0.142, 0.624, -0.420]],
  r: 0.0185,
  can: { from: [-0.142, 0.624, -0.410], to: [-0.166, 0.734, -0.868], r0: 0.040, r1: 0.044 },
  shield: { from: [-0.134, 0.470, 0.088], to: [-0.128, 0.556, -0.072] }, // the pierced strip over the pipe beside the engine
};

/** The kickstart on the right behind the clutch: it stands up at rest and swings back and down. */
export const AG_KICK = { x: -0.140, y: 0.372, z: -0.158, restAngle: 0, sweep: -1.45 };

/** The foot rests: the rider's (fixed points) and the passenger's pair, up and ahead of her so she sits with her knees bent. The real one carries nobody and has none. */
export const AG_PEGS = { x: 0.2, y: 0.33, z: -0.06 };
export const AG_PILLION_PEGS = { x: 0.2, y: 0.48, z: -0.375 };
/** What hers hang on, the left's: two arms from the frame's back tube out and down to the peg's inner end, behind the kickstart's swing. */
export const AG_PILLION_HANGER: { r: number; arms: readonly (readonly [Vec3, Vec3])[] } = {
  r: 0.0085, arms: [[[0.124, 0.492, -0.325], [0.165, 0.476, -0.375]], [[0.118, 0.545, -0.362], [0.165, 0.476, -0.375]]],
};
/**
 * The two stands, one a side, each on a pivot under the swing arm's: where its foot is folded back along the arm, and how far out and forward of the pivot it is
 * when it is down. The real one leans the bike over on whichever is down; ours is parked upright, so both are, and shorter, as its springs are down too.
 */
export const AG_STAND: { pivot: Vec3; folded: Vec3; down: { x: number; z: number }; r: number } = { pivot: [0.104, 0.276, -0.216], folded: [0.176, 0.342, -0.520], down: { x: 0.232, z: -0.196 }, r: 0.0105 };

/** The racks: a loop of tube each side of the back wheel with a flat frame inside them, and a small one round the headlamp (these in the model's frame, wheels straight). */
export const AG_REAR_RACK: { side: readonly Vec3[]; under: readonly Vec3[]; inner: { x: number; y: number; z0: number; z1: number; bars: readonly number[] } } = {
  side: [[0.135, 0.747, -0.602], [0.150, 0.850, -0.612], [0.164, 0.882, -0.660], [0.214, 0.888, -0.930], [0.196, 0.888, -1.018], [0, 0.888, -1.026]],
  under: [[0.135, 0.747, -0.602], [0.160, 0.764, -0.760], [0.172, 0.784, -0.912], [0.170, 0.822, -0.960], [0.146, 0.888, -1.021]],
  inner: { x: 0.100, y: 0.904, z0: -0.640, z1: -1.010, bars: [-0.745, -0.915] },
};
export const AG_FRONT_RACK = { y: 1.092, front: { x: 0.076, z: 0.592 }, back: { x: 0.104, z: 0.452 }, foot: [0.094, 0.868, 0.462] };

/** The headlamp: its middle's height, where its rim stands and its radius; the front indicators beside it. */
export const AG_LAMP = { y: 0.968, rimZ: 0.520, r: 0.0850 };
export const AG_FRONT_INDICATOR: Vec3 = [0.168, 1.026, 0.464];
/** The tail: the lamp's middle, and an indicator each side of it. */
export const AG_TAIL: { y: number; z: number; indicator: Vec3 } = { y: 0.796, z: -0.984, indicator: [0.209, 0.806, -0.978] };

/** The rider's and the camera's places (the camera's eyes are 0.79 m above the seat's anchor, as on the other bikes), and the passenger's; she sits on the front of the hump, `up` and `forward` of her anchor, going down its `slope` as she slides up to who is in front, and side-saddle on the top of it, slid towards the side her legs are, her feet `feet` out past the pegs and the silencer; astride her knees go `knees` out, clear of its sides. */
export const AG_RIDER = { y: 0.835, z: -0.12, camera: 1.625 };
export const AG_PILLION = { y: 0.84, z: -0.55, camera: 1.63, up: 0.014, forward: 0.085, slope: 0.26, side: { forward: 0.02, across: 0.11 }, feet: 0.41, knees: 0.2 };
