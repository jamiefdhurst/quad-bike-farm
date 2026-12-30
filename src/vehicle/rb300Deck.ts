import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { type Vec3 } from './detail/moulded.ts';
import { behindEdge, bothSides, fairLine, fairNet, netNormals, netSkin, otherSide, turnedEdge, type Net, type SkinOpts } from './detail/plastics.ts';

// The RB300's plastics, tank cover and seat, measured off the photos of one machine of 1999 (#2333; the issue has the links). Where each
// camera stood was worked out from points marked in two or more of the photos, the published wheelbase (1.200 m) as the rule and the two sides mirror
// images; each line was then marked in two photos and met in space. The tank cover, hidden by a bag on that one, is off an older one's photos.
// Metres, x out from the middle (the left side; the right is its mirror image), y up from the ground, z forward. Pure geometry, no materials, so it
// can be tested in node.
//
// Each moulding is a net (detail/plastics.ts): rows from one end of it to the other, and in each row the same columns from the middle outwards.

/** How thick the plastic is: what shows at its turned-under edges. The black extensions are twice that. */
const THICK = 0.004;

/** The front moulding: from the foot behind the wheel up the back of the arch, over the flat top and forward to its front edge. The last column is where the black is bolted on. */
export const FRONT: Net = [
  [[0.235, 0.552, 0.214], [0.265, 0.552, 0.214], [0.295, 0.551, 0.215], [0.325, 0.550, 0.217], [0.355, 0.548, 0.222], [0.380, 0.545, 0.235], [0.401, 0.541, 0.264], [0.411, 0.538, 0.301]],
  [[0.235, 0.622, 0.258], [0.265, 0.622, 0.258], [0.295, 0.622, 0.259], [0.327, 0.622, 0.261], [0.358, 0.622, 0.267], [0.387, 0.621, 0.281], [0.413, 0.620, 0.309], [0.427, 0.619, 0.345]],
  [[0.230, 0.694, 0.304], [0.261, 0.694, 0.305], [0.293, 0.694, 0.306], [0.328, 0.694, 0.308], [0.362, 0.694, 0.314], [0.392, 0.692, 0.330], [0.416, 0.689, 0.362], [0.423, 0.684, 0.402]],
  [[0.215, 0.745, 0.350], [0.250, 0.746, 0.350], [0.288, 0.748, 0.350], [0.327, 0.749, 0.352], [0.364, 0.748, 0.358], [0.396, 0.744, 0.374], [0.416, 0.732, 0.402], [0.420, 0.714, 0.436]],
  [[0.172, 0.776, 0.415], [0.194, 0.7825, 0.415], [0.217, 0.7885, 0.415], [0.287, 0.801, 0.417], [0.356, 0.801, 0.420], [0.398, 0.790, 0.428], [0.425, 0.768, 0.444], [0.433, 0.742, 0.464]],
  [[0.165, 0.789, 0.470], [0.172, 0.7915, 0.470], [0.181, 0.7945, 0.470], [0.262, 0.814, 0.471], [0.362, 0.817, 0.473], [0.408, 0.807, 0.478], [0.438, 0.786, 0.488], [0.449, 0.760, 0.500]],
  // From here right across, under the cowl's foot: the middle stands a step above the rest, narrowing to the front.
  [[0, 0.826, 0.548], [0.140, 0.814, 0.545], [0.160, 0.797, 0.545], [0.235, 0.815, 0.544], [0.310, 0.821, 0.543], [0.390, 0.815, 0.542], [0.446, 0.796, 0.541], [0.467, 0.773, 0.540]],
  [[0, 0.822, 0.620], [0.118, 0.814, 0.620], [0.142, 0.798, 0.620], [0.225, 0.809, 0.620], [0.305, 0.813, 0.620], [0.385, 0.809, 0.620], [0.440, 0.797, 0.620], [0.461, 0.782, 0.620]],
  [[0, 0.805, 0.699], [0.100, 0.800, 0.699], [0.125, 0.791, 0.699], [0.208, 0.795, 0.698], [0.290, 0.796, 0.696], [0.365, 0.794, 0.694], [0.418, 0.786, 0.684], [0.438, 0.779, 0.668]],
  [[0, 0.764, 0.757], [0.090, 0.763, 0.757], [0.116, 0.760, 0.758], [0.195, 0.761, 0.758], [0.270, 0.763, 0.757], [0.335, 0.766, 0.752], [0.379, 0.769, 0.740], [0.403, 0.774, 0.717]],
];
const FRONT_FINE = { along: 2, across: 2, sharpCols: [1, 2] } satisfies SkinOpts;
/** The front extension's outer lip, from its foot up, over the wheel, round the corner and across the nose to the middle: a point for each point of the moulding's own edge. */
export const FRONT_LIP: readonly Vec3[] = [
  [0.504, 0.526, 0.332], [0.492, 0.604, 0.388], [0.488, 0.662, 0.431], [0.498, 0.704, 0.459], [0.522, 0.730, 0.480], [0.548, 0.747, 0.508], [0.558, 0.751, 0.552],
  [0.554, 0.747, 0.628], [0.550, 0.739, 0.695], [0.541, 0.729, 0.775],
  [0.490, 0.727, 0.838], [0.422, 0.720, 0.858], [0.345, 0.716, 0.862], [0.262, 0.724, 0.862], [0.165, 0.741, 0.862], [0.095, 0.752, 0.862], [0, 0.757, 0.862],
];

/** The black shield below its foot, behind the wheel: from the bottom up, the inner edge first. */
export const SHIELD: Net = [
  [[0.262, 0.218, 0.182], [0.330, 0.206, 0.185], [0.405, 0.194, 0.196], [0.468, 0.186, 0.213], [0.516, 0.186, 0.240]],
  [[0.254, 0.330, 0.191], [0.328, 0.328, 0.195], [0.404, 0.326, 0.206], [0.468, 0.324, 0.231], [0.513, 0.323, 0.270]],
  [[0.238, 0.450, 0.202], [0.326, 0.449, 0.207], [0.401, 0.446, 0.226], [0.460, 0.442, 0.255], [0.508, 0.438, 0.290]],
  [[0.236, 0.502, 0.206], [0.326, 0.500, 0.210], [0.399, 0.498, 0.243], [0.455, 0.496, 0.290], [0.509, 0.494, 0.302]],
  // Its top is up inside the painted foot and the extension's, all the way across.
  [[0.234, 0.564, 0.2275], [0.325, 0.562, 0.2305], [0.396, 0.554, 0.2706], [0.449, 0.545, 0.327], [0.503, 0.536, 0.340]],
];

/** The rear moulding, from its foot ahead of the wheel up beside the seat, over the top and down the leaning back to its lower edge. */
const REAR_FROM_FOOT: Net = [
  [[0.238, 0.556, -0.222], [0.275, 0.553, -0.224], [0.315, 0.550, -0.227], [0.355, 0.547, -0.230], [0.395, 0.543, -0.234], [0.425, 0.540, -0.241], [0.444, 0.537, -0.251], [0.452, 0.535, -0.262]],
  [[0.236, 0.622, -0.243], [0.275, 0.622, -0.252], [0.318, 0.622, -0.262], [0.360, 0.621, -0.272], [0.400, 0.619, -0.281], [0.432, 0.616, -0.291], [0.452, 0.613, -0.303], [0.460, 0.610, -0.318]],
  [[0.228, 0.680, -0.282], [0.272, 0.692, -0.300], [0.318, 0.697, -0.315], [0.363, 0.698, -0.325], [0.405, 0.696, -0.332], [0.438, 0.691, -0.340], [0.458, 0.685, -0.350], [0.466, 0.680, -0.362]],
  [[0.212, 0.718, -0.348], [0.262, 0.742, -0.358], [0.315, 0.757, -0.368], [0.363, 0.764, -0.374], [0.406, 0.763, -0.380], [0.440, 0.753, -0.386], [0.460, 0.739, -0.395], [0.468, 0.724, -0.405]],
  [[0.198, 0.744, -0.430], [0.255, 0.774, -0.436], [0.312, 0.797, -0.442], [0.362, 0.808, -0.446], [0.405, 0.807, -0.450], [0.438, 0.793, -0.455], [0.457, 0.770, -0.462], [0.463, 0.746, -0.470]],
  [[0.186, 0.768, -0.522], [0.250, 0.796, -0.525], [0.310, 0.815, -0.528], [0.360, 0.825, -0.529], [0.405, 0.823, -0.530], [0.441, 0.808, -0.530], [0.461, 0.784, -0.530], [0.468, 0.758, -0.530]],
  // Behind the seat and right across under the rack.
  [[0, 0.768, -0.556], [0.165, 0.772, -0.560], [0.290, 0.816, -0.580], [0.355, 0.829, -0.590], [0.405, 0.828, -0.592], [0.444, 0.813, -0.592], [0.467, 0.792, -0.591], [0.476, 0.771, -0.590]],
  [[0, 0.804, -0.630], [0.160, 0.807, -0.632], [0.280, 0.821, -0.645], [0.355, 0.833, -0.652], [0.408, 0.832, -0.654], [0.449, 0.817, -0.654], [0.473, 0.797, -0.652], [0.481, 0.779, -0.650]],
  [[0, 0.808, -0.725], [0.160, 0.810, -0.726], [0.280, 0.821, -0.730], [0.355, 0.832, -0.731], [0.408, 0.831, -0.729], [0.449, 0.815, -0.726], [0.472, 0.796, -0.722], [0.480, 0.779, -0.720]],
  [[0, 0.790, -0.778], [0.160, 0.792, -0.778], [0.280, 0.800, -0.777], [0.355, 0.807, -0.775], [0.405, 0.804, -0.772], [0.441, 0.791, -0.768], [0.462, 0.776, -0.761], [0.473, 0.763, -0.752]],
  [[0, 0.734, -0.806], [0.160, 0.735, -0.806], [0.280, 0.737, -0.807], [0.350, 0.738, -0.806], [0.398, 0.738, -0.803], [0.431, 0.738, -0.799], [0.453, 0.738, -0.793], [0.466, 0.738, -0.787]],
  [[0, 0.664, -0.838], [0.160, 0.667, -0.838], [0.280, 0.667, -0.840], [0.350, 0.667, -0.842], [0.395, 0.669, -0.844], [0.426, 0.674, -0.847], [0.443, 0.682, -0.849], [0.452, 0.692, -0.850]],
];
/** Tail first, so that every net here runs forwards and its skin looks out. */
export const REAR: Net = [...REAR_FROM_FOOT].reverse();
const REAR_FINE = { along: 2, across: 2 } satisfies SkinOpts;
/** The rear extension's outer lip: up from its foot, over the wheel, and at the back turning down to the flap. */
const REAR_LIP_FROM_FOOT: readonly Vec3[] = [
  [0.553, 0.527, -0.276], [0.560, 0.602, -0.311], [0.562, 0.666, -0.349], [0.560, 0.707, -0.398], [0.555, 0.724, -0.464], [0.553, 0.731, -0.528],
  [0.554, 0.741, -0.592], [0.557, 0.754, -0.655], [0.560, 0.765, -0.713], [0.560, 0.749, -0.752], [0.557, 0.720, -0.792], [0.553, 0.666, -0.835],
];
export const REAR_LIP: readonly Vec3[] = [...REAR_LIP_FROM_FOOT].reverse();

/** The big black flap that hangs from the back of each rear mudguard behind the wheel: from its foot up. */
export const FLAP: Net = [
  [[0.268, 0.437, -0.970], [0.345, 0.437, -0.973], [0.425, 0.439, -0.974], [0.478, 0.443, -0.973], [0.504, 0.449, -0.970]],
  [[0.262, 0.520, -0.930], [0.345, 0.520, -0.932], [0.432, 0.521, -0.932], [0.498, 0.524, -0.926], [0.527, 0.533, -0.910]],
  [[0.248, 0.610, -0.877], [0.342, 0.610, -0.880], [0.436, 0.611, -0.878], [0.515, 0.613, -0.869], [0.544, 0.618, -0.854]],
  [[0.236, 0.682, -0.8435], [0.340, 0.682, -0.8465], [0.428, 0.684, -0.8505], [0.510, 0.686, -0.841], [0.550, 0.690, -0.826]],
];
/** The bite out of the right one's inner edge, round the silencer: how far each of its rows starts further out. */
const BITE = [0, 0.045, 0.040, 0];

/** The black shield below the rear moulding's foot, ahead of the wheel: from the top down. */
export const REAR_SHIELD: Net = [
  [[0.232, 0.568, -0.2325], [0.315, 0.562, -0.2370], [0.394, 0.555, -0.2445], [0.452, 0.547, -0.2720], [0.515, 0.541, -0.2810], [0.547, 0.536, -0.2865]],
  [[0.243, 0.400, -0.203], [0.315, 0.400, -0.205], [0.394, 0.399, -0.208], [0.455, 0.398, -0.214], [0.515, 0.397, -0.226], [0.545, 0.396, -0.246]],
  [[0.248, 0.250, -0.178], [0.315, 0.249, -0.180], [0.394, 0.248, -0.183], [0.450, 0.246, -0.188], [0.505, 0.244, -0.200], [0.532, 0.244, -0.216]],
];
/** And its inner side, which runs forward under the side panel to the engine: back to front, from the top down. */
export const REAR_SHIELD_SIDE: Net = [
  [[0.232, 0.568, -0.2325], [0.243, 0.400, -0.203], [0.248, 0.250, -0.178]],
  [[0.229, 0.576, -0.160], [0.241, 0.410, -0.155], [0.244, 0.256, -0.150]],
  [[0.226, 0.582, -0.092], [0.235, 0.430, -0.108], [0.238, 0.266, -0.124]],
];

/** The tank cover, black, from its sloping face ahead of the bars back to where the seat runs up it: the middle first, its lower edge last. */
const TANK_FROM_FRONT: Net = [
  [[0, 0.842, 0.557], [0.068, 0.840, 0.557], [0.116, 0.833, 0.556], [0.146, 0.823, 0.555], [0.162, 0.812, 0.553], [0.170, 0.800, 0.550]],
  [[0, 0.880, 0.500], [0.066, 0.879, 0.500], [0.112, 0.871, 0.500], [0.139, 0.852, 0.497], [0.155, 0.826, 0.492], [0.163, 0.800, 0.485]],
  [[0, 0.914, 0.448], [0.064, 0.913, 0.448], [0.106, 0.904, 0.447], [0.132, 0.879, 0.443], [0.148, 0.846, 0.436], [0.156, 0.806, 0.428]],
  [[0, 0.921, 0.365], [0.070, 0.920, 0.365], [0.115, 0.911, 0.364], [0.142, 0.886, 0.360], [0.155, 0.856, 0.354], [0.161, 0.822, 0.345]],
  [[0, 0.927, 0.255], [0.075, 0.925, 0.255], [0.122, 0.916, 0.255], [0.148, 0.894, 0.252], [0.161, 0.869, 0.250], [0.168, 0.843, 0.248]],
  [[0, 0.923, 0.150], [0.074, 0.921, 0.150], [0.122, 0.911, 0.150], [0.150, 0.891, 0.148], [0.166, 0.866, 0.146], [0.176, 0.840, 0.144]],
  [[0, 0.892, 0.058], [0.068, 0.891, 0.058], [0.114, 0.885, 0.056], [0.144, 0.871, 0.052], [0.163, 0.852, 0.046], [0.174, 0.830, 0.036]],
  [[0, 0.845, -0.030], [0.062, 0.845, -0.030], [0.106, 0.840, -0.030], [0.134, 0.830, -0.026], [0.150, 0.818, -0.020], [0.160, 0.806, -0.012]],
];
export const TANK: Net = [...TANK_FROM_FRONT].reverse();
/** Its filler cap: on the middle of the crown, ahead of you. */
export const TANK_CAP = { y: 0.9275, z: 0.222, lean: 0.0 } as const;

/** Below it, the body-coloured side between the front mudguard and the seat, arched over the engine: back to front, from the top down. */
export const MIDDLE: Net = [
  [[0.158, 0.826, 0.004], [0.174, 0.790, -0.020], [0.182, 0.750, -0.048], [0.184, 0.712, -0.098]],
  [[0.166, 0.846, 0.075], [0.186, 0.796, 0.070], [0.200, 0.745, 0.052], [0.207, 0.686, 0.018]],
  [[0.168, 0.850, 0.160], [0.190, 0.798, 0.160], [0.206, 0.747, 0.158], [0.215, 0.692, 0.150]],
  [[0.160, 0.852, 0.248], [0.186, 0.802, 0.250], [0.209, 0.750, 0.254], [0.223, 0.690, 0.258]],
  [[0.140, 0.804, 0.500], [0.1645, 0.785, 0.486], [0.198, 0.742, 0.398], [0.224, 0.694, 0.324]], // on up under the front mudguard's inner edge, so nothing dark shows between them
];
/** The side panel under the seat, one with the rear mudguard: back to front, from the seat's edge down, its front corner running forward to a point. */
export const SIDE: Net = [
  [[0.198, 0.744, -0.430], [0.212, 0.718, -0.348], [0.228, 0.680, -0.282], [0.236, 0.622, -0.243], [0.238, 0.556, -0.222]],
  [[0.180, 0.726, -0.310], [0.200, 0.705, -0.265], [0.218, 0.667, -0.226], [0.229, 0.615, -0.202], [0.235, 0.558, -0.187]],
  [[0.177, 0.717, -0.200], [0.199, 0.701, -0.182], [0.214, 0.664, -0.166], [0.227, 0.613, -0.156], [0.234, 0.561, -0.146]],
  [[0.180, 0.715, -0.100], [0.199, 0.700, -0.100], [0.214, 0.664, -0.106], [0.226, 0.614, -0.113], [0.234, 0.563, -0.120]],
  [[0.207, 0.687, 0.022], [0.209, 0.676, 0.012], [0.213, 0.655, -0.008], [0.224, 0.612, -0.047], [0.234, 0.566, -0.088]],
];

/** The seat, one long dish running up the back of the tank cover: the middle first, the lower edge last. Its dip is filled 7 cm, as a rider sits at a fixed height. */
const SEAT_FROM_FRONT: Net = [
  [[0, 0.900, 0.062], [0.045, 0.900, 0.060], [0.085, 0.898, 0.056], [0.116, 0.893, 0.050], [0.136, 0.886, 0.042], [0.148, 0.878, 0.034], [0.155, 0.868, 0.026]],
  [[0, 0.921, 0.018], [0.060, 0.919, 0.018], [0.105, 0.911, 0.016], [0.136, 0.892, 0.010], [0.152, 0.865, 0.004], [0.161, 0.838, 0.000], [0.165, 0.812, -0.004]],
  [[0, 0.909, -0.040], [0.068, 0.907, -0.040], [0.118, 0.898, -0.042], [0.147, 0.875, -0.046], [0.162, 0.838, -0.050], [0.169, 0.797, -0.052], [0.172, 0.756, -0.053]],
  [[0, 0.894, -0.100], [0.075, 0.893, -0.100], [0.130, 0.884, -0.100], [0.158, 0.860, -0.102], [0.171, 0.818, -0.104], [0.177, 0.765, -0.106], [0.179, 0.716, -0.108]],
  [[0, 0.888, -0.190], [0.082, 0.887, -0.190], [0.141, 0.879, -0.190], [0.168, 0.855, -0.191], [0.180, 0.812, -0.193], [0.183, 0.762, -0.195], [0.181, 0.714, -0.197]],
  [[0, 0.890, -0.290], [0.086, 0.889, -0.290], [0.148, 0.881, -0.290], [0.176, 0.857, -0.291], [0.188, 0.815, -0.293], [0.190, 0.765, -0.295], [0.186, 0.716, -0.297]],
  [[0, 0.896, -0.390], [0.087, 0.895, -0.390], [0.150, 0.887, -0.390], [0.180, 0.862, -0.391], [0.194, 0.822, -0.393], [0.196, 0.772, -0.395], [0.191, 0.725, -0.397]],
  [[0, 0.896, -0.470], [0.085, 0.895, -0.470], [0.146, 0.887, -0.470], [0.175, 0.864, -0.470], [0.189, 0.830, -0.471], [0.191, 0.790, -0.472], [0.187, 0.750, -0.474]],
  [[0, 0.884, -0.540], [0.078, 0.883, -0.540], [0.132, 0.875, -0.540], [0.158, 0.855, -0.540], [0.170, 0.828, -0.540], [0.173, 0.800, -0.540], [0.171, 0.774, -0.540]],
  [[0, 0.848, -0.586], [0.070, 0.847, -0.586], [0.117, 0.841, -0.585], [0.140, 0.828, -0.584], [0.150, 0.812, -0.583], [0.154, 0.798, -0.582], [0.153, 0.786, -0.580]],
];
export const SEAT: Net = [...SEAT_FROM_FRONT].reverse();

// Making them ------------------------------------------------------------------

const pick = (g: THREE.BufferGeometry, side: number): THREE.BufferGeometry => (side > 0 ? g : otherSide(g));
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const going = (a: Vec3, b: Vec3, k: number): Vec3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const unit = (a: Vec3): Vec3 => going([0, 0, 0], a, 1 / (Math.hypot(...a) || 1));

const frontNet = () => fairNet(FRONT, FRONT_FINE);
const rearNet = () => fairNet(REAR, REAR_FINE);

/** The front moulding, right across. */
export function frontPanelGeometry(): THREE.BufferGeometry {
  const net = frontNet();
  return bothSides(mergeGeometries([
    netSkin(net, { crease: 0.7 }), turnedEdge(net, 'end', { thick: THICK, back: 0.010 }), turnedEdge(net, 'last', { thick: THICK, back: 0.010 }),
    turnedEdge(net, 'first', { thick: THICK, back: 0.008 }), turnedEdge(net, 'start', { thick: THICK, back: 0.006, to: 10 }),
  ]));
}

/** The rear one, right across behind the seat. */
export function rearPanelGeometry(): THREE.BufferGeometry {
  const net = rearNet();
  const last = net.length - 1;
  return bothSides(mergeGeometries([
    netSkin(net), turnedEdge(net, 'end', { thick: THICK, back: 0.010 }), turnedEdge(net, 'first', { thick: THICK, back: 0.014 }),
    turnedEdge(net, 'last', { thick: THICK, back: 0.008 }), turnedEdge(net, 'start', { thick: THICK, back: 0.008, from: last - 10, to: last }),
  ]));
}

/**
 * A black extension: bolted over the paint's edge, which it laps by 1 cm and stands 3 mm proud of, out nearly flat to its thick lip. `edge` runs
 * along the paint's, as [the edge, the way in from it, the way out of the skin].
 */
function extension(edge: readonly { at: Vec3; inward: Vec3; out: Vec3 }[], lip: readonly Vec3[]): Vec3[][] {
  const fine = fairLine(lip, 2);
  return edge.map(({ at, inward, out }, i) => {
    const over = going(at, out, 0.0030);
    const l = fine[i];
    const along = sub(l, over);
    const crown = (k: number, up: number): Vec3 => { const p = going(over, along, k); return [p[0], p[1] + up, p[2]]; };
    return [going(going(at, inward, 0.010), out, 0.0028), over, crown(0.45, 0.006), crown(0.90, 0.004), l];
  });
}

/** One front extension's net, from its foot over the wheel, round the corner and across the nose to the middle. */
export function frontFlareNet(): Vec3[][] {
  const net = frontNet();
  const n = netNormals(net);
  const [r, c] = [net.length - 1, net[0].length - 1];
  const edge = net.map((row, i) => ({ at: row[c], inward: unit(sub(row[c - 1], row[c])), out: n[i][c] }));
  edge[r].inward = unit(going(edge[r].inward, unit(sub(net[r - 1][c], net[r][c])), 1));
  for (let j = c - 1; j >= 0; j--) edge.push({ at: net[r][j], inward: unit(sub(net[r - 1][j], net[r][j])), out: n[r][j] });
  return extension(edge, FRONT_LIP);
}
/** One rear extension's, from the flap forward over the wheel to its foot. */
export function rearFlareNet(): Vec3[][] {
  const net = rearNet();
  const n = netNormals(net);
  const c = net[0].length - 1;
  return extension(net.map((row, i) => ({ at: row[c], inward: unit(sub(row[c - 1], row[c])), out: n[i][c] })), REAR_LIP);
}
const blackSkin = (net: Vec3[][], ends: ('first' | 'last')[], lip = THICK * 2) => mergeGeometries([
  netSkin(net, { crease: 0.9 }), turnedEdge(net, 'end', { thick: lip, back: 0.012 }), turnedEdge(net, 'start', { thick: 0.0028, back: 0.001 }),
  ...ends.map((e) => turnedEdge(net, e, { thick: THICK, back: 0.012 })),
]);

/** One front extension, with half the apron across the nose and the shield below its foot. */
export function frontFlareGeometry(side: number): THREE.BufferGeometry {
  const shield = fairNet(SHIELD, { along: 1, across: 2 });
  return pick(mergeGeometries([
    blackSkin(frontFlareNet(), ['first'], 0.012),
    netSkin(shield), turnedEdge(shield, 'end', { thick: THICK, back: 0.014 }), turnedEdge(shield, 'first', { thick: THICK, back: 0.010 }), turnedEdge(shield, 'start', { thick: THICK, back: 0.014 }),
  ]), side);
}

/** The flap on one side. */
export function flapNet(side: number): Vec3[][] {
  return fairNet(FLAP.map((row, i) => (side > 0 ? row : row.map((p, j): Vec3 => [p[0] + BITE[i] * (1 - j / 4) ** 2, p[1], p[2]]))), { along: 2, across: 1 });
}

/** One rear extension, with the flap behind the wheel and the shield ahead of it. */
export function rearFlareGeometry(side: number): THREE.BufferGeometry {
  const flap = flapNet(side);
  const shield = fairNet(REAR_SHIELD, { along: 2, across: 1 });
  const inner = fairNet(REAR_SHIELD_SIDE, { along: 1, across: 1 });
  return pick(mergeGeometries([
    blackSkin(rearFlareNet(), ['last']),
    netSkin(flap), turnedEdge(flap, 'end', { thick: THICK, back: 0.012 }), turnedEdge(flap, 'start', { thick: THICK, back: 0.012 }), turnedEdge(flap, 'first', { thick: THICK, back: 0.012 }), turnedEdge(flap, 'last', { thick: 0.003, back: 0.001 }), behindEdge(flap, 'last', { deep: 0.006, under: 0.008, over: 0.030 }),
    netSkin(shield), turnedEdge(shield, 'end', { thick: THICK, back: 0.014 }), turnedEdge(shield, 'last', { thick: THICK, back: 0.010 }),
    netSkin(inner), turnedEdge(inner, 'last', { thick: THICK, back: 0.014 }), turnedEdge(inner, 'end', { thick: THICK, back: 0.010 }),
  ]), side);
}

/** The tank cover, right across, with its face. */
export function tankGeometry(): THREE.BufferGeometry {
  const net = fairNet(TANK, { along: 2, across: 2, sharpRows: [5] });
  return bothSides(mergeGeometries([netSkin(net, { crease: 0.7 }), turnedEdge(net, 'end', { back: 0.012 }), turnedEdge(net, 'last', { back: 0.012 })]));
}

/** One side: the panel under the seat and the piece ahead of it over the engine, one moulding to look at. */
export function sidePanelGeometry(side: number): THREE.BufferGeometry {
  const [panel, mid] = [fairNet(SIDE, { along: 2, across: 1 }), fairNet(MIDDLE, { along: 2, across: 1 })];
  return pick(mergeGeometries([
    netSkin(panel), turnedEdge(panel, 'end', { back: 0.02 }), turnedEdge(panel, 'last', { back: 0.02 }), turnedEdge(panel, 'start', { back: 0.01 }),
    netSkin(mid), turnedEdge(mid, 'end', { back: 0.02 }), turnedEdge(mid, 'first', { back: 0.01 }),
  ]), side);
}

/** How high the pan under the seat is, and what its cover comes down round. */
const PAN = 0.742;
/** The seat's cover, closed underneath. */
export function seatGeometry(): THREE.BufferGeometry {
  const under = SEAT.map((row): Vec3[] => {
    const low = row[row.length - 1];
    return [...row, [low[0] - 0.02, low[1] - 0.004, low[2]], [0, Math.max(PAN, low[1] - 0.006), low[2]]];
  });
  const net = fairNet(under, { along: 2, across: 2, sharpCols: [6, 7] });
  const cap = (row: readonly Vec3[], flip: boolean) => {
    const mid: Vec3 = [0, (row[0][1] + row[row.length - 1][1]) / 2, row[0][2]];
    return netSkin([row, row.map(() => mid)], { flip });
  };
  return bothSides(mergeGeometries([netSkin(net), cap(net[0], true), cap(net[net.length - 1], false)]));
}
/** The line its cover is stitched along, where the top meets the sides, on the left. */
export const seatSeam = (): Vec3[] => fairNet(SEAT, { along: 2, across: 1 }).map((r) => r[3]);

/** Strips in the dark behind the grooves round the seat, the tank cover and the side panels, so no light comes through them. */
export function grooveBacks(): THREE.BufferGeometry {
  const [seat, tank, mid] = [fairNet(SEAT, { along: 2, across: 1 }), fairNet(TANK, { along: 2, across: 1 }), fairNet(MIDDLE, { along: 2, across: 1 })];
  return bothSides(mergeGeometries([
    behindEdge(seat, 'end', { deep: 0.014, over: 0.024, to: 14 }), behindEdge(seat, 'end', { deep: 0.014, over: 0.004, from: 14 }), behindEdge(tank, 'end', { deep: 0.010, over: 0.024 }), behindEdge(mid, 'last', { deep: 0.008, over: 0.024 }), behindEdge(fairNet(MIDDLE, { along: 1, across: 2 }), 'first', { deep: 0.006, over: 0.04 }),
    behindEdge(fairNet(SIDE, { along: 2, across: 1 }), 'start', { deep: 0.012, over: 0.035 }),
    behindEdge(fairNet(REAR.slice(-7), { along: 2, across: 1 }), 'start', { deep: 0.012, over: 0.035 }), behindEdge(fairNet(SIDE, { along: 1, across: 2 }), 'last', { deep: 0.010, over: 0.024, to: 4 }),
    behindEdge(fairNet(SIDE, { along: 1, across: 2 }), 'first', { deep: 0.008, over: 0.02 }), behindEdge(fairNet(FRONT.slice(0, 6), { along: 2, across: 1 }), 'start', { deep: 0.012, over: 0.03 }),
    behindEdge(fairNet(SEAT, { along: 1, across: 2 }), 'last', { deep: 0.012, over: 0.004 }),
  ]));
}

/** Where its mudguards end, and how near their lips come to the wheels' middles: clear of the tyres all round. */
export const RB300 = {
  front: { to: Math.max(...FRONT_LIP.map((p) => p[2])) },
  rear: { to: Math.min(...FLAP.flat().map((p) => p[2])) },
  half: Math.max(...[...REAR_LIP, ...FRONT_LIP].map((p) => p[0])),
  archR: Math.min(...FRONT_LIP.map((p) => Math.hypot(p[1] - 0.3, p[2] - 0.62)), ...REAR_LIP.map((p) => Math.hypot(p[1] - 0.3, p[2] + 0.62))),
};
