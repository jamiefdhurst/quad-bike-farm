// After a Honda ATC185S.
// The old three-wheeler's numbers (TODO 95, built again from photos in #2341): the Kestrel T185, a rigid trike on balloon tyres. The points were marked in
// five photos, met in space and brought to the game's size by the wheelbase (1.17 m to a real 1.12, so 1.045 times life, #2341). The real one has no springs
// and ours does, so its body is measured as it stands: every height here is off the ground with the wheels carrying it, and the model lifts the lot by
// `T185_STOOD`, how far the wheels go up against the body in play (tests/t185Springs.test.js holds it to the physics). +z is forward from the middle of the
// wheelbase and +x the rider's left. Pure numbers, no materials, so a test can check them.

import type { Vec3 } from './detail/moulded.ts';

type Flat = readonly (readonly [number, number])[];

/** How much further up against the body the wheels are in play than the model is drawn, stood on its springs with nothing on them. */
export const T185_STOOD = 0.088;

/** The wheels (the layout in t185Model.ts has the same places): 22 x 11 balloons all round on 8 inch rims dished deep on both sides. */
export const T185_WHEELS = { radius: 0.3, frontZ: 0.62, rearZ: -0.55, halfTrack: 0.39, width: 0.250, rim: 0.121, rimHalf: 0.102 };

/** The bars' group origin (a fixed point), in the model's own frame: the upright axis the whole front end turns about. */
export const T185_BARS_AT: Vec3 = [0, 1.0, 0.36];
/** The fork leans back from the axle to there: its axis at height y off the ground is at z = forkZ(y). */
export const T185_RAKE = (T185_WHEELS.frontZ - T185_BARS_AT[2]) / (T185_BARS_AT[1] - T185_STOOD - T185_WHEELS.radius);
export const forkZ = (y: number): number => T185_WHEELS.frontZ - T185_RAKE * (y - T185_WHEELS.radius);

/** The fork's legs, [half the space between them, height], straight above the bridge and bowed out round the tyre below, inside the tubes they slide up; and the bridge and the top clamp. */
export const T185_FORK = {
  legs: [[0.165, 0.290], [0.171, 0.350], [0.172, 0.430], [0.166, 0.520], [0.150, 0.590], [0.128, 0.645], [0.113, 0.690], [0.108, 0.730], [0.108, 0.812]] satisfies Flat,
  r: 0.0185, tube: { x: 0.108, r: 0.0205, y0: 0.700, y1: 0.872 }, bridge: 0.752, clamp: 0.872,
};
/** The front mudguard in rows from its foot at the back to its peak: the crown's [z, y], the lip's, and half its width. It dips to a tongue inside each leg. */
export const T185_FRONT_FENDER: readonly { crown: readonly [number, number]; lip: readonly [number, number]; half: number }[] = [
  { crown: [0.281, 0.432], lip: [0.298, 0.424], half: 0.122 },
  { crown: [0.291, 0.485], lip: [0.324, 0.450], half: 0.130 },
  { crown: [0.322, 0.541], lip: [0.340, 0.486], half: 0.135 },
  { crown: [0.374, 0.599], lip: [0.372, 0.527], half: 0.137 },
  { crown: [0.430, 0.640], lip: [0.420, 0.565], half: 0.133 },
  { crown: [0.480, 0.661], lip: [0.462, 0.577], half: 0.117 },
  { crown: [0.513, 0.669], lip: [0.498, 0.552], half: 0.120 },
  { crown: [0.548, 0.673], lip: [0.532, 0.580], half: 0.131 },
  { crown: [0.590, 0.673], lip: [0.574, 0.614], half: 0.137 },
  { crown: [0.645, 0.666], lip: [0.648, 0.615], half: 0.136 },
  { crown: [0.700, 0.650], lip: [0.700, 0.616], half: 0.128 },
  { crown: [0.742, 0.630], lip: [0.738, 0.608], half: 0.106 },
  { crown: [0.768, 0.608], lip: [0.763, 0.599], half: 0.066 },
];
/** The black flap screwed to its foot: [z, y] down it, and half its width at each. */
export const T185_FRONT_FLAP: readonly { z: number; y: number; half: number }[] = [
  { z: 0.293, y: 0.462, half: 0.108 }, { z: 0.288, y: 0.424, half: 0.112 }, { z: 0.280, y: 0.396, half: 0.128 }, { z: 0.268, y: 0.330, half: 0.134 }, { z: 0.262, y: 0.250, half: 0.128 }, { z: 0.268, y: 0.198, half: 0.104 },
];

/** The tank's left half in stations from its tail forward, each from the ridge down round the shoulder and the flat side to the seam. */
export const T185_TANK: readonly (readonly Vec3[])[] = [
  [[0, 0.728, -0.056], [0.034, 0.727, -0.058], [0.066, 0.716, -0.064], [0.092, 0.692, -0.074], [0.107, 0.655, -0.084], [0.105, 0.628, -0.078]],
  [[0, 0.772, -0.020], [0.040, 0.769, -0.020], [0.078, 0.750, -0.022], [0.105, 0.715, -0.028], [0.120, 0.668, -0.036], [0.117, 0.634, -0.034]],
  [[0, 0.810, 0.036], [0.045, 0.806, 0.036], [0.087, 0.779, 0.036], [0.112, 0.735, 0.036], [0.125, 0.680, 0.036], [0.121, 0.642, 0.036]],
  [[0, 0.838, 0.110], [0.049, 0.834, 0.110], [0.093, 0.804, 0.110], [0.115, 0.754, 0.110], [0.127, 0.690, 0.110], [0.123, 0.651, 0.110]],
  [[0, 0.851, 0.190], [0.050, 0.847, 0.190], [0.093, 0.818, 0.194], [0.113, 0.768, 0.200], [0.125, 0.698, 0.206], [0.121, 0.663, 0.206]],
  [[0, 0.848, 0.258], [0.046, 0.845, 0.259], [0.084, 0.821, 0.264], [0.101, 0.775, 0.272], [0.112, 0.714, 0.276], [0.110, 0.679, 0.270]],
  [[0, 0.834, 0.298], [0.036, 0.832, 0.299], [0.062, 0.810, 0.306], [0.071, 0.770, 0.320], [0.072, 0.738, 0.330], [0.069, 0.716, 0.316]],
];
export const T185_CAP = { y: 0.851, z: 0.176 };
/** The coloured panel along the tank's side, its top and bottom edges from the front back as [z, y]. */
export const T185_BAND: { top: Flat; foot: Flat } = {
  top: [[0.300, 0.784], [0.230, 0.773], [0.145, 0.760], [0.050, 0.748], [-0.024, 0.735], [-0.066, 0.702]],
  foot: [[0.296, 0.752], [0.254, 0.714], [0.145, 0.702], [0.050, 0.695], [-0.024, 0.686], [-0.074, 0.681]],
};

/** The seat from its nose back: the middle's z and top, the piping's place, and the foot of its side. */
export const T185_SEAT: readonly { top: readonly [z: number, y: number]; pipe: Vec3; foot: Vec3 }[] = [
  { top: [-0.030, 0.752], pipe: [0.084, 0.739, -0.056], foot: [0.106, 0.640, -0.098] },
  { top: [-0.085, 0.749], pipe: [0.108, 0.722, -0.105], foot: [0.120, 0.622, -0.130] },
  { top: [-0.150, 0.741], pipe: [0.126, 0.706, -0.160], foot: [0.142, 0.611, -0.180] },
  { top: [-0.230, 0.737], pipe: [0.138, 0.697, -0.232], foot: [0.156, 0.607, -0.236] },
  { top: [-0.310, 0.740], pipe: [0.143, 0.695, -0.310], foot: [0.160, 0.611, -0.310] },
  { top: [-0.390, 0.747], pipe: [0.145, 0.699, -0.390], foot: [0.157, 0.631, -0.392] },
  { top: [-0.470, 0.753], pipe: [0.146, 0.707, -0.468], foot: [0.151, 0.654, -0.470] },
  { top: [-0.535, 0.749], pipe: [0.144, 0.717, -0.532], foot: [0.144, 0.672, -0.538] },
  { top: [-0.580, 0.734], pipe: [0.134, 0.724, -0.574], foot: [0.130, 0.684, -0.588] },
];
/** Where you sit on it: how far below the fixed anchor its top is lower than the old one's was. */
export const T185_RIDER = { y: 0.92, z: -0.3, eye: [0, 1.71, -0.32] satisfies Vec3, drop: 0.036 };

/**
 * The back mudguard's left half in rows from the foot ahead of the tyre, up over it and back to its edge, each from beside the seat out over the crest to the lip.
 * Row 8 is the crisp crease the raised deck's sloping face starts at.
 */
export const T185_REAR_BODY: readonly (readonly Vec3[])[] = [
  [[0.196, 0.428, -0.196], [0.245, 0.401, -0.190], [0.300, 0.389, -0.190], [0.344, 0.401, -0.198], [0.368, 0.432, -0.206]],
  [[0.170, 0.470, -0.200], [0.235, 0.468, -0.182], [0.295, 0.468, -0.183], [0.350, 0.473, -0.194], [0.376, 0.482, -0.216]],
  [[0.161, 0.532, -0.216], [0.235, 0.538, -0.206], [0.295, 0.540, -0.210], [0.352, 0.537, -0.224], [0.378, 0.530, -0.244]],
  [[0.163, 0.584, -0.258], [0.235, 0.600, -0.252], [0.295, 0.602, -0.258], [0.352, 0.592, -0.270], [0.379, 0.576, -0.284]],
  [[0.165, 0.614, -0.322], [0.235, 0.638, -0.322], [0.295, 0.641, -0.326], [0.352, 0.628, -0.330], [0.379, 0.606, -0.336]],
  [[0.160, 0.640, -0.405], [0.235, 0.666, -0.405], [0.295, 0.670, -0.405], [0.352, 0.655, -0.405], [0.379, 0.631, -0.405]],
  [[0.152, 0.662, -0.500], [0.235, 0.682, -0.500], [0.295, 0.683, -0.500], [0.352, 0.666, -0.500], [0.379, 0.643, -0.500]],
  [[0.142, 0.682, -0.580], [0.235, 0.688, -0.580], [0.295, 0.685, -0.580], [0.352, 0.668, -0.580], [0.379, 0.646, -0.578]],
  [[0.138, 0.692, -0.622], [0.235, 0.688, -0.626], [0.295, 0.682, -0.622], [0.350, 0.665, -0.612], [0.377, 0.645, -0.604]],
  [[0.142, 0.664, -0.698], [0.235, 0.661, -0.700], [0.295, 0.657, -0.694], [0.346, 0.643, -0.678], [0.372, 0.630, -0.664]],
  [[0.150, 0.628, -0.786], [0.235, 0.627, -0.784], [0.300, 0.626, -0.770], [0.344, 0.619, -0.748], [0.366, 0.613, -0.724]],
];
/** The lower middle between the decks, from under the seat to its back edge: [z, y]. */
export const T185_TAIL_MIDDLE: Flat = [[-0.540, 0.676], [-0.600, 0.684], [-0.660, 0.668], [-0.720, 0.646], [-0.782, 0.622]];
/** The screws that hold the flap on, along the side and across the back. */
export const T185_RIVETS: readonly Vec3[] = [[0.367, 0.612, -0.327], [0.368, 0.648, -0.488], [0.360, 0.644, -0.650], [0.303, 0.634, -0.747], [0.160, 0.632, -0.768]];
/** The black flap under the mudguard's lip, from ahead of the tyre round its back corner, out to a point: [under the lip, its bend, its foot]. */
export const T185_FLARE: readonly (readonly Vec3[])[] = [
  [[0.370, 0.580, -0.290], [0.3730, 0.578, -0.290], [0.3760, 0.576, -0.290]],
  [[0.366, 0.616, -0.356], [0.398, 0.614, -0.354], [0.420, 0.598, -0.352]],
  [[0.364, 0.638, -0.450], [0.408, 0.634, -0.450], [0.444, 0.602, -0.450]],
  [[0.364, 0.644, -0.545], [0.412, 0.641, -0.545], [0.454, 0.598, -0.545]],
  [[0.364, 0.642, -0.630], [0.412, 0.634, -0.635], [0.456, 0.584, -0.640]],
  [[0.354, 0.624, -0.705], [0.406, 0.611, -0.722], [0.453, 0.565, -0.735]],
  [[0.330, 0.618, -0.738], [0.384, 0.600, -0.772], [0.439, 0.536, -0.812]],
  [[0.250, 0.621, -0.762], [0.266, 0.602, -0.790], [0.284, 0.553, -0.818]],
  [[0.156, 0.617, -0.768], [0.157, 0.602, -0.788], [0.158, 0.574, -0.804]],
];
/** The red panel between the tank and the mudguard: its corners, round from the top at the front, and the black label's. */
export const T185_PANEL = {
  corners: [[0.112, 0.628, -0.082], [0.160, 0.606, -0.262], [0.155, 0.450, -0.208], [0.143, 0.452, -0.172]] satisfies readonly Vec3[],
  label: [[0.139, 0.588, -0.132], [0.156, 0.576, -0.238], [0.154, 0.462, -0.204], [0.146, 0.462, -0.182]] satisfies readonly Vec3[],
};
/** The chrome loop behind, its left half from its foot on the frame, and the tail lamp under the back edge. */
export const T185_LOOP: readonly Vec3[] = [[0.128, 0.585, -0.740], [0.128, 0.594, -0.806], [0.130, 0.655, -0.853], [0, 0.655, -0.853]];
export const T185_TAIL: Vec3 = [0, 0.600, -0.798];

/** The headlamp's red shell in rings from its rim back: z, its middle's height, width and height; and the black brackets' bolts. */
export const T185_LAMP = {
  rings: [[0.486, 0.843, 0.158, 0.118], [0.456, 0.846, 0.156, 0.120], [0.424, 0.856, 0.136, 0.098], [0.398, 0.866, 0.100, 0.062]] satisfies readonly (readonly [number, number, number, number])[],
  rim: { z: 0.492, y: 0.843, w: 0.172, h: 0.130 }, bolt: [0.0790, 0.838, 0.455] satisfies Vec3,
};

/**
 * The left half of the bars in their own frame, from the outer end of the grip in: back along the grip to its inner end (the fixed point your hand is on),
 * and down to the risers on the top clamp. The real grips are 13 cm further back and 3 cm higher (#2341).
 */
export const T185_BAR: readonly Vec3[] = [
  [0.433, 0.0725, -0.070], [0.318, 0.0675, -0.042], [0.240, 0.0690, -0.022], [0.172, 0.0640, -0.018], [0.104, 0.0300, -0.040], [0.046, 0.0260, -0.044],
];
export const T185_BARS = { grip: T185_BAR[1] };

/** The engine: a cast case, the pull starter's drum and the gearbox's cover on its left, the clutch's on its right, and a finned barrel leaning a little forward. */
export const T185_ENGINE = {
  half: 0.076,
  case: [[0.152, 0.404], [0.132, 0.436], [0.108, 0.452], [-0.020, 0.454], [-0.104, 0.470], [-0.162, 0.446], [-0.198, 0.386], [-0.204, 0.300], [-0.172, 0.254], [-0.060, 0.234], [0.060, 0.234], [0.112, 0.250], [0.140, 0.290], [0.153, 0.340]] satisfies Flat,
  barrel: { y: 0.446, z: 0.074, lean: 0.165 },
  recoil: { x: 0.183, y: 0.366, z: 0.018, r: 0.070 },
  gearbox: [[-0.052, 0.456], [-0.112, 0.461], [-0.158, 0.424], [-0.192, 0.364], [-0.196, 0.288], [-0.140, 0.264], [-0.052, 0.262]] satisfies Flat,
  clutch: { y: 0.356, z: -0.050, r: 0.106 },
  cover: { y: 0.350, z: 0.040, r: 0.066 },
};
/** The T handle of the pull start over the drum. */
export const T185_PULL: Vec3 = [0.156, 0.486, -0.004];
/** The carb behind the barrel (its choke pulls out to the left), the black air box behind that, and the tap under the tank's left edge. */
export const T185_CARB = { x: 0, y: 0.588, z: -0.060, r: 0.024, airbox: { x: 0.026, y: 0.580, z: -0.205, w: 0.130, h: 0.100, d: 0.150 } };
export const T185_TAP: Vec3 = [0.092, 0.624, 0.006];

/** The exhaust: out of the head's front, round the engine's right behind a pierced shield and in under the seat to the silencer. */
export const T185_EXHAUST = {
  path: [[-0.012, 0.580, 0.178], [-0.026, 0.570, 0.212], [-0.078, 0.532, 0.214], [-0.136, 0.500, 0.160], [-0.160, 0.494, 0.080], [-0.160, 0.504, -0.010], [-0.146, 0.512, -0.100], [-0.112, 0.508, -0.200]] satisfies readonly Vec3[],
  r: 0.0165,
  can: { from: [-0.108, 0.506, -0.210] satisfies Vec3, to: [-0.104, 0.510, -0.560] satisfies Vec3, r: 0.046 },
};

/** The frame in runs of [z, y]: one thick tube down from the head, and the cradle's pair under the engine and up behind it to the seat. */
export const T185_FRAME = {
  head: [0.722, 0.850] as const, stem: 0.046,
  down: [[0.366, 0.760], [0.250, 0.500], [0.166, 0.336]] satisfies Flat,
  cradle: [[0.180, 0.366, 0.012], [0.140, 0.286, 0.040], [0.066, 0.188, 0.070], [-0.030, 0.160, 0.078], [-0.150, 0.160, 0.088], [-0.226, 0.216, 0.100], [-0.243, 0.300, 0.102], [-0.226, 0.400, 0.098], [-0.176, 0.520, 0.086], [-0.110, 0.616, 0.070]] satisfies readonly Vec3[], // [z, y, x]
  rails: [[0.330, 0.740, 0.014], [0.090, 0.690, 0.040], [-0.110, 0.616, 0.070], [-0.350, 0.592, 0.082], [-0.560, 0.610, 0.092], [-0.745, 0.585, 0.128]] satisfies readonly Vec3[],
  plate: [[0.206, 0.420], [0.186, 0.420], [0.122, 0.402], [0.108, 0.386], [0.128, 0.330], [0.106, 0.288], [0.112, 0.270], [0.140, 0.270], [0.176, 0.320]] satisfies Flat,
  bolts: [[0.172, 0.368], [0.142, 0.296], [0.126, 0.386], [0.116, 0.284]] satisfies Flat,
};
/** The chain on the left: the engine's sprocket behind its gearbox and the axle's, and the arms the back axle goes up and down on, from the cradle's back. */
export const T185_CHAIN = { x: 0.138, front: { y: 0.345, z: -0.222, r: 0.030 }, rearR: 0.075 };
export const T185_ARM = { y: 0.300, z: -0.243, x: 0.090 };

/** The foot rests, in the model's own frame (fixed points: the real ones are 12 cm higher, level with the engine's middle). */
export const T185_PEGS = { x: 0.26, y: 0.25, z: -0.02, long: 0.150, wide: 0.052 };
