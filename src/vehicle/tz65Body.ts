// After a Yamaha YZ65.
import type { Net } from './detail/plastics.ts';
import type { Vec3 } from './detail/moulded.ts';

// The mini moto's numbers (TODO 94, #2338): the Tamura TZ 65, a child's motocross bike, measured off photos of a real one: points marked in eight photos
// of the same press machine and met in space, in the real one's own metres (x out to the rider's left, y up from the ground, z forward from the back
// axle). `real` brings them into the model: the game's wheelbase is 1.05 m for the real 1.14, so everything is 0.921 of the real one, and z 0 is moved
// to our back axle. Its forks lean to our steering column, which stands where the hands are, 12 cm further forward than the real one's. Pure numbers,
// no materials, so a test can check them.

/** The game's length for one of the real one's, by the wheelbase: 1.05 m for 1.14. */
export const TZ_SCALE = 0.921;
/** A point of the real one in the model's frame. */
export const real = ([x, y, z]: Vec3): Vec3 => [x * TZ_SCALE, y * TZ_SCALE, z * TZ_SCALE - 0.47];
const realNet = (net: Net): Vec3[][] => net.map((row) => row.map(real));
/** Points of a side view of the real one, [z, y] in the model's frame. */
const side = (points: readonly (readonly [number, number])[]): [number, number][] => points.map(([z, y]) => [z * TZ_SCALE - 0.47, y * TZ_SCALE]);

/** The wheels (the layout in miniMotoModel.ts has the same z): a 14 inch front and a 12 inch rear, both knobbly. */
export const TZ_WHEELS = { radius: 0.22, frontZ: 0.58, rearZ: -0.47, front: 0.075, rear: 0.09, rimFront: 0.155, rimRear: 0.145 };

/** The steering leans back 25 degrees from the front axle. The fork's legs stand `behind` this line, as the axle is carried ahead of them. */
export const TZ_RAKE = 0.4665;
export const forkZ = (y: number): number => TZ_WHEELS.frontZ - TZ_RAKE * (y - TZ_WHEELS.radius);

/** The bars' group origin, which is also the steering axis the whole front end turns about (a fixed point). */
export const TZ_BARS_AT = [0, 0.84, 0.34];

/** The fork: the legs' spread, how far behind the axle's line they are, the chrome lower legs' top, the gold upper tubes' ends and the two clamps. */
export const TZ_FORK = { x: 0.0855, behind: 0.024, lowerTop: 0.50, upperBottom: 0.430, upperTop: 0.806, lowerClamp: 0.622, upperClamp: 0.788 };
/** The middle of a fork leg at height y. */
export const legZ = (y: number): number => forkZ(y) - TZ_FORK.behind;

/** The front mudguard, its left half: up behind the wheel between the legs, over between the clamps and out to its tip. Rows from the foot to the tip, from the middle out. */
export const FENDER: Net = realNet([
  [[0, 0.458, 0.784], [0.034, 0.459, 0.786], [0.050, 0.462, 0.791], [0.054, 0.465, 0.797]],
  [[0, 0.500, 0.787], [0.035, 0.500, 0.790], [0.056, 0.499, 0.807], [0.060, 0.497, 0.822]],
  [[0, 0.550, 0.793], [0.035, 0.550, 0.797], [0.059, 0.548, 0.826], [0.063, 0.546, 0.851]],
  [[0, 0.620, 0.806], [0.035, 0.619, 0.811], [0.061, 0.615, 0.851], [0.065, 0.609, 0.889]],
  [[0, 0.640, 0.852], [0.036, 0.640, 0.855], [0.062, 0.654, 0.880], [0.066, 0.636, 0.912]],
  [[0, 0.650, 0.920], [0.038, 0.651, 0.920], [0.064, 0.684, 0.924], [0.070, 0.660, 0.938]],
  [[0, 0.734, 0.962], [0.041, 0.729, 0.962], [0.080, 0.713, 0.966], [0.088, 0.670, 0.971]],
  [[0, 0.729, 1.032], [0.042, 0.723, 1.032], [0.086, 0.710, 1.032], [0.093, 0.685, 1.032]],
  [[0, 0.723, 1.104], [0.040, 0.716, 1.104], [0.080, 0.703, 1.104], [0.086, 0.691, 1.104]],
  [[0, 0.710, 1.170], [0.036, 0.704, 1.170], [0.070, 0.693, 1.168], [0.076, 0.684, 1.166]],
  [[0, 0.684, 1.236], [0.031, 0.679, 1.235], [0.058, 0.669, 1.230], [0.063, 0.661, 1.228]],
  [[0, 0.657, 1.289], [0.026, 0.655, 1.287], [0.046, 0.650, 1.278], [0.050, 0.645, 1.274]],
]);

/** The front number board, its left half, from its top down and from the middle out. Ours stands a little steeper than the real one's, ahead of a column further forward. */
export const PLATE: Net = realNet(([
  [[0, 0.922, 0.853], [0.050, 0.920, 0.847], [0.087, 0.912, 0.829]],
  [[0, 0.900, 0.868], [0.057, 0.898, 0.858], [0.104, 0.893, 0.834]],
  [[0, 0.840, 0.900], [0.060, 0.839, 0.888], [0.112, 0.836, 0.855]],
  [[0, 0.780, 0.928], [0.055, 0.780, 0.916], [0.100, 0.778, 0.886]],
  [[0, 0.735, 0.946], [0.045, 0.735, 0.937], [0.076, 0.736, 0.916]],
  [[0, 0.710, 0.952], [0.034, 0.712, 0.946], [0.054, 0.717, 0.932]],
] satisfies Net).map((row) => row.map(([x, y, z]): Vec3 => [x, y, z + 0.023 + ((y - 0.71) / 0.212) * 0.062])));

/** The left shroud's upper wing, a fold from under the seat to the sharp front tip: rows from the tail forward, from the edge along the tank down to the fold. */
export const WING: Net = realNet([
  [[0.069, 0.716, 0.431], [0.070, 0.7145, 0.430], [0.071, 0.713, 0.429]],
  [[0.072, 0.738, 0.505], [0.078, 0.724, 0.500], [0.082, 0.710, 0.497]],
  [[0.071, 0.768, 0.590], [0.089, 0.739, 0.585], [0.100, 0.708, 0.580]],
  [[0.069, 0.796, 0.672], [0.108, 0.754, 0.668], [0.130, 0.706, 0.660]],
  [[0.098, 0.783, 0.728], [0.137, 0.752, 0.722], [0.160, 0.706, 0.715]],
  [[0.132, 0.755, 0.785], [0.164, 0.735, 0.777], [0.183, 0.707, 0.765]],
  [[0.163, 0.727, 0.834], [0.178, 0.718, 0.828], [0.187, 0.706, 0.820]],
  [[0.184, 0.706, 0.871], [0.185, 0.7055, 0.871], [0.186, 0.705, 0.871]],
]);
/** Where the lower panel leaves the wing: its row there. */
export const WING_FORK = 5;

const LOBE: Net = [
  [[0.101, 0.668, 0.627], [0.102, 0.661, 0.624], [0.102, 0.655, 0.627]],
  [[0.123, 0.685, 0.652], [0.126, 0.667, 0.650], [0.124, 0.645, 0.655]],
  [[0.140, 0.691, 0.680], [0.144, 0.664, 0.678], [0.139, 0.634, 0.690]],
];
/** The left shroud's lower panel beside the radiator: from the lobe it is bolted by to the tip, from the wing down. */
export const LOWER_LEFT: Net = realNet([
  ...LOBE,
  [[0.149, 0.693, 0.700], [0.150, 0.610, 0.702], [0.135, 0.523, 0.704]],
  [[0.166, 0.700, 0.732], [0.166, 0.628, 0.733], [0.151, 0.553, 0.735]],
  [[0.183, 0.707, 0.765], [0.180, 0.650, 0.765], [0.167, 0.586, 0.765]],
  [[0.187, 0.706, 0.820], [0.187, 0.678, 0.820], [0.183, 0.646, 0.818]],
  [[0.186, 0.705, 0.871], [0.186, 0.7045, 0.871], [0.185, 0.704, 0.871]],
]);
/** The right one's, drawn on the left: a short tail only, as there is no radiator on that side. */
export const LOWER_RIGHT: Net = realNet([
  ...LOBE,
  [[0.149, 0.693, 0.700], [0.152, 0.662, 0.705], [0.150, 0.626, 0.716]],
  [[0.166, 0.700, 0.732], [0.168, 0.663, 0.738], [0.166, 0.622, 0.748]],
  [[0.183, 0.707, 0.765], [0.183, 0.664, 0.768], [0.180, 0.621, 0.770]],
  [[0.187, 0.706, 0.820], [0.187, 0.678, 0.820], [0.184, 0.650, 0.820]],
  [[0.186, 0.705, 0.871], [0.186, 0.7045, 0.871], [0.185, 0.704, 0.871]],
]);
/** The bolt through each lobe. */
export const LOBE_BOLT: Vec3 = real([0.126, 0.667, 0.655]);

/** The black tank, its left half: rows from under the seat to its nose, from the ridge down the side, out over the shoulder under the shroud and in underneath. */
export const TANK: Net = realNet([
  [[0, 0.718, 0.392], [0.040, 0.714, 0.392], [0.064, 0.704, 0.390], [0.083, 0.694, 0.388], [0.087, 0.684, 0.387], [0.075, 0.668, 0.392], [0.030, 0.664, 0.396]],
  [[0, 0.745, 0.480], [0.040, 0.738, 0.480], [0.062, 0.722, 0.480], [0.101, 0.703, 0.470], [0.105, 0.684, 0.468], [0.097, 0.650, 0.474], [0.040, 0.643, 0.480]],
  [[0, 0.772, 0.560], [0.040, 0.762, 0.560], [0.060, 0.738, 0.560], [0.107, 0.705, 0.560], [0.108, 0.690, 0.560], [0.101, 0.649, 0.560], [0.040, 0.642, 0.560]],
  [[0, 0.812, 0.630], [0.042, 0.803, 0.630], [0.060, 0.772, 0.630], [0.107, 0.704, 0.636], [0.106, 0.688, 0.638], [0.099, 0.650, 0.632], [0.040, 0.644, 0.630]],
  [[0, 0.832, 0.676], [0.048, 0.824, 0.676], [0.059, 0.790, 0.678], [0.083, 0.704, 0.690], [0.083, 0.690, 0.692], [0.077, 0.655, 0.684], [0.040, 0.650, 0.680]],
  [[0, 0.829, 0.724], [0.040, 0.820, 0.724], [0.051, 0.780, 0.728], [0.061, 0.712, 0.730], [0.061, 0.698, 0.730], [0.053, 0.680, 0.726], [0.034, 0.676, 0.724]],
  [[0, 0.802, 0.752], [0.028, 0.796, 0.752], [0.038, 0.770, 0.752], [0.041, 0.728, 0.748], [0.040, 0.716, 0.746], [0.033, 0.706, 0.742], [0.022, 0.704, 0.740]],
]);
/** Its cap, a fat black one with a ribbed skirt, and how wide it is. */
export const TZ_CAP = { at: real([0, 0.832, 0.675]), r: 0.033, h: 0.021 };

/** The seat's cover, its left half: rows from the back to the nose, from the middle out over its edge and down its gripping side to the bodywork. */
export const SEAT: Net = realNet([
  [[0, 0.793, 0.047], [0.041, 0.791, 0.047], [0.069, 0.783, 0.053], [0.083, 0.762, 0.108], [0.088, 0.733, 0.168]],
  [[0, 0.784, 0.110], [0.042, 0.782, 0.110], [0.072, 0.772, 0.115], [0.086, 0.752, 0.158], [0.091, 0.724, 0.205]],
  [[0, 0.774, 0.190], [0.042, 0.772, 0.190], [0.072, 0.761, 0.192], [0.086, 0.742, 0.220], [0.091, 0.719, 0.255]],
  [[0, 0.765, 0.300], [0.042, 0.763, 0.300], [0.070, 0.751, 0.300], [0.083, 0.735, 0.315], [0.088, 0.715, 0.330]],
  [[0, 0.764, 0.420], [0.041, 0.762, 0.420], [0.067, 0.749, 0.420], [0.078, 0.731, 0.425], [0.081, 0.711, 0.428]],
  [[0, 0.781, 0.520], [0.040, 0.779, 0.520], [0.064, 0.765, 0.520], [0.073, 0.747, 0.515], [0.074, 0.730, 0.508]],
  [[0, 0.806, 0.590], [0.038, 0.803, 0.590], [0.060, 0.788, 0.590], [0.068, 0.772, 0.584], [0.068, 0.757, 0.574]],
  [[0, 0.825, 0.634], [0.034, 0.821, 0.634], [0.055, 0.806, 0.634], [0.062, 0.793, 0.630], [0.062, 0.780, 0.622]],
]);

/** The rear mudguard, its left half: rows from its tip in under the seat, from the middle over a rib to its edge and down its side. */
export const TAIL: Net = realNet([
  [[0, 0.782, -0.197], [0.012, 0.782, -0.197], [0.028, 0.780, -0.194], [0.043, 0.776, -0.184], [0.045, 0.770, -0.181]],
  [[0, 0.786, -0.110], [0.019, 0.790, -0.110], [0.036, 0.787, -0.110], [0.060, 0.781, -0.110], [0.067, 0.764, -0.103]],
  [[0, 0.786, -0.030], [0.029, 0.791, -0.030], [0.046, 0.787, -0.030], [0.070, 0.780, -0.030], [0.083, 0.750, -0.018]],
  [[0, 0.785, 0.046], [0.034, 0.789, 0.046], [0.050, 0.785, 0.046], [0.071, 0.777, 0.052], [0.090, 0.728, 0.075]],
  [[0, 0.768, 0.110], [0.034, 0.770, 0.110], [0.050, 0.766, 0.110], [0.071, 0.757, 0.116], [0.091, 0.717, 0.168]],
  [[0, 0.755, 0.200], [0.034, 0.755, 0.200], [0.050, 0.752, 0.200], [0.070, 0.742, 0.206], [0.086, 0.712, 0.230]],
]);

/** The left number board under the seat: rows from its back tip forward to the point of the wedge along the seat, from the top down. */
export const BOARD_LEFT: Net = realNet([
  [[0.099, 0.716, 0.044], [0.105, 0.705, 0.033], [0.105, 0.694, 0.022]],
  [[0.098, 0.727, 0.066], [0.110, 0.700, 0.068], [0.108, 0.667, 0.071]],
  [[0.097, 0.726, 0.133], [0.114, 0.680, 0.133], [0.109, 0.630, 0.133]],
  [[0.095, 0.724, 0.196], [0.114, 0.660, 0.196], [0.107, 0.591, 0.196]],
  [[0.094, 0.723, 0.250], [0.113, 0.654, 0.250], [0.107, 0.575, 0.247]],
  [[0.093, 0.722, 0.292], [0.111, 0.650, 0.291], [0.107, 0.574, 0.308]],
  [[0.091, 0.722, 0.316], [0.104, 0.690, 0.318], [0.107, 0.663, 0.316]],
  [[0.084, 0.721, 0.362], [0.090, 0.713, 0.362], [0.095, 0.704, 0.355]],
  [[0.072, 0.7145, 0.426], [0.073, 0.7130, 0.426], [0.074, 0.7115, 0.425]],
]);
/** The right one, drawn on the left: it swells out at the back over the silencer. */
export const BOARD_RIGHT: Net = realNet([
  [[0.138, 0.717, 0.040], [0.146, 0.706, 0.027], [0.146, 0.694, 0.014]],
  [[0.128, 0.727, 0.068], [0.146, 0.699, 0.064], [0.145, 0.667, 0.060]],
  [[0.114, 0.727, 0.135], [0.140, 0.682, 0.128], [0.138, 0.631, 0.121]],
  [[0.103, 0.725, 0.210], [0.130, 0.660, 0.211], [0.126, 0.591, 0.212]],
  [[0.097, 0.724, 0.262], [0.122, 0.652, 0.262], [0.117, 0.573, 0.262]],
  [[0.094, 0.723, 0.300], [0.114, 0.646, 0.300], [0.111, 0.571, 0.313]],
  [[0.091, 0.722, 0.322], [0.107, 0.690, 0.328], [0.111, 0.655, 0.324]],
  [[0.084, 0.721, 0.366], [0.092, 0.710, 0.366], [0.098, 0.697, 0.362]],
  [[0.072, 0.7145, 0.420], [0.073, 0.7130, 0.420], [0.074, 0.7115, 0.419]],
]);
/** Where each is bolted, and the row its front edge turns at. */
export const BOARD_BOLTS: readonly [Vec3, Vec3] = [real([0.1105, 0.600, 0.288]), real([-0.104, 0.600, 0.324])];

/** The black cover between the tank and a number board, its left: rows from its foot up under the tank, from the board's edge forward. It passes 1 cm behind the
 * board, as black any nearer than that shows through white from across a field. */
export const COVER: Net = realNet([
  [[0.089, 0.568, 0.296], [0.095, 0.567, 0.310], [0.099, 0.566, 0.322]],
  [[0.091, 0.605, 0.282], [0.098, 0.600, 0.305], [0.100, 0.594, 0.331]],
  [[0.094, 0.655, 0.276], [0.101, 0.640, 0.312], [0.100, 0.622, 0.350]],
  [[0.089, 0.690, 0.305], [0.100, 0.672, 0.345], [0.099, 0.650, 0.374]],
  [[0.078, 0.706, 0.350], [0.094, 0.690, 0.378], [0.097, 0.667, 0.402]],
  [[0.066, 0.7105, 0.410], [0.082, 0.700, 0.420], [0.092, 0.676, 0.440]],
  [[0.070, 0.7105, 0.470], [0.078, 0.700, 0.474], [0.084, 0.680, 0.480]],
]);

/** The black inner mudguard: down from under the tail, over the back tyre and in front of it to its foot behind the shock, from the top, each row its middle and how far out it goes. */
export const FLAP: Net = realNet(([[0.760, -0.050, 0.060], [0.742, 0.010, 0.070], [0.716, 0.080, 0.074], [0.670, 0.170, 0.070], [0.600, 0.222, 0.060], [0.527, 0.248, 0.052], [0.450, 0.244, 0.048], [0.396, 0.232, 0.044]] satisfies [number, number, number][])
  .map(([y, z, w]): Vec3[] => [[0, y, z], [w * 0.7, y - 0.002, z - 0.002], [w, y - 0.012, z - 0.012]]));

/** The side number boards' edge seen from the side, [z, y]: nothing you reach for may be behind it. */
export const TZ_SIDE_BOARD = { x: 0.108, outline: BOARD_LEFT.flatMap((row) => [[row[0][2], row[0][1]], [row[2][2], row[2][1]]]) };
/** The front mudguard's stations over the tyre, its lip and its crown. */
export const TZ_FRONT_FENDER = FENDER.slice(5).map((row) => ({ z: row[0][2], w: row[3][0] * 2, y0: row[3][1], y1: row[0][1] }));
/** The seat's stations along its middle. */
export const TZ_SEAT = SEAT.map((row) => ({ z: row[0][2], y1: row[0][1] }));

/** The bars (the bars' frame): the grips' two ends are fixed points; in from them the bar drops to its clamp. */
export const TZ_BARS = {
  grip: [0.27, 0.057, -0.036],
  pad: { y: 0.028, z: 0.012, r: 0.031, half: 0.085 }, // round the bar's middle, its key switch let into the back of its top
  half: [[0.352, 0.062, -0.058], [0.27, 0.057, -0.036], [0.155, 0.048, -0.018], [0.092, 0.006, -0.012], [0.04, 0.005, -0.012]] satisfies Vec3[],
};

/** The radiator, on the left alone, and the slatted white guard over its front. */
export const TZ_RADIATOR = { x: [0.040, 0.112], y: [0.474, 0.686], z: [0.166, 0.200], guard: { y: [0.452, 0.628], z: 0.2215 } };

/**
 * The engine: the crankcase, the flywheel's cover on the left and the clutch's on the right, each round, the barrel leaning forward with its square
 * head, and the front sprocket.
 */
export const TZ_ENGINE = {
  case: { y: 0.362, z: 0.050, w: 0.148, h: 0.150, d: 0.205 },
  flywheel: { x: 0.0885, y: 0.396, z: 0.0985, r: 0.063 },
  clutch: { x: -0.122, y: 0.382, z: 0.0200, r: 0.061 },
  cylinder: { y: 0.484, z: 0.128, r: 0.044, h: 0.090, lean: 0.306 },
  sprocket: { x: 0.058, y: 0.366, z: -0.010, r: 0.026 },
};

/** The carb behind the cylinder: the choke plunger comes out of its left side and the tap's hose runs to its bowl. */
export const TZ_CARB = { x: 0, y: 0.496, z: 0.004, r: 0.023, len: 0.075, bowlY: 0.462, capY: 0.528, plungerZ: 0.004, airboxZ: -0.130 };

/** The fuel tap on its plate under the tank's left side. */
export const TZ_TAP: { pos: Vec3 } = { pos: real([0.066, 0.621, 0.587]) };

/** The air box's side as you see it on the left, [z, y]. */
export const AIRBOX = side([[0.459, 0.657], [0.472, 0.625], [0.465, 0.574], [0.439, 0.542], [0.375, 0.530], [0.324, 0.537], [0.293, 0.576], [0.300, 0.650], [0.376, 0.676]]);

/**
 * The exhaust, all on the right: the header out of the barrel's front and down, turned back on itself into the fat chamber, which goes up over the
 * engine's front and tapers away behind the frame to the silencer inside the number board.
 */
export const TZ_EXHAUST: { header: Vec3[]; path: Vec3[]; radii: number[]; can: { from: Vec3; to: Vec3; r: number } } = {
  header: ([[-0.004, 0.510, 0.690], [-0.008, 0.480, 0.735], [-0.012, 0.400, 0.762], [-0.022, 0.332, 0.778], [-0.040, 0.308, 0.788], [-0.058, 0.326, 0.785]] satisfies Vec3[]).map(real),
  path: ([[-0.058, 0.326, 0.785], [-0.064, 0.360, 0.780], [-0.072, 0.420, 0.769], [-0.088, 0.500, 0.742], [-0.101, 0.552, 0.692], [-0.107, 0.562, 0.625], [-0.102, 0.546, 0.556], [-0.093, 0.522, 0.490], [-0.088, 0.506, 0.400], [-0.090, 0.514, 0.300], [-0.093, 0.556, 0.230]] satisfies Vec3[]).map(real),
  radii: [0.0225, 0.028, 0.034, 0.041, 0.046, 0.045, 0.031, 0.016, 0.0125, 0.0125, 0.0135],
  can: { from: real([-0.093, 0.556, 0.230]), to: real([-0.099, 0.690, 0.032]), r: 0.0385 },
};

/** The swingarm, a pair of alloy boxes from the pivot to the rear axle, and the shock from the arm up behind the engine, with its bottle on the right. */
export const TZ_SWINGARM = { x: 0.082, pivot: [-0.070, 0.362], axle: [-0.47, 0.22], w: 0.026, h: [0.050, 0.034] };
export const TZ_SHOCK = { bottom: real([0, 0.385, 0.242]), top: real([0, 0.622, 0.397]), bottle: [real([-0.088, 0.549, 0.397]), real([-0.088, 0.640, 0.436])] };

/** The black frame, [z, y] on each side at `x`: the seat's tube down to the pivot and the loop under the engine and up its front to the one tube off the head. */
export const TZ_FRAME = {
  x: 0.062,
  spar: side([[0.790, 0.775], [0.640, 0.640], [0.512, 0.632]]),
  rear: side([[0.512, 0.632], [0.468, 0.540], [0.418, 0.445], [0.408, 0.340]]),
  cradle: side([[0.790, 0.700], [0.752, 0.525], [0.738, 0.455], [0.684, 0.366], [0.590, 0.303], [0.500, 0.290], [0.408, 0.340]]),
  seatRail: side([[0.512, 0.632], [0.330, 0.690], [0.060, 0.716]]),
  strut: side([[0.386, 0.424], [0.248, 0.574], [0.120, 0.706]]),
  head: [0.650, 0.770], // the head tube from y to y
};

/** The middle of the steering head at height y, ahead of the legs. */
export const headZ = (y: number): number => legZ(y) + 0.012;

/** The chain from the sprocket on the engine to the one on the rear wheel, on the left. */
export const TZ_CHAIN = { x: 0.058, rearR: 0.084 };

/** The foot pegs, where the riders' feet are fixed. */
export const TZ_PEGS = { x: 0.19, y: 0.26, z: -0.05, teeth: 0.0177 }; // (the teeth's tips above its middle)
/** Where the balls of a rider's boots go: 9 mm down among the teeth, as placeFeet holds a ball 12 mm off its mark and her soles stood clear of the tips. */
export const TZ_FOOT = [TZ_PEGS.x + 0.006, TZ_PEGS.y + TZ_PEGS.teeth - 0.009, TZ_PEGS.z] as const;
