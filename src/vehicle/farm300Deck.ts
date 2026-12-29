// After a Honda TRX300FW Fourtrax 4x4.
import type * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { type Vec3 } from './detail/moulded.ts';
import { acrossRow, behindEdge, bothSides, fairNet, gapPlate, netNormals, netSkin, otherSide, turnedEdge, type Net, type NetGap, type SkinOpts } from './detail/plastics.ts';

// The Farm 300's plastics, tank cover and seat, measured off photos of one all-original 1991 machine (#2331; docs/decisions/vehicles.md has the
// links). Where each camera stood was worked out from 61 of the photos together, the published wheelbase (1.234 m) as the rule; each line was
// then marked in two or more of them and met in space, and the two sides averaged. Metres, x out from the middle (the left side; the right is
// its mirror image), y up from the ground, z forward, the wheels at 0.62 and -0.62. Pure geometry, no materials, so it can be tested in node.
//
// Each moulding is a net (detail/plastics.ts): rows from one end of it to the other, and in each row the same columns from the middle outwards,
// the last on the seam where the red stops and the black mudguard extension begins.

/** How far the red is thick: what shows at its turned-under edges. */
export const THICK = 0.004;

/** The front moulding: up the back of the wheel arch, over the top and the cowl round the steering column, and down the nose to its chin. */
export const FRONT: Net = [
  // Up the leg behind the wheel, from its foot: the inner end is the edge by the engine, then the seam against the tank cover.
  [[0.250, 0.545, 0.257], [0.262, 0.544, 0.256], [0.285, 0.543, 0.255], [0.320, 0.542, 0.254], [0.355, 0.541, 0.253], [0.390, 0.540, 0.252], [0.420, 0.538, 0.250]],
  [[0.208, 0.640, 0.258], [0.222, 0.628, 0.262], [0.250, 0.610, 0.266], [0.290, 0.595, 0.268], [0.335, 0.588, 0.268], [0.380, 0.584, 0.268], [0.422, 0.580, 0.267]],
  [[0.192, 0.700, 0.283], [0.205, 0.685, 0.288], [0.240, 0.665, 0.294], [0.285, 0.652, 0.296], [0.335, 0.646, 0.296], [0.380, 0.642, 0.295], [0.423, 0.638, 0.293]],
  [[0.186, 0.760, 0.323], [0.200, 0.742, 0.327], [0.238, 0.722, 0.331], [0.285, 0.710, 0.331], [0.335, 0.704, 0.330], [0.380, 0.701, 0.328], [0.424, 0.697, 0.325]],
  [[0.171, 0.808, 0.353], [0.187, 0.790, 0.358], [0.228, 0.772, 0.362], [0.280, 0.757, 0.364], [0.335, 0.751, 0.363], [0.380, 0.748, 0.361], [0.423, 0.743, 0.358]],
  [[0.146, 0.848, 0.371], [0.163, 0.828, 0.380], [0.210, 0.800, 0.390], [0.270, 0.779, 0.397], [0.330, 0.773, 0.397], [0.380, 0.770, 0.395], [0.423, 0.766, 0.393]],
  [[0.113, 0.876, 0.364], [0.128, 0.862, 0.385], [0.178, 0.820, 0.424], [0.255, 0.788, 0.437], [0.325, 0.785, 0.438], [0.380, 0.784, 0.438], [0.422, 0.781, 0.437]],
  // The cowl: its rim round the hole the steering column comes up through, then its flat front, leaning back.
  [[0.070, 0.892, 0.430], [0.088, 0.877, 0.445], [0.150, 0.827, 0.476], [0.245, 0.789, 0.500], [0.320, 0.785, 0.500], [0.375, 0.784, 0.500], [0.418, 0.781, 0.500]],
  [[0.060, 0.912, 0.480], [0.072, 0.899, 0.487], [0.142, 0.819, 0.538], [0.245, 0.787, 0.560], [0.320, 0.783, 0.560], [0.372, 0.781, 0.560], [0.415, 0.778, 0.560]],
  [[0, 0.926, 0.503], [0.058, 0.920, 0.507], [0.128, 0.810, 0.592], [0.235, 0.783, 0.618], [0.310, 0.778, 0.620], [0.367, 0.775, 0.620], [0.411, 0.770, 0.620]],
  [[0, 0.865, 0.562], [0.068, 0.862, 0.562], [0.122, 0.800, 0.625], [0.225, 0.779, 0.662], [0.300, 0.774, 0.665], [0.360, 0.769, 0.665], [0.402, 0.757, 0.665]],
  [[0, 0.815, 0.607], [0.078, 0.812, 0.608], [0.135, 0.790, 0.655], [0.220, 0.776, 0.700], [0.290, 0.770, 0.710], [0.350, 0.763, 0.710], [0.392, 0.745, 0.710]],
  // The flat top under the rack, down to the nose.
  [[0, 0.7907, 0.663], [0.080, 0.788, 0.663], [0.145, 0.781, 0.710], [0.210, 0.774, 0.760], [0.275, 0.767, 0.765], [0.335, 0.755, 0.765], [0.378, 0.730, 0.765]],
  [[0, 0.7815, 0.743], [0.080, 0.780, 0.743], [0.145, 0.776, 0.775], [0.205, 0.772, 0.805], [0.262, 0.765, 0.812], [0.318, 0.748, 0.812], [0.366, 0.714, 0.808]],
  [[0, 0.7705, 0.8545], [0.080, 0.770, 0.854], [0.145, 0.769, 0.853], [0.200, 0.767, 0.850], [0.250, 0.761, 0.844], [0.305, 0.742, 0.837], [0.368, 0.700, 0.822]],
  [[0, 0.7425, 0.8805], [0.080, 0.742, 0.880], [0.145, 0.741, 0.879], [0.200, 0.739, 0.877], [0.250, 0.734, 0.872], [0.312, 0.717, 0.853], [0.377, 0.685, 0.815]],
  // The face the lamps are set in, and its corner round to the wheel arch.
  [[0, 0.714, 0.883], [0.080, 0.714, 0.883], [0.145, 0.714, 0.883], [0.200, 0.714, 0.883], [0.250, 0.714, 0.883], [0.316, 0.694, 0.858], [0.384, 0.668, 0.803]],
  [[0, 0.660, 0.880], [0.080, 0.660, 0.880], [0.145, 0.660, 0.880], [0.200, 0.660, 0.880], [0.250, 0.660, 0.880], [0.318, 0.662, 0.858], [0.388, 0.650, 0.787]],
  [[0, 0.612, 0.877], [0.080, 0.612, 0.877], [0.145, 0.612, 0.877], [0.200, 0.612, 0.877], [0.250, 0.612, 0.877], [0.318, 0.620, 0.844], [0.386, 0.628, 0.777]],
];
const FRONT_FINE = { along: 2, across: 2, sharpRows: [9], sharpCols: [1] } satisfies SkinOpts;
/** The row its seam with the black extension ends at (the tip, on the nose's corner), and the rows of the lamps' face. */
export const FRONT_TIP = 14;
const FACE_GAP: NetGap = { rows: [16 * 2, 18 * 2], cols: [0, 4 * 2] };

/** The lamps, set in the nose, and the grille's two slots between them: middle, width, height and the corner's radius. */
export const LAMP = { x: 0.152, y: 0.660, w: 0.118, h: 0.074, r: 0.008 };
export const SLOTS = [{ x: 0, y: 0.680, w: 0.150, h: 0.024, r: 0.006 }, { x: 0, y: 0.645, w: 0.150, h: 0.024, r: 0.006 }];
/** How far forward the nose's face is where the lamps are. */
export const FACE_Z = 0.883;

/** The black extension's fold, outside each of the front moulding's rows from its foot to its tip: the widest line of the front mudguard. */
export const FRONT_FOLD: readonly Vec3[] = [
  [0.526, 0.521, 0.300], [0.526, 0.562, 0.316], [0.525, 0.615, 0.338], [0.524, 0.665, 0.361], [0.522, 0.705, 0.383], [0.522, 0.733, 0.408], [0.519, 0.752, 0.440],
  [0.517, 0.755, 0.500], [0.514, 0.748, 0.560], [0.508, 0.738, 0.620], [0.498, 0.726, 0.665], [0.488, 0.714, 0.710], [0.472, 0.703, 0.765], [0.434, 0.694, 0.809], [0.387, 0.670, 0.805],
];
/** Its last row, laid down the nose's back edge from the seam, so that its tip closes on the red. */
const FRONT_TIP_ROW: readonly Vec3[] = [[0.362, 0.704, 0.825], [0.370, 0.701, 0.824], [0.380, 0.686, 0.817], [0.387, 0.670, 0.805], [0.391, 0.652, 0.790]];
/** The black flap it runs down into behind the wheel, below the red leg's foot: inner edge to outer, from the top down. */
export const FLAP: Net = [
  [[0.246, 0.556, 0.252], [0.300, 0.553, 0.249], [0.360, 0.551, 0.248], [0.418, 0.551, 0.249], [0.472, 0.553, 0.277], [0.525, 0.541, 0.308]],
  [[0.259, 0.457, 0.222], [0.315, 0.456, 0.221], [0.370, 0.455, 0.221], [0.425, 0.453, 0.224], [0.474, 0.449, 0.238], [0.508, 0.440, 0.264]],
  [[0.270, 0.387, 0.202], [0.320, 0.386, 0.202], [0.372, 0.386, 0.203], [0.422, 0.385, 0.208], [0.464, 0.384, 0.224], [0.493, 0.380, 0.250]],
  [[0.273, 0.299, 0.193], [0.322, 0.299, 0.193], [0.370, 0.299, 0.194], [0.416, 0.299, 0.199], [0.453, 0.299, 0.213], [0.480, 0.299, 0.236]],
  [[0.279, 0.240, 0.187], [0.324, 0.238, 0.187], [0.368, 0.237, 0.188], [0.410, 0.237, 0.192], [0.444, 0.238, 0.204], [0.468, 0.242, 0.225]],
  [[0.306, 0.203, 0.181], [0.336, 0.200, 0.181], [0.368, 0.199, 0.182], [0.400, 0.199, 0.186], [0.426, 0.200, 0.195], [0.447, 0.205, 0.212]],
];

const across = (a: Vec3, b: Vec3, crown = 0) => acrossRow(a, b, 7, crown);
/** The rear moulding, from its foot in front of the wheel up and back to the tail's lower edge. */
const REAR_FROM_FOOT: Net = [
  across([0.313, 0.345, -0.237], [0.417, 0.355, -0.237]),
  across([0.284, 0.403, -0.257], [0.419, 0.415, -0.255]),
  across([0.266, 0.470, -0.274], [0.421, 0.472, -0.272]),
  across([0.257, 0.546, -0.293], [0.427, 0.540, -0.289]),
  across([0.247, 0.614, -0.317], [0.437, 0.606, -0.309], 0.004),
  across([0.240, 0.668, -0.350], [0.440, 0.658, -0.331], 0.006),
  across([0.226, 0.706, -0.390], [0.441, 0.698, -0.368], 0.008),
  across([0.200, 0.726, -0.440], [0.441, 0.722, -0.426], 0.008),
  across([0.185, 0.740, -0.510], [0.443, 0.745, -0.509], 0.008),
  across([0.172, 0.752, -0.573], [0.445, 0.757, -0.573], 0.007),
  [[0.080, 0.758, -0.640], [0.120, 0.760, -0.640], [0.175, 0.760, -0.640], [0.240, 0.759, -0.640], [0.310, 0.770, -0.640], [0.385, 0.775, -0.640], [0.446, 0.768, -0.640]],
  // Right across, behind the seat: a channel either side of the raised middle.
  [[0, 0.766, -0.700], [0.090, 0.767, -0.700], [0.170, 0.765, -0.700], [0.240, 0.758, -0.700], [0.300, 0.773, -0.700], [0.385, 0.780, -0.700], [0.447, 0.774, -0.697]],
  [[0, 0.768, -0.770], [0.090, 0.768, -0.770], [0.170, 0.766, -0.770], [0.240, 0.757, -0.770], [0.300, 0.774, -0.770], [0.385, 0.781, -0.769], [0.445, 0.776, -0.764]],
  [[0, 0.766, -0.832], [0.090, 0.766, -0.832], [0.170, 0.763, -0.832], [0.240, 0.753, -0.832], [0.300, 0.771, -0.831], [0.385, 0.777, -0.826], [0.437, 0.773, -0.814]],
  [[0, 0.759, -0.860], [0.090, 0.759, -0.860], [0.170, 0.757, -0.860], [0.240, 0.747, -0.859], [0.300, 0.764, -0.858], [0.380, 0.769, -0.854], [0.427, 0.766, -0.845]],
  // The tail's face.
  [[0, 0.740, -0.868], [0.090, 0.740, -0.868], [0.170, 0.740, -0.868], [0.240, 0.736, -0.866], [0.300, 0.742, -0.867], [0.380, 0.742, -0.865], [0.424, 0.740, -0.859]],
  [[0, 0.705, -0.868], [0.090, 0.705, -0.868], [0.170, 0.705, -0.868], [0.240, 0.705, -0.866], [0.300, 0.705, -0.866], [0.380, 0.705, -0.865], [0.424, 0.705, -0.861]],
  [[0, 0.673, -0.862], [0.090, 0.673, -0.862], [0.170, 0.673, -0.862], [0.240, 0.673, -0.860], [0.300, 0.676, -0.860], [0.380, 0.680, -0.859], [0.424, 0.684, -0.855]],
];
/** Tail first, so that every net here runs forwards and its skin looks out. */
export const REAR: Net = [...REAR_FROM_FOOT].reverse();
const REAR_FINE = { along: 2, across: 1 } satisfies SkinOpts;

/** The rear extension's fold outside each of those rows from the foot to the top of the tail, where it turns the corner onto the tail's face. */
export const REAR_FOLD: readonly Vec3[] = [
  [0.470, 0.376, -0.248], [0.485, 0.412, -0.264], [0.497, 0.460, -0.280], [0.505, 0.523, -0.294], [0.507, 0.586, -0.317], [0.509, 0.637, -0.345], [0.511, 0.668, -0.381], [0.517, 0.692, -0.440],
  [0.527, 0.712, -0.501], [0.530, 0.727, -0.570], [0.532, 0.738, -0.630], [0.533, 0.743, -0.695], [0.533, 0.742, -0.755], [0.533, 0.732, -0.800], [0.533, 0.722, -0.822],
];
/** The rest of it, down the tail's corner and across its face under the red: leaning out behind, from the top down, the outer edge last. */
export const TAIL_FLAP: Net = [
  [[0.260, 0.708, -0.871], [0.340, 0.708, -0.872], [0.422, 0.708, -0.872], [0.470, 0.706, -0.872], [0.512, 0.700, -0.866], [0.537, 0.686, -0.856]],
  [[0.290, 0.666, -0.892], [0.352, 0.664, -0.895], [0.424, 0.663, -0.898], [0.471, 0.662, -0.899], [0.513, 0.661, -0.896], [0.538, 0.658, -0.886]],
  [[0.342, 0.628, -0.915], [0.378, 0.624, -0.918], [0.426, 0.622, -0.921], [0.471, 0.622, -0.922], [0.511, 0.626, -0.918], [0.534, 0.637, -0.905]],
];

/** Half way round the corner from the one to the other, from the red's back edge out. */
const TAIL_CORNER: readonly Vec3[] = [[0.417, 0.738, -0.8635], [0.458, 0.737, -0.8685], [0.503, 0.727, -0.862], [0.536, 0.706, -0.843]];

/** The tank cover between your knees: from its seam with the front moulding back to its seam with the seat; the middle first, its lower edge last. */
const TANK_FROM_FRONT: Net = [
  [[0, 0.872, 0.385], [0.053, 0.872, 0.386], [0.104, 0.863, 0.391], [0.134, 0.836, 0.398], [0.162, 0.788, 0.378], [0.172, 0.722, 0.330], [0.174, 0.662, 0.285]], // tucked in under the front moulding
  [[0, 0.884, 0.355], [0.055, 0.884, 0.356], [0.111, 0.875, 0.361], [0.144, 0.846, 0.368], [0.173, 0.795, 0.345], [0.182, 0.725, 0.298], [0.183, 0.662, 0.252]],
  [[0, 0.893, 0.280], [0.055, 0.891, 0.280], [0.112, 0.874, 0.282], [0.144, 0.843, 0.283], [0.169, 0.790, 0.270], [0.176, 0.725, 0.245], [0.174, 0.662, 0.215]],
  [[0, 0.894, 0.180], [0.055, 0.892, 0.180], [0.108, 0.873, 0.180], [0.140, 0.838, 0.175], [0.166, 0.785, 0.160], [0.172, 0.722, 0.145], [0.170, 0.669, 0.130]],
  [[0, 0.888, 0.104], [0.055, 0.886, 0.104], [0.105, 0.868, 0.098], [0.135, 0.832, 0.090], [0.162, 0.778, 0.075], [0.173, 0.715, 0.058], [0.172, 0.664, 0.045]],
  [[0, 0.862, 0.032], [0.052, 0.860, 0.028], [0.090, 0.845, 0.013], [0.123, 0.812, -0.012], [0.153, 0.758, -0.050], [0.173, 0.700, -0.095], [0.179, 0.640, -0.125]],
];
export const TANK: Net = [...TANK_FROM_FRONT].reverse();

/** The side cover under the seat: from under the tank back to the rear moulding's leg, its top edge along the seat first. */
const SIDE_FROM_FRONT: Net = [
  [[0.171, 0.645, -0.062], [0.171, 0.642, -0.050], [0.171, 0.639, -0.039], [0.171, 0.636, -0.028]],
  [[0.177, 0.650, -0.135], [0.181, 0.625, -0.125], [0.183, 0.597, -0.115], [0.182, 0.571, -0.105]],
  [[0.191, 0.656, -0.200], [0.193, 0.610, -0.190], [0.193, 0.563, -0.180], [0.190, 0.518, -0.169]],
  [[0.197, 0.664, -0.270], [0.206, 0.607, -0.255], [0.207, 0.550, -0.240], [0.200, 0.496, -0.222]],
  [[0.214, 0.684, -0.335], [0.228, 0.622, -0.300], [0.233, 0.553, -0.276], [0.230, 0.484, -0.254]],
  [[0.238, 0.672, -0.350], [0.245, 0.614, -0.315], [0.254, 0.546, -0.291], [0.263, 0.470, -0.272]],
  [[0.245, 0.668, -0.366], [0.252, 0.610, -0.328], [0.261, 0.542, -0.299], [0.272, 0.462, -0.281]], // tucked just behind the leg's edge, short of the arch's inner wall
];
export const SIDE: Net = [...SIDE_FROM_FRONT].reverse();

/**
 * The seat: up the back of the tank at the front, a dip, then level. Its sides and lower edge are the real one's; its top is 9 cm higher, as the
 * game's rider sits at 0.9 where the real one's does at 0.80 (docs/decisions/vehicles.md, #2331). The middle first, the lower edge last.
 */
const SEAT_FROM_FRONT: Net = [
  [[0, 0.873, 0.030], [0.052, 0.871, 0.026], [0.090, 0.856, 0.010], [0.125, 0.820, -0.015], [0.155, 0.762, -0.054], [0.176, 0.704, -0.099], [0.181, 0.648, -0.130]],
  [[0, 0.895, -0.010], [0.056, 0.892, -0.014], [0.094, 0.872, -0.030], [0.126, 0.832, -0.052], [0.155, 0.772, -0.085], [0.176, 0.710, -0.120], [0.182, 0.652, -0.148]],
  [[0, 0.900, -0.080], [0.064, 0.898, -0.082], [0.110, 0.880, -0.095], [0.141, 0.842, -0.110], [0.165, 0.780, -0.135], [0.182, 0.716, -0.160], [0.189, 0.658, -0.185]],
  [[0, 0.900, -0.180], [0.075, 0.899, -0.180], [0.128, 0.882, -0.185], [0.158, 0.846, -0.190], [0.179, 0.788, -0.205], [0.191, 0.724, -0.222], [0.198, 0.666, -0.240]],
  [[0, 0.901, -0.280], [0.082, 0.900, -0.280], [0.144, 0.884, -0.282], [0.173, 0.849, -0.285], [0.188, 0.795, -0.292], [0.201, 0.738, -0.302], [0.208, 0.684, -0.312]],
  [[0, 0.902, -0.370], [0.085, 0.901, -0.370], [0.152, 0.886, -0.370], [0.180, 0.852, -0.372], [0.193, 0.805, -0.376], [0.203, 0.758, -0.382], [0.212, 0.716, -0.390]],
  [[0, 0.896, -0.450], [0.080, 0.894, -0.450], [0.142, 0.878, -0.450], [0.170, 0.848, -0.450], [0.182, 0.812, -0.452], [0.190, 0.776, -0.455], [0.194, 0.742, -0.458]],
  [[0, 0.846, -0.492], [0.070, 0.844, -0.492], [0.122, 0.834, -0.490], [0.146, 0.818, -0.488], [0.156, 0.800, -0.486], [0.162, 0.780, -0.484], [0.166, 0.758, -0.482]],
];
export const SEAT: Net = [...SEAT_FROM_FRONT].reverse();

/** The footboard behind the peg, turning up at its back against the rear leg's foot: front edge first, the inner end first. */
export const HEEL: Net = [
  [[0.290, 0.336, -0.088], [0.350, 0.337, -0.086], [0.410, 0.337, -0.086], [0.462, 0.336, -0.092]],
  [[0.284, 0.334, -0.150], [0.350, 0.335, -0.150], [0.410, 0.335, -0.150], [0.468, 0.334, -0.150]],
  [[0.284, 0.334, -0.205], [0.350, 0.335, -0.205], [0.410, 0.336, -0.204], [0.474, 0.337, -0.202]],
  [[0.290, 0.344, -0.228], [0.350, 0.347, -0.229], [0.410, 0.350, -0.228], [0.480, 0.352, -0.226]],
  [[0.298, 0.372, -0.238], [0.350, 0.376, -0.239], [0.410, 0.380, -0.239], [0.485, 0.384, -0.238]],
];
/** The heel guard it runs up into, bolted over the leg's outer edge: from the board up. */
export const GUARD: Net = [
  [[0.372, 0.366, -0.236], [0.410, 0.368, -0.236], [0.450, 0.370, -0.236], [0.488, 0.372, -0.238]],
  [[0.386, 0.430, -0.246], [0.420, 0.431, -0.245], [0.458, 0.432, -0.246], [0.496, 0.432, -0.252]],
  [[0.402, 0.492, -0.260], [0.432, 0.494, -0.258], [0.466, 0.494, -0.261], [0.502, 0.492, -0.270]],
  [[0.420, 0.536, -0.272], [0.444, 0.546, -0.272], [0.470, 0.546, -0.274], [0.498, 0.536, -0.282]],
];

/** Where each black extension is bolted to the red, by its photo marks (the left side's; the right is its mirror image). */
export const BOLTS: { front: readonly Vec3[]; rear: readonly Vec3[]; tail: readonly Vec3[]; flap: readonly Vec3[]; heel: readonly Vec3[] } = {
  front: [[0.441, 0.622, 0.297], [0.450, 0.730, 0.353], [0.440, 0.773, 0.475], [0.430, 0.764, 0.620], [0.410, 0.727, 0.762]],
  rear: [[0.463, 0.630, -0.310], [0.471, 0.718, -0.416], [0.482, 0.757, -0.546], [0.490, 0.775, -0.688]],
  tail: [[0.445, 0.742, -0.866], [0.300, 0.692, -0.877], [0.405, 0.692, -0.879]],
  flap: [[0.300, 0.530, 0.243], [0.360, 0.528, 0.242], [0.418, 0.526, 0.241]],
  heel: [[0.452, 0.512, -0.262], [0.430, 0.392, -0.236], [0.330, 0.362, -0.231]],
};

// Making them ------------------------------------------------------------------

/** The black extension's strip beside a moulding: from just over the seam, over the bolts, out to its fold and down its outer face. */
function strip(seams: readonly Vec3[], folds: readonly Vec3[], { drop = 0.021, foot = 1 }: { drop?: number; foot?: number } = {}): Vec3[][] {
  return seams.map((s, i) => {
    const f = folds[i];
    const at = (k: number, up: number): Vec3 => [s[0] + (f[0] - s[0]) * k, s[1] + (f[1] - s[1]) * k + up, s[2] + (f[2] - s[2]) * k];
    // On the leg the way out is backwards, on the top it is up: the strip stands proud whichever it is.
    const w = Math.hypot(f[0] - s[0], f[1] - s[1], f[2] - s[2]);
    const lift = Math.min(0.012, w * 0.12);
    const a = at(-0.04, 0.0035);
    return [a, at(0.33, lift), at(0.72, lift * 1.1), f, [f[0] + 0.003, f[1] - drop * Math.min(1, w / 0.05, (f[2] + 0.84) / 0.04, foot + i * 0.4), f[2]]]; // (dying away at the tail, where the flap takes over, and to `foot` of itself at the leg's foot)
  });
}

const seamOf = (net: Net): Vec3[] => net.map((r) => r[r.length - 1]);

/** The red front moulding, both sides, with the plate its lamps and grille are set in and its edges turned under. */
export function frontPanelGeometry(): THREE.BufferGeometry {
  const net = fairNet(FRONT, FRONT_FINE);
  // The lamps' face dead straight along its top and bottom, where the skin's own curve lifts a hair off the plate.
  const [c0, c1] = FACE_GAP.cols;
  for (const r of FACE_GAP.rows) for (let j = c0 + 1; j < c1; j++) net[r][j] = [net[r][j][0], net[r][c0][1], net[r][c0][2]];
  const lamps = [1, -1].map((s) => ({ ...LAMP, x: s * LAMP.x }));
  const half = mergeGeometries([
    netSkin(net, { gap: FACE_GAP, crease: 1.2 }), // (moulded round, but for the lamps' face)
    turnedEdge(net, 'first', { thick: THICK }),
    turnedEdge(net, 'last', { thick: THICK, back: 0.02 }),
    turnedEdge(net, 'end', { thick: THICK, from: FRONT_TIP * 2 }),
    turnedEdge(net, 'start', { thick: THICK, back: 0.003, to: 9 * 2 }),
  ]);
  return mergeGeometries([bothSides(half), gapPlate(net, FACE_GAP, [...lamps, ...SLOTS])]);
}

/** The red rear moulding, both sides. */
export function rearPanelGeometry(): THREE.BufferGeometry {
  const net = fairNet(REAR, REAR_FINE);
  const foot = net.length - 1;
  return bothSides(mergeGeometries([
    netSkin(net),
    turnedEdge(net, 'first', { thick: THICK, back: 0.02 }),
    turnedEdge(net, 'last', { thick: THICK }),
    turnedEdge(net, 'start', { thick: THICK, back: 0.003, from: foot - 11 * 2, to: foot }),
  ]));
}

/** The inner edge of a black strip where it lies on the red: turned down no further than the red, or it shows inside the wheel arch. */
const LAP = { thick: 0.0022, back: 0.002 };

/** The black extension of one front mudguard, with the flap behind the wheel. `side` +1 is the left. */
export function frontFlareGeometry(side: number): THREE.BufferGeometry {
  const net = lapped(fairNet([...strip(seamOf(FRONT).slice(0, FRONT_TIP), FRONT_FOLD.slice(0, -1)), FRONT_TIP_ROW], { along: 2, across: 1, sharpCols: [3] }), fairNet(FRONT, FRONT_FINE));
  const flap = fairNet([...FLAP].reverse(), { along: 2, across: 1 });
  const g = mergeGeometries([
    netSkin(net), turnedEdge(net, 'start', LAP), turnedEdge(net, 'end', { back: 0.01 }), turnedEdge(net, 'last', { back: 0.004 }),
    netSkin(flap), turnedEdge(flap, 'start'), turnedEdge(flap, 'end', { back: 0.016 }), turnedEdge(flap, 'first'), turnedEdge(flap, 'last', LAP), behindEdge(flap, 'last', { deep: 0.005, over: 0.016, from: 3 }), // (behind its join with the strip)
  ]);
  return side > 0 ? g : otherSide(g);
}

/**
 * A black strip's net lapped over the red it is bolted to: its inner edge 8 mm in from the red's own, point for point, and 2.5 mm proud of it. (Each
 * smoothed on its own, the two part by a millimetre or two near an end, and butted edge to edge they show a slit.)
 */
function lapped(net: Net, red: Net): Net {
  const out = netNormals(red);
  return net.map((row, i): Vec3[] => {
    const [m, k] = [red[i].length - 1, 0.0025];
    const [at, inside, n] = [red[i][m], red[i][m - 1], out[i][m]];
    const w = 0.008 / Math.hypot(inside[0] - at[0], inside[1] - at[1], inside[2] - at[2]);
    const proud = (t: number): Vec3 => [at[0] + (inside[0] - at[0]) * t + n[0] * k, at[1] + (inside[1] - at[1]) * t + n[1] * k, at[2] + (inside[2] - at[2]) * t + n[2] * k];
    return [proud(w), proud(0), ...row.slice(2)]; // (its second point right over the red's edge, or that shows through)
  });
}

/** The black extension of one rear mudguard, round the tail's corner and across its face. */
export function rearFlareGeometry(side: number): THREE.BufferGeometry {
  const seams = seamOf(REAR_FROM_FOOT).slice(0, REAR_FOLD.length);
  const net = lapped(fairNet(strip(seams, REAR_FOLD, { foot: 0.1 }).reverse(), { along: 2, across: 1, sharpCols: [3] }), fairNet(REAR, REAR_FINE).slice((REAR.length - REAR_FOLD.length) * 2));
  // Down the corner: from the strip's own end, lapped over the red's back edge as it is, to the flap's first row, so they are one piece.
  const corner = fairNet([TAIL_FLAP[0].slice(2), TAIL_CORNER, net[0].slice(0, 4)], { along: 2, across: 1 });
  const flap = fairNet([...TAIL_FLAP].reverse(), { along: 2, across: 1 });
  const g = mergeGeometries([
    netSkin(net), turnedEdge(net, 'start', LAP), turnedEdge(net, 'end', { back: 0.01 }), turnedEdge(net, 'last', { back: 0.004 }),
    netSkin(corner), turnedEdge(corner, 'end'), turnedEdge(corner, 'start', { back: 0.004 }),
    netSkin(flap), turnedEdge(flap, 'first'), turnedEdge(flap, 'start'), turnedEdge(flap, 'end'),
  ]);
  return side > 0 ? g : otherSide(g);
}

/** The tank cover, right across. */
export function tankGeometry(): THREE.BufferGeometry {
  const net = fairNet(TANK, { along: 3, across: 2 });
  return bothSides(mergeGeometries([netSkin(net), turnedEdge(net, 'end', { back: 0.025 }), turnedEdge(net, 'first'), turnedEdge(net, 'last')]));
}

/** One side cover. */
export function sidePanelGeometry(side: number): THREE.BufferGeometry {
  const net = fairNet(SIDE, { along: 2, across: 2 });
  const g = mergeGeometries([netSkin(net), turnedEdge(net, 'end', { back: 0.02 }), turnedEdge(net, 'first'), turnedEdge(net, 'start')]);
  return side > 0 ? g : otherSide(g);
}

/** The seat's cover, closed underneath, one surface so that it comes off in one piece. */
export function seatGeometry(): THREE.BufferGeometry {
  const under = SEAT.map((row): Vec3[] => {
    const low = row[row.length - 1];
    return [...row, [low[0] - 0.02, low[1] - 0.004, low[2]], [0, 0.712, low[2]]]; // flat across the pan, its edge hanging below it at the front
  });
  const net = fairNet(under, { along: 3, across: 2, sharpCols: [6, 7] });
  const cap = (row: readonly Vec3[], flip: boolean) => {
    const mid: Vec3 = [0, (row[0][1] + row[row.length - 1][1]) / 2, row[0][2]];
    return netSkin([row, row.map(() => mid)], { flip });
  };
  return bothSides(mergeGeometries([netSkin(net), cap(net[0], true), cap(net[net.length - 1], false)]));
}

/** Strips in the dark behind the grooves round the seat and at the front of the tank cover, and behind the front leg's inner one, so no light comes through them. */
export function grooveBacks(): THREE.BufferGeometry {
  return bothSides(mergeGeometries([
    behindEdge(SEAT, 'last'), behindEdge(TANK, 'last', { from: 6 }), behindEdge(SIDE, 'start', { over: 0.036 }), netSkin(SIDE.map(([[x, y, z]]): Vec3[] => [[x - 0.001, y - 0.012, z], [x - 0.060, y - 0.012, z]])), // (a ledge in under the seat along the side covers' tops)
    behindEdge(FRONT, 'start', { from: 2, to: 5, deep: 0.008 }),
  ]));
}

/** The seam round the seat, where its top is sewn to its sides: the line the piping follows, from the back round the front on one side. */
export const seatSeam = (): Vec3[] => fairNet(SEAT, { along: 3, across: 1 }).map((r) => r[3]);

/** The footboard and heel guard of one side. */
export function heelGeometry(side: number): THREE.BufferGeometry {
  const board = fairNet([...HEEL].reverse(), { along: 2, across: 1 });
  const guard = fairNet([...GUARD].reverse(), { along: 2, across: 2 });
  const edges = ['first', 'last', 'start', 'end'] as const;
  const g = mergeGeometries([
    netSkin(board), turnedEdge(board, 'first', { thick: 0.003, back: 0.002 }), turnedEdge(board, 'last', { thick: 0.007, back: 0.02 }), ...edges.slice(2).map((e) => turnedEdge(board, e, { thick: 0.007, back: 0.012, from: 3 })),
    netSkin(guard), ...edges.filter((e) => e !== 'last').map((e) => turnedEdge(guard, e, { thick: e === 'end' ? 0.008 : 0.004, back: 0.006 })),
  ]);
  return side > 0 ? g : otherSide(g);
}

/** Where its mudguards end, and how near their black edges come to the wheels' middles: clear of the tyres all round. */
export const FARM300 = {
  front: { to: Math.max(...FRONT.flat().map((p) => p[2])) },
  rear: { to: Math.min(...REAR.flat().map((p) => p[2])) },
  archR: Math.min(
    ...[...FRONT_FOLD, ...FLAP.flat()].map((p) => Math.hypot(p[1] - 0.021 - 0.3, p[2] - 0.62)), ...[...REAR_FOLD].map((p) => Math.hypot(p[1] - 0.021 - 0.3, p[2] + 0.62)),
  ),
};
