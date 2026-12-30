import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { type Vec3 } from './detail/moulded.ts';
import { behindEdge, bothSides, fairLine, fairNet, footLining, forSide, netColumns, netSkin, seatPart, splitSkin, turnedEdge, type Net, type SkinOpts } from './detail/plastics.ts';

// The Ursa's plastics, tank cover and seat, measured off photos of a real one of 2006 seen from ten places (#2337; the issue has the links). Where
// each camera stood was worked out from 19 points marked in two or more of the ten, the published wheelbase (1.233 m) as the rule and the two sides mirror
// images; each line was then marked in up to four photos, met in space and averaged. Metres, x out from the middle (the left side; the right is its
// mirror image), y up from the ground, z forward. Pure geometry, no materials, so it can be tested in node.

/** How thick the plastic is: what shows at its turned-under edges. */
const THICK = 0.004;

/**
 * The front mudguard, from its foot behind the wheel up the back of the arch, along the top and down to the nose. The flat of it, where the rack
 * stands, is inside a raised band that runs round the arch: the fifth and sixth columns are the band's inner foot and its crest, the last the arch's lip.
 */
export const FRONT: Net = [
  [[0.255, 0.552, 0.222], [0.305, 0.552, 0.212], [0.360, 0.552, 0.207], [0.415, 0.552, 0.205], [0.452, 0.552, 0.206], [0.480, 0.552, 0.211], [0.500, 0.552, 0.223], [0.507, 0.552, 0.241]],
  [[0.238, 0.660, 0.226], [0.297, 0.660, 0.214], [0.355, 0.660, 0.209], [0.413, 0.660, 0.208], [0.450, 0.661, 0.209], [0.478, 0.661, 0.214], [0.503, 0.658, 0.234], [0.512, 0.655, 0.261]],
  [[0.214, 0.747, 0.284], [0.285, 0.752, 0.258], [0.348, 0.754, 0.243], [0.409, 0.754, 0.234], [0.444, 0.755, 0.233], [0.473, 0.753, 0.238], [0.504, 0.745, 0.262], [0.517, 0.733, 0.292]],
  [[0.225, 0.788, 0.320], [0.290, 0.797, 0.302], [0.349, 0.802, 0.288], [0.405, 0.803, 0.279], [0.438, 0.808, 0.277], [0.468, 0.809, 0.281], [0.509, 0.801, 0.304], [0.529, 0.786, 0.335]],
  [[0.225, 0.817, 0.358], [0.290, 0.829, 0.355], [0.348, 0.834, 0.350], [0.400, 0.836, 0.345], [0.436, 0.850, 0.345], [0.469, 0.857, 0.348], [0.515, 0.843, 0.364], [0.538, 0.820, 0.380]],
  [[0.216, 0.843, 0.405], [0.284, 0.853, 0.412], [0.344, 0.857, 0.412], [0.396, 0.858, 0.410], [0.432, 0.874, 0.409], [0.466, 0.881, 0.411], [0.516, 0.866, 0.424], [0.540, 0.839, 0.438]],
  [[0.206, 0.863, 0.462], [0.279, 0.867, 0.482], [0.341, 0.868, 0.490], [0.393, 0.867, 0.494], [0.426, 0.881, 0.497], [0.460, 0.888, 0.500], [0.510, 0.873, 0.505], [0.535, 0.845, 0.509]],
  [[0.234, 0.868, 0.565], [0.289, 0.869, 0.567], [0.343, 0.869, 0.569], [0.391, 0.868, 0.570], [0.423, 0.880, 0.571], [0.458, 0.886, 0.572], [0.506, 0.871, 0.574], [0.531, 0.842, 0.576]],
  [[0.234, 0.867, 0.645], [0.288, 0.867, 0.647], [0.340, 0.868, 0.649], [0.388, 0.868, 0.650], [0.421, 0.875, 0.650], [0.455, 0.878, 0.650], [0.500, 0.862, 0.650], [0.523, 0.833, 0.650]],
  [[0.231, 0.862, 0.735], [0.283, 0.864, 0.736], [0.335, 0.866, 0.735], [0.383, 0.867, 0.732], [0.417, 0.866, 0.730], [0.449, 0.860, 0.729], [0.488, 0.841, 0.727], [0.509, 0.812, 0.724]],
  [[0.220, 0.857, 0.800], [0.274, 0.862, 0.797], [0.328, 0.867, 0.788], [0.378, 0.866, 0.773], [0.413, 0.859, 0.767], [0.445, 0.846, 0.766], [0.481, 0.818, 0.768], [0.501, 0.781, 0.770]],
  // The front edge: over the lamp to its outer corner, and down to the corner of the lip.
  [[0.180, 0.845, 0.852], [0.231, 0.854, 0.856], [0.286, 0.864, 0.846], [0.336, 0.867, 0.826], [0.386, 0.860, 0.798], [0.434, 0.838, 0.800], [0.466, 0.806, 0.812], [0.486, 0.771, 0.825]],
];
const FRONT_FINE = { along: 2, across: 2, sharpCols: [4] } satisfies SkinOpts;
/** The columns of the measured nets the middle moulding stops and the mudguard starts at. */
const SPLIT = 3;

/** The lamp's opening, matched point for point with the edge round it: along the top from the outer corner in, and back along the bottom. */
const LAMP_TOP: readonly Vec3[] = [
  [0.376, 0.812, 0.828], [0.384, 0.836, 0.812], [0.380, 0.850, 0.813], [0.362, 0.855, 0.839], [0.332, 0.853, 0.866], [0.290, 0.840, 0.888], [0.235, 0.813, 0.907], [0.194, 0.777, 0.925],
];
const LAMP_LOW: readonly Vec3[] = [[0.194, 0.777, 0.925], [0.180, 0.750, 0.938], [0.190, 0.729, 0.944], [0.245, 0.727, 0.926], [0.310, 0.740, 0.899], [0.352, 0.768, 0.866], [0.376, 0.812, 0.828]];
/** The paint's own edge below it, from beside the bullbar's post round over the bumper to the corner of the mudguard's lip. */
export const NOSE_LOW: readonly Vec3[] = [[0.180, 0.845, 0.852], [0.166, 0.768, 0.922], [0.168, 0.692, 0.957], [0.250, 0.704, 0.940], [0.340, 0.726, 0.912], [0.430, 0.755, 0.877], [0.486, 0.771, 0.825]];
/** The round lamp set deep in the opening: its middle and radius, and how far it looks up. */
export const LAMP = { x: 0.240, y: 0.768, z: 0.862, r: 0.050, up: 0.20 } as const;

/** The rear moulding, from its foot ahead of the wheel up beside the seat and back to the tail. Its inner edge runs forward under the seat to a point over the engine's cover. */
const REAR_FROM_FOOT: Net = [
  [[0.240, 0.590, -0.208], [0.292, 0.590, -0.222], [0.350, 0.590, -0.230], [0.410, 0.591, -0.234], [0.443, 0.592, -0.236], [0.470, 0.592, -0.241], [0.490, 0.592, -0.258], [0.497, 0.591, -0.283]],
  [[0.222, 0.636, -0.156], [0.285, 0.650, -0.198], [0.348, 0.656, -0.219], [0.405, 0.658, -0.227], [0.438, 0.660, -0.230], [0.465, 0.661, -0.238], [0.492, 0.659, -0.264], [0.502, 0.655, -0.302]],
  [[0.217, 0.677, -0.062], [0.280, 0.697, -0.180], [0.343, 0.707, -0.228], [0.399, 0.711, -0.246], [0.433, 0.715, -0.250], [0.463, 0.716, -0.260], [0.495, 0.712, -0.290], [0.507, 0.707, -0.333]],
  [[0.215, 0.732, -0.064], [0.276, 0.745, -0.200], [0.338, 0.752, -0.262], [0.392, 0.756, -0.289], [0.428, 0.763, -0.298], [0.459, 0.766, -0.308], [0.498, 0.762, -0.336], [0.513, 0.756, -0.382]],
  [[0.214, 0.782, -0.072], [0.273, 0.786, -0.225], [0.333, 0.788, -0.316], [0.387, 0.791, -0.346], [0.424, 0.804, -0.352], [0.455, 0.809, -0.361], [0.501, 0.801, -0.388], [0.521, 0.784, -0.430]],
  [[0.213, 0.799, -0.200], [0.271, 0.810, -0.310], [0.329, 0.815, -0.385], [0.382, 0.819, -0.412], [0.420, 0.836, -0.420], [0.452, 0.841, -0.429], [0.504, 0.829, -0.450], [0.529, 0.804, -0.482]],
  [[0.213, 0.812, -0.330], [0.270, 0.829, -0.415], [0.327, 0.836, -0.475], [0.378, 0.840, -0.493], [0.416, 0.855, -0.499], [0.448, 0.860, -0.505], [0.507, 0.846, -0.521], [0.535, 0.818, -0.538]],
  [[0.214, 0.841, -0.455], [0.268, 0.847, -0.520], [0.324, 0.851, -0.565], [0.374, 0.852, -0.580], [0.412, 0.865, -0.585], [0.444, 0.869, -0.588], [0.506, 0.856, -0.595], [0.534, 0.829, -0.601]],
  // Behind the seat and right across under the rack.
  [[0, 0.850, -0.610], [0.214, 0.857, -0.640], [0.322, 0.858, -0.657], [0.371, 0.857, -0.660], [0.408, 0.867, -0.662], [0.440, 0.871, -0.665], [0.500, 0.861, -0.668], [0.527, 0.838, -0.671]],
  [[0, 0.874, -0.715], [0.211, 0.867, -0.735], [0.319, 0.859, -0.741], [0.368, 0.858, -0.740], [0.404, 0.866, -0.740], [0.436, 0.870, -0.740], [0.489, 0.863, -0.740], [0.514, 0.844, -0.740]],
  [[0, 0.892, -0.825], [0.208, 0.874, -0.822], [0.316, 0.859, -0.819], [0.364, 0.856, -0.816], [0.398, 0.862, -0.813], [0.428, 0.865, -0.810], [0.472, 0.858, -0.806], [0.493, 0.840, -0.800]],
  // The top of the tail's face, right across; the face itself hangs from it (tailFace).
  [[0, 0.894, -0.888], [0.205, 0.872, -0.885], [0.311, 0.856, -0.880], [0.357, 0.852, -0.874], [0.390, 0.853, -0.868], [0.418, 0.852, -0.863], [0.453, 0.840, -0.857], [0.472, 0.823, -0.850]],
];
/** Tail first, so that every net here runs forwards and its skin looks out. */
export const REAR: Net = [...REAR_FROM_FOOT].reverse();
const REAR_FINE = { along: 2, across: 2, sharpCols: [4] } satisfies SkinOpts;
/** How many of its rows, from the foot, have their inner edge beside the seat. */
const FOOT_ROWS = 7;
/** The tail's lower edge, from the middle out: level under the lamp, cut up either side of it for the frame and the silencer, and down again behind the wheels. */
export const TAIL_LOW: readonly (readonly [number, number])[] = [[0, 0.806], [0.078, 0.806], [0.096, 0.815], [0.112, 0.830], [0.190, 0.830], [0.207, 0.822], [0.222, 0.806], [0.340, 0.806], [0.420, 0.807], [0.460, 0.803], [0.480, 0.803]];

/** The tank cover, from under the dash's cowl back to where the seat runs up it: the middle first, its lower edge last. */
const TANK_FROM_FRONT: Net = [
  [[0, 0.905, 0.452], [0.050, 0.910, 0.452], [0.095, 0.924, 0.455], [0.121, 0.931, 0.472], [0.123, 0.907, 0.504], [0.146, 0.874, 0.529], [0.200, 0.840, 0.530]],
  [[0, 0.923, 0.422], [0.056, 0.927, 0.422], [0.108, 0.932, 0.424], [0.146, 0.915, 0.438], [0.168, 0.889, 0.457], [0.200, 0.864, 0.464], [0.226, 0.842, 0.460]],
  [[0, 0.946, 0.378], [0.061, 0.946, 0.378], [0.119, 0.937, 0.381], [0.166, 0.908, 0.387], [0.193, 0.873, 0.396], [0.211, 0.847, 0.400], [0.230, 0.823, 0.398]],
  [[0, 0.970, 0.320], [0.063, 0.968, 0.320], [0.122, 0.953, 0.320], [0.170, 0.917, 0.322], [0.199, 0.870, 0.324], [0.215, 0.824, 0.326], [0.229, 0.779, 0.316]],
  [[0, 0.986, 0.262], [0.065, 0.984, 0.262], [0.124, 0.966, 0.262], [0.169, 0.925, 0.262], [0.196, 0.870, 0.262], [0.208, 0.812, 0.264], [0.209, 0.752, 0.270]],
  [[0, 0.992, 0.200], [0.063, 0.990, 0.200], [0.120, 0.972, 0.200], [0.163, 0.932, 0.200], [0.187, 0.885, 0.200], [0.196, 0.836, 0.201], [0.196, 0.784, 0.204]],
  [[0, 0.990, 0.150], [0.060, 0.988, 0.150], [0.114, 0.970, 0.150], [0.153, 0.935, 0.150], [0.174, 0.892, 0.148], [0.182, 0.850, 0.146], [0.182, 0.806, 0.144]],
  [[0, 0.976, 0.100], [0.056, 0.973, 0.100], [0.104, 0.956, 0.100], [0.139, 0.926, 0.098], [0.158, 0.890, 0.094], [0.165, 0.856, 0.090], [0.166, 0.824, 0.086]],
  [[0, 0.948, 0.050], [0.050, 0.946, 0.050], [0.092, 0.934, 0.050], [0.123, 0.910, 0.048], [0.140, 0.880, 0.045], [0.148, 0.852, 0.043], [0.150, 0.826, 0.040]],
  [[0, 0.912, 0.000], [0.045, 0.911, 0.000], [0.082, 0.903, 0.000], [0.108, 0.886, 0.000], [0.122, 0.864, 0.000], [0.129, 0.842, 0.000], [0.131, 0.818, 0.000]],
];
export const TANK: Net = [...TANK_FROM_FRONT].reverse();
/** Its filler cap: on the middle of the crown, ahead of you. */
export const TANK_CAP = { y: 0.992, z: 0.212, lean: 0.04 } as const;

/** The black side cover under the tank, which stops above the engine: its top edge along the tank and the seat first; front to back. */
const SIDE_FROM_FRONT: Net = [
  [[0.206, 0.762, 0.262], [0.214, 0.735, 0.256], [0.218, 0.705, 0.250], [0.219, 0.675, 0.243], [0.218, 0.648, 0.236]],
  [[0.191, 0.802, 0.188], [0.204, 0.763, 0.183], [0.211, 0.727, 0.178], [0.214, 0.693, 0.172], [0.214, 0.660, 0.166]],
  [[0.173, 0.828, 0.112], [0.191, 0.785, 0.108], [0.203, 0.746, 0.104], [0.209, 0.709, 0.100], [0.210, 0.672, 0.096]],
  [[0.157, 0.834, 0.040], [0.180, 0.797, 0.034], [0.196, 0.757, 0.028], [0.205, 0.718, 0.024], [0.208, 0.680, 0.020]],
  [[0.149, 0.840, -0.040], [0.178, 0.798, -0.044], [0.196, 0.757, -0.048], [0.204, 0.720, -0.050], [0.208, 0.684, -0.052]],
  [[0.165, 0.804, -0.118], [0.184, 0.778, -0.122], [0.196, 0.748, -0.124], [0.202, 0.718, -0.124], [0.205, 0.690, -0.122]],
];
export const SIDE: Net = [...SIDE_FROM_FRONT].reverse();

/**
 * The seat, one long dish: up the back of the tank at the front, lowest under you, thick at the back. The middle first, the lower edge last. Behind
 * z -0.50 it runs 10 cm further back than the real one's, at one height, as a girl sits on it there at her fixed point.
 */
const SEAT_FROM_FRONT: Net = [
  [[0, 0.940, 0.008], [0.036, 0.939, 0.007], [0.070, 0.932, 0.004], [0.108, 0.910, -0.006], [0.138, 0.876, -0.026], [0.156, 0.836, -0.060], [0.164, 0.798, -0.100]],
  [[0, 0.915, -0.062], [0.048, 0.915, -0.062], [0.092, 0.909, -0.064], [0.131, 0.890, -0.072], [0.160, 0.857, -0.090], [0.177, 0.819, -0.114], [0.184, 0.780, -0.142]],
  [[0, 0.897, -0.135], [0.064, 0.897, -0.135], [0.118, 0.890, -0.137], [0.157, 0.869, -0.144], [0.180, 0.838, -0.158], [0.191, 0.804, -0.174], [0.194, 0.768, -0.192]],
  [[0, 0.893, -0.200], [0.078, 0.894, -0.200], [0.138, 0.887, -0.202], [0.175, 0.865, -0.208], [0.194, 0.836, -0.218], [0.202, 0.807, -0.230], [0.203, 0.774, -0.243]],
  [[0, 0.900, -0.265], [0.085, 0.902, -0.265], [0.150, 0.895, -0.266], [0.187, 0.873, -0.270], [0.204, 0.844, -0.278], [0.210, 0.817, -0.288], [0.209, 0.788, -0.298]],
  [[0, 0.919, -0.325], [0.088, 0.921, -0.325], [0.155, 0.914, -0.326], [0.191, 0.891, -0.330], [0.207, 0.860, -0.338], [0.212, 0.831, -0.346], [0.210, 0.801, -0.354]],
  [[0, 0.941, -0.382], [0.088, 0.943, -0.382], [0.155, 0.935, -0.383], [0.191, 0.911, -0.386], [0.207, 0.878, -0.393], [0.212, 0.848, -0.401], [0.210, 0.817, -0.409]],
  [[0, 0.959, -0.445], [0.087, 0.960, -0.445], [0.152, 0.951, -0.446], [0.188, 0.925, -0.448], [0.203, 0.892, -0.454], [0.208, 0.863, -0.461], [0.206, 0.832, -0.468]],
  [[0, 0.969, -0.520], [0.084, 0.969, -0.520], [0.146, 0.959, -0.520], [0.181, 0.933, -0.521], [0.197, 0.902, -0.525], [0.202, 0.876, -0.530], [0.201, 0.848, -0.535]],
  [[0, 0.968, -0.595], [0.080, 0.967, -0.595], [0.138, 0.957, -0.595], [0.172, 0.934, -0.595], [0.188, 0.907, -0.597], [0.193, 0.886, -0.599], [0.192, 0.864, -0.601]],
  [[0, 0.947, -0.655], [0.076, 0.946, -0.655], [0.130, 0.938, -0.654], [0.162, 0.921, -0.652], [0.177, 0.904, -0.650], [0.182, 0.890, -0.649], [0.182, 0.874, -0.648]],
  [[0, 0.905, -0.680], [0.070, 0.905, -0.680], [0.118, 0.902, -0.677], [0.146, 0.896, -0.673], [0.160, 0.889, -0.669], [0.166, 0.882, -0.666], [0.167, 0.874, -0.663]],
];
export const SEAT: Net = [...SEAT_FROM_FRONT].reverse();
/** Which of its rows the part that lifts off with the catch ends at, and the part a girl sits on behind you starts: one line sewn across it. */
const SEAT_SPLIT = SEAT.length - 1 - 5;

/** The black shield behind the front wheel, below the paint: the footboard's front wall. Inner edge to outer, from the top down. */
export const SHIELD: Net = [
  [[0.246, 0.590, 0.228], [0.310, 0.590, 0.217], [0.380, 0.590, 0.211], [0.450, 0.590, 0.211], [0.480, 0.590, 0.215], [0.498, 0.590, 0.228], [0.504, 0.587, 0.248]],
  [[0.246, 0.470, 0.224], [0.310, 0.470, 0.214], [0.380, 0.470, 0.208], [0.450, 0.470, 0.207], [0.478, 0.468, 0.209], [0.494, 0.467, 0.218], [0.501, 0.466, 0.234]],
  [[0.246, 0.372, 0.222], [0.310, 0.370, 0.213], [0.380, 0.364, 0.206], [0.440, 0.354, 0.202], [0.466, 0.346, 0.200], [0.479, 0.341, 0.202], [0.485, 0.338, 0.207]],
];
/** And the one ahead of the rear wheel, which stands a little way up the inside of the paint's foot. */
export const REAR_SHIELD: Net = [
  [[0.246, 0.612, -0.212], [0.320, 0.610, -0.226], [0.400, 0.609, -0.232], [0.450, 0.608, -0.236], [0.476, 0.607, -0.246], [0.488, 0.604, -0.284]],
  [[0.246, 0.480, -0.218], [0.320, 0.480, -0.226], [0.400, 0.478, -0.230], [0.450, 0.476, -0.232], [0.480, 0.474, -0.240], [0.492, 0.472, -0.268]],
  [[0.246, 0.366, -0.224], [0.320, 0.364, -0.226], [0.400, 0.358, -0.226], [0.446, 0.350, -0.224], [0.474, 0.343, -0.222], [0.484, 0.338, -0.228]],
];
/** The footboard's height, where a boot stands on its blocks, and where its outer edge runs from and to. */
export const BOARD = { y: 0.388, inner: 0.240, from: [0.482, 0.206], to: [0.482, -0.226], lip: 0.398, low: 0.352 } as const;

/** The black cover on the nose between the mudguards: a flat dish between two raised rails, from beside the dash's cowl forward to the grille. */
export const TRAY: Net = [
  [[0, 0.859, 0.545], [0.076, 0.859, 0.545], [0.090, 0.867, 0.545], [0.148, 0.868, 0.545], [0.164, 0.882, 0.545], [0.205, 0.888, 0.545], [0.232, 0.886, 0.545], [0.243, 0.872, 0.545]],
  [[0, 0.857, 0.620], [0.078, 0.857, 0.620], [0.092, 0.866, 0.620], [0.150, 0.868, 0.620], [0.166, 0.882, 0.620], [0.205, 0.888, 0.620], [0.232, 0.886, 0.620], [0.243, 0.871, 0.620]],
  [[0, 0.857, 0.735], [0.082, 0.857, 0.735], [0.094, 0.865, 0.735], [0.150, 0.867, 0.735], [0.166, 0.880, 0.735], [0.202, 0.886, 0.735], [0.228, 0.883, 0.735], [0.239, 0.867, 0.735]],
  [[0, 0.858, 0.820], [0.084, 0.858, 0.820], [0.095, 0.864, 0.820], [0.145, 0.866, 0.820], [0.160, 0.875, 0.820], [0.192, 0.879, 0.820], [0.217, 0.876, 0.820], [0.227, 0.861, 0.820]],
  [[0, 0.860, 0.862], [0.080, 0.860, 0.862], [0.092, 0.863, 0.862], [0.132, 0.863, 0.862], [0.146, 0.865, 0.861], [0.167, 0.865, 0.859], [0.180, 0.862, 0.857], [0.186, 0.849, 0.855]],
  [[0, 0.859, 0.902], [0.076, 0.859, 0.901], [0.090, 0.859, 0.900], [0.124, 0.857, 0.897], [0.138, 0.855, 0.895], [0.154, 0.852, 0.892], [0.163, 0.849, 0.889], [0.168, 0.837, 0.885]],
];
/** The tongues its rails run back in, either side of the cowl, screwed down at their ends. */
const TONGUE: Net = [
  [[0.140, 0.862, 0.472], [0.152, 0.880, 0.463], [0.200, 0.886, 0.458], [0.228, 0.883, 0.461], [0.238, 0.868, 0.468]],
  [[0.146, 0.866, 0.510], [0.160, 0.882, 0.510], [0.204, 0.888, 0.510], [0.231, 0.886, 0.510], [0.242, 0.870, 0.510]],
  [[0.148, 0.866, 0.547], [0.164, 0.882, 0.547], [0.205, 0.888, 0.547], [0.232, 0.886, 0.547], [0.243, 0.872, 0.547]],
];

/** The black cowl the instruments sit in, one smooth slope from its hood ahead of the bars down to the tray, its sides running back to the tank. Each row runs from the middle out to its edge. */
export const DASH_COWL: Net = [
  [[0, 1.1030, 0.5070], [0.033, 1.1020, 0.5060], [0.064, 1.0970, 0.5010], [0.088, 1.0865, 0.4905], [0.106, 1.0710, 0.4770], [0.1140, 1.0500, 0.4585], [0.1130, 1.0360, 0.4470]],
  [[0, 1.0920, 0.5270], [0.034, 1.0910, 0.5260], [0.066, 1.0855, 0.5210], [0.090, 1.0750, 0.5120], [0.108, 1.0590, 0.5000], [0.1150, 1.0390, 0.4850], [0.1140, 1.0260, 0.4750]],
  [[0, 1.0400, 0.5530], [0.034, 1.0390, 0.5525], [0.064, 1.0360, 0.5500], [0.084, 1.0330, 0.5450], [0.096, 1.0300, 0.5370], [0.1010, 1.0270, 0.5270], [0.1010, 1.0240, 0.5190]],
  // The neck, drawn in where the bars turn to full lock beside it.
  [[0, 0.9960, 0.5570], [0.032, 0.9950, 0.5570], [0.057, 0.9940, 0.5555], [0.070, 0.9920, 0.5535], [0.076, 0.9900, 0.5515], [0.0785, 0.9880, 0.5495], [0.0795, 0.9870, 0.5475]],
  [[0, 0.9460, 0.5540], [0.034, 0.9450, 0.5540], [0.062, 0.9410, 0.5520], [0.080, 0.9350, 0.5470], [0.092, 0.9290, 0.5390], [0.0990, 0.9220, 0.5290], [0.1010, 0.9160, 0.5190]],
  [[0, 0.9050, 0.5610], [0.040, 0.9040, 0.5605], [0.079, 0.9010, 0.5580], [0.106, 0.8960, 0.5490], [0.119, 0.8900, 0.5340], [0.1250, 0.8840, 0.5190], [0.1265, 0.8780, 0.5090]],
  [[0, 0.8560, 0.5660], [0.040, 0.8560, 0.5655], [0.080, 0.8550, 0.5630], [0.106, 0.8550, 0.5560], [0.119, 0.8550, 0.5480], [0.1255, 0.8550, 0.5400], [0.1275, 0.8550, 0.5320]],
];

/** The grey panel between the lamps: from the tray's front edge over its crease and down past the mesh to the intake. The middle first. */
export const GRILLE: Net = [
  [[0, 0.8565, 0.9000], [0.046, 0.8565, 0.8995], [0.094, 0.8560, 0.8980], [0.132, 0.8540, 0.8950], [0.160, 0.8480, 0.8890]],
  [[0, 0.8180, 0.9150], [0.046, 0.8195, 0.9145], [0.094, 0.8230, 0.9125], [0.132, 0.8260, 0.9080], [0.160, 0.8260, 0.9010]],
  // Its crease, a shallow V: the panel under it is set back a step.
  [[0, 0.7820, 0.9330], [0.046, 0.7880, 0.9310], [0.094, 0.7970, 0.9270], [0.132, 0.8040, 0.9210], [0.160, 0.8080, 0.9130]],
  [[0, 0.7770, 0.9255], [0.046, 0.7830, 0.9235], [0.094, 0.7920, 0.9195], [0.132, 0.7990, 0.9135], [0.160, 0.8030, 0.9055]],
  [[0, 0.7340, 0.9400], [0.044, 0.7360, 0.9360], [0.092, 0.7380, 0.9330], [0.128, 0.7400, 0.9280], [0.155, 0.7420, 0.9205]],
  [[0, 0.6800, 0.9560], [0.040, 0.6800, 0.9500], [0.088, 0.6820, 0.9460], [0.122, 0.6850, 0.9410], [0.148, 0.6880, 0.9330]],
  [[0, 0.6420, 0.9560], [0.030, 0.6440, 0.9520], [0.084, 0.6560, 0.9470], [0.116, 0.6630, 0.9420], [0.142, 0.6680, 0.9340]],
];

/** The moulded bumper under the nose, wrapping its corner: its top edge under the paint first, down to its lower one; from beside the bullbar's foot out to the tip beside the wheel. */
export const BUMPER: Net = [
  [[0.120, 0.712, 0.940], [0.120, 0.700, 0.996], [0.121, 0.620, 1.012], [0.122, 0.540, 0.998], [0.123, 0.468, 0.955]],
  [[0.160, 0.710, 0.944], [0.166, 0.698, 0.998], [0.170, 0.620, 1.014], [0.171, 0.540, 1.000], [0.170, 0.474, 0.957]],
  [[0.202, 0.700, 0.944], [0.213, 0.688, 0.984], [0.217, 0.624, 0.994], [0.216, 0.556, 0.978], [0.212, 0.505, 0.942]],
  [[0.262, 0.702, 0.930], [0.273, 0.692, 0.959], [0.276, 0.652, 0.965], [0.275, 0.604, 0.950], [0.271, 0.562, 0.918]],
  [[0.340, 0.722, 0.904], [0.352, 0.712, 0.927], [0.356, 0.682, 0.929], [0.354, 0.644, 0.912], [0.349, 0.610, 0.881]],
  [[0.410, 0.745, 0.873], [0.424, 0.735, 0.889], [0.428, 0.711, 0.888], [0.426, 0.681, 0.872], [0.420, 0.653, 0.846]],
  [[0.450, 0.756, 0.846], [0.466, 0.748, 0.852], [0.470, 0.728, 0.850], [0.468, 0.705, 0.838], [0.462, 0.685, 0.820]],
];

// Making them ------------------------------------------------------------------

/** Halfway from an edge of the paint in to the lamp's opening, rounded out by `full` at each point: most at the nose's outer corner. */
const midway = (a: readonly Vec3[], b: readonly Vec3[], full: readonly number[]): Vec3[] => a.map((p, i): Vec3 => [(p[0] + b[i][0]) / 2 + full[i] * 0.4, (p[1] + b[i][1]) / 2 + 0.002, (p[2] + b[i][2]) / 2 + full[i]]);
const NOSE = FRONT.length - 1;
/** The mudguard and on over its front edge into the top of the lamp's opening, in one skin. */
const frontNet = () => {
  const top = [...LAMP_TOP].reverse();
  return fairNet([...FRONT, midway(FRONT[NOSE], top, [0.004, 0.004, 0.004, 0.004, 0.006, 0.010, 0.015, 0.018]), top], { ...FRONT_FINE, sharpRows: [NOSE] });
};
/** The paint under the lamp, from the opening down to its own edge over the bumper, meeting the other at both ends. */
const lampLow = () => fairNet([LAMP_LOW, midway(LAMP_LOW, NOSE_LOW, [0.004, 0.004, 0.004, 0.004, 0.006, 0.012, 0.018]), NOSE_LOW], { along: 2, across: 2, sharpCols: [2] });
const rearNet = () => fairNet(REAR, REAR_FINE);

/** The lamp's opening, all the way round. */
const lampRim = (): Vec3[] => [...fairLine(LAMP_TOP, 2), ...fairLine(LAMP_LOW, 2, [2]).slice(1)];

/** The middle of the front moulding: its flat beside the tray, both sides, with the lamps' surrounds. */
export function frontPanelGeometry(): THREE.BufferGeometry {
  const net = frontNet();
  const inner = netColumns(net, 0, SPLIT * 2 + 1);
  const low = lampLow();
  return bothSides(mergeGeometries([
    splitSkin(net, SPLIT * 2)[0],
    turnedEdge(inner, 'start', { thick: THICK, back: 0.012, to: NOSE * 2 }),
    turnedEdge(inner, 'first', { thick: THICK, back: 0.01 }),
    turnedEdge(inner, 'last', { thick: THICK, back: 0.010 }),
    netSkin(low, { crease: 0.9 }),
    turnedEdge(low, 'last', { thick: THICK, back: 0.012 }),
    turnedEdge(low, 'first', { thick: THICK, back: 0.010 }),
  ]));
}

/** One front mudguard, from its flat out over the raised band and down to the arch's lip. */
export function frontFenderGeometry(side: number): THREE.BufferGeometry {
  const net = frontNet();
  const outer = netColumns(net, SPLIT * 2);
  return forSide(mergeGeometries([splitSkin(net, SPLIT * 2)[1], turnedEdge(outer, 'end', { thick: THICK, back: 0.022, to: NOSE * 2 }), turnedEdge(outer, 'first', { thick: THICK, back: 0.01 }), turnedEdge(outer, 'last', { thick: THICK, back: 0.010 })]), side);
}

/** The black inside of each mudguard's foot, up in the arch. */
export const archLining = (side: number): THREE.BufferGeometry =>
  forSide(mergeGeometries([footLining(fairNet(FRONT, FRONT_FINE), (z) => z < 0.5), footLining(rearNet(), (z) => z > -0.5)]), side);

const between = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const lowAt = (x: number): number => {
  for (let i = 1; i < TAIL_LOW.length; i++) {
    const [[x0, y0], [x1, y1]] = [TAIL_LOW[i - 1], TAIL_LOW[i]];
    if (x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return TAIL_LOW[TAIL_LOW.length - 1][1];
};

/** The tail's face, hung from the rear moulding's last row between two of its columns: down over a rounded edge to the cut-out lower one. */
function tailFace(from: number, to: number): THREE.BufferGeometry {
  const top = rearNet()[0].slice(from, to + 1);
  const row: Vec3[] = [top[0]];
  for (let i = 1; i < top.length; i++) {
    const n = top[i][0] < 0.24 ? 6 : 1; // finer where the edge is cut out
    for (let k = 1; k <= n; k++) row.push(between(top[i - 1], top[i], k / n));
  }
  const down = (k: number, out: number) => row.map(([x, y, z]): Vec3 => [x, y + (lowAt(x) - y) * k, z - out]);
  const face = [down(1, 0.026), down(0.55, 0.025), down(0.16, 0.016), row];
  return mergeGeometries([netSkin(face), turnedEdge(face, 'first', { thick: THICK, back: 0.016 })]);
}

/** The middle of the rear moulding: beside the seat, across under the rack and the tail's face, both sides. */
export function rearPanelGeometry(): THREE.BufferGeometry {
  const net = rearNet();
  const inner = netColumns(net, 0, SPLIT * 2 + 1);
  const last = net.length - 1;
  return bothSides(mergeGeometries([
    splitSkin(net, SPLIT * 2)[0], tailFace(0, SPLIT * 2),
    turnedEdge(inner, 'start', { thick: THICK, back: 0.008, from: last - FOOT_ROWS * 2, to: last }), turnedEdge(inner, 'last', { thick: THICK }),
  ]));
}

/** One rear mudguard. */
export function rearFenderGeometry(side: number): THREE.BufferGeometry {
  const net = rearNet();
  const outer = netColumns(net, SPLIT * 2);
  return forSide(mergeGeometries([
    splitSkin(net, SPLIT * 2)[1], tailFace(SPLIT * 2, net[0].length - 1), turnedEdge(outer, 'end', { thick: THICK, back: 0.022 }), turnedEdge(outer, 'last', { thick: THICK }),
  ]), side);
}

/** The black bowls the lamps are set at the bottom of, both sides, ribbed along the outer end. */
export function lampBowls(): THREE.BufferGeometry {
  const rim = lampRim();
  const [c, s] = [Math.cos(LAMP.up), Math.sin(LAMP.up)];
  const ring = rim.map((p): Vec3 => {
    const a = Math.atan2(p[1] - LAMP.y, p[0] - LAMP.x);
    const [u, v] = [Math.cos(a) * (LAMP.r + 0.001), Math.sin(a) * (LAMP.r + 0.001)];
    return [LAMP.x + u, LAMP.y + v * c, LAMP.z - v * s - 0.004];
  });
  const lip = rim.map((p): Vec3 => [p[0], p[1], p[2] - 0.003]);
  const wall = rim.map((p, i): Vec3 => {
    const k = Math.min(1, Math.hypot(p[0] - ring[i][0], p[1] - ring[i][1]) / 0.03);
    return [p[0] * 0.8 + ring[i][0] * 0.2, p[1] * 0.8 + ring[i][1] * 0.2, Math.min(p[2] - 0.008, p[2] * 0.55 + ring[i][2] * 0.45 - 0.012 * k)];
  });
  return bothSides(netSkin([ring, wall, lip], { crease: 0.7 }));
}

/** The dash's cowl. */
export function dashCowlGeometry(): THREE.BufferGeometry {
  const net = fairNet(DASH_COWL, { along: 2, across: 1 });
  return bothSides(mergeGeometries([netSkin(net, { crease: 0.9, flip: true }), turnedEdge(net, 'end', { back: 0.02 })]));
}

/** Where the steering column comes up through the black cover: its height there, and how far ahead. */
const COLUMN = { y: 0.946, z: 0.4650, r: 0.050 } as const;
/** The cover's edge, from the middle at the back round to the middle at the front: lying on the tank (whose height at each is what is given), then up inside the cowl. */
const COVER_EDGE: readonly Vec3[] = [
  [0, 0.9590, 0.346], [0.034, 0.9580, 0.348], [0.060, 0.9530, 0.356], [0.080, 0.9460, 0.371], [0.092, 0.9390, 0.396], [0.099, 0.9330, 0.422], [0.104, 0.9290, 0.448],
  [0.1070, 0.9270, 0.4720], [0.1030, 0.9310, 0.4950], [0.0890, 0.9380, 0.5170], [0.073, 0.9460, 0.5300], [0.044, 0.9500, 0.5360], [0, 0.9510, 0.5370],
];

/** The black cover round the steering column, between the cowl and the tank: what the bars come up out of. Rings, from inside the tank out to the lip, undercut so the edge you see is the lip's own, and in to the column. */
export function dashCoverGeometry(): THREE.BufferGeometry {
  const lip = fairLine(COVER_EDGE.map(([x, y, z], i): Vec3 => [x, y + 0.006 * Math.min(1, Math.max(0, (8 - i) / 3)), z]), 2);
  const inner = lip.map(([x, , z]): Vec3 => {
    const l = Math.hypot(x, z - COLUMN.z);
    return [(x / l) * COLUMN.r, COLUMN.y, COLUMN.z + ((z - COLUMN.z) / l) * COLUMN.r];
  });
  const mid = lip.map((p, i): Vec3 => [p[0] * 0.62 + inner[i][0] * 0.38, p[1] * 0.42 + (COLUMN.y + 0.003) * 0.58, p[2] * 0.62 + inner[i][2] * 0.38]);
  return bothSides(netSkin([lip.map(([x, y, z]): Vec3 => [x * 0.80, y - 0.030, COLUMN.z + (z - COLUMN.z) * 0.85]), lip, mid, inner], { crease: 0.8 }));
}

/** The tray on the nose, and its tongues. */
export function trayTopGeometry(): THREE.BufferGeometry {
  const net = fairNet(TRAY, { along: 2, across: 1 });
  return bothSides(mergeGeometries([
    netSkin(net, { crease: 0.4 }), turnedEdge(net, 'end', { back: 0.012 }), netSkin(TONGUE, { crease: 0.4 }), turnedEdge(TONGUE, 'first', { back: 0.02 }), turnedEdge(TONGUE, 'end', { back: 0.012 }),
  ]));
}

/** The grey panel, and the bumper under the nose, both sides of each. */
export function grilleGeometry(): THREE.BufferGeometry {
  const net = [...fairNet(GRILLE, { along: 1, across: 1 })].reverse();
  return bothSides(mergeGeometries([netSkin(net, { crease: 0.35 }), turnedEdge(net, 'first', { back: 0.02 }), turnedEdge(net, 'end', { back: 0.02 })]));
}
export function bumperGeometry(): THREE.BufferGeometry {
  const net = fairNet(BUMPER, { along: 2, across: 2, sharpRows: [2] });
  return bothSides(mergeGeometries([netSkin(net, { crease: 0.7 }), turnedEdge(net, 'end', { back: 0.02 }), turnedEdge(net, 'last', { back: 0.02 }), turnedEdge(net, 'first', { back: 0.02 })]));
}

/** The tank cover, right across. */
export function tankGeometry(): THREE.BufferGeometry {
  const net = fairNet(TANK, { along: 2, across: 2 });
  return bothSides(mergeGeometries([netSkin(net, { crease: 1.1 }), turnedEdge(net, 'end', { back: 0.02 })]));
}

/** One side cover. */
export function sidePanelGeometry(side: number): THREE.BufferGeometry {
  const net = fairNet(SIDE, { along: 2, across: 1 });
  return forSide(mergeGeometries([netSkin(net), turnedEdge(net, 'end', { back: 0.02 }), turnedEdge(net, 'first'), turnedEdge(net, 'last')]), side);
}

/** The point on a side cover's skin at (z, y). */
export function sideAt(z: number, y: number): Vec3 {
  const near = fairNet(SIDE, { along: 6, across: 6 }).flat().reduce((a, p) => (Math.hypot(p[1] - y, p[2] - z) < Math.hypot(a[1] - y, a[2] - z) ? p : a));
  return [near[0], y, z];
}

/** Part of the seat's cover, closed underneath: the part you sit on, or (`back`) the part behind it. */
export function seatGeometry(back: boolean): THREE.BufferGeometry {
  const part = seatPart(SEAT, SEAT_SPLIT, 0.745, back);
  if (back) return part;
  // Its front edge turned down on to the tank it runs up, so no light shows between them.
  const edge = fairNet(SEAT, { along: 1, across: 2 })[SEAT.length - 1];
  return mergeGeometries([part, bothSides(netSkin([edge, edge.map(([x, y, z]): Vec3 => [x * 0.90, y - 0.030, z + 0.014])], { crease: 0.4 }))]);
}

/** The footboard with its front and back walls, one side: what the black under the paint is. */
export function wellGeometry(side: number): THREE.BufferGeometry {
  const front = fairNet([...SHIELD].reverse(), { along: 2, across: 1 });
  const rear = fairNet(REAR_SHIELD, { along: 2, across: 1 });
  const { y, inner, from, to, lip, low } = BOARD;
  const floor = [1, 0].map((k): Vec3[] => {
    const [x, z] = [to[0] + (from[0] - to[0]) * k, to[1] + (from[1] - to[1]) * k];
    return [[inner - 0.025, y + 0.030, z], [inner, y + 0.004, z], [inner + 0.030, y, z], [x - 0.026, y, z], [x - 0.016, lip, z], [x - 0.004, lip, z], [x, low, z], [x - 0.016, low - 0.004, z]];
  }).reverse();
  const walls = [front, rear].flatMap((n) => [netSkin(n), turnedEdge(n, 'end', { back: 0.02 }), turnedEdge(n, 'start', { back: 0.01 })]);
  return forSide(mergeGeometries([...walls, netSkin(floor, { crease: 0.4 })]), side);
}

/** Strips in the dark behind the grooves round the seat, the tank, the tray and the lamps, so no light comes through them. */
export function grooveBacks(): THREE.BufferGeometry {
  return bothSides(mergeGeometries([
    behindEdge(fairNet(TANK, { along: 1, across: 1 }), 'end', { deep: 0.012, over: 0.03 }), behindEdge(fairNet(SEAT, { along: 1, across: 1 }), 'end', { deep: 0.014, over: 0.02 }),
    behindEdge(fairNet(FRONT, { along: 1, across: 1 }), 'start', { deep: 0.012, over: 0.05, from: 2 }),
  ]));
}

/** Where its mudguards end, how wide they are, and how near their lips come to the wheels' middles: clear of the tyres all round. */
export const URSA = {
  front: { to: Math.max(...FRONT.map((r) => r[7][2])) },
  rear: { to: Math.min(...REAR.map((r) => r[7][2])) },
  half: Math.max(...FRONT.flat().map((p) => p[0]), ...REAR.flat().map((p) => p[0])),
  archR: Math.min(...FRONT.map((r) => Math.hypot(r[7][1] - 0.3, r[7][2] - 0.62)), ...REAR.map((r) => Math.hypot(r[7][1] - 0.3, r[7][2] + 0.62))),
};
